// Las sombras de los edificios de alrededor, para el simulador de sol. Cada
// edificio es un prisma: su planta y sus alturas, las del Catastro. Su
// sombra en el suelo es lo que barre la planta al desplazarla en contra del
// sol tantos metros como mida la sombra de su altura. Puro: ni red ni página.
//
// Lo que no se sabe: Catastro publica número de plantas, no metros, y no trae
// la forma de la cubierta, los árboles o el desnivel del terreno.

import { posicionSol } from './astro.js';

const RAD = Math.PI / 180;
const MINUTO = 60000;
const M_GRADO = 111320; // metros por grado de latitud

// De forjado a forjado, unos 3 m: 2,5 m libres de altura mínima en vivienda
// más el forjado y el solado. Una nave de una planta puede medir 8: por eso
// el usuario lo puede cambiar.
export const METROS_PLANTA = 3;
export const PLANTA_MIN = 2;
export const PLANTA_MAX = 12;
// Medio lado del cuadro que se pide. Un bloque de 10 plantas da 150 m de sombra
// con el sol a 11°, y por debajo de 15° no hay fotogrametría que valga. Más
// lejos no compensa: en el centro de Madrid, 150 m ya son 3 MB y 1.300 volúmenes.
export const RADIO_EDIFICIOS = 150;
// Se vuelve a pedir si el punto se aleja más de esto de donde se pidió.
export const MARGEN_EDIFICIOS = 40;
// Tope de volúmenes que se leen: el triple de lo visto en el centro de Madrid.
const MAXIMO = 4000;
// Con el sol rasante las sombras miden kilómetros: se cortan aquí.
const SOMBRA_MAXIMA = 2000;

// Catastro contesta en Web Mercator (EPSG:3857) si se le pide así, y es la
// proyección que sirve igual para la península y Canarias.
const MUNDO = 20037508.342789;
const aMercator = (lat, lon) => [(lon * MUNDO) / 180, (Math.log(Math.tan(((90 + lat) * Math.PI) / 360)) / Math.PI) * MUNDO];
const deMercator = (x, y) => [(x * 180) / MUNDO, (Math.atan(Math.exp((y * Math.PI) / MUNDO)) * 360) / Math.PI - 90];

/** El WFS de edificios de Catastro (INSPIRE): cada volumen con sus plantas. */
export function urlCatastro({ lat, lon }, radio = RADIO_EDIFICIOS) {
  const dLat = radio / M_GRADO;
  const dLon = dLat / Math.cos(lat * RAD);
  const caja = [...aMercator(lat - dLat, lon - dLon), ...aMercator(lat + dLat, lon + dLon)].map((v) => v.toFixed(1));
  return `https://ovc.catastro.meh.es/INSPIRE/wfsBU.aspx?service=wfs&version=2.0.0&request=getfeature&typenames=BU.BUILDINGPART&SRSname=EPSG::3857&bbox=${caja.join(',')}`;
}

/**
 * Lee el GML de Catastro. Los volúmenes de 0 plantas (patios, piscinas,
 * sótanos) no dan sombra y se quitan.
 * @returns {Array<{plantas: number, anillos: number[][][]}>}  anillos en [lon, lat]
 */
export function leerCatastro(gml) {
  if (typeof gml !== 'string' || !/<gml:FeatureCollection|<ExceptionReport/.test(gml.slice(0, 2000))) throw new Error('Catastro no ha contestado con edificios');
  // Sin edificios no siempre manda una lista vacía: a veces, este «error».
  if (gml.includes('<ExceptionReport')) {
    if (/No records found/i.test(gml)) return [];
    throw new Error('Catastro ha rechazado la consulta');
  }
  const salida = [];
  for (const parte of gml.split('<bu-ext2d:BuildingPart ').slice(1)) {
    if (salida.length >= MAXIMO) break;
    const plantas = Number(parte.match(/numberOfFloorsAboveGround>(\d{1,3})</)?.[1]);
    if (!(plantas > 0) || !parte.includes('EPSG::3857')) continue;
    const anillos = [...parte.matchAll(/<gml:posList[^>]*>([^<]*)</g)].map((m) => leerAnillo(m[1]));
    if (anillos.length && anillos.every(Boolean)) salida.push({ plantas, anillos });
  }
  return salida;
}

function leerAnillo(texto) {
  const n = texto.trim().split(/\s+/).map(Number);
  if (n.length < 8 || n.length % 2 || !n.every((v) => Number.isFinite(v) && Math.abs(v) <= MUNDO)) return null;
  const r = [];
  // El último punto repite el primero.
  for (let i = 0; i < n.length - 2; i += 2) r.push(deMercator(n[i], n[i + 1]));
  return r;
}

export const alturaDe = (e, planta = METROS_PLANTA) => e.plantas * planta;

