// Sol y sombras: la tarjeta de fotogrametría (la mejor hora, cada hora con su
// sombra y las cuentas del vuelo) y el simulador de sol sobre el mapa. Las
// cuentas están en src/motor/fotogrametria.js; aquí solo se pinta.

import { posicionSol, tipoLuz } from '../motor/astro.js';
import { CAMARAS, SOL_BIEN, camaraDe, inicioDia, luzDelDia, planFoto, recorridoSol, solDelDia, sombra } from '../motor/fotogrametria.js';
import { esFecha } from '../motor/trabajos.js';
import { fmtHora, partesLocales, puntoCardinal } from '../motor/unidades.js';
import { aunSirve } from '../motor/ventanas.js';
import { crearMapa } from './mapa.js';

const $ = (s) => document.querySelector(s);
const MINUTO = 60000;
const DIA = 24 * 60;
const SIMBOLO = { ok: '✓', precaucion: '!', no: '✕' };
const VEREDICTO = { ok: 'se puede volar', precaucion: 'con precaución', no: 'no vueles' };
const LUZ = { dia: 'De día', dorada: 'Hora dorada', crepusculo: 'Crepúsculo', noche: 'De noche' };
const HACIA = { N: 'el norte', NE: 'el nordeste', E: 'el este', SE: 'el sudeste', S: 'el sur', SO: 'el suroeste', O: 'el oeste', NO: 'el noroeste' };
const num = (v, d = 0) => v.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d });
const metros = (v) => (v >= 1000 ? `${num(v / 1000, 1)} km` : `${num(v, v < 10 ? 1 : 0)} m`);
const largoTexto = (v) => (Number.isFinite(v) ? metros(v) : '—');
const haciaTexto = (g) => HACIA[puntoCardinal(g)];

/**
 * @param {{esc: (s: any) => string, flecha: (g: number) => string, ajustes: () => object,
 *   cambiarFoto: (c: object) => void, lugar: () => object|null, prevision: () => object|null}} deps
 */
