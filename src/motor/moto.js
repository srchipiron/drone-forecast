// El semáforo de UNA hora para ir en moto (modo moto de la app). Mismo
// esquema que el del dron (veredicto.js): cada factor ok / precaución / no y
// la hora vale lo que su peor factor. Aquí no hay altura de vuelo, Kp ni
// satélites; importan el viento lateral, el asfalto, el frío a tu velocidad
// y lo que te deja ver (y que te vean).

import { ENGELANTE, HUMEDAD_VISIBLE, NIEBLA, NIEVE, TORMENTA } from './codigos.js';
import { posicionSol } from './astro.js';
import { factor, peor } from './factores.js';
import { fmtViento, puntoCardinal } from './unidades.js';

const KMH = 3.6;

// Viento medio a 10 m. Escala Beaufort (la de AEMET): fuerza 6, «viento
// fuerte», empieza en 39 km/h (cuesta llevar la moto recta); fuerza 8,
// «temporal», en 62 km/h (cuesta hasta andar contra el viento).
export const VIENTO_PRECAUCION = 39 / KMH;
export const VIENTO_NO = 62 / KMH;
// Rachas: fuerza 7 de Beaufort empieza en 50 km/h (una racha lateral te
// mueve de carril). 70 km/h es el umbral de aviso amarillo por rachas de
// AEMET (Meteoalerta) en la mayor parte de las zonas de interior.
export const RACHA_PRECAUCION = 50 / KMH;
export const RACHA_NO = 70 / KMH;
// Lluvia por intensidad, como la clasifica AEMET: moderada desde 2 mm/h,
// fuerte desde 15 mm/h (se acumula agua en la calzada: aquaplaning).
export const LLUVIA_MODERADA = 2;
export const LLUVIA_FUERTE = 15;
// Con el aire a 3 °C o menos, el asfalto puede estar bajo cero en sombras y
// puentes: la DGT avisa de placas de hielo desde esa temperatura.
export const HIELO_AIRE = 3;
// Con la equipación puesta el cuerpo se calienta rápido: 35 °C es el umbral
// de aviso amarillo por calor de AEMET en buena parte del interior.
export const CALOR = 35;
// Tras una helada, el asfalto en sombra (umbrías, puentes, trincheras) sigue
// helado horas después de que el aire pase de 0 °C: la DGT avisa de placas
// «a primeras horas» tras noches de helada. Se cuentan 6 h desde la última
// hora bajo cero: lo que tarda el sol de invierno en calentar las sombras.
export const HELADA_RESIDUAL_H = 6;
// Niebla de irradiación (la de los valles al amanecer): se forma con el aire
// casi saturado (temperatura y punto de rocío a 1 °C o menos) y viento flojo
// (menos de 3 m/s), de noche o con el sol aún bajo. Regla clásica de
// predicción; el modelo, con celdas de varios km, la suele pasar por alto.
export const NIEBLA_DIFERENCIA = 1;
export const NIEBLA_VIENTO = 3;
export const NIEBLA_SOL = 10;
// Asfalto mojado tras la lluvia: con sol se seca en un par de horas; de
// noche, con frío o con el aire húmedo apenas evapora (la evaporación va con
// la radiación, la sequedad del aire y el viento). Con 1 mm o más en las 6 h
// previas y alguna de esas, sigue mojado.
export const SECADO_MM = 1;
export const SECADO_FRIO = 10;
// Sol de cara: con el sol a menos de 15° del horizonte y a menos de 25° de tu
// rumbo, deslumbra (la visera y el parasol no lo tapan). La DGT lo señala
// como causa de accidentes al amanecer y al atardecer.
export const SOL_BAJO = 15;
export const SOL_RUMBO = 25;

/**
 * Sensación térmica con el viento de la marcha: la fórmula de Environment
 * Canada (índice de enfriamiento por viento, la que usa también AEMET).
 * Vale con 10 °C o menos y más de 4,8 km/h; si no, la temperatura tal cual.
 * @param {number} t  °C
 * @param {number} kmh  velocidad del aire contra el cuerpo
 */
