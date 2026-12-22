// Open-Meteo: qué se pide y cómo se lee. Las horas llegan en tiempo Unix
// (timeformat=unixtime) para que el cambio de hora no descuadre nada; la zona
// horaria del sitio (timezone=auto) solo sirve para enseñarlas y partir días.

import { vientoTramo } from './viento.js';

export const VARIABLES = [
  'temperature_2m',
  'dew_point_2m',
  'precipitation_probability',
  'precipitation',
  'weather_code',
  'cloud_cover',
  'visibility',
  'wind_speed_10m',
  'wind_speed_80m',
  'wind_speed_120m',
  'wind_speed_180m',
  'wind_direction_10m',
  'wind_direction_120m',
  'wind_gusts_10m',
  'shortwave_radiation',
  // Directa y difusa por separado: con ellas se calcula la irradiancia en el
  // plano de los paneles (termografía FV, irradiancia.js).
  'direct_radiation',
  'diffuse_radiation',
  // Para el riesgo de tormenta aunque el modelo no la pinte: energía
  // disponible para la convección y estabilidad del aire.
  'cape',
  'lifted_index',
  // Nubes bajas (por debajo de unos 2 km): las que pueden tapar el dron. Las
  // altas (cirros) dan igual para volar.
  'cloud_cover_low',
  'cloud_cover_mid',
  'cloud_cover_high',
];

// Modelos para medir el acuerdo: si discrepan, la previsión vale menos. Los
// cinco grandes centros con modelo global propio (UKMO es la Met Office
// británica, el otro de referencia en Europa junto a ECMWF).
export const MODELOS_CONSENSO = ['ecmwf_ifs025', 'gfs_seamless', 'icon_seamless', 'meteofrance_seamless', 'ukmo_seamless'];

export const NOMBRES_MODELO = {
  ecmwf_ifs025: 'ECMWF',
  gfs_seamless: 'GFS',
  icon_seamless: 'ICON',
  meteofrance_seamless: 'Météo-France',
  ukmo_seamless: 'UKMO',
  google_weathernext3_ensemble_mean: 'WeatherNext 3',
};

/**
 * Un modelo más en el acuerdo (WeatherNext 3 llega por otra API): su viento
 * a 10 m en cada hora, y la dispersión se rehace con él.
 * @param {Map} consenso  leerConsenso()
 * @param {string} modelo
 * @param {Map<number, number>} serie  ms → viento a 10 m
 */
export function sumarAlConsenso(consenso, modelo, serie) {
  const salida = new Map(consenso);
  for (const [ms, v] of serie ?? []) {
    const antes = salida.get(ms);
    const valores = { ...(antes?.valores ?? {}), [modelo]: v };
    const vals = Object.values(valores);
    salida.set(ms, {
      ...(antes ?? { rachas: {} }),
      valores,
      modelos: vals.length,
      dispersion: vals.length >= 2 ? Math.max(...vals) - Math.min(...vals) : null,
    });
  }
  return salida;
}

const BASE = 'https://api.open-meteo.com/v1/forecast';
const COMUNES = 'wind_speed_unit=ms&timezone=auto&timeformat=unixtime&forecast_days=7';

// También el día de ayer: a las 00:10 hace falta saber si llovió o heló en
// las horas de antes (fachada seca, asfalto mojado, placas de hielo).
const AYER = '&past_days=1';

function coord(x) {
  return Number(x).toFixed(4);
}

export function urlPrevision(lat, lon) {
  return `${BASE}?latitude=${coord(lat)}&longitude=${coord(lon)}&hourly=${VARIABLES.join(',')}&${COMUNES}${AYER}`;
}

/** Lo mismo para varios puntos en una sola petición (la respuesta es una lista, en orden). */
export function urlPrevisionVarios(puntos) {
  return `${BASE}?latitude=${puntos.map((p) => coord(p.lat)).join(',')}&longitude=${puntos.map((p) => coord(p.lon)).join(',')}&hourly=${VARIABLES.join(',')}&${COMUNES}${AYER}`;
}

// Los que llevan años en Open-Meteo: si la petición con todos se rechaza
// (un modelo retirado o renombrado), se repite solo con estos.
export const MODELOS_SEGUROS = ['ecmwf_ifs025', 'gfs_seamless', 'icon_seamless', 'meteofrance_seamless'];

export function urlConsenso(lat, lon, modelos = MODELOS_CONSENSO) {
  return `${BASE}?latitude=${coord(lat)}&longitude=${coord(lon)}&hourly=wind_speed_10m,wind_gusts_10m&models=${modelos.join(',')}&${COMUNES}`;
}

/** El acuerdo entre modelos en varios puntos, en una sola petición. */
export function urlConsensoVarios(puntos, modelos = MODELOS_CONSENSO) {
  return `${BASE}?latitude=${puntos.map((p) => coord(p.lat)).join(',')}&longitude=${puntos.map((p) => coord(p.lon)).join(',')}&hourly=wind_speed_10m,wind_gusts_10m&models=${modelos.join(',')}&${COMUNES}`;
}

export function urlBusqueda(texto) {
  return `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(texto)}&count=8&language=es&format=json`;
}

function num(v) {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

// Una zona horaria que Intl no conoce tumbaría toda la previsión al partir
// los días: se acepta solo si Intl la entiende.
export function zonaValida(zona) {
  if (typeof zona !== 'string' || !zona) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: zona });
    return true;
  } catch {
    return false;
  }
}

