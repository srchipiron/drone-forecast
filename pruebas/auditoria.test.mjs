// Errores encontrados en la auditoría de diciembre de 2026: cada uno con su prueba.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enlacesDe } from '../src/motor/enaire.js';
import { diarioValido } from '../src/motor/diario.js';
import { leerPrevision } from '../src/motor/meteo.js';
import { cuandoPlan, crearPlan, icsPlan, planesValidos } from '../src/motor/planificado.js';
import { construirPrevision, normalizarAjustes } from '../src/motor/prevision.js';
import { AHORA, LUGAR, respuestaOpenMeteo } from './fixtures/sinteticos.mjs';

const f = (hora, id) => hora.factores.find((x) => x.id === id);

test('la lluvia y las rachas de Open-Meteo son de la hora anterior: caen en su hora, no en la siguiente', () => {
  // Respuesta cruda: 2 mm y 90 % con la etiqueta de las 16:00 (llueve de 15 a 16 h),
  // racha de 25 m/s con la de las 19:00 (sopla de 18 a 19 h).
  const j = respuestaOpenMeteo();
  j.hourly.precipitation = j.hourly.time.map((_, k) => (k === 16 ? 2 : 0));
  j.hourly.precipitation_probability = j.hourly.time.map((_, k) => (k === 16 ? 90 : 0));
  j.hourly.wind_gusts_10m = j.hourly.time.map((_, k) => (k === 19 ? 25 : 5));
  const p = construirPrevision({ meteo: leerPrevision(j), lugar: LUGAR, ajustes: {}, ahora: AHORA });
  const hora = (h) => p.horas.find((x) => x.ms === Date.parse(`2026-06-21T${String(h - 2).padStart(2, '0')}:00:00Z`));
  assert.notEqual(f(hora(15), 'lluvia').estado, 'ok', 'de 15 a 16 h llueve');
  assert.equal(f(hora(16), 'lluvia').estado, 'ok', 'de 16 a 17 h ya no');
  assert.equal(f(hora(18), 'rachas').estado, 'no', 'de 18 a 19 h, rachas');
  assert.equal(f(hora(19), 'rachas').estado, 'ok');
  // La ventana de hoy no se come la hora de lluvia.
  const v = p.dias[0].ventana;
  assert.ok(v.fin <= hora(15).ms || v.inicio > hora(15).ms, 'la ventana no pasa por la hora de lluvia');
  // La última hora de la respuesta no tiene instante siguiente: sin lluvia ni
  // rachas saldría verde sin serlo, así que no se enseña (0.52.0).
  assert.equal(p.horas.at(-1).ms, (j.hourly.time.at(-2)) * 1000);
  assert.ok(p.horas.every((h) => h.racha10 !== null), 'ninguna hora sin rachas');
});

test('una zona horaria que Intl no conoce no tumba la previsión', () => {
  const j = respuestaOpenMeteo();
  j.timezone = 'Foo/Bar';
  const meteo = leerPrevision(j);
  assert.equal(meteo.zona, 'UTC');
  const p = construirPrevision({ meteo: { ...meteo, zona: 'Foo/Bar' }, lugar: LUGAR, ajustes: {}, ahora: AHORA });
  assert.equal(p.dias.length >= 7, true);
});

test('planes de una copia manipulada: fuera los id con saltos de línea y las zonas imposibles', () => {
  const bueno = crearPlan({ ms: AHORA + 86400000, horas: 2, lugar: { nombre: 'Getafe', ...LUGAR }, zona: 'Europe/Madrid' });
  const inyeccion = { ...bueno, id: 'x\r\nATTACH:http://malo' };
  const zonaMala = { ...bueno, id: 'otro', zona: 'Foo/Bar' };
  const v = planesValidos([bueno, inyeccion, zonaMala], AHORA);
  assert.deepEqual(v.map((p) => p.id), [bueno.id]);
  assert.ok(!icsPlan(v[0]).includes('ATTACH'), 'el .ics no lleva líneas metidas');
  // Textos que no son texto, a texto.
  const raro = planesValidos([{ ...bueno, nota: { a: 1 }, lugar: { ...bueno.lugar, nombre: 7 } }], AHORA)[0];
  assert.equal(typeof raro.nota, 'string');
  assert.equal(raro.lugar.nombre, '7');
  assert.doesNotThrow(() => cuandoPlan({ ...bueno, zona: 'Foo/Bar' }));
});

test('rachas: si la previsión principal no las trae y otro modelo las ve fuertes, ámbar', () => {
  const j = respuestaOpenMeteo();
  delete j.hourly.wind_gusts_10m;
  const meteo = leerPrevision(j);
  const consenso = new Map(meteo.horas.map((h) => [h.ms, { dispersion: null, modelos: 1, valores: {}, rachas: { gfs_seamless: 25 } }]));
  const p = construirPrevision({ meteo, consenso, lugar: LUGAR, ajustes: {}, ahora: AHORA });
  assert.equal(f(p.actual, 'rachas').estado, 'precaucion');
  assert.match(f(p.actual, 'rachas').detalle, /GFS ve rachas/);
});

test('ENAIRE: un enlace que no se puede leer se salta, sin tumbar los demás', () => {
  const html = '<a href="https://a:b">x</a><a href="https://%">y</a><a href="https://www.enaire.es/uas"></a>';
  assert.deepEqual(enlacesDe(html), [{ url: 'https://www.enaire.es/uas', texto: 'www.enaire.es' }]);
});

test('dron personalizado con la temperatura al revés: se da la vuelta', () => {
  const a = normalizarAjustes({ personalizado: { tempMin: 20, tempMax: 10 } });
  assert.deepEqual([a.personalizado.tempMin, a.personalizado.tempMax], [10, 20]);
});

test('inspección: su turbulencia no pisa a la general (ids distintos)', () => {
  const p = construirPrevision({ meteo: leerPrevision(respuestaOpenMeteo()), lugar: LUGAR, ajustes: { modo: 'profesional', mision: 'inspeccion' }, ahora: AHORA });
  const ids = p.actual.factores.map((x) => x.id);
  assert.equal(new Set(ids).size, ids.length, `ids repetidos: ${ids}`);
  assert.ok(ids.includes('turbulencia-insp'));
});

test('diario: una entrada sin longitud no vale', () => {
  const e = { id: 'a', ms: 1, lugar: { lat: 40 }, valoracion: 'bien', prevision: { estado: 'ok' } };
  assert.equal(diarioValido([e]).length, 0);
  assert.equal(diarioValido([{ ...e, lugar: { lat: 40, lon: -3 } }]).length, 1);
});

test('almacén roto: ajustes, lugar y favoritos no tumban el arranque', async () => {
  const { lugarValido, favoritosValidos } = await import('../src/motor/copia.js');
  for (const roto of [null, 'texto', 7, []]) {
    const a = normalizarAjustes(roto);
    assert.equal(typeof a, 'object');
    assert.ok(a.personalizado && a.moto, `ajustes de partida con ${JSON.stringify(roto)}`);
  }
  assert.equal(lugarValido({ lat: 'x', lon: 1 }), null);
  assert.equal(lugarValido(null), null);
  assert.deepEqual(lugarValido({ nombre: 'Toledo', lat: 39.86, lon: -4.02 }), { nombre: 'Toledo', zona: '', lat: 39.86, lon: -4.02 });
  assert.deepEqual(favoritosValidos({ no: 'lista' }), []);
  assert.equal(favoritosValidos([null, { lat: 1, lon: 2 }, 'x']).length, 1);
});