export function sensacionTermica(t, kmh) {
  if (!Number.isFinite(t) || !Number.isFinite(kmh)) return null;
  if (t > 10 || kmh <= 4.8) return t;
  const v = kmh ** 0.16;
  return 13.12 + 0.6215 * t - 11.37 * v + 0.3965 * t * v;
}

const dir = (h) => (Number.isFinite(h.dir10) ? ` ${puntoCardinal(h.dir10)}` : '');

function fViento(h, ctx) {
  const v = h.viento10;
  if (!Number.isFinite(v)) return factor('viento', 'Viento', 'precaucion', '—', 'Sin dato de viento: míralo antes de salir');
  const estado = v >= VIENTO_NO ? 'no' : v >= VIENTO_PRECAUCION ? 'precaucion' : 'ok';
  const detalle =
    estado === 'no'
      ? 'Temporal: el viento lateral puede sacarte del carril. Mejor no salir'
      : estado === 'precaucion'
        ? 'Viento fuerte: agárrate sin tensión, ojo al salir de túneles, puentes y cortados, y a los camiones'
        : '';
  return factor('viento', 'Viento', estado, `${fmtViento(v, ctx.ajustes.unidades)}${dir(h)}`, detalle);
}

function fRachas(h, ctx) {
  const r = h.racha10;
  if (!Number.isFinite(r)) return factor('rachas', 'Rachas', 'precaucion', '—', 'Sin dato de rachas: mira el viento antes de salir');
  const estado = r >= RACHA_NO ? 'no' : r >= RACHA_PRECAUCION ? 'precaucion' : 'ok';
  const detalle =
    estado === 'no'
      ? 'Rachas de aviso de AEMET: un golpe lateral te mueve la moto de sitio'
      : estado === 'precaucion'
        ? 'Rachas que empujan la moto: más distancia a los lados y menos velocidad en zonas abiertas'
        : '';
  return factor('rachas', 'Rachas', estado, fmtViento(r, ctx.ajustes.unidades), detalle);
}

function fLluvia(h) {
  if (TORMENTA.has(h.codigo)) return factor('lluvia', 'Lluvia', 'no', 'Tormenta', 'Rayos, granizo y rachas: busca dónde parar');
  const prob = Number.isFinite(h.probLluvia) ? h.probLluvia : null;
  const mm = Number.isFinite(h.lluvia) ? h.lluvia : null;
  if (prob === null && mm === null) return factor('lluvia', 'Lluvia', 'precaucion', '—', 'Sin dato de lluvia: mira el cielo antes de salir');
  const valor = `${prob ?? '—'}% · ${(mm ?? 0).toFixed(1)} mm`;
  if ((mm ?? 0) >= LLUVIA_FUERTE) return factor('lluvia', 'Lluvia', 'no', valor, 'Lluvia fuerte: agua en la calzada y casi no se ve. Mejor esperar');
  if ((mm ?? 0) >= LLUVIA_MODERADA)
    return factor('lluvia', 'Lluvia', 'precaucion', valor, 'Lluvia moderada: frenada mucho más larga; pasos de cebra, tapas y líneas pintadas resbalan');
  if ((mm ?? 0) > 0.1 || (prob ?? 0) >= 40 || NIEVE.has(h.codigo))
    return factor('lluvia', 'Lluvia', 'precaucion', valor, 'Asfalto mojado: más distancia y frenada suave. Las primeras gotas tras días secos son las que más resbalan');
  if ((h.lluviaPrev3h ?? 0) > 0.2) return factor('lluvia', 'Lluvia', 'precaucion', valor, 'Ha llovido hace poco: el asfalto aún puede estar mojado');
  if ((h.lluviaPrev6h ?? 0) >= SECADO_MM && secaDespacio(h))
    return factor('lluvia', 'Lluvia', 'precaucion', `${valor} · ${h.lluviaPrev6h.toFixed(1)} mm en 6 h`, 'Ha llovido y apenas seca (sin sol, con frío o con el aire húmedo): el asfalto sigue mojado');
  return factor('lluvia', 'Lluvia', 'ok', valor);
}

