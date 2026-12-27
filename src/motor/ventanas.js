// La mejor ventana de un día: el tramo seguido más largo de horas en verde.
// Si no hay ninguna, el más largo en ámbar (se avisa de que es con precaución).
// A igual duración gana la que empieza antes.

// La hora en curso cuenta mientras le queden al menos 20 min: lo que tarda
// montar, calibrar y despegar (o equiparse y arrancar la moto). A las 12:55,
// «ventana 12:00-13:00» es una ventana que ya no se puede usar.
const QUEDA_MINIMO = 20 * 60000;
export const aunSirve = (ahora) => (h) => h.ms + 3600000 - QUEDA_MINIMO > ahora;

// Por encima de 45° la sombra ya es más corta que el objeto, y con el gran
// angular de mapeo el reflejo del sol empieza a entrar en la foto (48° con la
// M3E): más alto ya no mejora nada.
export const SOL_SOBRA = 45;

/**
 * De varios tramos posibles del mismo día, el mejor: el que tiene menos avisos
 * en ámbar; en fotogrametría, a igualdad, el de sol más alto (sombras más
 * cortas). Si empatan, el primero.
 * @param {Array<Array<{factores?: object[], solElev?: number}>>} lista  en orden de hora
 */
export function mejorTramo(lista) {
  const avisos = (t) => t.reduce((s, h) => s + (h.factores ?? []).filter((f) => f.estado === 'precaucion' || f.estado === 'no').length, 0);
  const sol = (t) => (t[0].factores?.some((f) => f.id === 'luz-foto') ? Math.min(SOL_SOBRA, ...t.map((h) => (Number.isFinite(h.solElev) ? h.solElev : 0))) : 0);
  let mejor = null;
  for (const t of lista) {
    const x = { t, avisos: avisos(t), sol: sol(t) };
    if (!mejor || x.avisos < mejor.avisos || (x.avisos === mejor.avisos && x.sol > mejor.sol + 0.01)) mejor = x;
  }
  return mejor?.t ?? null;
}

function tramos(horas, aceptable) {
  const salida = [];
  let actual = null;
  for (const h of horas) {
    if (aceptable(h)) {
      if (actual && h.ms - actual.ultima <= 3600000) {
        actual.ultima = h.ms;
        actual.horas++;
      } else {
        actual = { inicio: h.ms, ultima: h.ms, horas: 1 };
        salida.push(actual);
      }
    } else actual = null;
  }
  return salida;
}

function masLarga(lista) {
  let mejor = null;
  for (const t of lista) if (!mejor || t.horas > mejor.horas) mejor = t;
  return mejor;
}

const conLuz = (h) => !h.factores?.some((f) => f.id === 'luz' && f.estado !== 'ok');

/**
 * @param {Array<{ms: number, estado: string, factores?: object[]}>} horas
 * @param {{deDia?: boolean}} [op]  deDia (moto): la ventana en ámbar, mejor de
 *   día. En moto la noche es ámbar, no rojo, y si no, un día de lluvia tendría
 *   de «mejor ventana» las 24 h, con la madrugada incluida.
 */
export function mejorVentana(horas, { deDia = false } = {}) {
  const verde = masLarga(tramos(horas, (h) => h.estado === 'ok'));
  if (verde) return { inicio: verde.inicio, fin: verde.ultima + 3600000, horas: verde.horas, estado: 'ok' };
  const ambarDeDia = deDia ? masLarga(tramos(horas, (h) => (h.estado === 'ok' || h.estado === 'precaucion') && conLuz(h))) : null;
  const ambar = ambarDeDia ?? masLarga(tramos(horas, (h) => h.estado === 'ok' || h.estado === 'precaucion'));
  if (ambar) return { inicio: ambar.inicio, fin: ambar.ultima + 3600000, horas: ambar.horas, estado: 'precaucion' };
  return null;
}

