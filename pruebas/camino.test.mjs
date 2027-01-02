// El tiempo a lo largo de una ruta: gráficas, reparto del viento, la ruta al
// revés y qué ruta pilla mejor día.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leerPrevision } from '../src/motor/meteo.js';
import { construirPrevision } from '../src/motor/prevision.js';
import { crearRuta, mejoresSalidas, muestrasRuta, recorrido } from '../src/motor/ruta.js';
import { alReves, esCircular, graficasCamino, mejorQue, mejorRutaPorDia, resumenTiempo, resumenViento } from '../src/motor/camino.js';
import { AHORA, respuestaOpenMeteo } from './fixtures/sinteticos.mjs';

const H = 3600000;
const SALIDA = Math.floor(AHORA / H) * H + 2 * H;
const previsiones = (ms, op = () => ({})) =>
  ms.map((m, i) => construirPrevision({ meteo: leerPrevision(respuestaOpenMeteo(op(i))), lugar: m, ajustes: { uso: 'moto' }, ahora: AHORA }));
// Una L: unos 30 km al norte y 30 al oeste. El viento de la fixture es del oeste (270°).
const ele = () => crearRuta({ puntos: [{ lat: 40, lon: -3.7 }, { lat: 40.27, lon: -3.7 }, { lat: 40.27, lon: -4.053 }], fuente: 'fichero', velocidad: 60 }, AHORA);

test('reparto del viento por km: mitad de costado y mitad de cara', () => {
  const l = ele();
  const m = muestrasRuta(l);
  const v = resumenViento(recorrido(l, m, previsiones(m), SALIDA));
  assert.deepEqual([v.cara, v.costado, v.cola], [50, 50, 0]);
  assert.equal(v.racha, 5);
  // Por kilómetros y no por número de puntos: los de los extremos valen la mitad.
  const t = (km, rumbo) => ({ km, rumbo, hora: { dir10: 0, racha10: 1 } });
  assert.deepEqual(resumenViento({ tramos: [t(0, 0), t(10, 180), t(20, 180)] }), { cara: 25, costado: 0, cola: 75, racha: 1 });
  assert.equal(resumenViento({ tramos: [{ km: 0, rumbo: null, hora: null }, { km: 9, rumbo: 0, hora: null }] }), null);
});

test('al revés: mismos sitios, rumbos contrarios y cada uno a su nueva hora', () => {
  const l = ele();
  const m = muestrasRuta(l);
  const ps = previsiones(m, (i) => ({ temp: 10 + i }));
  const a = alReves(l, m, ps);
  assert.deepEqual(a.ruta.puntos[0], l.puntos.at(-1));
  assert.equal(a.muestras[0].km, 0);
  assert.ok(Math.abs(a.muestras.at(-1).km - m.at(-1).km) < 1e-9);
  const r = recorrido(a.ruta, a.muestras, a.previsiones, SALIDA);
  assert.deepEqual(r.tramos.map((t) => t.hora.temp), [15, 14, 13, 12, 11, 10], 'cada punto sigue con SU previsión');
  const v = resumenViento(r);
  assert.deepEqual([v.cara, v.costado, v.cola], [0, 50, 50], 'lo que era de cara, a favor');
  assert.equal(l.puntos[0].lat, 40, 'sin tocar la original');
  // Dos veces al revés, como estaba.
  const b = alReves(a.ruta, a.muestras, a.previsiones);
  assert.deepEqual(b.muestras.map((x) => [x.lat, x.lon, x.rumbo]), m.map((x) => [x.lat, x.lon, x.rumbo]));
});

test('circular: acaba donde empieza, y al revés esquiva el chaparrón', () => {
  assert.equal(esCircular(ele()), false);
  const c = crearRuta({ puntos: [{ lat: 40, lon: -3.7 }, { lat: 40.5, lon: -3.7 }, { lat: 40.5, lon: -3.2 }, { lat: 40.01, lon: -3.7 }], fuente: 'fichero', velocidad: 60 }, AHORA);
  assert.equal(esCircular(c), true);
  const m = muestrasRuta(c);
  // Llueve fuerte en los primeros sitios durante las dos primeras horas.
  const k0 = Math.round((SALIDA - Date.parse('2026-06-20T22:00:00Z')) / H);
  const ps = previsiones(m, (i) => (i > 0 && i < 4 ? { lluvia: (k) => (k < k0 + 2 ? 20 : 0), prob: (k) => (k < k0 + 2 ? 100 : 0) } : {}));
  const ida = recorrido(c, m, ps, SALIDA);
  const a = alReves(c, m, ps);
  const vuelta = recorrido(a.ruta, a.muestras, a.previsiones, SALIDA);
  assert.equal(ida.estado, 'no');
  assert.equal(mejorQue(vuelta, ida), true);
  assert.equal(mejorQue(ida, vuelta), false);
  assert.equal(mejorQue(ida, ida), false, 'igual no es mejor');
});

