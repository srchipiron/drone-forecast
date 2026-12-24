import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { barrido, dentro, enSombra, leerCatastro, solDirecto, urlCatastro, vectorSombra } from '../src/motor/edificios.js';
import { normalizarFoto } from '../src/motor/fotogrametria.js';

// Respuesta real de Catastro (Toledo, 24-12-2026) recortada a tres volúmenes:
// uno de 3 plantas, uno de 2 con patio y uno de 0.
const gml = readFileSync(new URL('./fixtures/catastro.gml', import.meta.url), 'utf8');
const TOLEDO = { lat: 39.8628, lon: -4.0273 };
const cuadro = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const local = (plantas, ...anillos) => ({ plantas, anillos });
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
  const sur = local(5, cuadro(-20, -30, 20, -10)); // 15 m de alto, a 10 m al sur
  assert.equal(enSombra([sur], { elevacion: 50, azimut: 180 }, 3), true, '15 m dan 12,6 m de sombra');
  assert.equal(enSombra([sur], { elevacion: 60, azimut: 180 }, 3), false, '8,7 m no llegan');
  assert.equal(enSombra([sur], { elevacion: 20, azimut: 0 }, 3), false, 'el sol al otro lado');
  assert.equal(enSombra([], { elevacion: -5, azimut: 0 }, 3), true, 'de noche no hay sol');
  const debajo = local(4, cuadro(-5, -5, 5, 5));
  assert.equal(enSombra([sur, debajo], { elevacion: 25, azimut: 180 }, 3), false, 'a 12 m, el de 15 solo sobresale 3');
  assert.equal(enSombra([sur, debajo], { elevacion: 10, azimut: 180 }, 3), true);
});

test('sol directo del día: un bloque al sur quita el mediodía de invierno, no el de verano', () => {
  const lista = [enGrados(local(5, cuadro(-8, -35, 8, -15)), TOLEDO)];
  const invierno = solDirecto(lista, TOLEDO, Date.parse('2026-12-20T23:00:00Z'), 3);
  const verano = solDirecto(lista, TOLEDO, Date.parse('2026-06-20T22:00:00Z'), 3);
  assert.equal(invierno.tramos.length, 2, 'mañana y tarde');
  assert.ok(invierno.tramos.every((t) => !(t.inicio <= Date.parse('2026-12-21T12:16:00Z') && t.fin > Date.parse('2026-12-21T12:16:00Z'))));
  assert.equal(verano.tramos.length, 1);
  assert.ok(verano.minutos > 14 * 60);
  assert.equal(solDirecto(lista, TOLEDO, Date.parse('2026-12-20T23:00:00Z'), 1).tramos.length, 1, 'con 5 m de alto ya no llega la sombra');
});

test('los ajustes de los edificios se guardan dentro de lo posible', () => {
  assert.deepEqual([normalizarFoto({}).edificios, normalizarFoto({}).planta], [false, 3]);
  assert.deepEqual([normalizarFoto({ edificios: true, planta: '8' }).planta, normalizarFoto({ edificios: 'si', planta: 99 }).edificios, normalizarFoto({ planta: 99 }).planta], [8, false, 12]);
});