/**
 * La próxima ventana a partir de hoy: la primera VERDE de los días que vienen
 * (la de hoy ya cuenta solo desde la hora en curso); si en toda la previsión
 * no hay ninguna verde, la primera en ámbar. null si no hay nada volable.
 * @param {Array<{clave: string, ventana: object|null}>} dias  construirPrevision().dias
 */
export function proximaVentana(dias) {
  for (const estado of ['ok', 'precaucion']) {
    const k = dias.findIndex((d) => d.ventana?.estado === estado);
    if (k >= 0) return { k, clave: dias[k].clave, ventana: dias[k].ventana };
  }
  return null;
}

const GRADO = { ok: 0, precaucion: 1, no: 2 };
// Una jornada: más allá, saber cuándo cambia ya no decide si se despega ahora
// (para eso están las ventanas de cada día).
const HASTA_MAXIMO = 12 * 3600000;

/**
 * Hasta cuándo sigue como ahora: la primera hora que viene que empeora, y los
 * factores que la estropean. null si ya está en rojo, si no empeora en las
 * próximas 12 h o si antes falta algún dato (no se promete lo que no se sabe).
 * @param {Array<{ms: number, estado: string, factores: object[]}>} horas  en orden
 * @param {{ms: number, estado: string}|null} actual
 * @returns {{ms: number, estado: string, factores: object[]}|null}
 */
export function hastaCuando(horas, actual) {
  if (!actual || !(GRADO[actual.estado] < GRADO.no)) return null;
  let previa = actual.ms;
  for (const h of horas) {
    if (h.ms <= actual.ms) continue;
    if (h.ms - previa > 3600000 || h.ms - actual.ms > HASTA_MAXIMO || !(h.estado in GRADO)) return null;
    if (GRADO[h.estado] > GRADO[actual.estado]) return { ms: h.ms, estado: h.estado, factores: h.factores.filter((f) => f.estado === h.estado) };
    previa = h.ms;
  }
  return null;
}

// La palabra corta de cada factor para la tarjeta del día (cabe en la
// tarjeta a 320 px: ninguna palabra más larga que «visibilidad»).
const CORTO = {
  viento: 'viento',
  rachas: 'rachas',
  lluvia: 'lluvia',
  tormenta: 'tormenta',
  hielo: 'hielo',
  asfalto: 'hielo',
  frio: 'frío',
  calor: 'calor',
  lateral: 'costado',
  'sol-cara': 'sol de cara',
  visibilidad: 'visibilidad',
  techo: 'nubes bajas', // en dos líneas
  satelites: 'satélites',
  turbulencia: 'aire revuelto',
  consenso: 'dudas',
  escenarios: 'viento',
  luz: 'noche',
};

/**
 * Por qué un día no tiene ventana: el factor en rojo que más horas tumba.
 * Cuenta solo las horas con luz (o con vuelo nocturno permitido): de noche
 * siempre está la luz en rojo y taparía lo que de verdad estropea el día.
 * Si no queda ninguna hora con luz, la razón es «noche».
 * @param {Array<{temp?: number, factores: Array<{id: string, nombre: string, estado: string}>}>} horas
 * @returns {string|null}  la palabra, o null si no hay horas o nada en rojo
 */
export function porQueNo(horas) {
  if (!horas.length) return null;
  const conLuz = horas.filter((h) => !h.factores.some((f) => f.id === 'luz' && f.estado === 'no'));
  if (!conLuz.length) return CORTO.luz;
  const cuenta = new Map();
  for (const h of conLuz)
    for (const f of h.factores) {
      if (f.estado !== 'no') continue;
      const palabra = f.id === 'temperatura' ? (h.temp < 15 ? 'frío' : 'calor') : (CORTO[f.id] ?? f.nombre.toLowerCase());
      cuenta.set(palabra, (cuenta.get(palabra) ?? 0) + 1);
    }
  let mejor = null;
  for (const [palabra, n] of cuenta) if (!mejor || n > mejor[1]) mejor = [palabra, n];
  return mejor?.[0] ?? null;
}
