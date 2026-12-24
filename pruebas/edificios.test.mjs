import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { alturaMedida, barrido, dentro, enSombra, juntarAlturas, leerAlturas, leerCatastro, solDirecto, urlAlturas, urlCatastro, vectorSombra } from '../src/motor/edificios.js';
import { normalizarFoto } from '../src/motor/fotogrametria.js';

// Respuesta real de Catastro (Toledo, 24-12-2026) recortada a tres volúmenes:
// uno de 3 plantas, uno de 2 con patio y uno de 0.
const gml = readFileSync(new URL('./fixtures/catastro.gml', import.meta.url), 'utf8');
const TOLEDO = { lat: 39.8628, lon: -4.0273 };
const cuadro = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const local = (altura, ...anillos) => ({ altura, anillos });
const M = 111320;
const enGrados = (e, p) => ({ ...e, anillos: e.anillos.map((r) => r.map(([x, y]) => [p.lon + x / (M * Math.cos((p.lat * Math.PI) / 180)), p.lat + y / M])) });

test('Catastro: lee plantas y contornos con sus patios, en grados, y quita lo que no levanta del suelo', () => {
  const l = leerCatastro(gml);
  assert.deepEqual(l.map((e) => [e.plantas, e.anillos.length]), [[3, 1], [2, 2]]);
  assert.equal(l[0].anillos[0].length, 10, 'sin repetir el primer punto');
  for (const [lon, lat] of l.flatMap((e) => e.anillos.flat())) assert.ok(Math.abs(lat - TOLEDO.lat) < 0.004 && Math.abs(lon - TOLEDO.lon) < 0.005, `${lat}, ${lon}`);
  assert.match(urlCatastro(TOLEDO), /^https:\/\/ovc\.catastro\.meh\.es\/.*BUILDINGPART&SRSname=EPSG::3857&bbox=-448\d+\.\d,484\d+\.\d,-448\d+\.\d,484\d+\.\d$/);
});

test('Catastro: «sin registros» es una lista vacía; un error o una web, un fallo', () => {
  const aviso = (t) => `<?xml version='1.0'?><ExceptionReport><ExceptionText><![CDATA[${t}]]></ExceptionText></ExceptionReport>`;
  assert.deepEqual(leerCatastro(aviso('No records founded for BBOX and SRS provided')), []);
  assert.throws(() => leerCatastro(aviso('otra cosa')), /rechazado/);
  assert.throws(() => leerCatastro('<html>'), /no ha contestado/);
  assert.throws(() => leerCatastro(null), /no ha contestado/);
  const roto = gml.replace(/(<gml:posList[^>]*>) \S+/, '$1 hola');
  assert.equal(leerCatastro(roto).length, 1, 'un contorno roto se salta');
});

test('la sombra cae al lado contrario del sol y mide lo que toca', () => {
  const [e, n] = vectorSombra(10, { elevacion: 45, azimut: 180 });
  assert.ok(Math.abs(e) < 1e-9 && Math.abs(n - 10) < 1e-9, 'sol al sur: 10 m al norte');
  assert.ok(vectorSombra(10, { elevacion: 30, azimut: 90 })[0] < -17);
  assert.equal(vectorSombra(10, { elevacion: -1, azimut: 90 }), null);
});