test('qué ruta hago: la de mejor tiempo cada día, y los empates juntos', () => {
  const l = ele();
  const m = muestrasRuta(l);
  const seco = mejoresSalidas(l, m, previsiones(m), AHORA);
  // En esta llueve todo el día 22.
  const mojado = mejoresSalidas(l, m, previsiones(m, () => ({ lluvia: (k) => (k >= 24 && k < 50 ? 20 : 0), prob: (k) => (k >= 24 && k < 50 ? 100 : 0) })), AHORA);
  const d = mejorRutaPorDia([{ id: 'mojada', dias: mojado }, { id: 'seca', dias: seco }]);
  assert.equal(d[0].clave, '2026-06-21');
  assert.deepEqual(d[0].mejores.map((x) => x.id), ['mojada', 'seca'], 'hoy da igual');
  const lunes = d.find((x) => x.clave === '2026-06-22');
  assert.deepEqual(lunes.mejores.map((x) => x.id), ['seca']);
  assert.equal(lunes.estado, 'ok');
  // Una ruta larga no pierde solo por tener más puntos con precaución.
  const falso = (id, n) => ({ id, dias: [{ clave: 'x', mejor: { estado: 'precaucion', completo: true, tramos: Array.from({ length: n }, () => ({ estado: 'precaucion' })) } }] });
  assert.equal(mejorRutaPorDia([falso('a', 3), falso('b', 12)])[0].mejores.length, 2);
});

test('gráficas: mismos km, el viento según hacia dónde vas y huecos sin inventar', () => {
  const l = ele();
  const m = muestrasRuta(l);
  const r = recorrido(l, m, previsiones(m, (i) => ({ temp: 5 + i, prob: i * 20, racha: 8 })), SALIDA);
  const g = graficasCamino(r, { velocidad: 60 });
  assert.equal(g.puntos[0].x, 6);
  assert.equal(g.puntos.at(-1).x, g.ancho - 6);
  assert.equal(g.puntos[1].giro, 90, 'al norte con viento del oeste: te empuja a la derecha');
  assert.equal(g.puntos[4].giro, 180, 'al oeste: de cara, flecha hacia abajo');
  assert.equal(g.puntos[4].lado, 'cara');
  assert.ok(g.puntos[0].marcha < g.puntos[0].temp, 'en marcha notas más frío');
  // La lluvia: del 0 % (sin barra) al 100 % (toda la altura), y las franjas cubren todo el ancho.
  assert.equal(g.lluvia[0].alto, 0);
  assert.equal(g.lluvia[5].alto, g.alto - 12);
  assert.ok(Math.abs(g.franjas.reduce((s, f) => s + f.ancho, 0) - (g.ancho - 12)) < 0.5);
  assert.ok(g.viento.yPrecaucion > 0 && g.viento.yPrecaucion < g.alto, 'la raya de precaución, siempre a la vista');
  assert.deepEqual(resumenTiempo(r), { tempMin: 5, tempMax: 10, racha: 8, lluvia: 100 });
  // Sin previsión en un punto, la línea se corta ahí.
  const roto = { ...r, tramos: r.tramos.map((t, i) => (i === 2 ? { ...t, hora: null } : t)) };
  assert.equal((graficasCamino(roto, { velocidad: 60 }).temp.linea.match(/M/g) ?? []).length, 2);
  const nada = graficasCamino({ tramos: r.tramos.map((t) => ({ ...t, hora: null })) }, { velocidad: 60 });
  assert.equal(nada.viento.linea, '');
  assert.ok(!JSON.stringify(nada).includes('NaN'));
});
