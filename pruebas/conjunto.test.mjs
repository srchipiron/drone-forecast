import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MIN_ESCENARIOS, MODELOS_CONJUNTO, URLS_WN3, WN3, escenariosDePercentiles, leerWN3, urlWN3, escenariosEnAltura, leerConjunto, leerConjuntos, probabilidadViento, urlConjunto } from '../src/motor/conjunto.js';
import { leerPrevision, sumarAlConsenso } from '../src/motor/meteo.js';
import { construirPrevision } from '../src/motor/prevision.js';
import { AHORA, LUGAR, respuestaConjunto, respuestaOpenMeteo, respuestaWN3 } from './fixtures/sinteticos.mjs';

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
  // El viento del tramo de 5 a 6: el mayor de los dos extremos (el de las 6).
  assert.ok(e.vientos.includes(0.06), 'el de control (sin sufijo) cuenta');
  // La racha del tramo de las 5 sale con la etiqueta de las 6: viento de las 5 + 2.
  const k = e.vientos.indexOf(7.06);
  assert.equal(e.rachas[k], 9.05);
});

test('conjunto: basura, huecos y pocos escenarios', () => {
  assert.equal(leerConjunto(null).size, 0);
  assert.equal(leerConjunto({ hourly: { time: 'x' } }).size, 0);
  assert.equal(leerConjunto(respuestaConjunto({ miembros: MIN_ESCENARIOS - 1 })).size, 0, 'con menos de 10 no hay probabilidad');
  const j = respuestaConjunto({ miembros: 12 });
  // Sin dato en los dos extremos del tramo (si falta uno, vale el otro).
  for (const i of [0, 1]) {
    j.hourly.wind_speed_10m_member01[i] = null;
    j.hourly.wind_speed_10m_member02[i] = 'x';
    j.hourly.wind_speed_10m_member03[i] = -4;
  }
  assert.equal(leerConjunto(j).get(H0), undefined, 'con 9 válidos esa hora no vale');
  assert.equal(leerConjunto(j).get(H0 + 3600000).vientos.length, 12, 'el final del tramo sí está');
  assert.equal(leerConjunto(j).get(H0 + 2 * 3600000).vientos.length, 12);
});

test('conjunto: modelos cada 6 h, interpolados hora a hora; la racha, la del periodo que acaba después', () => {
  const j = respuestaConjunto({ miembros: 12, viento: (k) => k });
  // Como un modelo de 6 en 6 h: solo quedan los datos de las horas 0, 6, 12…
  for (const [k, serie] of Object.entries(j.hourly)) if (k !== 'time') j.hourly[k] = serie.map((v, i) => (i % 6 ? null : v));
  const m = leerConjunto(j);
  // A medio camino entre 0 y 6 (3 a las 3, 4 a las 4): el tramo, el mayor.
  assert.equal(m.get(H0 + 3 * 3600000).vientos[0], 4, 'interpolado entre 0 y 6');
  // Racha del tramo de las 3: la del dato de las 6 (máximo de 0 a 6): viento de la hora 5 + 2.
  assert.equal(m.get(H0 + 3 * 3600000).rachas[0], 7);
  // Un hueco de más de 6 h no se rellena.
  const j2 = respuestaConjunto({ miembros: 12 });
  for (const [k, serie] of Object.entries(j2.hourly)) if (k !== 'time') j2.hourly[k] = serie.map((v, i) => (i > 0 && i < 8 ? null : v));
  assert.equal(leerConjunto(j2).get(H0 + 3 * 3600000), undefined);
});

