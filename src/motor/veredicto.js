// El semáforo de UNA hora: los factores de siempre más los de la misión.

import { escalonMax, escalonMin, factor, peor } from './factores.js';
import { NOMBRES_MODELO } from './meteo.js';
import { fmtViento, puntoCardinal } from './unidades.js';

import { ENGELANTE, HUMEDAD_VISIBLE, NIEBLA, NIEVE, TORMENTA } from './codigos.js';
import { evaluarHoraMoto } from './moto.js';
import { NOMBRE_CONJUNTO, probabilidadViento } from './conjunto.js';
import { SE_QUEDA_CORTO } from './metar.js';

// Los dos umbrales del viento: hasta «comodo» es verde, hasta «limite»
// ámbar. Los usa el factor y el perfil de viento, para que digan lo mismo.
export function umbralesViento({ dron, ajustes, mision }) {
  const fraccion = mision.fraccionViento ?? ajustes.margenViento / 100;
  return { comodo: dron.maxViento * fraccion, limite: dron.maxViento };
}

function fViento(h, ctx) {
  const { dron, ajustes } = ctx;
  const { comodo, limite } = umbralesViento(ctx);
  // Sin dato de viento no se puede decir que se puede volar: ámbar, nunca verde.
  if (!Number.isFinite(h.vientoAlt))
    return factor('viento', `Viento a ${ajustes.altitud} m`, 'precaucion', '—', 'Sin dato de viento: mira tú el viento antes de despegar');
  const estado = escalonMax(h.vientoAlt, comodo, limite);
  const dir = puntoCardinal(h.dirAlt);
  return factor(
    'viento',
    `Viento a ${ajustes.altitud} m`,
    estado,
    `${fmtViento(h.vientoAlt, ajustes.unidades)}${dir ? ` ${dir}` : ''}`,
    `Cómodo hasta ${fmtViento(comodo, ajustes.unidades)} · límite del dron ${fmtViento(limite, ajustes.unidades)}${h.estimado ? ' · estimado' : ''}${
      h.relieve > 1.01 ? ` · +${Math.round((h.relieve - 1) * 100)} % por el relieve (estás en alto)` : ''
    }${textoMezcla(h.mezcla, ajustes.unidades)}`,
  );
}

// De dónde sale el viento: la media de los modelos, y lo que decía el
// principal si se aparta (medio metro por segundo o más).
function textoMezcla(m, u) {
  if (!m) return '';
  const como = m.recortada ? `media de ${m.n} modelos sin el más alto ni el más bajo` : `media de ${m.n} modelos`;
  const aparte = Number.isFinite(m.principal10) && Math.abs(m.principal10 - m.valor) >= 0.5 ? `; el principal solo daba ${fmtViento(m.principal10, u)}` : '';
  const fino = m.fino ? ', con más peso a Météo-France, el que más acierta aquí' : '';
  return ` · a 10 m, ${fmtViento(m.valor, u)} (${como}${fino}, y un 10 % más porque suelen quedarse cortos${aparte})`;
}

// El rojo sale de la previsión principal o de la mezcla de modelos: si una de
// las dos dice que las rachas pasan el límite del dron, no se vuela. Si solo
// un modelo las ve así, ámbar: no se esconde, pero tampoco se da por hecho.
function fRachas(h, ctx) {
  const { dron, ajustes } = ctx;
  let estado = escalonMax(h.rachaAlt, dron.maxViento * 0.8, dron.maxViento);
  let detalle = `Estimadas en altura a partir de la racha a 10 m${h.rachaDeMezcla ? ' (media de los modelos: más que la previsión principal)' : ''}`;
  const m = h.rachaModelos;
  if (m && Number.isFinite(m.valor) && m.valor > dron.maxViento && estado !== 'no') {
    estado = 'precaucion';
    detalle = `${NOMBRES_MODELO[m.modelo] ?? m.modelo} ve rachas de ${fmtViento(m.valor, ajustes.unidades)}, por encima del límite de tu dron`;
  }
  // Como el viento: sin dato, ámbar, nunca verde.
  if (estado === 'sin-dato') return factor('rachas', 'Rachas', 'precaucion', '—', 'Sin dato de rachas: mira tú el viento antes de despegar');
  return factor('rachas', 'Rachas', estado, fmtViento(h.rachaAlt, ajustes.unidades), detalle);
}

