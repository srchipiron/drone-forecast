// Fotogrametría: dónde está el sol, cuánto miden las sombras y hacia dónde
// caen, la mejor hora de cada día para evitarlas, y las cuentas del vuelo
// (GSD, líneas, fotos). Puro: la app lo pinta en src/app/sol.js.

import { METROS_PLANTA, PLANTA_MAX, PLANTA_MIN } from './edificios.js';
import { eventosSol, posicionSol } from './astro.js';
import { partesLocales } from './unidades.js';

const RAD = Math.PI / 180;
const HORA = 3600000;
const MINUTO = 60000;

// Sol mínimo. GeoCue (support.geocue.com/flight-planning-sun-angle): mejor por
// encima de 30°, se puede hasta 20° con más sombras y nunca por debajo de 15°.
// En España, en diciembre, el sol no pasa de 23-30°: con 30 no habría ni una
// hora buena en todo el invierno, así que el verde empieza en 25.
export const SOL_BIEN = 25;
export const SOL_MINIMO = 15;
// Con el 85 % de nubes o más la luz es difusa: no hay sombras marcadas.
export const NUBES_DIFUSA = 85;
// La sombra de las horas de alrededor de la mejor se da por igual de buena si
// no pasa de un 25 % más larga (de 10 a 12,5 m: no cambia el trabajo).
const MARGEN_SOMBRA = 1.25;
// Movida de medio píxel como mucho durante el disparo: la práctica habitual en
// fotogrametría para que la foto salga nítida.
const MOVIDA_MAXIMA = 0.5;

// Las cámaras de fotogrametría de los drones de la lista: tamaño del píxel
// (µm), focal real (mm), foto (px) y segundos mínimos entre fotos.
// M3E y M4E: 4/3", 5280×3956, 84° (24 mm eq.), píxel de 3,3 µm, 0,7 y 0,5 s
// (fichas de DJI); la focal real, 12,29 mm, es la que escribe la cámara en las
// fotos. P1: 8192×5460, 4,4 µm; con 35 mm da el GSD = H/80 de su ficha.
// Phantom 4 RTK: 1", 5472×3648, 8,8 mm (GSD = H/36,5 en su manual).
export const CAMARAS = [
  { id: 'm3e', nombre: 'Mavic 3E (gran angular)', pixel: 3.3, focal: 12.29, ancho: 5280, alto: 3956, intervalo: 0.7 },
  { id: 'm3m', nombre: 'Mavic 3M (RGB)', pixel: 3.3, focal: 12.29, ancho: 5280, alto: 3956, intervalo: 0.7 },
  { id: 'm4e', nombre: 'Matrice 4E (gran angular)', pixel: 3.3, focal: 12.29, ancho: 5280, alto: 3956, intervalo: 0.5 },
  { id: 'p1-24', nombre: 'Zenmuse P1, 24 mm', pixel: 4.4, focal: 24, ancho: 8192, alto: 5460, intervalo: 0.7 },
  { id: 'p1-35', nombre: 'Zenmuse P1, 35 mm', pixel: 4.4, focal: 35, ancho: 8192, alto: 5460, intervalo: 0.7 },
  { id: 'p1-50', nombre: 'Zenmuse P1, 50 mm', pixel: 4.4, focal: 50, ancho: 8192, alto: 5460, intervalo: 0.7 },
  { id: 'p4rtk', nombre: 'Phantom 4 RTK', pixel: 2.41, focal: 8.8, ancho: 5472, alto: 3648, intervalo: 2.5 },
];
const CAMARA_DE = { m3e: 'm3e', m3m: 'm3m', m4et: 'm4e', p4rtk: 'p4rtk', m300: 'p1-35', m350: 'p1-35', m400: 'p1-35' };

export const FOTO_INICIAL = {
  // Altura de lo que da sombra (m): unos 10 m, una casa de tres plantas o un árbol.
  objeto: 10,
  // Hay agua, cristal, placas o invernaderos: evitar el reflejo del sol.
  reflejos: false,
  // El simulador: si pide a Catastro los edificios de alrededor y cuánto mide
  // cada planta (edificios.js).
  edificios: false,
  planta: METROS_PLANTA,
  // null: la del dron elegido. 'propia': la de abajo.
  camara: null,
  propia: { sensor: 17.4, focal: 12.3, ancho: 5280, alto: 3956 },
  // 80/70: lo habitual en ortofoto (75-80 % frontal, 60-70 % lateral).
  frontal: 80,
  lateral: 70,
  velocidad: 8,
  hectareas: 5,
};

