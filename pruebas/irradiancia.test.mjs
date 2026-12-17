import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describirPanel, irradianciaPanel } from '../src/motor/irradiancia.js';
import { leerPrevision } from '../src/motor/meteo.js';
import { construirPrevision } from '../src/motor/prevision.js';
import { AHORA, LUGAR, respuestaOpenMeteo } from './fixtures/sinteticos.mjs';

// Mediodía solar de invierno en Madrid (el dato de las 13:00 UTC es la media
// de 12:00 a 13:00, con el sol a unos 26°). Cielo despejado típico.
const INVIERNO = Date.parse('2026-12-21T13:00:00Z');
const base = { global: 480, directa: 380, difusa: 100, ms: INVIERNO, lat: 40.4168, lon: -3.7038 };

test('paneles planos: la misma irradiancia que en horizontal', () => {
  const g = irradianciaPanel({ ...base, inclinacion: 0, orientacion: 180 });
  assert.ok(Math.abs(g - 480) < 1, `${g}`);
});

test('invierno: a 30° y al sur pasa de 600 aunque en horizontal no llegue', () => {
  const sur = irradianciaPanel({ ...base, inclinacion: 30, orientacion: 180 });
  assert.ok(sur > 600 && sur < 900, `${sur}`);
  // Mirando al norte, el sol bajo casi no les da.
  const norte = irradianciaPanel({ ...base, inclinacion: 30, orientacion: 0 });
  assert.ok(norte < 300, `${norte}`);
  // A media mañana, un panel al este recibe más que uno al oeste.
  const manana = { ...base, ms: Date.parse('2026-12-21T10:00:00Z') };
  assert.ok(irradianciaPanel({ ...manana, inclinacion: 30, orientacion: 90 }) > irradianciaPanel({ ...manana, inclinacion: 30, orientacion: 270 }));
});

test('de noche solo cuenta la difusa, y sin datos no hay número', () => {
  const noche = irradianciaPanel({ ...base, ms: Date.parse('2026-12-21T23:00:00Z'), global: 0, directa: 0, difusa: 0, inclinacion: 30, orientacion: 180 });
  assert.equal(noche, 0);
  assert.equal(irradianciaPanel({ ...base, directa: null, inclinacion: 30, orientacion: 180 }), null);
  // El sol rasante no dispara la directa por encima de la constante solar.
  const rasante = irradianciaPanel({ ...base, ms: Date.parse('2026-12-21T08:30:00Z'), directa: 50, inclinacion: 90, orientacion: 135 });
  assert.ok(rasante < 1500, `${rasante}`);
});

test('describe el panel en palabras', () => {
  assert.equal(describirPanel(30, 180), 'a 30°, mirando al sur');
  assert.equal(describirPanel(20, 225), 'a 20°, mirando al suroeste');
  assert.equal(describirPanel(0, 180), 'en horizontal');
});

test('termografía FV: el factor usa la irradiancia en los paneles y lo dice', () => {
  const pro = { modo: 'profesional', mision: 'termografia_fv', panelInclinacion: 90, panelOrientacion: 0 };
  const meteo = (o) => leerPrevision(respuestaOpenMeteo(o));
  const p = construirPrevision({ meteo: meteo({ radiacion: 700, directa: 600, difusa: 100 }), lugar: LUGAR, ajustes: pro, ahora: AHORA });
  const irr = p.actual.factores.find((x) => x.id === 'irradiancia');
  assert.equal(p.actual.radiacionPanel, irradianciaPanel({ global: 700, directa: 600, difusa: 100, ms: p.actual.ms, lat: LUGAR.lat, lon: LUGAR.lon, inclinacion: 90, orientacion: 0 }));
  // En vertical mirando al norte, a media mañana de junio, no llega aunque en horizontal haya 700.
  assert.ok(p.actual.radiacionPanel < 500, `${p.actual.radiacionPanel}`);
  assert.equal(irr.estado, 'no');
  assert.equal(irr.valor, `${Math.round(p.actual.radiacionPanel)} W/m²`);
  assert.match(irr.detalle, /en los paneles \(a 90°, mirando al norte\)/);
  // Sin directa ni difusa, la horizontal de siempre, avisando.
  const sin = construirPrevision({ meteo: meteo({ radiacion: 700 }), lugar: LUGAR, ajustes: pro, ahora: AHORA });
  const irr2 = sin.actual.factores.find((x) => x.id === 'irradiancia');
  assert.equal(irr2.estado, 'ok');
  assert.match(irr2.detalle, /en horizontal/);
});

test('los ajustes de los paneles se acotan', async () => {
  const { normalizarAjustes } = await import('../src/motor/prevision.js');
  const a = normalizarAjustes({ panelInclinacion: 120, panelOrientacion: -5 });
  assert.equal(a.panelInclinacion, 90);
  assert.equal(a.panelOrientacion, 0);
  const b = normalizarAjustes({ panelInclinacion: 'x' });
  assert.equal(b.panelInclinacion, 30);
  assert.equal(b.panelOrientacion, 180);
});

test('se piden a Open-Meteo la directa y la difusa', async () => {
  const { urlPrevision } = await import('../src/motor/meteo.js');
  const url = urlPrevision(40.4, -3.7);
  assert.match(url, /[,=]direct_radiation[,&]/);
  assert.match(url, /[,=]diffuse_radiation[,&]/);
});
