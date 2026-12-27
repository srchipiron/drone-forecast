// El único cerebro: junta tiempo, Kp, satélites y sol, evalúa cada hora y
// saca la mejor ventana de cada día. La app y las pruebas pasan por aquí;
// nada más monta el contexto por su cuenta.

import { eventosSol, posicionSol } from './astro.js';
import { DRONES, SUCESORES, dronPorId, idDron } from './drones.js';
import { escenariosEnAltura } from './conjunto.js';
import { FOTO_INICIAL, normalizarFoto } from './fotogrametria.js';
import { frescuraObservacion, pesoDistancia, pesoObservacion } from './metar.js';
import { kpEn } from './kp.js';
import { factorRelieve } from './relieve.js';
import { techoNubes, zonaValida } from './meteo.js';
import { misionActiva } from './misiones.js';
import { antiguedadDias, contarVisibles } from './satelites.js';
import { irradianciaPanel } from './irradiancia.js';
import { evaluarHora } from './veredicto.js';
import { aunSirve, hastaCuando, mejorVentana, porQueNo, proximaVentana } from './ventanas.js';
import { mezclaRachas, mezclaViento, nivelesConMezcla, pendienteViento, rachaEnAltura, vientoEnAltura } from './viento.js';

export const AJUSTES_INICIALES = {
  // Para qué se usa la app: volar un dron o ir en moto (semáforo y pantallas distintos).
  uso: 'dron',
  // Modo moto: la velocidad a la que sueles ir (frío de la marcha y horas de paso en una ruta).
  moto: { velocidad: 90 },
  modo: 'recreativo',
  dron: 'mini5pro',
  personalizado: { maxViento: 10, tempMin: -10, tempMax: 40, ip: null },
  mision: 'recreativo',
  altitud: 120,
  unidades: 'kmh',
  margenViento: 70,
  minSats: 12,
  maxKp: 4,
  permitirNoche: false,
  tempInterior: 20,
  // Paneles de la planta (termografía FV): fijos a 30° y al sur es lo más
  // común en España; el piloto pone los de su planta.
  panelInclinacion: 30,
  panelOrientacion: 180,
  // Seguidor de un eje (gira de este a oeste): entonces no cuentan las dos de arriba.
  panelSeguidor: false,
  // Fotogrametría: sombras y cuentas del vuelo (fotogrametria.js).
  foto: FOTO_INICIAL,
  // Los drones que tiene el piloto, para comparar el veredicto de ahora con cada uno.
  misDrones: [],
};

// Contar satélites es lo más caro de la previsión (posición de cada uno,
// cada hora). Con las mismas órbitas, sitio, hora y altura sale lo mismo:
// cambiar de dron o de misión no lo repite. Por lista de órbitas (WeakMap:
// unas órbitas nuevas sueltan las viejas) y con tope de entradas.
const memoSats = new WeakMap();
function visiblesMemo(sats, ms, lat, lon, alturaKm) {
  let m = memoSats.get(sats);
  if (!m) memoSats.set(sats, (m = new Map()));
  const clave = `${ms}|${lat}|${lon}|${alturaKm}`;
  let r = m.get(clave);
  if (!r) {
    if (m.size > 5000) m.clear();
    r = contarVisibles(sats, ms, lat, lon, alturaKm);
    m.set(clave, r);
  }
  return r;
}

