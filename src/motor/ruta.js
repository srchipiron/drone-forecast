// Rutas en moto: por dónde vas, a qué hora pasas por cada sitio y qué tiempo
// hace ALLÍ y ENTONCES. El tiempo se mira en unos pocos puntos del recorrido
// (como las trazas de los trabajos: el modelo tiene celdas de pocos km) y
// cada punto se juzga en la hora a la que llegas a él, con el semáforo de la
// moto (el de construirPrevision con uso 'moto').

import { distanciaKm, limpiarPuntos, longitudKm } from './traza.js';
import { fmtHora } from './unidades.js';
import { fLateral, fSolDeCara } from './moto.js';

export const MAXIMO_RUTAS = 30;
export const MAX_MUESTRAS_RUTA = 12;
const HORA = 3600000;

// Una ruta marcada a mano (tocando el mapa o buscando sitios) va en línea
// recta entre paradas, y la carretera nunca es recta: en España la distancia
// por carretera es de media un 20-40 % más larga que la recta (índice de
// rodeo de la red de carreteras). Se toma 1,3. Un GPX ya sigue la carretera.
export const RODEO_A_MANO = 1.3;

// La DGT recomienda parar cada 2 horas (o cada 200 km) unos 15-20 minutos.
export const DESCANSO_CADA_H = 2;
export const DESCANSO_MIN = 15;

const GRAVEDAD = { ok: 0, 'sin-dato': 0, precaucion: 1, no: 2 };

/**
 * @param {{nombre?: string, puntos: object[], velocidad?: number, fuente?: 'mapa'|'fichero', paradas?: string[]}} d
 *   paradas: el nombre de cada punto marcado a mano (para enseñarlo en la ruta).
 */
export function crearRuta({ nombre = '', puntos, velocidad = 90, fuente = 'mapa', paradas = [] }, ahora = Date.now()) {
  const limpios = limpiarPuntos(puntos);
  const fichero = fuente === 'fichero';
  return {
    id: `r${ahora.toString(36)}${Math.round(Math.random() * 1e6).toString(36)}`,
    nombre: String(nombre || '').trim().slice(0, 80) || 'Ruta sin nombre',
    puntos: limpios,
    velocidad: Math.round(Math.min(130, Math.max(30, Number(velocidad) || 90))),
    fuente: fichero ? 'fichero' : 'mapa',
    paradas: fichero ? [] : (Array.isArray(paradas) ? paradas : []).slice(0, limpios.length).map((x) => String(x ?? '').slice(0, 80)),
    creada: ahora,
  };
}

/** Las rutas guardadas que valen (lo que llega de una copia o de lo guardado, validado). */
export function rutasValidas(lista) {
  if (!Array.isArray(lista)) return [];
  return lista
    .filter((r) => r && typeof r.id === 'string' && /^[\w.-]{1,40}$/.test(r.id) && Array.isArray(r.puntos))
    .map((r) => ({
      id: r.id,
      nombre: String(r.nombre ?? '').slice(0, 80) || 'Ruta sin nombre',
      puntos: limpiarPuntos(r.puntos),
      velocidad: Math.round(Math.min(130, Math.max(30, Number(r.velocidad) || 90))),
      fuente: r.fuente === 'fichero' ? 'fichero' : 'mapa',
      paradas: (Array.isArray(r.paradas) ? r.paradas : []).map((x) => String(x ?? '').slice(0, 80)),
      creada: Number.isFinite(r.creada) ? r.creada : 0,
    }))
    .filter((r) => r.puntos.length >= 2)
    .slice(0, MAXIMO_RUTAS);
}

/** Kilómetros por carretera (estimados si la ruta es a mano). */
export function kmRuta(ruta) {
  return longitudKm(ruta.puntos) * (ruta.fuente === 'fichero' ? 1 : RODEO_A_MANO);
}

/** Horas desde la salida hasta el km dado, con los descansos de la DGT. */
export function horasHasta(km, velocidad) {
  const rodando = km / velocidad;
  const paradas = Math.floor(rodando / DESCANSO_CADA_H - 1e-9);
  return rodando + Math.max(0, paradas) * (DESCANSO_MIN / 60);
}

