// datos.js en Node, con fetch y localStorage de mentira.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const guardado = new Map();
globalThis.localStorage = {
  getItem: (k) => (guardado.has(k) ? guardado.get(k) : null),
  setItem: (k, v) => guardado.set(k, String(v)),
};
let respuestas = {};
let colgar = null;
const pedidas = [];
// Peticiones que no contestan hasta que la prueba lo diga.
const colgadas = [];
globalThis.fetch = async (url) => {
  pedidas.push(String(url));
  if (colgar && String(url).includes(colgar)) await new Promise((ok) => colgadas.push(ok));
  const clave = Object.keys(respuestas).find((k) => String(url).includes(k));
  if (!clave) throw new Error(`sin respuesta para ${url}`);
  const [estado, cuerpo] = respuestas[clave];
  return { ok: estado === 200, status: estado, json: async () => cuerpo, text: async () => (typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo)) };
};

const { cargarFormasEnaire, cargarMetar, cargarPrevision, cargarPrevisionPorPartes, cargarSatelites, leerDescarga } = await import('../src/app/datos.js');
const { respuestaConjunto, respuestaOpenMeteo, respuestaWN3 } = await import('./fixtures/sinteticos.mjs');
const sat = (epoca, nombre = 'GPS-1') => ({ nombre, constelacion: 'GPS', epoca, n: 2.0056, e: 0.01, i: 55, raan: 1, argp: 2, M: 3 });
const omm = { OBJECT_NAME: 'GPS NUEVO', EPOCH: new Date().toISOString().replace('Z', ''), MEAN_MOTION: 2.0056, ECCENTRICITY: 0.01, INCLINATION: 55, RA_OF_ASC_NODE: 1, ARG_OF_PERICENTER: 2, MEAN_ANOMALY: 3 };

test('órbitas recientes del despliegue: se usan sin molestar a CelesTrak', async () => {
  guardado.clear();
  pedidas.length = 0;
  respuestas = { 'data/gnss.json': [200, { actualizado: new Date().toISOString(), satelites: [sat(Date.now() - 86400000)] }] };
  const r = await cargarSatelites();
  assert.equal(r.origen, 'despliegue');
  assert.equal(pedidas.some((u) => u.includes('celestrak')), false);
});

test('órbitas del despliegue de hace días: el móvil las pide a CelesTrak', async () => {
  guardado.clear();
  pedidas.length = 0;
  respuestas = {
    'data/gnss.json': [200, { actualizado: new Date().toISOString(), satelites: [sat(Date.now() - 10 * 86400000)] }],
    'GROUP=gps-ops': [200, [omm]],
    celestrak: [503, {}],
  };
  const r = await cargarSatelites();
  assert.equal(r.origen, 'celestrak');
  assert.equal(r.satelites[0].nombre, 'GPS NUEVO');
});

test('una fecha de guardado rota no tumba la carga', async () => {
  guardado.clear();
  guardado.set('drone-forecast:orbitas', JSON.stringify({ guardado: 'basura', satelites: [sat(Date.now())] }));
  respuestas = { 'data/gnss.json': [404, {}], celestrak: [503, {}] };
  const r = await cargarSatelites();
  assert.equal(r.origen, 'guardadas');
  assert.equal(r.actualizado, null);
});

test('formas de ENAIRE: una capa cortada por el tope (exceededTransferLimit) no cuenta como completa', async () => {
  const zona = { attributes: { identifier: 'A', type: 'PROHIBITED' }, geometry: { rings: [[[0, 0], [1, 0], [1, 1]]] } };
  respuestas = {
    'FeatureServer/2/query': [200, { features: [zona], exceededTransferLimit: true }],
    'FeatureServer/0/query': [200, { features: [] }],
    'FeatureServer/3/query': [500, {}],
  };
  const r = await cargarFormasEnaire({ oeste: -4, sur: 40, este: -3, norte: 41 }, 0.001);
  assert.deepEqual(r.cortadas, ['Aeronáutica']);
  assert.deepEqual(r.fallidas, ['Urbana']);
  assert.equal(r.zonas.length, 1);
  assert.equal(r.error, false);
});

test('formas de ENAIRE: se pueden cancelar (el mapa cancela lo que ya no se mira)', async () => {
  const fetchAntes = globalThis.fetch;
  const vistas = [];
  globalThis.fetch = async (url, op) => {
    vistas.push(op?.signal);
    return new Promise((_, mal) => op.signal.addEventListener('abort', () => mal(op.signal.reason)));
  };
  try {
    const cancelar = new AbortController();
    const prometida = cargarFormasEnaire({ oeste: -4, sur: 40, este: -3, norte: 41 }, 0.001, cancelar.signal);
    cancelar.abort();
    const r = await prometida;
    assert.equal(r.error, true, 'cancelado: ninguna capa llega');
    assert.equal(vistas.length, 3);
  } finally {
    globalThis.fetch = fetchAntes;
  }
});

