// La pestaña Rutas (modo moto): las rutas guardadas, el tiempo a lo largo de
// cada una en la hora a la que pasas por cada sitio y la mejor hora de salida.
// El juicio de cada hora es el de construirPrevision (uso 'moto'); aquí solo
// se descarga, se guarda y se pinta. Todo lo de fuera, escapado con `esc`.

import { alReves, esCircular, graficasCamino, mejorQue, mejorRutaPorDia, resumenTiempo, resumenViento } from '../motor/camino.js';
import { RACHA_PRECAUCION, vientoRelativo } from '../motor/moto.js';
import { construirPrevision } from '../motor/prevision.js';
import { MAXIMO_RUTAS, crearRuta, horasHasta, kmRuta, mejoresSalidas, muestrasRuta, recorrido, rutasValidas, textoRuta, trozosRuta } from '../motor/ruta.js';
import { MAX_PUNTOS, centroDe, leerTraza, zoomParaVer } from '../motor/traza.js';
import { fmtHora, fmtViento, partesLocales } from '../motor/unidades.js';
import { almacen } from './almacen.js';
import { buscarLugar, cargarPrevisionVarios } from './datos.js';
import { leerFicheroTraza } from './ficheros.js';
import { crearMapa } from './mapa.js';
import { mensajeUbicacion, pedirUbicacion } from './ubicacion.js';

const $ = (s) => document.querySelector(s);
const REFRESCO = 30 * 60000;
const SIMBOLO = { ok: '✓', precaucion: '!', no: '✕', 'sin-dato': '–' };
const ESTADO = { ok: 'Buen momento', precaucion: 'Con precaución', no: 'Mejor no salir', 'sin-dato': 'Sin previsión' };
// De dónde te da el viento en cada tramo, según hacia dónde vas.
const LADO = { cara: 'de cara', cola: 'a favor', derecha: 'de costado por la derecha', izquierda: 'de costado por la izquierda' };
const VELOCIDADES = [40, 50, 60, 70, 80, 90, 100, 110, 120];

/**
 * @param {{esc: (s: any) => string, ajustes: () => object}} deps
 *   ajustes: los de la app ahora (unidades y velocidad de crucero por defecto)
 */