/** Rumbo inicial de a hacia b, en grados (0 = norte, 90 = este). */
export function rumbo(a, b) {
  const rad = Math.PI / 180;
  const y = Math.sin((b.lon - a.lon) * rad) * Math.cos(b.lat * rad);
  const x = Math.cos(a.lat * rad) * Math.sin(b.lat * rad) - Math.sin(a.lat * rad) * Math.cos(b.lat * rad) * Math.cos((b.lon - a.lon) * rad);
  return ((Math.atan2(y, x) / rad) + 360) % 360;
}

// El rumbo en un punto de la traza: el de unos km alrededor (de ~1 km antes a
// ~1 km después), no el del último segmento, que en un GPX puede ser de
// pocos metros y apuntar a cualquier lado en una curva cerrada.
const TRAMO_RUMBO_KM = 1;
function rumboEn(pts, kms, km) {
  const punto = (objetivo) => {
    const k = Math.max(0, Math.min(objetivo, kms.at(-1)));
    let i = 1;
    while (i < pts.length - 1 && kms[i] < k) i++;
    const d = kms[i] - kms[i - 1];
    const f = d > 0 ? (k - kms[i - 1]) / d : 0;
    return { lat: pts[i - 1].lat + (pts[i].lat - pts[i - 1].lat) * f, lon: pts[i - 1].lon + (pts[i].lon - pts[i - 1].lon) * f };
  };
  const a = punto(km - TRAMO_RUMBO_KM);
  const b = punto(km + TRAMO_RUMBO_KM);
  return distanciaKm(a, b) > 0.01 ? Math.round(rumbo(a, b)) : null;
}

/**
 * Los puntos del recorrido en los que se mira el tiempo, repartidos a lo
 * largo, con el primero y el último, el km (por carretera) de cada uno y el
 * rumbo que llevas al pasar (para el viento de costado).
 * @returns {{lat: number, lon: number, km: number, rumbo: number|null}[]}
 */
export function muestrasRuta(ruta) {
  const pts = ruta.puntos;
  const factor = ruta.fuente === 'fichero' ? 1 : RODEO_A_MANO;
  const total = longitudKm(pts);
  if (total === 0) return [{ lat: pts[0].lat, lon: pts[0].lon, km: 0, rumbo: null }];
  const kms = [0];
  for (let i = 1; i < pts.length; i++) kms.push(kms[i - 1] + distanciaKm(pts[i - 1], pts[i]));
  // Uno cada 10 km como poco (menos no aporta: celdas de pocos km), y no más de MAX_MUESTRAS_RUTA.
  const n = Math.max(2, Math.min(MAX_MUESTRAS_RUTA, Math.floor(total / 10) + 1));
  const objetivos = Array.from({ length: n }, (_, i) => (total * i) / (n - 1));
  const salida = [];
  let acumulado = 0;
  let k = 0;
  for (let i = 1; i < pts.length && k < n; i++) {
    const d = distanciaKm(pts[i - 1], pts[i]);
    while (k < n && objetivos[k] <= acumulado + d + 1e-9) {
      const f = d > 0 ? (objetivos[k] - acumulado) / d : 0;
      const a = pts[i - 1];
      const b = pts[i];
      salida.push({ lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f, km: objetivos[k] * factor });
      k++;
    }
    acumulado += d;
  }
  while (salida.length < n) salida.push({ ...pts.at(-1), km: total * factor });
  return salida.map((m) => ({ lat: Math.round(m.lat * 1e4) / 1e4, lon: Math.round(m.lon * 1e4) / 1e4, km: m.km, rumbo: rumboEn(pts, kms, m.km / factor) }));
}

function horaEn(p, ms) {
  return p.horas.find((h) => ms >= h.ms && ms < h.ms + HORA) ?? null;
}

/**
 * El recorrido saliendo a una hora: cada punto, juzgado en la hora en que pasas.
 * @param {object} ruta
 * @param {{lat: number, lon: number, km: number}[]} muestras  muestrasRuta(ruta)
 * @param {object[]} previsiones  una construirPrevision() (uso 'moto') por muestra, en orden
 * @param {number} salida  ms
 * @returns {{salida: number, llegada: number, estado: string, completo: boolean,
 *   tramos: Array<{km: number, ms: number, lat: number, lon: number, estado: string, hora: object|null, malos: object[]}>,
 *   motivos: string[]}}
 */