test('previsión del dron: si Open-Meteo rechaza un modelo, el acuerdo se pide con los de siempre; un conjunto que falla no tumba los demás', async () => {
  pedidas.length = 0;
  const consenso = { hourly: { time: [1, 2], wind_speed_10m_gfs_seamless: [3, 4], wind_speed_10m_icon_seamless: [3, 5] } };
  respuestas = {
    'models=google_weathernext2_ensemble': [500, {}],
    'models=ecmwf_ifs025&': [200, respuestaConjunto({ miembros: 51 })],
    'models=icon_seamless&': [200, respuestaConjunto({ miembros: 40 })],
    ukmo_seamless: [400, { error: true, reason: 'Invalid model' }],
    'meteofrance_seamless&': [200, consenso],
    '/v1/elevation': [200, { elevation: Array(17).fill(600) }],
    '/v1/forecast?': [200, respuestaOpenMeteo()],
  };
  const crudo = await cargarPrevision(40, -3);
  assert.deepEqual(crudo.consenso, consenso, 'segunda petición, sin el modelo rechazado');
  assert.equal(pedidas.filter((u) => u.includes('models=ecmwf_ifs025,gfs')).length, 2);
  assert.deepEqual(Object.keys(crudo.conjunto).sort(), ['ecmwf_ifs025', 'icon_seamless']);
  const d = leerDescarga(crudo);
  assert.equal(d.conjunto.values().next().value.length, 2, 'dos modelos por hora');
  assert.equal(d.consenso.size, 2);
  // En moto, nada de esto.
  pedidas.length = 0;
  await cargarPrevision(40, -3, { conConsenso: false });
  assert.deepEqual(pedidas.map((u) => new URL(u).pathname), ['/v1/forecast']);
});

test('WeatherNext 3: se prueba cada sitio posible de su API hasta que uno responde, y se recuerda', async () => {
  pedidas.length = 0;
  const wn3 = respuestaWN3();
  const consenso = { hourly: { time: wn3.hourly.time, wind_speed_10m_gfs_seamless: wn3.hourly.time.map(() => 5), wind_speed_10m_icon_seamless: wn3.hourly.time.map(() => 4) } };
  respuestas = {
    '/v1/ensemble_mean?': [200, wn3],
    // El primer sitio responde, pero sin los datos de WeatherNext 3: cuenta como fallo.
    weathernext3: [200, { hourly: { time: [] } }],
    'ensemble-api': [500, {}],
    'models=ecmwf_ifs025,gfs': [200, consenso],
    '/v1/elevation': [200, { elevation: Array(17).fill(600) }],
    '/v1/forecast?': [200, respuestaOpenMeteo()],
  };
  const crudo = await cargarPrevision(40, -3);
  assert.deepEqual(Object.keys(crudo.conjunto), ['google_weathernext3_ensemble_mean']);
  const d = leerDescarga(crudo);
  const hora = d.consenso.get(wn3.hourly.time[5] * 1000);
  assert.deepEqual(hora.valores, { gfs_seamless: 5, icon_seamless: 4, google_weathernext3_ensemble_mean: 3 }, 'su media, al acuerdo entre modelos');
  assert.equal(hora.dispersion, 2);
  pedidas.length = 0;
  await cargarPrevision(40, -3);
  assert.equal(pedidas.filter((u) => u.includes('weathernext3')).length, 1, 'a la segunda va directo al sitio bueno');
});

test('por partes: la previsión principal llega sin esperar a un modelo lento', async () => {
  respuestas = {
    'ensemble-api': [200, respuestaConjunto({ miembros: 10 })],
    'models=ecmwf_ifs025,gfs': [200, { hourly: { time: [1], wind_speed_10m_gfs_seamless: [3] } }],
    '/v1/elevation': [200, { elevation: Array(17).fill(600) }],
    '/v1/forecast?': [200, respuestaOpenMeteo()],
  };
  colgar = 'ensemble-api';
  colgadas.length = 0;
  const { base, resto } = cargarPrevisionPorPartes(40, -3);
  let listo = false;
  resto.then(() => (listo = true));
  const meteo = await base;
  assert.ok(meteo.hourly, 'la principal, ya');
  const d = leerDescarga({ meteo });
  assert.equal(d.consenso.size, 0, 'sin el resto, la previsión se lee igual');
  assert.equal(d.relieve, null);
  await new Promise((ok) => setTimeout(ok, 20));
  assert.equal(listo, false, 'los escenarios siguen en camino');
  colgar = null;
  colgadas.forEach((ok) => ok());
  const extras = await resto;
  assert.ok(extras.conjunto && extras.consenso && extras.relieve, 'y luego llega todo');
  // Si la principal falla, se sabe en seguida (el resto no la retiene).
  respuestas['/v1/forecast?'] = [500, {}];
  colgar = 'ensemble-api';
  const otra = cargarPrevisionPorPartes(40, -3);
  await assert.rejects(otra.base, /HTTP 500/);
  colgar = null;
  colgadas.forEach((ok) => ok());
  await otra.resto;
});

