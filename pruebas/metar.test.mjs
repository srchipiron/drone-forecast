import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ESTACIONES, HORAS_MAX, TAU_H, VIGENCIA, estacionesCercanas, leerMetar, leerTextoMetar, modeloEnEstacion, observacion, pesoDistancia, pesoObservacion, recortarModelo } from '../src/motor/metar.js';
import { leerPrevision } from '../src/motor/meteo.js';
import { construirPrevision } from '../src/motor/prevision.js';
import { AHORA, LUGAR, respuestaOpenMeteo } from './fixtures/sinteticos.mjs';

const KT = 0.514444;
// AHORA: 21-06-2026 08:30 UTC. Un METAR de Barajas de las 08:00 UTC.
const RAW = 'LEMD 210800Z 24012G25KT 200V280 9999 FEW040 24/08 Q1015 NOSIG=';

test('METAR: el viento del texto, en m/s; calma, variable y en m/s', () => {
  const ob = leerTextoMetar(RAW, 'LEMD', AHORA);
  assert.equal(ob.ms, Date.parse('2026-06-21T08:00:00Z'));
  assert.ok(Math.abs(ob.viento - 12 * KT) < 1e-9);
  assert.ok(Math.abs(ob.racha - 25 * KT) < 1e-9);
  assert.equal(ob.dir, 240);
  assert.equal(leerTextoMetar('METAR LEMD 210800Z 00000KT CAVOK 20/10 Q1020=', 'LEMD', AHORA).viento, 0);
  assert.equal(leerTextoMetar('LEMD 210800Z VRB03KT CAVOK=', 'LEMD', AHORA).dir, null);
  assert.equal(leerTextoMetar('LEMD 210800Z 24008MPS CAVOK=', 'LEMD', AHORA).viento, 8);
  // Sin viento («/////KT»), de otra estación, o del futuro: nada.
  assert.equal(leerTextoMetar('LEMD 210800Z /////KT CAVOK=', 'LEMD', AHORA), null);
  assert.equal(leerTextoMetar(RAW, 'LEBL', AHORA), null);
  assert.equal(leerTextoMetar('LEMD 211000Z 24012KT=', 'LEMD', AHORA), null, 'las 10:00 aún no han llegado');
  // La estación no mide el viento y el texto trae un pronóstico: no es una medida.
  assert.equal(leerTextoMetar('METAR LEMD 210800Z AUTO /////KT 9999 TEMPO 27025G40KT=', 'LEMD', AHORA), null);
  assert.equal(leerTextoMetar('TAF LEMD 210800Z 2109/2215 24030KT CAVOK=', 'LEMD', AHORA), null);
  assert.equal(leerTextoMetar('METAR LEMD 210800Z AUTO 24010KT=', 'LEMD', AHORA).dir, 240);
  // Varios: el último. Y el del día 31 leído el 1 del mes siguiente.
  const dos = leerTextoMetar('LEMD 210730Z 24005KT=\nLEMD 210800Z 24012KT=', 'LEMD', AHORA);
  assert.equal(dos.ms, Date.parse('2026-06-21T08:00:00Z'));
  assert.equal(leerTextoMetar('LEMD 312350Z 24005KT=', 'LEMD', Date.parse('2026-08-01T00:10:00Z')).ms, Date.parse('2026-07-31T23:50:00Z'));
});

test('METAR: de cualquier fuente (JSON con el texto, JSON con campos sueltos o texto)', () => {
  // Aviation Weather Center: lista de objetos con rawOb.
  assert.equal(leerMetar(JSON.stringify([{ icaoId: 'LEMD', obsTime: 1782028800, rawOb: RAW }]), 'LEMD', AHORA).dir, 240);
  // Iowa Environmental Mesonet: campos sueltos en nudos y la hora en texto.
  const iem = leerMetar(JSON.stringify({ data: [{ station: 'LEMD', utc_valid: '2026-06-21T08:00:00Z', sknt: 10, gust: null, drct: 250 }] }), 'LEMD', AHORA);
  assert.ok(Math.abs(iem.viento - 10 * KT) < 1e-9, 'en nudos');
  assert.equal(iem.racha, null);
  assert.equal(iem.ms, Date.parse('2026-06-21T08:00:00Z'));
  assert.equal(leerMetar(JSON.stringify({ data: [{ station: 'LEMD', utc_valid: '2026-06-21 08:00', sknt: 4 }] }), 'LEMD', AHORA).ms, Date.parse('2026-06-21T08:00:00Z'), 'sin zona: UTC');
  // MET Norway: texto plano, varias líneas.
  assert.equal(leerMetar(`LEMD 210730Z 24005KT=\n${RAW}\n`, 'LEMD', AHORA).racha.toFixed(2), (25 * KT).toFixed(2));
  // Basura.
  for (const x of ['', 'no es nada', '{"data":[{"station":"LEMD","sknt":"x"}]}', '[]', null]) assert.equal(leerMetar(x, 'LEMD', AHORA), null, String(x));
  assert.equal(leerMetar(RAW, 'lemd<script>', AHORA), null);
  // Un viento imposible no vale.
  assert.equal(leerMetar('{"data":[{"station":"LEMD","utc_valid":"2026-06-21T08:00:00Z","sknt":400}]}', 'LEMD', AHORA), null);
});