// Tormenta posible aunque el modelo no la pinte (CAPE y índice de elevación,
// lo que miran Windy o Meteoblue para las tormentas de tarde). Umbrales del
// NOAA SPC: CAPE > 1000 J/kg es inestabilidad moderada; índice de
// elevación ≤ −2, aire inestable. Ámbar, no rojo: indica que PUEDEN
// formarse, no que vaya a haber; el rojo lo pone la tormenta prevista.
function fTormenta(h) {
  if (!Number.isFinite(h.cape)) return null;
  if (TORMENTA.has(h.codigo)) return null; // ya la pone en rojo fLluvia
  const li = Number.isFinite(h.li) ? h.li : null;
  // El valor en palabras; las cifras (CAPE, índice) van en el detalle.
  const datos = `CAPE ${Math.round(h.cape)} J/kg${li !== null ? ` · índice ${li.toFixed(1)}` : ''}`;
  if (h.cape >= 1000 && (li === null || li <= -2))
    return factor('tormenta', 'Tormentas', 'precaucion', 'Posibles', `Aire muy inestable (${datos}): pueden formarse de repente. Mira el cielo y ten un plan para aterrizar rápido`);
  if (h.cape >= 300 && li !== null && li <= 0 && (h.probLluvia ?? 0) >= 30)
    return factor('tormenta', 'Tormentas', 'precaucion', 'Algún chubasco', `Aire inestable y chubascos posibles (${datos}): puede caer alguno tormentoso`);
  return factor('tormenta', 'Tormentas', 'ok', 'Aire estable', datos);
}

const giro = (a, b) => {
  const d = Math.abs(((a - b) % 360) + 360) % 360;
  return d > 180 ? 360 - d : d;
};

// Turbulencia: lo que no dice el viento medio. Factor de racha (racha ÷
// viento a 10 m): sobre tierra lo normal es 1,3-1,5 (OMM, Guía de
// instrumentos, 8.ª ed.); desde 1,7 con rachas de 7 m/s o más el aire va
// a golpes. Y cizalladura: el viento que gira 60° o más entre el suelo y
// los 120 m, o que aumenta 6 m/s o más, sacude el dron al subir.
function fTurbulencia(h, ctx) {
  const v10 = h.niveles?.[10];
  if (!Number.isFinite(v10) || !Number.isFinite(h.racha10)) return null;
  const avisos = [];
  const fr = v10 >= 3 ? h.racha10 / v10 : null;
  if (fr !== null && fr >= 1.7 && h.racha10 >= 7) avisos.push(`viento racheado (rachas ${fr.toFixed(1)} veces el viento medio)`);
  if (ctx.ajustes.altitud >= 60 && Number.isFinite(h.dir10) && Number.isFinite(h.dir120) && Number.isFinite(h.vientoAlt) && h.vientoAlt >= 5 && giro(h.dir10, h.dir120) >= 60)
    avisos.push(`el viento gira ${Math.round(giro(h.dir10, h.dir120))}° entre el suelo y 120 m`);
  if (Number.isFinite(h.vientoAlt) && h.vientoAlt - v10 >= 6) avisos.push(`a tu altura sopla ${fmtViento(h.vientoAlt - v10, ctx.ajustes.unidades)} más que en el suelo`);
  if (!avisos.length) return factor('turbulencia', 'Turbulencia', 'ok', 'Sin señales', 'Viento regular y sin cambios bruscos con la altura');
  return factor('turbulencia', 'Turbulencia', 'precaucion', avisos.length === 1 ? 'Posible' : 'Probable', `${avisos.join('; ').replace(/^./, (c) => c.toUpperCase())}. Despega y prueba a poca altura antes de subir`);
}

function fLluvia(h, ctx) {
  if (TORMENTA.has(h.codigo)) return factor('lluvia', 'Lluvia', 'no', 'Tormenta', 'Rayos y rachas: no se vuela');
  const ip = Boolean(ctx.dron.ip);
  const prob = Number.isFinite(h.probLluvia) ? h.probLluvia : null;
  const mm = Number.isFinite(h.lluvia) ? h.lluvia : null;
  if (prob === null && mm === null) return factor('lluvia', 'Lluvia', 'precaucion', '—', 'Sin dato de lluvia: mira el cielo antes de despegar');
  let estado = 'ok';
  if ((mm ?? 0) > 0.3 || (prob ?? 0) >= 70 || NIEVE.has(h.codigo)) estado = ip ? 'precaucion' : 'no';
  else if ((mm ?? 0) > 0 || (prob ?? 0) >= 30) estado = 'precaucion';
  return factor(
    'lluvia',
    'Lluvia',
    estado,
    `${prob ?? '—'}% · ${(mm ?? 0).toFixed(1)} mm`,
    ip ? `Tu dron es ${ctx.dron.ip}: aguanta lluvia ligera` : 'Tu dron no está protegido contra el agua',
  );
}

