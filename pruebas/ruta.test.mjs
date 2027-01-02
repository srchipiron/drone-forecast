import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leerPrevision } from '../src/motor/meteo.js';
import { construirPrevision } from '../src/motor/prevision.js';
import { RODEO_A_MANO, crearRuta, horasHasta, kmRuta, mejoresSalidas, muestrasRuta, recorrido, rumbo, rutasValidas } from '../src/motor/ruta.js';
import { longitudKm } from '../src/motor/traza.js';
import { AHORA, respuestaOpenMeteo } from './fixtures/sinteticos.mjs';

const H = 3600000;
// Madrid → Toledo a mano (≈ 67 km en recta) y una ruta «de fichero» más larga.
const MADRID = { lat: 40.4168, lon: -3.7038 };
const TOLEDO = { lat: 39.8628, lon: -4.0273 };
const aMano = () => crearRuta({ nombre: 'A Toledo', puntos: [MADRID, TOLEDO], velocidad: 90, paradas: ['Madrid', 'Toledo'] }, AHORA);

// Una previsión de moto por muestra, cada una con su tiempo (fixture con la forma de Open-Meteo).
const previsiones = (muestras, op = () => ({})) =>
  muestras.map((m, i) => construirPrevision({ meteo: leerPrevision(respuestaOpenMeteo(op(i))), lugar: m, ajustes: { uso: 'moto' }, ahora: AHORA }));

test('crear y validar: puntos limpios, velocidad acotada, id seguro', () => {
  const r = aMano();
  assert.equal(r.nombre, 'A Toledo');
  assert.equal(r.fuente, 'mapa');
  assert.deepEqual(r.paradas, ['Madrid', 'Toledo']);
  assert.match(r.id, /^[\w.-]+$/);
  assert.equal(crearRuta({ puntos: [MADRID, TOLEDO], velocidad: 500 }).velocidad, 130);
  const v = rutasValidas([r, { ...r, id: 'x\nmalo' }, { ...r, id: 'b', puntos: [MADRID] }, null, { ...r, id: 'c', nombre: { a: 1 } }]);
  assert.deepEqual(v.map((x) => x.id), [r.id, 'c']);
  assert.equal(typeof v[1].nombre, 'string');
  assert.deepEqual(rutasValidas('nada'), []);
});

test('km por carretera: a mano se suma el rodeo, de un GPX no', () => {
  const r = aMano();
  const recta = longitudKm(r.puntos);
  assert.ok(Math.abs(kmRuta(r) - recta * RODEO_A_MANO) < 1e-9);
  assert.ok(Math.abs(kmRuta({ ...r, fuente: 'fichero' }) - recta) < 1e-9);
});

test('horas: a la velocidad elegida y con un descanso cada 2 h (DGT)', () => {
  assert.equal(horasHasta(90, 90), 1);
  assert.equal(horasHasta(180, 90), 2, 'justo 2 h: aún sin parar');
  assert.equal(horasHasta(270, 90), 3.25, '3 h rodando + 15 min de parada');
  assert.equal(horasHasta(450, 90), 5 + 0.5);
});

test('muestras: repartidas, con el principio y el final, y como mucho 12', () => {
  const r = aMano();
  const m = muestrasRuta(r);
  assert.ok(m.length >= 2 && m.length <= 12);
  assert.deepEqual([m[0].lat, m[0].lon, m[0].km], [MADRID.lat, MADRID.lon, 0]);
  assert.deepEqual([m.at(-1).lat, m.at(-1).lon], [TOLEDO.lat, TOLEDO.lon]);
  assert.ok(Math.abs(m.at(-1).km - kmRuta(r)) < 1e-6);
  for (let i = 1; i < m.length; i++) assert.ok(m[i].km > m[i - 1].km);
  // Una ruta larga (Madrid → Barcelona, ~500 km): no más de 12 puntos.
  const larga = crearRuta({ puntos: [MADRID, { lat: 41.3874, lon: 2.1686 }] });
  assert.equal(muestrasRuta(larga).length, 12);
});

