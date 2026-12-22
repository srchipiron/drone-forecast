// El viento MEDIDO en el aeropuerto más cercano (METAR) para corregir la
// previsión de las próximas horas. Los modelos aciertan la tendencia, pero
// en un sitio concreto se equivocan de forma persistente unas horas (el
// viento que se encajona, una brisa que llega antes): si ahora mismo el
// aeropuerto mide más viento del que daban los modelos allí, lo más probable
// es que en las próximas horas también sople más. Es lo que hace el LAMP de
// la NOAA (Localized Aviation MOS Program): mezclar la última observación con
// el modelo, con mucho peso en las primeras horas y poco después.
//
// Puro: la descarga está en app/datos.js. Lo que llega se valida aquí.

import { mezclaViento } from './viento.js';

const NUDO = 0.514444;
const HORA = 3600000;

// Aeropuertos y bases con METAR en España, Gibraltar y Melilla:
// [ICAO, nombre, lat, lon, altitud en m], contrastados con OurAirports y
// OpenFlights. Los que cierran de noche no emiten: por eso se piden varios.
// Cuatro Vientos y Logroño salen con dos indicativos según la fuente.
export const ESTACIONES = [
  ['LEMD', 'Madrid-Barajas', 40.472, -3.561, 609],
  ['LEVS', 'Madrid-Cuatro Vientos', 40.371, -3.785, 687],
  ['LECU', 'Madrid-Cuatro Vientos', 40.371, -3.785, 692],
  ['LETO', 'Torrejón', 40.497, -3.446, 617],
  ['LEGT', 'Getafe', 40.294, -3.724, 620],
  ['LEBL', 'Barcelona', 41.297, 2.078, 4],
  ['LELL', 'Sabadell', 41.521, 2.105, 148],
  ['LEGE', 'Girona', 41.901, 2.76, 143],
  ['LERS', 'Reus', 41.147, 1.167, 71],
  ['LEDA', 'Lleida', 41.728, 0.535, 352],
  ['LEVC', 'Valencia', 39.489, -0.482, 69],
  ['LECH', 'Castellón', 40.214, 0.073, 354],
  ['LEAL', 'Alicante', 38.282, -0.558, 43],
  ['LEMI', 'Región de Murcia', 37.803, -1.125, 194],
  ['LELC', 'San Javier', 37.775, -0.812, 3],
  ['LERI', 'Alcantarilla', 37.951, -1.23, 76],
  ['LEAM', 'Almería', 36.844, -2.37, 21],
  ['LEGR', 'Granada', 37.189, -3.777, 567],
  ['LEGA', 'Armilla', 37.133, -3.636, 686],
  ['LEMG', 'Málaga', 36.675, -4.499, 16],
  ['LEZL', 'Sevilla', 37.418, -5.893, 34],
  ['LEMO', 'Morón', 37.175, -5.616, 87],
  ['LEBA', 'Córdoba', 37.842, -4.849, 90],
  ['LEJR', 'Jerez', 36.745, -6.06, 28],
  ['LERT', 'Rota', 36.645, -6.349, 26],
  ['LXGB', 'Gibraltar', 36.151, -5.35, 5],
  ['LEBZ', 'Badajoz', 38.891, -6.821, 185],
  ['LESA', 'Salamanca', 40.952, -5.502, 790],
  ['LEVD', 'Valladolid', 41.706, -4.852, 846],
  ['LELN', 'León', 42.589, -5.656, 916],
  ['LEBG', 'Burgos', 42.358, -3.62, 891],
  ['LEAB', 'Albacete', 38.948, -1.864, 702],
  ['LERL', 'Ciudad Real', 38.856, -3.97, 680],
  ['LETL', 'Teruel', 40.403, -1.218, 1029],
  ['LEZG', 'Zaragoza', 41.666, -1.042, 263],
  ['LEHC', 'Huesca', 42.076, -0.316, 541],
  ['LELO', 'Logroño', 42.461, -2.322, 353],
  ['LERJ', 'Logroño', 42.461, -2.322, 354],
  ['LEPP', 'Pamplona', 42.77, -1.646, 459],
  ['LEVT', 'Vitoria', 42.883, -2.724, 513],
  ['LEBB', 'Bilbao', 43.301, -2.911, 42],
  ['LESO', 'San Sebastián', 43.356, -1.791, 5],
  ['LEXJ', 'Santander', 43.427, -3.82, 5],
  ['LEAS', 'Asturias', 43.564, -6.035, 127],
  ['LECO', 'A Coruña', 43.302, -8.377, 98],
  ['LEST', 'Santiago', 42.896, -8.415, 370],
  ['LEVX', 'Vigo', 42.232, -8.627, 262],
  ['LEPA', 'Palma', 39.552, 2.739, 8],
  ['LEMH', 'Menorca', 39.863, 4.219, 91],
  ['LEIB', 'Ibiza', 38.873, 1.373, 6],
  ['GCLP', 'Gran Canaria', 27.932, -15.387, 24],
  ['GCXO', 'Tenerife Norte', 28.483, -16.342, 632],
  ['GCTS', 'Tenerife Sur', 28.045, -16.573, 64],
  ['GCRR', 'Lanzarote', 28.946, -13.605, 14],
  ['GCFV', 'Fuerteventura', 28.453, -13.864, 25],
  ['GCLA', 'La Palma', 28.626, -17.756, 33],
  ['GCHI', 'El Hierro', 27.815, -17.887, 31],
  ['GCGM', 'La Gomera', 28.03, -17.215, 220],
  ['GEML', 'Melilla', 35.28, -2.956, 47],
].map(([icao, nombre, lat, lon, altitud]) => ({ icao, nombre, lat, lon, altitud }));

