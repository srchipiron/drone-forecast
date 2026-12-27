import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leerPrevision } from '../src/motor/meteo.js';
import { construirPrevision, normalizarAjustes, resumenDias } from '../src/motor/prevision.js';
import { mejorVentana, porQueNo } from '../src/motor/ventanas.js';
import { AHORA, LUGAR, constelacionSintetica, respuestaOpenMeteo } from './fixtures/sinteticos.mjs';

const sats = [...constelacionSintetica(AHORA, 'GPS'), ...constelacionSintetica(AHORA, 'Galileo', 3, 8)];
const kp = [{ desde: AHORA - 3600000, kp: 2, observado: true }];

function prev(opciones = {}, ajustes = {}, extra = {}) {
  return construirPrevision({ meteo: leerPrevision(respuestaOpenMeteo(opciones)), kp, satelites: sats, lugar: LUGAR, ajustes, ahora: AHORA, ...extra });
}
const f = (hora, id) => hora.factores.find((x) => x.id === id);

test('día tranquilo de junio a las 10:30: verde y con la hora en curso localizada', () => {
  const p = prev();
  assert.equal(p.actual.ms, Date.parse('2026-06-21T08:00:00Z'));
  assert.equal(p.actual.estado, 'ok', JSON.stringify(p.actual.factores.filter((x) => x.estado !== 'ok' && x.estado !== 'sin-dato')));
  assert.equal(f(p.actual, 'kp').estado, 'ok');
  assert.ok(p.actual.sats.total >= 8);
});

test('los días se parten en hora local y la ventana de hoy no empieza en el pasado', () => {
  const p = prev();
  assert.equal(p.dias[0].clave, '2026-06-21');
  assert.equal(p.dias[0].horas.length, 24);
  assert.ok(p.dias[0].ventana.inicio >= Date.parse('2026-06-21T08:00:00Z'));
  assert.equal(p.dias.length, 7);
});

test('de noche no se vuela salvo que se permita (y entonces es precaución)', () => {
  const noche = (p) => p.horas.find((h) => h.ms === Date.parse('2026-06-21T23:00:00Z'));
  assert.equal(f(noche(prev()), 'luz').estado, 'no');
  assert.equal(f(noche(prev({}, { permitirNoche: true })), 'luz').estado, 'precaucion');
});

test('el viento en altura decide con el límite del dron', () => {
  // 10 m: 6 m/s → 120 m: 8,4 m/s. Mini 5 Pro (12): 70% = 8,4 → justo ok; Flip (10,7): 7,5 → precaución.
  // ANAFI UKR (15): ok. A 8 m/s → 11,2 m/s: Flip no; Mini 5 Pro precaución.
  assert.equal(f(prev({ viento: 6, racha: 6 }, { dron: 'flip' }).actual, 'viento').estado, 'precaucion');
  assert.equal(f(prev({ viento: 6, racha: 6 }, { dron: 'anafiukr' }).actual, 'viento').estado, 'ok');
  assert.equal(f(prev({ viento: 8, racha: 8 }, { dron: 'flip' }).actual, 'viento').estado, 'no');
  assert.equal(f(prev({ viento: 8, racha: 8 }, { dron: 'mini5pro' }).actual, 'viento').estado, 'precaucion');
});

test('más altitud, más viento', () => {
  const bajo = prev({ viento: 5 }, { altitud: 30 }).actual.vientoAlt;
  const alto = prev({ viento: 5 }, { altitud: 120 }).actual.vientoAlt;
  assert.ok(alto > bajo);
});

test('lluvia: un dron IP55 pasa a precaución donde un Mini no vuela', () => {
  assert.equal(f(prev({ lluvia: 1, prob: 90 }).actual, 'lluvia').estado, 'no');
  assert.equal(f(prev({ lluvia: 1, prob: 90 }, { dron: 'm400' }).actual, 'lluvia').estado, 'precaucion');
});

