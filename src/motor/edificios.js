// Las sombras de los edificios y los árboles de alrededor, para el simulador de
// sol. Cada edificio es un prisma: la planta, del Catastro; la altura, medida
// desde avión con LiDAR por el IGN (una malla de 2,5 m). Su
// sombra en el suelo es lo que barre la planta al desplazarla en contra del
// sol tantos metros como mida la sombra de su altura. Puro: ni red ni página.
//
// Lo que no se sabe: el desnivel del terreno y lo construido (o talado) después
// del vuelo del IGN. Lo que Catastro tiene y el LiDAR no vio se estima por sus
// plantas.

import { posicionSol } from './astro.js';

const RAD = Math.PI / 180;
const MINUTO = 60000;
const M_GRADO = 111320; // metros por grado de latitud

// De forjado a forjado, unos 3 m: 2,5 m libres de altura mínima en vivienda
// más el forjado y el solado. Una nave de una planta puede medir 8: por eso
// solo se usa cuando no hay altura medida.
const METROS_PLANTA = 3;
// Menos de esto medido donde Catastro dice que hay un edificio: se construyó
// después del vuelo. Y en los árboles, lo que no llega es matorral.
const ALTURA_MINIMA = 2;
// Los árboles más altos de España pasan poco de 60 m; más es ruido del LiDAR.
const ARBOL_MAXIMO = 60;
// Lado de la malla que se pide: 150 celdas para 300 m, 2 m por celda (el dato
// original es de 2,5).
const CELDAS = 150;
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

// Catastro y el IGN contestan en Web Mercator (EPSG:3857) si se les pide así, y es la
// proyección que sirve igual para la península y Canarias.
const MUNDO = 20037508.342789;
const aMercator = (lat, lon) => [(lon * MUNDO) / 180, (Math.log(Math.tan(((90 + lat) * Math.PI) / 360)) / Math.PI) * MUNDO];
const deMercator = (x, y) => [(x * 180) / MUNDO, (Math.atan(Math.exp((y * Math.PI) / MUNDO)) * 360) / Math.PI - 90];

/** El WFS de edificios de Catastro (INSPIRE): cada volumen con sus plantas. */
export function urlCatastro(punto) {
  return `https://ovc.catastro.meh.es/INSPIRE/wfsBU.aspx?service=wfs&version=2.0.0&request=getfeature&typenames=BU.BUILDINGPART&SRSname=EPSG::3857&bbox=${cajaMercator(punto)}`;
}

function cajaMercator({ lat, lon }) {
  const dLat = RADIO_EDIFICIOS / M_GRADO;
  const dLon = dLat / Math.cos(lat * RAD);
  return [...aMercator(lat - dLat, lon - dLon), ...aMercator(lat + dLat, lon + dLon)].map((v) => v.toFixed(1)).join(',');
}

/**
 * La altura sobre el suelo medida con LiDAR (IGN, modelo digital de superficies
 * normalizado): de los edificios o de la vegetación. En texto (ArcGrid).
 * @param {'edificios'|'arboles'} capa
 */
export function urlAlturas(punto, capa) {
  return `https://wcs-mds.idee.es/mds?SERVICE=WCS&VERSION=1.0.0&REQUEST=GetCoverage&COVERAGE=${capa === 'arboles' ? 'mdsn_v025' : 'mdsn_e025'}&CRS=EPSG:3857&BBOX=${cajaMercator(punto)}&WIDTH=${CELDAS}&HEIGHT=${CELDAS}&FORMAT=ArcGrid`;
}

/**
 * Lee una malla ArcGrid. Lo que no es una altura posible queda en 0.
 * @returns {{columnas: number, filas: number, x: number, y: number, ancho: number, alto: number, z: Float32Array}}
 *   x, y: la esquina suroeste en Mercator; z: por filas, de norte a sur.
 */
export function leerAlturas(texto) {
  const n = (campo) => Number(typeof texto === 'string' ? texto.slice(0, 400).match(new RegExp(`${campo}\\s+(-?[\\d.]+)`, 'i'))?.[1] : NaN);
  const [columnas, filas, x, y, lado] = ['ncols', 'nrows', 'xllcorner', 'yllcorner', 'cellsize'].map(n);
  // Si la celda no sale cuadrada (unas décimas de milímetro), en vez de cellsize
  // manda dx y dy.
  const ancho = lado > 0 ? lado : n('\\bdx');
  const alto = lado > 0 ? lado : n('\\bdy');
  const vale = Number.isInteger(columnas) && Number.isInteger(filas) && columnas > 0 && filas > 0 && columnas * filas <= 250000 && ancho > 0 && alto > 0 && Math.abs(x) <= MUNDO && Math.abs(y) <= MUNDO;
  if (!vale) throw new Error('el IGN no ha contestado con alturas');
  // Los datos: las líneas que empiezan por un número.
  const datos = texto.split('\n').filter((l) => /^\s*-?\d/.test(l)).join(' ').trim().split(/\s+/);
  if (datos.length !== columnas * filas) throw new Error('las alturas del IGN han llegado cortadas');
  // El edificio más alto de España mide 249 m (Torre de Cristal, Madrid).
  const z = Float32Array.from(datos, (v) => (Number(v) > 0 && Number(v) <= 300 ? Number(v) : 0));
  return { columnas, filas, x, y, ancho, alto, z };
}

