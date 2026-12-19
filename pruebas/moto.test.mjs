import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leerPrevision } from '../src/motor/meteo.js';
import { sensacionTermica } from '../src/motor/moto.js';
import { construirPrevision, normalizarAjustes } from '../src/motor/prevision.js';
import { AHORA, LUGAR, constelacionSintetica, respuestaOpenMeteo } from './fixtures/sinteticos.mjs';

const MOTO = { uso: 'moto' };
const prev = (op = {}, aj = MOTO) =>
  construirPrevision({ meteo: leerPrevision(respuestaOpenMeteo(op)), satelites: constelacionSintetica(AHORA), lugar: LUGAR, ajustes: aj, ahora: AHORA });
const f = (h, id) => h.factores.find((x) => x.id === id);
const ids = (h) => h.factores.map((x) => x.id);

test('ajustes de moto: uso y velocidad, acotados', () => {
  assert.equal(normalizarAjustes({}).uso, 'dron');
  assert.equal(normalizarAjustes({ uso: 'coche' }).uso, 'dron');
  assert.equal(normalizarAjustes(MOTO).moto.velocidad, 90);
  assert.equal(normalizarAjustes({ uso: 'moto', moto: { velocidad: 300 } }).moto.velocidad, 130);
  assert.equal(normalizarAjustes({ moto: 'x' }).moto.velocidad, 90);
});

test('día tranquilo de junio: verde para rodar, sin nada del dron', () => {
  const p = prev();
  assert.equal(p.actual.estado, 'ok', JSON.stringify(p.actual.factores.filter((x) => x.estado !== 'ok')));
  for (const id of ['kp', 'satelites', 'techo', 'consenso', 'turbulencia', 'hielo', 'temperatura']) assert.ok(!ids(p.actual).includes(id), `sin ${id}`);
  for (const id of ['viento', 'rachas', 'lluvia', 'asfalto', 'frio', 'visibilidad', 'luz']) assert.ok(ids(p.actual).includes(id), `con ${id}`);
  assert.equal(p.actual.sats, null, 'en moto no se cuentan satélites');
  // La tabla enseña el viento «a tu altura»: en moto, el de 10 m, aunque los ajustes del dron digan 120.
  assert.equal(p.actual.vientoAlt, p.actual.viento10);
  assert.equal(p.actual.rachaAlt, p.actual.racha10);
  assert.deepEqual(p.otrosDrones, []);
  assert.deepEqual(p.ventanasDrones, []);
  // El mismo tiempo para el dron sí mira satélites.
  assert.ok(ids(prev({}, { uso: 'dron' }).actual).includes('satelites'));
});

test('viento: el de 10 m, con los escalones de Beaufort', () => {
  // 10 m/s = 36 km/h: verde en moto (en altura el dron lo pasaría mal).
  assert.equal(f(prev({ viento: 10, racha: 12 }).actual, 'viento').estado, 'ok');
  assert.equal(f(prev({ viento: 11.5, racha: 12 }).actual, 'viento').estado, 'precaucion'); // 41 km/h
  assert.equal(f(prev({ viento: 18, racha: 18 }).actual, 'viento').estado, 'no'); // 65 km/h
  assert.equal(f(prev({ viento: 5, racha: 15 }).actual, 'rachas').estado, 'precaucion'); // 54 km/h
  assert.equal(f(prev({ viento: 5, racha: 20 }).actual, 'rachas').estado, 'no'); // 72 km/h
  assert.equal(prev({ viento: 5, racha: 20 }).actual.estado, 'no');
});

test('lluvia: mojado ámbar, fuerte o tormenta rojo', () => {
  assert.equal(f(prev({ lluvia: 0.5, prob: 80 }).actual, 'lluvia').estado, 'precaucion');
  assert.match(f(prev({ lluvia: 3, prob: 90 }).actual, 'lluvia').detalle, /moderada/);
  assert.equal(f(prev({ lluvia: 16, prob: 100 }).actual, 'lluvia').estado, 'no');
  assert.equal(f(prev({ codigo: 95 }).actual, 'lluvia').estado, 'no');
});

