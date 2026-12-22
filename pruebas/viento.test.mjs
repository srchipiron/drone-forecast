import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mezclaViento, nivelesConMezcla, perfilViento, rachaEnAltura, vientoEnAltura, vientoTramo } from '../src/motor/viento.js';
import { leerPrevision } from '../src/motor/meteo.js';
import { respuestaOpenMeteo } from './fixtures/sinteticos.mjs';

const niv = { 10: 4, 80: 6, 120: 7, 180: 8 };

test('en un nivel del modelo devuelve su valor', () => {
  assert.equal(vientoEnAltura(niv, 120).valor, 7);
  assert.equal(vientoEnAltura(niv, 120).estimado, false);
});

test('entre niveles interpola y queda entre los dos', () => {
  const v = vientoEnAltura(niv, 100).valor;
  assert.ok(v > 6 && v < 7, `${v}`);
});

test('por debajo de 10 m baja y se marca como estimado', () => {
  const r = vientoEnAltura(niv, 5);
  assert.ok(r.valor < 4 && r.estimado);
});

test('sin niveles altos extrapola desde 10 m', () => {
  const r = vientoEnAltura({ 10: 4, 80: null, 120: null, 180: null }, 120);
  assert.ok(r.valor > 5 && r.valor < 6 && r.estimado, `${r.valor}`);
});

test('sin ningún dato no inventa', () => {
  assert.equal(vientoEnAltura({}, 120).valor, null);
});

test('la racha en altura suma el exceso de la de 10 m', () => {
  assert.equal(rachaEnAltura(9, 4, 7), 12);
  assert.equal(rachaEnAltura(null, 4, 7), null);
  assert.equal(rachaEnAltura(3, 4, 7), 7);
});

test('perfil: a 120 m marca ese nivel y va de arriba abajo', () => {
  const f = perfilViento(niv, 120);
  assert.deepEqual(f.map((x) => x.altura), [180, 120, 80, 10]);
  assert.deepEqual(f.filter((x) => x.vuelo).map((x) => x.altura), [120]);
});

test('perfil: una altura entre niveles se añade en su sitio con su valor interpolado', () => {
  const f = perfilViento(niv, 100);
  assert.deepEqual(f.map((x) => x.altura), [180, 120, 100, 80, 10]);
  const vuelo = f.find((x) => x.vuelo);
  assert.equal(vuelo.altura, 100);
  assert.ok(vuelo.valor > 6 && vuelo.valor < 7);
  assert.equal(vuelo.estimado, false);
});

test('perfil: por debajo de 10 m va al final y estimado; sin niveles no inventa', () => {
  const f = perfilViento(niv, 5);
  assert.equal(f.at(-1).altura, 5);
  assert.equal(f.at(-1).estimado, true);
  assert.deepEqual(perfilViento({}, 120), []);
  assert.deepEqual(perfilViento({ 10: 4 }, 10).map((x) => [x.altura, x.vuelo]), [[10, true]]);
});

test('consenso: media de los modelos; con cinco o más, sin el más alto ni el más bajo', () => {
  assert.deepEqual(mezclaViento({ a: 4, b: 5, c: 6 }), { valor: 5, n: 3, recortada: false });
  // Un modelo que se va (20) no arrastra a los demás; tampoco el más flojo.
  assert.deepEqual(mezclaViento({ a: 2, b: 5, c: 6, d: 7, e: 20 }), { valor: 6, n: 5, recortada: true });
  assert.equal(mezclaViento({ a: 4, b: 5 }), null, 'con dos no hay mezcla');
  assert.equal(mezclaViento({ a: 4, b: null, c: -1, d: NaN, e: 6 }), null, 'lo que no es un viento no cuenta');
  assert.equal(mezclaViento(undefined), null);
});

test('consenso: los niveles del principal llevados al viento de la mezcla, con su perfil', () => {
  const n = nivelesConMezcla({ 10: 4, 80: 6, 120: 7, 180: null }, 6);
  assert.equal(n[10], 6);
  assert.ok(Math.abs(n[80] - 9) < 1e-9, 'mismo cociente que el principal (6/4)');
  assert.ok(Math.abs(n[120] - 10.5) < 1e-9);
  assert.equal(n[180], null, 'lo que no había sigue sin estar');
  // Casi en calma el cociente se dispara: ley potencial.
  const c = nivelesConMezcla({ 10: 0.5, 80: 3, 120: 3, 180: 3 }, 4);
  assert.equal(c[10], 4);
  // (3 + 3,5 · 12^0,14 ≈ 8; con el cociente 4/0,5 serían 24.)
  assert.ok(c[120] > 4 && c[120] < 9, `en calma, sin dispararse: ${c[120]}`);
  // Si la mezcla es más floja, nunca por debajo de cero.
  assert.ok(Object.values(nivelesConMezcla({ 10: 1, 80: 9, 120: 9, 180: 9 }, 0)).every((v) => v >= 0));
  assert.equal(nivelesConMezcla(niv, null), niv, 'sin mezcla, el principal tal cual');
});

test('tramo: el viento de 14 a 15 es el mayor del de las 14 y el de las 15', () => {
  assert.equal(vientoTramo(4, 9), 9);
  assert.equal(vientoTramo(9, 4), 9);
  assert.equal(vientoTramo(null, 4), 4, 'si falta un extremo, el otro');
  assert.equal(vientoTramo(null, undefined), null);
  // Leído de Open-Meteo: el viento que sube a las 15 ya se ve en el tramo de las 14.
  const m = leerPrevision(respuestaOpenMeteo({ viento: (k) => (k >= 15 ? 12 : 4) }));
  assert.equal(m.horas[14].niveles[10], 12);
  assert.equal(m.horas[13].niveles[10], 4);
  assert.ok(Math.abs(m.horas[14].niveles[120] - 12 * 1.4) < 1e-9, 'en todos los niveles');
});