test('conjunto: tres modelos juntos; si uno no llega, los otros; lo guardado por la 0.53 se sigue leyendo', () => {
  assert.deepEqual(MODELOS_CONJUNTO.map((m) => m.id), ['icon_seamless', 'ecmwf_ifs025', 'google_weathernext2_ensemble']);
  const todos = leerConjuntos({ icon_seamless: respuestaConjunto({ miembros: 40 }), ecmwf_ifs025: respuestaConjunto({ miembros: 51 }), google_weathernext2_ensemble: respuestaConjunto({ miembros: 64 }) });
  assert.deepEqual(todos.get(H0).map((g) => [g.modelo, g.vientos.length]), [['icon_seamless', 40], ['ecmwf_ifs025', 51], ['google_weathernext2_ensemble', 64]]);
  const sinUno = leerConjuntos({ icon_seamless: respuestaConjunto(), google_weathernext2_ensemble: { error: true, reason: 'x' } });
  assert.deepEqual(sinUno.get(H0).map((g) => g.modelo), ['icon_seamless']);
  assert.deepEqual(leerConjuntos(respuestaConjunto()).get(H0).map((g) => g.modelo), ['icon_seamless'], 'caché de la 0.53');
  assert.equal(leerConjuntos(null).size, 0);
});

test('conjunto: a la altura de vuelo, lo que cada escenario se aparta de la principal', () => {
  const [alt] = escenariosEnAltura([{ modelo: 'icon_seamless', vientos: [4, 8], rachas: [6, null] }], 4, 6, null, 1.5);
  assert.deepEqual(alt.vientos, [6, 12]);
  assert.deepEqual(alt.rachas, [8, null], 'mismo exceso de racha que a 10 m');
  // Un modelo sin rachas toma el exceso de racha de la principal (7 − 4 = 3).
  const [sin] = escenariosEnAltura([{ modelo: 'x', vientos: [4, 8], rachas: [null, null] }], 4, 6, 7, 1.5);
  assert.deepEqual(sin.rachas, [9, 15]);
  // Noche en calma con viento arriba (1,2 abajo, 7 a 120 m): un escenario con
  // 1,3 m/s más abajo no puede volverse el doble arriba (daba 14,6).
  const [noche] = escenariosEnAltura([{ modelo: 'x', vientos: [2.5], rachas: [null] }], 1.2, 7);
  assert.ok(noche.vientos[0] > 8 && noche.vientos[0] < 9.5, `${noche.vientos[0]}`);
  assert.deepEqual(escenariosEnAltura([{ modelo: 'x', vientos: [5], rachas: [7] }], null, null)[0].vientos, [5], 'sin principal, tal cual');
  assert.equal(escenariosEnAltura(undefined, 4, 6), null);
});

test('conjunto: probabilidad con el mismo peso por modelo y margen probable', () => {
  const vientos = Array.from({ length: 10 }, (_, i) => i + 1); // 1..10
  const r = probabilidadViento([{ modelo: 'a', vientos, rachas: vientos.map((v) => v + 1) }], 8.5);
  assert.equal(r.n, 10);
  assert.equal(r.p, 0.3, 'pasan por racha 8 (racha 9), 9 y 10');
  assert.equal(r.p10, 1);
  assert.equal(r.p90, 9);
  // Dos modelos: uno con 10 escenarios que pasan todos, otro con 90 que no pasa ninguno: 50 %, no 10 %.
  const muchos = Array(90).fill(2);
  const r2 = probabilidadViento([{ modelo: 'a', vientos: Array(10).fill(20), rachas: Array(10).fill(null) }, { modelo: 'b', vientos: muchos, rachas: muchos }], 10);
  assert.equal(r2.p, 0.5);
  assert.deepEqual(r2.modelos.map((m) => m.p), [1, 0]);
  assert.equal(r2.p90, 20, 'el 10 % más fuerte, con pesos: el modelo a pesa la mitad');
  assert.equal(probabilidadViento(null, 10), null);
});