test('Kp alto bloquea; sin dato de Kp no bloquea', () => {
  const p = construirPrevision({ meteo: leerPrevision(respuestaOpenMeteo()), kp: [{ desde: AHORA - 3600000, kp: 7 }], satelites: sats, lugar: LUGAR, ajustes: {}, ahora: AHORA });
  assert.equal(f(p.actual, 'kp').estado, 'no');
  const sin = construirPrevision({ meteo: leerPrevision(respuestaOpenMeteo()), satelites: sats, lugar: LUGAR, ajustes: {}, ahora: AHORA });
  assert.equal(f(sin.actual, 'kp').estado, 'sin-dato');
  assert.equal(sin.actual.estado, 'ok');
});

test('órbitas de hace más de 30 días no se usan', () => {
  const p = construirPrevision({ meteo: leerPrevision(respuestaOpenMeteo()), satelites: constelacionSintetica(AHORA - 40 * 86400000), lugar: LUGAR, ajustes: {}, ahora: AHORA });
  assert.equal(p.satelitesDisponibles, false);
  assert.equal(f(p.actual, 'satelites').estado, 'sin-dato');
});

test('modo recreativo ignora una misión profesional guardada', () => {
  const a = normalizarAjustes({ modo: 'recreativo', mision: 'termografia_fv' });
  assert.equal(a.mision, 'recreativo');
  const b = normalizarAjustes({ modo: 'profesional', mision: 'recreativo' });
  assert.equal(b.mision, 'general');
});

test('termografía FV: con poca irradiancia no vale aunque se pueda volar', () => {
  const pro = { modo: 'profesional', mision: 'termografia_fv' };
  assert.equal(f(prev({ radiacion: 700 }, pro).actual, 'irradiancia').estado, 'ok');
  const malo = prev({ radiacion: 300 }, pro).actual;
  assert.equal(f(malo, 'irradiancia').estado, 'no');
  assert.equal(malo.estado, 'no');
  // En recreativo la irradiancia ni se mira.
  assert.equal(f(prev({ radiacion: 300 }).actual, 'irradiancia'), undefined);
});

test('termografía de edificios: de noche y con frío es su momento', () => {
  const pro = { modo: 'profesional', mision: 'termografia_edificios' };
  const p = prev({ temp: 5, td: 0 }, pro);
  const madrugada = p.horas.find((h) => h.ms === Date.parse('2026-06-22T02:00:00Z'));
  assert.equal(f(madrugada, 'delta-t').estado, 'ok');
  assert.equal(f(madrugada, 'sol-fachada').estado, 'ok');
  assert.equal(f(madrugada, 'luz').estado, 'precaucion');
  assert.equal(f(p.actual, 'sol-fachada').estado, 'no');
});

test('fotogrametría: sol bajo es precaución o no; cubierto uniforme vale', () => {
  const pro = { modo: 'profesional', mision: 'fotogrametria' };
  const p = prev({}, pro);
  const temprano = p.horas.find((h) => h.ms === Date.parse('2026-06-21T05:00:00Z')); // 07:00
  assert.notEqual(f(temprano, 'luz-foto').estado, 'ok');
  const cub = prev({ nubes: 95 }, pro).horas.find((h) => h.ms === Date.parse('2026-06-21T05:00:00Z'));
  assert.equal(f(cub, 'luz-foto').estado, 'ok');
});

