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
  const da = (valores, esperado, resto, horas) => {
    const { valor, ...r } = mezclaViento(valores, horas);
    assert.ok(Math.abs(valor - esperado) < 1e-9, `${valor}, no ${esperado}`);
    assert.deepEqual(r, resto);
  };
  // La media y un 10 % más: los modelos se quedan cortos.
  da({ a: 4, b: 5, c: 6 }, 5.5, { n: 3, recortada: false, fino: false });
  // Un modelo que se va (20) no arrastra a los demás; tampoco el más flojo.
  da({ a: 2, b: 5, c: 6, d: 7, e: 20 }, 6.6, { n: 5, recortada: true, fino: false });
  // Météo-France pesa el 40 % las primeras 48 h; después, como los demás.
  const mf = { a: 2, b: 5, c: 6, d: 7, meteofrance_seamless: 11 };
  da(mf, (6 * 0.6 + 11 * 0.4) * 1.1, { n: 5, recortada: true, fino: true }, 48);
  da(mf, 6.6, { n: 5, recortada: true, fino: false }, 49);
  assert.equal(mezclaViento({ a: 4, b: 5 }), null, 'con dos no hay mezcla');
  assert.equal(mezclaViento({ a: 4, b: null, c: -1, d: NaN, e: 6 }), null, 'lo que no es un viento no cuenta');
  assert.equal(mezclaViento(undefined), null);
});

test('consenso: cada nivel del principal, movido por la diferencia a 10 m', () => {
  const n = nivelesConMezcla({ 10: 4, 80: 6, 120: 7, 180: null }, 6);
  assert.equal(n[10], 6);
  assert.ok(Math.abs(n[120] - (7 + 2 * 12 ** 0.14)) < 1e-9, 'la diferencia (2) crece con la altura como en terreno abierto');
  assert.equal(n[180], null, 'lo que no había sigue sin estar');
  // Noche con calma abajo y viento arriba: 2 m/s más en el suelo no pueden
  // ser 8 más a la altura de vuelo (con el cociente 8/2 salían 16).
  const noche = nivelesConMezcla({ 10: 2, 80: 7, 120: 8, 180: 9 }, 4);
  assert.ok(noche[120] > 10 && noche[120] < 11, `${noche[120]}`);
  // Si la mezcla es más floja, nunca por debajo de cero.
  assert.ok(Object.values(nivelesConMezcla({ 10: 5, 80: 5, 120: 5, 180: 5 }, 0)).every((v) => v >= 0));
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