function fTemperatura(h, ctx) {
  const { tempMin, tempMax } = ctx.dron;
  const t = h.temp;
  if (!Number.isFinite(t)) return factor('temperatura', 'Temperatura', 'sin-dato', '—');
  let estado = 'ok';
  let detalle = `Rango del dron: ${tempMin} a ${tempMax} °C`;
  if (t < tempMin || t > tempMax) estado = 'no';
  else if (t < 5 || t > tempMax - 5) {
    estado = 'precaucion';
    detalle = t < 5 ? 'Frío: calienta las baterías antes de despegar' : 'Calor: vigila la temperatura de las baterías';
  }
  return factor('temperatura', 'Temperatura', estado, `${Math.round(t)} °C`, detalle);
}

// Hielo en las hélices (como «icing» en Aloft o UAV Forecast). El hielo se
// forma con humedad visible y temperatura entre 0 y −20 °C (FAA, Aviation
// Weather Handbook, FAA-H-8083-28, cap. 18); se avisa ya desde +3 °C
// porque a la altura de vuelo hace algo más de frío (−0,65 °C cada 100 m) y
// la pala, al girar, se enfría por evaporación. Por debajo de −20 °C el agua
// ya está congelada y no se pega. Un poco de hielo en las palas basta para
// que pierdan sustentación. Solo sale cuando hay frío: con calor, no estorba.
function fHielo(h, ctx) {
  if (!Number.isFinite(h.temp)) return null;
  const t = h.temp - 0.0065 * ctx.ajustes.altitud;
  if (t > 3 || t < -20) return null;
  const valor = `${Math.round(t)} °C`;
  if (ENGELANTE.has(h.codigo)) return factor('hielo', 'Hielo en hélices', 'no', valor, 'Lluvia o llovizna engelante: el hielo se forma seguro');
  const saturado = Number.isFinite(h.td) && h.temp - h.td <= 1;
  const enNube = Number.isFinite(h.techo) && (Number.isFinite(h.nubesBajas) ? h.nubesBajas : (h.nubes ?? 0)) >= 50 && h.techo <= ctx.ajustes.altitud;
  if (HUMEDAD_VISIBLE.has(h.codigo) || saturado || enNube)
    return factor(
      'hielo',
      'Hielo en hélices',
      'precaucion',
      valor,
      `Frío con ${enNube ? 'nubes a tu altura' : saturado ? 'el aire saturado' : 'humedad visible'}: puede formarse hielo en las palas. Mira las hélices antes y después de cada vuelo`,
    );
  return factor('hielo', 'Hielo en hélices', 'ok', valor, 'Hace frío pero el aire está seco: sin riesgo de hielo');
}

// Niebla que se puede formar aunque el modelo no la pinte: la de radiación
// nace con el aire casi saturado (rocío a 1 °C o menos), viento flojo (hasta
// 2 m/s) y sin sol (noche, amanecer). Ámbar: avisa, no la da por hecha.
function nieblaPosible(h) {
  return Number.isFinite(h.temp) && Number.isFinite(h.td) && h.temp - h.td <= 1 && Number.isFinite(h.niveles?.[10]) && h.niveles[10] <= 2 && Number.isFinite(h.solElev) && h.solElev < 5;
}

function fVisibilidad(h) {
  if (NIEBLA.has(h.codigo)) return factor('visibilidad', 'Visibilidad', 'no', 'Niebla', 'Sin contacto visual no se vuela');
  const km = Number.isFinite(h.visibilidad) ? h.visibilidad / 1000 : null;
  let estado = escalonMin(km, 5, 1.5);
  let detalle = 'Hace falta ver el dron (vuelo en VLOS)';
  if (nieblaPosible(h) && (estado === 'ok' || estado === 'sin-dato')) {
    estado = 'precaucion';
    detalle = 'Aire saturado, sin viento y sin sol: puede formarse niebla de repente';
  }
  return factor('visibilidad', 'Visibilidad', estado, km === null ? '—' : km >= 10 ? '> 10 km' : `${km.toFixed(1)} km`, detalle);
}