test('recorrido: cada punto en la hora a la que pasas por él', () => {
  const r = { ...aMano(), velocidad: 45 }; // ~87 km a 45 km/h: casi 2 h
  const m = muestrasRuta(r);
  // Lluvia fuerte solo en el último punto y solo a las 12:00 locales (10 UTC, hora 12 del día).
  const p = previsiones(m, (i) => (i === m.length - 1 ? { lluvia: (k) => (k === 12 ? 20 : 0), prob: (k) => (k === 12 ? 100 : 0) } : {}));
  const salida10 = Date.parse('2026-06-21T08:00:00Z'); // 10:00 en Madrid
  const a = recorrido(r, m, p, salida10);
  assert.equal(a.completo, true);
  assert.ok(a.llegada > salida10 + 1.9 * H && a.llegada < salida10 + 2 * H, 'llegas antes de las 12');
  assert.equal(a.estado, 'ok');
  // Saliendo a las 11 llegas a Toledo pasadas las 12: te pilla el chaparrón.
  const b = recorrido(r, m, p, salida10 + H);
  assert.equal(b.estado, 'no');
  assert.equal(b.tramos.at(-1).estado, 'no');
  assert.ok(b.tramos.slice(0, -1).every((t) => t.estado === 'ok'), 'solo al final');
  assert.deepEqual(b.motivos, ['Lluvia']);
  // Fuera de la previsión: incompleto.
  assert.equal(recorrido(r, m, p, salida10 + 400 * H).completo, false);
});

