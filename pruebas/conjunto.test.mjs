import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MIN_ESCENARIOS, escenariosEnAltura, leerConjunto, probabilidadViento, urlConjunto } from '../src/motor/conjunto.js';
import { leerPrevision } from '../src/motor/meteo.js';
import { construirPrevision } from '../src/motor/prevision.js';
import { AHORA, LUGAR, respuestaConjunto, respuestaOpenMeteo } from './fixtures/sinteticos.mjs';

const H0 = Date.parse('2026-06-20T22:00:00Z');

test('conjunto: URL de la API ensemble con ICON, en m/s y horas Unix', () => {
  const u = new URL(urlConjunto(40.41678, -3.70379));
  assert.equal(u.origin, 'https://ensemble-api.open-meteo.com');
  assert.equal(u.searchParams.get('models'), 'icon_seamless');
  assert.equal(u.searchParams.get('hourly'), 'wind_speed_10m,wind_gusts_10m');
  assert.equal(u.searchParams.get('wind_speed_unit'), 'ms');
  assert.equal(u.searchParams.get('timeformat'), 'unixtime');
  assert.equal(u.searchParams.get('latitude'), '40.4168');
});

test('conjunto: control y escenarios, rachas de la hora siguiente', () => {
  const m = leerConjunto(respuestaConjunto({ miembros: 40, viento: (k, i) => i + k / 100 }));
  const e = m.get(H0 + 5 * 3600000);
  assert.equal(e.vientos.length, 40);
  assert.ok(e.vientos.includes(0.05), 'el de control (sin sufijo) cuenta');
  // La racha del tramo de las 5 sale con la etiqueta de las 6: viento de las 5 + 2.
  const k = e.vientos.indexOf(7.05);
  assert.equal(e.rachas[k], 9.05);
});

test('conjunto: basura, huecos y pocos escenarios', () => {
  assert.equal(leerConjunto(null).size, 0);
  assert.equal(leerConjunto({ hourly: { time: 'x' } }).size, 0);
  assert.equal(leerConjunto(respuestaConjunto({ miembros: MIN_ESCENARIOS - 1 })).size, 0, 'con menos de 10 no hay probabilidad');
  const j = respuestaConjunto({ miembros: 12 });
  j.hourly.wind_speed_10m_member01[0] = null;
  j.hourly.wind_speed_10m_member02[0] = 'x';
  j.hourly.wind_speed_10m_member03[0] = -4;
  assert.equal(leerConjunto(j).get(H0), undefined, 'con 9 válidos esa hora no vale');
  assert.equal(leerConjunto(j).get(H0 + 3600000).vientos.length, 12);
});

test('conjunto: a la altura de vuelo con el perfil de la principal', () => {
  const alt = escenariosEnAltura({ vientos: [4, 8], rachas: [6, null] }, 4, 6);
  assert.deepEqual(alt.vientos, [6, 12]);
  assert.deepEqual(alt.rachas, [8, null], 'mismo exceso de racha que a 10 m');
  // En calma el cociente no se dispara.
  assert.deepEqual(escenariosEnAltura({ vientos: [5], rachas: [7] }, 0.2, 0.5).vientos, [5]);
  assert.equal(escenariosEnAltura(undefined, 4, 6), null);
});

test('conjunto: probabilidad de pasar el límite y margen probable', () => {
  const vientos = Array.from({ length: 10 }, (_, i) => i + 1); // 1..10
  const rachas = vientos.map((v) => v + 1);
  const r = probabilidadViento({ vientos, rachas }, 8.5);
  assert.equal(r.n, 10);
  assert.equal(r.p, 0.3, 'pasan por racha 8 (racha 9), 9 y 10');
  assert.ok(Math.abs(r.p10 - 1.9) < 1e-9);
  assert.ok(Math.abs(r.p90 - 9.1) < 1e-9);
  assert.equal(probabilidadViento(null, 10), null);
});

test('previsión: el factor de escenarios, por dron y en ámbar/rojo según la probabilidad', () => {
  const meteo = leerPrevision(respuestaOpenMeteo({ viento: 3, racha: 5 }));
  // Hora de ahora (08:00 Z = índice 10): la mitad de los escenarios a 14 m/s.
  const k0 = 10;
  const viento = (k, m) => (k === k0 && m % 2 === 0 ? 14 : 3);
  const conjunto = leerConjunto(respuestaConjunto({ miembros: 40, viento }));
  const p = construirPrevision({ meteo, conjunto, lugar: LUGAR, ajustes: { dron: 'mini4pro', misDrones: ['mini4pro', 'm3e'] }, ahora: AHORA });
  const f = p.actual.factores.find((x) => x.id === 'escenarios');
  assert.equal(f.estado, 'precaucion', 'uno de cada dos escenarios: ámbar aunque la principal diga 3 m/s');
  assert.equal(f.valor, '50 %');
  assert.match(f.detalle, /De 40 escenarios de ICON, 20 pasan el límite/);
  assert.equal(p.actual.estado, 'precaucion');
  // La hora siguiente, tranquila: verde.
  const sig = p.dias[0].horas.find((h) => h.ms === p.actual.ms + 3600000);
  assert.equal(sig.factores.find((x) => x.id === 'escenarios').estado, 'ok');
  // Todos a 14 m/s: rojo.
  const todos = leerConjunto(respuestaConjunto({ viento: (k) => (k === k0 ? 14 : 3) }));
  const p2 = construirPrevision({ meteo, conjunto: todos, lugar: LUGAR, ajustes: { dron: 'mini4pro' }, ahora: AHORA });
  assert.equal(p2.actual.factores.find((x) => x.id === 'escenarios').estado, 'no');
  // En moto no se mira (ni se descarga).
  const pm = construirPrevision({ meteo, conjunto: todos, lugar: LUGAR, ajustes: { uso: 'moto' }, ahora: AHORA });
  assert.equal(pm.actual.factores.find((x) => x.id === 'escenarios'), undefined);
  assert.equal(pm.actual.escenarios, null, 'ni se calculan');
  // Sin conjunto, ni rastro del factor.
  const p3 = construirPrevision({ meteo, lugar: LUGAR, ajustes: {}, ahora: AHORA });
  assert.equal(p3.actual.factores.find((x) => x.id === 'escenarios'), undefined);
});
