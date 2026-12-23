import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CAMARAS, FOTO_INICIAL, camaraDe, inicioDia, luzDelDia, normalizarFoto, planFoto, recorridoSol, solDelDia, solEnLaFoto, sombra } from '../src/motor/fotogrametria.js';
import { metrosPorPixel } from '../src/motor/mapa.js';

const HORA = 3600000;
const toledo = { lat: 39.86, lon: -4.03 };
const cam = (id) => CAMARAS.find((c) => c.id === id);
const cerca = (a, b, m, t) => assert.ok(Math.abs(a - b) <= m, `${t ?? ''} ${a} ≠ ${b}`);
const dia = (fecha, cambios = () => ({})) => {
  const ini = inicioDia(fecha, 'Europe/Madrid');
  return Array.from({ length: 24 }, (_, k) => ({ ms: ini + k * HORA, estado: 'ok', nubes: 10, ...cambios(k) }));
};
const luz = (horas, foto = {}, camara = cam('m3e'), mas = {}) => luzDelDia(horas, { ...toledo, foto: normalizarFoto(foto), camara, ...mas });

test('sombra: a 45° mide lo mismo que el objeto y cae al lado contrario del sol', () => {
  const s = sombra(10, 45, 135);
  cerca(s.largo, 10, 1e-9);
  assert.equal(s.hacia, 315);
  cerca(sombra(10, 26.57, 180).largo, 20, 0.02);
  assert.equal(sombra(10, 180, 200).hacia, 20);
  assert.equal(sombra(10, -1, 90).largo, Infinity);
});

test('las 00:00 de una fecha en su zona, también el día del cambio de hora', () => {
  assert.equal(inicioDia('2026-12-23', 'Europe/Madrid'), Date.parse('2026-12-22T23:00:00Z'));
  assert.equal(inicioDia('2026-06-21', 'Europe/Madrid'), Date.parse('2026-06-20T22:00:00Z'));
  assert.equal(inicioDia('2026-03-29', 'Europe/Madrid'), Date.parse('2026-03-28T23:00:00Z'));
  assert.equal(inicioDia('2026-12-23', 'Atlantic/Canary'), Date.parse('2026-12-23T00:00:00Z'));
  assert.equal(inicioDia('2026-12-23', 'Asia/Kolkata'), Date.parse('2026-12-22T18:30:00Z'));
});

test('mediodía solar: 26,7° en Toledo en el solsticio de invierno, 73,6° en el de verano', () => {
  const inv = solDelDia(inicioDia('2026-12-21', 'Europe/Madrid'), toledo.lat, toledo.lon);
  cerca(inv.maxima, 90 - toledo.lat - 23.44, 0.15);
  // 4,03° al oeste son 16 min tras las 13:00 (UTC+1), y la ecuación del tiempo resta 2.
  cerca(inv.mediodia, Date.parse('2026-12-21T12:14:30Z'), 4 * 60000);
  const ver = solDelDia(inicioDia('2026-06-21', 'Europe/Madrid'), toledo.lat, toledo.lon);
  cerca(ver.maxima, 90 - toledo.lat + 23.44, 0.15);
  const camino = recorridoSol(inicioDia('2026-12-21', 'Europe/Madrid'), toledo.lat, toledo.lon);
  assert.ok(camino.every((s) => s.elevacion >= -0.833) && camino.length > 50 && camino.length < 60);
});

test('mejor hora: la de sombra más corta de las que se puede volar', () => {
  const m = luz(dia('2026-12-23')).mejor;
  assert.ok(m.inicio <= Date.parse('2026-12-23T12:00:00Z') && m.fin >= Date.parse('2026-12-23T13:00:00Z'), 'incluye el mediodía solar');
  assert.ok(m.largo > 19 && m.largo < 21, `${m.largo}`);
  // Si a mediodía no se puede volar, la mejor de las que quedan.
  const tarde = luz(dia('2026-12-23', (k) => ({ estado: k >= 11 && k <= 13 ? 'no' : 'ok' }))).mejor;
  assert.equal(new Date(tarde.inicio).toISOString(), '2026-12-23T13:00:00.000Z');
  // El verde gana al ámbar aunque la sombra sea más larga.
  const verde = luz(dia('2026-12-23', (k) => ({ estado: k === 10 ? 'ok' : 'precaucion' }))).mejor;
  assert.equal(verde.estado, 'ok');
  assert.equal(verde.fin - verde.inicio, HORA);
  assert.equal(luz(dia('2026-12-23', () => ({ estado: 'no' }))).mejor, null);
  // Las horas que ya no sirven no se eligen, y con el sol a menos de 15° tampoco.
  assert.equal(luz(dia('2026-12-23'), {}, cam('m3e'), { sirve: (h) => h.ms >= Date.parse('2026-12-23T16:00:00Z') }).mejor, null);
});