test('METAR: cada fuente en orden hasta que una trae el de la estación; y lo que daban los modelos allí', async () => {
  const ahora = new Date();
  const dd = (n) => String(n).padStart(2, '0');
  // Un METAR de Getafe de hace unos minutos (redondeado a la media hora).
  const obs = new Date(Math.floor((ahora.getTime() - 5 * 60000) / 1800000) * 1800000);
  const raw = `LEGT ${dd(obs.getUTCDate())}${dd(obs.getUTCHours())}${dd(obs.getUTCMinutes())}Z 24014G24KT CAVOK 20/05 Q1018=`;
  const t0 = Math.floor(ahora.getTime() / 3600000) * 3600 - 2 * 3600;
  const horas = Array.from({ length: 6 }, (_, k) => t0 + k * 3600);
  const modelos = { hourly: { time: horas, wind_speed_10m_ecmwf_ifs025: horas.map(() => 3), wind_speed_10m_gfs_seamless: horas.map(() => 4), wind_speed_10m_icon_seamless: horas.map(() => 5) } };
  respuestas = {
    'supabase.co/functions/v1/metar': [502, 'NOAA: HTTP 500'],
    'mesonet.agron.iastate.edu/api': [500, {}],
    'api.met.no': [200, 'LEMD 211000Z 24005KT='],
    'aviationweather.gov': [200, [{ icaoId: 'LEGT', rawOb: raw }]],
    'past_days=1': [200, modelos],
  };
  pedidas.length = 0;
  const m = await cargarMetar(40.3, -3.73, 650);
  assert.equal(m.icao, 'LEGT');
  assert.deepEqual(m.intentos, ['proxy HTTP 502', 'iem HTTP 500', 'metno sin METAR reciente', 'awc ok']);
  assert.ok(pedidas.some((u) => u.includes('latitude=40.2940') && u.includes('past_days=1')), 'los modelos, en el aeropuerto');
  const d = leerDescarga({ meteo: respuestaOpenMeteo(), metar: m }, { lat: 40.3, lon: -3.73 });
  assert.equal(d.observacion.estacion.icao, 'LEGT');
  assert.ok(Math.abs(d.observacion.viento - 14 * 0.514444) < 1e-9);
  assert.ok(Math.abs(d.observacion.modelo10 - 4.4) < 1e-9, 'la media de los tres modelos allí (4) y un 10 %');
  assert.deepEqual(d.metar, { icao: 'LEGT', intentos: m.intentos, fuente: 'awc' });
  // Si ninguna deja (CORS), se dice y no pasa nada.
  respuestas = { 'past_days=1': [200, modelos] };
  const nada = await cargarMetar(40.3, -3.73, 650);
  assert.deepEqual(nada.intentos, ['proxy bloqueada', 'iem bloqueada', 'metno bloqueada', 'awc bloqueada']);
  assert.equal(leerDescarga({ meteo: respuestaOpenMeteo(), metar: nada }, { lat: 40.3, lon: -3.73 }).observacion, null);
  // Lejos de todo aeropuerto, ni se intenta.
  pedidas.length = 0;
  assert.deepEqual(await cargarMetar(39.5, -4.8, 700), { icao: null, intentos: [] });
  assert.equal(pedidas.length, 0);
});