test('viento de consenso: el de la mezcla de modelos, con el perfil del principal', () => {
  const ms = Date.parse('2026-06-21T08:00:00Z');
  // El principal da 3 m/s a 10 m (4,2 a 120 m); los modelos, 2, 5, 6, 7 y 20.
  const consenso = new Map([[ms, { dispersion: 18, modelos: 5, valores: { ecmwf_ifs025: 5, gfs_seamless: 20, icon_seamless: 6, meteofrance_seamless: 7, ukmo_seamless: 2 } }]]);
  const p = prev({}, {}, { consenso });
  const h = p.actual;
  // 60 % de la media de 5, 6 y 7, 40 % de Météo-France (7), y un 10 % más.
  const v10 = (6 * 0.6 + 7 * 0.4) * 1.1;
  assert.ok(Math.abs(h.viento10 - v10) < 1e-9, `${h.viento10}`);
  assert.ok(Math.abs(h.vientoAlt - (4.2 + (v10 - 3) * 12 ** 0.14)) < 1e-9, `a 120 m, el del principal más la diferencia: ${h.vientoAlt}`);
  const v = f(h, 'viento');
  assert.match(v.detalle, /media de 5 modelos sin el más alto ni el más bajo, con más peso a Météo-France, el que más acierta aquí, y un 10 % más porque suelen quedarse cortos; el principal solo daba 11 km\/h/);
  // La racha del principal (5, 2 más que su viento) sube con el viento: no se
  // queda pegada a él.
  assert.ok(Math.abs(h.racha10 - (5 + v10 - 3)) < 1e-9);
  assert.ok(Math.abs(h.rachaAlt - h.vientoAlt - 2) < 1e-9, `${h.rachaAlt} sobre ${h.vientoAlt}`);
  // Si la mezcla es más floja, la racha del principal no baja (lo prudente).
  const menos = new Map([[ms, { dispersion: 0, modelos: 3, valores: { ecmwf_ifs025: 1, gfs_seamless: 1, icon_seamless: 1 } }]]);
  assert.equal(prev({}, {}, { consenso: menos }).actual.racha10, 5);
  // Sin consenso (o con menos de tres modelos), el principal tal cual.
  const solo = prev().actual;
  assert.equal(solo.viento10, 3);
  assert.equal(solo.mezcla, null);
  assert.doesNotMatch(f(solo, 'viento').detalle, /modelos/);
});

test('consenso: modelos que discrepan dejan en precaución', () => {
  const consenso = new Map([[Date.parse('2026-06-21T08:00:00Z'), { dispersion: 6, modelos: 2, valores: { ecmwf_ifs025: 3, gfs_seamless: 9 } }]]);
  const p = prev({}, {}, { consenso });
  assert.equal(f(p.actual, 'consenso').estado, 'precaucion');
  assert.match(f(p.actual, 'consenso').detalle, /ECMWF 11 km\/h · GFS 32 km\/h/, 'el viento de cada modelo');
});

test('a las y 55 la hora en curso ya no es ventana: no da tiempo a despegar', () => {
  const casi = Date.parse('2026-06-21T08:55:00Z');
  const p = prev({}, {}, { ahora: casi });
  assert.ok(p.dias[0].ventana.inicio >= Date.parse('2026-06-21T09:00:00Z'), new Date(p.dias[0].ventana.inicio).toISOString());
  const pronto = prev({}, {}, { ahora: Date.parse('2026-06-21T08:30:00Z') });
  assert.equal(pronto.dias[0].ventana.inicio, Date.parse('2026-06-21T08:00:00Z'), 'a las y media todavía cuenta');
});

test('mejor ventana: el tramo verde más largo; si no hay verde, el ámbar', () => {
  const H = 3600000;
  const hs = ['no', 'ok', 'ok', 'no', 'ok', 'ok', 'ok', 'precaucion'].map((estado, k) => ({ ms: k * H, estado }));
  assert.deepEqual(mejorVentana(hs), { inicio: 4 * H, fin: 7 * H, horas: 3, estado: 'ok' });
  const amb = ['no', 'precaucion', 'precaucion', 'no'].map((estado, k) => ({ ms: k * H, estado }));
  assert.equal(mejorVentana(amb).estado, 'precaucion');
  assert.equal(mejorVentana([{ ms: 0, estado: 'no' }]), null);
});

