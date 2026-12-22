// El relieve alrededor del punto. Los modelos ven el terreno suavizado
// (celdas de 2 a 10 km): en lo alto de un cerro, una loma o un acantilado el
// viento sopla bastante más de lo que dicen, porque el aire se acelera al
// pasar por encima. Se corrige con el factor orográfico del Eurocódigo 1
// (EN 1991-1-4, anejo A.3), el que usan los ingenieros para el viento sobre
// edificios en colinas:
//   Φ = H / L (pendiente: desnivel sobre el entorno ÷ distancia)
//   Φ < 0,05        → 1 (llano: nada)
//   0,05 ≤ Φ ≤ 0,3  → 1 + 2·s·Φ
//   Φ > 0,3         → 1 + 0,6·s
// con s, el factor de posición en la cima, que baja con la altura sobre el
// terreno (a más altura, menos se nota el cerro). En un valle o una hondonada
// no se rebaja nada: ahí el viento puede encajonarse, y lo prudente es no
// fiarse de un viento menor.
//
// Las alturas salen de la API de elevación de Open-Meteo (Copernicus DEM a
// 90 m): el punto y dos anillos de 8 direcciones a 1 y 2,5 km.

export const RADIOS = [1000, 2500];
const DIRECCIONES = 8;
const R_TIERRA = 6371000;

/** El punto y los anillos a su alrededor (el punto, primero). */
export function puntosRelieve(lat, lon) {
  const puntos = [{ lat, lon }];
  for (const r of RADIOS)
    for (let k = 0; k < DIRECCIONES; k++) {
      const a = (k * 2 * Math.PI) / DIRECCIONES;
      const dLat = ((r * Math.cos(a)) / R_TIERRA) * (180 / Math.PI);
      const dLon = ((r * Math.sin(a)) / (R_TIERRA * Math.cos((lat * Math.PI) / 180))) * (180 / Math.PI);
      puntos.push({ lat: lat + dLat, lon: lon + dLon });
    }
  return puntos;
}

export const urlRelieve = (lat, lon) => urlRelieveVarios([{ lat, lon }]);

// La API acepta 100 coordenadas por petición y cada sitio lleva 17.
export const SITIOS_RELIEVE = 5;

/** Lo mismo para varios sitios (hasta SITIOS_RELIEVE) en una petición. */
export function urlRelieveVarios(sitios) {
  const p = sitios.flatMap((s) => puntosRelieve(s.lat, s.lon));
  return `https://api.open-meteo.com/v1/elevation?latitude=${p.map((x) => x.lat.toFixed(5)).join(',')}&longitude=${p.map((x) => x.lon.toFixed(5)).join(',')}`;
}

/** Las alturas, en el orden de puntosRelieve; null si la respuesta no cuadra. */
export function leerRelieve(json) {
  const e = json?.elevation;
  const n = 1 + RADIOS.length * DIRECCIONES;
  if (!Array.isArray(e) || e.length !== n) return null;
  // El mar sale a 0 (o algo menos): es terreno llano para el viento.
  const alturas = e.map((v) => (typeof v === 'number' && Number.isFinite(v) && v > -500 && v < 9000 ? Math.max(0, v) : NaN));
  return alturas.every(Number.isFinite) ? alturas : null;
}

/** Las alturas de cada uno de los `cuantos` sitios de urlRelieveVarios (null el que no cuadre). */
export function leerRelieveVarios(json, cuantos) {
  const e = json?.elevation;
  const n = 1 + RADIOS.length * DIRECCIONES;
  if (!Array.isArray(e) || e.length !== n * cuantos) return Array(cuantos).fill(null);
  return Array.from({ length: cuantos }, (_, i) => leerRelieve({ elevation: e.slice(i * n, (i + 1) * n) }));
}

// Factor de posición en la cima (EN 1991-1-4, A.3, «upwind section» en x = 0):
// s = A con A = 0,1552·t⁴ − 0,8575·t³ + 1,8133·t² − 1,9115·t + 1,0124, t = z/Le.
// Vale ~1 en el suelo y baja con la altura; la norma la da hasta t = 2.
function posicionCima(z, le) {
  const t = Math.min(2, Math.max(0, z / le));
  const a = 0.1552 * t ** 4 - 0.8575 * t ** 3 + 1.8133 * t ** 2 - 1.9115 * t + 1.0124;
  return Math.min(1, Math.max(0, a));
}

/**
 * Cuánto acelera el relieve el viento a la altura de vuelo.
 * @param {number[]|null} alturas  leerRelieve()
 * @param {number} altura  altura de vuelo sobre el suelo (m)
 * @returns {{factor: number, desnivel: number, pendiente: number}|null}
 */
export function factorRelieve(alturas, altura) {
  if (!alturas) return null;
  const z0 = alturas[0];
  // La pendiente que más pesa: la del anillo con más desnivel por metro.
  let mejor = { desnivel: 0, pendiente: 0, radio: RADIOS[0] };
  RADIOS.forEach((r, i) => {
    const anillo = alturas.slice(1 + i * DIRECCIONES, 1 + (i + 1) * DIRECCIONES);
    const desnivel = z0 - anillo.reduce((s, v) => s + v, 0) / anillo.length;
    if (desnivel / r > mejor.pendiente) mejor = { desnivel, pendiente: desnivel / r, radio: r };
  });
  const { desnivel, pendiente: phi, radio } = mejor;
  if (phi < 0.05) return { factor: 1, desnivel: Math.max(0, desnivel), pendiente: Math.max(0, phi) };
  // Longitud efectiva: la de la ladera o, si es muy empinada, H / 0,3.
  const le = phi <= 0.3 ? radio : desnivel / 0.3;
  const s = posicionCima(Math.max(2, altura), le);
  const factor = phi <= 0.3 ? 1 + 2 * s * phi : 1 + 0.6 * s;
  return { factor, desnivel, pendiente: phi };
}