export function recorrido(ruta, muestras, previsiones, salida) {
  const tramos = muestras.map((m, i) => {
    const ms = salida + horasHasta(m.km, ruta.velocidad) * HORA;
    const h = previsiones[i] ? horaEn(previsiones[i], ms) : null;
    if (!h) return { km: m.km, ms, lat: m.lat, lon: m.lon, rumbo: m.rumbo ?? null, estado: 'sin-dato', hora: null, lateral: null, extras: [], malos: [] };
    // El semáforo de la hora, más lo que depende de hacia dónde vas: el viento
    // de costado y el sol de cara (este, en el minuto exacto en que pasas).
    const lateral = fLateral(h, m.rumbo, previsiones[i].ajustes?.unidades);
    const extras = [lateral, fSolDeCara(ms, m.lat, m.lon, m.rumbo, h)].filter(Boolean);
    const factores = [...h.factores, ...extras];
    const estado = extras.reduce((e, f) => (GRAVEDAD[f.estado] > GRAVEDAD[e] ? f.estado : e), h.estado);
    return { km: m.km, ms, lat: m.lat, lon: m.lon, rumbo: m.rumbo ?? null, estado, hora: h, lateral, extras, malos: factores.filter((f) => f.estado === estado && estado !== 'ok') };
  });
  const completo = tramos.every((t) => t.hora);
  const peor = tramos.reduce((e, t) => (GRAVEDAD[t.estado] > GRAVEDAD[e] ? t.estado : e), 'ok');
  const motivos = [...new Set(tramos.filter((t) => t.estado === peor && peor !== 'ok').flatMap((t) => t.malos.map((f) => f.nombre)))];
  return { salida, llegada: tramos.at(-1).ms, estado: completo ? peor : 'sin-dato', completo, tramos, motivos };
}

// Cuánto «cuesta» un recorrido: primero el peor tramo; luego cuántos tramos no
// están en verde (mejor una lluvia corta que media ruta mojada). A igualdad,
// el que menos tramos tenga de noche: si llueve todo el día, todas las horas
// empataban y salía la primera, las 00:00.
export function coste(r) {
  return GRAVEDAD[r.estado] * 1000 + r.tramos.reduce((s, t) => s + GRAVEDAD[t.estado] + (t.hora?.solElev < 0 ? 0.01 : 0), 0);
}

/**
 * La mejor hora de salida de cada día (en punto), de la hora en curso en adelante,
 * mientras la previsión cubra la ruta entera. A igual coste, la más temprana.
 * @returns {Array<{clave: string, mejor: object, salidas: object[]}>}  salidas: todas las del día, en orden
 */
export function mejoresSalidas(ruta, muestras, previsiones, ahora = Date.now()) {
  const base = previsiones[0];
  if (!base) return [];
  // Desde la próxima hora en punto: la de las 11:00 ya no vale a las 11:20
  // (para salir ya está «si sales ahora»).
  const desde = Math.ceil(ahora / HORA) * HORA;
  return base.dias
    .map((dia) => {
      const salidas = dia.horas
        .filter((h) => h.ms >= desde)
        .map((h) => recorrido(ruta, muestras, previsiones, h.ms))
        .filter((r) => r.completo);
      if (!salidas.length) return null;
      const mejor = salidas.reduce((a, b) => (coste(b) < coste(a) ? b : a));
      return { clave: dia.clave, mejor, salidas };
    })
    .filter(Boolean);
}

/**
 * La línea de la ruta partida en trozos, cada uno con el estado del punto de
 * previsión más cercano a lo largo del camino (la frontera entre dos puntos,
 * a mitad de camino entre ellos). Los trozos seguidos del mismo estado van
 * juntos, y comparten el punto en que se tocan: la línea no tiene huecos.
 * @param {object} ruta
 * @param {{tramos: Array<{km: number, estado: string}>}} r  un recorrido()
 * @returns {Array<{estado: string, puntos: {lat: number, lon: number}[]}>}
 */