test('lo barrido, pintado con «nonzero», es exactamente la sombra: también con patio y sea cual sea el giro', () => {
  const giro = (r) => [...r].reverse();
  const vuelta = (polis, [px, py]) =>
    polis.reduce((w, r) => w + r.reduce((s, [x, y], i) => {
      const [u, v] = r[(i + 1) % r.length];
      const l = (u - x) * (py - y) - (px - x) * (v - y);
      return y <= py ? (v > py && l > 0 ? s + 1 : s) : v <= py && l < 0 ? s - 1 : s;
    }, 0), 0);
  const patio = cuadro(4, 4, 16, 16);
  for (const anillos of [[cuadro(0, 0, 20, 20), patio], [giro(cuadro(0, 0, 20, 20)), patio], [[[0, 0], [20, 0], [20, 8], [8, 8], [8, 20], [0, 20]]]])
    for (const v of [[7, 5], [-3, 9], [40, -2]]) {
      const polis = barrido(anillos, v);
      for (let k = 0; k < 400; k++) {
        const q = [((k * 7.31) % 90) - 25 + 0.013, ((k * 3.17) % 50) - 15 + 0.017];
        let esperado = false;
        for (let t = 0; t <= 1; t += 0.002) if (dentro(anillos, [q[0] - v[0] * t, q[1] - v[1] * t])) { esperado = true; break; }
        assert.equal(vuelta(polis, q) !== 0, esperado, `${q} con ${v}`);
      }
    }
});

test('un punto queda a la sombra si el edificio sube más que el rayo; en la cubierta, solo lo que sobresale', () => {
  const sur = local(15, cuadro(-20, -30, 20, -10)); // 15 m de alto, a 10 m al sur
  assert.equal(enSombra([sur], { elevacion: 50, azimut: 180 }), true, '15 m dan 12,6 m de sombra');
  assert.equal(enSombra([sur], { elevacion: 60, azimut: 180 }), false, '8,7 m no llegan');
  assert.equal(enSombra([sur], { elevacion: 20, azimut: 0 }), false, 'el sol al otro lado');
  assert.equal(enSombra([], { elevacion: -5, azimut: 0 }), true, 'de noche no hay sol');
  const debajo = local(12, cuadro(-5, -5, 5, 5));
  assert.equal(enSombra([sur, debajo], { elevacion: 25, azimut: 180 }), false, 'a 12 m, el de 15 solo sobresale 3');
  assert.equal(enSombra([sur, debajo], { elevacion: 10, azimut: 180 }), true);
});

test('sol directo del día: un bloque al sur quita el mediodía de invierno, no el de verano', () => {
  const bloque = (alto) => [enGrados(local(alto, cuadro(-8, -35, 8, -15)), TOLEDO)];
  const invierno = solDirecto(bloque(15), TOLEDO, Date.parse('2026-12-20T23:00:00Z'));
  const verano = solDirecto(bloque(15), TOLEDO, Date.parse('2026-06-20T22:00:00Z'));
  assert.equal(invierno.tramos.length, 2, 'mañana y tarde');
  assert.ok(invierno.tramos.every((t) => !(t.inicio <= Date.parse('2026-12-21T12:16:00Z') && t.fin > Date.parse('2026-12-21T12:16:00Z'))));
  assert.equal(verano.tramos.length, 1);
  assert.ok(verano.minutos > 14 * 60);
  assert.equal(solDirecto(bloque(5), TOLEDO, Date.parse('2026-12-20T23:00:00Z')).tramos.length, 1, 'con 5 m de alto ya no llega la sombra');
});

// Malla de 6 × 6 celdas de 2 m de Mercator, con la forma de la del IGN.
const MX = -447700;
const MY = 4845300;
const malla = (f) => `ncols        6\nnrows        6\nxllcorner    ${MX}.000000000012\nyllcorner    ${MY}.0\ncellsize     2.000000000000\n${Array.from({ length: 6 }, (_, j) => ` ${Array.from({ length: 6 }, (_, i) => f(i, j).toFixed(3)).join(' ')}`).join('\n')}\n`;
const aGrados = ([x, y]) => [(x * 180) / 20037508.342789, (Math.atan(Math.exp((y * Math.PI) / 20037508.342789)) * 360) / Math.PI - 90];
const casa = (x0, y0, x1, y1) => cuadro(MX + x0, MY + y0, MX + x1, MY + y1).map(aGrados);