/** Lo guardado puede venir roto: cada campo, dentro de lo posible. */
export function normalizarFoto(f) {
  if (!f || typeof f !== 'object' || Array.isArray(f)) f = {};
  const i = FOTO_INICIAL;
  const n = (v, min, max, def) => (v !== null && v !== '' && Number.isFinite(Number(v)) ? Math.min(max, Math.max(min, Number(v))) : def);
  const p = f.propia && typeof f.propia === 'object' ? f.propia : {};
  return {
    objeto: n(f.objeto, 0.5, 300, i.objeto),
    reflejos: f.reflejos === true,
    edificios: f.edificios === true,
    planta: n(f.planta, PLANTA_MIN, PLANTA_MAX, i.planta),
    camara: f.camara === 'propia' || CAMARAS.some((c) => c.id === f.camara) ? f.camara : null,
    propia: {
      sensor: n(p.sensor, 1, 100, i.propia.sensor),
      focal: n(p.focal, 1, 300, i.propia.focal),
      ancho: Math.round(n(p.ancho, 500, 20000, i.propia.ancho)),
      alto: Math.round(n(p.alto, 500, 20000, i.propia.alto)),
    },
    frontal: n(f.frontal, 30, 95, i.frontal),
    lateral: n(f.lateral, 20, 95, i.lateral),
    velocidad: n(f.velocidad, 0.5, 25, i.velocidad),
    hectareas: n(f.hectareas, 0.01, 5000, i.hectareas),
  };
}

/** La cámara de las cuentas: la elegida, la del dron o, si no se sabe, la M3E. */
export function camaraDe(foto, dron) {
  if (foto.camara === 'propia') {
    const p = foto.propia;
    return { id: 'propia', nombre: 'Otra cámara', pixel: (p.sensor * 1000) / p.ancho, focal: p.focal, ancho: p.ancho, alto: p.alto, intervalo: null };
  }
  const id = foto.camara ?? CAMARA_DE[dron] ?? 'm3e';
  return CAMARAS.find((c) => c.id === id);
}

/** Medio ángulo de la diagonal de la foto (°). */
export function medioAngulo(c) {
  return Math.atan((Math.hypot(c.ancho, c.alto) * c.pixel) / 1000 / 2 / c.focal) / RAD;
}

/**
 * Con la cámara hacia abajo, a partir de esta altura del sol caben en la foto
 * la sombra del propio dron (rodeada de un punto muy claro) y, al otro lado, el
 * reflejo del sol en agua o cristal: los dos están a (90° - altura) de la vertical.
 */
export const solEnLaFoto = (c) => 90 - medioAngulo(c);

/** La sombra de algo de `alto` metros. Infinita si el sol no ha salido. */
export function sombra(alto, elevacion, azimut) {
  return {
    largo: elevacion > 0 ? alto / Math.tan(elevacion * RAD) : Infinity,
    hacia: (azimut + 180) % 360,
  };
}

/** Las 00:00 de una fecha (AAAA-MM-DD) en una zona horaria, en ms. */
export function inicioDia(fecha, zona) {
  const utc = Date.parse(`${fecha}T00:00:00Z`);
  // Los desfases van de -12 a +14 h, algunos con medias horas y cuartos.
  for (let ms = utc - 14 * HORA; ms <= utc + 13 * HORA; ms += 15 * MINUTO) if (partesLocales(ms, zona).clave === fecha) return ms;
  return utc;
}

/** Salida, puesta, hora dorada y mediodía solar (cuando más alto está). */
export function solDelDia(desde, lat, lon) {
  let alto = -91;
  let mediodia = desde;
  for (let ms = desde; ms < desde + 24 * HORA; ms += 2 * MINUTO) {
    const { elevacion } = posicionSol(ms, lat, lon);
    if (elevacion > alto) ((alto = elevacion), (mediodia = ms));
  }
  return { ...eventosSol(desde, lat, lon), mediodia, maxima: alto };
}