function secaDespacio(h) {
  const sinSol = Number.isFinite(h.solElev) && h.solElev < 0;
  const frio = Number.isFinite(h.temp) && h.temp < SECADO_FRIO;
  const saturado = Number.isFinite(h.temp) && Number.isFinite(h.td) && h.temp - h.td <= 2;
  return sinSol || frio || saturado;
}

// Tormenta que el modelo no pinta: CAPE e índice de elevación (umbrales del
// NOAA SPC, los mismos que en el dron). Ámbar: pueden formarse, no es seguro.
function fTormenta(h) {
  if (!Number.isFinite(h.cape) || TORMENTA.has(h.codigo)) return null;
  const li = Number.isFinite(h.li) ? h.li : null;
  const datos = `CAPE ${Math.round(h.cape)} J/kg${li !== null ? ` · índice ${li.toFixed(1)}` : ''}`;
  if (h.cape >= 1000 && (li === null || li <= -2))
    return factor('tormenta', 'Tormentas', 'precaucion', 'Posibles', `Aire muy inestable (${datos}): pueden formarse de repente. Ten pensado dónde parar a cubierto`);
  if (h.cape >= 300 && li !== null && li <= 0 && (h.probLluvia ?? 0) >= 30)
    return factor('tormenta', 'Tormentas', 'precaucion', 'Algún chubasco', `Aire inestable (${datos}): puede caer algún chubasco tormentoso`);
  return factor('tormenta', 'Tormentas', 'ok', 'Aire estable', datos);
}

// El asfalto: hielo y nieve.
function fAsfalto(h) {
  const t = h.temp;
  if (ENGELANTE.has(h.codigo)) return factor('asfalto', 'Hielo en la carretera', 'no', 'Lluvia engelante', 'El agua se congela al tocar el asfalto: no salgas');
  if (NIEVE.has(h.codigo)) return factor('asfalto', 'Hielo en la carretera', 'no', 'Nieve', 'Nieve en la calzada: en moto no se circula');
  if (!Number.isFinite(t)) return factor('asfalto', 'Hielo en la carretera', 'sin-dato', '—');
  const valor = `${Math.round(t)} °C`;
  const humedo = HUMEDAD_VISIBLE.has(h.codigo) || (h.lluviaPrev6h ?? 0) > 0 || (Number.isFinite(h.td) && t - h.td <= 2);
  if (t <= 0 && humedo) return factor('asfalto', 'Hielo en la carretera', 'no', valor, 'Bajo cero y con humedad: placas de hielo casi seguras');
  if (t <= HIELO_AIRE)
    return factor('asfalto', 'Hielo en la carretera', 'precaucion', valor, 'Puede haber placas de hielo en sombras, puentes y umbrías: sin inclinar en esas curvas');
  const helo = h.horasDesdeHelada;
  if (Number.isFinite(helo) && helo <= HELADA_RESIDUAL_H)
    return factor('asfalto', 'Hielo en la carretera', 'precaucion', `${valor} · heló hace ${helo} h`, 'Ha helado esta noche: en umbrías y puentes el asfalto sigue helado aunque el aire ya no lo esté');
  return factor('asfalto', 'Hielo en la carretera', 'ok', valor);
}