/** Las alturas medidas dentro de unos anillos [lon, lat]: la mediana, o null. */
export function alturaMedida(anillos, malla) {
  const r = anillos.map((a) => a.map(([lon, lat]) => aMercator(lat, lon)));
  const xs = r[0].map((q) => q[0]);
  const ys = r[0].map((q) => q[1]);
  const col = (v) => (v - malla.x) / malla.ancho;
  const fila = (v) => malla.filas - (v - malla.y) / malla.alto;
  const valores = [];
  const mirar = (i, j) => {
    const v = i >= 0 && j >= 0 && i < malla.columnas && j < malla.filas ? malla.z[j * malla.columnas + i] : 0;
    if (v >= ALTURA_MINIMA) valores.push(v);
  };
  for (let j = Math.max(0, Math.floor(fila(Math.max(...ys)))); j <= Math.min(malla.filas - 1, fila(Math.min(...ys))); j++)
    for (let i = Math.max(0, Math.floor(col(Math.min(...xs)))); i <= Math.min(malla.columnas - 1, col(Math.max(...xs))); i++)
      if (dentro(r, [malla.x + (i + 0.5) * malla.ancho, malla.y + (malla.filas - j - 0.5) * malla.alto])) mirar(i, j);
  // Más pequeño que una celda: la celda en la que cae su centro.
  if (!valores.length) mirar(Math.floor(col(xs.reduce((a, b) => a + b, 0) / xs.length)), Math.floor(fila(ys.reduce((a, b) => a + b, 0) / ys.length)));
  if (!valores.length) return null;
  valores.sort((a, b) => a - b);
  return valores[valores.length >> 1];
}

// Las celdas de una malla como prismas: seguidas en la fila y de altura
// parecida (3 m, una planta), una sola pieza. Así salen miles, no decenas de miles.
function piezas(malla, vale, extra) {
  const salida = [];
  for (let j = 0; j < malla.filas; j++) {
    const norte = malla.y + (malla.filas - j) * malla.alto;
    for (let i = 0; i < malla.columnas; ) {
      const k = j * malla.columnas;
      if (!vale(k + i)) {
        i++;
        continue;
      }
      let [a, min, max, suma] = [i, Infinity, 0, 0];
      while (i < malla.columnas && vale(k + i) && Math.max(max, malla.z[k + i]) - Math.min(min, malla.z[k + i]) <= 3) {
        min = Math.min(min, malla.z[k + i]);
        max = Math.max(max, malla.z[k + i]);
        suma += malla.z[k + i++];
      }
      const [o, e] = [malla.x + a * malla.ancho, malla.x + i * malla.ancho];
      salida.push({ altura: suma / (i - a), ...extra, anillos: [[deMercator(o, norte - malla.alto), deMercator(e, norte - malla.alto), deMercator(e, norte), deMercator(o, norte)]] });
    }
  }
  return salida;
}

/**
 * Lo que da sombra, con lo que haya llegado: los edificios de Catastro con su
 * altura medida (o la estimada por plantas); sin Catastro, los que vio el
 * LiDAR, a cuadros; y los árboles.
 * @param {{catastro: object[]|null, edificios: object|null, arboles: object|null}} d
 */
export function juntarAlturas({ catastro, edificios, arboles }) {
  let lista = [];
  let estimados = 0;
  if (catastro?.length)
    lista = catastro.map((e) => {
      const altura = edificios && alturaMedida(e.anillos, edificios);
      if (altura === null) estimados++;
      return { anillos: e.anillos, altura: altura ?? e.plantas * METROS_PLANTA };
    });
  else if (edificios) lista = piezas(edificios, (k) => edificios.z[k] >= ALTURA_MINIMA, { celda: true });
  // Donde hay edificio, lo que marca la capa de árboles son fachadas y antenas.
  const deArbol = (k) => arboles.z[k] >= ALTURA_MINIMA && arboles.z[k] <= ARBOL_MAXIMO && !(edificios?.z[k] > 0);
  const mismas = arboles && (!edificios || (edificios.columnas === arboles.columnas && edificios.filas === arboles.filas));
  const copas = mismas ? piezas(arboles, deArbol, { arbol: true }) : [];
  return { lista: [...lista, ...copas], edificios: lista.length, estimados, arboles: copas.length };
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
export function alturaEnPunto(locales) {
  return locales.reduce((m, e) => (!e.arbol && dentro(e.anillos, [0, 0]) ? Math.max(m, e.altura) : m), 0);
}

/**
 * ¿Tapa algún edificio el sol en el punto (el origen de `locales`)? Se mira
 * del punto hacia el sol. En una cubierta solo tapa lo que sobresale de ella.
 */
export function enSombra(locales, sol, base = alturaEnPunto(locales)) {
  if (!(sol.elevacion > 0)) return true;
  return locales.some((e) => {
    const v = vectorSombra(e.altura - base, sol);
    return v !== null && (dentro(e.anillos, [0, 0]) || corta(e.anillos, [0, 0], [-v[0], -v[1]]));
  });
}

/**
 * Los ratos de sol directo del punto en un día, mirando cada 5 min.
 * @returns {{tramos: Array<{inicio: number, fin: number}>, minutos: number, altura: number}}
 */
export function solDirecto(edificios, punto, desde) {
  const locales = enMetros(edificios, punto);
  const altura = alturaEnPunto(locales);
  const tramos = [];
  for (let ms = desde; ms < desde + 24 * 60 * MINUTO; ms += 5 * MINUTO) {
    if (enSombra(locales, posicionSol(ms, punto.lat, punto.lon), altura)) continue;
    const t = tramos.at(-1);
    if (t && t.fin === ms) t.fin = ms + 5 * MINUTO;
    else tramos.push({ inicio: ms, fin: ms + 5 * MINUTO });
  }
  return { tramos, minutos: tramos.reduce((s, t) => s + (t.fin - t.inicio) / MINUTO, 0), altura };
}