/** El recorrido del sol en un día, cada 10 min, solo sobre el horizonte. */
export function recorridoSol(desde, lat, lon) {
  const salida = [];
  for (let ms = desde; ms <= desde + 24 * HORA; ms += 10 * MINUTO) {
    const s = posicionSol(ms, lat, lon);
    if (s.elevacion >= -0.833) salida.push({ ms, ...s });
  }
  return salida;
}

/**
 * La luz de cada hora de un día (con el sol a media hora, como el semáforo) y
 * la mejor para volar con la sombra más corta.
 * @param {Array<{ms: number, estado: string, nubes?: number}>} horas  de construirPrevision()
 * @param {{lat: number, lon: number, foto: object, camara: object, sirve?: (h: object) => boolean}} op
 *   sirve: qué horas se pueden elegir aún (hoy, las que quedan)
 */
export function luzDelDia(horas, { lat, lon, foto, camara, sirve = () => true }) {
  const tope = solEnLaFoto(camara);
  const filas = horas
    .map((h) => {
      const s = posicionSol(h.ms + HORA / 2, lat, lon);
      const difusa = Number.isFinite(h.nubes) && h.nubes >= NUBES_DIFUSA;
      return { ms: h.ms, estado: h.estado, h, elevacion: s.elevacion, azimut: s.azimut, ...sombra(foto.objeto, s.elevacion, s.azimut), difusa, enFoto: !difusa && s.elevacion > tope };
    })
    .filter((f) => f.elevacion > 0);
  // Con el sol por debajo de 15° ninguna hora vale, salvo con luz difusa (y 5°, como el semáforo).
  const valen = filas.filter((f) => sirve(f.h) && f.estado !== 'no' && (f.elevacion >= SOL_MINIMO || (f.difusa && f.elevacion >= 5)));
  // Primero el semáforo, luego que no haya reflejos (si importan) y luego la sombra.
  const rango = (f) => (f.estado === 'ok' ? 0 : 2) + (foto.reflejos && f.enFoto ? 1 : 0);
  const largo = (f) => (f.difusa ? 0 : f.largo);
  let mejor = null;
  for (const f of valen) if (!mejor || rango(f) < rango(mejor) || (rango(f) === rango(mejor) && largo(f) < largo(mejor) - 1e-9)) mejor = f;
  if (!mejor) return { filas, mejor: null, tope };
  const igual = (f) => f && valen.includes(f) && rango(f) === rango(mejor) && (mejor.difusa ? f.difusa : largo(f) <= mejor.largo * MARGEN_SOMBRA);
  const k = filas.indexOf(mejor);
  let a = k;
  let b = k;
  while (igual(filas[a - 1])) a--;
  while (igual(filas[b + 1])) b++;
  return { filas, mejor: { ...mejor, inicio: filas[a].ms, fin: filas[b].ms + HORA }, tope };
}

/** Las cuentas del vuelo a una altura (m) sobre un terreno llano. */
export function planFoto(foto, camara, altura) {
  const gsd = (camara.pixel * 1e-6 * altura) / (camara.focal * 1e-3); // m por píxel
  const huella = { ancho: gsd * camara.ancho, alto: gsd * camara.alto };
  // El lado largo de la foto, cruzado a la línea: menos líneas.
  const entreLineas = huella.ancho * (1 - foto.lateral / 100);
  const entreFotos = huella.alto * (1 - foto.frontal / 100);
  const metros2 = foto.hectareas * 10000;
  const maxima = camara.intervalo ? entreFotos / camara.intervalo : Infinity;
  const velocidad = Math.min(foto.velocidad, maxima);
  return {
    gsd,
    huella,
    entreLineas,
    entreFotos,
    maxima,
    velocidad,
    cadaSegundos: entreFotos / velocidad,
    obturador: Math.ceil(velocidad / (gsd * MOVIDA_MAXIMA)),
    fotos: Math.ceil(metros2 / (entreLineas * entreFotos)),
    minutos: metros2 / (entreLineas * velocidad) / 60,
    alturaPara: (cm) => (cm / 100 / gsd) * altura,
  };
}