// El radio, el desnivel y la vigencia son criterio propio, prudente.
// Un viento medido dice poco a decenas de km o en otro piso del relieve (por
// encima o por debajo de una inversión): 30 km y 300 m de desnivel.
export const RADIO_KM = 30;
export const DESNIVEL_MAX = 300;
// Un METAR se emite cada media hora (o cada hora): con más de 90 minutos es
// que falta alguno y ya no dice cómo está ahora.
export const VIGENCIA = 90 * 60000;
// Cuánto dura la corrección: se va con una exponencial de 3 h (en 3 h queda
// el 37 %, en 6 h el 14 %, a las 12 h nada). El error de un modelo en un sitio
// se parece a sí mismo unas pocas horas, no un día entero (medido con un año de
// METAR: a 1 h queda el 0,70 y a 2 h el 0,59; esta curva da 0,72 y 0,51).
export const TAU_H = 3;
export const HORAS_MAX = 12;
// Cuánto vale la diferencia lejos del aeropuerto. Medido con un año de METAR
// en las cuatro parejas de aeropuertos de Madrid a menos de 30 km (10, 23 y 26):
// lo mejor es sumar el 25 %; sumarla entera EMPEORA la previsión (el error
// pasa de 0,87 a 1,06 m/s). En el propio aeropuerto sí vale entera. Entre 0 y
// 10 km no hay parejas con que medirlo: se baja en línea recta.
export const PESO_LEJOS = 0.25;
export const KM_LEJOS = 10;
export const pesoDistancia = (km) => (Number.isFinite(km) ? Math.max(PESO_LEJOS, 1 - ((1 - PESO_LEJOS) * Math.max(0, km)) / KM_LEJOS) : PESO_LEJOS);
// 3 m/s (11 km/h) más de lo que daban los modelos: cerca de un tercio del
// límite de un dron pequeño. Merece un aviso aunque la
// corrección ya sume algo: cuando pasa, la probabilidad de que en un sitio a
// menos de 30 km también sople 2 m/s más de lo previsto sube del 2 al 24 %.
export const SE_QUEDA_CORTO = 3;

export function distanciaKm(a, b) {
  const r = Math.PI / 180;
  const x = (b.lon - a.lon) * r * Math.cos(((a.lat + b.lat) / 2) * r);
  const y = (b.lat - a.lat) * r;
  return 6371 * Math.hypot(x, y);
}

/** Las estaciones que valen para el sitio, de la más cercana a la más lejana. */
export function estacionesCercanas(lat, lon, elevacion = null, max = 5) {
  return ESTACIONES.map((e) => ({ ...e, km: distanciaKm({ lat, lon }, e) }))
    .filter((e) => e.km <= RADIO_KM && !(Number.isFinite(elevacion) && Math.abs(elevacion - e.altitud) > DESNIVEL_MAX))
    .sort((a, b) => a.km - b.km)
    .slice(0, max);
}

export const PROXY_METAR = 'https://xaqslurfikonzbesmyru.supabase.co/functions/v1/metar';

// Nuestro intermediario (supabase/functions/metar): pide los METAR a la NOAA,
// que no deja leerlos desde el navegador, y los devuelve con la cabecera
// CORS. Solo aeropuertos de España, Gibraltar y Melilla; varios de una vez.
export const urlProxyMetar = (icaos) => `${PROXY_METAR}?ids=${icaos.join(',')}`;

