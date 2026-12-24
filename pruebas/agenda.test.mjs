import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leerPrevision } from '../src/motor/meteo.js';
import { construirPrevision } from '../src/motor/prevision.js';
import { crearTrabajo } from '../src/motor/trabajos.js';
import { festivo, festivosSaltados, JORNADA_MAX, MONTAJE, ajustesAgenda, duracionTexto, fijarTrabajo, horaReloj, horasViaje, icsAgenda, msDeHora, recorridoDia, textoAgenda, organizarAgenda, planesDeAgenda } from '../src/motor/agenda.js';
import { AHORA, LUGAR, constelacionSintetica, respuestaOpenMeteo } from './fixtures/sinteticos.mjs';

// La previsión sintética: del 21 al 27-06-2026 (Madrid); AHORA, el 21 a las
// 10:30. El tiempo de cada trabajo sale de su propia función de viento
// (k = horas desde el 21 a las 00:00): 2 m/s es verde; 6, ámbar; 20, no.
const sats = [...constelacionSintetica(AHORA, 'GPS'), ...constelacionSintetica(AHORA, 'Galileo', 3, 8)];
const dia = (k) => Math.floor(k / 24);
const memo = new Map();
function prev(viento) {
  const clave = viento;
  if (!memo.has(clave)) memo.set(clave, construirPrevision({ meteo: leerPrevision(respuestaOpenMeteo({ viento, racha: (k) => viento(k) * 1.4 })), kp: [], satelites: sats, lugar: LUGAR, ajustes: { modo: 'profesional', mision: 'general' }, ahora: AHORA }));
  return memo.get(clave);
}
const calma = () => 2;
const soloEl = (...d) => (k) => (d.includes(dia(k)) ? 2 : 20);

// El ejemplo de Javi: dos trabajos en Almería (el puerto y Níjar) y uno en Murcia.
const SITIOS = {
  base: { nombre: 'Almería', lat: 36.8402, lon: -2.4679 },
  puerto: { nombre: 'Puerto de Almería', lat: 36.8301, lon: -2.4806 },
  nijar: { nombre: 'Níjar', lat: 36.9665, lon: -2.2072 },
  murcia: { nombre: 'Murcia', lat: 37.9922, lon: -1.1307 },
  bilbao: { nombre: 'Bilbao', lat: 43.263, lon: -2.935 },
};
let n = 0;
function trabajo(sitio, cambios = {}) {
  const r = crearTrabajo({ id: `t${n++}`, nombre: SITIOS[sitio].nombre, lugar: SITIOS[sitio], tipo: 'general', desde: '2026-06-22', hasta: '2026-06-26', horaInicio: 9, horaFin: 16, jornadas: 1, horasJornada: 2, ajustes: {}, ...cambios }, AHORA);
  assert.ok(r.trabajo, r.error);
  return r.trabajo;
}
const agenda = (lista, ajustes = {}) => organizarAgenda(lista.map(([t, viento = calma]) => ({ trabajo: t, p: prev(viento) })), { base: SITIOS.base, ...ajustes }, AHORA);
const quien = (a) => a.dias.map((d) => `${d.clave.slice(-2)}: ${d.paradas.map((x) => x.trabajo.nombre).join(' + ')}`);

