import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RADIOS, factorRelieve, leerRelieve, puntosRelieve, urlRelieve } from '../src/motor/relieve.js';
import { leerPrevision } from '../src/motor/meteo.js';
import { construirPrevision } from '../src/motor/prevision.js';
import { perfilViento } from '../src/motor/viento.js';
import { AHORA, LUGAR, respuestaOpenMeteo } from './fixtures/sinteticos.mjs';

const cerro = (z0, anillo1, anillo2 = anillo1) => [z0, ...Array(8).fill(anillo1), ...Array(8).fill(anillo2)];
const km = (a, b) => {
  const r = Math.PI / 180;
  return 6371 * Math.acos(Math.sin(a.lat * r) * Math.sin(b.lat * r) + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.cos((a.lon - b.lon) * r));
};

test('relieve: el punto y dos anillos de 8 a 1 y 2,5 km, en una sola petición a Open-Meteo', () => {
  const p = puntosRelieve(40.4, -3.7);
  assert.equal(p.length, 17);
  assert.deepEqual(p[0], { lat: 40.4, lon: -3.7 });
  for (const q of p.slice(1, 9)) assert.ok(Math.abs(km(p[0], q) - RADIOS[0] / 1000) < 0.01);
  for (const q of p.slice(9)) assert.ok(Math.abs(km(p[0], q) - RADIOS[1] / 1000) < 0.01);
  const u = new URL(urlRelieve(40.4, -3.7));
  assert.equal(u.origin + u.pathname, 'https://api.open-meteo.com/v1/elevation');
  assert.equal(u.searchParams.get('latitude').split(',').length, 17);
});

test('relieve: se lee validado (el mar, a 0; basura o cuentas que no cuadran, nada)', () => {
  assert.deepEqual(leerRelieve({ elevation: cerro(120, -3) }), cerro(120, 0));
  assert.equal(leerRelieve({ elevation: [1, 2] }), null);
  assert.equal(leerRelieve({ elevation: [...cerro(1, 1).slice(1), 'x'] }), null);
  assert.equal(leerRelieve(null), null);
});

test('relieve: factor orográfico del Eurocódigo 1 (llano, cerro, acantilado, valle)', () => {
  assert.equal(factorRelieve(cerro(650, 640), 120).factor, 1, 'Φ < 0,05: llano');
  // Φ = 0,1 en la cima: 1 + 2·s·Φ, con s = 1 a ras de suelo y menos arriba.
  assert.ok(Math.abs(factorRelieve(cerro(800, 700, 780), 2).factor - 1.2) < 0.01);
  const a120 = factorRelieve(cerro(800, 700, 780), 120);
  assert.ok(a120.factor > 1.1 && a120.factor < 1.2, `a 120 m se nota menos: ${a120.factor}`);
  assert.equal(a120.desnivel, 100);
  // Acantilado de 300 m sobre el mar: Φ ≥ 0,3, el tope de la norma (1 + 0,6·s).
  const acantilado = factorRelieve(cerro(300, 0), 2);
  assert.ok(Math.abs(acantilado.factor - 1.6) < 0.01);
  // Pendiente más suave a lo lejos que cerca: cuenta la que más acelera.
  assert.ok(factorRelieve(cerro(800, 790, 500), 2).factor > 1.2, 'una loma ancha (300 m en 2,5 km) también');
  assert.equal(factorRelieve(cerro(400, 600), 120).factor, 1, 'en un valle no se rebaja');
  assert.equal(factorRelieve(null, 120), null);
});

test('previsión: el relieve acelera el viento y las rachas a la altura de vuelo (no en moto)', () => {
  const meteo = leerPrevision(respuestaOpenMeteo({ viento: 4, racha: 7 }));
  const llano = construirPrevision({ meteo, lugar: LUGAR, ajustes: { altitud: 120 }, ahora: AHORA });
  const alto = construirPrevision({ meteo, relieve: cerro(800, 700, 780), lugar: LUGAR, ajustes: { altitud: 120 }, ahora: AHORA });
  const f = alto.relieve.factor;
  assert.ok(Math.abs(alto.actual.vientoAlt - llano.actual.vientoAlt * f) < 1e-9);
  assert.ok(Math.abs(alto.actual.rachaAlt - llano.actual.rachaAlt - (alto.actual.vientoAlt - llano.actual.vientoAlt)) < 1e-9, 'mismo exceso de racha');
  assert.match(alto.actual.factores.find((x) => x.id === 'viento').detalle, /\+\d+ % por el relieve/);
  assert.doesNotMatch(llano.actual.factores.find((x) => x.id === 'viento').detalle, /relieve/);
  const moto = construirPrevision({ meteo, relieve: cerro(800, 700, 780), lugar: LUGAR, ajustes: { uso: 'moto' }, ahora: AHORA });
  assert.equal(moto.relieve, null);
});

test('perfil de viento: solo la fila de vuelo lleva el relieve', () => {
  const filas = perfilViento({ 10: 4, 80: 5, 120: 6, 180: 7 }, 120, 1.2);
  const vuelo = filas.find((x) => x.vuelo);
  assert.ok(Math.abs(vuelo.valor - 7.2) < 1e-9);
  assert.equal(vuelo.relieve, true);
  assert.equal(filas.find((x) => x.altura === 80).valor, 5);
  assert.equal(perfilViento({ 10: 4, 80: 5, 120: 6, 180: 7 }, 50, 1.2).find((x) => x.vuelo).relieve, true);
  assert.equal(perfilViento({ 10: 4 }, 120).find((x) => x.vuelo).relieve, false);
});
