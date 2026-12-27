// El texto que se comparte (WhatsApp, correo...): lo esencial de la
// previsión en pocas líneas, para quien no tiene la app.

import { fmtHora, fmtViento } from './unidades.js';

const SIMBOLO = { ok: '✓', precaucion: '!', no: '✕', 'sin-dato': '–' };

// «sáb 31» de una clave AAAA-MM-DD (a mediodía UTC: el día no se mueve por la zona).
const diaCorto = (clave) => new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${clave}T12:00:00Z`));

const VEREDICTO = { ok: 'Se puede volar', precaucion: 'Con precaución', no: 'No volar', 'sin-dato': 'Sin datos' };
const VEREDICTO_MOTO = { ok: 'Buen momento para rodar', precaucion: 'Rueda con precaución', no: 'Mejor no salir', 'sin-dato': 'Sin datos' };

function ventana(d, zona) {
  const v = d?.ventana;
  if (!v) return 'sin ventana';
  return `${fmtHora(v.inicio, zona)}–${fmtHora(v.fin, zona)}${v.estado === 'precaucion' ? ' (con precaución)' : ''}`;
}

// «Turbulencia» → «turbulencia», pero «Índice Kp» → «índice Kp».
const minuscula = (s) => String(s).replace(/^\p{Lu}(?=\p{Ll})/u, (c) => c.toLowerCase());
// «45 km/h O»: en una frase, la O de oeste se lee como «o».
const sinRumbo = (s) => String(s).replace(/ [NSEO]{1,3}$/, '');
const LUZ = { precaucion: 'poca luz', no: 'de noche' };
const LUEGO = { precaucion: 'con precaución', no: 'no volar' };
const LUEGO_MOTO = { precaucion: 'con precaución', no: 'mejor no salir' };

/**
 * «Así hasta las 12:00; luego, no volar: rachas 45 km/h». '' si no hay cambio.
 * @param {object} p  construirPrevision()
 */
export function textoHasta(p) {
  const x = p.hasta;
  if (!x) return '';
  // Los dos primeros: van en orden de importancia (viento, rachas…).
  const causas = x.factores.map((f) => (f.id === 'luz' ? LUZ[f.estado] : `${minuscula(f.nombre)} ${minuscula(f.id === 'viento' ? sinRumbo(f.valor) : f.valor)}`));
  const vistas = causas.length > 2 ? `${causas.slice(0, 2).join(', ')} y ${causas.length - 2} más` : causas.join(' y ');
  return `Así hasta las ${fmtHora(x.ms, p.zona)}; luego, ${(p.ajustes.uso === 'moto' ? LUEGO_MOTO : LUEGO)[x.estado]}: ${vistas}`;
}

/**
 * @param {object} p  construirPrevision()
 * @param {{nombre: string}} lugar
 * @param {string} [url]  dirección de la app, al final
 */
export function textoCompartir(p, lugar, url = '') {
  const u = p.ajustes.unidades;
  const h = p.actual;
  const moto = p.ajustes.uso === 'moto';
  const l = [moto ? `🏍️ ${lugar.nombre} · en moto` : `🚁 ${lugar.nombre} · ${p.dron.nombre} a ${p.ajustes.altitud} m`];
  if (h) {
    const malos = h.factores.filter((f) => f.estado === h.estado && h.estado !== 'ok').map((f) => `${f.nombre.toLowerCase()} ${f.valor}`);
    l.push(`Ahora (${fmtHora(h.ms, p.zona)}): ${(moto ? VEREDICTO_MOTO : VEREDICTO)[h.estado]}${malos.length ? ` — ${malos.join(', ')}` : ''}`);
    l.push(`Viento ${fmtViento(h.vientoAlt, u)}, rachas ${fmtViento(h.rachaAlt, u)}`);
    // Que anochece ya lo dice la ventana de hoy.
    if (p.hasta?.factores.some((f) => f.id !== 'luz')) l.push(textoHasta(p));
  }
  l.push(`Mejor ventana hoy: ${ventana(p.dias[0], p.zona)}`);
  if (p.dias[1]) l.push(`Mañana: ${ventana(p.dias[1], p.zona)}`);
  // Si ni hoy ni mañana hay verde, cuándo es la primera (o que no la hay en toda la previsión).
  const x = p.proxima;
  if (!x) l.push(`Sin ventana en los próximos ${p.dias.length} días`);
  else if (x.k > 1) l.push(`Próxima ventana: ${diaCorto(x.clave)} ${ventana(p.dias[x.k], p.zona)}`);
  if (p.otrosDrones?.length) l.push(`Otros drones ahora: ${p.otrosDrones.map((d) => `${d.nombre} ${SIMBOLO[d.estado]}`).join(', ')}`);
  if (url) l.push(url);
  return l.join('\n');
}