test('previsión: el factor de escenarios, por dron y en ámbar/rojo según la probabilidad', () => {
  const meteo = leerPrevision(respuestaOpenMeteo({ viento: 3, racha: 5 }));
  // Hora de ahora (08:00 Z = índice 10): la mitad de los escenarios a 14 m/s.
  const k0 = 10;
  const viento = (k, m) => (k === k0 && m % 2 === 0 ? 14 : 3);
  const conjunto = leerConjuntos({ icon_seamless: respuestaConjunto({ miembros: 40, viento }), ecmwf_ifs025: respuestaConjunto({ miembros: 51, viento }) });
  const p = construirPrevision({ meteo, conjunto, lugar: LUGAR, ajustes: { dron: 'mini4pro', misDrones: ['mini4pro', 'm3e'] }, ahora: AHORA });
  const f = p.actual.factores.find((x) => x.id === 'escenarios');
  assert.equal(f.estado, 'precaucion', 'uno de cada dos escenarios: ámbar aunque la principal diga 3 m/s');
  assert.equal(f.valor, '50 %');
  assert.match(f.detalle, /en 91 escenarios: ICON 50 % \(40\) · ECMWF 51 % \(51\)/);
  assert.equal(p.actual.estado, 'precaucion');
  // La hora siguiente, tranquila: verde.
  const sig = p.dias[0].horas.find((h) => h.ms === p.actual.ms + 3600000);
  assert.equal(sig.factores.find((x) => x.id === 'escenarios').estado, 'ok');
  // Todos a 14 m/s: rojo.
  const todos = leerConjuntos({ icon_seamless: respuestaConjunto({ viento: (k) => (k === k0 ? 14 : 3) }) });
  const p2 = construirPrevision({ meteo, conjunto: todos, lugar: LUGAR, ajustes: { dron: 'mini4pro' }, ahora: AHORA });
  assert.equal(p2.actual.factores.find((x) => x.id === 'escenarios').estado, 'no');
  // En moto no se mira (ni se calcula).
  const pm = construirPrevision({ meteo, conjunto: todos, lugar: LUGAR, ajustes: { uso: 'moto' }, ahora: AHORA });
  assert.equal(pm.actual.factores.find((x) => x.id === 'escenarios'), undefined);
  assert.equal(pm.actual.escenarios, null, 'ni se calculan');
  // Sin conjunto, ni rastro del factor.
  const p3 = construirPrevision({ meteo, lugar: LUGAR, ajustes: {}, ahora: AHORA });
  assert.equal(p3.actual.factores.find((x) => x.id === 'escenarios'), undefined);
});

test('WeatherNext 3: URL con media y percentiles, en los dos sitios posibles de la API', () => {
  assert.equal(URLS_WN3.length, 2);
  for (const base of URLS_WN3) {
    const u = new URL(urlWN3(40, -3, base));
    assert.equal(u.origin, 'https://ensemble-api.open-meteo.com', 'el mismo servidor que ya deja la CSP');
    assert.equal(u.searchParams.get('models'), 'google_weathernext3_ensemble_mean');
    assert.equal(u.searchParams.get('hourly'), 'wind_speed_10m,wind_speed_10m_p10,wind_speed_10m_p25,wind_speed_10m_p50,wind_speed_10m_p75,wind_speed_10m_p90');
  }
});

test('WeatherNext 3: 20 escenarios equivalentes desde los percentiles', () => {
  const e = escenariosDePercentiles([2, 3, 4, 5, 6]);
  assert.equal(e.length, 20);
  for (let i = 1; i < 20; i++) assert.ok(e[i] >= e[i - 1], 'crecientes');
  // 2 de 20 por debajo de P10 y 2 por encima de P90, como debe ser.
  assert.equal(e.filter((v) => v < 2).length, 2);
  assert.equal(e.filter((v) => v > 6).length, 2);
  // La mediana, entre los dos centrales.
  assert.ok(e[9] < 4 && e[10] > 4);
  assert.equal(escenariosDePercentiles([2, 3, null, 5, 6]), null);
  assert.equal(escenariosDePercentiles([2, 3, 4, 3, 6]), null, 'percentiles que no crecen: datos rotos');
  assert.ok(escenariosDePercentiles([0, 0, 0.2, 0.5, 1]).every((v) => v >= 0), 'nunca viento negativo');
});

