// Todo el motor trabaja en m/s; esto es solo para enseñarlo.

export const UNIDADES = {
  kmh: { id: 'kmh', nombre: 'km/h', factor: 3.6 },
  ms: { id: 'ms', nombre: 'm/s', factor: 1 },
  kn: { id: 'kn', nombre: 'nudos', factor: 1.943844 },
};

export function fmtViento(ms, unidades = 'kmh') {
  if (!Number.isFinite(ms)) return '—';
  const u = UNIDADES[unidades] ?? UNIDADES.kmh;
  const v = ms * u.factor;
  return `${u.id === 'ms' ? v.toFixed(1) : Math.round(v)} ${u.nombre}`;
}

export const PUNTOS = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];

export function puntoCardinal(grados) {
  if (!Number.isFinite(grados)) return '';
  return PUNTOS[Math.round((((grados % 360) + 360) % 360) / 45) % 8];
}

// «14:00» en la hora del lugar. Una zona rara (de una caché vieja) no congela
// nada: se usa la hora del móvil. Un formateador por zona, reutilizado (se
// llama cientos de veces en cada repintado).
const formatosHora = new Map();

function formatoHora(zona) {
  if (!formatosHora.has(zona)) {
    let f;
    try {
      f = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: zona });
    } catch {
      f = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' });
    }
    formatosHora.set(zona, f);
  }
  return formatosHora.get(zona);
}

export function fmtHora(ms, zona) {
  if (!Number.isFinite(ms)) return '—';
  return formatoHora(zona).format(new Date(ms));
}

// Un instante que Date puede representar: fuera de ahí, darle formato lanza un
// error, y un dato así en una copia editada a mano rompía la pantalla siempre.
export const fechaPosible = (ms) => typeof ms === 'number' && Math.abs(ms) <= 8.64e15;

// La fecha (AAAA-MM-DD) y la hora de un instante en una zona.
const formatosPartes = new Map();
export function partesLocales(ms, zona) {
  let f = formatosPartes.get(zona);
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', { timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
    formatosPartes.set(zona, f);
  }
  const p = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { clave: `${p.year}-${p.month}-${p.day}`, hora: Number(p.hour) };
}