test('sin ventana, el día dice por qué: el factor en rojo que más horas con luz tumba', () => {
  const fac = (id, estado, nombre = id) => ({ id, nombre, estado });
  const noche = { factores: [fac('luz', 'no'), fac('viento', 'ok')] };
  const ventoso = { temp: 20, factores: [fac('luz', 'ok'), fac('viento', 'no'), fac('rachas', 'no')] };
  const lluvioso = { temp: 20, factores: [fac('luz', 'ok'), fac('lluvia', 'no'), fac('rachas', 'no')] };
  // Las rachas tumban tres horas; el viento y la lluvia, una o dos.
  assert.equal(porQueNo([noche, noche, noche, ventoso, lluvioso, ventoso]), 'rachas');
  // De noche la luz siempre está en rojo: no cuenta si hay horas con luz.
  assert.equal(porQueNo([noche, noche, noche, noche, { temp: 20, factores: [fac('luz', 'ok'), fac('lluvia', 'no')] }]), 'lluvia');
  assert.equal(porQueNo([noche, noche]), 'noche', 'sin una hora con luz, la razón es la noche');
  assert.equal(porQueNo([{ temp: -5, factores: [fac('temperatura', 'no')] }]), 'frío');
  assert.equal(porQueNo([{ temp: 44, factores: [fac('temperatura', 'no')] }]), 'calor');
  assert.equal(porQueNo([{ factores: [fac('raro', 'no', 'Factor Raro')] }]), 'factor raro', 'sin palabra corta, el nombre');
  assert.equal(porQueNo([]), null);

  // En la previsión: un día de vendaval lo explica; uno volable no lleva porqué.
  const p = prev({ viento: 25, racha: 30 });
  assert.equal(p.dias[1].ventana, null);
  assert.match(p.dias[1].porQue, /^(viento|rachas)$/);
  assert.equal(prev().dias[1].porQue, null);
});

test('ajustes absurdos se acotan', () => {
  const a = normalizarAjustes({ altitud: 9999, margenViento: 'x', modo: 'hacker' });
  assert.equal(a.altitud, 120, 'recreativo: 120 m como mucho (categoría abierta)');
  assert.equal(normalizarAjustes({ altitud: 9999, modo: 'profesional' }).altitud, 180);
  assert.equal(normalizarAjustes({ altitud: 180, modo: 'recreativo' }).altitud, 120, 'al pasar a recreativo baja a 120');
  assert.equal(a.margenViento, 70);
  assert.equal(a.modo, 'recreativo');
});

test('resumen de un favorito: hoy y mañana con su ventana, desde la misma previsión', () => {
  const p = prev();
  const r = resumenDias(p);
  assert.equal(r.length, 2);
  assert.deepEqual(r.map((d) => d.clave), ['2026-06-21', '2026-06-22']);
  assert.deepEqual(r[0].ventana, p.dias[0].ventana);
  assert.deepEqual(r[1].ventana, p.dias[1].ventana);
  assert.equal(resumenDias(p, 1).length, 1);
});

test('el perfil y el semáforo usan los mismos umbrales de viento', async () => {
  const { umbralesViento } = await import('../src/motor/veredicto.js');
  const p = prev({}, { dron: 'mini5pro', margenViento: 70 });
  assert.deepEqual(umbralesViento(p), { comodo: 12 * 0.7, limite: 12 });
  const foto = prev({}, { modo: 'profesional', mision: 'fotogrametria', dron: 'mini5pro' });
  assert.deepEqual(umbralesViento(foto), { comodo: 6, limite: 12 }, 'la fotogrametría usa el 50%');
  assert.match(foto.actual.factores.find((f) => f.id === 'viento').detalle, /Cómodo hasta 22 km\/h/);
});

test('una hora sin dato de viento nunca sale en verde', () => {
  const crudo = respuestaOpenMeteo();
  for (const k of ['wind_speed_10m', 'wind_speed_80m', 'wind_speed_120m', 'wind_speed_180m', 'wind_gusts_10m']) crudo.hourly[k] = crudo.hourly[k].map(() => null);
  const p = construirPrevision({ meteo: leerPrevision(crudo), kp, satelites: sats, lugar: LUGAR, ajustes: {}, ahora: AHORA });
  assert.equal(f(p.actual, 'viento').estado, 'precaucion');
  assert.notEqual(p.actual.estado, 'ok');
  assert.notEqual(p.dias[0].ventana?.estado, 'ok', 'ni una ventana verde sin viento');
});

