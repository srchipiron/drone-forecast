// Previsión por conjuntos (ensemble) del viento: en vez de una sola
// previsión, decenas de «escenarios» del mismo modelo con el punto de partida
// algo cambiado. Cuántos pasan el límite del dron es la probabilidad de que
// no se pueda volar por viento; lo que dicen el 10 % más flojo y el 10 % más
// fuerte, el margen probable. La previsión principal da un número; esto dice
// cuánto fiarse de él.
//
// Tres conjuntos independientes, cada uno con el mismo peso (si no, el que
// más escenarios trae mandaría solo):
// - ICON de DWD: en España, ICON-EU-EPS (40 escenarios a ~6,5 km, cada hora
//   hasta 5 días) y después el global. El más fino que cubre la península.
// - ECMWF ENS (IFS a 0,25°, 51 escenarios): la referencia mundial en
//   previsión por conjuntos.
// - Google DeepMind WeatherNext 2 (64 escenarios a 0,25°, cada 6 h): modelo
//   de IA, independiente de los físicos.
// Los que no dan un dato cada hora se interpolan entre sus horas (como mucho
// 6 h de hueco). Si uno no responde, se sigue con los demás.

import { pendienteViento, rachaEnAltura, vientoTramo } from './viento.js';

export const MODELOS_CONJUNTO = [
  { id: 'icon_seamless', nombre: 'ICON' },
  { id: 'ecmwf_ifs025', nombre: 'ECMWF' },
  { id: 'google_weathernext2_ensemble', nombre: 'WeatherNext 2' },
];
const BASE = 'https://ensemble-api.open-meteo.com/v1/ensemble';
const HORA = 3600000;
// Hueco máximo para interpolar: el paso de los modelos que van cada 6 h.
const HUECO = 6 * HORA;

// Con menos de 10 escenarios cada uno vale más de un 10 %: no da para hablar
// de probabilidades.
export const MIN_ESCENARIOS = 10;

export function urlConjunto(lat, lon, modelo = MODELOS_CONJUNTO[0].id) {
  const c = (x) => Number(x).toFixed(4);
  return `${BASE}?latitude=${c(lat)}&longitude=${c(lon)}&hourly=wind_speed_10m,wind_gusts_10m&models=${modelo}&wind_speed_unit=ms&timezone=auto&timeformat=unixtime&forecast_days=7`;
}

const num = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 100 ? v : null);

// Los puntos válidos de una serie, como [ms, valor].
function validos(tiempos, serie) {
  const r = [];
  tiempos.forEach((t, i) => {
    const v = num(serie?.[i]);
    if (Number.isFinite(t) && v !== null) r.push([t * 1000, v]);
  });
  return r;
}

// El viento a una hora: el dato de esa hora o, si el modelo no lo da, la
// recta entre el anterior y el siguiente (si no están a más de 6 h).
function interpolar(puntos, ms) {
  let a = null;
  for (const p of puntos) {
    if (p[0] === ms) return p[1];
    if (p[0] < ms) a = p;
    else {
      if (!a || p[0] - a[0] > HUECO) return null;
      return a[1] + ((p[1] - a[1]) * (ms - a[0])) / (p[0] - a[0]);
    }
  }
  return null;
}

// La racha del tramo [ms, ms+1h): Open-Meteo da el máximo del periodo que
// acaba en cada dato, así que vale el primer dato posterior a ms (el de la
// hora siguiente si va cada hora; el de las 6 h siguientes si va cada 6).
function rachaDe(puntos, ms) {
  for (const p of puntos) if (p[0] > ms) return p[0] - ms <= HUECO ? p[1] : null;
  return null;
}

/**
 * Por hora (ms): el viento medio y la racha a 10 m de cada escenario de UN
 * modelo. Open-Meteo da el de control como `wind_speed_10m` y el resto como
 * `wind_speed_10m_member01`, `_member02`…
 * @returns {Map<number, {vientos: number[], rachas: (number|null)[]}>}
 */