test('con el cielo cubierto la luz es difusa: vale también con el sol bajo', () => {
  const r = luz(dia('2026-12-23', (k) => ({ nubes: k === 9 ? 100 : 10 })));
  assert.equal(r.mejor.difusa, true);
  assert.equal(new Date(r.mejor.inicio).toISOString(), '2026-12-23T08:00:00.000Z');
});

test('reflejos: en verano, con agua o cristal, se evita el mediodía', () => {
  cerca(solEnLaFoto(cam('m3e')), 48, 1, 'M3E, 84° de campo');
  const sin = luz(dia('2026-06-21')).mejor;
  const con = luz(dia('2026-06-21'), { reflejos: true }).mejor;
  assert.ok(sin.elevacion > 70 && sin.enFoto);
  assert.ok(con.elevacion < 49 && con.elevacion > 35 && !con.enFoto, `${con.elevacion}`);
  assert.ok(luz(dia('2026-12-23')).filas.every((f) => !f.enFoto), 'en invierno el sol no sube tanto');
});

test('GSD: cuadra con las fichas (P1 de 35 mm, H/80; Phantom 4 RTK, H/36,5)', () => {
  const gsd = (id, h) => planFoto(FOTO_INICIAL, cam(id), h).gsd * 100;
  cerca(gsd('p1-35', 80), 1, 0.02);
  cerca(gsd('p4rtk', 36.5), 1, 0.02);
  cerca(gsd('m3e', 100), 2.69, 0.05);
});

test('plan de vuelo: líneas, fotos, tiempo y obturador', () => {
  const r = planFoto({ ...FOTO_INICIAL, frontal: 80, lateral: 70, velocidad: 8, hectareas: 10 }, cam('m3e'), 100);
  cerca(r.huella.ancho, 141.8, 0.3);
  cerca(r.entreLineas, 42.5, 0.2);
  cerca(r.entreFotos, 21.2, 0.2);
  assert.equal(r.fotos, Math.ceil(100000 / (r.entreLineas * r.entreFotos)));
  cerca(r.minutos, 4.9, 0.1);
  assert.equal(r.obturador, Math.ceil(8 / (r.gsd / 2)));
  cerca(r.alturaPara(r.gsd * 200), 200, 1e-6);
  // Muy bajo y rápido, la cámara no da: las cuentas van a la velocidad máxima.
  const b = planFoto({ ...FOTO_INICIAL, velocidad: 15 }, cam('p4rtk'), 40);
  cerca(b.velocidad, b.entreFotos / 2.5, 1e-9);
  assert.ok(b.maxima < 15);
});

test('ajustes de foto rotos: valores de siempre; la cámara, la del dron', () => {
  for (const x of [null, undefined, 'a', [], { objeto: 'x', camara: 'nada', propia: 3 }]) assert.deepEqual(normalizarFoto(x), FOTO_INICIAL);
  assert.equal(normalizarFoto({ frontal: 100 }).frontal, 95, 'con el 100 % habría infinitas fotos');
  assert.equal(normalizarFoto({ velocidad: 0 }).velocidad, 0.5);
  assert.equal(camaraDe(FOTO_INICIAL, 'p4rtk').id, 'p4rtk');
  assert.equal(camaraDe(FOTO_INICIAL, 'neo').id, 'm3e');
  const propia = camaraDe(normalizarFoto({ camara: 'propia', propia: { sensor: 13.2, focal: 8.8, ancho: 5472, alto: 3648 } }), 'neo');
  cerca(planFoto(FOTO_INICIAL, propia, 36.5).gsd * 100, 1, 0.02);
});

test('metros por píxel del mapa: 156.543 en el ecuador con zoom 0', () => {
  cerca(metrosPorPixel(0, 0), 156543, 1);
  cerca(metrosPorPixel(60, 18), 0.2986, 0.0005);
});