test('próxima ventana: la primera verde de los días que vienen; si no hay verde, la primera ámbar', async () => {
  const { proximaVentana } = await import('../src/motor/ventanas.js');
  const v = (estado) => ({ inicio: 1, fin: 2, horas: 1, estado });
  assert.equal(proximaVentana([{ clave: 'a', ventana: null }, { clave: 'b', ventana: v('precaucion') }, { clave: 'c', ventana: v('ok') }]).clave, 'c', 'verde antes que un ámbar más cercano');
  assert.equal(proximaVentana([{ clave: 'a', ventana: v('ok') }, { clave: 'b', ventana: v('ok') }]).k, 0, 'la más cercana');
  assert.equal(proximaVentana([{ clave: 'a', ventana: null }, { clave: 'b', ventana: v('precaucion') }]).clave, 'b');
  assert.equal(proximaVentana([{ clave: 'a', ventana: null }]), null);
});

test('hasta cuándo: la primera hora peor que la de ahora, sin prometer lo que no se sabe', async () => {
  const { hastaCuando } = await import('../src/motor/ventanas.js');
  const H = 3600000;
  const x = (k, estado, factores = [{ id: 'rachas', estado }, { id: 'viento', estado: 'ok' }]) => ({ ms: k * H, estado, factores });
  const de = (...e) => { const hs = e.map((s, k) => x(k, s)); return hastaCuando(hs, hs[0]); };
  const r = de('ok', 'ok', 'precaucion', 'no');
  assert.deepEqual([r.ms / H, r.estado, r.factores.map((f) => f.id)], [2, 'precaucion', ['rachas']], 'solo lo que la estropea');
  assert.equal(de('precaucion', 'ok', 'precaucion', 'no').ms / H, 3, 'en ámbar, otra ámbar no es peor');
  assert.equal(de('no', 'no'), null);
  assert.equal(de('ok', 'ok'), null);
  assert.equal(de('ok', 'sin-dato', 'no'), null, 'con un hueco sin datos no se promete nada');
  const hueco = [x(0, 'ok'), x(3, 'no')];
  assert.equal(hastaCuando(hueco, hueco[0]), null, 'ni si faltan horas');
  assert.equal(de('ok', ...Array(11).fill('ok'), 'no').ms / H, 12);
  assert.equal(de('ok', ...Array(12).fill('ok'), 'no'), null, 'a más de una jornada no se dice');
  assert.equal(hastaCuando([x(0, 'ok')], null), null);
  assert.equal(hastaCuando([x(0, 'no'), x(1, 'ok'), x(2, 'no')], x(1, 'ok')).ms / H, 2, 'las horas pasadas no cuentan');
});

test('mis drones: el veredicto de ahora con cada uno de los otros drones del piloto', () => {
  // 7 m/s a 10 m → ~9,8 a 120 m: ámbar para el Mini 5 Pro (12 m/s), rojo para el Neo (8 m/s), verde para el ANAFI UKR (15 m/s).
  const meteo = leerPrevision(respuestaOpenMeteo({ viento: 7, racha: 7 }));
  const p = construirPrevision({ meteo, lugar: LUGAR, ajustes: { misDrones: ['mini5pro', 'neo', 'anafiukr', 'basura', 'mini4pro'] }, ahora: AHORA });
  assert.equal(p.actual.estado, 'precaucion');
  const por = Object.fromEntries(p.otrosDrones.map((d) => [d.id, d]));
  assert.deepEqual(Object.keys(por).sort(), ['anafiukr', 'mini4pro', 'neo'], 'sin el que ya está elegido y sin basura; el Mini 4 Pro es otro dron');
  assert.equal(por.neo.estado, 'no');
  assert.ok(por.neo.motivos.some((m) => /Viento/.test(m)));
  assert.equal(por.anafiukr.estado, 'ok');
  assert.deepEqual(normalizarAjustes({ misDrones: 'neo' }).misDrones, [], 'lo que no es una lista no vale');
});