// Con el dato de nubes BAJAS se juzga con ellas: un cielo cubierto de cirros
// no tapa el dron. Sin él, con la nubosidad total (más prudente).
function fTecho(h, ctx) {
  const cob = Number.isFinite(h.nubesBajas) ? h.nubesBajas : h.nubes;
  if (!Number.isFinite(h.techo) || !Number.isFinite(cob))
    return factor('techo', 'Base de nubes', 'sin-dato', '—');
  if (cob < 30) return factor('techo', 'Base de nubes', 'ok', 'Sin techo bajo', Number.isFinite(h.nubesBajas) ? `Nubes bajas: ${Math.round(h.nubesBajas)} %` : 'Pocas nubes');
  const margen = h.techo - ctx.ajustes.altitud;
  return factor(
    'techo',
    'Base de nubes',
    margen < 30 ? 'no' : margen < 150 ? 'precaucion' : 'ok',
    `≈ ${Math.round(h.techo / 10) * 10} m`,
    'Estimada a partir de temperatura y punto de rocío',
  );
}

function fKp(h, ctx) {
  const max = ctx.ajustes.maxKp;
  return factor(
    'kp',
    'Índice Kp',
    escalonMax(h.kp, max, max + 1),
    Number.isFinite(h.kp) ? h.kp.toFixed(1) : '—',
    Number.isFinite(h.kp)
      ? 'Actividad geomagnética: con Kp alto el GPS y la brújula fallan más'
      : 'NOAA solo predice unos 3 días',
  );
}

function fSatelites(h, ctx) {
  const min = ctx.ajustes.minSats;
  const total = h.sats?.total;
  const detalle = h.sats
    ? Object.entries(h.sats.porConstelacion)
        .map(([c, n]) => `${c} ${n}`)
        .join(' · ')
    : 'Sin órbitas descargadas';
  return factor('satelites', 'Satélites (>10°)', escalonMin(total, min, Math.ceil(min * 0.67)), total ?? '—', detalle);
}

function fLuz(h, ctx) {
  const permitido = ctx.ajustes.permitirNoche || ctx.mision.nocturna;
  // A media hora. Si no se puede volar de noche, también al final: la última
  // hora de la tarde podía llevar dentro hasta 29 min de noche. −6° es el fin
  // del crepúsculo civil, cuando empieza la noche.
  const e = permitido || !Number.isFinite(h.solFin) ? h.solElev : Math.min(h.solElev, h.solFin);
  if (e >= -0.833) return factor('luz', 'Luz', 'ok', e >= 6 ? 'De día' : 'Hora dorada', '');
  if (e >= -6) return factor('luz', 'Luz', 'precaucion', 'Crepúsculo', h.solElev >= -0.833 ? 'El sol se pone antes de que acabe esta hora: aterriza a tiempo' : 'Poca luz: cuesta ver el dron');
  if (h.solElev >= -6) return factor('luz', 'Luz', 'no', 'Se hace de noche', 'Antes de que acabe esta hora ya es de noche, y no tienes permitido el vuelo nocturno');
  return factor(
    'luz',
    'Luz',
    permitido ? 'precaucion' : 'no',
    'Noche',
    permitido
      ? 'Vuelo nocturno: revisa los requisitos de tu categoría (luz, autorización)'
      : 'Activa «permitir vuelo nocturno» en Ajustes si vas a volar de noche',
  );
}

// Discrepan si la distancia entre el modelo más alto y el más bajo pasa de
// 4 m/s con 4 modelos (el criterio de siempre). Con más modelos esa
// distancia crece sola, sin que discrepen más: se escala con la constante d2
// del control estadístico de procesos (rango esperado de n valores en
// desviaciones típicas).
const D2 = { 2: 1.128, 3: 1.693, 4: 2.059, 5: 2.326, 6: 2.534, 7: 2.704, 8: 2.847 };
export function umbralDiscrepancia(modelos) {
  return (4 * (D2[Math.min(8, Math.max(2, modelos))] ?? D2[4])) / D2[4];
}