export function normalizarAjustes(a = {}) {
  // Lo guardado puede venir roto (null, un texto…): se parte de los iniciales.
  if (!a || typeof a !== 'object' || Array.isArray(a)) a = {};
  const r = { ...AJUSTES_INICIALES, ...a };
  r.personalizado = { ...AJUSTES_INICIALES.personalizado, ...(a.personalizado ?? {}) };
  r.moto = { ...AJUSTES_INICIALES.moto, ...(a.moto && typeof a.moto === 'object' ? a.moto : {}) };
  const acotar = (v, min, max, def) => (Number.isFinite(Number(v)) ? Math.min(max, Math.max(min, Number(v))) : def);
  r.altitud = acotar(r.altitud, 2, 500, 120);
  r.margenViento = acotar(r.margenViento, 30, 100, 70);
  r.minSats = acotar(r.minSats, 4, 40, 12);
  r.maxKp = acotar(r.maxKp, 1, 9, 4);
  r.tempInterior = acotar(r.tempInterior, 5, 35, 20);
  r.panelInclinacion = Math.round(acotar(r.panelInclinacion, 0, 90, 30));
  r.panelOrientacion = Math.round(acotar(r.panelOrientacion, 0, 359, 180));
  r.panelSeguidor = r.panelSeguidor === true;
  r.foto = normalizarFoto(a.foto);
  r.personalizado.maxViento = acotar(r.personalizado.maxViento, 2, 30, 10);
  r.personalizado.tempMin = acotar(r.personalizado.tempMin, -40, 20, -10);
  r.personalizado.tempMax = acotar(r.personalizado.tempMax, 10, 60, 40);
  // Un rango al revés (mínima 20, máxima 10) pondría todas las horas en rojo.
  if (r.personalizado.tempMin >= r.personalizado.tempMax)
    [r.personalizado.tempMin, r.personalizado.tempMax] = [r.personalizado.tempMax, r.personalizado.tempMin];
  if (!['recreativo', 'profesional'].includes(r.modo)) r.modo = 'recreativo';
  if (!['dron', 'moto'].includes(r.uso)) r.uso = 'dron';
  r.moto.velocidad = Math.round(acotar(r.moto.velocidad, 30, 130, 90));
  // Categoría abierta: 120 m como mucho. En profesional se deja hasta 180.
  r.altitud = Math.min(r.altitud, r.modo === 'profesional' ? 180 : 120);
  r.mision = misionActiva(r).id;
  r.dron = idDron(r.dron);
  r.permitirNoche = Boolean(r.permitirNoche);
  // Solo ids conocidos (o de modelos retirados, que pasan a su sucesor), sin repetir.
  const conocido = (id) => id === 'personalizado' || DRONES.some((d) => d.id === id) || id in SUCESORES;
  r.misDrones = [...new Set((Array.isArray(a.misDrones) ? a.misDrones : []).filter((id) => typeof id === 'string' && conocido(id)).map(idDron))].slice(0, 10);
  return r;
}

// Crear un Intl.DateTimeFormat cuesta (en el móvil, mucho): uno por zona y se reutiliza.
const formatosDia = new Map();

function claveDia(ms, zona) {
  let f = formatosDia.get(zona);
  if (!f) {
    // Una zona que Intl no conoce, en UTC: mejor eso que quedarse sin previsión.
    const tz = zonaValida(zona) ? zona : 'UTC';
    f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' });
    formatosDia.set(zona, f);
  }
  return f.format(new Date(ms));
}

// Cuántas horas hace que el aire estuvo a 0 °C o menos (en las 12 previas);
// null si no heló. El asfalto en sombra va horas por detrás del aire.
function horasDesdeHelada(horas, k) {
  for (let j = k - 1; j >= Math.max(0, k - 12); j--) if (Number.isFinite(horas[j].temp) && horas[j].temp <= 0) return k - j;
  return null;
}

// null si no se conocen las n horas previas: no se da por seco lo que no se sabe.
function sumaPrevia(horas, k, n) {
  if (k < n) return null;
  let s = 0;
  let alguna = false;
  for (let j = k - n; j < k; j++) {
    if (Number.isFinite(horas[j].lluvia)) {
      s += horas[j].lluvia;
      alguna = true;
    }
  }
  return alguna ? s : null;
}

// La racha a 10 m. Con bastantes modelos, la mayor de la mezcla de las suyas
// (viento.js) y la del principal, que ningún otro modelo rebaja.
// Sin ella, la del principal: si la mezcla del viento lo sube, sube lo mismo
// (si no, quedaría por debajo del viento medio); si lo baja, se deja, que es
// lo prudente. La corrección del METAR la mueve en los dos sentidos: es una
// medida. Y en el tramo del METAR, si la racha medida es mayor, sube hacia
// ella: del todo en el aeropuerto, menos cuanto más lejos.
function rachaCorregida(h, { rachas, mezcla, ajuste, obs }) {
  const sube = mezcla ? Math.max(0, mezcla.valor - h.niveles[10] || 0) : 0;
  const de = rachas ? Math.max(rachas.valor, mezcla?.valor ?? 0, Number.isFinite(h.racha10) ? h.racha10 : 0) : Number.isFinite(h.racha10) ? h.racha10 + sube : h.racha10;
  let r = Number.isFinite(de) ? Math.max(0, de + ajuste) : de;
  if (ajuste && Number.isFinite(obs.racha) && obs.ms >= h.ms - 3600000 && obs.ms < h.ms + 3600000) {
    const base = Number.isFinite(r) ? r : 0;
    r = base + Math.max(0, obs.racha - base) * pesoDistancia(obs.estacion?.km);
  }
  return r;
}

// Los escenarios de los conjuntos, con la misma corrección del METAR.
function desplazar(grupos, ajuste) {
  if (!grupos || !ajuste) return grupos;
  return grupos.map((g) => ({ ...g, vientos: g.vientos.map((v) => Math.max(0, v + ajuste)), rachas: g.rachas.map((r) => (r === null ? null : Math.max(0, r + ajuste))) }));
}