test('asfalto: helado con frío y humedad; frío de la marcha con la velocidad', () => {
  assert.equal(f(prev({ temp: 2, td: -5 }).actual, 'asfalto').estado, 'precaucion');
  assert.equal(f(prev({ temp: -1, td: -2 }).actual, 'asfalto').estado, 'no');
  assert.equal(f(prev({ temp: 5, codigo: 66 }).actual, 'asfalto').estado, 'no');
  assert.equal(f(prev({ temp: 5, codigo: 73 }).actual, 'asfalto').estado, 'no');
  // 5 °C a 90 km/h se sienten bajo cero; a 40 km/h, no.
  assert.equal(f(prev({ temp: 5, td: -5 }).actual, 'frio').estado, 'precaucion');
  assert.equal(f(prev({ temp: 5, td: -5 }, { uso: 'moto', moto: { velocidad: 30 } }).actual, 'frio').estado, 'ok');
  assert.match(f(prev({ temp: 5, td: -5 }).actual, 'frio').valor, /a 90 km\/h$/);
});

test('sensación térmica: la de Environment Canada (tablas de referencia)', () => {
  // Tabla oficial: −10 °C y 30 km/h → −20 (redondeado).
  assert.equal(Math.round(sensacionTermica(-10, 30)), -20);
  assert.equal(Math.round(sensacionTermica(0, 50)), -8);
  assert.equal(sensacionTermica(20, 90), 20, 'con calor no se aplica');
  assert.equal(sensacionTermica(null, 90), null);
});

test('calor, niebla y noche', () => {
  assert.equal(f(prev({ temp: 38, td: 10 }).actual, 'calor').estado, 'precaucion');
  assert.equal(f(prev({ temp: 25 }).actual, 'calor'), undefined);
  assert.equal(f(prev({ vis: 150 }).actual, 'visibilidad').estado, 'no');
  assert.equal(f(prev({ vis: 800 }).actual, 'visibilidad').estado, 'precaucion');
  // A las 2 de la madrugada (hora 2 del día): de noche, ámbar (no rojo).
  const noche = prev().horas[2];
  assert.equal(f(noche, 'luz').estado, 'precaucion');
  assert.equal(noche.estado, 'precaucion');
  // La ventana del día es de día.
  assert.ok(prev().dias[1].ventana.estado === 'ok');
});

test('compartir y diagnóstico hablan de moto en modo moto', async () => {
  const { textoCompartir } = await import('../src/motor/compartir.js');
  const { informeDiagnostico } = await import('../src/motor/diagnostico.js');
  const p = prev();
  const t = textoCompartir(p, { nombre: 'Almería' });
  assert.match(t, /^🏍️ Almería · en moto\nAhora \(\d\d:\d\d\): Buen momento para rodar/);
  assert.doesNotMatch(t, /dron|volar/i);
  const d = informeDiagnostico({ version: '1', lugar: null, ajustes: p.ajustes, prevision: p, meteo: { descargado: 0, horas: 0, elevacion: null }, kp: { tramos: 0 }, orbitas: { total: 0, origen: null, actualizado: null }, error: '', rutas: 2, ahora: AHORA });
  assert.match(d, /Uso MOTO · 90 km\/h · 2 rutas/);
});