test('alturas del IGN: se lee la malla, y la de un edificio es la mediana de lo medido dentro', () => {
  // Bloque de 20 m en la mitad oeste, con una antena de 60; al este, la calle.
  const m = leerAlturas(malla((i, j) => (i < 3 ? (i === 1 && j === 1 ? 60 : 20) : 0)));
  assert.deepEqual([m.columnas, m.filas, m.ancho, m.alto, m.z.length], [6, 6, 2, 2, 36]);
  assert.equal(alturaMedida([casa(0, 0, 6, 12)], m), 20, 'la antena no cuenta');
  assert.equal(alturaMedida([casa(1.2, 1.2, 1.8, 1.8)], m), 20, 'más pequeño que una celda');
  assert.equal(alturaMedida([casa(8, 0, 12, 12)], m), null, 'donde no se midió nada');
  assert.equal(alturaMedida([casa(100, 100, 110, 110)], m), null, 'fuera de la malla');
  // De norte a sur: la primera fila es la de arriba.
  const n = leerAlturas(malla((i, j) => (j === 0 ? 9 : 0)));
  assert.equal(alturaMedida([casa(0, 10, 12, 12)], n), 9);
  assert.equal(alturaMedida([casa(0, 0, 12, 2)], n), null);
  assert.equal(leerAlturas(malla(() => -9999)).z.every((v) => v === 0), true, 'sin dato no es una altura');
  // Como contesta en unos sitios sí y en otros no (visto en Toledo).
  const dxdy = leerAlturas(malla(() => 5).replace(/cellsize.*/, 'dx           2.605333333333\ndy           2.605999999998'));
  assert.deepEqual([dxdy.ancho, dxdy.alto, dxdy.z.length], [2.605333333333, 2.605999999998, 36]);
  assert.throws(() => leerAlturas('<ServiceExceptionReport>'), /no ha contestado/);
  assert.throws(() => leerAlturas(malla(() => 1).slice(0, 200)), /cortadas/);
  assert.match(urlAlturas(TOLEDO, 'edificios'), /COVERAGE=mdsn_e025&CRS=EPSG:3857&BBOX=-448\d+\.\d,/);
  assert.match(urlAlturas(TOLEDO, 'arboles'), /COVERAGE=mdsn_v025&/);
});

test('lo que da sombra: altura medida, si no la de las plantas; sin Catastro, a cuadros; y los árboles', () => {
  const edificios = leerAlturas(malla((i) => (i < 3 ? 20 : 0)));
  const arboles = leerAlturas(malla((i, j) => (i === 0 ? 12 : i === 5 && j < 2 ? 8 : i === 5 && j === 4 ? 90 : i === 4 ? 1 : 0)));
  const catastro = [{ plantas: 5, anillos: [casa(0, 0, 6, 12)] }, { plantas: 2, anillos: [casa(7, 0, 9, 4)] }];
  const r = juntarAlturas({ catastro, edificios, arboles });
  assert.deepEqual([r.edificios, r.estimados, r.arboles], [2, 1, 2], 'árboles: ni sobre el edificio, ni matorral, ni ruido');
  assert.deepEqual(r.lista.map((e) => [e.altura, Boolean(e.arbol)]), [[20, false], [6, false], [8, true], [8, true]]);
  const solo = juntarAlturas({ catastro: null, edificios, arboles: null });
  assert.deepEqual([solo.lista.length, solo.lista[0].altura, solo.lista[0].celda], [6, 20, true], 'una pieza por fila');
  assert.equal(juntarAlturas({ catastro, edificios: null, arboles: null }).lista[0].altura, 15);
  assert.deepEqual(juntarAlturas({ catastro: [], edificios: null, arboles: null }).lista, []);
  // Debajo de un árbol se está en el suelo y a la sombra.
  const copa = { altura: 8, arbol: true, anillos: [cuadro(-2, -2, 2, 2)] };
  assert.equal(enSombra([copa], { elevacion: 50, azimut: 180 }), true);
});

test('las sombras vienen activadas y se pueden quitar', () => {
  assert.deepEqual([normalizarFoto({}).sombras, normalizarFoto({ edificios: false }).sombras, normalizarFoto({ sombras: false }).sombras], [true, true, false]);
});