/**
 * @param {object} p
 * @param {{horas: object[], zona: string, elevacion: number}} p.meteo  leerPrevision()
 *   (planes y favoritos traen dentro su `consenso` y su `relieve`)
 * @param {Map} [p.consenso]  leerConsenso()
 * @param {Map} [p.conjunto]  leerConjuntos(): los escenarios del viento de cada modelo
 * @param {number[]|null} [p.relieve]  leerRelieve(): alturas del entorno
 * @param {object|null} [p.observacion]  metar.js observacion(): el viento medido en el aeropuerto cercano
 * @param {object[]} [p.kp]  leerKp()
 * @param {object[]} [p.satelites]  formato de data/gnss.json
 * @param {{lat: number, lon: number}} p.lugar
 * @param {object} p.ajustes
 * @param {number} [p.ahora]
 */
export function construirPrevision({ meteo, consenso = meteo.consenso ?? new Map(), conjunto = new Map(), relieve = meteo.relieve ?? null, observacion = null, kp = [], satelites = [], lugar, ajustes, ahora = Date.now() }) {
  const aj = normalizarAjustes(ajustes);
  const dron = dronPorId(aj.dron, aj.personalizado);
  const mision = misionActiva(aj);
  const ctx = { ajustes: aj, dron, mision };
  const moto = aj.uso === 'moto';
  // En moto no hay altura de vuelo ni satélites: el viento que cuenta es el de 10 m.
  const altitud = moto ? 10 : aj.altitud;
  const sats = !moto && antiguedadDias(satelites, ahora) <= 30 ? satelites : [];
  const alturaKm = ((meteo.elevacion ?? 0) + altitud) / 1000;
  // En lo alto de un cerro el viento sopla más que en el modelo (relieve.js).
  // En moto, no: la carretera rara vez va por la cresta.
  const oro = moto ? null : factorRelieve(relieve, altitud);
  const fOro = oro?.factor ?? 1;

  const horas = meteo.horas.map((original, k, todas) => {
    // El viento de consenso de los modelos (viento.js) en vez del de uno
    // solo: el perfil vertical es el del principal, el viento de abajo, el de
    // la mezcla. Sin bastantes modelos (en moto no se piden), el principal.
    const cons = consenso.get(original.ms);
    const mezcla = mezclaViento(cons?.valores, (original.ms - ahora) / 3600000);
    const rachas = mezclaRachas(cons?.rachas, (original.ms - ahora) / 3600000);
    // Y lo que mide ahora el aeropuerto cercano (metar.js): su diferencia con
    // los modelos se suma, cada vez menos, a las próximas horas.
    const peso = moto ? 0 : pesoObservacion(observacion, original.ms);
    const ajuste = peso > 0.02 ? observacion.diferencia * peso : 0;
    const v10 = (mezcla?.valor ?? original.niveles[10]) + ajuste;
    const base = mezcla || rachas || ajuste
      ? {
          ...original,
          niveles: nivelesConMezcla(original.niveles, Number.isFinite(v10) ? Math.max(0, v10) : null),
          // La racha se mueve con el viento, y hacia la medida en el METAR.
          racha10: rachaCorregida(original, { rachas, mezcla, ajuste, obs: observacion }),
        }
      : original;
    const modelo = vientoEnAltura(base.niveles, altitud);
    const viento = { ...modelo, valor: Number.isFinite(modelo.valor) ? modelo.valor * fOro : modelo.valor };
    const h = {
      ...base,
      // La mezcla y, para enseñarlo al lado, lo que decía el principal solo.
      mezcla: mezcla && { ...mezcla, principal10: original.niveles[10] },
      observado: ajuste ? { ...observacion, peso, frescura: frescuraObservacion(observacion, original.ms), ajuste, edadMin: Math.round((ahora - observacion.ms) / 60000) } : null,
      rachaDeMezcla: Boolean(rachas && !(original.racha10 >= rachas.valor)),
      viento10: base.niveles[10],
      vientoAlt: viento.valor,
      estimado: viento.estimado,
      relieve: fOro,
      rachaAlt: rachaEnAltura(base.racha10, base.niveles[10], viento.valor),
      dirAlt: altitud >= 60 && Number.isFinite(base.dir120) ? base.dir120 : base.dir10,
      solElev: posicionSol(base.ms + 1800000, lugar.lat, lugar.lon).elevacion,
      // Con el vuelo nocturno sin permitir, la luz se juzga con la del final (fLuz).
      solFin: posicionSol(base.ms + 3600000, lugar.lat, lugar.lon).elevacion,
      techo: techoNubes(base.temp, base.td),
      radiacionPanel: irradianciaPanel({
        global: base.radiacion,
        directa: base.radDirecta,
        difusa: base.radDifusa,
        ms: base.ms,
        lat: lugar.lat,
        lon: lugar.lon,
        inclinacion: aj.panelInclinacion,
        orientacion: aj.panelOrientacion,
        seguidor: aj.panelSeguidor,
      }),
      kp: kpEn(kp, base.ms),
      sats: sats.length ? visiblesMemo(sats, base.ms, lugar.lat, lugar.lon, alturaKm) : null,
      lluviaPrev3h: sumaPrevia(todas, k, 3),
      lluviaPrev6h: sumaPrevia(todas, k, 6),
      horasDesdeHelada: horasDesdeHelada(todas, k),
      ...(cons ?? { dispersion: null, modelos: 0 }),
      // Los escenarios del conjunto a la altura de vuelo; la probabilidad se
      // saca en el factor, con el límite del dron que se esté mirando.
      escenarios: moto ? null : escenariosEnAltura(desplazar(conjunto.get(base.ms), ajuste), base.niveles[10], viento.valor, base.racha10, pendienteViento(altitud) * fOro),
    };
    // La peor racha de los modelos, llevada a la altura de vuelo como la
    // principal (mismo exceso sobre el viento medio que a 10 m).
    const rachasM = Object.entries(h.rachas ?? {});
    h.rachaModelos = rachasM.length
      ? rachasM.map(([modelo, g]) => ({ modelo, valor: rachaEnAltura(Math.max(0, g + ajuste), base.niveles[10], viento.valor) })).reduce((a, b) => (b.valor > a.valor ? b : a))
      : null;
    return { ...h, ...evaluarHora(h, ctx) };
  });

  const porDia = new Map();
  for (const h of horas) {
    const c = claveDia(h.ms, meteo.zona);
    if (!porDia.has(c)) porDia.set(c, []);
    porDia.get(c).push(h);
  }
  const hoy = claveDia(ahora, meteo.zona);
  const dias = [...porDia.entries()]
    .filter(([c]) => c >= hoy)
    .map(([clave, hs]) => {
      // Para hoy, la ventana se busca desde la hora en curso: una pasada no sirve.
      const futuras = hs.filter(aunSirve(ahora));
      const ventana = mejorVentana(futuras, { deDia: moto });
      // Sin ventana, el porqué en una palabra para la tarjeta del día.
      return { clave, horas: hs, ventana, porQue: ventana ? null : porQueNo(futuras), sol: eventosSol(hs[0].ms, lugar.lat, lugar.lon) };
    });

  const actual = horas.find((h) => ahora >= h.ms && ahora < h.ms + 3600000) ?? null;
  // La hora de ahora, con cada uno de los otros drones del piloto: el mismo
  // juicio (evaluarHora) con otro dron en el contexto.
  const otrosDrones = actual && !moto
    ? aj.misDrones
        .filter((id) => id !== aj.dron)
        .map((id) => {
          const d = dronPorId(id, aj.personalizado);
          const { estado, factores } = evaluarHora(actual, { ...ctx, dron: d });
          return { id, nombre: d.nombre, estado, motivos: factores.filter((f) => f.estado === estado && estado !== 'ok').map((f) => f.nombre) };
        })
    : [];
  // La mejor ventana de cada día con cada uno de los otros drones del piloto
  // («Mis drones»): el mismo juicio de cada hora con otro dron en el contexto.
  const ventanasDrones = (moto ? [] : aj.misDrones)
    .filter((id) => id !== aj.dron)
    .map((id) => {
      const d = dronPorId(id, aj.personalizado);
      const ctxDron = { ...ctx, dron: d };
      return {
        id,
        nombre: d.nombre,
        dias: dias.map((dia) => ({
          clave: dia.clave,
          ventana: mejorVentana(dia.horas.filter(aunSirve(ahora)).map((h) => ({ ms: h.ms, estado: evaluarHora(h, ctxDron).estado }))),
        })),
      };
    });
  return {
    ajustes: aj,
    dron,
    mision,
    zona: meteo.zona,
    horas,
    dias,
    actual,
    // La primera ventana verde de aquí en adelante (o ámbar, si no hay verde).
    proxima: proximaVentana(dias),
    // Hasta cuándo aguanta lo de ahora, y qué lo estropea.
    hasta: hastaCuando(horas, actual),
    otrosDrones,
    ventanasDrones,
    satelitesDisponibles: sats.length > 0,
    relieve: oro,
  };
}

// Lo que enseña un favorito en la lista: la mejor ventana de hoy y mañana.
// Sale de construirPrevision, como todo lo demás.
export function resumenDias(prevision, n = 2) {
  return prevision.dias.slice(0, n).map((d) => ({ clave: d.clave, ventana: d.ventana }));
}