export function crearSolUI({ esc, flecha, ajustes, cambiarFoto, lugar, prevision }) {
  // ---------- La tarjeta de fotogrametría ----------

  function pintarTarjeta(p, clave, nombreDia) {
    const caja = $('#foto');
    const dia = p?.dias.find((d) => d.clave === clave);
    caja.hidden = !dia || p.ajustes.uso === 'moto' || p.ajustes.mision !== 'fotogrametria';
    if (caja.hidden) return;
    const { foto } = p.ajustes;
    const camara = camaraDe(foto, p.ajustes.dron);
    const l = lugar();
    const ahora = Date.now();
    const horas = dia.horas.filter((h) => h.ms + 3600000 > ahora);
    const luz = luzDelDia(horas, { ...l, foto, camara, sirve: aunSirve(ahora) });
    const sol = solDelDia(inicioDia(clave, p.zona), l.lat, l.lon);
    $('#foto-dia').textContent = nombreDia;
    const m = luz.mejor;
    const pct = (g) => `${Math.round(g)}°`;
    let texto;
    if (m) {
      const cuando = `${fmtHora(m.inicio, p.zona)}–${fmtHora(m.fin, p.zona)}`;
      const como = m.difusa
        ? 'Cielo cubierto: luz sin sombras marcadas.'
        : `Lo que mida ${num(foto.objeto)} m dará ${metros(m.largo)} de sombra hacia ${haciaTexto(m.hacia)}, con el sol a ${pct(m.elevacion)}.`;
      texto = `<p class="foto-mejor ${esc(m.estado)}"><strong>Mejor hora: ${esc(cuando)}</strong>${m.estado === 'precaucion' ? ' <span>con precaución</span>' : ''}</p><p>${esc(como)}</p>`;
      if (foto.reflejos && m.enFoto) texto += '<p>A esas horas el sol se refleja dentro de la foto, y no hay otra mejor para volar.</p>';
    } else {
      texto = '<p class="foto-mejor no"><strong>Sin hora buena para volar</strong></p>';
    }
    texto += `<p class="nota">El sol llega a su punto más alto a las ${esc(fmtHora(sol.mediodia, p.zona))}, con ${pct(sol.maxima)}${sol.maxima < SOL_BIEN ? `: en esta fecha no pasa de ahí y las sombras serán largas a cualquier hora` : ''}. Si lo vuelas en varios días, hazlo a la misma hora: las sombras caerán igual.</p>`;
    const alto = luz.filas.filter((f) => f.enFoto);
    if (alto.length) texto += `<p class="nota">De ${esc(fmtHora(alto[0].ms, p.zona))} a ${esc(fmtHora(alto.at(-1).ms + 3600000, p.zona))} el sol pasa de ${pct(luz.tope)}: la sombra del dron sale en la foto, con un punto muy claro alrededor, y el agua, el cristal y los plásticos brillan.</p>`;
    $('#foto-resumen').innerHTML = texto;
    $('#foto-horas').innerHTML = luz.filas.length
      ? `<table class="tabla-horas tabla-sol"><thead><tr><th scope="col">Hora</th><th scope="col"><span class="visualmente-oculto">Volar</span></th><th scope="col">Sol</th><th scope="col">Azimut</th><th scope="col">Sombra</th></tr></thead><tbody>${luz.filas
          .map(
            (f) => `<tr class="hora ${esc(f.estado)}${m && f.ms >= m.inicio && f.ms < m.fin ? ` en-ventana v-${esc(m.estado)}` : ''}"><th scope="row">${esc(fmtHora(f.ms, p.zona))}</th>
            <td class="t-estado"><span aria-hidden="true">${SIMBOLO[f.estado] ?? '–'}</span><span class="visualmente-oculto">${esc(VEREDICTO[f.estado] ?? 'sin dato')}</span></td>
            <td>${pct(f.elevacion)}</td><td>${pct(f.azimut)} ${esc(puntoCardinal(f.azimut))}</td>
            <td>${f.difusa ? 'Difusa' : `${flecha((f.hacia + 180) % 360)} ${esc(largoTexto(f.largo))}`}</td></tr>`,
          )
          .join('')}</tbody></table>`
      : '<p class="nota">Ya no queda sol este día.</p>';
    pintarCuentas(foto, camara, p.ajustes.altitud);
  }

  function pintarCuentas(foto, camara, altura) {
    const poner = (sel, v) => { if ($(sel) !== document.activeElement) $(sel).value = v; };
    const sel = $('#foto-camara');
    if (!sel.options.length) sel.innerHTML = [...CAMARAS, { id: 'propia', nombre: 'Otra cámara' }].map((c) => `<option value="${esc(c.id)}">${esc(c.nombre)}</option>`).join('');
    sel.value = camara.id;
    $('#foto-propia').hidden = camara.id !== 'propia';
    for (const c of ['objeto', 'frontal', 'lateral', 'velocidad', 'hectareas']) poner(`#foto-${c}`, foto[c]);
    for (const c of ['sensor', 'focal', 'ancho', 'alto']) poner(`#foto-p-${c}`, foto.propia[c]);
    $('#foto-reflejos').checked = foto.reflejos;
    const r = planFoto(foto, camara, altura);
    const gsd = r.gsd * 100;
    const min = Math.round(r.minutos);
    const filas = [
      ['GSD (tamaño del píxel en el suelo)', `${num(gsd, 2)} cm`],
      ['Cada foto cubre', `${metros(r.huella.ancho)} × ${metros(r.huella.alto)}`],
      ['Distancia entre líneas', metros(r.entreLineas)],
      ['Una foto cada', `${metros(r.entreFotos)} (${num(r.cadaSegundos, 1)} s)`],
      ['Velocidad de obturación', `1/${num(r.obturador)} o más rápida`],
      ['Fotos', num(r.fotos)],
      ['Tiempo en las líneas', min < 60 ? `${Math.max(1, min)} min` : `${Math.floor(min / 60)} h ${min % 60} min`],
    ];
    $('#foto-cuentas').innerHTML = `<h3>A ${esc(altura)} m de altura</h3>
      <dl class="foto-datos">${filas.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>
      ${foto.velocidad > r.maxima ? `<p class="foto-aviso">A ${num(foto.velocidad, 1)} m/s la cámara no llega a tanta foto: como mucho, ${num(r.maxima, 1)} m/s. Las cuentas van con esa velocidad.</p>` : ''}
      <p class="nota">Para otro GSD, vuela a: ${[1, 2, 3, 5].map((c) => `${num(r.alturaPara(c))} m (${c} cm)`).join(' · ')}.</p>
      <p class="nota">Sobre terreno llano y con la cámara hacia abajo. El tiempo no cuenta los giros, el despegue ni el cambio de baterías; las fotos, tampoco las de los bordes. La app de vuelo manda.</p>`;
  }

  // ---------- El simulador ----------

  const NS = 'http://www.w3.org/2000/svg';
  let mapa = null;
  let capa = null;
  let punto = null;
  let fecha = '';
  let minuto = 720;
  let marcha = 0;
  let vista = null;
  // Lo que solo cambia con el día o el sitio: recorridos y horas del sol.
  let delDia = null;

  const zona = () => prevision()?.zona ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const instante = () => delDia.inicio + minuto * MINUTO;

  function calcularDia() {
    const inicio = inicioDia(fecha, zona());
    const de = (f) => recorridoSol(inicioDia(f, zona()), punto.lat, punto.lon);
    const ano = fecha.slice(0, 4);
    delDia = { inicio, camino: de(fecha), verano: de(`${ano}-06-21`), invierno: de(`${ano}-12-21`), sol: solDelDia(inicio, punto.lat, punto.lon) };
  }

  function abrir() {
    const l = lugar();
    if (!l) return;
    punto = { lat: l.lat, lon: l.lon };
    const ahora = partesLocales(Date.now(), zona());
    fecha = ahora.clave;
    $('#sol-objeto').value = ajustes().foto.objeto;
    $('#dlg-sol').showModal();
    calcularDia();
    minuto = Math.min(DIA - 1, Math.max(0, Math.round((Date.now() - delDia.inicio) / MINUTO)));
    // De noche se abre a mediodía solar: con el sol bajo tierra no se ve nada.
    if (posicionSol(instante(), punto.lat, punto.lon).elevacion < 0) minuto = Math.round((delDia.sol.mediodia - delDia.inicio) / MINUTO);
    if (!mapa) {
      mapa = crearMapa($('#sol-mapa'), {
        ...punto,
        z: 18,
        alMarcar: (p) => {
          mapa.quitarMarca();
          punto = { lat: p.lat, lon: p.lon };
          calcularDia();
          pintarSol();
        },
        alPintar: (v) => {
          vista = v;
          pintarMapa();
        },
      });
      capa = document.createElementNS(NS, 'svg');
      capa.setAttribute('class', 'mapa-sol');
      capa.setAttribute('aria-hidden', 'true');
      $('#sol-mapa .mapa-zoom').before(capa);
    } else mapa.centrar(punto.lat, punto.lon, 18);
    pintarSol();
  }

  function pintarSol() {
    if (!delDia) return;
    const z = zona();
    const ms = instante();
    const s = posicionSol(ms, punto.lat, punto.lon);
    const alto = ajustes().foto.objeto;
    const som = sombra(alto, s.elevacion, s.azimut);
    const h = prevision()?.horas.find((x) => ms >= x.ms && ms < x.ms + 3600000);
    // La previsión es la del lugar elegido: si el punto se aleja, no vale.
    const l = lugar();
    const cerca = l && Math.hypot(punto.lat - l.lat, (punto.lon - l.lon) * Math.cos((l.lat * Math.PI) / 180)) < 0.05;
    $('#sol-fecha').value = fecha;
    $('#sol-hora').value = String(minuto);
    $('#sol-hora').setAttribute('aria-valuetext', fmtHora(ms, z));
    $('#sol-reloj').textContent = fmtHora(ms, z);
    const filas = [
      ['Altura del sol', s.elevacion > -0.833 ? `${num(Math.max(0, s.elevacion), 1)}°` : 'Bajo el horizonte'],
      ['Azimut', `${num(s.azimut, 1)}° ${puntoCardinal(s.azimut)}`],
      [`Sombra de ${num(alto, alto % 1 ? 1 : 0)} m`, s.elevacion > 0 ? `${largoTexto(som.largo)} hacia ${haciaTexto(som.hacia)}` : 'Sin sol'],
      ['Luz', LUZ[tipoLuz(s.elevacion)]],
    ];
    if (h && cerca && ajustes().uso !== 'moto') filas.push(['Previsión', `${VEREDICTO[h.estado] ?? 'sin dato'}${Number.isFinite(h.nubes) ? `, nubes ${Math.round(h.nubes)} %` : ''}`]);
    $('#sol-datos').innerHTML = filas.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('');
    const ir = (t, nombre) => (t === null ? '' : `<button type="button" data-sol-ms="${t}"><span>${nombre}</span> ${esc(fmtHora(t, z))}</button>`);
    const { sol } = delDia;
    $('#sol-momentos').innerHTML = ir(sol.salida, 'Amanecer') + ir(sol.mediodia, 'Sol más alto') + ir(sol.doradaTarde, 'Hora dorada') + ir(sol.puesta, 'Ocaso');
    pintarMapa();
  }

  // La brújula del sol, centrada en el punto: el borde es el horizonte y el
  // centro, la vertical. La sombra va a la escala del mapa.
  function pintarMapa() {
    if (!capa || !vista || !delDia) return;
    const { ancho, alto, aPixel, metrosPorPixel } = vista;
    capa.setAttribute('width', String(Math.round(ancho)));
    capa.setAttribute('height', String(Math.round(alto)));
    const [x, y] = aPixel(punto.lat, punto.lon);
    const R = Math.min(ancho, alto) * 0.4;
    const en = (azimut, r) => [x + r * Math.sin((azimut * Math.PI) / 180), y - r * Math.cos((azimut * Math.PI) / 180)].map((v) => v.toFixed(1));
    const cielo = (s) => en(s.azimut, (R * (90 - Math.max(0, s.elevacion))) / 90);
    const linea = (camino) => {
      // Un hueco (sol de medianoche partido por las 00:00) corta la línea.
      let d = '';
      camino.forEach((s, i) => (d += `${i && s.ms - camino[i - 1].ms <= 10 * MINUTO ? 'L' : 'M'}${cielo(s).join(' ')}`));
      return d;
    };
    const s = posicionSol(instante(), punto.lat, punto.lon);
    const objeto = ajustes().foto.objeto;
    const som = sombra(objeto, s.elevacion, s.azimut);
    const [sx, sy] = cielo(s);
    const z = zona();
    let html = `<circle class="s-horizonte" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${R.toFixed(1)}"/>`;
    for (const g of [30, 60]) html += `<circle class="s-anillo" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${((R * (90 - g)) / 90).toFixed(1)}"/>`;
    html += `<path class="s-extremo" d="${linea(delDia.verano)}"/><path class="s-extremo" d="${linea(delDia.invierno)}"/>`;
    for (const t of [delDia.sol.salida, delDia.sol.puesta])
      if (t !== null) {
        const [a, b] = en(posicionSol(t, punto.lat, punto.lon).azimut, R);
        html += `<line class="s-salida" x1="${x.toFixed(1)}" y1="${y.toFixed(1)}" x2="${a}" y2="${b}"/>`;
      }
    html += `<path class="s-camino" d="${linea(delDia.camino)}"/>`;
    for (const c of delDia.camino) {
      if (((c.ms - delDia.inicio) / MINUTO) % 60) continue;
      const [a, b] = cielo(c);
      html += `<circle class="s-hora" cx="${a}" cy="${b}" r="3"/>`;
      if (((c.ms - delDia.inicio) / MINUTO) % 120 === 0) html += `<text class="s-texto" x="${a}" y="${(Number(b) - 8).toFixed(1)}">${esc(fmtHora(c.ms, z).slice(0, 2))}</text>`;
    }
    for (const [g, n] of [[0, 'N'], [90, 'E'], [180, 'S'], [270, 'O']]) {
      const [a, b] = en(g, R + 14);
      html += `<text class="s-cardinal" x="${a}" y="${(Number(b) + 5).toFixed(1)}">${n}</text>`;
    }
    if (s.elevacion > 0) {
      // Más larga que la vista no hace falta: se corta en el borde.
      const px = Math.min(som.largo / metrosPorPixel, Math.hypot(ancho, alto) * 2);
      const [a, b] = en(som.hacia, px);
      html += `<line class="s-sombra" x1="${x.toFixed(1)}" y1="${y.toFixed(1)}" x2="${a}" y2="${b}"/>`;
      html += `<line class="s-rayo" x1="${x.toFixed(1)}" y1="${y.toFixed(1)}" x2="${sx}" y2="${sy}"/>`;
      html += `<circle class="s-sol" cx="${sx}" cy="${sy}" r="11"/>`;
    }
    html += `<circle class="s-punto" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5"/>`;
    capa.innerHTML = html;
  }

  function parar() {
    if (marcha) cancelAnimationFrame(marcha);
    marcha = 0;
    $('#sol-marcha').textContent = 'Ver el día';
    $('#sol-marcha').setAttribute('aria-pressed', 'false');
  }

  // El día entero en unos 12 s, de sol a sol: dos minutos por fotograma a 60 Hz.
  function andar() {
    if (marcha) return parar();
    const { salida, puesta } = delDia.sol;
    const min = (t, def) => (t === null ? def : Math.round((t - delDia.inicio) / MINUTO));
    const a = min(salida, 0);
    const b = min(puesta, DIA - 1);
    if (minuto < a || minuto >= b) minuto = a;
    $('#sol-marcha').textContent = 'Parar';
    $('#sol-marcha').setAttribute('aria-pressed', 'true');
    let antes = performance.now();
    let resto = 0;
    const paso = (t) => {
      resto += ((t - antes) / 12000) * (b - a);
      antes = t;
      const n = Math.floor(resto);
      if (n) {
        resto -= n;
        minuto = Math.min(b, minuto + n);
        pintarSol();
      }
      if (minuto >= b || !$('#dlg-sol').open) return parar();
      marcha = requestAnimationFrame(paso);
    };
    marcha = requestAnimationFrame(paso);
  }

  function enlazar() {
    for (const c of ['objeto', 'frontal', 'lateral', 'velocidad', 'hectareas']) $(`#foto-${c}`).addEventListener('change', (e) => cambiarFoto({ [c]: e.target.value }));
    for (const c of ['sensor', 'focal', 'ancho', 'alto']) $(`#foto-p-${c}`).addEventListener('change', (e) => cambiarFoto({ propia: { ...ajustes().foto.propia, [c]: e.target.value } }));
    $('#foto-reflejos').addEventListener('change', (e) => cambiarFoto({ reflejos: e.target.checked }));
    $('#foto-camara').addEventListener('change', (e) => cambiarFoto({ camara: e.target.value }));
    $('#sol-hora').addEventListener('input', (e) => {
      parar();
      minuto = Number(e.target.value);
      pintarSol();
    });
    $('#sol-fecha').addEventListener('change', (e) => {
      if (!esFecha(e.target.value)) return;
      fecha = e.target.value;
      calcularDia();
      pintarSol();
    });
    $('#sol-objeto').addEventListener('change', (e) => {
      cambiarFoto({ objeto: e.target.value });
      e.target.value = ajustes().foto.objeto;
      pintarSol();
    });
    $('#sol-marcha').addEventListener('click', andar);
    $('#sol-momentos').addEventListener('click', (e) => {
      const b = e.target.closest('[data-sol-ms]');
      if (!b) return;
      parar();
      minuto = Math.round((Number(b.dataset.solMs) - delDia.inicio) / MINUTO);
      pintarSol();
    });
    $('#dlg-sol').addEventListener('close', parar);
    addEventListener('resize', () => $('#dlg-sol').open && mapa?.pintar());
    document.addEventListener('click', (e) => e.target.closest?.('[data-accion="simulador-sol"]') && abrir());
  }

  return { pintarTarjeta, enlazar };
}