test('WeatherNext 3: media al acuerdo entre modelos y percentiles a la probabilidad', () => {
  const j = respuestaWN3({ media: (k) => (k === 10 ? 9 : 3), p: (k) => (k === 10 ? [6, 8, 10, 12, 14] : [2, 2.5, 3, 3.5, 4]) });
  const { media, escenarios } = leerWN3(j);
  assert.equal(media.get(H0 + 10 * 3600000), 9);
  assert.equal(escenarios.get(H0 + 10 * 3600000).vientos.length, 20);
  // Con el nombre del modelo detrás de cada variable, también.
  const conSufijo = { hourly: Object.fromEntries(Object.entries(j.hourly).map(([k, v]) => [k === 'time' ? k : `${k}_${WN3}`, v])) };
  assert.equal(leerWN3(conSufijo).media.get(H0), 3);
  assert.equal(leerWN3({ error: true }).media.size, 0);
  // Al acuerdo: un modelo más, con la dispersión rehecha.
  const consenso = new Map([[H0 + 10 * 3600000, { dispersion: 1, modelos: 2, valores: { gfs_seamless: 3, icon_seamless: 4 }, rachas: { gfs_seamless: 5 } }]]);
  const c = sumarAlConsenso(consenso, WN3, media).get(H0 + 10 * 3600000);
  assert.equal(c.modelos, 3);
  assert.equal(c.dispersion, 6);
  assert.deepEqual(c.rachas, { gfs_seamless: 5 }, 'las rachas de los otros se quedan');
  assert.equal(sumarAlConsenso(new Map(), WN3, media).get(H0).dispersion, null, 'solo con él no hay acuerdo que medir');
  // A la probabilidad: un grupo más, con el mismo peso; sin rachas toma el exceso de la principal.
  const meteo = leerPrevision(respuestaOpenMeteo({ viento: 3, racha: 5 }));
  const conjunto = leerConjuntos({ icon_seamless: respuestaConjunto(), [WN3]: j });
  const p = construirPrevision({ meteo, conjunto, lugar: LUGAR, ajustes: { dron: 'mini4pro', altitud: 10 }, ahora: AHORA });
  const f = p.actual.factores.find((x) => x.id === 'escenarios');
  assert.match(f.detalle, /ICON 0 % \(40\) · WeatherNext 3 \d+ % \(20\)/);
});

test('acuerdo entre modelos: con más modelos hace falta más distancia para «discrepan»', async () => {
  const { umbralDiscrepancia } = await import('../src/motor/veredicto.js');
  assert.equal(umbralDiscrepancia(4), 4, 'el criterio de siempre con 4');
  assert.ok(Math.abs(umbralDiscrepancia(6) - 4.92) < 0.01);
  assert.ok(umbralDiscrepancia(2) < 2.3);
  const meteo = leerPrevision(respuestaOpenMeteo({ viento: 3, racha: 5 }));
  const ms = Date.parse('2026-06-21T08:00:00Z');
  const con = (valores) => new Map([[ms, { dispersion: Math.max(...Object.values(valores)) - Math.min(...Object.values(valores)), modelos: Object.keys(valores).length, valores, rachas: {} }]]);
  const estado = (c) => construirPrevision({ meteo, consenso: c, lugar: LUGAR, ajustes: {}, ahora: AHORA }).actual.factores.find((x) => x.id === 'consenso').estado;
  assert.equal(estado(con({ a: 2, b: 3, c: 4, d: 6.5 })), 'precaucion', '4,5 m/s entre 4 modelos');
  assert.equal(estado(con({ a: 2, b: 3, c: 4, d: 6.5, e: 4, f: 3 })), 'ok', 'la misma distancia entre 6 no es tanto');
});
