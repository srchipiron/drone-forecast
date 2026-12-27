import { test } from 'node:test';
import assert from 'node:assert/strict';
import { textoCompartir, textoHasta } from '../src/motor/compartir.js';
import { leerPrevision } from '../src/motor/meteo.js';
import { construirPrevision } from '../src/motor/prevision.js';
import { AHORA, LUGAR, respuestaOpenMeteo } from './fixtures/sinteticos.mjs';

const prev = (op) => construirPrevision({ meteo: leerPrevision(respuestaOpenMeteo(op)), lugar: LUGAR, ajustes: {}, ahora: AHORA });

test('compartir: lugar, dron, veredicto de ahora, viento y las ventanas de hoy y mañana', () => {
  const t = textoCompartir(prev({ viento: 3, racha: 4 }), { nombre: 'Getafe' }, 'https://srchipiron.github.io/drone-forecast/');
  const l = t.split('\n');
  assert.equal(l[0], '🚁 Getafe · DJI Mini 5 Pro a 120 m');
  assert.equal(l[1], 'Ahora (10:00): Se puede volar');
  assert.equal(l[2], 'Viento 15 km/h, rachas 19 km/h');
  assert.match(l[3], /^Mejor ventana hoy: 10:00–\d\d:00$/);
  assert.match(l[4], /^Mañana: \d\d:00–\d\d:00$/);
  assert.equal(l[5], 'https://srchipiron.github.io/drone-forecast/');
});

test('compartir: si no se puede volar dice por qué; sin ventana lo dice', () => {
  const t = textoCompartir(prev({ viento: 20, racha: 25 }), { nombre: 'Tarifa' });
  assert.match(t, /Ahora \(10:00\): No volar — viento a 120 m \d+ km\/h/);
  assert.match(t, /Mejor ventana hoy: sin ventana/);
  assert.doesNotMatch(t, /https/, 'sin dirección si no se pasa');
});

test('compartir: si hoy y mañana no hay ventana, dice cuándo es la próxima; y añade tus otros drones', () => {
  // Viento fuerte los dos primeros días y tranquilo después.
  const p = construirPrevision({
    meteo: leerPrevision(respuestaOpenMeteo({ viento: (k) => (k < 48 ? 20 : 3), racha: (k) => (k < 48 ? 25 : 4) })),
    lugar: LUGAR,
    ajustes: { misDrones: ['neo', 'anafiukr'] },
    ahora: AHORA,
  });
  const t = textoCompartir(p, { nombre: 'Getafe' });
  assert.match(t, /Mejor ventana hoy: sin ventana\nMañana: sin ventana\nPróxima ventana: mar 23 \d\d:00–\d\d:00/);
  assert.match(t, /Otros drones ahora: DJI Neo ✕, Parrot ANAFI UKR ✕/);
});

test('compartir: sin nada volable en toda la previsión, lo dice', () => {
  const t = textoCompartir(prev({ viento: 20, racha: 25 }), { nombre: 'Tarifa' });
  assert.match(t, /Sin ventana en los próximos 7 días/);
  assert.doesNotMatch(t, /Otros drones/, 'sin otros drones marcados no sale la línea');
});

test('hasta cuándo aguanta: la hora, el veredicto que viene y lo que lo estropea', () => {
  const p = prev({ viento: 3, racha: (k) => (k % 24 < 13 ? 4 : 25) });
  assert.match(textoHasta(p), /^Así hasta las 13:00; luego, no volar: rachas \d+ km\/h$/);
  assert.ok(textoCompartir(p, { nombre: 'Getafe' }).includes(`\n${textoHasta(p)}\nMejor ventana hoy: 10:00–13:00`), 'va también al compartir');
  // Sin el rumbo: «45 km/h O y rachas» se lee mal.
  assert.match(textoHasta(prev({ viento: (k) => (k % 24 < 13 ? 3 : 20), racha: (k) => (k % 24 < 13 ? 4 : 25) })), /viento a 120 m \d+ km\/h y rachas \d+ km\/h$/);
  // Que anochece se dice en la app; al compartir ya está en la ventana.
  const calma = prev({ viento: 3, racha: 4 });
  assert.match(textoHasta(calma), /^Así hasta las 2\d:00; luego, con precaución: poca luz$/);
  assert.doesNotMatch(textoCompartir(calma, { nombre: 'Getafe' }), /Así hasta/);
  // Ya en rojo no hay nada que aguante.
  assert.equal(textoHasta(prev({ viento: 20, racha: 25 })), '');
});