const estacionCercana = (...a) => estacionesCercanas(...a)[0] ?? null;
test('METAR: la estación más cercana, a menos de 30 km y sin mucho desnivel', () => {
  assert.equal(estacionCercana(40.3, -3.73).icao, 'LEGT', 'Getafe');
  assert.ok(estacionCercana(40.3, -3.73).km < 2);
  assert.equal(estacionCercana(36.84, -2.47).icao, 'LEAM', 'Almería');
  assert.equal(estacionCercana(39.5, -4.8), null, 'en mitad de La Mancha no hay');
  // En Colmenar Viejo (1.000 m) Barajas (609 m) queda a 28 km, pero 400 m más abajo.
  assert.equal(estacionCercana(40.66, -3.77, 1000)?.icao ?? null, null, 'desde la sierra, Barajas está en otro piso del viento');
  // Varias y por orden: si la primera no emite, valen las otras.
  const madrid = estacionesCercanas(40.4, -3.7, 650);
  assert.ok(madrid.length > 1 && madrid.length <= 5 && madrid.every((e, i) => !i || e.km >= madrid[i - 1].km));
  assert.equal(new Set(ESTACIONES.map((e) => e.icao)).size, ESTACIONES.length, 'sin repetidas');
  for (const e of ESTACIONES) assert.match(e.icao, /^[A-Z]{4}$/);
});

test('METAR: lo que daban los modelos en el aeropuerto a la hora del METAR', () => {
  const t0 = Date.parse('2026-06-21T07:00:00Z') / 1000;
  const json = { hourly: { time: [t0, t0 + 3600, t0 + 7200], wind_speed_10m_a: [2, 4, 9], wind_speed_10m_b: [3, 5, 9], wind_speed_10m_c: [4, 6, 9], wind_gusts_10m_a: [9, 9, 9] } };
  // A las 07:30: a 3, b 4, c 5 → media 4, y un 10 %.
  assert.ok(Math.abs(modeloEnEstacion(json, Date.parse('2026-06-21T07:30:00Z')) - 4.4) < 1e-9);
  // Recortado a las dos horas que hacen falta, da lo mismo.
  const corto = recortarModelo(json, Date.parse('2026-06-21T07:30:00Z'));
  assert.deepEqual(Object.keys(corto.hourly), ['time', 'wind_speed_10m_a', 'wind_speed_10m_b', 'wind_speed_10m_c']);
  assert.equal(corto.hourly.time.length, 2);
  assert.ok(Math.abs(modeloEnEstacion(corto, Date.parse('2026-06-21T07:30:00Z')) - 4.4) < 1e-9);
  assert.equal(recortarModelo(json, Date.parse('2026-06-21T12:00:00Z')), null);
  assert.equal(modeloEnEstacion(json, Date.parse('2026-06-21T12:00:00Z')), null, 'fuera de la previsión');
  assert.equal(modeloEnEstacion({ hourly: { time: [t0, t0 + 3600], wind_speed_10m_a: [1, 2] } }, t0 * 1000), null, 'con un modelo no hay mezcla');
  assert.equal(modeloEnEstacion(null, AHORA), null);
});

test('METAR: la corrección pesa entera ahora, se va en unas horas y caduca', () => {
  const est = { icao: 'LEGT', nombre: 'Getafe', km: 0 };
  const ob = { ms: Date.parse('2026-06-21T08:00:00Z'), viento: 9, racha: 14, dir: 240, raw: RAW };
  const o = observacion({ estacion: est, ob, modelo10: 3, fuente: 'iem' }, AHORA);
  assert.equal(o.diferencia, 6);
  assert.equal(pesoObservacion(o, ob.ms), 1, 'el tramo del METAR, entero');
  assert.ok(Math.abs(pesoObservacion(o, ob.ms + TAU_H * 3600000) - Math.exp(-1)) < 1e-9);
  assert.equal(pesoObservacion(o, ob.ms + (HORAS_MAX + 1) * 3600000), 0);
  assert.equal(observacion({ estacion: est, ob, modelo10: 3 }, ob.ms + VIGENCIA + 60000), null, 'viejo: no vale');
  assert.equal(observacion({ estacion: est, ob, modelo10: null }, AHORA), null, 'sin los modelos de allí no hay con qué comparar');
});

