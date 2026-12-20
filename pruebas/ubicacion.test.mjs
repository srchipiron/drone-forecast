import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IMPRECISA, mensajeUbicacion, pedirUbicacion, textoPrecision } from '../src/app/ubicacion.js';

// Un navigator.geolocation de mentira que responde lo que se le diga, en orden.
function geoFalso(respuestas) {
  const llamadas = [];
  return {
    llamadas,
    getCurrentPosition(ok, mal, opciones) {
      llamadas.push(opciones);
      const r = respuestas[llamadas.length - 1];
      queueMicrotask(() => (r.code ? mal(r) : ok(r)));
    },
  };
}
const POS = { coords: { latitude: 40.3, longitude: -3.7 } };

test('permiso denegado: no se reintenta y el mensaje dice dónde darlo', async () => {
  const geo = geoFalso([{ code: 1, message: 'User denied' }]);
  await assert.rejects(pedirUbicacion(geo), (e) => e.code === 1);
  assert.equal(geo.llamadas.length, 1);
  assert.match(mensajeUbicacion({ code: 1 }), /Permisos → Ubicación → Permitir/);
});

test('si el GPS tarda, reintenta una vez con el GPS fino y más margen', async () => {
  const geo = geoFalso([{ code: 3, message: 'Timeout' }, POS]);
  assert.equal(await pedirUbicacion(geo), POS);
  assert.equal(geo.llamadas.length, 2);
  assert.equal(geo.llamadas[0].enableHighAccuracy, false);
  assert.equal(geo.llamadas[1].enableHighAccuracy, true);
  assert.ok(geo.llamadas[1].timeout > geo.llamadas[0].timeout);
});

test('ubicación del sistema apagada: también reintenta, y si sigue, pide activarla', async () => {
  const geo = geoFalso([{ code: 2 }, { code: 2 }]);
  await assert.rejects(pedirUbicacion(geo), (e) => e.code === 2);
  assert.equal(geo.llamadas.length, 2);
  assert.match(mensajeUbicacion({ code: 2 }), /activa la Ubicación/);
});

test('cada caso tiene su mensaje y ninguno dice «no hay permiso» si no es eso', () => {
  const textos = [1, 2, 3, 0].map((code) => mensajeUbicacion({ code }));
  assert.equal(new Set(textos).size, 4);
  for (const t of textos.slice(1)) assert.doesNotMatch(t, /permiso/i);
});

test('sin geolocalización en el navegador no revienta', async () => {
  await assert.rejects(pedirUbicacion(undefined));
});

test('la rápida vale si es reciente (≤ 1 min) y precisa: no se pide más', async () => {
  const buena = { coords: { latitude: 40.3, longitude: -3.7, accuracy: 20 } };
  const geo = geoFalso([buena]);
  assert.equal(await pedirUbicacion(geo), buena);
  assert.equal(geo.llamadas.length, 1);
  assert.ok(geo.llamadas[0].maximumAge <= 60000, 'una posición de hace 10 min, en coche, son kilómetros');
});

test('rápida imprecisa (antenas/wifi): se pide el GPS fino y se queda la mejor', async () => {
  const mala = { coords: { latitude: 40.3, longitude: -3.7, accuracy: 1500 } };
  const fina = { coords: { latitude: 40.31, longitude: -3.71, accuracy: 12 } };
  const geo = geoFalso([mala, fina]);
  assert.equal(await pedirUbicacion(geo), fina);
  assert.equal(geo.llamadas[1].enableHighAccuracy, true);
  assert.equal(geo.llamadas[1].maximumAge, 0);
  // Si el fino falla, la aproximada antes que nada (y la app avisa).
  const geo2 = geoFalso([mala, { code: 3 }]);
  assert.equal(await pedirUbicacion(geo2), mala);
  assert.ok(mala.coords.accuracy > IMPRECISA);
});

test('precisión en texto', () => {
  assert.equal(textoPrecision(12), '±10 m');
  assert.equal(textoPrecision(1500), '±1,5 km');
  assert.equal(textoPrecision(undefined), '');
});