test('agenda: los dos de Almería el mismo día y Murcia en otro, que se come el día', () => {
  const a = agenda([[trabajo('murcia')], [trabajo('puerto')], [trabajo('nijar')]]);
  const almeria = a.dias.find((d) => d.paradas.length === 2);
  const murcia = a.dias.find((d) => d.paradas[0].trabajo.nombre === 'Murcia');
  assert.equal(a.dias.length, 2, quien(a).join(' | '));
  assert.deepEqual(almeria.paradas.map((x) => x.trabajo.nombre).sort(), ['Níjar', 'Puerto de Almería'], 'los dos de Almería, juntos');
  assert.equal(murcia.paradas.length, 1, 'Murcia, sola');
  assert.deepEqual(a.dias.map((d) => d.clave), ['2026-06-22', '2026-06-23'], 'lo antes posible');
  // Murcia: casi tres horas de coche a cada lado; no cabe con nada más.
  const ida = horasViaje(SITIOS.base, SITIOS.murcia);
  assert.ok(ida > 2.2 && ida < 2.9, `a Murcia, unas 2 h y media de coche: ${ida}`);
  assert.ok(Math.abs(murcia.conduccion - 2 * ida) < 1e-9, 'ida y vuelta');
  assert.ok(murcia.salida >= 8 - 1e-9, `no se sale antes de la hora de la oficina: ${murcia.salida}`);
  assert.ok(Math.abs(a.conduccionMedia - a.conduccion / 2) < 1e-9, 'coche de media por día');
  const nijar = horasViaje(SITIOS.base, SITIOS.nijar);
  assert.ok(nijar > 0.5 && nijar < 0.9, `a Níjar, media hora larga: ${nijar}`);
  assert.ok(murcia.vuelta - murcia.salida <= JORNADA_MAX);
  // En Almería: primero el vuelo que antes se puede (a las 9) y luego el
  // otro, tras el coche y el montaje.
  const [a1, a2] = almeria.paradas;
  // Saliendo de la oficina a las 8 (por defecto): el coche y el montaje, y a
  // volar en el primer cuarto de hora que cabe.
  assert.equal(a1.inicio, Math.ceil((8 + a1.viaje + MONTAJE) * 4) / 4);
  assert.ok(a2.inicio >= a1.fin + a2.viaje + MONTAJE, 'da tiempo a llegar y montar');
  assert.equal(almeria.salida, 8, 'sale de la oficina a su hora (y espera los minutos del redondeo)');
  assert.ok(Math.abs(almeria.jornada - (almeria.vuelta - 8)) < 1e-9, 'la jornada cuenta desde la salida de la oficina');
  assert.equal(a.sinSitio.length, 0);
  // Si solo se puede volar a primera hora: saliendo a las 8 no se llega;
  // saliendo a las 5, sí. Y si hay que esperar al buen tiempo, se sale más
  // tarde, pero la jornada cuenta desde la hora de la oficina.
  // (Viento flojo hasta las 11:00 en punto: el tramo de 10 a 11, también.)
  const temprano = (salidaOficina) => agenda([[trabajo('murcia', { horaInicio: 8 }), (k) => (k % 24 <= 11 ? 2 : 20)]], { salidaOficina });
  assert.equal(temprano(8).dias.length, 0);
  assert.equal(temprano(8).sinSitio[0].porQue, 'lejos');
  assert.equal(temprano(5).dias[0].salida, 5);
  const tarde = agenda([[trabajo('puerto', { horaFin: 18 }), (k) => (k % 24 >= 14 ? 2 : 20)]]).dias[0];
  assert.ok(tarde.salida > 13, `se sale cuando hace falta: ${tarde.salida}`);
  assert.ok(Math.abs(tarde.jornada - (tarde.vuelta - 8)) < 1e-9);
  const planes = planesDeAgenda(a);
  assert.equal(planes.length, 3, 'un vuelo planificado por parada');
  // El segundo de Almería empieza a un cuarto de hora: el plan, desde la hora
  // en punto y con todas las horas que toca; la nota, con la hora justa.
  const p2 = planes.find((x) => x.trabajo === a2.trabajo);
  assert.equal(p2.ms % 3600000, 0);
  assert.equal(p2.horas, Math.ceil(a2.fin) - Math.floor(a2.inicio));
  assert.match(p2.nota, new RegExp(`de ${horaReloj(a2.inicio)} a ${horaReloj(a2.fin)}$`));
  assert.equal(horaReloj(11.75), '11:45');
  assert.equal(horaReloj(7.892909), '07:55');
});

test('agenda: espera a juntar dos trabajos cercanos si el único día bueno de uno vale para los dos', () => {
  const a = agenda([[trabajo('puerto')], [trabajo('nijar'), soloEl(4)]]);
  assert.equal(a.dias.length, 1, `mejor un día que dos: ${quien(a)}`);
  assert.equal(a.dias[0].clave, '2026-06-25');
});

test('agenda: si no da tiempo en el horario, cada uno a su día', () => {
  const a = agenda([[trabajo('puerto', { horaInicio: 9, horaFin: 12 })], [trabajo('nijar', { horaInicio: 9, horaFin: 12 })]]);
  assert.equal(a.dias.length, 2, quien(a).join(' | '));
});

test('agenda: mejor otro día en verde que volar en ámbar', () => {
  const a = agenda([[trabajo('puerto'), (k) => (dia(k) === 1 ? 6 : dia(k) === 2 ? 2 : 20)]]);
  assert.deepEqual(quien(a), ['23: Puerto de Almería']);
  // Con solo ámbar, ámbar (y lo dice).
  const b = agenda([[trabajo('puerto'), (k) => (dia(k) === 1 ? 6 : 20)]]);
  assert.equal(b.dias[0].paradas[0].estado, 'precaucion');
  assert.ok(b.dias[0].paradas[0].motivos.length);
});

