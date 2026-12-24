// La agenda del equipo: todos los trabajos a la vez, como los hace una
// persona (o un equipo) que sale cada día de su base con el coche. Junta en
// un mismo día los que están cerca si hay buen tiempo en los dos y da tiempo
// (viaje + montaje + vuelo, dentro de la jornada), y deja un día para el que
// está lejos. Elige los días con mejor tiempo dentro de los permisos.
//
// Cada trabajo da tantas «jornadas» como pide; las que no se pueden partir
// van en días seguidos. Cada día se recorre en el orden que menos alarga la
// jornada, y cada vuelo, en verde si cabe (si no, en ámbar) y a la mejor hora
// de ese día: con menos avisos y, en fotogrametría, con el sol más alto.

import { distanciaKm } from './traza.js';
import { esFecha, fechasEntre, partesLocales } from './trabajos.js';
import { SOL_SOBRA } from './ventanas.js';
import { doblar, escIcs, fechaIcs } from './planificado.js';

// Nueve horas: la jornada ordinaria máxima del Estatuto de los Trabajadores
// (art. 34.3), contando el coche, que también es trabajo. Se puede cambiar.
export const JORNADA_MAX = 9;
export const JORNADA_LIMITES = [4, 14];
// Media hora por sitio para llegar al punto, montar, la lista de
// comprobación y recoger: lo habitual en un trabajo con un dron.
export const MONTAJE = 0.5;
// El coche: la distancia en línea recta por 1,3 (lo que se alargan las
// carreteras de media frente a la recta; en España, de 1,2 a 1,4), a una
// media que sube con la distancia: unos 50 km/h en un trayecto corto (pueblo,
// ciudad, caminos) y casi 95 en uno largo, que es casi todo autovía
// (Almería–Murcia, 220 km: unas 2 h 20, como dan los navegadores). Más diez
// minutos por tramo para salir, aparcar y llegar al punto. A menos de 1 km,
// a pie.
const RODEO = 1.3;
const ARRANQUE = 1 / 6;
export const velocidadMedia = (km) => 50 + 45 * (1 - Math.exp(-km / 60));
export function horasViaje(a, b) {
  const d = distanciaKm(a, b);
  if (d < 1) return 0;
  const km = d * RODEO;
  return km / velocidadMedia(km) + ARRANQUE;
}
export const kmViaje = (a, b) => distanciaKm(a, b) * RODEO;

// Lo que cuesta cada cosa al comparar agendas: un día de trabajo más cuenta
// como cuatro horas de coche; volar en ámbar, como diez (antes se busca otro
// día o se conduce); un día aún sin previsión, como seis (puede salir bien o
// mal: mejor que el ámbar seguro, peor que el verde). Una jornada sin sitio
// cuesta más que cualquier otra cosa. Y a igualdad, antes que después.
const COSTE = { dia: 4, ambar: 10, provisional: 6, sinSitio: 1000, retraso: 0.01 };
// A qué hora se sale de la oficina (la base): antes no se va a ningún sitio,
// y la jornada empieza a contar ahí, aunque ese día convenga salir más tarde
// (se está en la oficina). Por defecto las 8, la entrada más habitual; cada
// uno pone la suya.
export const SALIDA_OFICINA = 8;
export const SALIDA_LIMITES = [4, 12];
// Los días de la semana que se trabaja (0 domingo … 6 sábado, como Date):
// de lunes a viernes, la semana laboral habitual; quien sale el sábado lo
// marca en Ajustes.
export const LABORABLES = [1, 2, 3, 4, 5];
export const diaSemana = (clave) => new Date(`${clave}T12:00:00Z`).getUTCDay();
// Los festivos de toda España (art. 45 del RD 2001/1983 y art. 37.2 del
// Estatuto de los Trabajadores). Los de cada comunidad y los locales cambian
// de un sitio a otro y de un año a otro: esos no van.
const FESTIVOS = { '01-01': 'Año Nuevo', '01-06': 'Reyes', '05-01': 'Día del Trabajo', '08-15': 'la Asunción', '10-12': 'la Fiesta Nacional', '11-01': 'Todos los Santos', '12-06': 'la Constitución', '12-08': 'la Inmaculada', '12-25': 'Navidad' };
// El Domingo de Pascua (algoritmo gregoriano de Meeus/Butcher).
function pascua(y) {
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return Date.UTC(y, Math.floor(n / 31) - 1, (n % 31) + 1, 12);
}
/** El nombre del festivo nacional de una fecha («Navidad»), o null. */
export function festivo(clave) {
  if (FESTIVOS[clave.slice(5)]) return FESTIVOS[clave.slice(5)];
  const viernesSanto = new Date(pascua(Number(clave.slice(0, 4))) - 2 * 86400000).toISOString().slice(0, 10);
  return clave === viernesSanto ? 'Viernes Santo' : null;
}
/** Los festivos que la agenda se salta entre dos fechas (los que caerían en día de trabajo). */
export function festivosSaltados(ajustes) {
  const a = ajustesAgenda(ajustes);
  if (a.festivos || !a.desde || !a.hasta) return [];
  return fechasEntre(a.desde, a.hasta).filter((c) => festivo(c) && a.laborables.includes(diaSemana(c))).map((clave) => ({ clave, nombre: festivo(clave) }));
}
const VOLABLE = new Set(['ok', 'precaucion', 'sin-prevision']);
const MAX_PERMUTAR = 5;