// Si el intermediario falla, estas a la vez, solo con la estación más
// cercana. No se ha podido comprobar cuál deja leer desde el navegador.
export const FUENTES_METAR = [
  // Iowa Environmental Mesonet: METAR de todo el mundo; declara CORS abierto.
  { id: 'iem', url: (icao) => `https://mesonet.agron.iastate.edu/api/1/currents.json?station=${icao}` },
  // MET Norway: METAR de aeropuertos de todo el mundo, en texto.
  { id: 'metno', url: (icao) => `https://api.met.no/weatherapi/tafmetar/1.0/metar.txt?icao=${icao}` },
  // Aviation Weather Center de la NOAA: la fuente original.
  { id: 'awc', url: (icao) => `https://aviationweather.gov/api/data/metar?ids=${icao}&format=json` },
];

// ---------- Leer un METAR ----------

/**
 * El viento de un METAR en texto: «LEMD 221030Z 24012G22KT …».
 * @returns {{ms: number, viento: number, racha: number|null, dir: number|null, raw: string}|null}
 */
export function leerTextoMetar(texto, icao, ahora) {
  if (typeof texto !== 'string') return null;
  const re = new RegExp(`\\b${icao}\\s+(\\d{2})(\\d{2})(\\d{2})Z\\b([^="\\n]*)`, 'g');
  let ultimo = null;
  for (const m of texto.matchAll(re)) {
    const ms = fechaMetar(+m[1], +m[2], +m[3], ahora);
    // El viento va justo detrás de la hora. Buscarlo más allá cogería el de un
    // pronóstico (TEMPO, un TAF) cuando la estación no lo mide (/////KT).
    const w = /^\s+(?:(?:AUTO|COR)\s+)*(\d{3}|VRB)(\d{2,3})(?:G(\d{2,3}))?(KT|MPS)\b/.exec(m[4]);
    if (ms === null || !w) continue;
    const f = w[4] === 'KT' ? NUDO : 1;
    const viento = +w[2] * f;
    const racha = w[3] ? +w[3] * f : null;
    if (!valido(viento) || (racha !== null && !valido(racha))) continue;
    const ob = { ms, viento, racha, dir: w[1] === 'VRB' ? null : +w[1], raw: `${icao} ${m[1]}${m[2]}${m[3]}Z${m[4]}`.trim().slice(0, 200) };
    if (!ultimo || ob.ms > ultimo.ms) ultimo = ob;
  }
  return ultimo;
}

const valido = (v) => Number.isFinite(v) && v >= 0 && v < 80;

// El día y la hora del METAR (DDHHMMZ) en el mes de «ahora» o en el anterior
// (el 1 de mes llega el METAR del 31). Nada del futuro (con 10 min de margen).
function fechaMetar(dia, hora, minuto, ahora) {
  if (dia < 1 || dia > 31 || hora > 23 || minuto > 59) return null;
  const a = new Date(ahora);
  const atras = dia > a.getUTCDate() ? 1 : 0;
  const ms = Date.UTC(a.getUTCFullYear(), a.getUTCMonth() - atras, dia, hora, minuto);
  if (new Date(ms).getUTCDate() !== dia) return null; // un 31 en un mes de 30
  return ms <= ahora + 10 * 60000 ? ms : null;
}

// Si la respuesta no trae el texto del METAR, sus campos sueltos (cada
// fuente los llama a su manera).
const CAMPOS = {
  viento: ['sknt', 'wspd', 'windspeed[kt]', 'wind_speed_kt'],
  racha: ['gust', 'wgst', 'windgust[kt]', 'wind_gust_kt'],
  dir: ['drct', 'wdir', 'winddirection[deg]'],
  hora: ['utc_valid', 'obsTime', 'valid', 'observation_time'],
};

function campo(o, nombres) {
  for (const n of nombres) if (o[n] !== undefined && o[n] !== null && o[n] !== '') return o[n];
  return null;
}

function horaCampo(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return v < 1e12 ? v * 1000 : v;
  if (typeof v === 'string') {
    const t = Date.parse(/[zZ]|[+-]\d{2}:?\d{2}$/.test(v) ? v : `${v.replace(' ', 'T')}Z`);
    return Number.isFinite(t) ? t : null;
  }
  return null;
}

function obDeCampos(o) {
  const nudos = Number(campo(o, CAMPOS.viento));
  const ms = horaCampo(campo(o, CAMPOS.hora));
  if (!Number.isFinite(nudos) || ms === null) return null;
  const g = campo(o, CAMPOS.racha);
  const d = Number(campo(o, CAMPOS.dir));
  const ob = { ms, viento: nudos * NUDO, racha: g === null || !Number.isFinite(Number(g)) ? null : Number(g) * NUDO, dir: Number.isFinite(d) && d >= 0 && d <= 360 ? d : null, raw: '' };
  return valido(ob.viento) && (ob.racha === null || valido(ob.racha)) ? ob : null;
}