// El código del tiempo y la visibilidad son de un instante. Si el tramo
// empieza bien y acaba en tormenta, lluvia helada, niebla o nieve, vale lo
// malo; y de la visibilidad, la peor de las dos.
const GRAVES = [[95, 96, 99], [56, 57, 66, 67], [45, 48], [71, 73, 75, 77, 85, 86]];
function codigoTramo(a, b) {
  for (const grupo of GRAVES) {
    if (grupo.includes(a)) return a;
    if (grupo.includes(b)) return b;
  }
  return a ?? b;
}

export function leerPrevision(json) {
  const h = json?.hourly;
  if (!h || !Array.isArray(h.time)) throw new Error('La respuesta de Open-Meteo no trae horas');
  const col = (k) => (Array.isArray(h[k]) ? h[k] : []);
  // Open-Meteo da la lluvia, su probabilidad, las rachas y la radiación como
  // resumen de la HORA ANTERIOR: el dato de las 16:00 es lo que pasa de 15 a
  // 16. Aquí cada hora es su tramo [ms, ms+1h), así que esos se leen del
  // instante siguiente (la última hora se queda sin ellos).
  const sig = (nombre, k) => num(col(nombre)[k + 1]);
  const tramo = (nombre, k) => vientoTramo(num(col(nombre)[k]), num(col(nombre)[k + 1]));
  const vis = (k) => {
    const v = [num(col('visibility')[k]), num(col('visibility')[k + 1])].filter((x) => x !== null);
    return v.length ? Math.min(...v) : null;
  };
  // La última hora no tiene «instante siguiente»: sin lluvia, rachas ni
  // radiación saldría mejor de lo que es (sin rachas, verde). Se descarta.
  const tiempos = h.time.length > 1 ? h.time.slice(0, -1) : h.time;
  const horas = tiempos.map((t, k) => ({
    ms: t * 1000,
    temp: num(col('temperature_2m')[k]),
    td: num(col('dew_point_2m')[k]),
    probLluvia: sig('precipitation_probability', k),
    lluvia: sig('precipitation', k),
    codigo: codigoTramo(num(col('weather_code')[k]), num(col('weather_code')[k + 1])),
    nubes: num(col('cloud_cover')[k]),
    visibilidad: vis(k),
    // El viento del tramo: el mayor del principio y del final (vientoTramo).
    niveles: {
      10: tramo('wind_speed_10m', k),
      80: tramo('wind_speed_80m', k),
      120: tramo('wind_speed_120m', k),
      180: tramo('wind_speed_180m', k),
    },
    racha10: sig('wind_gusts_10m', k),
    dir10: num(col('wind_direction_10m')[k]),
    dir120: num(col('wind_direction_120m')[k]),
    radiacion: sig('shortwave_radiation', k),
    radDirecta: sig('direct_radiation', k),
    radDifusa: sig('diffuse_radiation', k),
    cape: num(col('cape')[k]),
    li: num(col('lifted_index')[k]),
    nubesBajas: num(col('cloud_cover_low')[k]),
    nubesMedias: num(col('cloud_cover_mid')[k]),
    nubesAltas: num(col('cloud_cover_high')[k]),
  }));
  return {
    horas,
    zona: zonaValida(json.timezone) ? json.timezone : 'UTC',
    // null si no viene: un 0 daría por buena la altura de una zona sobre el mar.
    elevacion: num(json.elevation),
  };
}

// Devuelve, por instante (ms), la dispersión (máx − mín) del viento a 10 m
// entre los modelos que tienen dato y cuántos son.
export function leerConsenso(json) {
  const h = json?.hourly;
  if (!h || !Array.isArray(h.time)) return new Map();
  const serie = (prefijo) =>
    Object.keys(h)
      .filter((k) => k.startsWith(prefijo))
      .map((k) => [k.slice(prefijo.length), h[k]]);
  const series = serie('wind_speed_10m_');
  const seriesRacha = serie('wind_gusts_10m_');
  const salida = new Map();
  h.time.forEach((t, i) => {
    const valores = {};
    for (const [modelo, s] of series) {
      // El tramo [t, t+1h), como en leerPrevision: el mayor de sus extremos.
      const v = vientoTramo(num(s?.[i]), num(s?.[i + 1]));
      if (v !== null) valores[modelo] = v;
    }
    // Las rachas de cada modelo: la peor se mira aparte (fRachas), para que
    // no se escape un modelo que ve rachas fuertes.
    // Las rachas son el máximo de la hora anterior: las del tramo [t, t+1h)
    // vienen con la etiqueta siguiente (como en leerPrevision).
    const rachas = {};
    for (const [modelo, s] of seriesRacha) {
      const v = num(s?.[i + 1]);
      if (v !== null) rachas[modelo] = v;
    }
    const vals = Object.values(valores);
    if (vals.length >= 2)
      salida.set(t * 1000, { dispersion: Math.max(...vals) - Math.min(...vals), modelos: vals.length, valores, rachas });
    else if (Object.keys(rachas).length) salida.set(t * 1000, { dispersion: null, modelos: vals.length, valores, rachas });
  });
  return salida;
}

export function leerBusqueda(json) {
  return (json?.results ?? [])
    .filter((r) => Number.isFinite(r.latitude) && Number.isFinite(r.longitude))
    .map((r) => ({
      nombre: String(r.name ?? ''),
      zona: [r.admin1, r.country].filter(Boolean).map(String).join(', '),
      lat: r.latitude,
      lon: r.longitude,
    }));
}

// Base de nubes por la fórmula de Espy: ~125 m por cada grado entre
// temperatura y punto de rocío.
export function techoNubes(temp, td) {
  if (!Number.isFinite(temp) || !Number.isFinite(td)) return null;
  return Math.max(0, (temp - td) * 125);
}