test('METAR: nuestro intermediario va primero, con todos los cercanos; vale el primero con dato reciente', async () => {
  const dd = (n) => String(n).padStart(2, '0');
  const raw = (icao, min) => {
    const ob = new Date(Date.now() - min * 60000);
    return `METAR ${icao} ${dd(ob.getUTCDate())}${dd(ob.getUTCHours())}${dd(ob.getUTCMinutes())}Z 24010KT CAVOK 20/05 Q1018=\n`;
  };
  const t0 = Math.floor(Date.now() / 3600000) * 3600 - 3 * 3600;
  const horas = Array.from({ length: 6 }, (_, k) => t0 + k * 3600);
  const modelos = { hourly: { time: horas, wind_speed_10m_a: horas.map(() => 3), wind_speed_10m_b: horas.map(() => 4), wind_speed_10m_c: horas.map(() => 5) } };
  // Getafe cerró hace tres horas; Cuatro Vientos emite. Y un modelo retirado:
  // la petición entera se rechaza y se repite con los de siempre.
  respuestas = { 'supabase.co/functions/v1/metar?ids=LEGT,': [200, raw('LEGT', 180) + raw('LECU', 10)], ukmo_seamless: [400, {}], 'past_days=1': [200, modelos] };
  pedidas.length = 0;
  const m = await cargarMetar(40.3, -3.73, 650);
  assert.equal(m.icao, 'LECU');
  assert.deepEqual(m.intentos, ['proxy ok']);
  assert.equal(m.modelo.hourly.time.length, 2, 'se guardan solo las dos horas que hacen falta');
  assert.equal(pedidas.filter((u) => /mesonet|met\.no|aviationweather/.test(u)).length, 0, 'con el primero basta');
  // Si contesta y ninguno es reciente, no se pregunta a los demás: sale de la misma fuente.
  respuestas = { 'supabase.co/functions/v1/metar': [200, raw('LEGT', 180)] };
  assert.deepEqual((await cargarMetar(40.3, -3.73, 650)).intentos, ['proxy sin METAR reciente']);
});

test('planes y favoritos: con el acuerdo entre modelos y el relieve dentro, como la pantalla', async () => {
  const { construirPrevision } = await import('../src/motor/prevision.js');
  const { ventanasManana } = await import('../src/motor/aviso.js');
  const { AHORA } = await import('./fixtures/sinteticos.mjs');
  const { cargarSoloPrevision, cargarPrevisionVarios } = await import('../src/app/datos.js');
  const base = respuestaOpenMeteo({ viento: 3 });
  const t = base.hourly.time;
  const nueve = t.map(() => 9);
  const consenso = { hourly: { time: t, wind_speed_10m_a: base.hourly.wind_speed_10m, wind_speed_10m_b: nueve, wind_speed_10m_c: nueve, wind_speed_10m_d: nueve, wind_speed_10m_e: nueve } };
  respuestas = { 'models=': [200, consenso], '/v1/elevation': [200, { elevation: [800, ...Array(16).fill(600)] }], '/v1/forecast': [200, base] };
  const lugar = { nombre: 'Casa', lat: 41.11, lon: -3.11 };
  const meteo = await cargarSoloPrevision(lugar.lat, lugar.lon);
  // El principal ve 3 m/s; cuatro de cinco modelos, 9: no se avisa de una ventana verde.
  assert.equal(ventanasManana([{ lugar, meteo }], { ajustes: {}, ahora: AHORA }).length, 0);
  const p = construirPrevision({ meteo, lugar, ajustes: {}, ahora: AHORA });
  assert.ok(Math.abs(p.actual.viento10 - 9.9) < 1e-9, 'el 9 de los modelos y un 10 %');
  assert.ok(p.relieve.factor > 1.1, 'y en lo alto del cerro, con su aceleración');
  // En moto no se piden (son datos móviles) y el relieve ya visto no se repite.
  pedidas.length = 0;
  assert.equal((await cargarSoloPrevision(lugar.lat, lugar.lon, { conConsenso: false })).consenso, undefined);
  assert.equal(pedidas.length, 1);
  await cargarSoloPrevision(lugar.lat, lugar.lon);
  assert.equal(pedidas.filter((u) => u.includes('elevation')).length, 0);
  // Varios puntos: cada uno con lo suyo; si el acuerdo falla, sigue la previsión.
  respuestas = { 'models=': [200, [consenso, { hourly: { time: t, wind_speed_10m_a: nueve, wind_speed_10m_b: nueve } }]], '/v1/elevation': [500, {}], '/v1/forecast': [200, [base, base]] };
  const dos = await cargarPrevisionVarios([{ lat: 41.2, lon: -3 }, { lat: 41.3, lon: -3 }]);
  assert.deepEqual(dos.map((m) => m.consenso.get(t[0] * 1000).modelos), [5, 2]);
  assert.equal(dos[0].relieve, undefined);
  respuestas['models='] = [500, {}];
  assert.equal((await cargarPrevisionVarios([{ lat: 41.2, lon: -3 }, { lat: 41.3, lon: -3 }])).length, 2);
});