export function leerConjunto(json) {
  const h = json?.hourly;
  const salida = new Map();
  if (!h || !Array.isArray(h.time)) return salida;
  const miembros = Object.keys(h)
    .map((k) => /^wind_speed_10m(_member\d+)?$/.exec(k))
    .filter(Boolean)
    .map((m) => m[1] ?? '')
    .sort();
  if (!miembros.length) return salida;
  const series = miembros.map((m) => ({ viento: validos(h.time, h[`wind_speed_10m${m}`]), racha: validos(h.time, h[`wind_gusts_10m${m}`]) }));
  const tiempos = h.time.filter(Number.isFinite).map((t) => t * 1000);
  if (!tiempos.length) return salida;
  // Hora a hora desde el primer dato hasta el último.
  for (let ms = tiempos[0]; ms <= tiempos.at(-1); ms += HORA) {
    const vientos = [];
    const rachas = [];
    for (const s of series) {
      // El tramo [ms, ms+1h): el mayor de sus extremos (vientoTramo).
      const v = vientoTramo(interpolar(s.viento, ms), interpolar(s.viento, ms + HORA));
      if (v === null) continue;
      vientos.push(v);
      rachas.push(rachaDe(s.racha, ms));
    }
    if (vientos.length >= MIN_ESCENARIOS) salida.set(ms, { vientos, rachas });
  }
  return salida;
}

/**
 * Los conjuntos de varios modelos, juntos por hora.
 * @param {Record<string, object>} jsons  respuesta de cada modelo, por id
 * @returns {Map<number, Array<{modelo: string, vientos: number[], rachas: (number|null)[]}>>}
 */
export function leerConjuntos(jsons) {
  const salida = new Map();
  if (!jsons || typeof jsons !== 'object') return salida;
  // Lo guardado por la 0.53 era la respuesta suelta de ICON.
  const porModelo = jsons.hourly ? { [MODELOS_CONJUNTO[0].id]: jsons } : jsons;
  const poner = (id, mapa) => {
    for (const [ms, e] of mapa) {
      if (!salida.has(ms)) salida.set(ms, []);
      salida.get(ms).push({ modelo: id, ...e });
    }
  };
  for (const { id } of MODELOS_CONJUNTO) poner(id, leerConjunto(porModelo[id]));
  poner(WN3, leerWN3(porModelo[WN3]).escenarios);
  return salida;
}

/**
 * Los escenarios de una hora llevados a la altura de vuelo: el viento que da
 * la previsión a esa altura más lo que el escenario se aparta de ella a 10 m
 * (pendienteViento), y las rachas con el mismo exceso sobre el viento medio
 * (rachaEnAltura). Un modelo que no da rachas toma el exceso de la principal.
 * @param {Array<{modelo: string, vientos: number[], rachas: (number|null)[]}>|undefined} grupos
 * @param {number} [pendiente]  m/s a la altura de vuelo por cada m/s a 10 m
 */
export function escenariosEnAltura(grupos, viento10, vientoAlt, racha10 = null, pendiente = pendienteViento(120)) {
  if (!grupos?.length) return null;
  const conBase = Number.isFinite(viento10) && Number.isFinite(vientoAlt);
  const exceso = Number.isFinite(racha10) && Number.isFinite(viento10) ? Math.max(0, racha10 - viento10) : null;
  return grupos.map((g) => {
    const vientos = g.vientos.map((v) => (conBase ? Math.max(0, vientoAlt + (v - viento10) * pendiente) : v));
    const rachas = g.rachas.map((r, k) => {
      const r10 = r ?? (exceso === null ? null : g.vientos[k] + exceso);
      return r10 === null ? null : rachaEnAltura(r10, g.vientos[k], vientos[k]);
    });
    return { modelo: g.modelo, vientos, rachas };
  });
}

// Cuantil con pesos: el valor donde el peso acumulado llega a q.
function cuantil(pares, q) {
  let acumulado = 0;
  for (const [v, w] of pares) {
    acumulado += w;
    if (acumulado >= q - 1e-12) return v;
  }
  return pares.at(-1)[0];
}

/**
 * Probabilidad de pasar el límite (viento o racha) y el margen probable,
 * con el mismo peso para cada modelo.
 * @returns {{p: number, p10: number, p50: number, p90: number, n: number, modelos: Array<{modelo: string, n: number, p: number}>}|null}
 */
export function probabilidadViento(grupos, limite) {
  if (!Array.isArray(grupos) || !grupos.length || !Number.isFinite(limite)) return null;
  const pares = [];
  const modelos = grupos.map((g) => {
    const n = g.vientos.length;
    const w = 1 / (grupos.length * n);
    const pasan = g.vientos.filter((v, k) => v > limite || (g.rachas[k] ?? 0) > limite).length;
    for (const v of g.vientos) pares.push([v, w]);
    return { modelo: g.modelo, n, p: pasan / n };
  });
  pares.sort((a, b) => a[0] - b[0]);
  return {
    p: modelos.reduce((s, m) => s + m.p, 0) / modelos.length,
    p10: cuantil(pares, 0.1),
    p50: cuantil(pares, 0.5),
    p90: cuantil(pares, 0.9),
    n: modelos.reduce((s, m) => s + m.n, 0),
    modelos,
  };
}