/** Metros entre dos puntos cercanos. */
export const metrosEntre = (a, b) => Math.hypot((a.lat - b.lat) * M_GRADO, (a.lon - b.lon) * M_GRADO * Math.cos(a.lat * RAD));

/** Hacia dónde y cuánto cae la sombra de `alto` metros: [este, norte] en metros. */
export function vectorSombra(alto, sol) {
  if (!(sol.elevacion > 0) || !(alto > 0)) return null;
  const largo = Math.min(SOMBRA_MAXIMA, alto / Math.tan(sol.elevacion * RAD));
  return [-largo * Math.sin(sol.azimut * RAD), -largo * Math.cos(sol.azimut * RAD)];
}

const area2 = (r) => r.reduce((s, [x, y], i) => s + x * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * y, 0);
const girado = (r, positivo) => (area2(r) > 0 === positivo ? r : [...r].reverse());

/**
 * La sombra de un edificio como polígonos que, pintados juntos con la regla
 * «nonzero», dan justo lo barrido: la planta, la planta desplazada y un
 * cuadrilátero por pared. Todos giran igual, para que ninguno reste a otro; los
 * patios giran al revés y las paredes que dan a ellos también hacen sombra.
 * @param {number[][][]} anillos  el primero, el contorno; los demás, patios
 * @param {[number, number]} v  desplazamiento, en las unidades de los anillos
 */
export function barrido(anillos, [dx, dy]) {
  const salida = [];
  anillos.forEach((anillo, i) => {
    const r = girado(anillo, i === 0);
    salida.push(r, r.map(([x, y]) => [x + dx, y + dy]));
    r.forEach(([x, y], k) => {
      const [u, w] = r[(k + 1) % r.length];
      salida.push(girado([[x, y], [u, w], [u + dx, w + dy], [x + dx, y + dy]], true));
    });
  });
  return salida;
}

/** ¿Está el punto dentro de la planta (y no en un patio)? */
export function dentro(anillos, [px, py]) {
  let si = false;
  for (const r of anillos)
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [xi, yi] = r[i];
      const [xj, yj] = r[j];
      if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) si = !si;
    }
  return si;
}

const lado = (ax, ay, bx, by, cx, cy) => Math.sign((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
function corta(anillos, [ax, ay], [bx, by]) {
  return anillos.some((r) =>
    r.some(([cx, cy], i) => {
      const [dx, dy] = r[(i + 1) % r.length];
      return lado(ax, ay, bx, by, cx, cy) !== lado(ax, ay, bx, by, dx, dy) && lado(cx, cy, dx, dy, ax, ay) !== lado(cx, cy, dx, dy, bx, by);
    }),
  );
}

/** Los edificios en metros alrededor de un punto: [este, norte] desde él. */
export function enMetros(edificios, { lat, lon }) {
  const kx = M_GRADO * Math.cos(lat * RAD);
  return edificios.map((e) => ({ ...e, anillos: e.anillos.map((r) => r.map(([lo, la]) => [(lo - lon) * kx, (la - lat) * M_GRADO])) }));
}

/** La altura de la cubierta sobre la que cae el punto (0 en el suelo). */
export function alturaEnPunto(locales, planta) {
  return locales.reduce((m, e) => (dentro(e.anillos, [0, 0]) ? Math.max(m, alturaDe(e, planta)) : m), 0);
}

/**
 * ¿Tapa algún edificio el sol en el punto (el origen de `locales`)? Se mira
 * del punto hacia el sol. En una cubierta solo tapa lo que sobresale de ella.
 */
export function enSombra(locales, sol, planta, base = alturaEnPunto(locales, planta)) {
  if (!(sol.elevacion > 0)) return true;
  return locales.some((e) => {
    const v = vectorSombra(alturaDe(e, planta) - base, sol);
    return v !== null && (dentro(e.anillos, [0, 0]) || corta(e.anillos, [0, 0], [-v[0], -v[1]]));
  });
}

/**
 * Los ratos de sol directo del punto en un día, mirando cada 5 min.
 * @returns {{tramos: Array<{inicio: number, fin: number}>, minutos: number, altura: number}}
 */
export function solDirecto(edificios, punto, desde, planta) {
  const locales = enMetros(edificios, punto);
  const altura = alturaEnPunto(locales, planta);
  const tramos = [];
  for (let ms = desde; ms < desde + 24 * 60 * MINUTO; ms += 5 * MINUTO) {
    if (enSombra(locales, posicionSol(ms, punto.lat, punto.lon), planta, altura)) continue;
    const t = tramos.at(-1);
    if (t && t.fin === ms) t.fin = ms + 5 * MINUTO;
    else tramos.push({ inicio: ms, fin: ms + 5 * MINUTO });
  }
  return { tramos, minutos: tramos.reduce((s, t) => s + (t.fin - t.inicio) / MINUTO, 0), altura };
}
