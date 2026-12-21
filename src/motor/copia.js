// Copia de seguridad de todo lo tuyo: un fichero JSON con ajustes, lugar,
// favoritos, diario, vuelos planificados, trabajos, oficina y agenda, rutas en moto y preferencias. Sirve
// para cambiar de móvil o de dirección de la app (lo guardado en el
// navegador no viaja solo). Al leerla, cada parte pasa por su validación:
// un fichero roto o manipulado no mete nada raro.

import { ajustesAgenda } from './agenda.js';
import { diarioValido } from './diario.js';
import { MARGEN_DIARIO, planesValidos } from './planificado.js';
import { normalizarAjustes } from './prevision.js';
import { rutasValidas } from './ruta.js';
import { trabajosValidos } from './trabajos.js';

export const MARCA = 'drone-forecast-copia';
const PANTALLAS = ['auto', 'light', 'dark', 'sol'];

/** Un lugar guardado, validado (o null). Lo usa también el arranque: el almacén puede venir roto. */
export const lugarValido = (l) =>
  l && typeof l === 'object' && Number.isFinite(l.lat) && Number.isFinite(l.lon) && Math.abs(l.lat) <= 90 && Math.abs(l.lon) <= 180
    ? { nombre: String(l.nombre ?? '').slice(0, 120), zona: String(l.zona ?? '').slice(0, 120), lat: l.lat, lon: l.lon }
    : null;

/** Favoritos válidos: una lista de lugares, como mucho 50. */
export const favoritosValidos = (f) => (Array.isArray(f) ? f : []).map(lugarValido).filter(Boolean).slice(0, 50);

/** Lo que se guarda en la copia, ya validado (lo que no vale, fuera). */
function validar(d, ahora) {
  return {
    ajustes: normalizarAjustes(d.ajustes && typeof d.ajustes === 'object' ? d.ajustes : {}),
    lugar: lugarValido(d.lugar),
    favoritos: favoritosValidos(d.favoritos),
    diario: diarioValido(d.diario),
    planes: planesValidos(d.planes, ahora, MARGEN_DIARIO),
    trabajos: trabajosValidos(d.trabajos),
    rutas: rutasValidas(d.rutas),
    pantalla: PANTALLAS.includes(d.pantalla) ? d.pantalla : 'auto',
    aviso: d.aviso === true,
    // La oficina y las fechas de la agenda (desde 0.58; las copias de antes no la traen).
    agenda: d.agenda && typeof d.agenda === 'object' ? ajustesAgenda(d.agenda) : null,
  };
}

/** El fichero de la copia (texto JSON) a partir de lo guardado. */
export function crearCopia(datos, { version = '', ahora = Date.now() } = {}) {
  return JSON.stringify({ app: MARCA, version, creada: new Date(ahora).toISOString(), datos: validar(datos, ahora) }, null, 2);
}

/**
 * Lee el fichero de una copia.
 * @returns {{datos: object, resumen: string, creada: string} | {error: string}}
 */
export function leerCopia(texto, ahora = Date.now()) {
  let j;
  try {
    j = JSON.parse(texto);
  } catch {
    return { error: 'El fichero no es una copia de Drone Forecast (no es JSON).' };
  }
  if (!j || j.app !== MARCA || !j.datos || typeof j.datos !== 'object') return { error: 'El fichero no es una copia de Drone Forecast.' };
  const datos = validar(j.datos, ahora);
  const n = (x, uno, varios) => `${x} ${x === 1 ? uno : varios}`;
  const resumen = [
    n(datos.favoritos.length, 'favorito', 'favoritos'),
    n(datos.diario.length, 'vuelo en el diario', 'vuelos en el diario'),
    n(datos.planes.length, 'vuelo planificado', 'vuelos planificados'),
    n(datos.trabajos.length, 'trabajo', 'trabajos'),
    // Las rutas, solo si hay (quien solo vuela no las usa).
    datos.rutas.length ? n(datos.rutas.length, 'ruta en moto', 'rutas en moto') : '',
  ]
    .filter(Boolean)
    .join(', ');
  return { datos, resumen, creada: typeof j.creada === 'string' ? j.creada.slice(0, 10) : '' };
}
