// Previsión por conjuntos (ensemble) del viento: en vez de una sola
// previsión, decenas de «escenarios» del mismo modelo con el punto de partida
// algo cambiado. Cuántos pasan el límite del dron es la probabilidad de que
// no se pueda volar por viento; lo que dicen el 10 % más flojo y el 10 % más
// fuerte, el margen probable. La previsión principal da un número; esto dice
// cuánto fiarse de él.
//
// ICON de DWD por Open-Meteo: en España, ICON-EU-EPS (40 escenarios a ~6,5 km,
// cada hora hasta 5 días) y después el global. Es el conjunto más fino que
// cubre toda la península.

import { rachaEnAltura } from './viento.js';

export const MODELO_CONJUNTO = 'icon_seamless';
const BASE = 'https://ensemble-api.open-meteo.com/v1/ensemble';

// Con menos de 10 escenarios cada uno vale más de un 10 %: no da para hablar
// de probabilidades.
export const MIN_ESCENARIOS = 10;

export function urlConjunto(lat, lon) {
  const c = (x) => Number(x).toFixed(4);
  return `${BASE}?latitude=${c(lat)}&longitude=${c(lon)}&hourly=wind_speed_10m,wind_gusts_10m&models=${MODELO_CONJUNTO}&wind_speed_unit=ms&timezone=auto&timeformat=unixtime&forecast_days=7`;
}

const num = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 100 ? v : null);

/**
 * Por instante (ms): el viento medio y la racha a 10 m de cada escenario.
 * Open-Meteo da el de control como `wind_speed_10m` y el resto como
 * `wind_speed_10m_member01`, `_member02`… Las rachas son el máximo de la hora
 * anterior: las del tramo [t, t+1h) se leen del instante siguiente.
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
  const serie = (k) => (Array.isArray(h[k]) ? h[k] : []);
  h.time.forEach((t, i) => {
    if (!Number.isFinite(t)) return;
    const vientos = [];
    const rachas = [];
    for (const m of miembros) {
      const v = num(serie(`wind_speed_10m${m}`)[i]);
      if (v === null) continue;
      vientos.push(v);
      rachas.push(num(serie(`wind_gusts_10m${m}`)[i + 1]));
    }
    if (vientos.length >= MIN_ESCENARIOS) salida.set(t * 1000, { vientos, rachas });
  });
  return salida;
}

/**
 * Los escenarios de una hora llevados a la altura de vuelo como la previsión
 * principal: el mismo cociente entre el viento a esa altura y el de 10 m, y
 * las rachas con el mismo exceso sobre el viento medio (rachaEnAltura).
 */
export function escenariosEnAltura(e, viento10, vientoAlt) {
  if (!e) return null;
  // Con el viento principal casi en calma el cociente se dispara: se usa el
  // perfil de terreno abierto (ley potencial, como viento.js) hasta 1 m/s.
  const escala = Number.isFinite(viento10) && viento10 >= 1 && Number.isFinite(vientoAlt) ? vientoAlt / viento10 : 1;
  const vientos = e.vientos.map((v) => v * escala);
  const rachas = e.rachas.map((r, k) => (r === null ? null : rachaEnAltura(r, e.vientos[k], vientos[k])));
  return { vientos, rachas };
}

function cuantil(ordenados, q) {
  const pos = (ordenados.length - 1) * q;
  const a = Math.floor(pos);
  const b = Math.ceil(pos);
  return ordenados[a] + (ordenados[b] - ordenados[a]) * (pos - a);
}

/**
 * Probabilidad de pasar el límite (viento o racha) y el margen probable.
 * @returns {{p: number, p10: number, p50: number, p90: number, n: number}|null}
 */
export function probabilidadViento(alt, limite) {
  if (!alt?.vientos?.length || !Number.isFinite(limite)) return null;
  const n = alt.vientos.length;
  const pasan = alt.vientos.filter((v, k) => v > limite || (alt.rachas[k] ?? 0) > limite).length;
  const ord = [...alt.vientos].sort((a, b) => a - b);
  return { p: pasan / n, p10: cuantil(ord, 0.1), p50: cuantil(ord, 0.5), p90: cuantil(ord, 0.9), n };
}