function fConsenso(h, ctx) {
  if (!Number.isFinite(h.dispersion) || !(h.modelos >= 2))
    return factor('consenso', 'Acuerdo entre modelos', 'sin-dato', '—');
  const discrepan = h.dispersion >= umbralDiscrepancia(h.modelos);
  return factor(
    'consenso',
    'Acuerdo entre modelos',
    discrepan ? 'precaucion' : 'ok',
    `±${fmtViento(h.dispersion / 2, ctx.ajustes.unidades)}`,
    `${h.modelos} modelos: ${discrepan ? 'discrepan en el viento, fíate menos' : 'coinciden en el viento'}${
      h.valores
        ? ` (a 10 m: ${Object.entries(h.valores)
            .map(([m, x]) => `${NOMBRES_MODELO[m] ?? m} ${fmtViento(x, ctx.ajustes.unidades)}`)
            .join(' · ')})`
        : ''
    }`,
  );
}

// Probabilidad de que el viento o las rachas pasen el límite del dron, según
// los escenarios del conjunto (conjunto.js). Bandas de AEMET para sus avisos
// probabilísticos (Meteoalerta): 40-70 % es probabilidad media y más de 70 %,
// alta. Media: ámbar aunque la previsión principal diga verde (uno de cada
// dos escenarios no te deja volar). Alta: rojo.
export const PROB_MEDIA = 0.4;
export const PROB_ALTA = 0.7;
function fEscenarios(h, ctx) {
  const r = probabilidadViento(h.escenarios, ctx.dron.maxViento);
  if (!r) return null;
  const u = ctx.ajustes.unidades;
  const pct = Math.round(r.p * 100);
  const estado = r.p >= PROB_ALTA ? 'no' : r.p >= PROB_MEDIA ? 'precaucion' : 'ok';
  // Lo que dice cada modelo: si discrepan entre ellos, se ve.
  const porModelo = r.modelos.map((m) => `${NOMBRE_CONJUNTO[m.modelo] ?? m.modelo} ${Math.round(m.p * 100)} % (${m.n})`).join(' · ');
  return factor(
    'escenarios',
    'Probabilidad de viento fuerte',
    estado,
    `${pct} %`,
    `Probabilidad de pasar el límite de tu dron (${fmtViento(ctx.dron.maxViento, u)}) en ${r.n} escenarios: ${porModelo}. Viento probable a ${ctx.ajustes.altitud} m: ${fmtViento(r.p10, u)}–${fmtViento(r.p90, u)}`,
  );
}

// Lo que mide el aeropuerto cercano (METAR) y cuánto corrige esta hora. Si
// mide bastante más de lo que daban los modelos (SE_QUEDA_CORTO), ámbar en
// las horas cercanas: los modelos se están quedando cortos y la corrección
// puede no bastar.
function fObservado(h, ctx) {
  const o = h.observado;
  if (!o) return null;
  const u = ctx.ajustes.unidades;
  const corto = o.diferencia >= SE_QUEDA_CORTO && o.frescura >= 0.5;
  const signo = o.ajuste >= 0 ? '+' : '−';
  return factor(
    'observado',
    `Medido en ${o.estacion.nombre}`,
    corto ? 'precaucion' : 'ok',
    `${fmtViento(o.viento, u)}${Number.isFinite(o.racha) ? ` (rachas ${fmtViento(o.racha, u)})` : ''}`,
    `${o.estacion.icao}, a ${Math.round(o.estacion.km)} km, hace ${o.edadMin} min: la previsión daba allí ${fmtViento(o.modelo10, u)}. ${
      corto ? 'Sopla bastante más de lo previsto: fíate menos de la previsión de las próximas horas. ' : ''
    }Esta hora va corregida ${signo}${fmtViento(Math.abs(o.ajuste), u)} a 10 m (${Math.round(o.peso * 100)} % de la diferencia)`,
  );
}

export function evaluarHora(h, ctx) {
  // Con la app en modo moto, el semáforo es otro (moto.js).
  if (ctx.ajustes.uso === 'moto') return evaluarHoraMoto(h, ctx);
  const factores = [
    fViento(h, ctx),
    fRachas(h, ctx),
    fTurbulencia(h, ctx),
    fLluvia(h, ctx),
    fTormenta(h),
    fTemperatura(h, ctx),
    fHielo(h, ctx),
    fVisibilidad(h),
    fTecho(h, ctx),
    fLuz(h, ctx),
    fKp(h, ctx),
    fSatelites(h, ctx),
    fConsenso(h, ctx),
    fEscenarios(h, ctx),
    fObservado(h, ctx),
    ...(ctx.mision.extra ? ctx.mision.extra(h, ctx) : []),
  ].filter(Boolean);
  return { factores, estado: peor(factores) };
}
