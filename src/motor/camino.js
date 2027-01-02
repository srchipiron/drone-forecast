// El tiempo A LO LARGO de una ruta en moto: las gráficas por kilómetro, cuánto
// camino llevas el viento de cara, la misma ruta al revés y qué ruta pilla
// mejor día. Parte de un recorrido() ya juzgado: aquí no se decide si se
// puede rodar, solo se ordena y se calculan coordenadas (la app las pinta).

import { RACHA_PRECAUCION, sensacionTermica, vientoRelativo } from './moto.js';
import { coste } from './ruta.js';
import { distanciaKm } from './traza.js';

/**
 * Cuántos km «son» de cada punto de previsión: desde la mitad del camino con
 * el anterior hasta la mitad con el siguiente (como los colores del mapa).
 */
function kmDeCada(tramos) {
  const total = tramos.at(-1).km;
  return tramos.map((t, i) => (i < tramos.length - 1 ? (t.km + tramos[i + 1].km) / 2 : total) - (i ? (tramos[i - 1].km + t.km) / 2 : 0));
}

/**
 * Qué parte del camino llevas el viento de cara, de costado y a favor (en %,
 * suman 100), y la racha más fuerte. null si no se sabe en ningún punto.
 * @returns {{cara: number, costado: number, cola: number, racha: number|null}|null}
 */
export function resumenViento(r) {
  const kms = kmDeCada(r.tramos);
  const suma = { cara: 0, costado: 0, cola: 0 };
  r.tramos.forEach((t, i) => {
    const lado = vientoRelativo(t.hora?.dir10, t.rumbo)?.lado;
    if (lado) suma[lado === 'cara' || lado === 'cola' ? lado : 'costado'] += kms[i];
  });
  const total = suma.cara + suma.costado + suma.cola;
  if (!(total > 0)) return null;
  const cara = Math.round((suma.cara / total) * 100);
  const cola = Math.round((suma.cola / total) * 100);
  const rachas = r.tramos.map((t) => t.hora?.racha10).filter(Number.isFinite);
  return { cara, cola, costado: Math.max(0, 100 - cara - cola), racha: rachas.length ? Math.max(...rachas) : null };
}

/** Lo peor del camino en una hora de salida, para compararla con las demás. */
export function resumenTiempo(r) {
  const de = (k) => r.tramos.map((t) => t.hora?.[k]).filter(Number.isFinite);
  const temp = de('temp');
  const racha = de('racha10');
  const lluvia = de('probLluvia');
  return {
    tempMin: temp.length ? Math.min(...temp) : null,
    tempMax: temp.length ? Math.max(...temp) : null,
    racha: racha.length ? Math.max(...racha) : null,
    lluvia: lluvia.length ? Math.max(...lluvia) : null,
  };
}

// Salida y llegada a menos de esto: es una vuelta que acaba donde empieza, y
// «al revés» es la misma excursión. Si no, al revés es el viaje de vuelta.
const CIRCULAR_KM = 5;
export const esCircular = (ruta) => distanciaKm(ruta.puntos[0], ruta.puntos.at(-1)) <= CIRCULAR_KM;

/**
 * La ruta en sentido contrario, con sus puntos de previsión (los mismos sitios:
 * no hace falta descargar nada) y los rumbos dados la vuelta.
 */
export function alReves(ruta, muestras, previsiones) {
  const total = muestras.at(-1).km;
  return {
    ruta: { ...ruta, puntos: [...ruta.puntos].reverse(), paradas: [...ruta.paradas].reverse() },
    muestras: muestras.map((m) => ({ ...m, km: total - m.km, rumbo: Number.isFinite(m.rumbo) ? (m.rumbo + 180) % 360 : m.rumbo })).reverse(),
    previsiones: [...previsiones].reverse(),
  };
}

// Lo que cuesta un recorrido, por punto de previsión: entre dos rutas de
// distinto largo, la suma castigaría a la larga solo por tener más puntos.
const costeMedio = (r) => Math.floor(coste(r) / 1000) * 1000 + (coste(r) % 1000) / r.tramos.length;

/** true si a se rueda con mejor tiempo que b (los dos completos). */
export const mejorQue = (a, b) => a.completo && b.completo && costeMedio(a) < costeMedio(b) - 1e-9;

/**
 * De todas tus rutas, la que pilla mejor tiempo cada día saliendo a su mejor
 * hora. Las que empatan van juntas: no se elige una por elegir.
 * @param {Array<{id: string, dias: Array<{clave: string, mejor: object}>}>} rutas
 * @returns {Array<{clave: string, estado: string, mejores: Array<{id: string, mejor: object}>, de: number}>}
 */