/** Ajustes de la agenda guardados o del formulario: lo que no vale, fuera. */
export function ajustesAgenda(a) {
  const x = a && typeof a === 'object' ? a : {};
  const b = x.base;
  const base = b && Number.isFinite(b.lat) && Number.isFinite(b.lon) && Math.abs(b.lat) <= 90 && Math.abs(b.lon) <= 180 ? { nombre: String(b.nombre ?? '').slice(0, 120), lat: b.lat, lon: b.lon } : null;
  const fecha = (s) => (esFecha(s) ? s : null);
  const j = Number(x.jornadaMax);
  const o = Number(x.salidaOficina);
  return {
    base,
    desde: fecha(x.desde),
    hasta: fecha(x.hasta),
    jornadaMax: Number.isFinite(j) && j >= JORNADA_LIMITES[0] && j <= JORNADA_LIMITES[1] ? j : JORNADA_MAX,
    // En cuartos de hora («08:15»).
    laborables: Array.isArray(x.laborables) ? [...new Set(x.laborables.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : LABORABLES,
    // ¿Se trabaja también en festivo? Si no se dice, no.
    festivos: x.festivos === true,
    salidaOficina: x.salidaOficina !== undefined && x.salidaOficina !== null && x.salidaOficina !== '' && Number.isFinite(o) && o >= SALIDA_LIMITES[0] && o <= SALIDA_LIMITES[1] ? Math.round(o * 4) / 4 : SALIDA_OFICINA,
    // Los días fijados de cada trabajo (por su id): ya hablados con el cliente.
    fijados: Object.fromEntries(
      Object.entries(x.fijados && typeof x.fijados === 'object' && !Array.isArray(x.fijados) ? x.fijados : {})
        .filter(([k, v]) => k.length <= 40 && Array.isArray(v))
        .slice(0, 30)
        .map(([k, v]) => [k, [...new Set(v.filter((c) => fecha(c)))].sort().slice(0, 10)])
        .filter(([, v]) => v.length),
    ),
  };
}

/**
 * Las horas en que se puede volar un trabajo un día, por hora local. Con
 * previsión que cubre su horario, las de la previsión (las que no han
 * pasado); si no, todo el horario «sin previsión», y el día es provisional.
 */
function horasDelDia(t, p, clave, ahora) {
  const d = p?.dias.find((x) => x.clave === clave);
  const porHora = new Map();
  const cubre = d && d.horas.some((h) => partesLocales(h.ms, p.zona).hora >= t.horaFin - 1);
  if (cubre) {
    for (const h of d.horas) {
      const { hora } = partesLocales(h.ms, p.zona);
      if (hora < t.horaInicio || hora >= t.horaFin || h.ms < ahora) continue;
      const motivos = h.estado === 'precaucion' ? h.factores.filter((f) => f.estado === 'precaucion').map((f) => f.nombre) : [];
      porHora.set(hora, { estado: h.estado, ms: h.ms, motivos, sol: h.factores.some((f) => f.id === 'luz-foto') && Number.isFinite(h.solElev) ? h.solElev : null });
    }
    return { provisional: false, porHora };
  }
  for (let hora = t.horaInicio; hora < t.horaFin; hora++) porHora.set(hora, { estado: 'sin-prevision', ms: null, motivos: [] });
  return { provisional: true, porHora };
}

// La primera franja de n horas seguidas desde la hora `desde`: verde si
// `verde`, si no cualquiera volable. Empieza en cualquier cuarto de hora
// (llegar a las 12:10 y volar a las 12:15, no a las 13): la previsión es
// por horas, así que cada hora que la franja toca tiene que valer.
const CUARTO = 0.25;
// Esperar una hora más tiene que valer la pena: que la sombra se acorte al
// menos una décima de la altura del objeto (1 m en un edificio de 10). Si no,
// cuanto antes se acabe, mejor. Un aviso en ámbar menos vale de sobra la espera.
const ESPERA = 0.1;
// Con el sol más bajo que esto no se mapea, y la sombra se dispara: tope.
const SOL_MINIMO = 5;

// Lo malo de un vuelo a esa hora: los avisos de media por hora y, en
// fotogrametría, lo que mide la sombra por cada metro de altura.
function penaFranja(u, dia, s) {
  const { porHora } = u.horas.get(dia);
  const horas = [];
  for (let i = Math.floor(s); i < Math.ceil(s + u.trabajo.horasJornada - 1e-9); i++) horas.push(porHora.get(i));
  const avisos = horas.reduce((a, x) => a + x.motivos.length, 0) / horas.length;
  const soles = horas.map((x) => x.sol).filter(Number.isFinite);
  const sol = soles.length ? Math.max(SOL_MINIMO, Math.min(SOL_SOBRA, ...soles)) : null;
  return avisos + (sol === null ? 0 : 1 / Math.tan((sol * Math.PI) / 180));
}

// modo: 'verde', 'volable' o 'cualquiera' (un día fijado: se va igual).
// Con `mejor`, la de menos pena (contando la espera) en vez de la primera.
function franja(u, dia, desde, modo, mejor = false) {
  const h = u.horas.get(dia);
  const n = u.trabajo.horasJornada;
  let elegida = null;
  for (let s = Math.max(Math.ceil(desde / CUARTO - 1e-9) * CUARTO, u.trabajo.horaInicio); s + n <= u.trabajo.horaFin + 1e-9; s += CUARTO) {
    let vale = true;
    for (let i = Math.floor(s); i < Math.ceil(s + n - 1e-9) && vale; i++) {
      const x = h.porHora.get(i);
      vale = Boolean(x) && (modo === 'verde' ? x.estado === 'ok' || x.estado === 'sin-prevision' : modo === 'volable' ? VOLABLE.has(x.estado) : true);
    }
    if (!vale) continue;
    if (!mejor) return s;
    const pena = penaFranja(u, dia, s) + ESPERA * s;
    if (!elegida || pena < elegida.pena - 1e-9) elegida = { s, pena };
  }
  return elegida?.s ?? null;
}

/**
 * Un día con estas jornadas en este orden: cada una en su franja (probando la
 * primera y la mejor, en verde y en lo volable), y la que menos cuesta. Entre
 * las que cuestan lo mismo, la de mejores horas.
 * @returns {{coste: number, paradas: object[], salida: number, vuelta: number, conduccion: number, km: number} | null}
 */
// Primero lo que cuesta el día; a igual coste, la calidad de las horas. La
// calidad no entra en el coste: así no cambia qué día le toca a cada trabajo.
const mejorDia = (a, b) => !b || a.fijo < b.fijo - 1e-9 || (a.fijo < b.fijo + 1e-9 && a.pena < b.pena - 1e-9);
// A igualdad entre días, el que podría acabar antes.
const conCoste = (r, vuelta) => r && { ...r, vueltaMin: vuelta, coste: r.fijo + vuelta * 1e-4 };
const vueltaDe = (a, b) => (!b || a.fijo < b.fijo - 1e-9 ? a.vueltaMin : a.fijo < b.fijo + 1e-9 ? Math.min(a.vueltaMin, b.vueltaMin) : b.vueltaMin);

function recorrer(orden, dia, base, jornadaMax, salidaMin) {
  let mejor = null;
  let vueltaMin = null;
  const paradas = [];
  const paso = (i, t, pos) => {
    if (i === orden.length) {
      const vuelta = t + (base ? horasViaje(pos, base) : 0);
      const primera = paradas[0];
      // Si se sale menos de un cuarto de hora después de la oficina (lo que
      // redondea el vuelo al cuarto), se sale a su hora y se espera allí.
      const justa = primera.inicio - MONTAJE - primera.viaje;
      const salida = base && justa - salidaMin < CUARTO - 1e-9 ? Math.min(justa, salidaMin) : justa;
      // Con oficina, la jornada cuenta desde su hora de salida; sin ella,
      // desde que se empieza a montar en el primer sitio.
      const empieza = base ? Math.min(salida, salidaMin) : salida;
      if (vuelta - empieza > jornadaMax + 1e-9) return;
      const conduccion = paradas.reduce((s, x) => s + x.viaje, 0) + (base ? horasViaje(pos, base) : 0);
      const km = paradas.reduce((s, x) => s + x.km, 0) + (base ? kmViaje(pos, base) : 0);
      const ambar = paradas.filter((x) => x.estado === 'precaucion').length;
      const prov = paradas.filter((x) => x.estado === 'sin-prevision').length;
      // Un día fijado con mal tiempo se va igual (cuesta como dos ámbar).
      const malo = paradas.filter((x) => x.estado === 'no').length;
      const fijo = COSTE.dia + conduccion + COSTE.ambar * (ambar + 2 * malo) + COSTE.provisional * prov;
      const pena = paradas.reduce((s, x) => s + penaFranja(x.u, dia, x.inicio), 0) + ESPERA * vuelta;
      const este = { fijo, pena, vueltaMin: vuelta };
      vueltaMin = vueltaDe(este, mejor && { ...mejor, vueltaMin });
      if (mejorDia(este, mejor)) mejor = { fijo, pena, paradas: paradas.map((x) => ({ ...x })), salida, vuelta, empieza, conduccion, km };
      return;
    }
    const u = orden[i];
    const viaje = pos ? horasViaje(pos, u.lugar) : 0;
    const km = pos ? kmViaje(pos, u.lugar) : 0;
    // La primera parada: saliendo de la oficina a su hora (o más tarde), el
    // coche y el montaje. Sin oficina, desde que se empieza a montar allí.
    const desdes = [i === 0 ? salidaMin + viaje + MONTAJE : t + viaje + MONTAJE];
    const vistas = new Set();
    const modos = u.fijado ? ['verde', 'volable', 'cualquiera'] : ['verde', 'volable'];
    for (const [desde, modo, mejorHora] of desdes.flatMap((d) => modos.flatMap((m) => [[d, m, false], [d, m, true]]))) {
      const k = franja(u, dia, desde, modo, mejorHora);
      if (k === null || vistas.has(k)) continue;
      vistas.add(k);
      const n = u.trabajo.horasJornada;
      const horas = [];
      for (let j = Math.floor(k); j < Math.ceil(k + n - 1e-9); j++) horas.push(u.horas.get(dia).porHora.get(j));
      const estado = horas.some((x) => !VOLABLE.has(x.estado)) ? 'no' : horas.some((x) => x.estado === 'precaucion') ? 'precaucion' : horas.some((x) => x.estado === 'sin-prevision') ? 'sin-prevision' : 'ok';
      paradas.push({ u, inicio: k, fin: k + n, ms: horas[0].ms === null ? null : horas[0].ms + (k - Math.floor(k)) * 3600000, msHora: horas[0].ms, horasTocadas: horas.length, estado, motivos: [...new Set(horas.flatMap((x) => x.motivos))], sol: horas.every((x) => Number.isFinite(x.sol)) ? Math.min(...horas.map((x) => x.sol)) : null, viaje, km });
      paso(i + 1, k + n, u.lugar);
      paradas.pop();
    }
  };
  // La primera parada sale de la base (o empieza allí si no hay base).
  const salir = (i, t, pos) => (i === 0 && base ? paso(0, t, base) : paso(i, t, pos));
  salir(0, 0, null);
  return conCoste(mejor, vueltaMin);
}

function permutaciones(xs) {
  if (xs.length <= 1) return [xs];
  return xs.flatMap((x, i) => permutaciones([...xs.slice(0, i), ...xs.slice(i + 1)]).map((r) => [x, ...r]));
}

// El vecino más cercano desde la base: para días con muchas paradas, donde
// probar todos los órdenes sería demasiado.
function vecinoCercano(us, base) {
  const quedan = [...us];
  const orden = [];
  let pos = base ?? quedan[0].lugar;
  while (quedan.length) {
    quedan.sort((a, b) => distanciaKm(pos, a.lugar) - distanciaKm(pos, b.lugar));
    const x = quedan.shift();
    orden.push(x);
    pos = x.lugar;
  }
  return orden;
}

/**
 * Organiza todos los trabajos como una agenda de días.
 * @param {Array<{trabajo: object, p: {zona: string, dias: object[]}|null}>} lista
 *   construirPrevision() de cada trabajo con sus ajustes (null: aún sin previsión)
 * @param {{base: object|null, desde: string|null, hasta: string|null, jornadaMax: number}} ajustes
 * @returns {{dias: object[], sinSitio: object[], conduccion: number, km: number}}
 */
export function organizarAgenda(lista, ajustes, ahora = Date.now()) {
  const { base, jornadaMax, salidaOficina, laborables, festivos, fijados } = ajustesAgenda(ajustes);
  const trabaja = new Set(laborables);
  // Hoy no se sale antes de ahora (la hora siguiente, por redondear).
  const salidaDe = (u, dia) => (dia === u.hoy ? Math.max(salidaOficina, u.horaAhora + 1) : salidaOficina);
  const { desde, hasta } = ajustesAgenda(ajustes);
  const sinSitio = [];
  const unidades = [];
  const grupos = [];
  for (const { trabajo: t, p } of lista) {
    if (!p) {
      sinSitio.push({ trabajo: t, jornadas: t.jornadas, porQue: 'sin-datos' });
      continue;
    }
    const hoy = partesLocales(ahora, p.zona).clave;
    const ini = [t.desde, hoy, desde ?? t.desde].sort().at(-1);
    const fin = [t.hasta, hasta ?? t.hasta].sort()[0];
    const enFechas = ini <= fin ? fechasEntre(ini, fin) : [];
    const dias = enFechas.filter((c) => trabaja.has(diaSemana(c)) && (festivos || !festivo(c)));
    // Los días fijados (dentro del permiso y desde hoy) van sí o sí, aunque
    // caigan fuera de la agenda o en un día que no se trabaja.
    const fijos = (fijados[t.id] ?? []).filter((c) => c >= hoy && c >= t.desde && c <= t.hasta).slice(0, t.jornadas);
    if (fijos.length) {
      const resto = t.jornadas - fijos.length;
      const libres = dias.filter((c) => !fijos.includes(c));
      const todosDias = [...new Set([...fijos, ...libres])].sort();
      const horas = new Map(todosDias.map((c) => [c, horasDelDia(t, p, c, ahora)]));
      const ya = partesLocales(ahora, p.zona);
      const base_ = { trabajo: t, lugar: { lat: t.lugar.lat, lon: t.lugar.lon }, horas, zona: p.zona, hoy: ya.clave, horaAhora: ya.hora };
      fijos.forEach((c, i) => {
        const u = { ...base_, id: `${t.id}#${i}`, dias: [c], fijado: true };
        unidades.push(u);
        grupos.push({ us: [u], seguidos: false, trabajo: t });
      });
      // Lo que quede sin fijar se reparte suelto por los demás días.
      for (let i = 0; i < resto && libres.length; i++) {
        const u = { ...base_, id: `${t.id}#${fijos.length + i}`, dias: libres };
        unidades.push(u);
        grupos.push({ us: [u], seguidos: false, trabajo: t });
      }
      continue;
    }
    if (dias.length < (t.fraccionable || t.jornadas === 1 ? 1 : t.jornadas)) {
      sinSitio.push({ trabajo: t, jornadas: t.jornadas, porQue: ini > fin && t.hasta >= hoy ? 'fuera-de-fechas' : enFechas.length > dias.length ? 'sin-laborables' : 'sin-dias' });
      continue;
    }
    const horas = new Map(dias.map((c) => [c, horasDelDia(t, p, c, ahora)]));
    const ya = partesLocales(ahora, p.zona);
    const us = [...Array(t.jornadas)].map((_, i) => ({ id: `${t.id}#${i}`, trabajo: t, lugar: { lat: t.lugar.lat, lon: t.lugar.lon }, dias, horas, zona: p.zona, hoy: ya.clave, horaAhora: ya.hora }));
    unidades.push(...us);
    if (t.jornadas > 1 && !t.fraccionable) grupos.push({ us, seguidos: true, trabajo: t });
    else for (const u of us) grupos.push({ us: [u], seguidos: false, trabajo: t });
  }
  const todos = [...new Set(unidades.flatMap((u) => u.dias))].sort();
  const indice = new Map(todos.map((c, i) => [c, i]));

  /** @type {Map<string, string>} jornada → día */
  const asignado = new Map();
  const memo = new Map();
  const enDia = (dia) => unidades.filter((u) => asignado.get(u.id) === dia);
  // El mejor recorrido de un día con estas jornadas (o null si no caben).
  function costeDia(dia, us) {
    if (!us.length) return { coste: 0 };
    const clave = `${dia}|${us.map((u) => u.id).sort().join(',')}`;
    if (memo.has(clave)) return memo.get(clave);
    const ordenes = us.length <= MAX_PERMUTAR ? permutaciones(us) : [vecinoCercano(us, base)];
    let mejor = null;
    let vueltaMin = null;
    for (const o of ordenes) {
      const r = recorrer(o, dia, base, jornadaMax, Math.max(...o.map((u) => salidaDe(u, dia))));
      if (!r) continue;
      vueltaMin = vueltaDe(r, mejor && { ...mejor, vueltaMin });
      if (mejorDia(r, mejor)) mejor = r;
    }
    mejor = conCoste(mejor, vueltaMin);
    memo.set(clave, mejor);
    return mejor;
  }
  // Dónde puede ir un grupo: días seguidos (o uno) dentro de sus fechas,
  // sin compartir día con otra jornada del mismo trabajo.
  function colocaciones(g) {
    const ds = g.us[0].dias;
    const salida = [];
    for (let s = 0; s + g.us.length <= ds.length; s++) {
      const tramo = ds.slice(s, s + g.us.length);
      if (g.seguidos && tramo.some((c, i) => i && indice.get(c) !== indice.get(tramo[i - 1]) + 1)) continue;
      if (unidades.some((u) => u.trabajo === g.trabajo && !g.us.includes(u) && tramo.includes(asignado.get(u.id)))) continue;
      salida.push(tramo);
    }
    return salida;
  }
  // Lo que cambia el coste total al poner el grupo en estos días.
  function delta(g, tramo) {
    let d = 0;
    for (let i = 0; i < tramo.length; i++) {
      const antes = enDia(tramo[i]);
      const despues = costeDia(tramo[i], [...antes, g.us[i]]);
      if (!despues) return null;
      d += despues.coste - costeDia(tramo[i], antes).coste + COSTE.retraso * indice.get(tramo[i]);
    }
    return d;
  }
  function colocar(g) {
    let mejor = null;
    for (const tramo of colocaciones(g)) {
      const d = delta(g, tramo);
      if (d !== null && (!mejor || d < mejor.d - 1e-9)) mejor = { d, tramo };
    }
    if (mejor) g.us.forEach((u, i) => asignado.set(u.id, mejor.tramo[i]));
    return Boolean(mejor);
  }

  // Primero lo más urgente (el permiso que antes acaba), y de lo igual, lo
  // que menos días tiene para elegir.
  grupos.sort((a, b) => (a.trabajo.hasta < b.trabajo.hasta ? -1 : a.trabajo.hasta > b.trabajo.hasta ? 1 : a.us[0].dias.length - b.us[0].dias.length || (a.us[0].id < b.us[0].id ? -1 : 1)));
  for (const g of grupos) colocar(g);
  // Y luego se mejora: cada grupo se quita y se vuelve a poner donde menos
  // cuesta, ahora que se sabe dónde están los demás (así se juntan en un
  // día los que quedaron sueltos). Nunca empeora: su sitio de antes sigue ahí.
  for (let vuelta = 0; vuelta < 4; vuelta++) {
    let cambios = 0;
    for (const g of grupos) {
      const antes = g.us.map((u) => asignado.get(u.id)).join();
      g.us.forEach((u) => asignado.delete(u.id));
      colocar(g);
      if (g.us.map((u) => asignado.get(u.id)).join() !== antes) cambios++;
    }
    if (!cambios) break;
  }

  for (const g of grupos) {
    if (asignado.has(g.us[0].id)) continue;
    // Sin sitio: ¿por el tiempo, o por la distancia? Si saliendo cuando
    // hiciera falta y sin límite de jornada hay hueco, es por lejos.
    const solo = g.us[0].dias.some((c) => recorrer([g.us[0]], c, base, Infinity, c === g.us[0].hoy ? g.us[0].horaAhora + 1 : -24));
    const lejos = solo && !g.us[0].dias.some((c) => recorrer([g.us[0]], c, base, jornadaMax, salidaDe(g.us[0], c)));
    const ya = sinSitio.find((x) => x.trabajo === g.trabajo);
    if (ya) ya.jornadas += g.us.length;
    else sinSitio.push({ trabajo: g.trabajo, jornadas: g.us.length, porQue: g.us[0].fijado ? 'fijado-no-cabe' : lejos ? 'lejos' : 'tiempo' });
  }

  // Las jornadas de cada trabajo se numeran por fecha.
  const numero = new Map();
  for (const t of new Set(unidades.map((u) => u.trabajo))) {
    unidades
      .filter((u) => u.trabajo === t && asignado.has(u.id))
      .sort((a, b) => (asignado.get(a.id) < asignado.get(b.id) ? -1 : 1))
      .forEach((u, i) => numero.set(u.id, i + 1));
  }
  const dias = [...new Set(asignado.values())].sort().map((clave) => {
    const r = costeDia(clave, enDia(clave));
    return {
      clave,
      provisional: r.paradas.some((x) => x.estado === 'sin-prevision'),
      salida: r.salida,
      vuelta: r.vuelta,
      // Lo que dura la jornada (desde la salida de la oficina o el primer montaje).
      jornada: r.vuelta - r.empieza,
      conduccion: r.conduccion,
      km: r.km,
      paradas: r.paradas.map((x) => ({
        trabajo: x.u.trabajo,
        jornada: numero.get(x.u.id),
        de: x.u.trabajo.jornadas,
        inicio: x.inicio,
        fin: x.fin,
        ms: x.ms,
        msHora: x.msHora,
        horasTocadas: x.horasTocadas,
        estado: x.estado,
        fijado: Boolean(x.u.fijado),
        motivos: x.motivos,
        // En fotogrametría, el sol más bajo del vuelo (grados).
        sol: x.sol,
        viaje: x.viaje,
        km: x.km,
      })),
    };
  });
  const conduccion = dias.reduce((s, d) => s + d.conduccion, 0);
  return { dias, sinSitio, conduccion, km: dias.reduce((s, d) => s + d.km, 0), conduccionMedia: dias.length ? conduccion / dias.length : 0 };
}

const hhmm = (h) => `${String(Math.floor(h + 1e-9)).padStart(2, '0')}:${String(Math.round((h - Math.floor(h + 1e-9)) * 60)).padStart(2, '0')}`;
/** Una hora local con decimales en «09:45» (redondeada a 5 minutos). */
export const horaReloj = (h) => hhmm(Math.round(h * 12) / 12);

/**
 * Los vuelos planificados de la agenda: uno por parada con previsión. Los
 * vuelos planificados van por horas enteras: el plan tapa todas las horas
 * que toca el vuelo (así el aviso las mira todas) y la nota dice la hora justa.
 */
export function planesDeAgenda(agenda) {
  return agenda.dias.flatMap((d) =>
    d.paradas
      .filter((x) => x.ms !== null)
      .map((x) => ({
        trabajo: x.trabajo,
        ms: x.msHora,
        horas: Math.min(8, x.horasTocadas),
        nota: `${x.trabajo.nombre}${x.de > 1 ? ` · jornada ${x.jornada} de ${x.de}` : ''} · de ${horaReloj(x.inicio)} a ${horaReloj(x.fin)}`,
      })),
  );
}

// ---------- Para contarla: texto, calendario y mapa ----------

/** «1 h 35», «40 min» (redondeado a 5 minutos). */
export function duracionTexto(h) {
  const m = Math.round((h * 60) / 5) * 5;
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60}` : ''}`;
}
const fmtDia = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const fechaCorta = (clave) => fmtDia.format(new Date(`${clave}T12:00:00Z`));
const ESTADO_TEXTO = { ok: 'buen tiempo', precaucion: 'con precaución', no: 'ya no se puede volar', 'sin-prevision': 'aún sin previsión' };

/**
 * El instante de una hora local de un día de la agenda, sacado de una parada
 * con previsión (la previsión da el instante de cada hora local). Sin
 * ninguna (día provisional), null.
 */
export function msDeHora(dia, hora) {
  const x = dia.paradas.find((p) => p.ms !== null);
  return x ? x.ms - (x.inicio - hora) * 3600000 : null;
}

/**
 * La agenda en texto, para mandarla por WhatsApp a quien va contigo.
 * @param {{dias: object[], sinSitio: object[], conduccion: number}} ag  organizarAgenda()
 * @param {{base: object|null, desde: string, hasta: string}} ajustes
 */
export function textoAgenda(ag, ajustes) {
  const { base } = ajustesAgenda(ajustes);
  const lineas = [`Agenda de trabajos · ${fechaCorta(ajustes.desde)} – ${fechaCorta(ajustes.hasta)}${base?.nombre ? ` · desde ${base.nombre}` : ''}`];
  for (const d of ag.dias) {
    const coche = d.conduccion ? `, ${duracionTexto(d.conduccion)} de coche` : '';
    lineas.push('', `${fechaCorta(d.clave)}${d.provisional ? ' (provisional)' : ''}: ${base ? `salir ${horaReloj(d.salida)}, volver ${horaReloj(d.vuelta)}` : `de ${horaReloj(d.paradas[0].inicio)} a ${horaReloj(d.paradas.at(-1).fin)}`}${coche}`);
    for (const x of d.paradas) {
      const sitio = x.trabajo.lugar.nombre ? ` (${x.trabajo.lugar.nombre})` : '';
      const jornada = x.de > 1 ? `, jornada ${x.jornada} de ${x.de}` : '';
      const motivos = x.estado === 'precaucion' && x.motivos.length ? `: ${x.motivos.join(', ').toLowerCase()}` : '';
      lineas.push(`· ${horaReloj(x.inicio)}–${horaReloj(x.fin)} ${x.trabajo.nombre}${sitio}${jornada} — ${ESTADO_TEXTO[x.estado]}${motivos}`);
    }
  }
  if (ag.sinSitio.length) lineas.push('', `Sin sitio: ${ag.sinSitio.map((x) => x.trabajo.nombre).join(', ')}.`);
  return lineas.join('\n');
}

/**
 * La agenda al calendario: un evento por día, de la salida a la vuelta, con
 * los vuelos en la descripción. Los días provisionales no van (aún no se
 * sabe a qué hora). Recordatorio la víspera, como los vuelos planificados.
 */
export function icsAgenda(ag, ajustes, ahora = Date.now()) {
  const { base } = ajustesAgenda(ajustes);
  const eventos = ag.dias
    .filter((d) => !d.provisional && msDeHora(d, 0) !== null)
    .flatMap((d) => {
      const inicio = msDeHora(d, base ? d.salida : d.paradas[0].inicio - MONTAJE);
      const fin = msDeHora(d, d.vuelta);
      const sitios = [...new Set(d.paradas.map((x) => x.trabajo.lugar.nombre || x.trabajo.nombre))];
      const detalle = d.paradas.map((x) => `${horaReloj(x.inicio)}–${horaReloj(x.fin)} ${x.trabajo.nombre}${x.trabajo.lugar.nombre ? ` (${x.trabajo.lugar.nombre})` : ''} — ${ESTADO_TEXTO[x.estado]}`);
      const primera = d.paradas[0].trabajo.lugar;
      return [
        'BEGIN:VEVENT',
        `UID:agenda-${d.clave}-${d.paradas.map((x) => x.trabajo.id).join('-')}@drone-forecast`,
        `DTSTAMP:${fechaIcs(ahora)}`,
        `DTSTART:${fechaIcs(inicio)}`,
        `DTEND:${fechaIcs(fin)}`,
        `SUMMARY:${escIcs(`Trabajo con dron · ${sitios.join(' + ')}`)}`,
        `LOCATION:${escIcs(sitios.join(', '))}`,
        `GEO:${primera.lat.toFixed(6)};${primera.lon.toFixed(6)}`,
        `DESCRIPTION:${escIcs([...detalle, d.conduccion ? `${duracionTexto(d.conduccion)} de coche.` : '', 'Mira la previsión otra vez en Drone Forecast antes de salir.'].filter(Boolean).join('\n'))}`,
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `DESCRIPTION:${escIcs('Mira la previsión del trabajo de mañana')}`,
        'TRIGGER:-PT18H',
        'END:VALARM',
        'END:VEVENT',
      ];
    });
  if (!eventos.length) return null;
  const lineas = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Drone Forecast//Agenda de trabajos//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', ...eventos, 'END:VCALENDAR'];
  return `${lineas.map(doblar).join('\r\n')}\r\n`;
}

/** Los puntos del recorrido de un día, para el mapa: base, paradas y base. */
export function recorridoDia(dia, ajustes) {
  const { base } = ajustesAgenda(ajustes);
  const paradas = dia.paradas.map((x) => ({ lat: x.trabajo.lugar.lat, lon: x.trabajo.lugar.lon }));
  return base ? [{ lat: base.lat, lon: base.lon }, ...paradas, { lat: base.lat, lon: base.lon }] : paradas;
}

/**
 * Fija (o suelta) los días que la agenda da hoy a un trabajo: los ajustes
 * nuevos. Fijar guarda todas sus jornadas en la agenda; soltar las quita.
 */
export function fijarTrabajo(ajustes, ag, trabajoId, fijar) {
  const a = ajustesAgenda(ajustes);
  const fijados = { ...a.fijados };
  if (fijar) {
    const dias = ag.dias.filter((d) => d.paradas.some((x) => x.trabajo.id === trabajoId)).map((d) => d.clave);
    if (dias.length) fijados[trabajoId] = dias;
  } else delete fijados[trabajoId];
  return { ...a, fijados };
}