export function trozosRuta(ruta, r) {
  const pts = ruta.puntos;
  const tramos = r?.tramos ?? [];
  if (pts.length < 2 || !tramos.length) return pts.length > 1 ? [{ estado: 'sin-dato', puntos: pts.map(({ lat, lon }) => ({ lat, lon })) }] : [];
  const factor = ruta.fuente === 'fichero' ? 1 : RODEO_A_MANO;
  // Fronteras en km de línea (los km de los tramos son por carretera).
  const fronteras = tramos.slice(1).map((t, i) => (tramos[i].km + t.km) / 2 / factor);
  const estadoEn = (km) => {
    let i = 0;
    while (i < fronteras.length && km >= fronteras[i]) i++;
    return tramos[i].estado;
  };
  const trozos = [];
  const anadir = (estado, a, b) => {
    const ultimo = trozos.at(-1);
    if (ultimo && ultimo.estado === estado) ultimo.puntos.push(b);
    else trozos.push({ estado, puntos: [a, b] });
  };
  let acumulado = 0;
  for (let j = 1; j < pts.length; j++) {
    const a = { lat: pts[j - 1].lat, lon: pts[j - 1].lon };
    const b = { lat: pts[j].lat, lon: pts[j].lon };
    const d = distanciaKm(a, b);
    // Se corta el segmento en cada frontera que caiga dentro.
    let desde = a;
    let kmDesde = acumulado;
    for (const f of fronteras) {
      if (f <= acumulado || f >= acumulado + d) continue;
      const k = (f - acumulado) / d;
      const corte = { lat: a.lat + (b.lat - a.lat) * k, lon: a.lon + (b.lon - a.lon) * k };
      anadir(estadoEn((kmDesde + f) / 2), desde, corte);
      desde = corte;
      kmDesde = f;
    }
    anadir(estadoEn((kmDesde + acumulado + d) / 2), desde, b);
    acumulado += d;
  }
  return trozos;
}

const MARCA = { ok: '✓', precaucion: '!', no: '✕', 'sin-dato': '–' };
const PALABRA = { ok: 'buen momento', precaucion: 'con precaución', no: 'mejor no salir', 'sin-dato': 'sin previsión' };

/**
 * El texto para compartir una ruta (con quien sales a rodar): cómo va si
 * salís ahora o a la hora elegida, la mejor salida de cada día y dónde
 * empieza lo malo.
 * @param {object} ruta
 * @param {object} r  recorrido() de la salida que se enseña
 * @param {Array<{clave: string, mejor: object}>} dias  mejoresSalidas()
 * @param {{zona: string, elegida: boolean, url?: string}} op
 */
export function textoRuta(ruta, r, dias, { zona, elegida = false, url = '' }) {
  const hora = (ms) => fmtHora(ms, zona);
  const dia = (ms) => new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', timeZone: zona }).format(new Date(ms));
  const total = kmRuta(ruta);
  const min = Math.round(horasHasta(total, ruta.velocidad) * 60);
  const dur = min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${String(min % 60).padStart(2, '0')} min` : ''}`;
  const l = [`🏍️ ${ruta.nombre} · ${Math.round(total)} km · ${dur} a ${ruta.velocidad} km/h`];
  const cuando = elegida ? `Saliendo el ${dia(r.salida)} a las ${hora(r.salida)}` : `Saliendo ahora (${hora(r.salida)})`;
  l.push(`${cuando}: ${MARCA[r.estado]} ${PALABRA[r.estado]}, llegada hacia las ${hora(r.llegada)}`);
  const primero = r.estado !== 'ok' ? r.tramos.find((t) => t.estado === r.estado) : null;
  if (primero) l.push(`Ojo desde el km ${Math.round(primero.km)} (hacia las ${hora(primero.ms)}): ${r.motivos.join(', ').toLowerCase()}`);
  if (dias.length) l.push(`Mejor salida: ${dias.slice(0, 3).map((d) => `${dia(d.mejor.salida)} ${hora(d.mejor.salida)} ${MARCA[d.mejor.estado]}`).join(' · ')}`);
  if (url) l.push(url);
  return l.join('\n');
}