test('agenda: un trabajo de dos jornadas seguidas va en días seguidos, y uno partido, sueltos', () => {
  const seguidas = agenda([[trabajo('puerto', { jornadas: 2 }), soloEl(1, 3, 4)]]);
  assert.deepEqual(seguidas.dias.map((d) => d.clave), ['2026-06-24', '2026-06-25']);
  assert.deepEqual(seguidas.dias.map((d) => d.paradas[0].jornada), [1, 2]);
  const partido = agenda([[trabajo('puerto', { jornadas: 2, fraccionable: true }), soloEl(1, 3, 4)]]);
  assert.deepEqual(partido.dias.map((d) => d.clave), ['2026-06-22', '2026-06-24']);
});

test('agenda: lo que no cabe dice por qué (lejos, el tiempo o fuera de fechas)', () => {
  const a = agenda([[trabajo('bilbao')], [trabajo('nijar'), () => 20], [trabajo('puerto', { desde: '2026-06-22', hasta: '2026-06-23' })]], { desde: '2026-06-24', hasta: '2026-06-26' });
  assert.deepEqual(
    a.sinSitio.map((x) => [x.trabajo.nombre, x.porQue]),
    [['Puerto de Almería', 'fuera-de-fechas'], ['Bilbao', 'lejos'], ['Níjar', 'tiempo']].sort((x, y) => (x[0] === 'Puerto de Almería' ? -1 : 0) || 0),
  );
  // Con una jornada de 14 h, Bilbao tampoco (son unas 16 de coche).
  assert.equal(agenda([[trabajo('bilbao')]], { jornadaMax: 14 }).sinSitio[0].porQue, 'lejos');
  // Sin base, cada día empieza en el primer sitio: Bilbao cabe.
  assert.equal(organizarAgenda([{ trabajo: trabajo('bilbao'), p: prev(calma) }], {}, AHORA).dias.length, 1);
});

test('agenda: más allá de la previsión, días provisionales que no se apuntan', () => {
  const a = agenda([[trabajo('puerto', { desde: '2026-06-29', hasta: '2026-07-01' })]]);
  assert.equal(a.dias.length, 1);
  assert.equal(a.dias[0].clave, '2026-06-29');
  assert.ok(a.dias[0].provisional);
  assert.equal(a.dias[0].paradas[0].ms, null);
  assert.equal(planesDeAgenda(a).length, 0);
});

test('agenda: los ajustes que no valen se cambian por los de siempre', () => {
  assert.deepEqual(ajustesAgenda({ base: { lat: 'x' }, desde: 'ayer', jornadaMax: 30, salidaOficina: 2 }), { base: null, desde: null, hasta: null, jornadaMax: JORNADA_MAX, laborables: [1, 2, 3, 4, 5], festivos: false, salidaOficina: 8, fijados: {} });
  assert.deepEqual(ajustesAgenda({ laborables: [6, 1, 1, 9, 'x', 2.5] }).laborables, [1, 6], 'días de la semana válidos, sin repetir');
  assert.equal(ajustesAgenda({ salidaOficina: '7.6' }).salidaOficina, 7.5, 'en cuartos de hora');
  assert.deepEqual(ajustesAgenda({ base: { nombre: 'Casa', lat: 1, lon: 2 }, desde: '2026-06-22', jornadaMax: '10' }).jornadaMax, 10);
  assert.equal(horasViaje(SITIOS.base, { lat: 36.8405, lon: -2.468 }), 0, 'a menos de 1 km, a pie');
});