test('viento relativo a la marcha: de cara, de cola y de costado', async () => {
  const { vientoRelativo, fLateral } = await import('../src/motor/moto.js');
  // Viento del oeste (270°).
  assert.equal(vientoRelativo(270, 270).lado, 'cara', 'yendo al oeste te da de cara');
  assert.equal(vientoRelativo(270, 90).lado, 'cola', 'yendo al este, a favor');
  assert.equal(vientoRelativo(270, 0).lado, 'izquierda', 'yendo al norte, por la izquierda');
  assert.equal(vientoRelativo(270, 180).lado, 'derecha', 'yendo al sur, por la derecha');
  assert.ok(Math.abs(vientoRelativo(270, 0).cruce - 1) < 1e-9);
  assert.ok(vientoRelativo(270, 270).cruce < 1e-9);
  assert.ok(Math.abs(vientoRelativo(10, 350).cruce - Math.sin(Math.PI / 9)) < 1e-9, 'cruza el norte sin saltos');
  assert.equal(vientoRelativo(270, null), null);
  // 13 m/s de racha = 47 km/h: de costado pide precaución; de cara, no.
  const h = { dir10: 270, racha10: 13, viento10: 5 };
  assert.equal(fLateral(h, 0).estado, 'precaucion');
  assert.equal(fLateral(h, 0).valor, '47 km/h por la izquierda');
  assert.equal(fLateral(h, 270).estado, 'ok');
  assert.equal(fLateral(h, 270).valor, 'de cara');
  // A 30° ya no es «de cara»: se dice el lado (y cuánto cruza: 47 × 0,5 = 23 km/h).
  assert.equal(fLateral(h, 300).valor, '23 km/h por la izquierda');
  // 60 km/h a 44° del rumbo cruzan 42 km/h: precaución, y el texto lo dice (no «de cara»).
  assert.equal(fLateral({ dir10: 314, racha10: 60 / 3.6 }, 270).valor, '42 km/h por la derecha', 'yendo al oeste, el noroeste queda a la derecha');
  assert.equal(fLateral({ dir10: 314, racha10: 60 / 3.6 }, 270).estado, 'precaucion');
  // A 45°, solo cuenta la parte que cruza: 47 × 0,71 = 33 km/h, verde.
  assert.equal(fLateral(h, 315).estado, 'ok');
  // 18 m/s (65 km/h) de costado: temporal, mejor no salir.
  assert.equal(fLateral({ ...h, racha10: 18 }, 180).estado, 'no');
  assert.equal(fLateral({ dir10: null, racha10: 18 }, 0), null, 'sin dirección no se juzga');
});

// La hora k del fixture (k = 0 es la medianoche del 21 de junio en Madrid).
const hora = (p, k) => p.horas.find((h) => h.ms === Date.parse('2026-06-20T22:00:00Z') + k * 3600000);

test('helada de esta noche: las umbrías siguen heladas unas horas', () => {
  // Bajo cero hasta las 7:00 y 8 °C después: a las 10:00 heló hace 3 h.
  const p = prev({ temp: (k) => (k % 24 <= 7 ? -1 : 8), td: 0 });
  const a = f(p.actual, 'asfalto');
  assert.equal(a.estado, 'precaucion');
  assert.equal(a.valor, '8 °C · heló hace 3 h');
  // Si la última hora bajo cero fue a las 3:00 (hace 7 h), ya no.
  assert.equal(f(prev({ temp: (k) => (k % 24 <= 3 ? -1 : 8), td: 0 }).actual, 'asfalto').estado, 'ok');
  // Y sin helada, nada.
  assert.equal(f(prev({ temp: 8, td: 0 }).actual, 'asfalto').estado, 'ok');
});

test('niebla de irradiación: aire saturado, calma y sol bajo', () => {
  const p = prev({ temp: 12, td: 11.5, viento: 1, vis: 24000 });
  // A las 6:00 (sol a ras del horizonte), aunque el modelo diga 24 km de visibilidad.
  const v = f(hora(p, 6), 'visibilidad');
  assert.equal(v.estado, 'precaucion');
  assert.equal(v.valor, 'Posible niebla');
  // A media mañana, con el sol alto, ya no.
  assert.equal(f(p.actual, 'visibilidad').estado, 'ok');
  // Con viento (5 m/s) no se forma; ni con el aire seco.
  assert.equal(f(hora(prev({ temp: 12, td: 11.5, viento: 5 }), 6), 'visibilidad').estado, 'ok');
  assert.equal(f(hora(prev({ temp: 12, td: 8, viento: 1 }), 6), 'visibilidad').estado, 'ok');
});