test('mis drones: la mejor ventana de cada día para cada uno de los otros', () => {
  // Viento flojo de 10 a 14 h de mañana (horas 34-37) y 7 m/s el resto.
  // (El viento de un tramo es el mayor de sus extremos: flojo de las 10 a las 14 en punto.)
  const meteo = leerPrevision(respuestaOpenMeteo({ viento: (k) => (k >= 34 && k <= 38 ? 2 : 7), racha: (k) => (k >= 34 && k < 38 ? 3 : 7) }));
  const p = construirPrevision({ meteo, lugar: LUGAR, ajustes: { misDrones: ['neo', 'anafiukr', 'mini5pro'] }, ahora: AHORA });
  assert.deepEqual(p.ventanasDrones.map((d) => d.id), ['neo', 'anafiukr'], 'sin el elegido, en el orden de «Mis drones»');
  const [neo, anafi] = p.ventanasDrones;
  assert.equal(neo.nombre, 'DJI Neo');
  assert.deepEqual(neo.dias.map((d) => d.clave), p.dias.map((d) => d.clave), 'los mismos días que la fila de arriba');
  // El Neo (8 m/s) solo vuela en el hueco flojo de mañana.
  assert.equal(neo.dias[1].ventana?.estado, 'ok');
  assert.deepEqual([neo.dias[1].ventana.inicio, neo.dias[1].ventana.horas], [Date.parse('2026-06-22T08:00:00Z'), 4]);
  assert.ok(neo.dias.filter((_, k) => k !== 1).every((d) => d.ventana === null || d.ventana.estado !== 'ok'), 'el resto no es verde para el Neo');
  // El ANAFI (15 m/s) vuela todo el día: su ventana de mañana es más larga.
  assert.ok(anafi.dias[1].ventana.horas > 4, `ANAFI: ${anafi.dias[1].ventana.horas} h`);
  // Hoy solo cuentan las horas que quedan (AHORA son las 10:30).
  assert.ok(anafi.dias[0].ventana.inicio >= Date.parse('2026-06-21T08:00:00Z'));
  // Para el dron elegido coincide con la fila de días de siempre.
  const mismo = construirPrevision({ meteo, lugar: LUGAR, ajustes: { dron: 'neo', misDrones: ['mini5pro'] }, ahora: AHORA });
  assert.deepEqual(mismo.dias.map((d) => d.ventana), neo.dias.map((d) => d.ventana));
  assert.deepEqual(construirPrevision({ meteo, lugar: LUGAR, ajustes: {}, ahora: AHORA }).ventanasDrones, []);
});

test('hielo en las hélices: solo con frío; con humedad visible avisa; engelante, no se vuela', () => {
  const factor = (op, aj = {}) => prev(op, aj).actual.factores.find((f) => f.id === 'hielo');
  assert.equal(factor({ temp: 22, td: 10 }), undefined, 'con calor ni sale');
  // 2 °C a 10 m, a 120 m ≈ 1,2 °C; aire seco: sin riesgo.
  assert.equal(factor({ temp: 2, td: -8 }).estado, 'ok');
  // Mismo frío con el aire saturado (punto de rocío casi igual): precaución.
  const sat = factor({ temp: 2, td: 1.5 });
  assert.equal(sat.estado, 'precaucion');
  assert.match(sat.detalle, /aire saturado/);
  assert.equal(sat.valor, '1 °C', 'la temperatura a tu altura (2 °C abajo, 120 m más arriba)');
  // A 4 °C abajo y volando a 180 m (≈ 2,8 °C arriba) ya cuenta.
  assert.equal(factor({ temp: 4, td: 3.5 }, { altitud: 180, modo: 'profesional' }).estado, 'precaucion');
  assert.equal(factor({ temp: 4, td: 3.5 }, { altitud: 30 }), undefined, 'a 30 m hace 3,8 °C: no sale');
  // Llovizna engelante (WMO 56): rojo, y decide la hora.
  const p = prev({ temp: -1, td: -2, codigo: 56 });
  assert.equal(p.actual.factores.find((f) => f.id === 'hielo').estado, 'no');
  assert.equal(p.actual.estado, 'no');
  // Con −25 °C el agua ya está helada: no se pega.
  assert.equal(factor({ temp: -25, td: -26 }), undefined);
});