// ---------- WeatherNext 3 ----------
// Google DeepMind WeatherNext 3 (agosto de 2026): ~5 km y cada hora hasta 15
// días. Open-Meteo no da sus escenarios uno a uno, sino la media y los
// percentiles (P10, P25, P50, P75 y P90) en su «API de medias del conjunto».
// Con los percentiles se rehacen 20 escenarios equivalentes (uno por cada 5 %
// de probabilidad) y entra como un modelo más, con el mismo peso.
export const WN3 = 'google_weathernext3_ensemble_mean';
const PERCENTILES = [10, 25, 50, 75, 90];
// Dos sitios posibles para la API de medias (la documentación no se ha
// podido leer desde el entorno de desarrollo): se prueban en orden.
export const URLS_WN3 = ['https://ensemble-api.open-meteo.com/v1/ensemble', 'https://ensemble-api.open-meteo.com/v1/ensemble_mean'];

export function urlWN3(lat, lon, base = URLS_WN3[0]) {
  const c = (x) => Number(x).toFixed(4);
  const vars = ['wind_speed_10m', ...PERCENTILES.map((p) => `wind_speed_10m_p${p}`)];
  return `${base}?latitude=${c(lat)}&longitude=${c(lon)}&hourly=${vars.join(',')}&models=${WN3}&wind_speed_unit=ms&timezone=auto&timeformat=unixtime&forecast_days=7`;
}

// La serie de una variable: con su nombre o con el del modelo detrás
// (Open-Meteo lo añade cuando se piden varios modelos).
function serieDe(h, nombre) {
  if (Array.isArray(h[nombre])) return h[nombre];
  const k = Object.keys(h).find((x) => x === `${nombre}_${WN3}`);
  return k && Array.isArray(h[k]) ? h[k] : null;
}

// Cuantil normal estándar de las colas (fuera de P10-P90 se supone una
// campana: la misma cuenta que hace Open-Meteo para su «spread»).
const Z = { 0.025: -1.96, 0.075: -1.4395, 0.925: 1.4395, 0.975: 1.96 };
const Z10 = 1.2816;

/** 20 escenarios equivalentes a partir de los percentiles; null si falta alguno o no cuadran. */
export function escenariosDePercentiles(p) {
  if (!p.every((v) => Number.isFinite(v))) return null;
  for (let i = 1; i < p.length; i++) if (p[i] < p[i - 1]) return null;
  const qs = [0.1, 0.25, 0.5, 0.75, 0.9];
  const sigma = (p[4] - p[0]) / (2 * Z10);
  return Array.from({ length: 20 }, (_, i) => {
    const q = (i + 0.5) / 20;
    if (q < 0.1) return Math.max(0, p[0] + (Z[q] + Z10) * sigma);
    if (q > 0.9) return p[4] + (Z[q] - Z10) * sigma;
    const k = qs.findIndex((x, j) => q >= x && q <= qs[j + 1]);
    return p[k] + ((p[k + 1] - p[k]) * (q - qs[k])) / (qs[k + 1] - qs[k]);
  });
}

/**
 * WeatherNext 3: la media (para el acuerdo entre modelos) y los escenarios
 * equivalentes (para la probabilidad), por hora.
 * @returns {{media: Map<number, number>, escenarios: Map<number, {vientos: number[], rachas: null[]}>}}
 */
export function leerWN3(json) {
  const media = new Map();
  const escenarios = new Map();
  const h = json?.hourly;
  if (!h || !Array.isArray(h.time)) return { media, escenarios };
  const m = serieDe(h, 'wind_speed_10m');
  const ps = PERCENTILES.map((p) => serieDe(h, `wind_speed_10m_p${p}`));
  // El tramo [t, t+1h): el mayor de sus extremos, en la media y en cada
  // percentil (el máximo de dos percentiles sigue siendo creciente).
  const tramo = (s, i) => vientoTramo(num(s?.[i]), num(s?.[i + 1]));
  h.time.forEach((t, i) => {
    if (!Number.isFinite(t)) return;
    const ms = t * 1000;
    const v = tramo(m, i);
    if (v !== null) media.set(ms, v);
    const e = ps.every(Boolean) ? escenariosDePercentiles(ps.map((s) => tramo(s, i))) : null;
    if (e) escenarios.set(ms, { vientos: e, rachas: e.map(() => null) });
  });
  return { media, escenarios };
}

export const NOMBRE_CONJUNTO = { ...Object.fromEntries(MODELOS_CONJUNTO.map((m) => [m.id, m.nombre])), [WN3]: 'WeatherNext 3' };