test('agenda: en texto para el equipo, al calendario y en el mapa', () => {
  const ajustes = { base: SITIOS.base, desde: '2026-06-22', hasta: '2026-06-26' };
  const a = agenda([[trabajo('murcia', { nombre: 'Nave <b>' })], [trabajo('puerto')], [trabajo('nijar')], [trabajo('bilbao')]], ajustes);
  const texto = textoAgenda(a, ajustes);
  const lineas = texto.split('\n');
  assert.match(lineas[0], /^Agenda de trabajos · lun, 22 jun – vie, 26 jun · desde Almería$/);
  assert.match(texto, /\nlun, 22 jun: salir \d\d:\d\d, volver \d\d:\d\d, \d+ h( \d+)? de coche\n/);
  assert.match(texto, /· \d\d:\d\d–\d\d:\d\d Nave <b> \(Murcia\) — buen tiempo/);
  assert.match(lineas.at(-1), /^Sin sitio: Bilbao\.$/);
  assert.equal(duracionTexto(1.58), '1 h 35');
  assert.equal(duracionTexto(0.66), '40 min');

  const ics = icsAgenda(a, ajustes, AHORA);
  assert.equal(ics.match(/BEGIN:VEVENT/g).length, 2, 'un evento por día');
  assert.match(ics, /SUMMARY:Trabajo con dron · (Puerto de Almería \+ Níjar|Níjar \+ Puerto de Almería)/);
  assert.ok(ics.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75), 'líneas dobladas a 75 octetos');
  // El evento empieza a la salida: la hora local de la parada menos el coche y el montaje.
  const d = a.dias[0];
  assert.equal(msDeHora(d, d.paradas[0].inicio), d.paradas[0].ms);
  const inicio = ics.match(/DTSTART:(\d{8}T\d{6}Z)/)[1];
  const esperado = new Date(msDeHora(d, d.salida)).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  assert.equal(inicio, esperado);
  // Días provisionales: ni hora ni evento.
  const prov = agenda([[trabajo('puerto', { desde: '2026-06-29', hasta: '2026-07-01' })]]);
  assert.equal(msDeHora(prov.dias[0], 9), null);
  assert.equal(icsAgenda(prov, ajustes, AHORA), null);

  const r = recorridoDia(d, ajustes);
  assert.equal(r.length, d.paradas.length + 2, 'base, paradas y vuelta a la base');
  assert.deepEqual(r[0], { lat: SITIOS.base.lat, lon: SITIOS.base.lon });
  assert.equal(recorridoDia(d, {}).length, d.paradas.length, 'sin base, solo las paradas');
});

test('agenda: solo los días que se trabaja (de lunes a viernes, si no se dice otra cosa)', () => {
  // El 27 y el 28 de junio de 2026 son sábado y domingo.
  const finde = trabajo('puerto', { desde: '2026-06-26', hasta: '2026-06-29' });
  const a = agenda([[finde]]);
  assert.deepEqual(a.dias.map((d) => d.clave), ['2026-06-26'], 'el viernes, no el fin de semana');
  const soloFinde = trabajo('puerto', { desde: '2026-06-27', hasta: '2026-06-28' });
  assert.equal(agenda([[soloFinde]]).sinSitio[0].porQue, 'sin-laborables');
  assert.deepEqual(agenda([[soloFinde]], { laborables: [1, 2, 3, 4, 5, 6] }).dias.map((d) => d.clave), ['2026-06-27'], 'si se trabaja el sábado, el sábado');
  // Dos jornadas seguidas que no caben antes del finde: viernes y lunes.
  const dos = trabajo('puerto', { desde: '2026-06-26', hasta: '2026-06-29', jornadas: 2 });
  assert.deepEqual(agenda([[dos]]).dias.map((d) => d.clave), ['2026-06-26', '2026-06-29'], 'seguidas en días de trabajo');
});

test('agenda: un día fijado (hablado con el cliente) no se mueve, aunque empeore', () => {
  const puerto = trabajo('puerto');
  const nijar = trabajo('nijar');
  // Sin fijar, el puerto va el primer día bueno (el 22).
  const libre = agenda([[puerto], [nijar]]);
  assert.equal(libre.dias[0].clave, '2026-06-22');
  // Fijado el 24, va el 24 aunque el 22 sea mejor; y si el 24 se pone feo,
  // va igual, con su aviso.
  const ajustes = { fijados: { [puerto.id]: ['2026-06-24'] } };
  const a = agenda([[puerto], [nijar]], ajustes);
  const p = a.dias.flatMap((d) => d.paradas.map((x) => ({ ...x, clave: d.clave }))).find((x) => x.trabajo === puerto);
  assert.equal(p.clave, '2026-06-24');
  assert.ok(p.fijado);
  const feo = agenda([[puerto, (k) => (dia(k) === 3 ? 20 : 2)]], ajustes);
  assert.equal(feo.dias[0].clave, '2026-06-24');
  assert.equal(feo.dias[0].paradas[0].estado, 'no');
  assert.match(textoAgenda(feo, { desde: '2026-06-22', hasta: '2026-06-26' }), /ya no se puede volar/);
  // Un fijado fuera del permiso o ya pasado no cuenta.
  assert.equal(agenda([[puerto]], { fijados: { [puerto.id]: ['2026-06-20', '2026-07-30'] } }).dias[0].clave, '2026-06-22');
  // fijarTrabajo: guarda los días que la agenda da hoy y los suelta.
  const f = fijarTrabajo({}, libre, puerto.id, true);
  assert.deepEqual(f.fijados, { [puerto.id]: ['2026-06-22'] });
  assert.deepEqual(fijarTrabajo(f, libre, puerto.id, false).fijados, {});
  assert.deepEqual(ajustesAgenda({ fijados: { x: ['malo', '2026-06-22', '2026-06-22'], y: 'no' } }).fijados, { x: ['2026-06-22'] });
});