export function mejorRutaPorDia(rutas) {
  const claves = [...new Set(rutas.flatMap((r) => r.dias.map((d) => d.clave)))].sort();
  return claves.map((clave) => {
    const lista = rutas.map((r) => ({ id: r.id, mejor: r.dias.find((d) => d.clave === clave)?.mejor })).filter((x) => x.mejor);
    const minimo = Math.min(...lista.map((x) => costeMedio(x.mejor)));
    const mejores = lista.filter((x) => costeMedio(x.mejor) <= minimo + 1e-9);
    return { clave, estado: mejores[0].mejor.estado, mejores, de: lista.length };
  });
}

/**
 * Las gráficas del camino, una debajo de otra y con los mismos km en
 * horizontal: temperatura (y la que notas en marcha), lluvia y viento.
 * @param {{tramos: object[]}} r  recorrido()
 * @param {{velocidad: number, ancho?: number, alto?: number}} op
 */
export function graficasCamino(r, { velocidad, ancho = 340, alto = 64, margen = 6 }) {
  const total = r.tramos.at(-1).km || 1;
  const red = (n) => Math.round(n * 10) / 10;
  const x = (km) => red(margen + (km / total) * (ancho - 2 * margen));
  const puntos = r.tramos.map((t) => {
    const h = t.hora;
    return {
      km: t.km,
      ms: t.ms,
      x: x(t.km),
      estado: t.estado,
      temp: h?.temp ?? null,
      marcha: Number.isFinite(h?.temp) ? sensacionTermica(h.temp, velocidad) : null,
      lluvia: h?.probLluvia ?? null,
      mm: h?.lluvia ?? null,
      viento: h?.viento10 ?? null,
      racha: h?.racha10 ?? null,
      lado: vientoRelativo(h?.dir10, t.rumbo)?.lado ?? null,
      // Hacia dónde te empuja, con el frente de la moto hacia arriba: una
      // flecha hacia abajo es viento de cara.
      giro: Number.isFinite(h?.dir10) && Number.isFinite(t.rumbo) ? Math.round((h.dir10 + 180 - t.rumbo + 360) % 360) : null,
    };
  });
  const y = (v, min, max) => red(alto - margen - ((v - min) / (max - min)) * (alto - 2 * margen));
  // Un hueco en los datos corta la línea.
  const linea = (clave, min, max) => {
    let pluma = false;
    return puntos
      .map((p) => {
        if (!Number.isFinite(p[clave])) return ((pluma = false), '');
        const s = `${pluma ? 'L' : 'M'}${p.x},${y(p[clave], min, max)}`;
        pluma = true;
        return s;
      })
      .filter(Boolean)
      .join(' ');
  };
  const rango = (claves) => {
    const v = puntos.flatMap((p) => claves.map((c) => p[c])).filter(Number.isFinite);
    return v.length ? [Math.min(...v), Math.max(...v)] : [0, 0];
  };
  // Al menos 10 °C de alto: si no, medio grado parecería un cambio de tiempo.
  const [t0, t1] = rango(['temp', 'marcha']);
  const aire = Math.max(0, 10 - (t1 - t0)) / 2;
  const [tMin, tMax] = [t0 - aire, t1 + aire];
  // El viento desde cero y siempre con la raya de precaución a la vista.
  const vMax = Math.max(rango(['viento', 'racha'])[1], RACHA_PRECAUCION) * 1.1;
  // La franja de cada punto: de mitad a mitad de camino con sus vecinos.
  const kms = kmDeCada(r.tramos);
  let desde = 0;
  const franjas = puntos.map((p, i) => {
    const a = x(desde);
    desde += kms[i];
    return { x: a, ancho: red(x(desde) - a), estado: p.estado };
  });
  return {
    ancho,
    alto,
    puntos,
    franjas,
    temp: { linea: linea('temp', tMin, tMax), marcha: linea('marcha', tMin, tMax) },
    lluvia: franjas.map((f, i) => {
      const p = puntos[i].lluvia;
      const arriba = Number.isFinite(p) ? y(p, 0, 100) : alto - margen;
      return { x: red(f.x + 1), ancho: red(Math.max(1, f.ancho - 2)), y: arriba, alto: red(alto - margen - arriba) };
    }),
    viento: { linea: linea('viento', 0, vMax), rachas: linea('racha', 0, vMax), yPrecaucion: y(RACHA_PRECAUCION, 0, vMax) },
  };
}