test('rachas: el rojo es de la previsión principal; si solo otro modelo las ve fuertes, ámbar con su nombre', () => {
  // Flip: 10,7 m/s. Principal tranquila (rachas 5 a 10 m); ECMWF ve 14 m/s.
  const consenso = new Map([[Date.parse('2026-06-21T08:00:00Z'), { dispersion: 1, modelos: 2, valores: { ecmwf_ifs025: 3, gfs_seamless: 3 }, rachas: { ecmwf_ifs025: 14, gfs_seamless: 5 } }]]);
  const r = f(prev({}, { dron: 'flip' }, { consenso }).actual, 'rachas');
  assert.equal(r.estado, 'precaucion');
  assert.match(r.detalle, /^ECMWF ve rachas de \d+ km\/h/);
  // Sin ese modelo, verde.
  assert.equal(f(prev({}, { dron: 'flip' }).actual, 'rachas').estado, 'ok');
  // Si la principal ya pasa el límite, rojo (no lo rebaja otro modelo).
  assert.equal(f(prev({ racha: 15 }, { dron: 'flip' }, { consenso }).actual, 'rachas').estado, 'no');
});

test('rachas: con tres modelos o más, la mayor de la mezcla y la principal', () => {
  const ms = Date.parse('2026-06-21T08:00:00Z');
  const con = (rachas, extra = {}) => prev(extra, { dron: 'flip' }, { consenso: new Map([[ms, { dispersion: 0, modelos: 5, valores: {}, rachas }]]) }).actual;
  // Sin el 5 ni el 13: 9, 10 y 11; y Météo-France (13), el 40 %.
  const h = con({ ecmwf_ifs025: 5, gfs_seamless: 9, icon_seamless: 10, ukmo_seamless: 11, meteofrance_seamless: 13 });
  assert.ok(Math.abs(h.racha10 - (10 * 0.6 + 13 * 0.4)) < 1e-9, `${h.racha10}`);
  assert.equal(f(h, 'rachas').estado, 'no', 'la mezcla pasa el límite aunque la principal dé 5');
  // Tranquilos todos, pero la principal ve 15: no se rebaja.
  const p = con({ ecmwf_ifs025: 4, gfs_seamless: 4, icon_seamless: 4 }, { racha: 15 });
  assert.equal(p.racha10, 15);
  assert.equal(f(p, 'rachas').estado, 'no');
  assert.doesNotMatch(f(p, 'rachas').detalle, /media de los modelos/);
  // La racha nunca queda por debajo del viento medio.
  const v = prev({}, {}, { consenso: new Map([[ms, { dispersion: 0, modelos: 3, valores: { a: 9, b: 9, c: 9 }, rachas: { a: 6, b: 6, c: 6 } }]]) }).actual;
  assert.ok(v.racha10 >= v.viento10);
});

test('tormenta posible: con aire muy inestable, ámbar aunque el modelo no la pinte; estable, verde', () => {
  const t = (cape, li, extra = {}) => {
    const r = respuestaOpenMeteo(extra);
    r.hourly.cape = r.hourly.time.map(() => cape);
    r.hourly.lifted_index = r.hourly.time.map(() => li);
    return f(construirPrevision({ meteo: leerPrevision(r), kp, satelites: sats, lugar: LUGAR, ajustes: {}, ahora: AHORA }).actual, 'tormenta');
  };
  assert.equal(t(1500, -4).estado, 'precaucion');
  assert.equal(t(1500, -4).valor, 'Posibles', 'en palabras');
  assert.match(t(1500, -4).detalle, /\(CAPE 1500 J\/kg · índice -4\.0\)/, 'las cifras, en el detalle');
  assert.equal(t(1500, 1).estado, 'ok', 'mucha energía pero aire estable');
  assert.equal(t(500, -1, { prob: 40 }).estado, 'precaucion', 'algo inestable y con chubascos');
  assert.equal(t(500, -1, { prob: 10 }).estado, 'ok');
  assert.equal(t(50, 3).estado, 'ok');
  assert.equal(f(prev().actual, 'tormenta'), undefined, 'sin el dato, la fila no sale');
  // La tormenta prevista sigue en rojo por la lluvia, sin fila duplicada.
  const r = respuestaOpenMeteo({ codigo: 95 });
  r.hourly.cape = r.hourly.time.map(() => 2000);
  const p = construirPrevision({ meteo: leerPrevision(r), kp, satelites: sats, lugar: LUGAR, ajustes: {}, ahora: AHORA });
  assert.equal(p.actual.estado, 'no');
  assert.equal(f(p.actual, 'tormenta'), undefined);
});

