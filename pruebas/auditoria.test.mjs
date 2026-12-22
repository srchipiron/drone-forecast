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

// ---------- Auditoría de la 0.61.0 ----------
{
  const { construirPrevision } = await import('../src/motor/prevision.js');
  const { leerPrevision, urlPrevision } = await import('../src/motor/meteo.js');
  const { irradianciaPanel } = await import('../src/motor/irradiancia.js');
  const { combinarPrevisiones, crearTrabajo, valorarDia } = await import('../src/motor/trabajos.js');
  const { huecosPlan, planesValidos } = await import('../src/motor/planificado.js');
  const { diarioValido } = await import('../src/motor/diario.js');
  const { ajustesAgenda } = await import('../src/motor/agenda.js');
  const { AHORA, LUGAR, respuestaOpenMeteo } = await import('./fixtures/sinteticos.mjs');
  const HORA = 3600000;
  const prev = (op = {}, ajustes = {}, ahora = AHORA) => construirPrevision({ meteo: leerPrevision(respuestaOpenMeteo(op)), lugar: LUGAR, ajustes, ahora });
  const factorDe = (h, id) => h.factores.find((f) => f.id === id);

  test('la hora que acaba en tormenta o en niebla no sale en verde', () => {
    // El código y la visibilidad malos, solo en el instante de las 16:00.
    const tormenta = prev({ codigo: (k) => (k === 16 ? 95 : 1) }).horas;
    assert.deepEqual([14, 15, 16, 17].map((k) => factorDe(tormenta[k], 'lluvia').estado), ['ok', 'no', 'no', 'ok']);
    const niebla = prev({ codigo: (k) => (k === 16 ? 45 : 1) }).horas;
    assert.equal(factorDe(niebla[15], 'visibilidad').estado, 'no');
    assert.equal(prev({ vis: (k) => (k === 16 ? 100 : 24000) }).horas[15].visibilidad, 100);
    // Lo leve no se adelanta: el código sigue siendo el del principio.
    assert.equal(prev({ codigo: (k) => (k === 16 ? 61 : 1) }).horas[15].codigo, 1);
  });

  test('sin dato de rachas, lluvia o irradiancia: ámbar, nunca verde', () => {
    const sin = (claves, ajustes) => {
      const r = respuestaOpenMeteo();
      for (const c of claves) delete r.hourly[c];
      return construirPrevision({ meteo: leerPrevision(r), lugar: LUGAR, ajustes, ahora: AHORA }).actual;
    };
    assert.equal(sin(['wind_gusts_10m'], {}).estado, 'precaucion');
    assert.equal(factorDe(sin(['precipitation', 'precipitation_probability'], {}), 'lluvia').estado, 'precaucion');
    const moto = sin(['wind_speed_10m', 'wind_gusts_10m'], { uso: 'moto' });
    assert.deepEqual([factorDe(moto, 'viento').estado, factorDe(moto, 'rachas').estado], ['precaucion', 'precaucion']);
    assert.equal(factorDe(sin(['shortwave_radiation'], { modo: 'profesional', mision: 'termografia_fv' }), 'irradiancia').estado, 'precaucion');
  });

  test('irradiancia: con el sol poniéndose no salen 700 W/m² en paneles al oeste', () => {
    // 27 de marzo, 19:00 en Madrid: el sol se pone dentro de esa hora.
    const w = irradianciaPanel({ global: 11, directa: 5, difusa: 6, ms: Date.parse('2026-03-27T18:00:00Z'), lat: 40.4, lon: -3.7, inclinacion: 30, orientacion: 270 });
    assert.ok(w > 5 && w < 100, `${w}`);
  });

  test('varios puntos: la ventana del día sale del peor, no del primero', () => {
    const c = combinarPrevisiones([prev(), prev({ viento: 20, racha: 25 })], AHORA);
    assert.ok(c.dias.every((d) => d.ventana === null && d.porQue === 'viento'), JSON.stringify(c.dias[0].porQue));
    assert.equal(c.proxima, null);
    assert.equal(c.actual.estado, 'no');
  });

  test('de madrugada cuenta la lluvia de ayer; si no se sabe, no se da por seco', () => {
    assert.match(urlPrevision(40, -3), /past_days=1/);
    const noche = Date.parse('2026-06-21T22:10:00Z'); // las 00:10 del 22
    const p = prev({ lluvia: (k) => (k < 24 ? 3 : 0) }, {}, noche);
    assert.equal(p.dias[0].horas[0].lluviaPrev6h, 18);
    assert.equal(p.horas[2].lluviaPrev6h, null);
  });

  test('planes y trabajos: no ofrecen una hora a la que le queda un minuto', () => {
    const casi = Date.parse('2026-06-21T08:59:00Z'); // las 10:59
    const p = prev({}, {}, casi);
    assert.equal(huecosPlan(p, 1, casi)[0].ms, casi + 60000);
    const t = { horaInicio: 8, horaFin: 11, horasJornada: 1 };
    assert.equal(valorarDia(p.dias[0], t, p.zona, casi).porQue, 'ya pasó');
    assert.equal(valorarDia(p.dias[0], t, p.zona, casi - 30 * 60000).inicio, casi + 60000 - HORA);
  });

  test('una copia manipulada: ni líneas coladas en el calendario ni fechas que tumban la pantalla', () => {
    const base = { nombre: 'Obra', lugar: LUGAR, tipo: 'general', desde: '2026-06-22', hasta: '2026-06-26', horaInicio: 9, horaFin: 14, jornadas: 1, horasJornada: 2 };
    assert.match(crearTrabajo({ ...base, id: 'x\r\nATTACH:http://malo.example' }, AHORA).trabajo.id, /^t[\w]+$/);
    assert.equal(crearTrabajo({ ...base, id: 'tabc12' }, AHORA).trabajo.id, 'tabc12');
    assert.deepEqual(planesValidos([{ id: 'a', ms: 1e300, horas: 1, lugar: LUGAR }], AHORA), []);
    assert.deepEqual(diarioValido([{ id: 'a', ms: 1e300, lugar: LUGAR, valoracion: 'bien', prevision: { estado: 'ok' } }]), []);
    assert.deepEqual(ajustesAgenda({ fijados: { t1: ['2026-06-99', '2026-06-23'] } }).fijados, { t1: ['2026-06-23'] });
  });

  test('luz: sin vuelo nocturno permitido, la hora vale lo que valga su final', () => {
    // Noviembre en Madrid: el 12, a las 18:00 el sol está ya puesto y a −6° a las 18:31.
    const enFecha = (medianoche, ajustes) => {
      const r = respuestaOpenMeteo();
      const t0 = Date.parse(medianoche) / 1000;
      r.hourly.time = r.hourly.time.map((_, k) => t0 + k * 3600);
      const p = construirPrevision({ meteo: leerPrevision(r), lugar: LUGAR, ajustes, ahora: t0 * 1000 });
      return (h) => factorDe(p.dias[0].horas[h], 'luz');
    };
    const no = enFecha('2026-11-11T23:00:00Z', {});
    assert.deepEqual([12, 17, 18, 19].map((h) => no(h).estado), ['ok', 'ok', 'no', 'no']);
    assert.equal(no(18).valor, 'Se hace de noche');
    // El 5 de febrero se pone hacia las 18:40: verde a media hora, ámbar al final.
    const febrero = enFecha('2027-02-04T23:00:00Z', {})(18);
    assert.equal(febrero.estado, 'precaucion');
    assert.match(febrero.detalle, /se pone antes de que acabe/);
    assert.equal(enFecha('2027-02-04T23:00:00Z', { permitirNoche: true })(18).estado, 'ok');
    // Con permiso, como siempre (a media hora). Y la mañana no cambia.
    const si = enFecha('2026-11-11T23:00:00Z', { permitirNoche: true });
    assert.deepEqual([17, 18, 19].map((h) => si(h).estado), ['ok', 'precaucion', 'precaucion']);
    assert.deepEqual([6, 7, 8].map((h) => no(h).valor), [6, 7, 8].map((h) => si(h).valor));
  });
}
