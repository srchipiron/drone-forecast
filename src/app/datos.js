// Todo lo que viene de la red. Lo que llega de fuera son datos: se valida al
// leerlo (src/motor/*) y nunca se mete en la página sin escapar.

import { juntarAlturas, leerAlturas, leerCatastro, urlAlturas, urlCatastro } from '../motor/edificios.js';
import { CAPAS, leerFormas, leerZonas, resumenZonas, urlConsultaEnaire, urlFormasEnaire } from '../motor/enaire.js';
import { URL_KP, leerKp } from '../motor/kp.js';
import { leerNubesAltura, leerNubesRejilla, rejillaNubes, urlNubesAltura, urlNubesRejilla } from '../motor/nubes.js';
import { urlRejillaConsenso, urlRejillaTiempo, veredictosRejilla } from '../motor/rejilla.js';
import { MODELOS_SEGUROS, leerBusqueda, leerConsenso, leerPrevision, sumarAlConsenso, urlBusqueda, urlConsenso, urlConsensoVarios, urlPrevision, urlPrevisionVarios } from '../motor/meteo.js';
import { MODELOS_CONJUNTO, URLS_WN3, WN3, leerConjuntos, leerWN3, urlConjunto, urlWN3 } from '../motor/conjunto.js';
import { SITIOS_RELIEVE, leerRelieve, leerRelieveVarios, urlRelieve, urlRelieveVarios } from '../motor/relieve.js';
import { ESTACIONES, FUENTES_METAR, VIGENCIA, distanciaKm, estacionesCercanas, leerMetar, modeloEnEstacion, observacion, recortarModelo, urlProxyMetar } from '../motor/metar.js';
import { antiguedadDias, desdeOMM, satValido } from '../motor/satelites.js';
import { almacen } from './almacen.js';