test('turbulencia: viento racheado, que gira o que crece mucho con la altura', () => {
  const tu = (op) => f(prev(op).actual, 'turbulencia');
  assert.equal(tu({ viento: 3, racha: 5 }).estado, 'ok');
  // Rachas 2,5 veces el viento medio: va a golpes.
  const r = tu({ viento: 4, racha: 10 });
  assert.equal(r.estado, 'precaucion');
  assert.match(r.detalle, /^Viento racheado \(rachas 2\.5 veces/);
  // En la sintética el viento a 120 m es 1,4 veces el de 10 m: con 16 m/s abajo, 6,4 más arriba.
  assert.match(tu({ viento: 16, racha: 18 }).detalle, /más que en el suelo/);
  // Giro de 90° entre 10 y 120 m.
  const g = respuestaOpenMeteo({ viento: 6, racha: 8 });
  g.hourly.wind_direction_120m = g.hourly.time.map(() => 0);
  g.hourly.wind_direction_10m = g.hourly.time.map(() => 90);
  const pg = construirPrevision({ meteo: leerPrevision(g), kp, satelites: sats, lugar: LUGAR, ajustes: {}, ahora: AHORA });
  assert.match(f(pg.actual, 'turbulencia').detalle, /gira 90°/);
});

test('base de nubes: con el dato de nubes bajas, los cirros no cuentan; las bajas sí', () => {
  // Rocío casi igual que la temperatura: base estimada muy baja (≈ 60 m).
  const con = (bajas, total) => {
    const r = respuestaOpenMeteo({ temp: 10, td: 9.5, nubes: total });
    if (bajas !== null) r.hourly.cloud_cover_low = r.hourly.time.map(() => bajas);
    return f(construirPrevision({ meteo: leerPrevision(r), kp, satelites: sats, lugar: LUGAR, ajustes: {}, ahora: AHORA }).actual, 'techo');
  };
  assert.equal(con(null, 90).estado, 'no', 'sin el dato, la nubosidad total manda (prudente)');
  assert.equal(con(10, 90).estado, 'ok', 'cielo cubierto de nubes altas: no tapan');
  assert.match(con(10, 90).detalle, /^Nubes bajas: 10 %$/);
  assert.equal(con(80, 90).estado, 'no', 'nubes bajas por debajo de tu altura');
});

test('niebla posible: aire saturado, sin viento y de noche, ámbar aunque el modelo no la pinte', () => {
  const madrugada = Date.parse('2026-06-21T02:00:00Z'); // 04:00 en Madrid, de noche
  const vis = (op) => {
    const p = construirPrevision({ meteo: leerPrevision(respuestaOpenMeteo(op)), kp, satelites: sats, lugar: LUGAR, ajustes: { permitirNoche: true }, ahora: AHORA });
    return f(p.horas.find((h) => h.ms === madrugada), 'visibilidad');
  };
  const v = vis({ temp: 8, td: 7.5, viento: 1 });
  assert.equal(v.estado, 'precaucion');
  assert.match(v.detalle, /puede formarse niebla/);
  assert.equal(vis({ temp: 8, td: 7.5, viento: 4 }).estado, 'ok', 'con viento no se forma');
  assert.equal(vis({ temp: 8, td: 2, viento: 1 }).estado, 'ok', 'aire seco');
  // De día, con sol, tampoco.
  assert.equal(f(prev({ temp: 8, td: 7.5, viento: 1 }).actual, 'visibilidad').estado, 'ok');
});