export function crearRutasUI({ esc, ajustes }) {
  let rutas = rutasValidas(almacen.rutas());
  /** Por id de ruta: { estado: 'cargando'|'listo'|'error', meteos, muestras, t, error, clave } */
  const datos = new Map();
  /** Por id de ruta: la salida elegida (ms) o null (ahora). */
  const elegida = new Map();
  let editando = null;
  let dibujo = [];
  let fuente = 'mapa';
  let mapa = null;
  let resultados = [];
  let turnoBusqueda = 0;
  // Cada vez que se abre el diálogo: un GPS que llega tarde no toca otra ruta.
  let turnoDialogo = 0;
  /** Los desplegables abiertos («id:mapa», «id:tramos»): repintar no los cierra. */
  const abiertos = new Set(rutas.length ? [`${rutas[0].id}:camino`] : []);
  /** Las rutas que se están mirando en sentido contrario. */
  const invertidas = new Set();
  /** Por id de ruta: su mapa ({caja, mapa}), que se conserva entre repintados. */
  const mapas = new Map();
  /** Por id de ruta: el último recorrido pintado (lo que colorea su mapa). */
  const pintados = new Map();

  const guardar = () => almacen.guardarRutas(rutas);
  const km = (x) => `${x < 10 ? x.toFixed(1) : Math.round(x)} km`;
  const duracion = (h) => {
    const min = Math.round(h * 60);
    return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${String(min % 60).padStart(2, '0')} min` : ''}`;
  };
  const dia = (ms, zona) => new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', timeZone: zona }).format(new Date(ms));

  // ---------- Datos ----------

  // La previsión de los puntos de la ruta: una sola descarga, y se reutiliza 30 min.
  async function cargar(ruta) {
    const muestras = muestrasRuta(ruta);
    const clave = muestras.map((m) => `${m.lat},${m.lon}`).join(';');
    const d = datos.get(ruta.id);
    if (d && d.clave === clave && (d.estado === 'cargando' || (d.estado === 'listo' && Date.now() - d.t < REFRESCO))) return;
    const conDatos = d?.clave === clave && d.meteos;
    datos.set(ruta.id, { estado: 'cargando', muestras, clave, meteos: conDatos ? d.meteos : null, t: conDatos ? d.t : 0 });
    // Si ya se enseña una previsión, se sigue enseñando mientras llega la nueva: sin repintar.
    if (!conDatos) pintar();
    try {
      const meteos = await cargarPrevisionVarios(muestras, { conConsenso: false });
      if (datos.get(ruta.id)?.clave !== clave) return;
      datos.set(ruta.id, { estado: 'listo', muestras, clave, meteos, t: Date.now() });
    } catch (e) {
      if (datos.get(ruta.id)?.clave !== clave) return;
      datos.set(ruta.id, { ...datos.get(ruta.id), estado: 'error', error: e.message });
    }
    pintar();
  }

  // Una previsión de moto por punto, con la velocidad de ESTA ruta (el frío de
  // la marcha). Cuesta (hasta 12 previsiones de 7 días): se rehace solo si
  // cambian los datos, la velocidad, los ajustes o la hora en curso.
  const memoPrevisiones = new Map();
  function previsiones(ruta, d, ahora) {
    const aj = { ...ajustes(), uso: 'moto', moto: { velocidad: ruta.velocidad } };
    const clave = `${d.t}|${d.clave}|${Math.floor(ahora / 3600000)}|${JSON.stringify(aj)}`;
    const m = memoPrevisiones.get(ruta.id);
    if (m?.clave === clave) return m.valor;
    const valor = d.meteos.map((meteo, i) => construirPrevision({ meteo, lugar: d.muestras[i], ajustes: aj, ahora }));
    memoPrevisiones.set(ruta.id, { clave, valor });
    return valor;
  }

  // ---------- Pintar ----------

  function nombreTramo(ruta, t, i, n) {
    if (i === 0) return ruta.paradas[0] || 'Salida';
    if (i === n - 1) return ruta.paradas.at(-1) || 'Llegada';
    return `km ${Math.round(t.km)}`;
  }

  function tramosHtml(ruta, r, zona) {
    const u = ajustes().unidades;
    return `<ol class="ruta-tramos" aria-label="Tramo a tramo">${r.tramos
      .map((t, i) => {
        const h = t.hora;
        const datosHora = h
          ? [Number.isFinite(h.temp) ? `${Math.round(h.temp)} °C` : '', Number.isFinite(h.viento10) ? `viento ${fmtViento(h.viento10, u)}${LADO[vientoRelativo(h.dir10, t.rumbo)?.lado] ? ` ${LADO[vientoRelativo(h.dir10, t.rumbo).lado]}` : ''}` : '', Number.isFinite(h.probLluvia) ? `lluvia ${h.probLluvia}%` : '']
              .filter(Boolean)
              .join(' · ')
          : 'sin previsión para esa hora';
        const malos = t.malos.map((f) => `${f.nombre}: ${f.valor}${f.detalle ? `. ${f.detalle}` : ''}`).join(' · ');
        return `<li class="${t.estado}"><span>${esc(fmtHora(t.ms, zona))}</span><span class="marca" aria-hidden="true">${SIMBOLO[t.estado]}</span>
          <span><strong>${esc(nombreTramo(ruta, t, i, r.tramos.length))}</strong> <span class="visualmente-oculto">${esc(ESTADO[t.estado])}</span>${esc(datosHora)}${malos ? `<small>${esc(malos)}</small>` : ''}</span></li>`;
      })
      .join('')}</ol>`;
  }

  // Las tres gráficas del camino. Cada una con una sola escala y los mismos km
  // en horizontal; el número exacto de cada sitio sale al tocarlas.
  function caminoHtml(ruta, r, zona) {
    const u = ajustes().unidades;
    const g = graficasCamino(r, { velocidad: ruta.velocidad });
    const t = resumenTiempo(r);
    if (t.tempMax === null) return '<p class="nota">Sin previsión para esa hora.</p>';
    const grados = (a, b) => (Math.round(a) === Math.round(b) ? `${Math.round(a)} °C` : `${Math.round(a)} a ${Math.round(b)} °C`);
    const marchas = g.puntos.map((p) => p.marcha).filter(Number.isFinite);
    const conFrio = g.puntos.some((p) => Number.isFinite(p.marcha) && p.temp - p.marcha >= 1);
    const svg = (dentro, alto = g.alto) => `<svg viewBox="0 0 ${g.ancho} ${alto}" aria-hidden="true">${dentro}<line class="cursor" x1="0" x2="0" y1="0" y2="${alto}" visibility="hidden"/></svg>`;
    const suelo = `<line class="suelo" x1="6" x2="${g.ancho - 6}" y1="${g.alto - 6}" y2="${g.alto - 6}"/>`;
    const flechas = g.puntos
      .map((p) => (p.giro === null ? '' : `<path class="f-camino" transform="translate(${p.x} 10) rotate(${p.giro})" d="M0 6V-5M-3.5 -1.5L0 -6L3.5 -1.5"/>`))
      .join('');
    const v = resumenViento(r);
    const ejes = [0, Math.floor((g.puntos.length - 1) / 2), g.puntos.length - 1].filter((i, k, a) => a.indexOf(i) === k && (k !== 1 || g.puntos.length > 2));
    return `<div class="camino" data-camino="${esc(ruta.id)}">
      <p class="camino-punto" role="status">Toca la gráfica para ver cada punto del camino.</p>
      <div class="camino-graficas" role="group" aria-label="El tiempo a lo largo del camino. Los mismos datos, en «Tramo a tramo».">
        ${svg(g.franjas.map((f) => `<rect class="franja ${f.estado}" x="${f.x}" y="0" width="${f.ancho}" height="8"/>`).join(''), 8)}
        <p class="camino-titulo"><strong>Temperatura</strong> ${esc(grados(t.tempMin, t.tempMax))}${conFrio ? ` · <span class="raya-discontinua">en marcha notas ${esc(grados(Math.min(...marchas), Math.max(...marchas)))}</span>` : ''}</p>
        ${svg(`${conFrio ? `<path class="segunda" d="${g.temp.marcha}"/>` : ''}<path class="principal" d="${g.temp.linea}"/>`)}
        <p class="camino-titulo"><strong>Lluvia</strong> ${t.lluvia === null ? 'sin dato' : `probabilidad de hasta el ${Math.round(t.lluvia)} %`}</p>
        ${svg(`${suelo}${g.lluvia.map((b) => `<rect class="barra" x="${b.x}" y="${b.y}" width="${b.ancho}" height="${b.alto}" rx="1.5"/>`).join('')}`)}
        <p class="camino-titulo"><strong>Viento</strong> <span class="raya-discontinua">rachas de hasta ${esc(fmtViento(t.racha, u))}</span></p>
        ${svg(`${suelo}<line class="umbral" x1="6" x2="${g.ancho - 6}" y1="${g.viento.yPrecaucion}" y2="${g.viento.yPrecaucion}"/><path class="segunda" d="${g.viento.rachas}"/><path class="principal" d="${g.viento.linea}"/>`)}
        ${svg(flechas, 20)}
        <ol class="camino-eje">${ejes.map((i) => `<li>${i === 0 ? '' : `km ${Math.round(g.puntos[i].km)} · `}${esc(fmtHora(g.puntos[i].ms, zona))}</li>`).join('')}</ol>
      </div>
      ${v ? `<p class="camino-viento"><strong>${v.cara} %</strong> del camino con viento de cara, <strong>${v.costado} %</strong> de costado y <strong>${v.cola} %</strong> a favor.</p>` : ''}
      <p class="nota">Las flechas dicen cómo te da el viento yendo hacia arriba: si apunta hacia abajo, te da de cara. La raya naranja son rachas de precaución (${esc(fmtViento(RACHA_PRECAUCION, u))}).</p>
    </div>`;
  }

  // El punto de la gráfica bajo el dedo (o el ratón): su hora y sus números.
  function senalar(caja, clientX) {
    const id = caja.closest('[data-camino]')?.dataset.camino;
    const p = pintados.get(id);
    const ruta = rutas.find((x) => x.id === id);
    if (!p || !ruta) return;
    const u = ajustes().unidades;
    const g = graficasCamino(p.r, { velocidad: ruta.velocidad });
    const { left, width } = caja.querySelector('svg').getBoundingClientRect();
    const x = ((clientX - left) / width) * g.ancho;
    const i = g.puntos.reduce((m, q, k) => (Math.abs(q.x - x) < Math.abs(g.puntos[m].x - x) ? k : m), 0);
    const q = g.puntos[i];
    for (const c of caja.querySelectorAll('.cursor')) {
      c.setAttribute('x1', q.x);
      c.setAttribute('x2', q.x);
      c.setAttribute('visibility', 'visible');
    }
    const datosPunto = [
      Number.isFinite(q.temp) ? `${Math.round(q.temp)} °C${q.temp - q.marcha >= 1 ? ` (en marcha notas ${Math.round(q.marcha)})` : ''}` : '',
      Number.isFinite(q.lluvia) ? `lluvia ${Math.round(q.lluvia)} %${q.mm >= 0.1 ? ` (${q.mm.toFixed(1)} mm/h)` : ''}` : '',
      Number.isFinite(q.viento) ? `viento ${fmtViento(q.viento, u)}${LADO[q.lado] ? ` ${LADO[q.lado]}` : ''}` : '',
      Number.isFinite(q.racha) ? `rachas ${fmtViento(q.racha, u)}` : '',
    ].filter(Boolean);
    caja.parentElement.querySelector('.camino-punto').innerHTML = `<strong>${SIMBOLO[q.estado]} ${esc(nombreTramo(p.ruta, q, i, g.puntos.length))} · ${esc(fmtHora(q.ms, p.zona))}</strong> ${esc(datosPunto.join(' · ') || 'sin previsión')}`;
  }

  // Todas las horas de salida de un día, una al lado de otra, para comparar.
  function horasHtml(ruta, d, sel, zona) {
    const u = ajustes().unidades;
    return `<div class="ruta-horas" data-desliza="${esc(ruta.id)}" role="group" aria-label="Todas las horas de salida de ese día">${d.salidas
      .map((s) => {
        const t = resumenTiempo(s);
        const [a, b] = [Math.round(t.tempMin), Math.round(t.tempMax)];
        return `<button type="button" class="${sel === s.salida ? 'activo' : ''}" aria-pressed="${sel === s.salida}" data-ruta-salida="${esc(ruta.id)}" data-ms="${s.salida}">
          <strong class="${s.estado}"><span aria-hidden="true">${SIMBOLO[s.estado]}</span> ${esc(fmtHora(s.salida, zona))}</strong><span class="visualmente-oculto">${esc(ESTADO[s.estado])}</span>
          <span>${a === b ? a : `${a}–${b}`} °C</span><span>lluvia ${t.lluvia === null ? '—' : `${Math.round(t.lluvia)} %`}</span><span>racha ${esc(fmtViento(t.racha, u))}</span></button>`;
      })
      .join('')}</div>`;
  }

  // Una ruta que estás mirando del revés lo dice en su nombre.
  function nombreConSentido(id) {
    const ruta = rutas.find((r) => r.id === id);
    return invertidas.has(id) ? `${ruta.nombre} (${esCircular(ruta) ? 'al revés' : 'vuelta'})` : ruta.nombre;
  }

  // Con varias rutas: cuál pilla mejor tiempo cada día.
  function cualHtml() {
    const lista = rutas.filter((r) => pintados.get(r.id)?.dias.length).map((r) => ({ id: r.id, dias: pintados.get(r.id).dias }));
    if (lista.length < 2) return '';
    const nombre = nombreConSentido;
    const zona = pintados.get(lista[0].id).zona;
    const todos = mejorRutaPorDia(lista);
    // Solo los días en que importa cuál elijas; los demás, en una línea.
    const distintos = todos.filter((d) => d.mejores.length < d.de);
    const filas = distintos
      .map(
        (d) => `<li><span>${esc(etiquetaDia(d.clave, zona))}</span><span>${d.mejores
          .map((m) => `<button type="button" class="enlace" data-ruta-elegir="${esc(m.id)}" data-ms="${m.mejor.salida}"><strong class="${d.estado}">${SIMBOLO[d.estado]}</strong> ${esc(nombre(m.id))}, a las ${esc(fmtHora(m.mejor.salida, zona))}</button>`)
          .join('')}</span></li>`,
      )
      .join('');
    const resto = !distintos.length ? 'Estos días todas pillan el mismo tiempo: la que más te apetezca.' : `La que pilla mejor tiempo saliendo a su mejor hora. Tócala para verla.${distintos.length < todos.length ? ' Los demás días da igual cuál.' : ''}`;
    return `<h3>¿Qué ruta hago?</h3>${filas ? `<ul class="cual-lista">${filas}</ul>` : ''}<p class="nota">${resto}</p>`;
  }

  function veredictoHtml(r, zona, titulo) {
    const motivo = r.estado === 'ok' ? 'Todo el camino en verde.' : r.motivos.length ? `Por: ${r.motivos.join(', ').toLowerCase()}.` : '';
    // Dónde y cuándo empieza lo malo: el primer tramo con el peor estado.
    const primero = r.estado !== 'ok' ? r.tramos.find((t) => t.estado === r.estado) : null;
    const donde = primero ? ` Desde el km ${Math.round(primero.km)}, hacia las ${fmtHora(primero.ms, zona)}.` : '';
    return `<div class="ruta-veredicto ${r.estado}"><strong>${SIMBOLO[r.estado]} ${esc(titulo)}: ${esc(ESTADO[r.estado])}</strong>
      <span>Llegas hacia las ${esc(fmtHora(r.llegada, zona))}${dia(r.llegada, zona) !== dia(r.salida, zona) ? ` del ${esc(dia(r.llegada, zona))}` : ''}. ${esc(motivo)}${esc(donde)}</span></div>`;
  }

  // «Hoy» y «Mañana» son los de la zona de la ruta.
  function etiquetaDia(clave, zona) {
    const de = (ms) => partesLocales(ms, zona).clave;
    return clave === de(Date.now()) ? 'Hoy' : clave === de(Date.now() + 86400000) ? 'Mañana' : dia(Date.parse(`${clave}T12:00:00Z`), 'UTC');
  }

  function rutaHtml(ruta) {
    const total = kmRuta(ruta);
    const cab = `<h3>${esc(ruta.nombre)}</h3>
      <p class="ruta-datos">${esc(km(total))}${ruta.fuente === 'fichero' ? '' : ' (estimado por carretera)'} · ${esc(duracion(horasHasta(total, ruta.velocidad)))} a ${ruta.velocidad} km/h con paradas</p>`;
    const acciones = `<div class="acciones">${datos.get(ruta.id)?.meteos ? `<button type="button" data-compartir-ruta="${esc(ruta.id)}">Compartir</button>` : ''}<button type="button" class="boton-secundario" data-editar-ruta="${esc(ruta.id)}">Editar</button><button type="button" class="boton-secundario" data-borrar-ruta="${esc(ruta.id)}">Borrar</button></div>`;
    const d = datos.get(ruta.id);
    if (!d || !d.meteos) {
      const texto = d?.estado === 'error' ? `No se pudo descargar el tiempo de la ruta (${d.error}).` : 'Mirando el tiempo a lo largo de la ruta…';
      return `<li class="ruta" data-ruta="${esc(ruta.id)}">${cab}<p class="nota">${esc(texto)}</p>${d?.estado === 'error' ? `<div class="acciones"><button type="button" data-recargar-ruta="${esc(ruta.id)}">Reintentar</button></div>` : ''}${acciones}</li>`;
    }
    const ahora = Date.now();
    const ida = { ruta, muestras: d.muestras, previsiones: previsiones(ruta, d, ahora) };
    const vuelta = alReves(ruta, ida.muestras, ida.previsiones);
    const inv = invertidas.has(ruta.id);
    const [este, otro] = inv ? [vuelta, ida] : [ida, vuelta];
    const ps = este.previsiones;
    const zona = ps[0].zona;
    const dias = mejoresSalidas(este.ruta, este.muestras, ps, ahora);
    // Una salida elegida que ya pasó vuelve a «ahora».
    if ((elegida.get(ruta.id) ?? Infinity) < ahora - 3600000) elegida.delete(ruta.id);
    const sel = elegida.get(ruta.id) ?? null;
    const r = recorrido(este.ruta, este.muestras, ps, sel ?? ahora);
    pintados.set(ruta.id, { r, dias, zona, elegida: sel !== null, ruta: este.ruta });
    // En una ruta circular, al revés es la misma excursión: si pilla mejor
    // tiempo a la misma hora, se dice. (En las demás, es el viaje de vuelta.)
    const circular = esCircular(ruta);
    const mejorOtro = circular && mejorQue(recorrido(otro.ruta, otro.muestras, otro.previsiones, sel ?? ahora), r);
    const titulo = sel === null ? `Si sales ahora (${fmtHora(ahora, zona)})` : `Saliendo el ${dia(sel, zona)} a las ${fmtHora(sel, zona)}`;
    const botones = dias
      .map(
        (x) => `<button type="button" class="${sel === x.mejor.salida ? 'activo' : ''}" data-ruta-salida="${esc(ruta.id)}" data-ms="${x.mejor.salida}">
          <span>${esc(etiquetaDia(x.clave, zona))}</span><strong class="${x.mejor.estado}">${SIMBOLO[x.mejor.estado]} ${esc(fmtHora(x.mejor.salida, zona))}</strong><span>llegas ${esc(fmtHora(x.mejor.llegada, zona))}</span></button>`,
      )
      .join('');
    // El día que se compara hora a hora: el de la salida elegida o el primero.
    const delDia = dias.find((x) => x.salidas.some((q) => q.salida === sel)) ?? dias[0];
    return `<li class="ruta" data-ruta="${esc(ruta.id)}">${cab}
      <div class="ruta-sentido">${inv ? `<span>${circular ? 'En sentido contrario' : 'Viaje de vuelta'}</span>` : ''}<button type="button" class="boton-secundario" aria-pressed="${inv}" data-invertir-ruta="${esc(ruta.id)}">⇄ ${inv ? (circular ? 'Como la marcaste' : 'Ver la ida') : circular ? 'Hacerla al revés' : 'Ver la vuelta'}</button></div>
      ${veredictoHtml(r, zona, titulo)}
      ${mejorOtro ? `<p class="ruta-consejo">⇄ A la misma hora pillas mejor tiempo ${inv ? 'en el otro sentido' : 'haciéndola al revés'}.</p>` : ''}
      ${r.completo ? '' : '<p class="nota">La previsión no llega hasta el final de la ruta a esa hora.</p>'}
      ${dias.length ? `<h4>Mejor hora para salir</h4><div class="ruta-salidas">${botones}</div>` : '<p class="nota">La previsión ya no cubre la ruta entera: prueba más tarde.</p>'}
      ${delDia ? `<h4>${esc(etiquetaDia(delDia.clave, zona))}, hora a hora</h4>${horasHtml(ruta, delDia, sel, zona)}` : ''}
      ${sel === null ? '' : `<div><button type="button" class="enlace" data-ruta-ahora="${esc(ruta.id)}">Ver cómo va si sales ahora</button></div>`}
      <details data-plegar="${esc(ruta.id)}:camino"${abiertos.has(`${ruta.id}:camino`) ? ' open' : ''}><summary>El tiempo por el camino</summary>${caminoHtml(este.ruta, r, zona)}</details>
      <details data-plegar="${esc(ruta.id)}:mapa"${abiertos.has(`${ruta.id}:mapa`) ? ' open' : ''}><summary>Ver en el mapa</summary>
        <div class="mapa mapa-ruta-tarjeta" data-mapa-de="${esc(ruta.id)}"></div>
        <p class="leyenda-ruta"><span class="l-ok">Buen momento</span><span class="l-precaucion">Con precaución</span><span class="l-no">Mejor no salir</span></p>
        <p class="nota">Cada tramo con el tiempo que tendrás al pasar por él${sel === null ? ' si sales ahora' : ''}. Las flechas son el viento: hacia dónde sopla y su fuerza.</p></details>
      <details data-plegar="${esc(ruta.id)}:tramos"${abiertos.has(`${ruta.id}:tramos`) ? ' open' : ''}><summary>Tramo a tramo (${r.tramos.length} puntos)</summary>${tramosHtml(este.ruta, r, zona)}</details>
      ${d.estado === 'error' ? `<p class="nota">No se pudo actualizar: es la previsión de ${esc(fmtHora(d.t, zona))}.</p>` : ''}
      ${acciones}</li>`;
  }

  let pintadoEn = 0;
  function pintar() {
    const lista = $('#lista-rutas');
    if (!lista) return;
    pintadoEn = Date.now();
    pintados.clear();
    // Repintar no mueve lo que estabas mirando: ni las tiras deslizadas ni el foco.
    const deslizado = new Map([...lista.querySelectorAll('[data-desliza]')].map((x) => [x.dataset.desliza, x.scrollLeft]));
    const foco = lista.contains(document.activeElement) ? document.activeElement : null;
    const mismo = foco && ((x) => x.parentElement.className === foco.parentElement.className && JSON.stringify({ ...x.dataset }) === JSON.stringify({ ...foco.dataset }));
    lista.innerHTML = rutas.length ? rutas.map(rutaHtml).join('') : '<li class="nota">Aún no tienes rutas. Crea la primera con «Nueva ruta».</li>';
    const cual = $('#cual-ruta');
    cual.innerHTML = cualHtml();
    cual.hidden = !cual.innerHTML;
    for (const x of lista.querySelectorAll('[data-desliza]')) {
      x.scrollLeft = deslizado.get(x.dataset.desliza) ?? 0;
      // La hora elegida (con el botón del día, por ejemplo), siempre a la vista.
      const activo = x.querySelector('.activo');
      if (!activo) continue;
      const [a, c] = [activo.getBoundingClientRect(), x.getBoundingClientRect()];
      if (a.left < c.left || a.right > c.right) x.scrollLeft += a.left - c.left - (c.width - a.width) / 2;
    }
    if (mismo) [...lista.querySelectorAll('button')].find(mismo)?.focus({ preventScroll: true });
    for (const id of mapas.keys()) if (!rutas.some((r) => r.id === id)) mapas.delete(id);
    for (const hueco of lista.querySelectorAll('[data-mapa-de]')) if (abiertos.has(`${hueco.dataset.mapaDe}:mapa`)) ponerMapa(hueco);
  }

  // El mapa de una ruta, con cada tramo de su color. Se crea la primera vez
  // que se abre (con la caja ya visible, para que sepa su tamaño) y después
  // se mueve a la tarjeta nueva en cada repintado: no se pierde ni el zoom
  // ni lo que se haya movido.
  function ponerMapa(hueco) {
    const id = hueco.dataset.mapaDe;
    const ruta = rutas.find((x) => x.id === id);
    if (!ruta) return;
    let m = mapas.get(id);
    if (m) hueco.replaceWith(m.caja);
    else {
      const { width, height } = hueco.getBoundingClientRect();
      const c = centroDe(ruta.puntos);
      const mapa = crearMapa(hueco, { lat: c.lat, lon: c.lon, z: zoomParaVer(ruta.puntos, width, height), alMarcar: () => mapa.quitarMarca() });
      m = { caja: hueco, mapa };
      mapas.set(id, m);
    }
    const p = pintados.get(id);
    m.mapa.ponerRuta(ruta.puntos, true, trozosRuta(p?.ruta ?? ruta, p?.r));
    const u = ajustes().unidades;
    m.mapa.ponerFlechas(
      (p?.r.tramos ?? [])
        .filter((t) => Number.isFinite(t.hora?.dir10) && Number.isFinite(t.hora?.viento10))
        .map((t) => ({ lat: t.lat, lon: t.lon, rumbo: (t.hora.dir10 + 180) % 360, clase: 'f-camino', texto: fmtViento(t.hora.viento10, u).split(' ')[0] })),
    );
  }

  /** Al abrir la pestaña (o volver a ella): pide lo que falte o haya caducado. */
  function mirar() {
    for (const r of rutas) cargar(r);
    pintar();
  }

  // ---------- Formulario ----------

  function paradasHtml() {
    if (fuente === 'fichero') return `<li>Recorrido importado: ${dibujo.length} puntos</li>`;
    return dibujo.map((p) => `<li>${esc(p.nombre || `${p.lat.toFixed(4)}, ${p.lon.toFixed(4)}`)}</li>`).join('');
  }

  function pintarDibujo() {
    mapa?.ponerRuta(dibujo, true);
    $('#ruta-paradas').innerHTML = paradasHtml();
    $('#ruta-error').textContent = '';
    const v = Number($('#ruta-velocidad').value) || 90;
    if (dibujo.length < 2) {
      $('#ruta-resumen').textContent = dibujo.length ? 'Añade al menos otra parada (la llegada).' : 'Aún sin paradas.';
      return;
    }
    const r = crearRuta({ puntos: dibujo, velocidad: v, fuente });
    const total = kmRuta(r);
    $('#ruta-resumen').textContent = `${km(total)}${fuente === 'fichero' ? '' : ' por carretera (estimado: un 30 % más que en línea recta)'} · unas ${duracion(horasHasta(total, v))} con paradas · el tiempo se mirará en ${muestrasRuta(r).length} puntos.`;
  }

  function anadir(p, nombre = '', centrar = false) {
    // Un toque suelto en el mapa no borra un recorrido importado: hay que
    // vaciarlo antes a propósito.
    if (fuente === 'fichero') {
      $('#ruta-error').textContent = 'Es un recorrido importado: para marcar uno a mano, toca antes «Vaciar».';
      mapa?.quitarMarca?.();
      return;
    }
    if (dibujo.length >= MAX_PUNTOS) return;
    dibujo.push({ lat: Number(p.lat.toFixed(5)), lon: Number(p.lon.toFixed(5)), nombre: String(nombre).slice(0, 80) });
    if (centrar) mapa?.centrar(p.lat, p.lon, Math.max(mapa.zoom(), 10));
    pintarDibujo();
  }

  function abrir(id = null) {
    const ruta = id ? rutas.find((r) => r.id === id) : null;
    editando = ruta?.id ?? null;
    turnoDialogo++;
    fuente = ruta?.fuente ?? 'mapa';
    dibujo = ruta ? ruta.puntos.map((p, i) => ({ ...p, nombre: ruta.paradas[i] ?? '' })) : [];
    $('#titulo-ruta').textContent = ruta ? 'Editar ruta' : 'Nueva ruta';
    $('#ruta-nombre').value = ruta?.nombre ?? '';
    const v = ruta?.velocidad ?? ajustes().moto.velocidad;
    const opciones = [...new Set([...VELOCIDADES, v])].sort((a, b) => a - b);
    $('#ruta-velocidad').innerHTML = opciones.map((x) => `<option value="${x}">${x} km/h</option>`).join('');
    $('#ruta-velocidad').value = String(v);
    $('#ruta-resultados').innerHTML = '';
    $('#ruta-buscar').value = '';
    $('#dlg-ruta').showModal();
    const caja = $('#ruta-mapa');
    const { width, height } = caja.getBoundingClientRect();
    const pts = dibujo.length ? dibujo : [{ lat: 40.2, lon: -3.7 }];
    const c = centroDe(pts);
    const z = dibujo.length > 1 ? zoomParaVer(pts, width, height) : dibujo.length ? 11 : 6;
    if (!mapa) mapa = crearMapa(caja, { lat: c.lat, lon: c.lon, z, alMarcar: (p) => (mapa.quitarMarca(), anadir(p, '')) });
    else mapa.centrar(c.lat, c.lon, z);
    pintarDibujo();
  }

  async function buscar() {
    const n = ++turnoBusqueda;
    const t = $('#ruta-buscar').value.trim();
    const caja = $('#ruta-resultados');
    const coords = t.match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)$/);
    if (coords && Math.abs(Number(coords[1])) <= 90 && Math.abs(Number(coords[2])) <= 180) {
      caja.innerHTML = '';
      $('#ruta-buscar').value = '';
      return anadir({ lat: Number(coords[1]), lon: Number(coords[2]) }, `${Number(coords[1]).toFixed(4)}, ${Number(coords[2]).toFixed(4)}`, true);
    }
    if (t.length < 2) return;
    caja.innerHTML = '<li class="nota">Buscando…</li>';
    try {
      const r = await buscarLugar(t);
      if (n !== turnoBusqueda) return;
      resultados = r;
      caja.innerHTML = r.length
        ? r.map((x, i) => `<li><button type="button" data-ruta-res="${i}">${esc(x.nombre)} <span class="nota">${esc(x.zona)}</span></button></li>`).join('')
        : '<li class="nota">Nada con ese nombre.</li>';
    } catch (e) {
      if (n !== turnoBusqueda) return;
      caja.innerHTML = `<li class="nota">No se pudo buscar (${esc(e.message)}).</li>`;
    }
  }

  async function ubicacion(b) {
    const turno = turnoDialogo;
    const vigente = () => turno === turnoDialogo && $('#dlg-ruta').open;
    if (!navigator.geolocation) return void ($('#ruta-error').textContent = 'Este navegador no da la ubicación: busca el sitio o tócalo en el mapa.');
    b.classList.add('girando');
    try {
      const p = await pedirUbicacion(navigator.geolocation);
      if (vigente()) anadir({ lat: p.coords.latitude, lon: p.coords.longitude }, 'Mi ubicación', true);
    } catch (e) {
      if (vigente()) $('#ruta-error').textContent = mensajeUbicacion(e);
    } finally {
      b.classList.remove('girando');
    }
  }

  async function importar(fichero) {
    if (!fichero) return;
    try {
      const r = leerTraza(await leerFicheroTraza(fichero));
      if (r.error) throw new Error(r.error);
      if (r.puntos.length < 2) throw new Error('trae un solo punto: hace falta un recorrido');
      dibujo = r.puntos.map((p) => ({ ...p, nombre: '' }));
      fuente = 'fichero';
      if (!$('#ruta-nombre').value.trim()) $('#ruta-nombre').value = (r.nombre || fichero.name.replace(/\.[^.]+$/, '')).slice(0, 80);
      const { width, height } = $('#ruta-mapa').getBoundingClientRect();
      const c = centroDe(dibujo);
      mapa?.centrar(c.lat, c.lon, zoomParaVer(dibujo, width, height));
      pintarDibujo();
    } catch (e) {
      $('#ruta-error').textContent = `No se pudo leer «${fichero.name}»: ${e.message}`;
    } finally {
      $('#ruta-fichero').value = '';
    }
  }

  function guardarFormulario(e) {
    e.preventDefault();
    if (dibujo.length < 2) return void ($('#ruta-error').textContent = 'Hacen falta al menos dos paradas: la salida y la llegada.');
    if (!editando && rutas.length >= MAXIMO_RUTAS) return void ($('#ruta-error').textContent = `Como mucho ${MAXIMO_RUTAS} rutas: borra alguna.`);
    const nueva = crearRuta({ nombre: $('#ruta-nombre').value, puntos: dibujo, velocidad: Number($('#ruta-velocidad').value), fuente, paradas: dibujo.map((p) => p.nombre) });
    const antes = rutas;
    if (editando) nueva.id = editando;
    rutas = editando ? rutas.map((r) => (r.id === editando ? nueva : r)) : [nueva, ...rutas];
    if (!guardar()) {
      rutas = antes;
      return void ($('#ruta-error').textContent = 'No se ha guardado: el navegador no deja guardar más datos en este móvil (sin espacio o en modo privado).');
    }
    if (editando) {
      mapas.delete(editando);
      elegida.delete(editando);
      invertidas.delete(editando);
    }
    // La que se acaba de guardar, con sus gráficas a la vista.
    abiertos.add(`${nueva.id}:camino`);
    $('#dlg-ruta').close();
    mirar();
  }

  // ---------- Eventos ----------

  /** Los clics de la página que son de rutas. true si lo ha atendido. */
  function clic(b) {
    const a = b.dataset;
    if (a.accion === 'nueva-ruta') abrir();
    else if (a.accion === 'cerrar-ruta') $('#dlg-ruta').close();
    else if (a.accion === 'ruta-buscar') buscar();
    else if (a.accion === 'ruta-gps') ubicacion(b);
    else if (a.accion === 'ruta-deshacer') (fuente === 'fichero' ? ((dibujo = []), (fuente = 'mapa')) : dibujo.pop(), pintarDibujo());
    else if (a.accion === 'ruta-vaciar') ((dibujo = []), (fuente = 'mapa'), pintarDibujo());
    else if (a.rutaRes !== undefined) {
      const r = resultados[Number(a.rutaRes)];
      if (!r) return true;
      $('#ruta-resultados').innerHTML = '';
      $('#ruta-buscar').value = '';
      anadir(r, r.nombre, true);
    } else if (a.editarRuta) abrir(a.editarRuta);
    else if (a.borrarRuta) {
      const r = rutas.find((x) => x.id === a.borrarRuta);
      if (r && confirm(`¿Borrar la ruta «${r.nombre}»?`)) {
        rutas = rutas.filter((x) => x.id !== r.id);
        datos.delete(r.id);
        guardar();
        pintar();
      }
    } else if (a.rutaSalida) {
      const ms = Number(a.ms);
      elegida.set(a.rutaSalida, elegida.get(a.rutaSalida) === ms ? null : ms);
      pintar();
    } else if (a.rutaAhora) {
      elegida.delete(a.rutaAhora);
      pintar();
    } else if (a.invertirRuta) {
      if (!invertidas.delete(a.invertirRuta)) invertidas.add(a.invertirRuta);
      pintar();
    } else if (a.rutaElegir) {
      elegida.set(a.rutaElegir, Number(a.ms));
      abiertos.add(`${a.rutaElegir}:camino`);
      pintar();
      [...document.querySelectorAll('#lista-rutas .ruta')].find((x) => x.dataset.ruta === a.rutaElegir)?.scrollIntoView({ block: 'start' });
    } else if (a.compartirRuta) compartir(a.compartirRuta, b);
    else if (a.recargarRuta) {
      datos.delete(a.recargarRuta);
      const r = rutas.find((x) => x.id === a.recargarRuta);
      if (r) cargar(r);
    } else return false;
    return true;
  }

  // Con quien sales a rodar: el menú de compartir del móvil o, si no hay, al portapapeles.
  async function compartir(id, boton) {
    const ruta = rutas.find((x) => x.id === id);
    const p = pintados.get(id);
    if (!ruta || !p) return;
    const url = `${location.href.split(/[?#]/)[0]}?uso=moto`;
    const texto = textoRuta({ ...p.ruta, nombre: nombreConSentido(id) }, p.r, p.dias, { zona: p.zona, elegida: p.elegida, url });
    try {
      if (navigator.share) await navigator.share({ title: `Moto Forecast · ${ruta.nombre}`, text: texto });
      else {
        await navigator.clipboard.writeText(texto);
        boton.textContent = 'Copiado';
      }
    } catch {
      /* cerrar el menú de compartir no es un fallo */
    }
  }

  function enlazar() {
    $('#form-ruta').addEventListener('submit', guardarFormulario);
    $('#ruta-buscar').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') (e.preventDefault(), buscar());
    });
    $('#ruta-fichero').addEventListener('change', (e) => importar(e.target.files[0]));
    $('#ruta-velocidad').addEventListener('change', pintarDibujo);
    // toggle no sube por el árbol: se escucha en la fase de captura.
    $('#lista-rutas').addEventListener(
      'toggle',
      (e) => {
        const clave = e.target.dataset?.plegar;
        if (!clave) return;
        if (e.target.open) abiertos.add(clave);
        else abiertos.delete(clave);
        const hueco = e.target.open && e.target.querySelector('[data-mapa-de]');
        if (hueco) ponerMapa(hueco);
      },
      true,
    );
    for (const tipo of ['pointerdown', 'pointermove'])
      $('#lista-rutas').addEventListener(tipo, (e) => {
        const caja = e.target.closest('.camino-graficas');
        if (caja) senalar(caja, e.clientX);
      });
  }

  /**
   * Cada minuto, con la pestaña a la vista: descarga lo caducado (cargar
   * repinta al llegar) y repinta cada 10 min, para que «si sales ahora» y la
   * mejor salida sigan siendo de ahora.
   */
  function tic() {
    for (const r of rutas) cargar(r);
    if (Date.now() - pintadoEn >= 10 * 60000) pintar();
  }

  return { pintar, mirar, tic, clic, enlazar, cuantas: () => rutas.length, releer: () => ((rutas = rutasValidas(almacen.rutas())), mirar()), recargar: () => (datos.clear(), memoPrevisiones.clear(), mirar()) };
}