test('mejor salida de cada día: evita la lluvia y prefiere el día', () => {
  const r = aMano();
  const m = muestrasRuta(r);
  // Mañana (día 2, horas 24-47) llueve de 8 a 12 en toda la ruta.
  const p = previsiones(m, () => ({ lluvia: (k) => (k >= 32 && k < 36 ? 5 : 0), prob: (k) => (k >= 32 && k < 36 ? 90 : 0) }));
  const dias = mejoresSalidas(r, m, p, AHORA);
  assert.equal(dias[0].clave, '2026-06-21');
  assert.ok(dias[0].salidas.every((s) => s.salida >= Date.parse('2026-06-21T08:00:00Z')), 'hoy, desde la hora en curso');
  const manana = dias.find((d) => d.clave === '2026-06-22');
  assert.equal(manana.mejor.estado, 'ok');
  const horaLocal = (ms) => new Date(ms).toLocaleTimeString('es-ES', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit' });
  // De día (sale después del amanecer) y sin tocar la lluvia de 8 a 12: la primera buena es a las 6 o 7, o desde las 12.
  assert.ok(manana.mejor.tramos.every((t) => t.estado === 'ok'), horaLocal(manana.mejor.salida));
  assert.ok(manana.salidas.some((s) => s.estado !== 'ok'), 'y alguna salida de ese día sí pilla lluvia o noche');
});

test('mejor salida con lluvia todo el día: de día, no a las 00:00', () => {
  const r = aMano();
  const m = muestrasRuta(r);
  const p = previsiones(m, () => ({ lluvia: 5, prob: 90 }));
  const d = mejoresSalidas(r, m, p, AHORA).find((x) => x.clave === '2026-06-22');
  assert.equal(d.mejor.estado, 'precaucion');
  assert.ok(d.mejor.tramos.every((t) => t.hora.solElev >= 0), new Date(d.mejor.salida).toISOString());
});

test('trozosRuta: la línea, cortada donde cambia el tiempo y sin huecos', async () => {
  const { crearRuta, trozosRuta } = await import('../src/motor/ruta.js');
  const { distanciaKm } = await import('../src/motor/traza.js');
  // Dos paradas a mano, en línea recta (unos 33 km de línea; ×1,3 por carretera).
  const ruta = crearRuta({ puntos: [{ lat: 40, lon: -3.7 }, { lat: 40.3, lon: -3.7 }], fuente: 'mapa' });
  const total = distanciaKm(ruta.puntos[0], ruta.puntos[1]) * 1.3;
  const r = { tramos: [0, 1, 2, 3].map((i) => ({ km: (total * i) / 3, estado: ['ok', 'ok', 'no', 'precaucion'][i] })) };
  const t = trozosRuta(ruta, r);
  assert.deepEqual(t.map((x) => x.estado), ['ok', 'no', 'precaucion'], 'los seguidos del mismo estado van juntos');
  // Cortes a mitad de camino entre puntos (en ⅙, ½ y ⅚; el de ⅙ separa dos verdes): al 50 % y al 83,3 %.
  assert.ok(Math.abs(t[0].puntos.at(-1).lat - (40 + 0.3 * 3 / 6)) < 1e-6, `primer corte ${t[0].puntos.at(-1).lat}`);
  assert.ok(Math.abs(t[1].puntos.at(-1).lat - (40 + 0.3 * 5 / 6)) < 1e-6, `segundo corte ${t[1].puntos.at(-1).lat}`);
  for (let i = 1; i < t.length; i++) assert.deepEqual(t[i].puntos[0], t[i - 1].puntos.at(-1), 'sin huecos entre trozos');
  assert.deepEqual(t[0].puntos[0], { lat: 40, lon: -3.7 });
  assert.deepEqual(t.at(-1).puntos.at(-1), { lat: 40.3, lon: -3.7 });
  // Una traza importada (sin rodeo): con muchos puntos, cada uno en su trozo.
  const gpx = crearRuta({ puntos: Array.from({ length: 11 }, (_, k) => ({ lat: 40 + k * 0.01, lon: -3.7 })), fuente: 'fichero' });
  const tg = trozosRuta(gpx, { tramos: [{ km: 0, estado: 'no' }, { km: 11.1, estado: 'ok' }] });
  assert.deepEqual(tg.map((x) => x.estado), ['no', 'ok']);
  assert.equal(tg[0].puntos.length + tg[1].puntos.length, 11 + 2, 'los 11 puntos más el corte, repetido en los dos');
  // Sin previsión: la línea entera, en gris.
  assert.deepEqual(trozosRuta(gpx, null).map((x) => x.estado), ['sin-dato']);
});

test('rumbo de cada punto y viento de costado en el recorrido', () => {
  assert.equal(Math.round(rumbo({ lat: 40, lon: -3 }, { lat: 41, lon: -3 })), 0, 'al norte');
  assert.equal(Math.round(rumbo({ lat: 40, lon: -3 }, { lat: 40, lon: -2 })), 90, 'al este');
  assert.equal(Math.round(rumbo({ lat: 40, lon: -3 }, { lat: 39, lon: -3 })), 180, 'al sur');
  // Una L: 30 km al norte y luego 30 km al oeste. El rumbo de cada punto es
  // el del tramo en el que está (no el del segmento siguiente).
  const L = crearRuta({ puntos: [{ lat: 40, lon: -3.7 }, { lat: 40.27, lon: -3.7 }, { lat: 40.27, lon: -4.053 }], fuente: 'fichero' }, AHORA);
  const m = muestrasRuta(L);
  assert.equal(m.length, 6, 'unos 60 km: un punto cada 12 km');
  assert.equal(m[1].rumbo, 0, 'subiendo, al norte');
  assert.equal(m[4].rumbo, 270, 'después, al oeste');
  assert.equal(m[0].rumbo, 0, 'la salida, hacia donde arrancas');
  assert.equal(m.at(-1).rumbo, 270, 'la llegada, hacia donde llegas');
  // Viento del oeste con rachas de 47 km/h (verde en el semáforo de la hora):
  // subiendo te da de costado, después de cara.
  const ps = previsiones(m, () => ({ viento: 5, racha: 13 }));
  const salida = Math.floor(AHORA / H) * H + 2 * H;
  const r = recorrido(L, m, ps, salida);
  assert.equal(r.tramos[1].hora.estado, 'ok', 'la hora en sí es verde');
  assert.equal(r.tramos[1].estado, 'precaucion', 'de costado, precaución');
  assert.equal(r.tramos[1].lateral.valor, '47 km/h por la izquierda');
  assert.deepEqual(r.tramos[1].malos.map((f) => f.id), ['lateral']);
  assert.equal(r.tramos[4].estado, 'ok', 'de cara no te saca del carril');
  assert.equal(r.tramos[4].lateral.valor, 'de cara');
  assert.equal(r.estado, 'precaucion');
  assert.deepEqual(r.motivos, ['Viento de costado']);
});

test('sol de cara en la ruta: en el tramo y a la hora en que pasas', async () => {
  const { posicionSol } = await import('../src/motor/astro.js');
  const tarde = Date.parse('2026-06-21T19:00:00Z');
  const az = posicionSol(tarde, MADRID.lat, MADRID.lon).azimut;
  // 20 km hacia el sol de la tarde.
  const rad = (az * Math.PI) / 180;
  const destino = { lat: MADRID.lat + (Math.cos(rad) * 20) / 111.2, lon: MADRID.lon + (Math.sin(rad) * 20) / (111.2 * Math.cos((MADRID.lat * Math.PI) / 180)) };
  const ruta = crearRuta({ puntos: [MADRID, destino], fuente: 'fichero', velocidad: 60 }, AHORA);
  const m = muestrasRuta(ruta);
  const ps = previsiones(m);
  const r = recorrido(ruta, m, ps, tarde);
  assert.equal(r.tramos[0].estado, 'precaucion');
  assert.ok(r.tramos[0].malos.some((f) => f.id === 'sol-cara'));
  assert.ok(r.motivos.includes('Sol de cara'));
  // La misma ruta a mediodía, en verde.
  assert.equal(recorrido(ruta, m, ps, Date.parse('2026-06-21T11:00:00Z')).estado, 'ok');
});

test('mejor salida: nunca una hora que ya ha pasado', () => {
  const r = aMano();
  const m = muestrasRuta(r);
  const dias = mejoresSalidas(r, m, previsiones(m), AHORA); // AHORA: 10:30
  assert.ok(dias.length > 0);
  for (const d of dias) for (const s of d.salidas) assert.ok(s.salida >= AHORA, `sale a las ${new Date(s.salida).toISOString()}`);
  assert.equal(dias[0].salidas[0].salida, Math.ceil(AHORA / H) * H, 'la primera, la próxima en punto (11:00)');
});

test('compartir una ruta: cómo va, dónde empieza lo malo y la mejor salida', async () => {
  const { textoRuta } = await import('../src/motor/ruta.js');
  const r = aMano();
  const m = muestrasRuta(r);
  // Lluvia solo en el último punto, desde las 12:00 de Madrid del día 21 (10 UTC).
  const ps = previsiones(m, (i) => (i === m.length - 1 ? { lluvia: (k) => (k >= 12 && k < 20 ? 3 : 0), prob: (k) => (k >= 12 && k < 20 ? 90 : 0) } : {}));
  const salida = Date.parse('2026-06-21T10:00:00Z');
  const rec = recorrido(r, m, ps, salida);
  const dias = mejoresSalidas(r, m, ps, AHORA);
  const t = textoRuta(r, rec, dias, { zona: 'Europe/Madrid', elegida: true, url: 'https://x/?uso=moto' }).split('\n');
  assert.equal(t[0], "🏍️ A Toledo · 88 km · 58 min a 90 km/h");
  assert.match(t[1], /^Saliendo el dom 21 a las 12:00: ! con precaución, llegada hacia las 12:58$/);
  assert.match(t[2], /^Ojo desde el km 88 \(hacia las 12:58\): lluvia$/);
  assert.match(t[3], /^Mejor salida: dom 21 11:00 ✓ · lun 22 \d\d:00 ✓ · mar 23 \d\d:00 ✓$/);
  assert.equal(t[4], 'https://x/?uso=moto');
  // Saliendo ahora y sin nada malo: sin la línea de «ojo».
  const bien = textoRuta(r, recorrido(r, m, previsiones(m), salida), [], { zona: 'Europe/Madrid' }).split('\n');
  assert.match(bien[1], /^Saliendo ahora \(12:00\): ✓ buen momento/);
  assert.equal(bien.length, 2);
});