test('agenda: en fotogrametría, a la hora de menos sombra; en lo demás, cuanto antes', () => {
  const foto = (viento = calma) => construirPrevision({ meteo: leerPrevision(respuestaOpenMeteo({ viento, racha: (k) => viento(k) * 1.4 })), kp: [], satelites: sats, lugar: LUGAR, ajustes: { modo: 'profesional', mision: 'fotogrametria' }, ahora: AHORA });
  const una = (tipo, p, cambios = {}) => organizarAgenda([{ trabajo: trabajo('puerto', { tipo, horaInicio: 8, horaFin: 20, ...cambios }), p }], { base: SITIOS.base }, AHORA).dias[0];
  const normal = una('general', prev(calma)).paradas[0];
  const orto = una('fotogrametria', foto());
  assert.equal(orto.clave, '2026-06-22', 'el mismo día: solo cambia la hora');
  assert.ok(normal.inicio < 9.5, `lo demás, al llegar: ${normal.inicio}`);
  assert.equal(normal.sol, null);
  const x = orto.paradas[0];
  assert.ok(x.inicio > normal.inicio, `espera a que suba el sol: ${x.inicio}`);
  assert.ok(x.sol >= 35, `sol a ${x.sol}`);
  // No espera al sol más alto del día por nada: cada hora tiene que acortar
  // la sombra una décima de la altura.
  assert.ok(x.inicio <= 12.01, `sin perder la mañana: ${x.inicio}`);
  // Dos ortos el mismo día: los dos caben, aunque la primera no tenga la mejor hora.
  const p = foto();
  const dos = organizarAgenda([trabajo('puerto', { tipo: 'fotogrametria', horasJornada: 3 }), trabajo('nijar', { tipo: 'fotogrametria', horasJornada: 2 })].map((t) => ({ trabajo: t, p })), { base: SITIOS.base }, AHORA);
  assert.equal(dos.dias.length, 1, 'esperar al sol no parte la jornada en dos días');
});

test('agenda: los festivos nacionales no se trabajan, salvo que se diga o se fije', () => {
  assert.equal(festivo('2026-12-25'), 'Navidad');
  assert.equal(festivo('2026-12-24'), null);
  // Viernes Santo, por la Pascua de cada año.
  for (const c of ['2024-03-29', '2025-04-18', '2026-04-03', '2027-03-26', '2030-04-19', '2038-04-23']) assert.equal(festivo(c), 'Viernes Santo', c);
  assert.equal(festivo('2026-04-02'), null, 'el Jueves Santo depende de la comunidad');
  const navidad = trabajo('puerto', { desde: '2026-12-25', hasta: '2026-12-28' });
  const ver = (aj = {}) => agenda([[navidad]], aj);
  assert.deepEqual(ver().dias.map((d) => d.clave), ['2026-12-28'], 'ni Navidad ni el finde: el lunes');
  assert.deepEqual(ver({ festivos: true }).dias.map((d) => d.clave), ['2026-12-25']);
  assert.deepEqual(ver({ fijados: { [navidad.id]: ['2026-12-25'] } }).dias.map((d) => d.clave), ['2026-12-25'], 'fijado, va igual');
  assert.equal(agenda([[trabajo('puerto', { desde: '2026-12-25', hasta: '2026-12-25' })]]).sinSitio[0].porQue, 'sin-laborables');
  assert.deepEqual(festivosSaltados({ desde: '2026-12-24', hasta: '2027-01-08' }).map((f) => f.nombre), ['Navidad', 'Año Nuevo', 'Reyes']);
  assert.deepEqual(festivosSaltados({ desde: '2026-12-24', hasta: '2027-01-08', festivos: true }), []);
  assert.deepEqual(festivosSaltados({ desde: '2026-08-14', hasta: '2026-08-16' }), [], 'en sábado no se trabajaba igual');
});