// Todos los objetos de una respuesta JSON (vale cualquier anidado).
function* objetos(x, prof = 0) {
  if (prof > 6 || !x || typeof x !== 'object') return;
  if (!Array.isArray(x)) yield x;
  for (const v of Array.isArray(x) ? x : Object.values(x)) yield* objetos(v, prof + 1);
}

/**
 * El último METAR de la estación en lo que haya devuelto una fuente, sea
 * JSON o texto. Primero el texto del METAR (igual en todas las fuentes);
 * si no lo trae, los campos sueltos del objeto de esa estación.
 * @param {string} cuerpo  la respuesta tal cual
 */
export function leerMetar(cuerpo, icao, ahora) {
  if (typeof cuerpo !== 'string' || !/^[A-Z]{4}$/.test(icao)) return null;
  const texto = leerTextoMetar(cuerpo.replace(/\\n/g, '\n'), icao, ahora);
  if (texto) return texto;
  let json;
  try {
    json = JSON.parse(cuerpo);
  } catch {
    return null;
  }
  let mejor = null;
  for (const o of objetos(json)) {
    const id = campo(o, ['station', 'icaoId', 'id', 'icao']);
    if (id !== null && String(id).toUpperCase() !== icao) continue;
    const ob = obDeCampos(o);
    if (ob && ob.ms <= ahora + 10 * 60000 && (!mejor || ob.ms > mejor.ms)) mejor = ob;
  }
  return mejor;
}

// ---------- Lo que daban los modelos en el aeropuerto ----------

// El tramo [i, i+1] de la respuesta en el que cae ms, o -1.
const tramoDe = (h, ms) => (Array.isArray(h?.time) ? h.time.findIndex((x, k) => x * 1000 <= ms && h.time[k + 1] * 1000 > ms) : -1);

/** De la respuesta de los modelos, solo las dos horas que rodean a ms: lo que se guarda en el móvil. */
export function recortarModelo(json, ms) {
  const h = json?.hourly;
  const i = tramoDe(h, ms);
  if (i < 0) return null;
  return { hourly: Object.fromEntries(Object.entries(h).filter(([k, s]) => Array.isArray(s) && (k === 'time' || k.startsWith('wind_speed_10m_'))).map(([k, s]) => [k, s.slice(i, i + 2)])) };
}

/**
 * El viento de consenso a 10 m en el aeropuerto a la hora del METAR, de la
 * respuesta del acuerdo entre modelos (urlConsenso) pedida allí: cada modelo
 * interpolado entre sus dos horas y la mezcla de siempre (mezclaViento).
 */
export function modeloEnEstacion(json, ms) {
  const h = json?.hourly;
  const i = Number.isFinite(ms) ? tramoDe(h, ms) : -1;
  if (i < 0) return null;
  const f = (ms / 1000 - h.time[i]) / (h.time[i + 1] - h.time[i]);
  const valores = {};
  for (const [k, serie] of Object.entries(h)) {
    const m = /^wind_speed_10m_(.+)$/.exec(k);
    if (m && valido(serie?.[i]) && valido(serie?.[i + 1])) valores[m[1]] = serie[i] + (serie[i + 1] - serie[i]) * f;
  }
  return mezclaViento(valores)?.valor ?? null;
}

// ---------- La corrección ----------

/**
 * La observación lista para la previsión: el METAR, lo que daban los
 * modelos allí y la diferencia. null si no vale (vieja, sin modelo…).
 */
export function observacion({ estacion, ob, modelo10, fuente }, ahora) {
  if (!estacion || !ob || !Number.isFinite(modelo10)) return null;
  if (ahora - ob.ms > VIGENCIA || ob.ms - ahora > 10 * 60000) return null;
  return { estacion, ...ob, modelo10, diferencia: ob.viento - modelo10, fuente: fuente ?? null };
}

/** Lo reciente que es la medida para la hora que empieza en ms (de 1 a 0). */
export function frescuraObservacion(obs, ms) {
  // Las horas que ya habían acabado al salir el METAR no se tocan.
  if (!obs || ms + HORA <= obs.ms) return 0;
  // Desde el METAR hasta el principio del tramo: el de ahora, entero.
  const horas = Math.max(0, (ms - obs.ms) / HORA);
  if (horas > HORAS_MAX) return 0;
  return Math.exp(-horas / TAU_H);
}

/** Cuánto de la diferencia se suma a esa hora: lo reciente por lo cercano. */
export const pesoObservacion = (obs, ms) => frescuraObservacion(obs, ms) * pesoDistancia(obs?.estacion?.km);