// El frío de verdad es el de la marcha: a 90 km/h, 5 °C se sienten como −1.
function fFrio(h, ctx) {
  const v = ctx.ajustes.moto.velocidad;
  const s = sensacionTermica(h.temp, v);
  if (s === null) return factor('frio', 'Frío en marcha', 'sin-dato', '—');
  const valor = `${Math.round(s)} °C a ${v} km/h`;
  if (s <= 0)
    return factor('frio', 'Frío en marcha', 'precaucion', valor, 'Con el viento de la marcha se siente bajo cero: guantes de invierno, cuello y capa térmica (o puños calefactables). El frío entumece y frenas más tarde');
  return factor('frio', 'Frío en marcha', 'ok', valor);
}

function fCalor(h) {
  if (!Number.isFinite(h.temp) || h.temp < CALOR) return null;
  return factor('calor', 'Calor', 'precaucion', `${Math.round(h.temp)} °C`, 'Con chaqueta y casco el cuerpo se recalienta: chaqueta ventilada, bebe agua en cada parada y para a la sombra');
}

function fVisibilidad(h) {
  const m = Number.isFinite(h.visibilidad) ? h.visibilidad : null;
  // Menos de 200 m es niebla densa: te ven tarde, aunque lleves las luces.
  if (m !== null && m < 200) return factor('visibilidad', 'Visibilidad', 'no', `${Math.round(m)} m`, 'Niebla densa: te ven muy tarde. Mejor esperar a que levante');
  // Por debajo de 1 km es niebla (definición de la OMM).
  if (NIEBLA.has(h.codigo) || (m !== null && m < 1000))
    return factor('visibilidad', 'Visibilidad', 'precaucion', m === null ? 'Niebla' : `${(m / 1000).toFixed(1)} km`, 'Niebla: luces de cruce, más distancia y visera limpia');
  if (nieblaProbable(h))
    return factor('visibilidad', 'Visibilidad', 'precaucion', 'Posible niebla', 'Aire saturado y sin viento: se forman bancos de niebla en valles y riberas que el modelo no ve. Luces y más distancia');
  if (m === null) return factor('visibilidad', 'Visibilidad', 'sin-dato', '—');
  return factor('visibilidad', 'Visibilidad', 'ok', m >= 10000 ? '> 10 km' : `${(m / 1000).toFixed(1)} km`);
}

export function nieblaProbable(h) {
  if (![h.temp, h.td, h.viento10, h.solElev].every(Number.isFinite)) return false;
  return h.temp - h.td <= NIEBLA_DIFERENCIA && h.viento10 < NIEBLA_VIENTO && h.solElev < NIEBLA_SOL;
}

// De noche y al anochecer ves menos, te ven menos y es cuando más animales
// cruzan (la DGT: la mayoría de accidentes con fauna, al amanecer y al anochecer).
function fLuz(h) {
  const e = h.solElev;
  if (!Number.isFinite(e)) return null;
  if (e >= -0.833) return factor('luz', 'Luz', 'ok', 'De día');
  if (e >= -6) return factor('luz', 'Luz', 'precaucion', 'Crepúsculo', 'Anochece o amanece: cuidado con animales cruzando y con el sol bajo de cara');
  return factor('luz', 'Luz', 'precaucion', 'Noche', 'De noche: animales en la carretera y te ven peor. Ropa con reflectantes');
}

export function evaluarHoraMoto(h, ctx) {
  const factores = [fViento(h, ctx), fRachas(h, ctx), fLluvia(h), fTormenta(h), fAsfalto(h), fFrio(h, ctx), fCalor(h), fVisibilidad(h), fLuz(h)].filter(Boolean);
  return { factores, estado: peor(factores) };
}

// ---------- Viento según hacia dónde vas (rutas) ----------

// En una ruta se sabe hacia dónde vas en cada punto, y lo que tira la moto
// de su carril es el viento de COSTADO: la parte de la racha que cruza la
// marcha. Se juzga con la escala Beaufort, como el viento medio: fuerza 6
// («viento fuerte», 39 km/h) ya desplaza la moto de lado; fuerza 8
// («temporal», 62 km/h) de costado no se puede compensar inclinando. De cara
// o de cola, esa misma racha frena o empuja, pero no te saca del carril.
// Es más estricto que el de las rachas sin rumbo (50 km/h) a propósito: aquí
// se cuenta solo la parte que empuja de lado, que es la que te mueve de
// carril; sin rumbo no se sabe por dónde te dará y se mira la racha entera.
export const LATERAL_PRECAUCION = 39 / KMH;
export const LATERAL_NO = 62 / KMH;