test('METAR en la previsión: corrige el viento de las próximas horas y lo dice', () => {
  const meteo = leerPrevision(respuestaOpenMeteo({ viento: 3, racha: 5 }));
  const est = { icao: 'LEGT', nombre: 'Getafe', km: 0, altitud: 620 };
  const ob = { ms: Date.parse('2026-06-21T08:00:00Z'), viento: 9, racha: 14, dir: 240, raw: RAW };
  const obs = observacion({ estacion: est, ob, modelo10: 3, fuente: 'iem' }, AHORA);
  const p = construirPrevision({ meteo, observacion: obs, lugar: LUGAR, ajustes: { dron: 'mini4pro' }, ahora: AHORA });
  const sin = construirPrevision({ meteo, lugar: LUGAR, ajustes: { dron: 'mini4pro' }, ahora: AHORA });
  const h = p.actual;
  assert.equal(h.viento10, 9, 'ahora: lo medido');
  assert.ok(Math.abs(h.vientoAlt - (4.2 + 6 * 12 ** 0.14)) < 1e-9, 'a tu altura, la diferencia también');
  assert.equal(p.horas.find((x) => x.ms === h.ms - 2 * 3600000).viento10, 3, 'las horas pasadas no se reescriben');
  assert.ok(h.racha10 >= 14, 'la racha medida, al menos');
  const f = h.factores.find((x) => x.id === 'observado');
  assert.equal(f.estado, 'precaucion', 'mide 6 m/s más: los modelos se quedan cortos');
  assert.match(f.nombre, /Getafe/);
  assert.match(f.detalle, /LEGT, a 0 km, hace 30 min: la previsión daba allí 11 km\/h/);
  // A las 3 h, el 37 % de la diferencia; a las 13 h, nada.
  const tres = p.horas.find((x) => x.ms === h.ms + 3 * 3600000);
  assert.ok(Math.abs(tres.viento10 - (3 + 6 * Math.exp(-1))) < 1e-9);
  const lejos = p.horas.find((x) => x.ms === h.ms + 13 * 3600000);
  assert.equal(lejos.viento10, 3);
  assert.equal(lejos.observado, null);
  assert.equal(lejos.factores.find((x) => x.id === 'observado'), undefined);
  // Más flojo de lo previsto: baja, sin pasar de cero, y en verde.
  const flojo = construirPrevision({ meteo, observacion: { ...obs, viento: 1, racha: null, diferencia: -2 }, lugar: LUGAR, ajustes: {}, ahora: AHORA }).actual;
  assert.equal(flojo.viento10, 1);
  assert.equal(flojo.factores.find((x) => x.id === 'observado').estado, 'ok');
  assert.equal(sin.actual.viento10, 3, 'sin METAR, como siempre');
  // En moto no se usa.
  assert.equal(construirPrevision({ meteo, observacion: obs, lugar: LUGAR, ajustes: { uso: 'moto' }, ahora: AHORA }).actual.viento10, 3);
});

test('METAR lejos del aeropuerto: solo cuenta la cuarta parte de la diferencia', () => {
  assert.equal(pesoDistancia(0), 1);
  assert.equal(pesoDistancia(5), 0.625);
  assert.equal(pesoDistancia(10), 0.25);
  assert.equal(pesoDistancia(26), 0.25);
  assert.equal(pesoDistancia(undefined), 0.25, 'sin distancia, lo prudente');
  const meteo = leerPrevision(respuestaOpenMeteo({ viento: 3, racha: 5 }));
  const ob = { ms: Date.parse('2026-06-21T08:00:00Z'), viento: 9, racha: 15, dir: 240, raw: RAW };
  const obs = observacion({ estacion: { icao: 'LEMD', nombre: 'Madrid-Barajas', km: 26, altitud: 609 }, ob, modelo10: 3, fuente: 'proxy' }, AHORA);
  const h = construirPrevision({ meteo, observacion: obs, lugar: LUGAR, ajustes: { dron: 'mini4pro' }, ahora: AHORA }).actual;
  assert.equal(h.viento10, 4.5, '3 y la cuarta parte de 6');
  assert.equal(h.racha10, 6.5 + (15 - 6.5) / 4, 'la racha, hacia la medida, no entera');
  const f = h.factores.find((x) => x.id === 'observado');
  assert.equal(f.estado, 'precaucion', 'corrige poco, pero avisa igual');
  assert.match(f.detalle, /25 % de la diferencia/);
});
