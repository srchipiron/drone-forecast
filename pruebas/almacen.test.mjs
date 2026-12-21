import { test } from 'node:test';
import assert from 'node:assert/strict';

// Un localStorage de mentira con un tope de tamaño, como el del navegador.
const datos = new Map();
let tope = Infinity;
globalThis.localStorage = {
  getItem: (k) => (datos.has(k) ? datos.get(k) : null),
  setItem(k, v) {
    if (v.length > tope) throw new Error('QuotaExceededError');
    datos.set(k, String(v));
  },
  removeItem: (k) => datos.delete(k),
};
const { almacen } = await import('../src/app/almacen.js');
const prevision = (lat, lon, guardado) => ({ lat, lon, guardado, hourly: { relleno: 'x'.repeat(100) } });

test('caché sin cobertura: una previsión por lugar, hasta cuatro', () => {
  datos.clear();
  almacen.guardarCache(prevision(40, -3, 1));
  almacen.guardarCache(prevision(41, -4, 2));
  assert.equal(almacen.cache(40, -3).guardado, 1, 'mirar otro sitio no borra la de casa');
  assert.equal(almacen.cache(41, -4).guardado, 2);
  assert.equal(almacen.cache(42, -5), null);
  almacen.guardarCache(prevision(40, -3, 3));
  assert.equal(almacen.cache(40, -3).guardado, 3, 'la nueva sustituye a la vieja del mismo lugar');
  for (let i = 0; i < 5; i++) almacen.guardarCache(prevision(50 + i, 0, 10 + i));
  assert.equal(JSON.parse(datos.get('drone-forecast:cache')).length, 4);
  assert.equal(almacen.cache(40, -3), null, 'la más vieja se va');
});

test('caché: lo de antes (un objeto suelto) se sigue leyendo', () => {
  datos.clear();
  datos.set('drone-forecast:cache', JSON.stringify(prevision(40, -3, 7)));
  assert.equal(almacen.cache(40, -3).guardado, 7);
  almacen.guardarCache(prevision(41, -4, 8));
  assert.equal(almacen.cache(40, -3).guardado, 7);
});

test('caché: con el almacenamiento lleno suelta las viejas hasta que cabe', () => {
  datos.clear();
  for (let i = 0; i < 4; i++) almacen.guardarCache(prevision(i, 0, i));
  tope = JSON.stringify([prevision(9, 0, 9), prevision(3, 0, 3)]).length;
  assert.equal(almacen.guardarCache(prevision(9, 0, 9)), true);
  assert.equal(almacen.cache(9, 0).guardado, 9);
  assert.equal(almacen.cache(3, 0).guardado, 3);
  assert.equal(almacen.cache(0, 0), null);
  tope = Infinity;
});