/**
 * De dónde te da el viento según tu rumbo.
 * @param {number} desde  dirección meteorológica (de dónde viene), grados
 * @param {number} rumbo  hacia dónde vas, grados
 * @returns {{lado: 'cara'|'cola'|'derecha'|'izquierda', cruce: number}|null}  cruce: 0..1, la parte que cruza
 */
export function vientoRelativo(desde, rumbo) {
  if (!Number.isFinite(desde) || !Number.isFinite(rumbo)) return null;
  const rel = (((desde - rumbo) % 360) + 360) % 360;
  const cruce = Math.abs(Math.sin((rel * Math.PI) / 180));
  // «De cara» o «a favor» solo si casi no cruza (±20°: menos de un tercio de
  // la racha empuja de lado); si no, se dice por qué lado te da.
  const lado = rel <= 20 || rel >= 340 ? 'cara' : rel >= 160 && rel <= 200 ? 'cola' : rel < 180 ? 'derecha' : 'izquierda';
  return { lado, cruce };
}

const TEXTO_LADO = { cara: 'de cara', cola: 'a favor', derecha: 'por la derecha', izquierda: 'por la izquierda' };

/**
 * El viento de costado de una hora yendo con este rumbo (solo en rutas).
 * null si no se sabe el rumbo o el viento.
 */
export function fLateral(h, rumbo, unidades = 'kmh') {
  const rel = vientoRelativo(h.dir10, rumbo);
  const r = Number.isFinite(h.racha10) ? h.racha10 : h.viento10;
  if (!rel || !Number.isFinite(r)) return null;
  const lateral = r * rel.cruce;
  const estado = lateral >= LATERAL_NO ? 'no' : lateral >= LATERAL_PRECAUCION ? 'precaucion' : 'ok';
  const valor = rel.lado === 'cara' || rel.lado === 'cola' ? `${TEXTO_LADO[rel.lado]}` : `${fmtViento(lateral, unidades)} ${TEXTO_LADO[rel.lado]}`;
  const detalle =
    estado === 'no'
      ? 'Rachas de costado de temporal en este tramo: te sacan del carril. Espera o busca otra carretera'
      : estado === 'precaucion'
        ? 'Rachas de costado: inclina un poco hacia el viento, ojo al salir de túneles, trincheras y al adelantar camiones'
        : '';
  return factor('lateral', 'Viento de costado', estado, valor, detalle);
}

/**
 * El sol de cara al pasar por un punto de la ruta (solo en rutas: hace falta
 * el rumbo). null si no se sabe el rumbo o el sol no deslumbra.
 */
export function fSolDeCara(ms, lat, lon, rumbo, h = null) {
  if (!Number.isFinite(rumbo)) return null;
  // Con el cielo cubierto o niebla no hay sol directo que deslumbre.
  if (h && ((h.nubes ?? 0) >= 80 || NIEBLA.has(h.codigo) || (Number.isFinite(h.visibilidad) && h.visibilidad < 1000))) return null;
  const sol = posicionSol(ms, lat, lon);
  if (sol.elevacion < 0 || sol.elevacion > SOL_BAJO) return null;
  const dif = Math.abs(((sol.azimut - rumbo + 540) % 360) - 180);
  if (dif > SOL_RUMBO) return null;
  return factor('sol-cara', 'Sol de cara', 'precaucion', `a ${Math.round(sol.elevacion)}° del horizonte`, 'El sol bajo te da de frente: deslumbra y a ti no te ven los que vienen detrás de él. Gafas de sol o visera ahumada y más distancia');
}
