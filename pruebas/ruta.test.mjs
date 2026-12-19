import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leerPrevision } from '../src/motor/meteo.js';
import { construirPrevision } from '../src/motor/prevision.js';
import { RODEO_A_MANO, crearRuta, horasHasta, kmRuta, mejoresSalidas, muestrasRuta, recorrido, rutasValidas } from '../src/motor/ruta.js';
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