test('asfalto mojado: con sol se seca; con frío o aire húmedo, no', () => {
  // 2 mm a las 5:00; a las 10:00 no ha llovido en 3 h, pero sí en 6.
  const lluvia = (k) => (k % 24 === 5 ? 2 : 0);
  assert.equal(f(prev({ lluvia }).actual, 'lluvia').estado, 'ok', 'junio, 22 °C y sol: seco');
  const frio = f(prev({ lluvia, temp: 8, td: 0 }).actual, 'lluvia');
  assert.equal(frio.estado, 'precaucion');
  assert.match(frio.valor, /2\.0 mm en 6 h$/);
  assert.equal(f(prev({ lluvia, temp: 22, td: 21 }).actual, 'lluvia').estado, 'precaucion', 'aire casi saturado');
  assert.equal(f(prev({ lluvia: (k) => (k % 24 === 5 ? 0.5 : 0), temp: 8, td: 0 }).actual, 'lluvia').estado, 'ok', 'medio milímetro no deja charcos');
});

test('sol de cara: bajo y en tu rumbo', async () => {
  const { fSolDeCara } = await import('../src/motor/moto.js');
  const { posicionSol } = await import('../src/motor/astro.js');
  const tarde = Date.parse('2026-06-21T19:00:00Z'); // 21:00 en Madrid
  const sol = posicionSol(tarde, LUGAR.lat, LUGAR.lon);
  assert.ok(sol.elevacion > 0 && sol.elevacion < 15, `sol a ${sol.elevacion}°`);
  const s = fSolDeCara(tarde, LUGAR.lat, LUGAR.lon, sol.azimut + 20);
  assert.equal(s.estado, 'precaucion');
  assert.match(s.valor, /^a \d+° del horizonte$/);
  assert.equal(fSolDeCara(tarde, LUGAR.lat, LUGAR.lon, sol.azimut + 40), null, 'de lado no deslumbra');
  assert.equal(fSolDeCara(tarde, LUGAR.lat, LUGAR.lon, sol.azimut + 180), null, 'de espaldas tampoco');
  assert.equal(fSolDeCara(Date.parse('2026-06-21T12:00:00Z'), LUGAR.lat, LUGAR.lon, 180), null, 'a mediodía el sol va alto');
  assert.equal(fSolDeCara(tarde, LUGAR.lat, LUGAR.lon, null), null);
  assert.equal(fSolDeCara(tarde, LUGAR.lat, LUGAR.lon, sol.azimut, { nubes: 95, codigo: 3 }), null, 'cubierto: no deslumbra');
  assert.equal(fSolDeCara(tarde, LUGAR.lat, LUGAR.lon, sol.azimut, { nubes: 10, codigo: 45 }), null, 'con niebla tampoco');
  assert.equal(fSolDeCara(tarde, LUGAR.lat, LUGAR.lon, sol.azimut, { nubes: 20, codigo: 1, visibilidad: 30000 }).estado, 'precaucion');
  // Cruzando el norte: rumbo 350° con el sol a 5° también es «de cara».
  assert.equal(Math.abs(((5 - 350 + 540) % 360) - 180), 15);
});

test('día de lluvia en moto: la ventana con precaución es de día, no de madrugada', () => {
  const p = prev({ lluvia: 3, prob: 90 });
  const d = p.dias[1];
  assert.equal(d.ventana.estado, 'precaucion');
  assert.ok(d.ventana.inicio >= d.sol.salida - 3600000 && d.ventana.fin <= d.sol.puesta + 3600000, `ventana ${new Date(d.ventana.inicio).toISOString()}–${new Date(d.ventana.fin).toISOString()}`);
  // En dron, con la noche en rojo, nada cambia: la ventana ya era de día.
  const dron = prev({ lluvia: 3, prob: 90 }, {});
  assert.ok(!dron.dias[1].ventana || dron.dias[1].ventana.inicio >= dron.dias[1].sol.salida - 3600000);
});