// signal: para cancelar desde fuera (el mapa cancela lo que ya no se mira).
async function pedir(url, ms = 15000, signal = null) {
  const tiempo = AbortSignal.timeout(ms);
  const r = await fetch(url, { signal: signal && AbortSignal.any ? AbortSignal.any([tiempo, signal]) : tiempo });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

// conConsenso: el de varios modelos y los escenarios del viento solo los usa
// el dron (dudas en el viento en altura); en moto son peticiones de más. Si
// cualquiera de los dos falla, la previsión sigue sin él.
//
// Por partes: `base` es la previsión principal (una petición ligera) y
// `resto`, todo lo demás (el acuerdo, los conjuntos, el relieve: hasta ocho
// peticiones, alguna pesada). Así la app pinta en cuanto llega la principal
// sin esperar a la más lenta del resto. `resto` nunca falla: lo que no llega
// es null.
export function cargarPrevisionPorPartes(lat, lon, { conConsenso = true } = {}) {
  const base = pedir(urlPrevision(lat, lon));
  // El METAR, cuando se sabe la altura del sitio (viene con la principal).
  // En moto no se usa (y son datos móviles).
  const metar = conConsenso ? base.then((m) => cargarMetar(lat, lon, m?.elevation), () => null) : null;
  const resto = conConsenso
    ? Promise.allSettled([cargarConsenso(lat, lon), cargarConjuntos(lat, lon), pedir(urlRelieve(lat, lon), 20000), metar]).then(([consenso, conjunto, relieve, met]) => {
        const valor = (r) => (r.status === 'fulfilled' ? r.value : null);
        return { consenso: valor(consenso), conjunto: valor(conjunto), relieve: valor(relieve), metar: valor(met) };
      })
    : Promise.resolve({ consenso: null, conjunto: null, relieve: null, metar: null });
  return { base, resto };
}

// ---------- METAR ----------

async function pedirTexto(url, ms, signal = null) {
  const tiempo = AbortSignal.timeout(ms);
  const r = await fetch(url, { signal: signal && AbortSignal.any ? AbortSignal.any([tiempo, signal]) : tiempo });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.text();
}

const falloMetar = (id, e) => `${id} ${/HTTP/.test(e?.message) ? e.message : e?.name === 'TimeoutError' ? 'no contesta' : 'bloqueada'}`;

/**
 * El METAR de un aeropuerto cercano (metar.js) y lo que daban los modelos
 * allí. Primero nuestro intermediario, con todos los cercanos de una vez (el
 * primero con un dato reciente vale); si falla, las demás fuentes a la vez con
 * el más cercano. Como mucho 8 s cada paso: lo demás de la previsión espera.
 * Lo que pasó con cada fuente queda en `intentos` (para el Diagnóstico).
 */
export async function cargarMetar(lat, lon, elevacion) {
  const cerca = estacionesCercanas(lat, lon, Number.isFinite(elevacion) ? elevacion : null);
  if (!cerca.length) return { icao: null, intentos: [] };
  const intentos = [];
  const reciente = (cuerpo, est) => {
    const ob = leerMetar(cuerpo, est.icao, Date.now());
    return ob && Date.now() - ob.ms <= VIGENCIA ? { est, ob, cuerpo: cuerpo.slice(0, 5000) } : null;
  };
  let hallado = null;
  try {
    const cuerpo = await pedirTexto(urlProxyMetar(cerca.map((e) => e.icao)), 8000);
    for (const est of cerca) if ((hallado = reciente(cuerpo, est))) break;
    intentos.push(hallado ? 'proxy ok' : 'proxy sin METAR reciente');
    if (hallado) hallado.fuente = 'proxy';
  } catch (e) {
    intentos.push(falloMetar('proxy', e));
    const r = await Promise.allSettled(FUENTES_METAR.map((f) => pedirTexto(f.url(cerca[0].icao), 8000)));
    r.forEach((x, i) => {
      const { id } = FUENTES_METAR[i];
      const h = x.status === 'fulfilled' ? reciente(x.value, cerca[0]) : null;
      if (h && !hallado) hallado = { ...h, fuente: id };
      intentos.push(x.status === 'rejected' ? falloMetar(id, x.reason) : `${id} ${h ? 'ok' : 'sin METAR reciente'}`);
    });
  }
  if (!hallado) return { icao: cerca[0].icao, intentos };
  // Lo de los modelos en el aeropuerto, con el día de ayer (un METAR de las
  // 23:50 cae antes de las 00:00 de hoy, que es donde empieza la previsión).
  const { est, ob, cuerpo, fuente } = hallado;
  const modelo = recortarModelo(await cargarConsenso(est.lat, est.lon, { extra: '&past_days=1', ms: 10000 }).catch(() => null), ob.ms);
  if (!modelo) intentos.push('sin los modelos de allí');
  return { icao: est.icao, intentos, fuente, cuerpo, modelo };
}

/** La observación lista para construirPrevision (o null), con la hora de ahora. */
export function leerMetarDescargado(m, lugar, ahora = Date.now()) {
  if (!m?.icao || typeof m.cuerpo !== 'string' || !lugar) return null;
  const est = ESTACIONES.find((e) => e.icao === m.icao);
  const ob = leerMetar(m.cuerpo, m.icao, ahora);
  if (!est || !ob) return null;
  const km = distanciaKm(lugar, est);
  return observacion({ estacion: { ...est, km }, ob, modelo10: modeloEnEstacion(m.modelo, ob.ms), fuente: m.fuente }, ahora);
}

// Todo junto, para quien no necesita ir por partes.
export async function cargarPrevision(lat, lon, opciones) {
  const { base, resto } = cargarPrevisionPorPartes(lat, lon, opciones);
  const [meteo, extras] = await Promise.all([base, resto]);
  return { meteo, ...extras };
}

// La previsión de un sitio que no es el de la pantalla (un favorito, un plan).
export async function cargarSoloPrevision(lat, lon, op) {
  return (await cargarPrevisionVarios([{ lat, lon }], op))[0];
}

// El historial de cambios (va en la precarga: se lee también sin conexión).
export async function cargarNovedades() {
  const r = await fetch('CHANGELOG.md', { signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.text();
}

/**
 * La previsión de varios puntos (una traza, varios sitios) en una petición; y,
 * salvo en moto, con el acuerdo entre modelos y el relieve de cada punto, que
 * viajan dentro (`consenso`, `relieve`) y construirPrevision usa. Sin ellos,
 * un plan o el aviso de mañana salían en verde donde la pantalla decía rojo.
 * Los conjuntos (escenarios) no: son seis peticiones pesadas por sitio.
 */
export async function cargarPrevisionVarios(puntos, { conConsenso = true } = {}) {
  const [json, consensos, relieves] = await Promise.all([
    puntos.length === 1 ? pedir(urlPrevision(puntos[0].lat, puntos[0].lon)) : pedir(urlPrevisionVarios(puntos), 25000),
    conConsenso ? pedirConsenso((modelos) => urlConsensoVarios(puntos, modelos)).catch(() => null) : null,
    conConsenso ? relievesDe(puntos) : null,
  ]);
  const lista = Array.isArray(json) ? json : [json];
  if (lista.length !== puntos.length) throw new Error('La previsión no cuadra con los puntos pedidos');
  const cs = consensos && (Array.isArray(consensos) ? consensos : [consensos]);
  return lista.map((r, i) => {
    const meteo = leerPrevision(r);
    if (cs?.length === puntos.length) meteo.consenso = leerConsenso(cs[i]);
    if (relieves?.[i]) meteo.relieve = relieves[i];
    return meteo;
  });
}

// El relieve no cambia: lo ya descargado se recuerda mientras la app esté
// abierta. Lo que falle queda en null (sin corrección).
const relievesVistos = new Map();
async function relievesDe(puntos) {
  const clave = (p) => `${p.lat},${p.lon}`;
  const faltan = puntos.filter((p) => !relievesVistos.has(clave(p)));
  const grupos = [];
  for (let i = 0; i < faltan.length; i += SITIOS_RELIEVE) grupos.push(faltan.slice(i, i + SITIOS_RELIEVE));
  await Promise.all(
    grupos.map(async (g) => {
      try {
        leerRelieveVarios(await pedir(urlRelieveVarios(g), 20000), g.length).forEach((r, i) => r && relievesVistos.set(clave(g[i]), r));
      } catch {
        /* sin relieve */
      }
    }),
  );
  return puntos.map((p) => relievesVistos.get(clave(p)) ?? null);
}

// Los escenarios de cada modelo, cada uno en su petición: si uno falla (o
// Open-Meteo deja de servirlo), se sigue con los demás.
async function cargarConjuntos(lat, lon) {
  const ids = [...MODELOS_CONJUNTO.map((m) => m.id), WN3];
  const r = await Promise.allSettled([...MODELOS_CONJUNTO.map((m) => pedir(urlConjunto(lat, lon, m.id), 20000)), cargarWN3(lat, lon)]);
  const salida = {};
  ids.forEach((id, i) => {
    if (r[i].status === 'fulfilled' && r[i].value) salida[id] = r[i].value;
  });
  return Object.keys(salida).length ? salida : null;
}

// WeatherNext 3: se prueba en cada sitio posible de la API de medias hasta
// que uno responde, y se recuerda cuál fue. Una respuesta sin sus datos
// cuenta como fallo: así se pasa al siguiente.
let baseWN3 = null;
async function cargarWN3(lat, lon) {
  for (const base of baseWN3 ? [baseWN3] : URLS_WN3) {
    try {
      const json = await pedir(urlWN3(lat, lon, base), 20000);
      if (!leerWN3(json).media.size) continue;
      baseWN3 = base;
      return json;
    } catch {
      /* el siguiente */
    }
  }
  return null;
}

// El acuerdo entre modelos va en una sola petición: si Open-Meteo rechaza un
// modelo (lo retira o le cambia el nombre), se rechaza entera. Entonces se
// pide otra vez solo con los de siempre.
async function pedirConsenso(url, ms = 20000) {
  try {
    return await pedir(url(), ms);
  } catch (e) {
    if (!/HTTP 400/.test(e?.message)) throw e;
    return pedir(url(MODELOS_SEGUROS), ms);
  }
}
const cargarConsenso = (lat, lon, { extra = '', ms } = {}) => pedirConsenso((modelos) => urlConsenso(lat, lon, modelos) + extra, ms);

export function leerDescarga({ meteo, consenso, conjunto, relieve, metar }, lugar = null) {
  return {
    // Lo que contestó cada fuente de METAR, para el Diagnóstico.
    metar: metar ? { icao: metar.icao ?? null, intentos: Array.isArray(metar.intentos) ? metar.intentos.map(String).slice(0, 8) : [], fuente: metar.fuente ?? null } : null,
    observacion: leerMetarDescargado(metar, lugar),
    meteo: leerPrevision(meteo),
    // WeatherNext 3 llega con los conjuntos, pero su media es un modelo más del acuerdo.
    consenso: sumarAlConsenso(consenso ? leerConsenso(consenso) : new Map(), WN3, leerWN3(conjunto?.[WN3]).media),
    conjunto: leerConjuntos(conjunto),
    relieve: leerRelieve(relieve),
  };
}

// Kp: primero NOAA directo (lo más fresco); si no deja, la copia del despliegue.
export async function cargarKp() {
  for (const url of [URL_KP, 'data/kp.json']) {
    try {
      const t = leerKp(await pedir(url, 10000));
      if (t.length) return t;
    } catch {
      /* siguiente fuente */
    }
  }
  return [];
}

const GRUPOS = { GPS: 'gps-ops', Galileo: 'galileo', GLONASS: 'glo-ops', BeiDou: 'beidou' };
const CELESTRAK = 'https://celestrak.org/NORAD/elements/gp.php';
const DOCE_HORAS = 12 * 3600000;

// Órbitas, por orden: las del despliegue; las guardadas en el móvil si tienen
// menos de 12 h; CelesTrak directo desde el móvil (CelesTrak no deja entrar a
// los servidores de GitHub, y pide no repetir descargas: por eso se guardan);
// y, si todo falla, las guardadas aunque sean viejas (el motor descarta las de
// más de 30 días).
export async function cargarSatelites() {
  try {
    const j = await pedir('data/gnss.json', 15000);
    const satelites = (j.satelites ?? []).filter(satValido);
    // Si CelesTrak lleva días bloqueando al despliegue, lo publicado envejece:
    // con más de 3 días se piden al móvil, que sí llega.
    if (satelites.length && antiguedadDias(satelites, Date.now()) < 3)
      return { satelites, actualizado: j.actualizado ?? null, origen: 'despliegue' };
  } catch {
    /* siguiente fuente */
  }
  const guardadas = almacen.orbitas();
  const validas = guardadas ? (guardadas.satelites ?? []).filter(satValido) : [];
  const deGuardadas = () => ({
    satelites: validas,
    actualizado: Number.isFinite(guardadas.guardado) ? new Date(guardadas.guardado).toISOString() : null,
    origen: 'guardadas',
  });
  if (validas.length && Number.isFinite(guardadas.guardado) && Date.now() - guardadas.guardado < DOCE_HORAS) return deGuardadas();
  const satelites = [];
  for (const [constelacion, grupo] of Object.entries(GRUPOS)) {
    try {
      const lista = await pedir(`${CELESTRAK}?GROUP=${grupo}&FORMAT=json`, 15000);
      if (Array.isArray(lista)) satelites.push(...lista.map((o) => desdeOMM(o, constelacion)).filter(satValido));
    } catch {
      /* esa constelación se queda fuera */
    }
  }
  if (satelites.length) {
    const guardado = Date.now();
    almacen.guardarOrbitas({ guardado, satelites });
    return { satelites, actualizado: new Date(guardado).toISOString(), origen: 'celestrak' };
  }
  if (validas.length) return deGuardadas();
  return { satelites: [], actualizado: null, origen: null };
}

export async function buscarLugar(texto) {
  return leerBusqueda(await pedir(urlBusqueda(texto), 10000));
}

// Zonas UAS de ENAIRE en el punto, capa a capa. Una capa que falla queda
// como fallida: resumenZonas no dirá «fuera de zonas» con un hueco.
export async function consultarEnaire(lat, lon) {
  const resultados = await Promise.all(
    CAPAS.map(async (c) => {
      try {
        return { capa: c.nombre, ok: true, zonas: leerZonas(await pedir(urlConsultaEnaire(c.id, lat, lon), 15000), c.nombre) };
      } catch (e) {
        return { capa: c.nombre, ok: false, motivo: e.message };
      }
    }),
  );
  return { ...resumenZonas(resultados), motivos: resultados.filter((r) => !r.ok).map((r) => `${r.capa}: ${r.motivo}`) };
}

// Lo que da sombra alrededor de un punto. Por partes: las alturas del IGN (dos
// mallas de 140 KB, un par de segundos) y luego las plantas de Catastro, que en
// ciudad son de 1 a 3 MB y tardan hasta medio minuto. `alLlegar` recibe lo que
// hay en cada momento. Falla solo si no llega nada.
export async function cargarSombras(punto, { signal = null, conCatastro = true, alLlegar }) {
  // El servidor de Catastro a veces corta la conexión a la primera.
  const traer = async (url, ms, leer) => {
    try {
      return leer(await pedirTexto(url, ms, signal));
    } catch (e) {
      if (signal?.aborted || !(e instanceof TypeError)) throw e;
      return leer(await pedirTexto(url, ms, signal));
    }
  };
  const catastro = conCatastro ? traer(urlCatastro(punto), 45000, leerCatastro).then((v) => ({ v }), (e) => ({ e })) : Promise.resolve({ v: null });
  const [ed, ar] = await Promise.allSettled(['edificios', 'arboles'].map((c) => traer(urlAlturas(punto, c), 20000, leerAlturas)));
  const mallas = { edificios: ed.value ?? null, arboles: ar.value ?? null };
  if (signal?.aborted) return;
  if (mallas.edificios || mallas.arboles) alLlegar({ ...juntarAlturas({ ...mallas, catastro: null }), completo: !conCatastro });
  const c = await catastro;
  if (signal?.aborted) return;
  if (c.e && ed.reason) throw ed.reason;
  alLlegar({ ...juntarAlturas({ ...mallas, catastro: c.v ?? null }), completo: true, falloCatastro: Boolean(c.e), falloAlturas: Boolean(ed.reason) });
}

// Las formas de las zonas que tocan un rectángulo, para el mapa. Igual que
// arriba: una capa que falla no tumba las demás, pero se dice cuál faltó.
// ArcGIS corta en resultRecordCount y lo dice con exceededTransferLimit:
// esa capa está «cortada» (faltan zonas), no completa.
export async function cargarFormasEnaire(caja, simplificar, signal = null) {
  const resultados = await Promise.all(
    CAPAS.map(async (c) => {
      try {
        const json = await pedir(urlFormasEnaire(c.id, caja, simplificar), 20000, signal);
        return { capa: c.nombre, ok: true, zonas: leerFormas(json, c.nombre), cortada: json?.exceededTransferLimit === true };
      } catch {
        return { capa: c.nombre, ok: false };
      }
    }),
  );
  const fallidas = resultados.filter((r) => !r.ok).map((r) => r.capa);
  const cortadas = resultados.filter((r) => r.ok && r.cortada).map((r) => r.capa);
  return { zonas: resultados.filter((r) => r.ok).flatMap((r) => r.zonas), fallidas, cortadas, error: fallidas.length === CAPAS.length };
}

// Nubes por altura del punto (se pide al abrir esa sección).
export async function cargarNubesAltura(lat, lon) {
  return leerNubesAltura(await pedir(urlNubesAltura(lat, lon), 20000));
}

// La rejilla de nubes para el mapa: una petición para los 49 puntos.
export async function cargarNubesRejilla(caja, signal = null) {
  const puntos = rejillaNubes(caja, 7);
  return leerNubesRejilla(await pedir(urlNubesRejilla(puntos), 20000, signal), puntos);
}

// El mapa de «dónde se puede volar»: el tiempo de los 49 puntos, juzgado con
// tus ajustes (una petición, y otra con el acuerdo entre modelos: si falla,
// se sigue sin él). En moto no se usa el acuerdo.
export async function cargarRejillaVuelo(caja, { ajustes, kp }) {
  const puntos = rejillaNubes(caja, 7);
  const [tiempo, consensos] = await Promise.all([
    pedir(urlRejillaTiempo(puntos), 25000),
    ajustes.uso === 'moto' ? null : pedirConsenso((modelos) => urlRejillaConsenso(puntos, modelos)).catch(() => null),
  ]);
  return veredictosRejilla(tiempo, puntos, { ajustes, kp, consensos });
}
