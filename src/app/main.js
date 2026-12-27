// La interfaz. Pinta lo que devuelve construirPrevision(); no decide nada.

import { cielo } from '../motor/cielo.js';
import { capasNubes, celdasEnHora, luzNubes, textoCapas, urlWindyNubes } from '../motor/nubes.js';
import { celdasVeredicto, flechasViento, resumenVeredictos } from '../motor/rejilla.js';
import { sentidoDeslizar } from '../motor/gestos.js';
import { textoCompartir, textoHasta } from '../motor/compartir.js';
import { informeDiagnostico } from '../motor/diagnostico.js';
import { alturasZona, aplica, valorarZonas } from '../motor/enaire.js';
import { VALORACIONES, anadirEntrada, crearEntrada, MEDIDO_MAXIMO, SESGO_NOTABLE, diarioCSV, diarioValido, resumenDiario, vientoMedidoFrentePrevisto } from '../motor/diario.js';
import { graficaDia } from '../motor/grafica.js';
import { DRONES } from '../motor/drones.js';
import { MISIONES, MODOS } from '../motor/misiones.js';
import { leerNovedades, novedadesDesde } from '../motor/novedades.js';
import { crearCopia, favoritosValidos, leerCopia, lugarValido } from '../motor/copia.js';
import { MARGEN_DIARIO, MAXIMO_PLANES, NOMBRE_ESTADO, anadirPlan, crearPlan, cuandoPlan, empeora, fasePlan, fijarAjustesPlanes, huecosPlan, icsPlan, planesValidos, puntosPlan, valorarPlan } from '../motor/planificado.js';
import { construirPrevision, normalizarAjustes, resumenDias } from '../motor/prevision.js';
import { ajustesAgenda, festivosSaltados, duracionTexto as duracion, fijarTrabajo, horaReloj, icsAgenda, organizarAgenda, planesDeAgenda, recorridoDia, textoAgenda } from '../motor/agenda.js';
import { MAXIMO_TRABAJOS, TIPOS_TRABAJO, combinarPrevisiones, crearTrabajo, organizarTodos, planesDeTrabajo, trabajosValidos } from '../motor/trabajos.js';
import { MAX_PUNTOS, centroDe, leerTraza, limpiarPuntos, longitudKm, puntosTiempo, zoomParaVer } from '../motor/traza.js';
import { leerFicheroTraza } from './ficheros.js';
import { crearRutasUI } from './rutas.js';
import { crearSolUI } from './sol.js';
import { UNIDADES, fmtHora as hora, fmtViento } from '../motor/unidades.js';
import { umbralesViento } from '../motor/veredicto.js';
import { RACHA_NO, RACHA_PRECAUCION, VIENTO_NO, VIENTO_PRECAUCION } from '../motor/moto.js';
import { perfilViento } from '../motor/viento.js';
import { VERSION } from '../version.js';
import { almacen } from './almacen.js';
import { ETIQUETA, INTERVALO, comprobarAvisos } from './aviso.js';
import { crearMapa } from './mapa.js';
import { ampliarCaja, cajaDentro } from '../motor/mapa.js';
import { buscarLugar, cargarKp, cargarPrevisionPorPartes, cargarSatelites, cargarFormasEnaire, cargarNubesAltura, cargarNubesRejilla, cargarRejillaVuelo, cargarNovedades, cargarPrevisionVarios, cargarSoloPrevision, consultarEnaire, leerDescarga } from './datos.js';
import { IMPRECISA, mensajeUbicacion, pedirUbicacion, textoPrecision } from './ubicacion.js';

const $ = (s) => document.querySelector(s);
const REFRESCO = 30 * 60000;
// Tras una descarga fallida (sin cobertura), no se reintenta cada minuto:
// cada intento repinta la pantalla y gasta batería y datos.
const REINTENTO = 5 * 60000;

// Para que el estado no dependa solo del color (daltonismo, pleno sol).
const SIMBOLO = { ok: '✓', precaucion: '!', no: '✕', 'sin-dato': '–' };

// Iconos de línea (24×24), mismo trazo que los de la cabecera.
const ICONOS = {
  viento: '<path d="M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8"/>',
  rachas: '<path d="M13 3 6 13h5l-1 8 7-10h-5z"/>',
  lluvia: '<path d="M7 15a5 5 0 1 1 9.6-2H17a3 3 0 0 1 0 6H8a4 4 0 0 1-1-4Z"/><path d="M9 21l1-2M13 21l1-2"/>',
  satelite: '<path d="m13 7 4 4-6 6-4-4z"/><path d="m16 4 4 4-2 2-4-4zM6 14l4 4-2 2-4-4zM15 15a4 4 0 0 1-2 3M19 15a8 8 0 0 1-4 6"/>',
  kp: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  ventana: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/>',
  sol: '<path d="M4 18h16M7 18a5 5 0 0 1 10 0M12 7V4M5.6 10.6 3.5 8.5M18.4 10.6l2.1-2.1"/>',
  zona: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/>',
  correo: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  telefono: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
  enlace: '<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>',
  termometro: '<path d="M10 14V5a2 2 0 1 1 4 0v9a4 4 0 1 1-4 0Z"/><path d="M12 10v6"/>',
  ojo: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  nube: '<path d="M7 15a5 5 0 1 1 9.6-2H17a3 3 0 0 1 0 6H8a4 4 0 0 1-1-4Z"/>',
  modelos: '<path d="M4 18 9 9l4 6 3-4 4 7M4 6h4M4 10h2"/>',
  mision: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="m8 12 3 3 5-6"/>',
  turbulencia: '<path d="M3 8c3-3 5 3 8 0s5-3 8 0M3 13c3-3 5 3 8 0s5-3 8 0M3 18c3-3 5 3 8 0"/>',
  tormenta: '<path d="M7 14a5 5 0 1 1 9.6-2H17a3 3 0 0 1 0 6h-1"/><path d="m12 13-2 4h3l-2 4"/>',
  hielo: '<path d="M12 2v20M4 7l16 10M20 7 4 17M9 4l3 2 3-2M9 20l3-2 3 2"/>',
  amanecer: '<path d="M4 18h16M7 18a5 5 0 0 1 10 0M12 4v5M9 7l3-3 3 3"/>',
};

function icono(nombre) {
  return `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICONOS[nombre]}</svg>`;
}

// «13 km/h» → ['13', 'km/h'], para enseñar el número grande y la unidad pequeña.
function partesViento(ms, u) {
  const t = fmtViento(ms, u);
  const i = t.indexOf(' ');
  return i < 0 ? [t, ''] : [t.slice(0, i), t.slice(i + 1)];
}

const ESTADOS_DRON = {
  ok: { texto: 'Se puede volar', corto: 'Volar' },
  precaucion: { texto: 'Con precaución', corto: 'Ojo' },
  no: { texto: 'No vueles', corto: 'No' },
  'sin-dato': { texto: 'Sin datos', corto: '—' },
};
const ESTADOS_MOTO = {
  ok: { texto: 'Buen momento para rodar', corto: 'Rodar' },
  precaucion: { texto: 'Rueda con precaución', corto: 'Ojo' },
  no: { texto: 'Mejor no salir', corto: 'No' },
  'sin-dato': { texto: 'Sin datos', corto: '—' },
};
// Cambia con el modo (aplicarUso): toda la app dice «volar» o «rodar».
let ESTADOS = ESTADOS_DRON;
const enMoto = () => estado.ajustes?.uso === 'moto';

const CHECKLIST = [
  'Zona geográfica UAS y NOTAM consultados en ENAIRE Drones',
  'Registro de operador vigente y número visible en el dron',
  'Seguro de responsabilidad civil en vigor',
  'Categoría y escenario de la operación claros (abierta / específica)',
  'Permiso del titular del terreno o del cliente',
  'Baterías cargadas y a temperatura, hélices sin daños',
  'Brújula calibrada y punto de regreso (RTH) a altura segura',
  'Zona de despegue despejada y terceros informados',
];

const estado = {
  ajustes: normalizarAjustes(almacen.ajustes()),
  lugar: lugarValido(almacen.lugar()),
  favoritos: favoritosValidos(almacen.favoritos()),
  meteo: null,
  consenso: new Map(),
  conjunto: new Map(),
  relieve: null,
  descargado: 0,
  desdeCache: false,
  // La previsión principal ya está; el acuerdo entre modelos, en camino.
  afinando: false,
  // El viento medido en el aeropuerto cercano (METAR) y lo que contestó cada fuente.
  observacion: null,
  metar: null,
  error: '',
  cargando: false,
  kp: [],
  gnss: { satelites: [], actualizado: null, origen: null },
  dia: null,
  abierta: null,
  fallo: '',
  pedido: 0,
  vecesLugar: 0,
  // Pestaña abierta.
  vista: 'prevision',
  ultimoVeredicto: '',
  // Zonas de ENAIRE del lugar actual: null mientras se consulta.
  enaire: null,
  enaireDe: '',
  // Previsión de cada favorito para su resumen, por «lat,lon»: { meteo, t } o { error, t }.
  favMeteo: new Map(),
  // Último día que el instalador miró los favoritos (aviso de ventana).
  avisoUltimo: '',
  // Trabajos: el que se edita en el formulario y los lugares que ofrece.
  trabajoEditando: null,
  // El día de un trabajo cuya previsión está abierta: { id, clave }.
  trabajoDia: null,
  // Con la agenda ya organizada, el formulario de fechas y base se abre con «Cambiar».
  agendaEditando: false,
  // El día de la agenda abierto en el mapa (su clave), si hay uno.
  agendaMapa: null,
  resultadosTrabajo: [],
  // Los puntos que se van marcando en el mapa del formulario (varios puntos o traza).
  dibujo: [],
};

// En el ordenador caben dos columnas y todo abierto; en el móvil, lo primero que
// se busca tras el veredicto es cuándo se puede volar, y va justo debajo.
const ancha = window.matchMedia('(min-width: 1024px)');
function colocar() {
  const [izquierda, derecha] = [$('.col-ahora'), $('.col-dias')];
  if (ancha.matches) {
    derecha.prepend($('#dias'));
    izquierda.append($('#zonas'), $('#checklist'));
  } else {
    $('#ahora').after($('#dias'));
    derecha.append($('#zonas'), $('#checklist'));
  }
  $('.mas-sol').open = ancha.matches;
}

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function etiquetaDia(clave, k) {
  if (k === 0) return 'Hoy';
  if (k === 1) return 'Mañana';
  const d = new Date(`${clave}T12:00:00Z`);
  return new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', timeZone: 'UTC' }).format(d);
}

function hace(ms) {
  const min = Math.round((Date.now() - ms) / 60000);
  if (min < 1) return 'ahora mismo';
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  return h < 48 ? `hace ${h} h` : `hace ${Math.round(h / 24)} días`;
}

// ---------- Datos ----------

async function descargar() {
  if (!estado.lugar) return;
  // Cada descarga lleva su número: si mientras tanto se pide otra (otro lugar,
  // recargar), la vieja no pisa a la nueva al llegar tarde.
  const n = ++estado.pedido;
  estado.intento = Date.now();
  estado.cargando = true;
  estado.error = '';
  estado.sinRefrescar = false;
  pintar();
  const { lat, lon } = estado.lugar;
  try {
    const conConsenso = !enMoto();
    const { base, resto } = cargarPrevisionPorPartes(lat, lon, { conConsenso });
    const meteo = await base;
    if (n !== estado.pedido) return;
    // Sin nada en pantalla (la primera vez, un sitio nuevo): la previsión
    // principal ya, y el acuerdo entre modelos y los escenarios cuando
    // lleguen (pueden tardar varios segundos con datos móviles). Si ya había
    // una previsión, se espera a tenerlo todo: no se cambia lo completo por
    // algo a medias.
    // Lo guardado de hace más de 3 h también cede: los modelos ya han dado otra
    // pasada, y vale más la principal de ahora que todo lo de ayer.
    if (conConsenso && (!estado.meteo || (estado.desdeCache && Date.now() - estado.descargado > 3 * 3600000))) {
      Object.assign(estado, leerDescarga({ meteo }, estado.lugar), { descargado: Date.now(), desdeCache: false, afinando: true });
      // Guardada ya: si se cierra la app antes de que llegue el resto, queda.
      almacen.guardarCache({ lat, lon, guardado: estado.descargado, meteo });
      pintar();
    }
    const crudo = { meteo, ...(await resto) };
    if (n !== estado.pedido) return;
    Object.assign(estado, leerDescarga(crudo, estado.lugar), { descargado: Date.now(), desdeCache: false, afinando: false });
    almacen.guardarCache({ lat, lon, guardado: estado.descargado, ...crudo });
  } catch (e) {
    if (n !== estado.pedido) return;
    const c = almacen.cache(lat, lon);
    // Ya había previsión en pantalla para este lugar (más nueva que lo
    // guardado o igual): un refresco fallido no la cambia por nada.
    if (c && !(estado.meteo && estado.descargado >= c.guardado)) {
      try {
        Object.assign(estado, leerDescarga(c, estado.lugar), { descargado: c.guardado, desdeCache: true });
      } catch {
        /* caché rota: se queda el error */
      }
    }
    // «Failed to fetch» y compañía es el navegador diciendo que no hay red.
    const sinRed = e instanceof TypeError || e?.name === 'TimeoutError' || e?.name === 'AbortError';
    estado.error = `No se pudo descargar la previsión${sinRed ? ': no hay cobertura o el servicio no contesta' : ` (${e.message})`}.`;
    estado.sinRefrescar = true;
    estado.afinando = false;
  } finally {
    if (n === estado.pedido) {
      estado.cargando = false;
      pintar();
    }
  }
}

function ponerLugar(lugar) {
  estado.vecesLugar++;
  estado.lugar = { nombre: lugar.nombre, zona: lugar.zona ?? '', lat: lugar.lat, lon: lugar.lon };
  almacen.guardarLugar(estado.lugar);
  // La previsión guardada era del lugar anterior: que no lo diga del nuevo.
  estado.desdeCache = false;
  estado.afinando = false;
  estado.meteo = null;
  // Sin esto, tras un fallo en el sitio nuevo se creía reciente (la hora era
  // la del anterior) y no se volvía a pedir al recuperar la cobertura.
  estado.descargado = 0;
  estado.dia = null;
  estado.abierta = null;
  pintarGuardada();
  // El mapa de elegir sitio, al nuevo: seguía en el anterior y con su punto.
  if (mapa) {
    puntoMapa = null;
    mapa.quitarMarca();
    $('#btn-usar-punto').disabled = true;
    $('#punto-zonas').hidden = true;
    $('#punto-mapa').textContent = enMoto() ? 'Toca el mapa en el sitio que quieras mirar.' : 'Toca el mapa donde vas a volar.';
    mapa.centrar(lugar.lat, lugar.lon, Math.max(mapa.zoom(), 13));
  }
  descargar();
  cargarEnaire();
}

// Lo último guardado de este sitio, en pantalla mientras llega lo nuevo.
function pintarGuardada() {
  const c = estado.lugar && almacen.cache(estado.lugar.lat, estado.lugar.lon);
  if (!c) return;
  try {
    Object.assign(estado, leerDescarga(c, estado.lugar), { descargado: c.guardado, desdeCache: true });
    pintar();
  } catch {
    /* rota: se descarga de nuevo */
  }
}

async function usarGPS() {
  if (!navigator.geolocation) {
    estado.error = 'Este navegador no da la ubicación: busca el lugar a mano.';
    pintar();
    return;
  }
  estado.error = '';
  $('#btn-gps').classList.add('girando');
  // Si mientras el GPS busca se elige un lugar a mano, gana el de a mano.
  const antes = estado.vecesLugar;
  try {
    const p = await pedirUbicacion(navigator.geolocation);
    if (estado.vecesLugar !== antes) return;
    // Con un vuelo o un plan a medio apuntar, cambiar de sitio por debajo lo
    // guardaría en otro lugar que el que pone el diálogo.
    if ($('#dlg-vuelo').open || $('#dlg-plan').open) {
      estado.error = 'La ubicación llegó mientras apuntabas un vuelo y no se ha cambiado de sitio: pulsa otra vez el botón de ubicación.';
      pintar();
      return;
    }
    const precision = textoPrecision(p.coords.accuracy);
    ponerLugar({
      nombre: 'Mi ubicación',
      zona: `${p.coords.latitude.toFixed(3)}, ${p.coords.longitude.toFixed(3)}${precision ? ` · ${precision}` : ''}`,
      lat: p.coords.latitude,
      lon: p.coords.longitude,
    });
    if (p.coords.accuracy > IMPRECISA) {
      estado.error = `Ubicación aproximada (${precision}): el móvil no ha dado el GPS fino. Las zonas de ENAIRE pueden no ser las del sitio exacto; si estás cerca del borde de una, marca el punto en el mapa.`;
      pintar();
    }
  } catch (e) {
    estado.error = mensajeUbicacion(e);
    estado.fallo = `Ubicación: código ${e?.code ?? '?'} ${e?.message ?? ''}`.trim();
    // El error se enseña en Previsión: desde otra pestaña no se vería.
    if (estado.vista !== 'prevision' && !document.querySelector('dialog[open]')) cambiarVista('prevision');
    pintar();
  } finally {
    $('#btn-gps').classList.remove('girando');
  }
}

function cambiarAjustes(cambios) {
  const antes = estado.ajustes.uso;
  estado.ajustes = normalizarAjustes({ ...estado.ajustes, ...cambios });
  almacen.guardarAjustes(estado.ajustes);
  sincronizarAviso();
  if (estado.ajustes.uso !== antes) {
    aplicarUso();
    cargarEnaire();
    rutasUI.pintar();
    // Al volver al dron: lo que en moto no se descargaba (Kp, órbitas, consenso).
    if (!enMoto()) {
      cargarDatosDron();
      if (estado.lugar) descargar();
    }
  }
  pintar();
}

// Dron o moto: la misma app con otra cara. Los textos, el color, las
// pestañas y lo que se enseña (data-solo en el HTML) cambian de golpe.
const PESTANAS = { dron: ['prevision', 'trabajos', 'diario', 'ajustes'], moto: ['prevision', 'rutas', 'ajustes'] };
function aplicarUso() {
  const uso = enMoto() ? 'moto' : 'dron';
  document.documentElement.dataset.uso = uso;
  ESTADOS = uso === 'moto' ? ESTADOS_MOTO : ESTADOS_DRON;
  document.title = uso === 'moto' ? 'Moto Forecast' : 'Drone Forecast';
  // Los atajos de las pestañas (1, 2, 3…) van con las que se ven en este uso.
  let n = 0;
  for (const b of document.querySelectorAll('.pestanas [role="tab"]')) {
    if (b.dataset.solo && b.dataset.solo !== uso) b.removeAttribute('aria-keyshortcuts');
    else b.setAttribute('aria-keyshortcuts', String(++n));
  }
  // Instalada desde el modo moto, la app es «Moto Forecast», con su icono
  // y su color (manifest-moto.webmanifest abre siempre en moto).
  $('link[rel="manifest"]')?.setAttribute('href', uso === 'moto' ? 'manifest-moto.webmanifest' : 'manifest.webmanifest');
  $('link[rel="icon"]')?.setAttribute('href', uso === 'moto' ? 'icons/moto.svg' : 'icons/icono.svg');
  $('link[rel="apple-touch-icon"]')?.setAttribute('href', uso === 'moto' ? 'icons/moto-192.png' : 'icons/icono-192.png');
  const h1 = document.querySelector('h1');
  if (h1) h1.textContent = uso === 'moto' ? 'Moto Forecast: ¿hace día de moto?' : 'Drone Forecast: ¿se puede volar?';
  // El diálogo del lugar y su mapa, con las palabras de cada uso.
  const moto = uso === 'moto';
  $('#mapa')?.setAttribute('aria-label', moto ? 'Mapa: arrastra para moverte y toca el punto que quieras' : 'Mapa: arrastra para moverte y toca el punto de vuelo');
  const capaVolar = $('#mapa-nubes-capa option[value="volar"]');
  if (capaVolar) capaVolar.textContent = moto ? 'Dónde hace día de moto' : 'Dónde se puede volar';
  const capaViento = $('#mapa-nubes-capa option[value="viento"]');
  if (capaViento) capaViento.textContent = moto ? 'Viento' : 'Viento a tu altura';
  if (!puntoMapa) $('#punto-mapa').textContent = moto ? 'Toca el mapa en el sitio que quieras mirar.' : 'Toca el mapa donde vas a volar.';
  if (moto) $('#punto-zonas').hidden = true;
  if (mapa) pintarFormasMapa();
  estado.ultimoVeredicto = null;
  if (!PESTANAS[uso].includes(estado.vista)) estado.vista = 'prevision';
}

const rutasUI = crearRutasUI({ esc, ajustes: () => estado.ajustes });
const solUI = crearSolUI({
  esc,
  flecha,
  ajustes: () => estado.ajustes,
  cambiarFoto: (c) => cambiarAjustes({ foto: { ...estado.ajustes.foto, ...c } }),
  lugar: () => estado.lugar,
  prevision,
});

// ---------- Pintar ----------

// La previsión cuesta (satélites, sol de 7 días): se recalcula solo si cambia
// algún dato, el lugar, los ajustes o la hora en curso.
let memo = { clave: null, valor: null };

function prevision() {
  if (!estado.meteo || !estado.lugar) return null;
  const clave = [estado.meteo, estado.consenso, estado.conjunto, estado.relieve, estado.observacion, estado.kp, estado.gnss.satelites, estado.lugar, estado.ajustes, horaEnCurso()];
  if (memo.clave && memo.clave.every((x, i) => x === clave[i])) return memo.valor;
  const valor = construirPrevision({
    meteo: estado.meteo,
    consenso: estado.consenso,
    conjunto: estado.conjunto,
    relieve: estado.relieve,
    observacion: estado.observacion,
    kp: estado.kp,
    satelites: estado.gnss.satelites,
    lugar: estado.lugar,
    ajustes: estado.ajustes,
  });
  memo = { clave, valor };
  return valor;
}

function horaEnCurso() {
  return Math.floor(Date.now() / 3600000);
}

// Fecha local del móvil (AAAA-MM-DD), no la UTC: la lista y el diario cambian
// de día a medianoche, no a la 01:00 o las 02:00.
function hoyLocal() {
  return new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

function chipEstado(e, texto = ESTADOS[e].corto) {
  return `<span class="chip ${e}">${esc(texto)}</span>`;
}

// Cada fila de «Condiciones ahora», como en UAV Forecast: icono, dato, valor
// y su marca. El detalle solo sale cuando algo no está en verde: dice por qué
// (y en lo medido en el aeropuerto, siempre: dice cuánto corrige).
const ICONO_FACTOR = {
  viento: 'viento',
  rachas: 'rachas',
  lluvia: 'lluvia',
  temperatura: 'termometro',
  visibilidad: 'ojo',
  techo: 'nube',
  luz: 'sol',
  kp: 'kp',
  satelites: 'satelite',
  consenso: 'modelos',
  escenarios: 'modelos',
  observado: 'viento',
  turbulencia: 'turbulencia',
  'turbulencia-insp': 'turbulencia',
  tormenta: 'tormenta',
  hielo: 'hielo',
  asfalto: 'hielo',
  frio: 'termometro',
  calor: 'termometro',
  lateral: 'viento',
  'sol-cara': 'sol',
};

// Flecha hacia donde SOPLA el viento: la dirección meteorológica dice de dónde
// viene, y la flecha base (hacia abajo) es justo el viento del norte, 0°.
function flecha(grados) {
  if (!Number.isFinite(grados)) return '';
  return `<svg class="flecha" viewBox="0 0 24 24" aria-hidden="true"><g transform="rotate(${Math.round(grados)} 12 12)"><path d="M12 4v16M6 14l6 6 6-6"/></g></svg>`;
}

// Las condiciones: primero lo que no está en verde (lo peor arriba), que es
// lo que hay que leer; lo que está en verde, plegado debajo con su cuenta.
const ORDEN_FACTOR = { no: 0, precaucion: 1, 'sin-dato': 2, ok: 3 };
// De qué modelos sale el viento interesa una vez, no en cada vistazo: plegado.
function detalleCondicion(f) {
  const m = f.id === 'viento' ? f.detalle.match(/^([^(]+) \((media de [^)]*)\)$/) : null;
  if (!m) return `<span class="c-detalle">${esc(f.detalle)}</span>`;
  return `<span class="c-detalle">${esc(m[1])}</span><details class="c-detalle c-origen"${plegable('origen-viento')}><summary>De dónde sale el dato</summary>${esc(m[2][0].toUpperCase() + m[2].slice(1))}.</details>`;
}

function filaCondicion(f, h) {
  return `<li class="condicion ${f.estado}" data-factor="${esc(f.id)}">
        ${icono(ICONO_FACTOR[f.id] ?? 'mision')}
        <span class="c-nombre">${esc(f.nombre)}</span>
        <span class="c-valor">${f.id === 'viento' ? flecha(h.dirAlt) : ''}${esc(f.valor)}</span>
        <span class="c-marca" aria-hidden="true">${SIMBOLO[f.estado]}</span><span class="visualmente-oculto">${ESTADOS[f.estado].corto}</span>
        ${f.detalle && (f.estado !== 'ok' || f.id === 'observado') ? detalleCondicion(f) : ''}
      </li>`;
}

function listaCondiciones(h) {
  const orden = [...h.factores].sort((a, b) => ORDEN_FACTOR[a.estado] - ORDEN_FACTOR[b.estado]);
  // «Sin dato» no decide la hora: va con las verdes, plegado.
  const malos = orden.filter((f) => f.estado === 'no' || f.estado === 'precaucion');
  const verdes = orden.filter((f) => f.estado === 'ok' || f.estado === 'sin-dato');
  const sinDato = verdes.some((f) => f.estado === 'sin-dato');
  const resumen = malos.length ? `${verdes.length} condiciones más, en verde${sinDato ? ' o sin dato' : ''}` : `Todas en verde${sinDato ? ' o sin dato' : ''} (${verdes.length})`;
  const plegadas = verdes.length ? `<details class="condiciones-verdes"><summary>${resumen}</summary><ul class="condiciones">${verdes.map((f) => filaCondicion(f, h)).join('')}</ul></details>` : '';
  return `${malos.length ? `<ul class="condiciones">${malos.map((f) => filaCondicion(f, h)).join('')}</ul>` : ''}${plegadas}`;
}

// «☀️ Despejado · 18 °C», como la cabecera de UAV Forecast.
function lineaCielo(h, conCapas = false) {
  const c = cielo(h.codigo, h.solElev >= -0.833);
  const t = Number.isFinite(h.temp) ? `${Math.round(h.temp)} °C` : '';
  if (!c && !t) return '';
  // Las capas de nubes y su luz, solo en el detalle de una hora (en el cartel estorban).
  const luz = conCapas ? luzNubes(h) : null;
  const capas = luz ? `<p class="nota luz-nubes">Nubes: bajas ${h.nubesBajas ?? '—'} % · medias ${h.nubesMedias ?? '—'} % · altas ${h.nubesAltas ?? '—'} %. ${esc(luz.texto)}.</p>` : '';
  return `<p class="cielo">${c ? `<span aria-hidden="true">${c.icono}</span> ${esc(c.texto)}` : ''}${c && t ? ' · ' : ''}${esc(t)}</p>${capas}`;
}

// «Próxima ventana»: la de hoy si queda; si no, el primer día con verde, y
// tocarla lleva a ese día en la tabla.
function filaProxima(p) {
  const x = p.proxima;
  const clase = x ? x.ventana.estado : 'no';
  if (!x) return `<li class="fila ventana-hoy no">${icono('ventana')}<span>Próxima ventana</span><strong>Ninguna en ${p.dias.length} días</strong></li>`;
  const texto = `${etiquetaDia(x.clave, x.k)} · ${hora(x.ventana.inicio, p.zona)}–${hora(x.ventana.fin, p.zona)}${x.ventana.estado === 'precaucion' ? ' · con precaución' : ''}`;
  return `<li class="fila ventana-hoy ${esc(clase)}">${icono('ventana')}<span>Próxima ventana</span>
    <strong><button type="button" class="enlace" data-dia="${esc(x.clave)}" data-ir="horas">${esc(texto)} ›</button></strong></li>`;
}

// Hasta dónde se va cómodo y el límite: los del dron o, en moto, los suyos.
const umbrales = (p) => (p.ajustes.uso === 'moto' ? { comodo: VIENTO_PRECAUCION, limite: VIENTO_NO } : umbralesViento(p));

// El viento y las rachas de ahora frente al límite, en dos barras. Con
// atributos y no estilos: la CSP no deja estilos en línea.
// Donde se decide, si tus vuelos dicen que aquí se queda corta o larga. No
// corrige el semáforo: son pocos vuelos y cada sitio es distinto.
function notaMedido(u) {
  const m = vientoMedidoFrentePrevisto(diarioValido(almacen.diario()));
  return m.faltan || Math.abs(m.sesgo) < SESGO_NOTABLE ? '' : `<p class="nota viento-tuyo">En tus ${m.n} vuelos medidos sopló ${esc(masOMenos(m, u))}.</p>`;
}

function vientosAhora(h, p) {
  const { comodo, limite } = umbrales(p);
  const u = p.ajustes.unidades;
  const moto = p.ajustes.uso === 'moto';
  const limiteRacha = moto ? RACHA_NO : limite;
  const tope = Math.max(limite, limiteRacha) * 1.25;
  const pct = (v) => `${Math.min(100, Math.max(0, (v / tope) * 100)).toFixed(1)}%`;
  const estadoDe = (id) => h.factores.find((f) => f.id === id)?.estado ?? 'sin-dato';
  const fila = (nombre, v, estadoV, comodoV, limiteV) => {
    if (!Number.isFinite(v)) return '';
    const [n, unidad] = partesViento(v, u);
    return `<li class="${esc(estadoV)}"><span class="v-nombre">${esc(nombre)}</span><span class="v-valor">${esc(n)} <small>${esc(unidad)}</small></span>
      <svg class="v-barra" aria-hidden="true"><rect class="pista" y="4" width="100%" height="10" rx="5"/><rect class="lleno" y="4" width="${pct(v)}" height="10" rx="5"/><rect class="marca-comodo" x="${pct(comodoV)}" y="4" width="2" height="10"/><rect class="marca-limite" x="${pct(limiteV)}" y="0" width="3" height="18" rx="1"/></svg></li>`;
  };
  const filas = fila(`Viento a ${moto ? 10 : p.ajustes.altitud} m`, h.vientoAlt, estadoDe('viento'), comodo, limite) + fila('Rachas', h.rachaAlt, estadoDe('rachas'), moto ? RACHA_PRECAUCION : limite * 0.8, limiteRacha);
  if (!filas) return '';
  return `<ul class="vientos">${filas}<li><p class="nota">${moto ? `Raya larga: mejor no salir (viento ${esc(fmtViento(limite, u))}, rachas ${esc(fmtViento(limiteRacha, u))}). Raya corta: precaución.` : `La raya larga es el límite de tu dron: ${esc(fmtViento(limite, u))}. La corta, hasta donde vas cómodo.`}</p>${moto ? '' : notaMedido(u)}</li></ul>`;
}

function pintarAhora(p) {
  const el = $('#ahora');
  if (!estado.lugar) {
    el.className = 'tarjeta veredicto';
    el.innerHTML = enMoto()
      ? `<p class="grande">¿Por dónde vas a rodar?</p><p>Elige un lugar o usa tu ubicación para ver si hace día de moto. Para un viaje entero, crea una ruta en la pestaña Rutas.</p>
      <div class="acciones"><button type="button" data-accion="lugar">Buscar lugar</button><button type="button" data-accion="gps">Usar mi ubicación</button></div>`
      : `<p class="grande">¿Dónde vas a volar?</p><p>Elige un lugar o usa tu ubicación para ver si se puede volar.</p>
      <div class="acciones"><button type="button" data-accion="lugar">Buscar lugar</button><button type="button" data-accion="gps">Usar mi ubicación</button></div>`;
    return;
  }
  if (!p) {
    el.className = 'tarjeta veredicto';
    el.innerHTML = `<p class="grande">${estado.cargando ? 'Descargando previsión…' : 'Sin previsión'}</p>`;
    return;
  }
  const h = p.actual ?? p.horas.find((x) => x.ms > Date.now());
  if (!h) {
    el.className = 'tarjeta veredicto';
    el.innerHTML = `<p class="grande">Sin previsión para ahora</p>
      <p>La previsión guardada ya no cubre la hora actual${estado.descargado ? ` (es de ${esc(hace(estado.descargado))})` : ''}. Necesitas cobertura para descargar una nueva.</p>
      <div class="acciones"><button type="button" data-accion="recargar">Reintentar</button></div>`;
    return;
  }
  const malos = h.factores.filter((f) => f.estado === h.estado && h.estado !== 'ok');
  const moto = p.ajustes.uso === 'moto';
  const razon = h.estado === 'ok' ? (moto ? 'Todo en verde para rodar.' : 'Todo en verde para tu dron.') : malos.map((f) => `${f.nombre}: ${f.valor}`).join(' · ');
  // Con muchos motivos, en el cartel solo los nombres: los números están justo
  // debajo. El lector de pantalla oye la razón entera.
  const corta = malos.length > 2 ? listaY(malos.map((f, i) => (i ? f.nombre.toLowerCase() : f.nombre))) : razon;
  const hoy = p.dias[0];
  // Estando ya en el sitio: cuánto aguanta esto y por qué se acaba.
  const hasta = p.actual ? textoHasta(p) : '';
  el.className = `tarjeta veredicto ${h.estado}`;
  el.innerHTML = `
    <div class="cartel">
      <span class="simbolo" aria-hidden="true">${SIMBOLO[h.estado]}</span>
      <div>
        <p class="grande">${ESTADOS[h.estado].texto}</p>
        <p class="razon">${esc(corta)}</p>
        <p class="cuando">${p.actual ? 'Ahora' : 'Próxima hora'} · ${esc(hora(h.ms, p.zona))} · ${moto ? `en moto a ${esc(p.ajustes.moto.velocidad)} km/h` : `${esc(p.dron.nombre)} a ${esc(p.ajustes.altitud)} m`}</p>
        ${hasta ? `<p class="hasta">${esc(hasta)}</p>` : ''}
        ${lineaCielo(h)}
      </div>
    </div>
    ${vientosAhora(h, p)}
    <h2>Condiciones ahora</h2>
    ${listaCondiciones(h)}
    ${moto ? '' : filaOtrosDrones(p)}
    <ul class="filas">
      ${filaProxima(p)}
      ${moto ? '' : filaZonas(p)}
      <li class="fila sol">${icono('amanecer')}<span>Amanecer · ocaso</span>
        <strong>${esc(hora(hoy?.sol.salida, p.zona))} · ${esc(hora(hoy?.sol.puesta, p.zona))}</strong></li>
      ${moto ? '' : `<li class="fila sol">${icono('sol')}<span>Hora dorada, ${esc(hora(hoy?.sol.doradaTarde, p.zona))}</span>
        <strong><button type="button" class="enlace" data-accion="simulador-sol">Sol y sombras ›</button></strong></li>`}
    </ul>
    <div class="acciones acciones-ahora">
      ${moto ? '' : `<button type="button" data-accion="volado" data-ms="${h.ms}">He volado</button>`}
      <button type="button" data-accion="compartir">Compartir</button>
      ${moto ? '<button type="button" data-accion="ir-rutas">Planear una ruta</button>' : '<button type="button" data-accion="planificar">Planificar vuelo</button>'}
      ${!moto && p.ajustes.modo === 'profesional' ? '<button type="button" data-accion="informe" aria-label="Informe para el cliente">Informe</button>' : ''}
    </div>`;
  // El lector de pantalla solo oye el veredicto cuando cambia, no cada minuto.
  const anuncio = `${h.ms}-${h.estado}`;
  if (anuncio !== estado.ultimoVeredicto) {
    estado.ultimoVeredicto = anuncio;
    $('#anuncio').textContent = `${ESTADOS[h.estado].texto}. ${razon}${hasta ? `. ${hasta}` : ''}`;
  }
}

const MAPA_ENAIRE = '<a href="https://drones.enaire.es/" target="_blank" rel="noopener noreferrer">mapa de ENAIRE Drones</a>';

// ---------- Zonas UAS (ENAIRE) ----------

// Color de una zona: por lo dura que es su restricción; gris si a tu altura no te afecta.
const CLASE_NIVEL = { 3: 'no', 2: 'precaucion', 1: 'precaucion', 0: 'ok' };
const claseZona = (z) => (z.aplica === 'no' ? 'sin-dato' : (CLASE_NIVEL[z.restriccion.nivel] ?? 'precaucion'));

// `vistos`: los destacados ya enseñados (el CTR y la ATZ suelen repetir la misma frase).
function zonaHtml(z, altitud, vistos = new Set()) {
  const clase = claseZona(z);
  const chip = z.aplica === 'no' ? `No te afecta a ${altitud} m` : z.aplica === 'quiza' ? `¿${z.restriccion.texto}?` : z.restriccion.texto;
  const datos = [alturasZona(z), z.clase && !z.nombre.startsWith(z.clase) ? z.clase : '', z.motivos.join(', '), z.horario ?? ''].filter(Boolean);
  // Contactos que se tocan: correo, teléfono y los enlaces https del mensaje (ya filtrados en el motor).
  const contactos = [
    ...z.emails.map((e) => `<a class="contacto" href="mailto:${esc(e)}">${icono('correo')}<span>${esc(e)}</span></a>`),
    ...z.telefonos.map((t) => `<a class="contacto" href="tel:${esc(t.replace(/[^\d+]/g, ''))}">${icono('telefono')}<span>${esc(t)}</span></a>`),
    ...z.enlaces.map((e) => `<a class="contacto" href="${esc(e.url)}" target="_blank" rel="noopener noreferrer">${icono('enlace')}<span>${esc(e.texto)}</span></a>`),
  ].join('');
  // Plegada: a la vista, qué pide, cómo se llama y de qué altura a qué altura;
  // al tocarla, lo que dice ENAIRE y a quién llamar.
  const destacado = z.aplica !== 'no' && z.destacado && !vistos.has(z.destacado) && vistos.add(z.destacado) ? `<p class="zona-destacado">${esc(z.destacado)}</p>` : '';
  return `<li class="zona ${clase}"><details${plegable(`zona:${z.capa ?? ''}:${z.id ?? ''}:${z.nombre}`)}>
    <summary><span class="zona-cabecera"><span class="chip ${clase}">${esc(chip)}</span> <strong>${esc(z.nombre)}</strong></span>
    <span class="zona-datos">${esc(datos.join(' · '))}</span></summary>
    ${destacado}
    ${contactos ? `<div class="zona-contactos">${contactos}</div>` : ''}
    ${z.texto.length ? `<div class="zona-texto">${z.texto.map((t) => `<p>${esc(t)}</p>`).join('')}</div>` : ''}
  </details></li>`;
}

// Lo que dice el resumen de arriba, y la fila corta del cartel.
function resumenZonasUAS(p) {
  const z = estado.enaire;
  const alt = p.ajustes.altitud;
  if (!z) return { clase: 'sin-dato', titulo: 'Consultando ENAIRE…', corto: 'Consultando…' };
  if (z.estado === 'error') return { clase: 'sin-dato', titulo: 'No se pudo consultar ENAIRE', sub: `Míralo en el ${MAPA_ENAIRE} antes de volar.`, corto: 'Sin datos' };
  const v = valorarZonas(z.zonas, { altitud: alt, elevacion: estado.meteo?.elevacion ?? null });
  const n = v.zonas.length;
  const k = v.afectan.length;
  const libre = v.libreHasta > 0 && v.libreHasta < alt ? ` Por debajo de ${v.libreHasta} m no te afecta ninguna.` : '';
  const quiza = v.afectan.some((x) => x.aplica === 'quiza') ? ' Alguna va referida al nivel del mar y no se pudo comprobar con el terreno: revísala.' : '';
  const plural = (x, s, p) => `${x} ${x === 1 ? s : p}`;
  let r;
  if (!n) r = { clase: 'ok', titulo: 'No consta en ninguna zona UAS', sub: `Revisa igualmente NOTAM y zonas temporales en el ${MAPA_ENAIRE}.`, corto: 'Sin zonas' };
  else if (!k) {
    const desde = Math.min(...v.zonas.map((x) => x.inferior.m ?? 0));
    r = { clase: 'ok', titulo: `A ${alt} m no te afecta ninguna zona UAS`, sub: `Aquí ${n === 1 ? 'hay una zona' : `hay ${n} zonas`}, pero empiezan más arriba (desde ${desde} m).`, corto: 'No te afecta' };
  } else if (v.peor.nivel >= 3) r = { clase: 'no', titulo: `Prohibido volar a ${alt} m`, sub: `${plural(k, 'zona te afecta', 'zonas te afectan')}.${libre}${quiza}`, corto: 'Prohibido' };
  else if (v.peor.nivel === 2) r = { clase: 'precaucion', titulo: `Necesitas autorización a ${alt} m`, sub: `${plural(k, 'zona te afecta', 'zonas te afectan')}.${libre}${quiza}`, corto: `Autorización (${k})` };
  else r = { clase: 'precaucion', titulo: `Vuelo con condiciones a ${alt} m`, sub: `${plural(k, 'zona te afecta', 'zonas te afectan')}.${libre}${quiza}`, corto: `Condiciones (${k})` };
  if (z.estado === 'incompleto' || z.fallidas?.length) r.sub = `${r.sub ?? ''} Alguna capa de ENAIRE no respondió: puede faltar alguna zona.`.trim();
  return { ...r, v };
}

function filaZonas(p) {
  const r = resumenZonasUAS(p);
  return `<li class="fila zonas-fila ${r.clase}">${icono('zona')}<span>Zonas UAS</span><strong><a class="enlace" href="#zonas">${esc(r.corto)} ›</a></strong></li>`;
}

function pintarZonas(p) {
  const el = $('#zonas');
  el.hidden = !estado.lugar || !p;
  if (el.hidden) return;
  const r = resumenZonasUAS(p);
  const alt = p.ajustes.altitud;
  const zonas = r.v?.zonas ?? [];
  const afectan = zonas.filter((z) => z.aplica !== 'no');
  const otras = zonas.filter((z) => z.aplica === 'no');
  const vistos = new Set();
  el.innerHTML = `<h2 id="titulo-zonas">Zonas UAS · ENAIRE</h2>
    <div class="zonas-resumen ${r.clase}">${icono('zona')}<div><p class="zonas-titulo">${esc(r.titulo)}</p>${r.sub ? `<p class="nota">${r.sub.includes('<a ') ? r.sub : esc(r.sub)}</p>` : ''}</div></div>
    ${afectan.length ? `<ul class="lista-zonas">${afectan.map((z) => zonaHtml(z, alt, vistos)).join('')}</ul>` : ''}
    ${otras.length ? `<details class="zonas-otras"${plegable('zonas-otras')}><summary>${otras.length === 1 ? 'Una zona no te afecta' : `${otras.length} zonas no te afectan`} a ${alt} m</summary><ul class="lista-zonas">${otras.map((z) => zonaHtml(z, alt)).join('')}</ul></details>` : ''}
    ${zonas.length ? `<p class="nota">Las alturas y textos son de ENAIRE. Consulta también NOTAM y zonas temporales en el ${MAPA_ENAIRE}.</p>` : ''}`;
}

async function cargarEnaire() {
  // En moto no hay zonas de vuelo que mirar.
  if (!estado.lugar || enMoto()) return;
  const clave = `${estado.lugar.lat},${estado.lugar.lon}`;
  // Ya consultado y con respuesta completa: no se repite. Tras un fallo, sí.
  if (estado.enaireDe === clave && estado.enaire && !['error', 'incompleto'].includes(estado.enaire.estado)) return;
  estado.enaireDe = clave;
  estado.enaire = null;
  estado.enaireIntento = Date.now();
  const r = await consultarEnaire(estado.lugar.lat, estado.lugar.lon);
  if (estado.enaireDe !== clave) return; // el lugar cambió mientras tanto
  estado.enaire = r;
  pintar();
}

function pintarDias(p) {
  const el = $('#dias');
  if (!p) {
    el.innerHTML = '';
    return;
  }
  if (!p.dias.some((d) => d.clave === estado.dia)) estado.dia = p.dias[0]?.clave ?? null;
  const ahora = Date.now();
  // Todas las filas, a la misma escala de 24 h: a un día al que le faltan
  // horas (el último), su hueco.
  const horaDe = (h) => Number(hora(h.ms, p.zona).slice(0, 2));
  const hueco = (n) => '<i class="fuera"></i>'.repeat(Math.max(0, n));
  const soloPorLuz = (h) => h.estado !== 'ok' && h.factores.every((f) => f.id === 'luz' || (f.estado !== 'no' && f.estado !== 'precaucion'));
  el.innerHTML = p.dias
    .map((d, k) => {
      const v = d.ventana;
      const e = v ? v.estado : 'no';
      // Compacto para que quepan cuatro por fila: «10–14 h» (las ventanas van por horas enteras).
      const corta = v ? `${hora(v.inicio, p.zona).slice(0, 2)}–${hora(v.fin, p.zona).slice(0, 2).replace(/^00$/, '24')} h` : enMoto() ? 'No salir' : 'Sin vuelo';
      const larga = v ? `${hora(v.inicio, p.zona)}–${hora(v.fin, p.zona)}` : 'Sin ventana';
      const detalle = v ? `${larga}, ${v.horas} h${v.estado === 'precaucion' ? ' con precaución' : ''}` : `sin ventana${d.porQue ? ` por ${d.porQue}` : ''}`;
      return `<button type="button" class="dia ${e}${d.clave === estado.dia ? ' activo' : ''}" data-dia="${esc(d.clave)}" data-ventana="${esc(larga)}" aria-pressed="${d.clave === estado.dia}" aria-label="${esc(etiquetaDia(d.clave, k))}: ${esc(detalle)}">
        <span class="d-nombre">${esc(etiquetaDia(d.clave, k))}</span>
        <span class="d-barra" aria-hidden="true">${hueco(horaDe(d.horas[0]))}${d.horas.map((h) => `<i class="${esc(h.estado)}${soloPorLuz(h) ? ' de-noche' : ''}${h.ms + 3600000 <= ahora ? ' pasada' : ''}"></i>`).join('')}${hueco(23 - horaDe(d.horas.at(-1)))}</span>
        <span class="d-cuando"><span class="d-ventana">${esc(corta)}</span>${!v && d.porQue ? `<span class="d-motivo">${esc(d.porQue[0].toUpperCase() + d.porQue.slice(1))}</span>` : ''}</span>
      </button>`;
    })
    .join('') + '<div class="d-eje" aria-hidden="true"><span><b>0</b><b>6</b><b>12</b><b>18</b></span></div>';
}

// Con «Mis drones» marcados: la ventana de cada día para cada uno de los
// otros. Tocar un día lo abre, como en la fila de arriba.
function pintarDiasDrones(p) {
  const caja = $('#dias-drones');
  const filas = p?.ventanasDrones ?? [];
  caja.hidden = !filas.length;
  if (!filas.length) return;
  const nombreDia = (clave, k) => (k === 1 ? 'Mañ.' : etiquetaDia(clave, k));
  caja.innerHTML = `<h2 id="titulo-dias-drones">Con tus otros drones</h2><ul class="lista-dias-drones">${filas
    .map(
      (f) => `<li><strong>${esc(f.nombre)}</strong><span class="dias-dron">${f.dias
        .map((d, k) => {
          const v = d.ventana;
          const rango = v ? `${hora(v.inicio, p.zona).slice(0, 2)}–${hora(v.fin, p.zona).slice(0, 2).replace(/^00$/, '24')} h` : '—';
          const detalle = v ? `${hora(v.inicio, p.zona)}–${hora(v.fin, p.zona)}${v.estado === 'precaucion' ? ' con precaución' : ''}` : 'sin ventana';
          return `<button type="button" class="chip ${v ? v.estado : 'no'}${d.clave === estado.dia ? ' activo' : ''}" data-dia="${esc(d.clave)}" data-ir="horas" aria-label="${esc(f.nombre)}, ${esc(etiquetaDia(d.clave, k))}: ${esc(detalle)}">${esc(nombreDia(d.clave, k))} ${esc(rango)}</button>`;
        })
        .join('')}</span></li>`,
    )
    .join('')}</ul>`;
}

// Viento por alturas en una hora. <meter> colorea solo: hasta «low» verde,
// hasta «high» ámbar, más allá rojo; con los mismos umbrales que el semáforo.
function bloquePerfil(h, p) {
  const filas = perfilViento(h.niveles, p.ajustes.altitud, p.relieve?.factor ?? 1);
  // En moto no hay altura de vuelo: el perfil no dice nada.
  if (!filas.length || p.ajustes.uso === 'moto') return '';
  const { comodo, limite } = umbrales(p);
  const u = p.ajustes.unidades;
  const r = (x) => x.toFixed(2);
  return `<div class="perfil-viento"><p class="nota">Viento por alturas (límite del dron ${esc(fmtViento(limite, u))})</p><ul>${filas
    .map(
      (f) => `<li class="${f.vuelo ? 'vuelo' : ''}">
        <span class="pv-altura">${f.altura} m${f.vuelo ? ' · vuelo' : ''}</span>
        <meter min="0" max="${r(limite * 1.25)}" low="${r(comodo)}" high="${r(limite)}" optimum="0" value="${r(Math.min(f.valor, limite * 1.25))}"></meter>
        <span class="pv-valor">${esc(fmtViento(f.valor, u))}${f.relieve ? ' (por el relieve)' : f.estimado ? ' (est.)' : ''}</span>
      </li>`,
    )
    .join('')}</ul></div>`;
}

// Gráfica del día en SVG (atributos de presentación y clases: la CSP no deja
// estilos en línea). Debajo, una franja por hora con el color del semáforo.
function svgGrafica(dia, p) {
  const g = graficaDia(dia.horas, umbrales(p));
  const u = p.ajustes.unidades;
  const ahora = Date.now();
  const marcaAhora = g.xDe.find((m) => ahora >= m.ms && ahora < m.ms + 3600000);
  const etiquetas = g.xDe.filter((m, i) => i % 6 === 0);
  const alto = g.alto + 24;
  // La primera etiqueta se alinea a la izquierda para que no se corte.
  const ancla = (i) => (i === 0 ? ' class="inicio"' : '');
  return `<figure class="grafica">
    <svg viewBox="0 0 ${g.ancho} ${alto}" role="img" aria-label="Viento y rachas a ${p.ajustes.uso === 'moto' ? 10 : esc(p.ajustes.altitud)} metros a lo largo del día">
      ${g.franjas.map((f) => `<rect class="franja ${esc(f.estado)}" x="${f.x}" y="${g.alto + 1}" width="${f.ancho}" height="5"></rect>`).join('')}
      <line class="umbral limite" x1="0" x2="${g.ancho}" y1="${g.yLimite}" y2="${g.yLimite}"></line>
      <line class="umbral comodo" x1="0" x2="${g.ancho}" y1="${g.yComodo}" y2="${g.yComodo}"></line>
      ${marcaAhora ? `<line class="ahora" x1="${marcaAhora.x}" x2="${marcaAhora.x}" y1="0" y2="${g.alto}"></line>` : ''}
      <path class="rachas" d="${g.rachas}"></path>
      <path class="viento" d="${g.viento}"></path>
      ${etiquetas.map((m, i) => `<text${ancla(i)} x="${m.x}" y="${alto - 3}">${esc(hora(m.ms, p.zona))}</text>`).join('')}
    </svg>
    <figcaption class="nota"><span class="ley viento"></span> viento · <span class="ley rachas"></span> rachas · rayas: cómodo ${esc(fmtViento(umbrales(p).comodo, u))} y límite ${esc(fmtViento(umbrales(p).limite, u))}</figcaption>
  </figure>`;
}

// Las nubes del día por capas, como el mapa de nubes de Windy: una fila por
// capa (altas arriba, bajas abajo) y una celda por hora, más opaca cuanto
// más cubre. Con el enlace al mapa de Windy en ese punto.
function svgNubes(dia, p) {
  const c = capasNubes(dia.horas);
  if (!c.hay) return '';
  // En HTML, no en SVG: el texto sale nítido y a tamaño de leer, y las celdas
  // se reparten el ancho. La opacidad va por clases (la CSP no deja estilos
  // en línea): nd-0 … nd-10, de 10 en 10 %.
  const nivel = (v) => (v === null ? 'nd-x' : `nd-${Math.round(v / 10)}`);
  const capas = [['altas', 'Altas'], ['medias', 'Medias'], ['bajas', 'Bajas']];
  const filas = capas
    .map(([k, t]) => `<span class="nd-capa">${t}</span><span class="nd-celdas">${c.horas.map((h) => `<i class="${nivel(h[k])}"></i>`).join('')}</span>`)
    .join('');
  const horas = c.horas.map((h, i) => `<span>${i % 6 === 0 ? esc(hora(h.ms, p.zona)) : ''}</span>`).join('');
  const resumen = capas.map(([k, t]) => {
    const vals = c.horas.map((h) => h[k]).filter((v) => v !== null);
    return vals.length ? `${t.toLowerCase()} hasta ${Math.max(...vals)} %` : null;
  }).filter(Boolean).join(', ');
  return `<figure class="nubes-dia">
    <div class="nd-rejilla" role="img" aria-label="Nubes a lo largo del día: ${esc(resumen)}">${filas}<span></span><span class="nd-horas">${horas}</span></div>
    <figcaption class="nota">Más oscuro, más cubierto. Bajas: tapan y dan luz plana. Altas (cirros): dejan pasar el sol.
      <a href="${esc(urlWindyNubes(estado.lugar.lat, estado.lugar.lon))}" target="_blank" rel="noopener noreferrer">Mapa de nubes en Windy</a></figcaption>
  </figure>`;
}

// Nubes por altura (como el «airgram» de Windy): horas a lo ancho, altura
// sobre el suelo a lo alto, cada nivel más opaco cuanto más cubre, y tu
// altura de vuelo marcada. La escala de alturas es de raíz cuadrada: lo de
// abajo, que es lo que afecta al dron, se ve más grande.
const nubesAltura = { clave: '', horas: null, estado: 'nada', abierta: false };
// Lo que has abierto o cerrado sigue así al repintar (cada hora, al llegar
// ENAIRE o el Kp...): cada <details> que lo recuerda lleva data-plegable con
// su clave, y aquí se guarda cómo lo dejaste.
const plegables = new Map();
function plegable(clave, abiertoDeInicio = false) {
  return ` data-plegable="${esc(clave)}"${(plegables.get(clave) ?? abiertoDeInicio) ? ' open' : ''}`;
}
const H_MAX = 9000;

function svgAltura(horas, p) {
  const ancho = 340;
  const izq = 44;
  const alto = 150;
  const y = (m) => Math.round((1 - Math.sqrt(Math.min(Math.max(m, 0), H_MAX) / H_MAX)) * alto * 10) / 10;
  const paso = (ancho - izq) / Math.max(1, horas.length);
  const porMs = new Map(nubesAltura.horas.map((h) => [h.ms, h.capas]));
  const celdas = horas
    .map((h, i) => {
      const capas = porMs.get(h.ms) ?? [];
      return capas
        .map((c, j) => {
          if (c.cobertura < 5) return '';
          const abajo = j === 0 ? 0 : (capas[j - 1].altura + c.altura) / 2;
          const arriba = j === capas.length - 1 ? c.altura + 500 : (c.altura + capas[j + 1].altura) / 2;
          return `<rect class="nube-altura" x="${(izq + i * paso).toFixed(1)}" y="${y(arriba)}" width="${(paso - 0.4).toFixed(1)}" height="${Math.max(0.5, y(abajo) - y(arriba)).toFixed(1)}" fill-opacity="${(c.cobertura / 100).toFixed(2)}"></rect>`;
        })
        .join('');
    })
    .join('');
  const marcas = [100, 1000, 2000, 5000]
    .map((m) => `<line class="rejilla" x1="${izq}" x2="${ancho}" y1="${y(m)}" y2="${y(m)}"></line><text x="0" y="${y(m) + 3}">${m >= 1000 ? `${m / 1000} km` : `${m} m`}</text>`)
    .join('');
  const alt = p.ajustes.altitud;
  const etiquetas = horas.map((h, i) => ({ h, i })).filter(({ i }) => i % 6 === 0);
  return `<svg viewBox="0 0 ${ancho} ${alto + 16}" role="img" aria-label="Nubes por altura a lo largo del día">
      ${marcas}${celdas}
      <line class="vuelo" x1="${izq}" x2="${ancho}" y1="${y(alt)}" y2="${y(alt)}"></line>
      ${etiquetas.map(({ h, i }) => `<text x="${(izq + i * paso).toFixed(1)}" y="${alto + 13}">${esc(hora(h.ms, p.zona))}</text>`).join('')}
    </svg>`;
}

function bloqueAltura(horas, p, abierta) {
  const clave = `${estado.lugar.lat},${estado.lugar.lon}`;
  // Abierto y de otro sitio (o viejo): se pide, sin tener que cerrarlo y abrirlo.
  if (nubesAltura.abierta && (nubesAltura.clave !== clave || alturaVieja())) queueMicrotask(() => estado.lugar && cargarAltura());
  let cuerpo = '';
  if (nubesAltura.clave !== clave || nubesAltura.estado === 'nada') cuerpo = '<p class="nota">Ábrelo para cargar las nubes por altura.</p>';
  else if (nubesAltura.estado === 'cargando') cuerpo = '<p class="nota">Cargando las nubes por altura…</p>';
  else if (nubesAltura.estado === 'error') cuerpo = '<p class="nota">No se pudieron descargar las nubes por altura.</p>';
  else {
    const h = abierta ?? horas[0];
    const capas = nubesAltura.horas.find((x) => x.ms === h?.ms)?.capas ?? [];
    cuerpo = `${svgAltura(horas, p)}
      <p class="nota"><span class="ley vuelo"></span> tu altura (${esc(p.ajustes.altitud)} m) · más oscuro, nube más densa.</p>
      <p class="capas-hora"><strong>${esc(hora(h.ms, p.zona))}:</strong> ${esc(textoCapas(capas, p.ajustes.altitud))}.</p>`;
  }
  return `<details class="mas-altura"${nubesAltura.abierta ? ' open' : ''}><summary>Nubes por altura (a qué altura y lo densas que son)</summary>${cuerpo}</details>`;
}

const alturaVieja = () => nubesAltura.estado === 'listo' && Date.now() - nubesAltura.ms > REFRESCO;

async function cargarAltura() {
  const clave = `${estado.lugar.lat},${estado.lugar.lon}`;
  if (nubesAltura.clave === clave && ((nubesAltura.estado === 'listo' && !alturaVieja()) || nubesAltura.estado === 'cargando')) return;
  Object.assign(nubesAltura, { clave, estado: 'cargando', horas: null });
  pintarHoras(prevision());
  try {
    const horas = await cargarNubesAltura(estado.lugar.lat, estado.lugar.lon);
    if (nubesAltura.clave !== clave) return;
    Object.assign(nubesAltura, { horas, estado: 'listo', ms: Date.now() });
  } catch {
    if (nubesAltura.clave === clave) nubesAltura.estado = 'error';
  }
  pintarHoras(prevision());
}

// La tabla hora a hora, como la de UAV Forecast: una fila por hora y cada
// dato en su columna, con el color de su factor. Tocar una fila la abre.
const TORMENTA = new Set([95, 96, 99]);
const COLUMNAS = [
  { id: 'viento', titulo: 'Viento', celda: (h, u) => `${flecha(h.dirAlt)}${esc(partesViento(h.vientoAlt, u)[0])}` },
  { id: 'rachas', titulo: 'Racha', celda: (h, u) => esc(partesViento(h.rachaAlt, u)[0]) },
  { id: 'temperatura', titulo: '°C', celda: (h) => (Number.isFinite(h.temp) ? Math.round(h.temp) : '—') },
  { id: 'lluvia', titulo: 'Lluvia', celda: (h) => (TORMENTA.has(h.codigo) ? '⚡' : h.probLluvia == null ? '—' : `${h.probLluvia}%`) },
  // El cielo con su icono, como UAV Forecast; el color de la celda es el del techo de nubes.
  {
    id: 'techo',
    titulo: 'Cielo',
    celda: (h) => {
      const c = cielo(h.codigo, h.solElev >= -0.833);
      return c ? `<span role="img" aria-label="${esc(c.texto)}" title="${esc(c.texto)}">${c.icono}</span>` : `${Number.isFinite(h.nubes) ? Math.round(h.nubes) : '—'}%`;
    },
  },
  { id: 'satelites', titulo: 'Sats', celda: (h) => esc(h.sats?.total ?? '—') },
  { id: 'kp', titulo: 'Kp', celda: (h) => (Number.isFinite(h.kp) ? Math.round(h.kp) : '—') },
];

const COLUMNA_SOL = { id: 'luz-foto', titulo: 'Sol', celda: (h) => (Number.isFinite(h.solElev) ? `${Math.round(h.solElev)}°` : '—') };

// En moto no hay satélites ni Kp; la temperatura lleva el color del frío en
// marcha y el cielo, el de la visibilidad (lo que de verdad cuenta al rodar).
const COLUMNAS_MOTO = [
  COLUMNAS[0],
  COLUMNAS[1],
  { ...COLUMNAS[2], id: 'frio' },
  COLUMNAS[3],
  { ...COLUMNAS[4], id: 'visibilidad' },
];
const columnas = () => (enMoto() ? COLUMNAS_MOTO : COLUMNAS);

function filaHora(h, p, abierta, ventana) {
  const ahora = Date.now();
  const u = p.ajustes.unidades;
  const porId = Object.fromEntries(h.factores.map((f) => [f.id, f.estado]));
  const enVentana = ventana && h.ms >= ventana.inicio && h.ms < ventana.fin;
  const clases = ['hora', h.estado, ahora >= h.ms && ahora < h.ms + 3600000 ? 'actual' : '', porId.luz !== 'ok' ? 'noche' : '', enVentana ? `en-ventana v-${ventana.estado}` : '', h === abierta ? 'abierta' : '']
    .filter(Boolean)
    .join(' ');
  const fila = `<tr class="${clases}" data-hora="${h.ms}">
    <th scope="row"><button type="button" aria-expanded="${h === abierta}" aria-label="${esc(hora(h.ms, p.zona))}: ${esc(ESTADOS[h.estado].texto)}">${esc(hora(h.ms, p.zona))}</button></th>
    <td class="t-estado"><span aria-hidden="true">${SIMBOLO[h.estado]}</span></td>
    ${columnas().map((c) => `<td class="e-${esc(porId[c.id] ?? 'sin-dato')}">${c.celda(h, u)}</td>`).join('')}
  </tr>`;
  if (h !== abierta) return fila;
  return `${fila}<tr class="fila-detalle"><td colspan="${columnas().length + 2}"><div class="detalle-hora ${h.estado}">${lineaCielo(h, true)}${bloquePerfil(h, p)}${listaCondiciones(h)}</div></td></tr>`;
}

// De noche, sin permiso para volar, todo son filas rojas: 3 seguidas o más van
// en una sola, que se abre. La hora en curso y la que se está mirando, nunca.
function filasHoras(horas, p, abierta, dia) {
  const deNoche = (h) => h.estado === 'no' && h !== abierta && !(Date.now() >= h.ms && Date.now() < h.ms + 3600000) && h.factores.some((f) => f.id === 'luz' && f.estado === 'no');
  let html = '';
  for (let i = 0; i < horas.length; ) {
    let j = i;
    while (j < horas.length && deNoche(horas[j])) j++;
    if (j - i < 3 || estado.nocheAbierta) {
      const fin = Math.max(j, i + 1);
      for (; i < fin; i++) html += filaHora(horas[i], p, abierta, dia.ventana);
      continue;
    }
    html += `<tr class="fila-noche"><td colspan="${columnas().length + 2}"><button type="button" data-accion="ver-noche">Noche, ${esc(hora(horas[i].ms, p.zona))}–${esc(hora(horas[j - 1].ms + 3600000, p.zona))} · ver</button></td></tr>`;
    i = j;
  }
  return html;
}

function pintarHoras(p) {
  const el = $('#horas');
  const dia = p?.dias.find((d) => d.clave === estado.dia);
  if (!dia) {
    el.hidden = true;
    return;
  }
  el.hidden = false;
  const u = p.ajustes.unidades;
  // Como en UAV Forecast, hoy empieza en la hora en curso: las pasadas ya no se vuelan.
  const ahora = Date.now();
  const horas = dia.horas.filter((h) => h.ms + 3600000 > ahora);
  const abierta = horas.find((h) => h.ms === estado.abierta);
  const k = p.dias.indexOf(dia);
  el.innerHTML = `<div class="horas-cabecera">
      <button type="button" class="icono" data-dia-paso="-1" aria-label="Día anterior"${k === 0 ? ' disabled' : ''}>‹</button>
      <h2>Hora a hora · <span class="dia-tabla">${esc(etiquetaDia(dia.clave, k))}</span></h2>
      <button type="button" class="icono" data-dia-paso="1" aria-label="Día siguiente"${k === p.dias.length - 1 ? ' disabled' : ''}>›</button>
    </div>
    <p class="nota unidades-horas">Viento a ${enMoto() ? 10 : esc(p.ajustes.altitud)} m en ${esc(partesViento(0, u)[1])}. <span class="solo-tactil">Desliza a los lados para cambiar de día.</span><span class="solo-raton">Con las flechas ← → del teclado cambias de día.</span></p>
    <div class="tabla-horas-marco">
      <table class="tabla-horas">
        <thead><tr><th scope="col">Hora</th><th scope="col"><span class="visualmente-oculto">Volar</span></th>${columnas().map((c) => `<th scope="col">${c.titulo}</th>`).join('')}</tr></thead>
        <tbody>${filasHoras(horas, p, abierta, dia)}</tbody>
      </table>
    </div>
    <p class="nota pista-horas">Toca una hora para ver el detalle. En gris, las horas sin luz${dia.ventana ? '; con raya a la izquierda, la mejor ventana' : ''}.</p>
    ${bloqueAltura(horas, p, abierta)}
    ${svgNubes(dia, p) ? `<details class="mas-nubes"${plegable('mas-nubes', ancha.matches)}><summary>Nubes del día: bajas, medias y altas</summary>${svgNubes(dia, p)}</details>` : ''}
    <details class="mas-grafica"${plegable('mas-grafica')}><summary>Gráfica del viento del día</summary>${svgGrafica(dia, p)}</details>`;
}

// Pasar de día con las flechas o deslizando el dedo. La animación dice hacia
// dónde se ha ido (y se la salta quien pide menos movimiento, por CSS).
function cambiarDia(paso) {
  const p = prevision();
  if (!p) return;
  const k = p.dias.findIndex((d) => d.clave === estado.dia);
  const nuevo = p.dias[k + paso];
  if (!nuevo) return;
  estado.dia = nuevo.clave;
  estado.abierta = null;
  pintar();
  const el = $('#horas');
  el.classList.remove('entra-der', 'entra-izq');
  void el.offsetWidth; // reinicia la animación
  el.classList.add(paso > 0 ? 'entra-der' : 'entra-izq');
}

// Deslizar lo detectamos nosotros con touchstart/touchend: en algunos móviles
// el desplazamiento lateral del navegador no responde al dedo.
function alDeslizar(el, alPasar) {
  let ini = null;
  el.addEventListener(
    'touchstart',
    (e) => {
      const t = e.touches.length === 1 ? e.touches[0] : null;
      ini = t ? { x: t.clientX, y: t.clientY, ms: Date.now() } : null;
    },
    { passive: true },
  );
  el.addEventListener(
    'touchend',
    (e) => {
      if (!ini) return;
      const t = e.changedTouches[0];
      const paso = sentidoDeslizar(t.clientX - ini.x, t.clientY - ini.y, Date.now() - ini.ms);
      ini = null;
      if (paso) alPasar(paso);
    },
    { passive: true },
  );
  el.addEventListener('touchcancel', () => (ini = null), { passive: true });
}

function pintarChecklist() {
  const el = $('#checklist');
  el.hidden = estado.ajustes.modo !== 'profesional';
  if (el.hidden) return;
  const hoy = hoyLocal();
  let c = almacen.checklist();
  if (c.dia !== hoy) c = { dia: hoy, hechos: [] };
  const hechos = new Set(c.hechos);
  el.innerHTML = `<h2>Antes de despegar <span class="nota">${hechos.size}/${CHECKLIST.length}</span></h2>
    <ul class="lista-check">${CHECKLIST.map(
      (t, i) => `<li><label class="casilla"><input type="checkbox" data-check="${i}" ${hechos.has(i) ? 'checked' : ''}> ${esc(t)}</label></li>`,
    ).join('')}</ul>
    <p class="nota">Se vacía sola cada día.</p>`;
}

// No se pisa un campo que se está escribiendo (el que tiene el foco).
function ponerValor(sel, v) {
  const el = $(sel);
  if (el !== document.activeElement) el.value = v;
}

function ponerOpciones(sel, html) {
  if (sel.dataset.opciones !== html) {
    sel.innerHTML = html;
    sel.dataset.opciones = html;
  }
}

// Ajustes → Mis drones: una casilla por dron de la lista (y el personalizado).
// Mis drones: los tuyos como etiquetas (con ✕ para quitarlos) y un
// desplegable por marcas para añadir otro. Con toda la gama de DJI, 50
// casillas eran una lista imposible de recorrer en el móvil.
function pintarMisDrones() {
  const todos = [...DRONES, { id: 'personalizado', nombre: 'Personalizado', marca: 'Otros' }];
  const mios = estado.ajustes.misDrones;
  const nombre = (id) => todos.find((d) => d.id === id)?.nombre ?? id;
  $('#lista-mis-drones').innerHTML = mios.length
    ? mios.map((id) => `<li class="mi-dron"><span>${esc(nombre(id))}</span><button type="button" class="icono" data-quitar-dron="${esc(id)}" aria-label="Quitar ${esc(nombre(id))}">✕</button></li>`).join('')
    : '<li class="nota">Aún no has añadido ninguno.</li>';
  const sel = $('#mi-dron-nuevo');
  if (sel === document.activeElement) return; // no se repinta bajo el dedo
  const libres = todos.filter((d) => !mios.includes(d.id));
  const marcas = [...new Set(libres.map((d) => d.marca))];
  sel.innerHTML = `<option value="">Añadir un dron…</option>${marcas
    .map((m) => `<optgroup label="${esc(m)}">${libres.filter((d) => d.marca === m).map((d) => `<option value="${esc(d.id)}">${esc(d.nombre)}</option>`).join('')}</optgroup>`)
    .join('')}`;
  sel.value = '';
}

// En el cartel: el veredicto de ahora con cada uno de tus otros drones.
function filaOtrosDrones(p) {
  if (!p.otrosDrones.length) return '';
  return `<div class="otros-drones"><p class="nota">Ahora, con tus otros drones:</p><ul>${p.otrosDrones
    .map((d) => `<li>${chipEstado(d.estado, `${SIMBOLO[d.estado]} ${ESTADOS[d.estado].corto}`)} <span>${esc(d.nombre)}</span>${d.motivos.length ? ` <span class="nota">(${esc(d.motivos.join(', ').toLowerCase())})</span>` : ''}</li>`)
    .join('')}</ul></div>`;
}

function pintarPerfil() {
  const a = estado.ajustes;
  document.querySelectorAll('.modo [data-modo]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.modo === a.modo)));
  const selDron = $('#sel-dron');
  // Solo se rehacen las opciones si cambian: rehacerlas cierra el desplegable abierto.
  // Agrupados por marca, en el orden de la lista.
  const marcas = [...new Set(DRONES.map((d) => d.marca))];
  ponerOpciones(
    selDron,
    marcas
      .map(
        (m) =>
          `<optgroup label="${esc(m)}">${DRONES.filter((d) => d.marca === m)
            .map((d) => `<option value="${esc(d.id)}">${esc(d.nombre)}</option>`)
            .join('')}</optgroup>`,
      )
      .join('') + '<option value="personalizado">Personalizado…</option>',
  );
  selDron.value = a.dron;
  const misiones = MODOS[a.modo].misiones;
  $('#campo-mision').hidden = misiones.length < 2;
  const selMision = $('#sel-mision');
  ponerOpciones(selMision, misiones.map((id) => `<option value="${esc(id)}">${esc(MISIONES[id].nombre)}</option>`).join(''));
  selMision.value = a.mision;
  $('#desc-mision').textContent = MISIONES[a.mision].descripcion;
  // En categoría abierta el tope son 120 m; el modo profesional deja hasta 180.
  const alturas = [20, 30, 40, 50, 60, 80, 100, 120, ...(a.modo === 'profesional' ? [150, 180] : [])];
  if (!alturas.includes(a.altitud)) alturas.push(a.altitud);
  alturas.sort((x, y) => x - y);
  const selAlt = $('#sel-altitud');
  ponerOpciones(selAlt, alturas.map((x) => `<option value="${x}">${x} m</option>`).join(''));
  selAlt.value = String(a.altitud);
  $('#aj-unidades').value = a.unidades;
  $('#aj-uso').value = a.uso;
  // De 40 a 130 km/h de 10 en 10: de puerto de montaña a autovía.
  const velocidades = [40, 50, 60, 70, 80, 90, 100, 110, 120, 130];
  if (!velocidades.includes(a.moto.velocidad)) velocidades.push(a.moto.velocidad), velocidades.sort((x, y) => x - y);
  const selVel = $('#moto-velocidad');
  ponerOpciones(selVel, velocidades.map((x) => `<option value="${x}">${x} km/h</option>`).join(''));
  selVel.value = String(a.moto.velocidad);
  ponerValor('#aj-margen', a.margenViento);
  ponerValor('#aj-sats', a.minSats);
  ponerValor('#aj-kp', a.maxKp);
  $('#aj-noche').checked = a.permitirNoche;
  ponerValor('#aj-interior', a.tempInterior);
  $('#campo-interior').hidden = a.mision !== 'termografia_edificios';
  ponerValor('#aj-panel-inclinacion', a.panelInclinacion);
  ponerValor('#aj-panel-orientacion', a.panelSeguidor ? 'seguidor' : a.panelOrientacion);
  // Con seguidor, la inclinación la pone el sol: no se pregunta.
  $('#campo-panel-inclinacion').hidden = a.mision !== 'termografia_fv' || a.panelSeguidor;
  $('#campo-panel-orientacion').hidden = a.mision !== 'termografia_fv';
  $('#dron-personalizado').hidden = a.dron !== 'personalizado';
  ponerValor('#pz-viento', a.personalizado.maxViento);
  ponerValor('#pz-tmin', a.personalizado.tempMin);
  ponerValor('#pz-tmax', a.personalizado.tempMax);
  $('#pz-ip').checked = Boolean(a.personalizado.ip);
}

function pintarAviso(p) {
  const el = $('#aviso');
  const avisos = [];
  if (estado.error) avisos.push(estado.error);
  if (estado.desdeCache || (estado.sinRefrescar && estado.meteo && estado.descargado)) avisos.push(`Enseñando la previsión guardada ${hace(estado.descargado)}.`);
  if (estado.afinando) avisos.push('Comparando con los demás modelos: el veredicto puede afinarse en unos segundos.');
  el.hidden = !avisos.length;
  el.innerHTML = avisos.map((a) => `<p>${esc(a)}</p>`).join('');
}

// ---------- Novedades ----------

// Tras actualizarse, una vez: «Actualizada a la 0.42.0 · ver novedades». La
// primera vez que se abre la app no sale (no hay «antes»): solo se apunta.
function pintarAvisoNovedades() {
  const vista = almacen.versionVista();
  const caja = $('#aviso-novedades');
  if (!vista) almacen.guardarVersionVista(VERSION);
  caja.hidden = !vista || vista === VERSION;
  if (caja.hidden) return;
  caja.innerHTML = `<p>Actualizada a la <strong>v${esc(VERSION)}</strong>.</p><button type="button" class="enlace" data-accion="novedades" data-desde="${esc(vista)}">Ver las novedades</button><button type="button" class="icono" data-accion="cerrar-novedades" aria-label="Cerrar el aviso de novedades">✕</button>`;
}

async function abrirNovedades(desde = null) {
  almacen.guardarVersionVista(VERSION);
  $('#aviso-novedades').hidden = true;
  const cuerpo = $('#novedades-cuerpo');
  cuerpo.innerHTML = '<p class="nota">Cargando…</p>';
  $('#dlg-novedades').showModal();
  try {
    const { destacado, versiones } = leerNovedades(await cargarNovedades());
    const nuevas = desde ? novedadesDesde(versiones, desde) : [];
    const version = (v, abierta) => `<details${abierta ? ' open' : ''}><summary>v${esc(v.version)}${v.fecha ? `<span class="nota">${esc(v.fecha)}</span>` : ''}</summary>${v.html}</details>`;
    cuerpo.innerHTML = `${nuevas.length ? `<h3>Desde tu última versión (v${esc(desde)})</h3>${nuevas.map((v) => version(v, true)).join('')}` : ''}
      <h3>Lo más importante hasta ahora</h3>${destacado}
      <h3>Todas las versiones (${versiones.length})</h3>${versiones.map((v, i) => version(v, !nuevas.length && i === 0)).join('')}`;
  } catch (e) {
    cuerpo.innerHTML = `<p class="nota">No se pudieron cargar las novedades (${esc(e.message)}).</p>`;
  }
}

function pintarPie() {
  $('#version').textContent = `v${VERSION}`;
  const partes = ['Tiempo: Open-Meteo (6 modelos; escenarios de ICON, ECMWF y WeatherNext)', 'Kp: NOAA SWPC', 'Órbitas: CelesTrak'];
  if (estado.descargado) partes.push(`previsión ${hace(estado.descargado)}`);
  if (estado.gnss.actualizado) {
    const origen = { despliegue: 'del despliegue', guardadas: 'guardadas', celestrak: 'de CelesTrak' }[estado.gnss.origen] ?? '';
    partes.push(`${estado.gnss.satelites.length} órbitas ${origen} ${hace(Date.parse(estado.gnss.actualizado))}`);
  }
  $('#fuentes').textContent = partes.join(' · ');
}

function cambiarVista(v) {
  estado.vista = v;
  pintarVistas();
  if (v === 'trabajos') pintarTrabajos();
  if (v === 'diario') pintarDiario();
  if (v === 'ajustes') pintarOficina();
  if (v === 'rutas') rutasUI.mirar();
  window.scrollTo(0, 0);
}

function pintarVistas() {
  for (const v of ['prevision', 'trabajos', 'diario', 'rutas', 'ajustes']) {
    $(`#vista-${v}`).hidden = estado.vista !== v;
    $(`#pestana-${v}`).setAttribute('aria-selected', String(estado.vista === v));
  }
}

// El foco: repintar cambia el HTML y el botón que tenía el foco desaparece
// (con lector de pantalla o teclado, vuelves al principio de la página). Se
// apunta qué era (su id o sus data-*) y, tras pintar, se vuelve a él.
function selector(el) {
  if (el.id) return `#${CSS.escape(el.id)}`;
  const datos = [...el.attributes].filter((a) => a.name.startsWith('data-'));
  return datos.length ? `${el.tagName.toLowerCase()}${datos.map((a) => `[${a.name}="${CSS.escape(a.value)}"]`).join('')}` : null;
}
function claveFoco(el) {
  if (!el || el === document.body || !(el instanceof HTMLElement)) return null;
  const propio = selector(el);
  if (propio) return propio;
  // Sin id ni data-* (el botón de una fila de horas): el de su contenedor
  // más cercano que los tenga, y dentro, el primero de su tipo.
  for (let p = el.parentElement, n = 0; p && n < 4; p = p.parentElement, n++) {
    const s = selector(p);
    if (s) return `${s} ${el.tagName.toLowerCase()}`;
  }
  return null;
}
function conFoco(pintarlo) {
  const clave = claveFoco(document.activeElement);
  pintarlo();
  devolverFoco(clave);
}
function devolverFoco(clave) {
  if (!clave || (document.activeElement && document.activeElement !== document.body)) return;
  const el = document.querySelector(clave);
  if (el && !el.closest('[hidden]')) el.focus({ preventScroll: true });
}

function pintar() {
  conFoco(pintarTodo);
}

function pintarTodo() {
  const nombre = estado.lugar ? estado.lugar.nombre : 'Elegir lugar';
  $('#nombre-lugar').textContent = nombre;
  $('#btn-recargar').classList.toggle('girando', estado.cargando);
  pintarPerfil();
  let p = null;
  const CALCULO = 'No se pudo calcular la previsión: ';
  try {
    p = prevision();
    // Si el fallo era del cálculo y ya calcula, el aviso sobra.
    if (estado.error.startsWith(CALCULO)) estado.error = '';
  } catch (e) {
    estado.error = `${CALCULO}${e.message}`;
  }
  pintarAviso(p);
  pintarAhora(p);
  pintarZonas(p);
  pintarPlanes();
  pintarTrabajos();
  pintarDias(p);
  pintarDiasDrones(p);
  pintarHoras(p);
  solUI.pintarTarjeta(p, estado.dia, p && estado.dia ? etiquetaDia(estado.dia, p.dias.findIndex((d) => d.clave === estado.dia)) : '');
  pintarChecklist();
  pintarVistas();
  pintarDiario();
  pintarMisDrones();
  pintarInstalar();
  pintarAvisoVentana();
  pintarPie();
}

// Las previsiones de planes y trabajos, a pedir otra vez (todas o solo las que
// fallaron). No se borran: si no hay cobertura, se sigue enseñando la que había.
function caducarPlanes(soloFallos = false) {
  let alguna = false;
  for (const m of [...meteoPlanes.values(), ...meteoTrabajos.values()]) {
    if (m.estado === 'cargando' || (soloFallos && m.estado !== 'error')) continue;
    m.ms = 0;
    alguna = true;
  }
  return alguna;
}
// Lo que falló se reintenta a los 5 min; lo bueno dura 30.
const caduca = (m) => m.estado !== 'cargando' && Date.now() - m.ms > (m.estado === 'error' ? REINTENTO : REFRESCO);

// Las órbitas que no llegaron se vuelven a pedir (sin ellas no se cuentan los
// satélites), como mucho cada media hora: CelesTrak pide no repetir. Las que
// sí, cada 12 h, que es lo que duran las guardadas.
const ORBITAS_CADA = 12 * 3600000;
let orbitasIntento = 0;
async function refrescarOrbitas(ya = false) {
  if (enMoto() || !datosDronPedidos) return;
  const espera = ya ? 0 : estado.gnss.satelites.length ? ORBITAS_CADA : REFRESCO;
  if (Date.now() - orbitasIntento < espera) return;
  orbitasIntento = Date.now();
  const gnss = await cargarSatelites();
  if (!gnss.satelites.length) return;
  estado.gnss = gnss;
  pintar();
}

function recargarTodo() {
  caducarPlanes();
  descargar();
  if (!estado.gnss.satelites.length) refrescarOrbitas(true);
  cargarEnaire();
  if (!enMoto()) cargarKp().then(ponerKp);
}

// Un Kp que no llegó ([] tras un fallo) no borra el que ya había: se
// reintenta a los 10 min en vez de esperar las 3 h de siempre.
const KP_CADA = 3 * 3600000;
const KP_REINTENTO = 10 * 60000;
function ponerKp(kp) {
  if (kp?.length) {
    estado.kp = kp;
    estado.kpDescargado = Date.now();
  } else estado.kpDescargado = Date.now() - KP_CADA + KP_REINTENTO;
  pintar();
}

// ENAIRE que falló (o respondió a medias): se vuelve a preguntar, como mucho
// cada 5 min, al volver a la app, cada minuto con ella a la vista y al
// recuperar la conexión. Sin esto el aviso de error se quedaba para siempre.
const ENAIRE_REINTENTO = 5 * 60000;
function reintentarEnaire() {
  if (!['error', 'incompleto'].includes(estado.enaire?.estado)) return;
  if (Date.now() - (estado.enaireIntento ?? 0) < ENAIRE_REINTENTO) return;
  cargarEnaire();
}

// ---------- Diario de vuelos ----------

function fecha(ms) {
  return new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(ms));
}

// Lo que se equivoca la previsión del viento en los vuelos medidos.
const masOMenos = (m, u) => `${fmtViento(Math.abs(m.sesgo), u)} ${m.sesgo > 0 ? 'más' : 'menos'} de lo previsto`;
function textoMedido(diario, u) {
  const m = vientoMedidoFrentePrevisto(diario);
  if (!m.n) return 'Apunta al guardar un vuelo el viento que marcaba el mando y te diré cuánto se equivoca la previsión contigo.';
  if (m.faltan) return `Viento medido en ${m.n} ${m.n === 1 ? 'vuelo' : 'vuelos'}: con ${m.faltan} más te digo cuánto se equivoca la previsión.`;
  const normal = `Lo normal es que se aparte ${fmtViento(m.error, u)}.`;
  return Math.abs(m.sesgo) < SESGO_NOTABLE ? `En tus ${m.n} vuelos medidos, la previsión del viento no tira ni a más ni a menos. ${normal}` : `En tus ${m.n} vuelos medidos sopló ${masOMenos(m, u)}. ${normal}`;
}

function pintarDiario() {
  // Oculto no se pinta (lee y valida todo el diario): al abrir la pestaña, sí.
  if (estado.vista !== 'diario') return;
  const diario = diarioValido(almacen.diario());
  $('#diario-cuenta').textContent = diario.length ? `(${diario.length})` : '';
  if (!diario.length) {
    $('#diario-cuerpo').innerHTML =
      '<p class="nota">Aún no hay vuelos. Pulsa «He volado» al terminar: con el tiempo verás si el semáforo acierta con tu dron.</p>';
    return;
  }
  const r = resumenDiario(diario);
  const filas = ['ok', 'precaucion', 'no']
    .filter((e) => r[e].total)
    .map(
      (e) =>
        `<li>${chipEstado(e, `En ${NOMBRE_ESTADO[e]}`)} ${r[e].total} vuelo${r[e].total === 1 ? '' : 's'}: ${r[e].bien} bien · ${r[e].regular} regular · ${r[e].mal} mal</li>`,
    )
    .join('');
  const u = estado.ajustes.unidades;
  $('#diario-cuerpo').innerHTML = `
    <ul class="resumen-diario">${filas}</ul>
    <p class="viento-medido">${esc(textoMedido(diario, u))}</p>
    <ol class="lista-vuelos">${diario
      .slice(0, 30)
      .map(
        (e) => `<li>
          <div><strong>${esc(fecha(e.ms))}</strong> · ${esc(e.lugar.nombre)} ${chipEstado(e.prevision.estado, NOMBRE_ESTADO[e.prevision.estado] ?? '—')}
            <span class="valoracion-${esc(e.valoracion)}">${esc(VALORACIONES[e.valoracion])}</span></div>
          <div class="nota">${esc(e.dron)} · ${esc(e.altitud)} m · viento ${esc(fmtViento(e.prevision.vientoAlt, u))} · rachas ${esc(fmtViento(e.prevision.rachaAlt, u))}${Number.isFinite(e.vientoMedido) ? ` · <b>medido ${esc(fmtViento(e.vientoMedido, u))}</b>` : ''}${e.nota ? ` · «${esc(e.nota)}»` : ''}</div>
          <button type="button" class="icono borrar" data-borrar-vuelo="${esc(e.id)}" aria-label="Borrar este vuelo">✕</button>
        </li>`,
      )
      .join('')}</ol>
    <div class="acciones"><button type="button" data-accion="exportar-csv">Exportar a hoja de cálculo (CSV)</button><button type="button" data-accion="exportar-diario">Copia de seguridad (JSON)</button></div>`;
}

const NO_CABE = 'No se ha guardado: el navegador no deja guardar más datos en este móvil (sin espacio o en modo privado). Haz una copia en Ajustes y borra vuelos antiguos.';

function abrirVuelo(ms) {
  $('#vuelo-error').textContent = '';
  const p = prevision();
  const h = p?.horas.find((x) => x.ms === ms);
  if (!h) return;
  estado.vueloMs = ms;
  estado.vueloPlan = null;
  $('#vuelo-prevision').textContent = `La app decía: ${ESTADOS[h.estado].texto.toLowerCase()} · viento ${fmtViento(h.vientoAlt, p.ajustes.unidades)} · rachas ${fmtViento(h.rachaAlt, p.ajustes.unidades)}`;
  $('#form-vuelo').reset();
  $('#vuelo-unidad').textContent = UNIDADES[estado.ajustes.unidades].nombre;
  $('#dlg-vuelo').showModal();
}

// Un vuelo planificado, al diario: con la previsión de SU peor hora (la que
// decidía), su lugar y su hora, no la de ahora.
function abrirVueloPlan(id) {
  $('#vuelo-error').textContent = '';
  const plan = planesGuardados().find((x) => x.id === id);
  if (!plan) return;
  const pp = previsionPlan(plan);
  const p = pp && pp !== 'error' ? pp : null;
  const rango = { ok: 0, precaucion: 1, no: 2 };
  const horas = (p?.horas ?? []).filter((x) => x.ms >= plan.ms && x.ms < plan.ms + plan.horas * 3600000);
  // Si la previsión ya no trae esas horas (de ayer), se guarda igual, sin datos.
  const h = horas.reduce((a, x) => (!a || (rango[x.estado] ?? 0) > (rango[a.estado] ?? 0) ? x : a), null) ?? {
    ms: plan.ms, estado: 'sin-dato', vientoAlt: null, rachaAlt: null, kp: null, sats: null, factores: [],
  };
  const pe = p ?? { dron: { nombre: DRONES.find((d) => d.id === plan.ajustes?.dron)?.nombre ?? '—' }, ajustes: { modo: plan.ajustes?.modo, altitud: plan.ajustes?.altitud ?? null, unidades: estado.ajustes.unidades }, mision: { nombre: '—' } };
  estado.vueloPlan = { id, p: pe, h, lugar: plan.lugar, ms: plan.ms };
  const u = pe.ajustes.unidades ?? estado.ajustes.unidades;
  $('#vuelo-prevision').textContent = `${cuandoPlan(plan)} · ${plan.lugar.nombre}. ${
    h.estado === 'sin-dato' ? 'La previsión de esas horas ya no está.' : `La app decía: ${ESTADOS[h.estado].texto.toLowerCase()} · viento ${fmtViento(h.vientoAlt, u)} · rachas ${fmtViento(h.rachaAlt, u)}`
  }`;
  $('#form-vuelo').reset();
  $('#vuelo-unidad').textContent = UNIDADES[estado.ajustes.unidades].nombre;
  if (plan.nota) $('#txt-vuelo').value = plan.nota;
  $('#dlg-vuelo').showModal();
}

// ---------- Vuelos planificados ----------

// Los de la tarjeta: los que vienen y los terminados hace menos de MARGEN_DIARIO.
const planesGuardados = () => planesValidos(almacen.planes(), Date.now(), MARGEN_DIARIO);
const mismoSitio = (a, b) => Boolean(a && b) && Math.abs(a.lat - b.lat) < 1e-4 && Math.abs(a.lon - b.lon) < 1e-4;
// Los planes se juzgan COMO EL INSTALADOR que avisa en segundo plano: con
// el dron y la altura del plan, el acuerdo entre modelos y el relieve, pero
// sin los escenarios ni el METAR (que el instalador no descarga). Si no, la tarjeta diría «ha empeorado» por cosas
// que nunca llegarían como aviso, o al revés.
// Un trabajo con traza tiene hasta MAX_PUNTOS puntos y cada uno es una entrada.
const MEMO_PLANES = 200;
const memoPlanes = new Map();
// Recuerda lo último usado y olvida lo más viejo (antes, al pasar de 40 se
// borraba todo y, con muchos puntos de traza, se recalculaba cada vez).
function recordar(mapa, clave, valor, maximo) {
  mapa.delete(clave);
  mapa.set(clave, valor);
  while (mapa.size > maximo) mapa.delete(mapa.keys().next().value);
}
function previsionParaPlan(meteo, lugar, ajustes, extra = meteo) {
  const { consenso, relieve } = extra;
  const clave = JSON.stringify([lugar.lat, lugar.lon, ajustes, horaEnCurso()]);
  const m = memoPlanes.get(clave);
  if (m && m.meteo === meteo && m.consenso === consenso && m.relieve === relieve && m.kp === estado.kp && m.sats === estado.gnss.satelites) {
    recordar(memoPlanes, clave, m, MEMO_PLANES);
    return m.valor;
  }
  const valor = construirPrevision({ meteo, consenso, relieve, kp: estado.kp, satelites: estado.gnss.satelites, lugar, ajustes });
  recordar(memoPlanes, clave, { meteo, consenso, relieve, kp: estado.kp, sats: estado.gnss.satelites, valor }, MEMO_PLANES);
  return valor;
}

// Previsión de los lugares de los planes que no son el de la pantalla: una
// descarga por lugar, que caduca como la de la pantalla (REFRESCO). La app
// puede seguir abierta días en Android: sin caducar, la tarjeta y el informe
// para el cliente enseñarían una previsión vieja.
const meteoPlanes = new Map();

function previsionPlan(plan) {
  const ajustes = plan.ajustes ?? estado.ajustes;
  if (plan.lugar.puntos?.length > 1) return previsionPuntos(puntosPlan(plan), ajustes);
  if (mismoSitio(plan.lugar, estado.lugar)) return estado.meteo ? previsionParaPlan(estado.meteo, plan.lugar, ajustes, estado) : null;
  const clave = `${plan.lugar.lat},${plan.lugar.lon}`;
  const m = meteoPlanes.get(clave);
  if (!m || caduca(m)) {
    meteoPlanes.set(clave, { estado: 'cargando', meteo: m?.meteo ?? null, ms: Date.now() });
    cargarSoloPrevision(plan.lugar.lat, plan.lugar.lon)
      .then((meteo) => meteoPlanes.set(clave, { estado: 'listo', meteo, ms: Date.now() }))
      .catch(() => meteoPlanes.set(clave, { estado: 'error', meteo: m?.meteo ?? null, ms: Date.now() })) // un fallo no borra la que había
      .finally(() => {
        pintarPlanes();
        pintarTrabajos();
      });
  }
  const actual = meteoPlanes.get(clave);
  if (actual.meteo) return previsionParaPlan(actual.meteo, plan.lugar, ajustes);
  return actual.estado === 'error' ? 'error' : null;
}

function textoValoracion(val) {
  if (val.estado === 'sin-prevision') return val.cubiertas ? 'La previsión aún no llega a todas las horas' : 'Aún sin previsión para ese día';
  const nombre = NOMBRE_ESTADO[val.estado];
  return `${nombre[0].toUpperCase()}${nombre.slice(1)}${val.motivos.length ? `: ${val.motivos.join(', ').toLowerCase()}` : ''}`;
}

function pintarPlanes() {
  const caja = $('#planes');
  const planes = planesGuardados();
  caja.hidden = !planes.length;
  if (!planes.length) return;
  const filas = planes.map((plan) => {
    const pp = previsionPlan(plan);
    const fase = fasePlan(plan, Date.now());
    const val = pp && pp !== 'error' && fase !== 'terminado' ? valorarPlan(plan, pp) : null;
    const txt =
      fase === 'terminado' ? 'Terminado: ¿cómo ha ido?' : pp === 'error' ? 'No se pudo descargar la previsión' : val ? `${fase === 'en-marcha' ? 'En marcha · ' : ''}${textoValoracion(val)}` : 'Mirando la previsión…';
    const peor = val && empeora(plan.estado, val.estado);
    return `<li class="plan e-${esc(fase === 'terminado' ? 'terminado' : (val?.estado ?? 'sin-dato'))}">
      <div><strong>${esc(cuandoPlan(plan))}</strong> · ${esc(plan.lugar.nombre)}${plan.lugar.puntos ? ` (el tiempo en ${plan.lugar.puntos.length} puntos)` : ''}${pp && pp !== 'error' ? ` · ${esc(pp.dron.nombre)} a ${esc(pp.ajustes.altitud)} m` : ''}${plan.nota ? ` · «${esc(plan.nota)}»` : ''}</div>
      <div class="estado-plan">${esc(txt)}</div>
      ${peor ? `<div class="empeora">Ha empeorado: al planificarlo estaba en ${esc(NOMBRE_ESTADO[plan.estado])}.</div>` : ''}
      <button type="button" class="icono" data-borrar-plan="${esc(plan.id)}" aria-label="Borrar el plan del ${esc(cuandoPlan(plan))}">✕</button>
      <div class="acciones-plan">${
        fase === 'pendiente'
          ? `<button type="button" class="enlace" data-calendario-plan="${esc(plan.id)}">Al calendario</button>${val && val.estado !== 'sin-prevision' ? `<button type="button" class="enlace" data-informe-plan="${esc(plan.id)}">Informe para el cliente</button>` : ''}`
          : `<button type="button" class="enlace" data-volado-plan="${esc(plan.id)}">${fase === 'terminado' ? 'Guardar en el diario' : 'He volado'}</button>`
      }</div>
    </li>`;
  });
  const aviso = !CON_AVISO
    ? 'Este navegador no deja avisar en segundo plano: mira aquí antes del vuelo.'
    : almacen.aviso()
      ? 'Si la previsión de un plan empeora, te llega una notificación.'
      : 'Para que te avise si empeora aunque no abras la app, activa el aviso en Ajustes.';
  caja.innerHTML = `<h2 id="titulo-planes">Vuelos planificados</h2><ul class="lista-planes">${filas.join('')}</ul><p class="nota">${esc(aviso)}</p>`;
}

// El plan como .ics: con «Compartir» del móvil si deja mandar ficheros (al
// calendario o al cliente por WhatsApp o correo); si no, se descarga.
async function planAlCalendario(id) {
  const plan = planesGuardados().find((x) => x.id === id);
  if (!plan) return;
  const pp = previsionPlan(plan);
  const ics = icsPlan(plan, pp && pp !== 'error' ? valorarPlan(plan, pp) : null);
  const nombre = `vuelo-${new Date(plan.ms).toISOString().slice(0, 10)}.ics`;
  const fichero = typeof File === 'function' ? new File([ics], nombre, { type: 'text/calendar' }) : null;
  try {
    if (fichero && navigator.canShare?.({ files: [fichero] })) {
      await navigator.share({ files: [fichero], title: `Vuelo · ${plan.lugar.nombre}` });
      return;
    }
  } catch (e) {
    if (e?.name === 'AbortError') return; // cerró el menú de compartir
    estado.fallo = `Calendario: ${e?.message ?? e}`;
  }
  bajarFichero(ics, 'text/calendar;charset=utf-8', nombre);
}

// Informe de un plan. Las zonas de ENAIRE son las de SU punto: si no es el
// de la pantalla, se preguntan a ENAIRE en el momento.
async function informePlan(id, boton) {
  const plan = planesGuardados().find((x) => x.id === id);
  const pp = plan && previsionPlan(plan);
  if (!pp || pp === 'error') return;
  const aqui = mismoSitio(plan.lugar, estado.lugar);
  let enaireZonas = estado.enaire;
  if (!aqui) {
    boton.textContent = 'Preguntando a ENAIRE…';
    enaireZonas = await consultarEnaire(plan.lugar.lat, plan.lugar.lon).catch(() => ({ estado: 'error' }));
  }
  const elevacion = aqui ? (estado.meteo?.elevacion ?? null) : (meteoPlanes.get(`${plan.lugar.lat},${plan.lugar.lon}`)?.meteo?.elevacion ?? null);
  $('#informe').innerHTML = htmlInforme(pp, { plan, enaireZonas, elevacion });
  boton.textContent = 'Informe para el cliente';
  window.print();
}

function abrirPlan() {
  const p = prevision();
  if (!p || !estado.lugar) return;
  $('#form-plan').reset();
  $('#plan-lugar').textContent = `En ${estado.lugar.nombre}, con ${p.dron.nombre} a ${p.ajustes.altitud} m.`;
  const k = Math.max(0, p.dias.findIndex((d) => d.clave === estado.dia));
  $('#plan-dia').innerHTML = p.dias.map((d, i) => `<option value="${i}"${i === k ? ' selected' : ''}>${esc(etiquetaDia(d.clave, i))}</option>`).join('');
  horasPlan(p);
  $('#dlg-plan').showModal();
}

// Las horas del día elegido (las que quedan, si es hoy), empezando por la ventana si la hay.
function horasPlan(p = prevision()) {
  const d = p?.dias[Number($('#plan-dia').value)];
  if (!d) return;
  const horas = d.horas.filter((h) => h.ms + 3600000 > Date.now());
  const elegida = d.ventana?.inicio ?? horas[0]?.ms;
  $('#plan-hora').innerHTML = horas.map((h) => `<option value="${h.ms}"${h.ms === elegida ? ' selected' : ''}>${esc(hora(h.ms, p.zona))}</option>`).join('');
  previaPlan(p);
}

function planDelFormulario(p) {
  const ms = Number($('#plan-hora').value);
  if (!Number.isFinite(ms) || !ms) return null;
  const borrador = crearPlan({ ms, horas: Number($('#plan-horas').value), lugar: estado.lugar, zona: p.zona, nota: $('#plan-nota').value, ajustes: estado.ajustes });
  // La referencia de «empeora», calculada igual que la calculará el instalador.
  const val = valorarPlan(borrador, previsionPlan(borrador) ?? p);
  return { plan: { ...borrador, estado: val.estado in NOMBRE_ESTADO ? val.estado : null }, val };
}

function previaPlan(p = prevision()) {
  const r = p && planDelFormulario(p);
  $('#plan-previa').textContent = r ? `Ahora mismo: ${textoValoracion(r.val).toLowerCase()}.` : 'No quedan horas ese día.';
  pintarHuecos(p);
}

// Los huecos de la semana donde caben las horas pedidas; tocar uno lo elige.
function pintarHuecos(p = prevision()) {
  const caja = $('#plan-huecos');
  if (!p) return void (caja.innerHTML = '');
  const n = Number($('#plan-horas').value);
  const huecos = huecosPlan(p, n);
  const k = (clave) => p.dias.findIndex((d) => d.clave === clave);
  const elegido = Number($('#plan-hora').value);
  caja.innerHTML = !huecos.length
    ? `<p class="nota">En toda la previsión no hay ${n} h seguidas en las que se pueda volar.</p>`
    : `<p class="nota">${huecos[0].estado === 'ok' ? `Con ${n} h seguidas en verde:` : `Ningún día tiene ${n} h seguidas en verde; en ámbar:`}</p>
      <div class="huecos">${huecos
        .map((x) => `<button type="button" class="chip ${x.estado}${x.ms === elegido ? ' activo' : ''}" data-hueco="${x.ms}" data-hueco-dia="${k(x.clave)}">${esc(etiquetaDia(x.clave, k(x.clave)))} ${esc(hora(x.ms, p.zona))}</button>`)
        .join('')}</div>`;
}

function elegirHueco(b) {
  $('#plan-dia').value = b.dataset.huecoDia;
  horasPlan();
  $('#plan-hora').value = b.dataset.hueco;
  previaPlan();
}

function guardarPlan(e) {
  e.preventDefault();
  const p = prevision();
  const r = p && planDelFormulario(p);
  if (!r) return;
  const lista = planesGuardados();
  if (!lista.some((x) => x.id === r.plan.id) && lista.length >= MAXIMO_PLANES) {
    $('#plan-previa').textContent = `Ya tienes ${MAXIMO_PLANES} vuelos planificados: borra alguno para añadir otro.`;
    return;
  }
  if (!almacen.guardarPlanes(anadirPlan(lista, r.plan, Date.now(), MARGEN_DIARIO))) return void ($('#plan-previa').textContent = NO_CABE);
  $('#dlg-plan').close();
  sincronizarAviso([r.plan.id]); // guardado otra vez: lo visto antes ya no vale
  pintarPlanes();
  $('#planes').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function guardarVuelo(e) {
  e.preventDefault();
  $('#vuelo-error').textContent = '';
  const vp = estado.vueloPlan;
  const p = vp ? vp.p : prevision();
  const h = vp ? vp.h : p?.horas.find((x) => x.ms === estado.vueloMs);
  const valoracion = new FormData($('#form-vuelo')).get('valoracion');
  if (!h || !valoracion) return;
  const escrito = $('#vuelo-viento').value;
  const unidad = UNIDADES[estado.ajustes.unidades];
  const vientoMedido = escrito === '' ? null : Number(escrito) / unidad.factor;
  if (vientoMedido !== null && !(vientoMedido >= 0 && vientoMedido <= MEDIDO_MAXIMO)) return void ($('#vuelo-error').textContent = `¿Seguro que el viento era de ${escrito} ${unidad.nombre}? Míralo: va en ${unidad.nombre}.`);
  const entrada = crearEntrada(p, h, vp ? vp.lugar : estado.lugar, { valoracion, nota: $('#txt-vuelo').value, ms: vp ? vp.ms : Date.now(), vientoMedido });
  if (!almacen.guardarDiario(anadirEntrada(diarioValido(almacen.diario()), entrada))) return void ($('#vuelo-error').textContent = NO_CABE);
  if (vp) {
    // Apuntado: el plan ya ha cumplido.
    almacen.guardarPlanes(planesGuardados().filter((x) => x.id !== vp.id));
    estado.vueloPlan = null;
    sincronizarAviso([vp.id]);
    pintarPlanes();
  }
  $('#dlg-vuelo').close();
  pintarDiario();
  cambiarVista('diario');
}

// ---------- Trabajos ----------

const trabajosGuardados = () => trabajosValidos(almacen.trabajos());
const fmtFecha = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const fmtDiaCorto = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', timeZone: 'UTC' });
const fechaLarga = (clave) => fmtFecha.format(new Date(`${clave}T12:00:00Z`));
const diaCorto = (clave) => fmtDiaCorto.format(new Date(`${clave}T12:00:00Z`));
const horaCorta = (ms, zona) => hora(ms, zona).slice(0, 2);
const listaY = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}`);

function textoOrganizado(t, org, zona) {
  const jornada = (d) => `${fechaLarga(d.clave)} de ${hora(d.inicio, zona)} a ${hora(d.fin, zona)}`;
  const elegidos = listaY(org.elegidos.map(jornada));
  const hasta = org.hastaPrevision ? ` (la previsión llega hasta el ${fechaLarga(org.hastaPrevision)})` : '';
  const seguidas = t.jornadas > 1 && !t.fraccionable ? `${t.jornadas} días seguidos` : `${t.jornadas} ${t.jornadas === 1 ? 'día' : 'días'}`;
  switch (org.estado) {
    case 'ok':
      return `Lo mejor: ${elegidos}.`;
    case 'precaucion': {
      const motivos = [...new Set(org.elegidos.flatMap((d) => d.motivos ?? []))].join(', ').toLowerCase();
      return `Lo mejor, con precaución${motivos ? ` (${motivos})` : ''}: ${elegidos}.`;
    }
    case 'incompleto':
      return `De momento: ${elegidos}. ${org.faltan === 1 ? 'Falta 1 jornada' : `Faltan ${org.faltan} jornadas`}: se verá cuando haya previsión${hasta}.`;
    case 'pendiente':
      return `Aún no se puede saber: no hay ${seguidas} volables con la previsión de hoy${hasta}.`;
    case 'imposible':
      return org.elegidos.length
        ? `Con la previsión de hoy solo se puede volar ${org.elegidos.length} de ${t.jornadas} jornadas dentro del permiso: ${elegidos}.`
        : `Con la previsión de hoy no hay ${seguidas} volables dentro del permiso.`;
    default:
      return 'El permiso ya terminó.';
  }
}

// La previsión de un trabajo. De un punto, como un vuelo planificado; de una
// traza o de varios puntos, una descarga con todos sus puntos de tiempo y,
// cada hora, la del punto peor.
const meteoTrabajos = new Map();
function previsionTrabajo(t) {
  return t.lugar.forma ? previsionPuntos(puntosTiempo(t.lugar), t.ajustes) : previsionPlan(t);
}

// La previsión de varios puntos (traza o sitios sueltos de un trabajo, y los
// vuelos planificados que salen de él): una descarga para todos y, cada hora,
// la del punto peor.
function previsionPuntos(puntos, ajustes) {
  const clave = puntos.map((p) => `${p.lat},${p.lon}`).join(';');
  const m = meteoTrabajos.get(clave);
  if (!m || caduca(m)) {
    recordar(meteoTrabajos, clave, { estado: 'cargando', lista: m?.lista ?? null, ms: Date.now() }, 20);
    cargarPrevisionVarios(puntos)
      .then((lista) => meteoTrabajos.set(clave, { estado: 'listo', lista, ms: Date.now() }))
      .catch(() => meteoTrabajos.set(clave, { estado: 'error', lista: m?.lista ?? null, ms: Date.now() })) // un fallo no borra la que había
      .finally(() => {
        pintarTrabajos();
        pintarPlanes();
      });
  }
  const actual = meteoTrabajos.get(clave);
  if (actual.lista) {
    // La misma mientras no cambie la de ningún punto (así la agenda, que
    // cuesta más, tampoco se rehace).
    const partes = actual.lista.map((meteo, i) => previsionParaPlan(meteo, puntos[i], ajustes));
    if (!actual.partes || actual.partes.length !== partes.length || partes.some((x, i) => x !== actual.partes[i])) Object.assign(actual, { partes, combinada: combinarPrevisiones(partes) });
    return actual.combinada;
  }
  return actual.estado === 'error' ? 'error' : null;
}

const km = (x) => `${x.toLocaleString('es-ES', { maximumFractionDigits: x < 10 ? 1 : 0 })} km`;
function textoZona(lugar) {
  if (!lugar.forma) return '';
  const n = puntosTiempo(lugar).length;
  const zona = lugar.forma === 'traza' ? `traza de ${km(longitudKm(lugar.puntos))}` : `${lugar.puntos.length} puntos`;
  return `${zona}, el tiempo mirado en ${n} ${n === 1 ? 'punto' : 'puntos'}`;
}

// Todos los trabajos a la vez: los que no se pueden solapar no comparten
// horas con otros ni con los vuelos planificados a mano.
function organizarTrabajos(lista) {
  const pps = new Map(lista.map((t) => [t.id, previsionTrabajo(t)]));
  const deTrabajos = new Set(lista.flatMap((t) => t.planes));
  const otros = planesGuardados()
    .filter((x) => !deTrabajos.has(x.id))
    .map((x) => ({ inicio: x.ms, fin: x.ms + x.horas * 3600000 }));
  const listos = lista.map((t) => ({ trabajo: t, p: pps.get(t.id) && pps.get(t.id) !== 'error' ? pps.get(t.id) : null }));
  return { pps, orgs: organizarTodos(listos, Date.now(), otros) };
}

// Las jornadas que la agenda da a cada trabajo, por su id. Sin fechas de
// agenda, o si no le encuentra sitio, el trabajo se queda con su propuesta.
function jornadasDeAgenda(lista, pps) {
  const a = agendaGuardada();
  const salida = new Map();
  if (!lista.length || !agendaLista(a)) return salida;
  for (const d of calcularAgenda(lista, pps, a).dias)
    for (const x of d.paradas) {
      const una = { clave: d.clave, estado: x.estado, motivos: x.motivos, de: horaReloj(x.inicio), a: horaReloj(x.fin), inicio: x.msHora, fin: x.msHora === null ? null : x.msHora + x.horasTocadas * 3600000 };
      salida.set(x.trabajo.id, [...(salida.get(x.trabajo.id) ?? []), una]);
    }
  return salida;
}
const estadoAgenda = (js) => ['no', 'precaucion', 'sin-prevision'].filter((e) => js.some((j) => j.estado === e)).map((e) => ({ no: 'imposible', precaucion: 'precaucion', 'sin-prevision': 'pendiente' })[e])[0] ?? 'ok';
function textoEnAgenda(t, js) {
  const como = { ok: '', precaucion: ' (con precaución)', no: ' (ya no se puede volar)', 'sin-prevision': ' (aún sin previsión)' };
  const faltan = t.jornadas - js.length;
  return `En la agenda: ${listaY(js.map((j) => `${fechaLarga(j.clave)} de ${j.de} a ${j.a}${como[j.estado]}`))}.${faltan > 0 ? ` ${faltan === 1 ? 'Falta 1 jornada' : `Faltan ${faltan} jornadas`} por colocar.` : ''}`;
}

function pintarTrabajos() {
  if (estado.vista !== 'trabajos') return;
  const lista = trabajosGuardados();
  const planes = planesGuardados();
  const { pps, orgs } = organizarTrabajos(lista);
  // Con la agenda en marcha manda ella: la ficha dice sus días, no otros.
  const deAgenda = jornadasDeAgenda(lista, pps);
  $('#lista-trabajos').innerHTML = lista
    .map((t) => {
      const pp = pps.get(t.id);
      const suyas = deAgenda.get(t.id);
      const org = orgs.has(t.id) && suyas ? { ...orgs.get(t.id), elegidos: suyas, estado: estadoAgenda(suyas) } : (orgs.get(t.id) ?? null);
      const tipo = MISIONES[t.tipo]?.nombre ?? t.tipo;
      const jornadas = `${t.jornadas === 1 ? `1 jornada de ${t.horasJornada} h` : `${t.jornadas} jornadas de ${t.horasJornada} h, ${t.fraccionable ? 'se pueden partir' : 'seguidas'}`}${t.exclusivo ? ', sin solapar con otros trabajos' : ''}`;
      const cabecera = `<div><strong>${esc(t.nombre)}</strong> · ${esc(t.lugar.nombre)}${t.lugar.forma ? ` <span class="nota">(${esc(textoZona(t.lugar))})</span>` : ''}</div>
        <div class="nota">${esc(tipo)} · permiso del ${esc(fechaLarga(t.desde))} al ${esc(fechaLarga(t.hasta))} · de ${esc(t.horaInicio)} a ${esc(t.horaFin)} h · ${esc(jornadas)}</div>`;
      const borrar = `<button type="button" class="icono" data-borrar-trabajo="${esc(t.id)}" aria-label="Borrar el trabajo ${esc(t.nombre)}">✕</button>`;
      if (!org) {
        return `<li class="trabajo">${cabecera}${borrar}<div class="t-propuesta">${pp === 'error' ? 'No se pudo descargar la previsión' : 'Mirando la previsión…'}</div></li>`;
      }
      const jornadaDe = new Map(org.elegidos.map((d, k) => [d.clave, k + 1]));
      const dias = org.dias
        .map((d) => {
          const k = jornadaDe.get(d.clave);
          const parada = suyas && k ? suyas[k - 1] : null;
          const texto = parada ? `${parada.de}–${parada.a}` : d.inicio ? `${horaCorta(d.inicio, pp.zona)}–${horaCorta(d.fin, pp.zona).replace(/^00$/, '24')} h` : d.estado === 'sin-prevision' ? 'Sin previsión' : (d.porQue ?? 'Sin vuelo');
          const abierto = estado.trabajoDia?.id === t.id && estado.trabajoDia.clave === d.clave;
          return `<li><button type="button" class="t-dia ${esc(parada?.estado ?? d.estado)}${k ? ' elegido' : ''}${abierto ? ' abierto' : ''}" data-trabajo-dia="${esc(t.id)}" data-clave="${esc(d.clave)}" aria-expanded="${abierto}" aria-label="${esc(diaCorto(d.clave))}: ${esc(texto)}${k ? `, jornada ${k}` : ''}. Ver su previsión"><b>${esc(diaCorto(d.clave))}</b><span>${esc(texto[0].toUpperCase() + texto.slice(1))}</span>${k ? `<em>Jornada ${k}</em>` : ''}</button></li>`;
        })
        .join('');
      // Lo apuntado en «Vuelos planificados» desde este trabajo, y si la
      // propuesta de hoy ya no coincide.
      const apuntados = planes.filter((x) => t.planes.includes(x.id));
      const propuestos = org.elegidos.map((d) => d.inicio).join();
      const cambiado = apuntados.length > 0 && apuntados.map((x) => x.ms).sort((a, b) => a - b).join() !== propuestos;
      const apuntar = !suyas && org.elegidos.length && (!apuntados.length || cambiado)
        ? `<button type="button" class="enlace" data-apuntar-trabajo="${esc(t.id)}">${cambiado ? 'Mover los vuelos a la propuesta nueva' : org.elegidos.length === 1 ? 'Apuntar el vuelo' : `Apuntar los ${org.elegidos.length} vuelos`}</button>`
        : '';
      return `<li class="trabajo e-${esc(org.estado)}">${cabecera}${borrar}
        <div class="t-propuesta">${esc(suyas ? textoEnAgenda(t, suyas) : textoOrganizado(t, org, pp.zona))}</div>
        ${apuntados.length ? `<div class="nota">Apuntado en vuelos planificados: ${esc(listaY(apuntados.map((x) => cuandoPlan(x))))}.</div>` : ''}
        ${cambiado ? `<div class="t-cambio">${suyas ? 'La agenda ha cambiado: vuelve a apuntar sus vuelos.' : 'La previsión ha cambiado: ahora hay mejores días.'}</div>` : ''}
        ${dias ? `<ul class="t-dias" aria-label="Días del permiso: toca uno para ver su previsión">${dias}</ul>` : ''}
        ${estado.trabajoDia?.id === t.id ? previsionDiaTrabajo(t, pp, org, estado.trabajoDia.clave) : ''}
        <div class="acciones-plan">${apuntar}<button type="button" class="enlace" data-editar-trabajo="${esc(t.id)}">Editar</button></div>
      </li>`;
    })
    .join('');
  $('#trabajos-ayuda').hidden = lista.length > 0;
  if (!lista.length) $('#lista-trabajos').innerHTML = '<li class="nota sin-trabajos">Aún no tienes trabajos.</li>';
  pintarAgenda(lista, pps);
}

// ---------- Agenda: todos los trabajos, día a día ----------

const agendaGuardada = () => ajustesAgenda(almacen.agenda());
const agendaLista = (a) => Boolean(a.desde && a.hasta);
// La agenda con la previsión que haya de cada trabajo (sin previsión aún,
// el trabajo sale como «mirando la previsión»).
// Con muchos trabajos cuesta (segundos en un móvil): solo se rehace si cambian
// los trabajos, sus previsiones, los ajustes o la hora.
let memoAgenda = null;
function calcularAgenda(lista, pps, ajustes) {
  const conP = lista.map((t) => {
    const pp = pps.get(t.id);
    return { trabajo: t, p: pp && pp !== 'error' ? pp : null };
  });
  const clave = JSON.stringify([lista, ajustes, horaEnCurso()]);
  if (memoAgenda?.clave !== clave || memoAgenda.ps.some((p, i) => p !== conP[i].p)) memoAgenda = { clave, ps: conP.map((x) => x.p), valor: organizarAgenda(conP, ajustes) };
  return memoAgenda.valor;
}
const POR_QUE_FUERA = {
  lejos: (a) => `está demasiado lejos para ir, trabajar y volver en ${String(a.jornadaMax).replace('.', ',')} h`,
  tiempo: () => 'no hay tiempo volable que quepa en sus fechas',
  'fuera-de-fechas': () => 'su permiso no cae en las fechas de la agenda',
  'sin-dias': () => 'su permiso ya terminó o no le quedan días',
  'sin-datos': () => 'aún no ha llegado su previsión',
  'fijado-no-cabe': () => 'su día fijado ya no cabe (pasó su horario o no da tiempo a llegar): suéltalo o cambia la fecha',
  'sin-laborables': () => 'sus fechas caen en días que no trabajáis o en festivo (cámbialo en Ajustes → Oficina)',
};

function opcionesBase(a) {
  const ops = [];
  if (a.base) ops.push({ v: 'guardada', texto: `Donde está ahora (${a.base.nombre || 'Oficina'})`, lugar: a.base });
  if (estado.lugar && !mismoSitio(estado.lugar, a.base)) ops.push({ v: 'lugar', texto: `${estado.lugar.nombre || 'El lugar de la previsión'} (el de la previsión)`, lugar: estado.lugar });
  estado.favoritos.forEach((f, i) => {
    if (!ops.some((o) => mismoSitio(o.lugar, f))) ops.push({ v: `fav:${i}`, texto: f.nombre, lugar: f });
  });
  ops.push({ v: 'ninguna', texto: 'Sin oficina: cada día empiezo en el primer trabajo', lugar: null });
  return ops;
}

function pintarAgenda(lista, pps) {
  const a = agendaGuardada();
  const lista0 = !lista.length;
  // Sin trabajos no hay nada que organizar: que se vea solo cómo añadir uno.
  $('#agenda').hidden = lista0;
  $('#agenda-ayuda').hidden = agendaLista(a) && !estado.agendaEditando;
  const editar = estado.agendaEditando || !agendaLista(a);
  const form = $('#form-agenda');
  const habia = !form.hidden;
  form.hidden = lista0 || !editar;
  if (!form.hidden && !habia) {
    // Al abrir el formulario: lo guardado o, si no hay, las fechas que
    // abarcan los permisos de los trabajos.
    const hoy = hoyLocal();
    const desdes = lista.map((t) => (t.desde > hoy ? t.desde : hoy)).sort();
    $('#ag-desde').value = a.desde ?? desdes[0] ?? hoy;
    $('#ag-hasta').value = a.hasta ?? lista.map((t) => t.hasta).sort().at(-1) ?? hoy;
    $('#ag-error').textContent = '';
  }
  $('#ag-oficina').innerHTML = `${esc(textoOficina(a))}. <button type="button" class="enlace" data-accion="ir-oficina">Cambiar en Ajustes</button>`;
  if (lista0) {
    $('#agenda-resumen').innerHTML = '<p class="nota">Añade tus trabajos (abajo) y aquí te los organizo por días.</p>';
    $('#agenda-plan').innerHTML = '';
    return;
  }
  if (!agendaLista(a)) {
    $('#agenda-resumen').innerHTML = '';
    $('#agenda-plan').innerHTML = '';
    return;
  }
  $('#agenda-resumen').innerHTML = `<p class="ag-resumen"><span>Del <b>${esc(fechaLarga(a.desde))}</b> al <b>${esc(fechaLarga(a.hasta))}</b> · ${esc(textoOficina(a))}</span>${editar ? '' : '<button type="button" class="enlace" data-accion="agenda-cambiar">Cambiar fechas</button><button type="button" class="enlace" data-accion="ir-oficina">Oficina</button>'}</p>`;
  const ag = calcularAgenda(lista, pps, a);
  const esperando = ag.sinSitio.some((x) => x.porQue === 'sin-datos');
  const dias = ag.dias
    .map((d) => {
      const ambar = d.paradas.some((x) => x.estado === 'precaucion');
      const paradas = d.paradas
        .map((x, i) => {
          const est = x.estado === 'ok' ? 'Buen tiempo' : x.estado === 'precaucion' ? `Con precaución${x.motivos.length ? ` (${x.motivos.join(', ').toLowerCase()})` : ''}` : x.estado === 'no' ? 'Ya no se puede volar ese día: habla con el cliente o suéltalo' : 'Aún sin previsión';
          const fijar = x.fijado
            ? `<button type="button" class="enlace ag-fijado" data-fijar-trabajo="${esc(x.trabajo.id)}" data-fijar="0" aria-label="Soltar ${esc(x.trabajo.nombre)}: que la agenda pueda moverlo">📌 Fijado · soltar</button>`
            : `<button type="button" class="enlace" data-fijar-trabajo="${esc(x.trabajo.id)}" data-fijar="1" aria-label="Fijar ${esc(x.trabajo.nombre)} en ${x.de > 1 ? 'sus días' : 'este día'}">Fijar</button>`;
          const coche = x.viaje ? `${duracion(x.viaje)} de coche ${i ? 'desde el anterior' : 'desde la base'}` : i ? 'al lado del anterior' : '';
          return `<li class="ag-parada e-${esc(x.estado)}"><span class="ag-hora">${esc(horaReloj(x.inicio))}–${esc(horaReloj(x.fin))}</span> <strong>${esc(x.trabajo.nombre)}</strong>${x.trabajo.lugar.nombre ? ` <span class="nota">· ${esc(x.trabajo.lugar.nombre)}</span>` : ''}${x.de > 1 ? ` <span class="nota">jornada ${esc(x.jornada)} de ${esc(x.de)}</span>` : ''}<br><span class="ag-estado">${esc(est)}</span>${Number.isFinite(x.sol) ? ` <span class="nota">· sol a ${Math.round(x.sol)}°</span>` : ''}${coche ? ` <span class="nota">· ${esc(coche)}</span>` : ''} ${fijar}</li>`;
        })
        .join('');
      const vuelta = a.base ? `vuelves sobre las ${horaReloj(d.vuelta)}` : `acabas sobre las ${horaReloj(d.vuelta)}`;
      const coche = `${d.conduccion ? ` · ${duracion(d.conduccion)} de coche (${Math.round(d.km)} km)` : ''} · jornada de ${duracion(d.jornada)}`;
      const abierto = estado.agendaMapa === d.clave;
      return `<li class="ag-dia${d.provisional ? ' provisional' : ''}${ambar ? ' con-precaucion' : ''}">
          <div class="ag-cab"><b>${esc(fechaLarga(d.clave))}</b>${d.provisional ? ' <span class="nota">· provisional: aún sin previsión</span>' : ''}<button type="button" class="enlace" data-agenda-mapa="${esc(d.clave)}" aria-expanded="${abierto}">${abierto ? 'Cerrar el mapa' : 'Ver en el mapa'}</button></div>
          <div class="nota">${a.base ? `Sales a las ${esc(horaReloj(d.salida))}, ` : `Empiezas a montar a las ${esc(horaReloj(d.paradas[0].inicio - 0.5))}, `}${esc(vuelta)}${esc(coche)}</div>
          <ol class="ag-paradas">${paradas}</ol>
          ${abierto ? `<div class="mapa ag-mapa" data-agenda-mapa-caja="${esc(d.clave)}"></div><p class="nota">${a.base ? 'De la base a cada trabajo, en orden, y vuelta: la línea es la recta, no la carretera.' : 'Los trabajos del día, en orden: la línea es la recta, no la carretera.'}</p>` : ''}
        </li>`;
    })
    .join('');
  const fuera = ag.sinSitio
    .map((x) => `${esc(x.trabajo.nombre)}${x.jornadas > 1 ? ` (${esc(x.jornadas)} jornadas)` : ''}: ${esc(POR_QUE_FUERA[x.porQue](a))}`)
    .join('; ');
  const apuntables = planesDeAgenda(ag).length;
  const saltados = festivosSaltados(a);
  $('#agenda-plan').innerHTML = `${dias ? `<ol class="ag-dias" aria-label="La agenda, día a día">${dias}</ol>` : `<p class="nota">${esperando ? 'Mirando la previsión…' : 'Ningún trabajo cabe en estas fechas.'}</p>`}
    ${fuera ? `<p class="${ag.sinSitio.every((x) => x.porQue === 'sin-datos') ? 'nota' : 'ag-fuera'}">Sin sitio en la agenda: ${fuera}.</p>` : ''}
    ${dias ? `<p class="nota">${ag.dias.length === 1 ? '1 día' : `${ag.dias.length} días`} de trabajo${ag.conduccion ? `, ${duracion(ag.conduccion)} de coche en total${ag.dias.length > 1 ? ` (${duracion(ag.conduccionMedia)} de media al día)` : ''}` : ''}. Se vuelve a organizar con cada previsión nueva.</p>` : ''}
    ${saltados.length ? `<p class="nota">Me salto ${saltados.length === 1 ? 'el festivo' : 'los festivos'}: ${esc(listaY(saltados.map((f) => `${diaCorto(f.clave)} (${f.nombre})`)))}. Los de tu comunidad o tu pueblo no los sé.</p>` : ''}
    ${dias ? `<div class="acciones-plan">${apuntables ? `<button type="button" class="enlace" data-accion="agenda-apuntar">Apuntar ${apuntables === 1 ? 'el vuelo' : `los ${apuntables} vuelos`} en vuelos planificados</button>` : ''}<button type="button" class="enlace" data-accion="agenda-compartir">Compartir</button>${icsAgenda(ag, a) ? '<button type="button" class="enlace" data-accion="agenda-calendario">Al calendario</button>' : ''}</div>` : ''}`;
  pintarMapaAgenda(ag, a);
}

// El mapa del día abierto: el recorrido con su línea y un punto por sitio.
function pintarMapaAgenda(ag, a) {
  const caja = document.querySelector('[data-agenda-mapa-caja]');
  if (!caja) return;
  const d = ag.dias.find((x) => x.clave === caja.dataset.agendaMapaCaja);
  if (!d) return;
  const puntos = recorridoDia(d, a);
  const { width, height } = caja.getBoundingClientRect();
  const c = centroDe(puntos);
  const m = crearMapa(caja, { lat: c.lat, lon: c.lon, z: zoomParaVer(puntos, width || 320, height || 300), alMarcar: () => m.quitarMarca() });
  m.ponerRuta(puntos, true);
}

function contexto() {
  const lista = trabajosGuardados();
  const { pps } = organizarTrabajos(lista);
  const a = agendaGuardada();
  return { a, ag: calcularAgenda(lista, pps, a) };
}

// Al equipo: el menú de compartir del móvil o, si no hay, al portapapeles.
async function compartirAgenda(boton) {
  const { a, ag } = contexto();
  const texto = textoAgenda(ag, a);
  try {
    if (navigator.share) await navigator.share({ title: 'Agenda de trabajos', text: texto });
    else {
      await navigator.clipboard.writeText(texto);
      boton.textContent = 'Copiada';
      setTimeout(() => (boton.textContent = 'Compartir'), 2000);
    }
  } catch (e) {
    if (e?.name !== 'AbortError') estado.fallo = `Compartir la agenda: ${e?.message ?? e}`;
  }
}

async function agendaAlCalendario() {
  const { a, ag } = contexto();
  const ics = icsAgenda(ag, a);
  if (!ics) return;
  const nombre = `agenda-${a.desde}.ics`;
  const fichero = typeof File === 'function' ? new File([ics], nombre, { type: 'text/calendar' }) : null;
  try {
    if (fichero && navigator.canShare?.({ files: [fichero] })) {
      await navigator.share({ files: [fichero], title: 'Agenda de trabajos' });
      return;
    }
  } catch (e) {
    if (e?.name === 'AbortError') return;
    estado.fallo = `Calendario: ${e?.message ?? e}`;
  }
  bajarFichero(ics, 'text/calendar;charset=utf-8', nombre);
}

// ---------- Oficina (Ajustes): de dónde y a qué hora se sale ----------

const horaATexto = (h) => horaReloj(h);
const NOMBRE_DIA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
// «de lunes a viernes», «de lunes a sábado» o la lista de días sueltos.
function textoLaborables(ds) {
  const orden = [1, 2, 3, 4, 5, 6, 0].filter((d) => ds.includes(d));
  if (!orden.length) return 'ningún día';
  const pos = orden.map((d) => (d + 6) % 7);
  const seguidos = pos.every((p, i) => !i || p === pos[i - 1] + 1);
  if (orden.length === 7) return 'todos los días';
  if (seguidos && orden.length > 2) return `de ${NOMBRE_DIA[orden[0]]} a ${NOMBRE_DIA[orden.at(-1)]}`;
  return listaY(orden.map((d) => NOMBRE_DIA[d]));
}
function textoOficina(a) {
  const jornada = `${textoLaborables(a.laborables)}${a.festivos ? ' y festivos' : ''}, jornadas de hasta ${String(a.jornadaMax).replace('.', ',')} h`;
  return a.base ? `Saliendo de ${a.base.nombre || 'la oficina'} a las ${horaATexto(a.salidaOficina)} · ${jornada}` : `Sin oficina: cada día empieza en el primer trabajo · ${jornada}`;
}

// El nombre que se pone a la oficina al elegir un sitio: el suyo, salvo
// los que no dicen nada («Punto del mapa», «Mi ubicación»).
const NOMBRES_SIN_SITIO = new Set(['', 'Punto del mapa', 'Mi ubicación', 'Ubicación actual']);
const nombreOficina = (n) => (NOMBRES_SIN_SITIO.has(String(n ?? '').trim()) ? 'Oficina' : String(n).trim().slice(0, 60));

let mapaOficina = null;
// Guarda la oficina en este punto y lo dice. Pide además al navegador que
// no borre lo guardado por su cuenta (Safari lo hace con las webs que no se
// abren en unos días; instalada o con este permiso, no).
function ponerOficina(p, como) {
  const antes = agendaGuardada();
  const ok = almacen.guardarAgenda(ajustesAgenda({ ...almacen.agenda(), ...antes, base: { nombre: antes.base?.nombre || 'Oficina', lat: p.lat, lon: p.lon } }));
  navigator.storage?.persist?.().catch(() => {});
  pintarOficina();
  if (mapaOficina) mapaOficina.centrar(p.lat, p.lon);
  $('#oficina-actual').textContent = ok
    ? `Oficina guardada ${como} (${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}). ${textoOficina(agendaGuardada())}.`
    : 'No se pudo guardar: el navegador no deja guardar datos (¿modo privado?).';
}

async function oficinaPorGps(b) {
  if (!navigator.geolocation) return void ($('#oficina-actual').textContent = 'Este navegador no da la ubicación: toca la oficina en el mapa.');
  b.classList.add('girando');
  try {
    const p = await pedirUbicacion(navigator.geolocation);
    ponerOficina({ lat: p.coords.latitude, lon: p.coords.longitude }, `con tu ubicación (${textoPrecision(p.coords.accuracy)})`);
  } catch (e) {
    $('#oficina-actual').textContent = mensajeUbicacion(e);
  } finally {
    b.classList.remove('girando');
  }
}
function pintarOficina() {
  const a = agendaGuardada();
  const ops = opcionesBase(a);
  $('#of-lugar').innerHTML = ops.map((o) => `<option value="${esc(o.v)}">${esc(o.texto)}</option>`).join('');
  $('#of-lugar').value = a.base ? 'guardada' : 'ninguna';
  if (document.activeElement !== $('#of-nombre')) $('#of-nombre').value = a.base?.nombre ?? '';
  $('#of-nombre').disabled = !a.base;
  $('#of-salida').value = horaATexto(a.salidaOficina);
  $('#of-jornada').value = String(a.jornadaMax);
  $('#of-festivos').checked = a.festivos;
  for (const c of document.querySelectorAll('#of-dias input')) c.checked = a.laborables.includes(Number(c.value));
  $('#oficina-actual').textContent = `${textoOficina(a)}.`;
  // El mapa, con la oficina marcada (o en el lugar de la previsión, para
  // ponerla tocando). Solo con la vista a la vista: oculto no tiene tamaño.
  if (estado.vista !== 'ajustes' || $('#oficina').hidden || !$('#of-detalles').open) return;
  const centro = a.base ?? estado.lugar;
  if (!centro) return;
  if (!mapaOficina) {
    mapaOficina = crearMapa($('#of-mapa'), {
      lat: centro.lat,
      lon: centro.lon,
      z: 14,
      alMarcar: (p) => {
        mapaOficina.quitarMarca();
        ponerOficina(p, 'en el mapa');
      },
    });
  } else if (a.base) mapaOficina.centrar(a.base.lat, a.base.lon);
  mapaOficina.ponerRuta(a.base ? [{ lat: a.base.lat, lon: a.base.lon }] : [], false);
}

// Cada cambio se guarda al momento (como el resto de Ajustes); lo que no
// vale vuelve a lo que había.
function guardarOficina(e) {
  const antes = agendaGuardada();
  let base = antes.base;
  if (e?.target === $('#of-lugar')) {
    const op = opcionesBase(antes).find((o) => o.v === $('#of-lugar').value);
    if (op && op.v !== 'guardada') base = op.lugar ? { nombre: nombreOficina(op.lugar.nombre), lat: op.lugar.lat, lon: op.lugar.lon } : null;
  }
  if (e?.target === $('#of-nombre') && base) base = { ...base, nombre: $('#of-nombre').value.trim().slice(0, 60) || 'Oficina' };
  const [h, m] = ($('#of-salida').value || '').split(':').map(Number);
  const salidaOficina = Number.isFinite(h) && Number.isFinite(m) ? h + m / 60 : antes.salidaOficina;
  const jornadaMax = Number($('#of-jornada').value);
  // Sin ningún día marcado no se podría organizar nada: se queda lo de antes.
  const marcados = [...document.querySelectorAll('#of-dias input:checked')].map((c) => Number(c.value));
  const laborables = marcados.length ? marcados : antes.laborables;
  almacen.guardarAgenda(ajustesAgenda({ ...almacen.agenda(), ...antes, base, salidaOficina, laborables, festivos: $('#of-festivos').checked, jornadaMax: Number.isFinite(jornadaMax) ? jornadaMax : antes.jornadaMax }));
  navigator.storage?.persist?.().catch(() => {});
  pintarOficina();
}

// Fijar un trabajo en los días que tiene hoy en la agenda (o soltarlo).
function fijarEnAgenda(id, fijar) {
  const { a, ag } = contexto();
  almacen.guardarAgenda({ ...almacen.agenda(), ...fijarTrabajo(a, ag, id, fijar) });
  const t = trabajosGuardados().find((x) => x.id === id);
  $('#anuncio-agenda').textContent = fijar ? `«${t?.nombre ?? ''}» fijado: la agenda ya no lo mueve.` : `«${t?.nombre ?? ''}» suelto: la agenda lo vuelve a colocar en el mejor día.`;
  pintarTrabajos();
  document.querySelector(`[data-fijar-trabajo="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
}

function guardarAgenda(e) {
  e.preventDefault();
  const desde = $('#ag-desde').value;
  const hasta = $('#ag-hasta').value;
  if (!desde || !hasta) return void ($('#ag-error').textContent = 'Pon las dos fechas de los permisos.');
  if (hasta < desde) return void ($('#ag-error').textContent = 'La fecha final va antes que la inicial: revísalas.');
  if (hasta < hoyLocal()) return void ($('#ag-error').textContent = 'Esas fechas ya han pasado.');
  almacen.guardarAgenda({ ...almacen.agenda(), desde, hasta });
  estado.agendaEditando = false;
  pintarTrabajos();
  $('#agenda-plan .ag-dias, #agenda-plan p')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// Toda la agenda a «Vuelos planificados»: los vuelos que había apuntados
// desde cada trabajo se cambian por los de la agenda.
function apuntarAgenda() {
  const lista = trabajosGuardados();
  const { pps } = organizarTrabajos(lista);
  const ag = calcularAgenda(lista, pps, agendaGuardada());
  const vuelos = planesDeAgenda(ag);
  const ids = new Set(vuelos.map((v) => v.trabajo.id));
  const quitar = new Set(lista.filter((t) => ids.has(t.id)).flatMap((t) => t.planes));
  let planes = planesGuardados().filter((x) => !quitar.has(x.id));
  if (planes.length + vuelos.length > MAXIMO_PLANES) {
    $('#anuncio-agenda').textContent = `No caben: el máximo son ${MAXIMO_PLANES} vuelos planificados. Borra alguno.`;
    return;
  }
  const nuevosDe = new Map();
  for (const v of vuelos) {
    const t = v.trabajo;
    const pp = pps.get(t.id);
    const borrador = crearPlan({ ms: v.ms, horas: v.horas, nota: v.nota, lugar: t.lugar.forma ? { ...t.lugar, puntos: puntosTiempo(t.lugar) } : t.lugar, zona: pp.zona, ajustes: t.ajustes });
    const val = valorarPlan(borrador, pp);
    const plan = { ...borrador, estado: val.estado in NOMBRE_ESTADO ? val.estado : null };
    planes = anadirPlan(planes, plan, Date.now(), MARGEN_DIARIO);
    nuevosDe.set(t.id, [...(nuevosDe.get(t.id) ?? []), plan.id]);
  }
  almacen.guardarPlanes(planes);
  almacen.guardarTrabajos(lista.map((x) => (nuevosDe.has(x.id) ? { ...x, planes: nuevosDe.get(x.id) } : x)));
  sincronizarAviso([...quitar, ...[...nuevosDe.values()].flat()]);
  $('#anuncio-agenda').textContent = `${vuelos.length === 1 ? 'Apuntado 1 vuelo' : `Apuntados ${vuelos.length} vuelos`} en «Vuelos planificados» (Previsión).${CON_AVISO && almacen.aviso() ? ' Si empeoran, te aviso.' : ''}`;
  pintarPlanes();
  conFoco(pintarTrabajos);
}

// La previsión hora a hora de un día del permiso, dentro de la tarjeta del
// trabajo: con su dron, su altura y su tipo de trabajo, y en una traza la
// del peor punto. Resaltadas las horas del horario; con raya, la jornada.
function previsionDiaTrabajo(t, pp, org, clave) {
  const dia = pp.dias.find((d) => d.clave === clave);
  const elegido = org.elegidos.find((d) => d.clave === clave);
  const u = pp.ajustes.unidades;
  const ahora = Date.now();
  // El horario y dos horas a cada lado, por si compensa pedir que lo amplíen:
  // la madrugada no ayuda a decidir.
  const cerca = (h) => {
    const hh = Number(hora(h.ms, pp.zona).slice(0, 2));
    return hh >= t.horaInicio - 2 && hh < t.horaFin + 2;
  };
  const horas = dia ? dia.horas.filter((h) => h.ms + 3600000 > ahora && cerca(h)) : [];
  const titulo = `Previsión del ${fechaLarga(clave)}`;
  // La altura del sol decide en fotogrametría: sin su columna, un ✕ a las
  // 8:00 con viento flojo no se entendía.
  const cols = t.tipo === 'fotogrametria' ? [COLUMNA_SOL, ...columnas()] : columnas();
  if (!horas.length)
    return `<div class="t-prevision" role="region" aria-label="${esc(titulo)}"><p class="nota">${dia ? 'Ese día ya ha pasado.' : `Aún no hay previsión para ese día: llega hasta el ${esc(fechaLarga(pp.dias.at(-1)?.clave ?? clave))}.`}</p></div>`;
  const enHorario = (h) => {
    const hh = Number(hora(h.ms, pp.zona).slice(0, 2));
    return hh >= t.horaInicio && hh < t.horaFin;
  };
  const filas = horas
    .map((h) => {
      const porId = Object.fromEntries(h.factores.map((f) => [f.id, f.estado]));
      const enJornada = elegido && h.ms >= elegido.inicio && h.ms < elegido.fin;
      const clases = ['hora', h.estado, porId.luz !== 'ok' ? 'noche' : '', enHorario(h) ? 'en-horario' : 'fuera-horario', enJornada ? `en-ventana v-${elegido.estado}` : ''].filter(Boolean).join(' ');
      const motivos = h.estado === 'ok' ? '' : h.factores.filter((f) => f.estado === h.estado).map((f) => f.nombre).join(', ');
      return `<tr class="${clases}"><th scope="row">${esc(hora(h.ms, pp.zona))}</th><td class="t-estado"><span role="img" aria-label="${esc(ESTADOS[h.estado].texto)}${motivos ? `: ${esc(motivos)}` : ''}" title="${esc(motivos)}">${SIMBOLO[h.estado]}</span></td>${cols.map((c) => `<td class="e-${esc(porId[c.id] ?? 'sin-dato')}">${c.celda(h, u)}</td>`).join('')}</tr>`;
    })
    .join('');
  return `<div class="t-prevision" role="region" aria-label="${esc(titulo)}">
      <div class="t-prevision-cabecera"><strong>${esc(titulo)}</strong><button type="button" class="icono" data-trabajo-dia="${esc(t.id)}" data-clave="${esc(clave)}" aria-label="Cerrar la previsión del día">✕</button></div>
      ${org.dias.find((d) => d.clave === clave)?.estado === 'sin-prevision' ? '<p class="nota">La previsión de este día aún no llega a todo tu horario: lo que falta se verá en los próximos días.</p>' : ''}
      <p class="nota">Viento a ${esc(pp.ajustes.altitud)} m en ${esc(partesViento(0, u)[1])}${pp.puntos ? `; cada hora, la del peor de los ${esc(pp.puntos)} puntos` : ''}. En negrita, tu horario (${esc(t.horaInicio)}–${esc(t.horaFin)} h)${elegido ? '; con raya, la jornada propuesta' : ''}.</p>
      <div class="tabla-horas-marco"><table class="tabla-horas t-tabla">
        <thead><tr><th scope="col">Hora</th><th scope="col"><span class="visualmente-oculto">Volar</span></th>${cols.map((c) => `<th scope="col">${c.titulo}</th>`).join('')}</tr></thead>
        <tbody>${filas}</tbody>
      </table></div>
    </div>`;
}

function abrirTrabajo(id = null) {
  const t = id ? trabajosGuardados().find((x) => x.id === id) : null;
  estado.trabajoEditando = t?.id ?? null;
  estado.turnoTrabajo = (estado.turnoTrabajo ?? 0) + 1;
  $('#form-trabajo').reset();
  $('#titulo-trabajo').textContent = t ? 'Editar trabajo' : 'Nuevo trabajo';
  $('#trab-tipo').innerHTML = TIPOS_TRABAJO.map((m) => `<option value="${esc(m)}">${esc(MISIONES[m].nombre)}</option>`).join('');
  const hoy = hoyLocal();
  const dentroDe = (n) => new Date(Date.parse(`${hoy}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
  const ajustes = t?.ajustes ?? estado.ajustes;
  $('#trab-nombre').value = t?.nombre ?? '';
  $('#trab-tipo').value = t?.tipo ?? (TIPOS_TRABAJO.includes(estado.ajustes.mision) ? estado.ajustes.mision : 'general');
  // Sin trabajo, las fechas de los permisos de la agenda (si las hay).
  const ag = agendaGuardada();
  const agVale = agendaLista(ag) && ag.hasta >= hoy;
  $('#trab-desde').value = t?.desde ?? (agVale && ag.desde > hoy ? ag.desde : hoy);
  $('#trab-hasta').value = t?.hasta ?? (agVale ? ag.hasta : dentroDe(6));
  $('#trab-hora-inicio').value = String(t?.horaInicio ?? 9);
  $('#trab-hora-fin').value = String(t?.horaFin ?? 14);
  $('#trab-jornadas').value = String(t?.jornadas ?? 1);
  $('#trab-horas').value = String(t?.horasJornada ?? 2);
  $('#trab-fraccionable').checked = Boolean(t?.fraccionable);
  $('#trab-exclusivo').checked = Boolean(t?.exclusivo);
  // El sitio se elige aquí mismo (buscar, mapa, ubicación o fichero): el
  // trabajo no depende del lugar de la pantalla de previsión.
  const forma = t?.lugar.forma ?? 'punto';
  document.querySelector(`input[name="trab-forma"][value="${forma}"]`).checked = true;
  estado.dibujo = !t ? [] : t.lugar.puntos ? [...t.lugar.puntos] : [{ lat: t.lugar.lat, lon: t.lugar.lon }];
  $('#trab-nombre-zona').value = t?.lugar.nombre ?? '';
  $('#trab-resultados').innerHTML = '';
  const dron = DRONES.find((d) => d.id === ajustes.dron)?.nombre ?? (ajustes.dron === 'personalizado' ? 'tu dron personalizado' : 'tu dron');
  $('#trab-dron').textContent = `Se juzga con ${dron} a ${ajustes.altitud ?? estado.ajustes.altitud} m${t ? ' (los de cuando lo creaste)' : ' (los que tienes puestos ahora)'}.`;
  $('#trab-error').textContent = '';
  pintarFraccionable();
  $('#dlg-trabajo').showModal();
  pintarFormaTrabajo(true);
}

const formaTrabajo = () => new FormData($('#form-trabajo')).get('trab-forma');
const AYUDA_FORMA = {
  punto: 'Busca el sitio, usa tu ubicación o toca el mapa.',
  puntos: 'Toca el mapa para añadir cada punto (o búscalos), o importa un KML, KMZ o GPX.',
  traza: 'Toca el mapa punto a punto a lo largo de la traza, o importa un KML, KMZ (DJI Pilot) o GPX.',
};

// El mapa del formulario: un punto (tocar lo mueve) o varios / traza (tocar añade).
let mapaTrabajo = null;
function pintarFormaTrabajo(centrar = false) {
  const forma = formaTrabajo();
  if (forma === 'punto' && estado.dibujo.length > 1) estado.dibujo = estado.dibujo.slice(0, 1);
  $('#trab-ayuda-dibujo').textContent = AYUDA_FORMA[forma];
  $('[data-accion="trab-deshacer"]').hidden = forma === 'punto';
  const caja = $('#trab-mapa');
  const ver = () => {
    const pts = estado.dibujo.length ? estado.dibujo : [estado.lugar ?? { lat: 40.2, lon: -3.7 }];
    const { width, height } = caja.getBoundingClientRect();
    const c = centroDe(pts);
    return { lat: c.lat, lon: c.lon, z: estado.dibujo.length > 1 ? zoomParaVer(pts, width, height) : estado.dibujo.length || estado.lugar ? 13 : 6 };
  };
  if (!mapaTrabajo) {
    mapaTrabajo = crearMapa(caja, { ...ver(), alMarcar: (p) => (mapaTrabajo.quitarMarca(), anadirPunto({ lat: p.lat, lon: p.lon }, 'Punto del mapa')) });
  } else if (centrar) {
    const v = ver();
    mapaTrabajo.centrar(v.lat, v.lon, v.z);
  }
  pintarDibujo();
}

// Un sitio nuevo (tocado, buscado o la ubicación): en «un punto» sustituye al
// anterior y pone su nombre si no hay uno escrito a mano; si no, se añade.
function anadirPunto(p, nombre = '', centrar = false) {
  const q = { lat: Number(p.lat.toFixed(5)), lon: Number(p.lon.toFixed(5)) };
  if (formaTrabajo() === 'punto') {
    estado.dibujo = [q];
    const campo = $('#trab-nombre-zona');
    if (nombre && (!campo.value || campo.dataset.auto === '1')) (campo.value = nombre.slice(0, 80)), (campo.dataset.auto = '1');
  } else if (estado.dibujo.length < MAX_PUNTOS) estado.dibujo.push(q);
  if (centrar) mapaTrabajo?.centrar(q.lat, q.lon, Math.max(mapaTrabajo.zoom(), 13));
  pintarDibujo();
}

function pintarDibujo() {
  const forma = formaTrabajo();
  const n = estado.dibujo.length;
  mapaTrabajo?.ponerRuta(estado.dibujo, forma === 'traza');
  $('#trab-error').textContent = '';
  const lugar = { forma, puntos: estado.dibujo };
  $('#trab-puntos').textContent = !n
    ? 'Aún sin sitio.'
    : forma === 'punto'
      ? `Punto: ${estado.dibujo[0].lat.toFixed(5)}, ${estado.dibujo[0].lon.toFixed(5)}.`
      : n < 2
        ? '1 punto: añade al menos otro.'
        : `${forma === 'traza' ? `Traza de ${n} puntos, ${km(longitudKm(estado.dibujo))}` : `${n} puntos`}; el tiempo se mirará en ${puntosTiempo(lugar).length}.`;
}

async function buscarTrabajo() {
  const n = ++turnoBusquedaTrabajo;
  const t = $('#trab-buscar').value.trim();
  const caja = $('#trab-resultados');
  const coords = t.match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (coords && Math.abs(Number(coords[1])) <= 90 && Math.abs(Number(coords[2])) <= 180) {
    caja.innerHTML = '';
    return anadirPunto({ lat: Number(coords[1]), lon: Number(coords[2]) }, `${Number(coords[1]).toFixed(4)}, ${Number(coords[2]).toFixed(4)}`, true);
  }
  if (t.length < 2) return;
  caja.innerHTML = '<li class="nota">Buscando…</li>';
  try {
    const r = await buscarLugar(t);
    if (n !== turnoBusquedaTrabajo) return;
    estado.resultadosTrabajo = r;
    caja.innerHTML = estado.resultadosTrabajo.length
      ? estado.resultadosTrabajo.map((r, i) => `<li><button type="button" data-trab-res="${i}">${esc(r.nombre)} <span class="nota">${esc(r.zona)}</span></button></li>`).join('')
      : '<li class="nota">Nada con ese nombre.</li>';
  } catch (e) {
    if (n !== turnoBusquedaTrabajo) return;
    caja.innerHTML = `<li class="nota">No se pudo buscar (${esc(e.message)}).</li>`;
  }
}

function elegirResultadoTrabajo(i) {
  const r = estado.resultadosTrabajo[i];
  if (!r) return;
  $('#trab-resultados').innerHTML = '';
  $('#trab-buscar').value = '';
  if (formaTrabajo() === 'traza') return void mapaTrabajo?.centrar(r.lat, r.lon, 13); // en una traza, solo lleva allí
  anadirPunto(r, r.nombre, true);
}

async function ubicacionTrabajo(b) {
  const turno = estado.turnoTrabajo;
  // El GPS tarda hasta medio minuto: si ya se cerró o se abrió otro trabajo, no es para él.
  const vigente = () => turno === estado.turnoTrabajo && $('#dlg-trabajo').open;
  if (!navigator.geolocation) return void ($('#trab-error').textContent = 'Este navegador no da la ubicación: busca el sitio o tócalo en el mapa.');
  b.classList.add('girando');
  try {
    const p = await pedirUbicacion(navigator.geolocation);
    if (vigente()) anadirPunto({ lat: p.coords.latitude, lon: p.coords.longitude }, 'Mi ubicación', true);
  } catch (e) {
    if (vigente()) $('#trab-error').textContent = mensajeUbicacion(e);
  } finally {
    b.classList.remove('girando');
  }
}

async function importarTraza(fichero) {
  if (!fichero) return;
  try {
    const r = leerTraza(await leerFicheroTraza(fichero));
    if (r.error) throw new Error(r.error);
    document.querySelector(`input[name="trab-forma"][value="${r.forma}"]`).checked = true;
    estado.dibujo = r.puntos;
    const campo = $('#trab-nombre-zona');
    if (!campo.value || campo.dataset.auto === '1') (campo.value = (r.nombre || fichero.name.replace(/\.[^.]+$/, '')).slice(0, 80)), (campo.dataset.auto = '1');
    pintarFormaTrabajo(true);
    $('#trab-puntos').textContent = `Importado: ${$('#trab-puntos').textContent}`;
  } catch (e) {
    $('#trab-error').textContent = `No se pudo leer «${fichero.name}»: ${e.message}`;
  } finally {
    $('#trab-fichero').value = '';
  }
}

// Partir solo tiene sentido con más de una jornada.
function pintarFraccionable() {
  const varias = Number($('#trab-jornadas').value) > 1;
  $('#trab-fraccionable').disabled = !varias;
  if (!varias) $('#trab-fraccionable').checked = false;
}

function lugarDelFormulario() {
  const forma = formaTrabajo();
  if (forma === 'punto') return estado.dibujo[0] ? { nombre: $('#trab-nombre-zona').value.trim() || 'Punto del mapa', ...estado.dibujo[0] } : null;
  const puntos = limpiarPuntos(estado.dibujo);
  const nombre = $('#trab-nombre-zona').value.trim() || (forma === 'traza' && puntos.length > 1 ? `Traza de ${km(longitudKm(puntos))}` : `${puntos.length} puntos`);
  return { nombre, forma, puntos };
}

function guardarTrabajo(e) {
  e.preventDefault();
  const lista = trabajosGuardados();
  const antes = lista.find((x) => x.id === estado.trabajoEditando);
  if (!antes && lista.length >= MAXIMO_TRABAJOS) {
    $('#trab-error').textContent = `Ya tienes ${MAXIMO_TRABAJOS} trabajos: borra alguno para añadir otro.`;
    return;
  }
  const r = crearTrabajo({
    id: antes?.id,
    nombre: $('#trab-nombre').value,
    lugar: lugarDelFormulario(),
    tipo: $('#trab-tipo').value,
    desde: $('#trab-desde').value,
    hasta: $('#trab-hasta').value,
    horaInicio: $('#trab-hora-inicio').value,
    horaFin: $('#trab-hora-fin').value,
    jornadas: $('#trab-jornadas').value,
    horasJornada: $('#trab-horas').value,
    fraccionable: $('#trab-fraccionable').checked,
    exclusivo: $('#trab-exclusivo').checked,
    ajustes: antes?.ajustes ?? estado.ajustes,
    planes: antes?.planes,
  });
  if (r.error) {
    $('#trab-error').textContent = r.error;
    return;
  }
  if (r.trabajo.hasta < hoyLocal()) {
    $('#trab-error').textContent = 'Ese permiso ya ha terminado: revisa las fechas.';
    return;
  }
  if (!almacen.guardarTrabajos(antes ? lista.map((x) => (x.id === antes.id ? r.trabajo : x)) : [...lista, r.trabajo])) return void ($('#trab-error').textContent = NO_CABE);
  $('#dlg-trabajo').close();
  pintarTrabajos();
}

// La propuesta pasa a «Vuelos planificados» (un plan por jornada): desde ahí
// el aviso en segundo plano avisa si empeora. Si ya había vuelos apuntados
// desde este trabajo, se sustituyen.
function apuntarTrabajo(id) {
  const lista = trabajosGuardados();
  const t = lista.find((x) => x.id === id);
  if (!t) return;
  const { pps, orgs } = organizarTrabajos(lista);
  const pp = pps.get(id);
  const org = orgs.get(id);
  if (!pp || pp === 'error' || !org) return;
  if (!org.elegidos.length) return;
  let planes = planesGuardados().filter((x) => !t.planes.includes(x.id));
  if (planes.length + org.elegidos.length > MAXIMO_PLANES) {
    $('#anuncio-trabajos').textContent = `No caben: el máximo son ${MAXIMO_PLANES} vuelos planificados. Borra alguno.`;
    return;
  }
  const nuevos = planesDeTrabajo(t, org).map((x) => {
    // Con sus puntos de tiempo si es una traza o varios sitios: el aviso los mira todos.
    const borrador = crearPlan({ ...x, lugar: t.lugar.forma ? { ...t.lugar, puntos: puntosTiempo(t.lugar) } : t.lugar, zona: pp.zona, ajustes: t.ajustes });
    const val = valorarPlan(borrador, pp);
    return { ...borrador, estado: val.estado in NOMBRE_ESTADO ? val.estado : null };
  });
  for (const plan of nuevos) planes = anadirPlan(planes, plan, Date.now(), MARGEN_DIARIO);
  almacen.guardarPlanes(planes);
  almacen.guardarTrabajos(lista.map((x) => (x.id === id ? { ...x, planes: nuevos.map((n) => n.id) } : x)));
  sincronizarAviso([...t.planes, ...nuevos.map((n) => n.id)]);
  $('#anuncio-trabajos').textContent = `${nuevos.length === 1 ? 'Apuntado 1 vuelo' : `Apuntados ${nuevos.length} vuelos`} en «Vuelos planificados» (Previsión).${CON_AVISO && almacen.aviso() ? ' Si empeoran, te aviso.' : ''}`;
  pintarPlanes();
  conFoco(pintarTrabajos);
}

function borrarTrabajo(id) {
  almacen.guardarTrabajos(trabajosGuardados().filter((x) => x.id !== id));
  $('#anuncio-trabajos').textContent = 'Trabajo borrado. Sus vuelos planificados, si los apuntaste, siguen en Previsión.';
  pintarTrabajos();
}

function bajarFichero(datos, tipo, nombre) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([datos], { type: tipo }));
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

function exportarDiario() {
  bajarFichero(JSON.stringify(diarioValido(almacen.diario()), null, 2), 'application/json', `diario-vuelos-${hoyLocal()}.json`);
}

// ---------- Copia de seguridad ----------

function exportarCopia() {
  bajarFichero(crearCopia(almacen.todo(), { version: VERSION }), 'application/json', `drone-forecast-copia-${hoyLocal()}.json`);
  $('#estado-copia').textContent = 'Copia descargada. Guárdala donde no se pierda (Drive, correo…).';
}

async function importarCopia(fichero) {
  if (!fichero) return;
  const aviso = $('#estado-copia');
  try {
    const r = leerCopia(await fichero.text());
    if (r.error) throw new Error(r.error);
    // Sustituye lo que hay: se pregunta antes (lo de ahora se perdería).
    if (!window.confirm(`¿Cambiar todo lo de este móvil por la copia${r.creada ? ` del ${r.creada}` : ''}? Trae ${r.resumen}. Lo que tienes ahora se sustituye.`)) {
      aviso.textContent = 'No se ha importado nada.';
      return;
    }
    if (!almacen.restaurar(r.datos)) throw new Error('el navegador no deja guardar (¿modo privado o sin espacio?)');
    aviso.textContent = `Copia importada: ${r.resumen}. Recargando…`;
    setTimeout(() => location.reload(), 600);
  } catch (e) {
    aviso.textContent = `No se pudo importar «${fichero.name}»: ${e.message}`;
  } finally {
    $('#fichero-copia').value = '';
  }
}

function exportarCSV() {
  bajarFichero(diarioCSV(diarioValido(almacen.diario())), 'text/csv;charset=utf-8', `diario-vuelos-${hoyLocal()}.csv`);
}

// ---------- Informe para el cliente ----------

// El informe para el cliente: el del día que se mira (por defecto) o el de
// un vuelo planificado (sus horas, su lugar y sus zonas de ENAIRE).
function htmlInforme(p, { plan = null, enaireZonas = estado.enaire, elevacion = estado.meteo?.elevacion ?? null } = {}) {
  const lugar = plan?.lugar ?? estado.lugar;
  const fin = plan ? plan.ms + plan.horas * 3600000 : 0;
  const dia = (plan ? p.dias.find((d) => d.horas.some((x) => x.ms === plan.ms)) : p.dias.find((d) => d.clave === estado.dia)) ?? p.dias[0];
  const horas = plan ? p.horas.filter((x) => x.ms >= plan.ms && x.ms < fin) : dia.horas;
  const rango = { ok: 0, precaucion: 1, no: 2 };
  // Con un plan, los factores de su peor hora: es la que decide.
  const h = plan ? horas.reduce((a, x) => ((rango[x.estado] ?? 0) > (rango[a.estado] ?? 0) ? x : a), horas[0]) : (p.actual ?? dia.horas[0]);
  const u = p.ajustes.unidades;
  const z = enaireZonas;
  const enaire = !z
    ? 'sin consultar'
    : z.estado === 'dentro'
      ? valorarZonas(z.zonas, { altitud: p.ajustes.altitud, elevacion })
          .zonas.map((x) => `${x.nombre}: ${x.restriccion.texto.toLowerCase()}, ${alturasZona(x).toLowerCase()}${x.aplica === 'no' ? ` (no afecta a ${p.ajustes.altitud} m)` : ''}`)
          .join('; ')
      : z.estado === 'fuera'
        ? 'no consta en ninguna zona UAS'
        : 'no se pudo consultar';
  const v = dia.ventana;
  const val = plan ? valorarPlan(plan, p) : null;
  return `
    <h1>${plan ? 'Vuelo planificado' : 'Condiciones de vuelo'}</h1>
    <p>${esc(lugar.nombre)} (${esc(lugar.lat.toFixed(5))}, ${esc(lugar.lon.toFixed(5))}) · generado el ${esc(fecha(Date.now()))}</p>
    <table class="datos-informe">
      ${plan ? `<tr><th>Vuelo</th><td>${esc(cuandoPlan(plan))}${plan.nota ? ` · ${esc(plan.nota)}` : ''}</td></tr><tr><th>Previsión de esas horas</th><td>${esc(textoValoracion(val))}</td></tr>` : ''}
      <tr><th>Misión</th><td>${esc(p.mision.nombre)}</td></tr>
      <tr><th>Dron</th><td>${esc(p.dron.nombre)} · altura ${esc(p.ajustes.altitud)} m</td></tr>
      <tr><th>Día</th><td>${esc(dia.clave)} · sol ${esc(hora(dia.sol.salida, p.zona))}–${esc(hora(dia.sol.puesta, p.zona))}</td></tr>
      <tr><th>Mejor ventana</th><td>${v ? `${esc(hora(v.inicio, p.zona))}–${esc(hora(v.fin, p.zona))} (${esc(NOMBRE_ESTADO[v.estado])})` : 'ninguna'}</td></tr>
      <tr><th>Zonas UAS (ENAIRE)</th><td>${esc(enaire)}</td></tr>
    </table>
    <h2>${plan ? 'Las horas del vuelo' : 'Hora a hora'}</h2>
    <table class="horas-informe">
      <tr><th>Hora</th><th>Semáforo</th><th>Viento</th><th>Rachas</th><th>Lluvia</th><th>Satélites</th></tr>
      ${horas
        .map(
          (x) =>
            `<tr><td>${esc(hora(x.ms, p.zona))}</td><td>${esc(ESTADOS[x.estado].corto)}</td><td>${esc(fmtViento(x.vientoAlt, u))}</td><td>${esc(fmtViento(x.rachaAlt, u))}</td><td>${esc(x.probLluvia ?? '—')}%</td><td>${esc(x.sats?.total ?? '—')}</td></tr>`,
        )
        .join('')}
    </table>
    <h2>Factores a las ${esc(hora(h.ms, p.zona))}${plan && horas.length > 1 ? ' (la peor hora del vuelo)' : ''}</h2>
    <table class="horas-informe">${h.factores
      .map((f) => `<tr><td>${esc(f.nombre)}</td><td>${esc(ESTADOS[f.estado].corto)}</td><td>${esc(f.valor)}</td><td>${esc(f.detalle)}</td></tr>`)
      .join('')}</table>
    <p class="nota">Fuentes: Open-Meteo, NOAA SWPC, CelesTrak, ENAIRE. Orientativo: la decisión y la responsabilidad del vuelo son del piloto.</p>`;
}

// Compartir: el menú del móvil (WhatsApp, correo...) si lo hay; si no, al portapapeles.
async function compartir(boton) {
  const p = prevision();
  if (!p || !estado.lugar) return;
  const texto = textoCompartir(p, estado.lugar, location.href.split(/[?#]/)[0]);
  try {
    if (navigator.share) await navigator.share({ title: `${enMoto() ? 'Moto' : 'Drone'} Forecast · ${estado.lugar.nombre}`, text: texto });
    else {
      await navigator.clipboard.writeText(texto);
      boton.textContent = 'Copiado';
      setTimeout(() => pintar(), 2000);
    }
  } catch (e) {
    // Cerrar el menú de compartir no es un fallo.
    if (e?.name !== 'AbortError') estado.fallo = `Compartir: ${e?.message ?? e}`;
  }
}

function imprimirInforme() {
  const p = prevision();
  if (!p || !estado.lugar) return;
  $('#informe').innerHTML = htmlInforme(p);
  window.print();
}

// ---------- Diagnóstico ----------

function textoDiagnostico(aviso = null) {
  let p = null;
  try {
    p = prevision();
  } catch {
    /* el error ya está en estado.error */
  }
  return informeDiagnostico({
    version: VERSION,
    lugar: estado.lugar,
    ajustes: estado.ajustes,
    prevision: p,
    meteo: {
      descargado: estado.descargado,
      desdeCache: estado.desdeCache,
      horas: estado.meteo?.horas.length ?? 0,
      elevacion: estado.meteo?.elevacion ?? null,
      consenso: estado.consenso.size,
      escenarios: estado.conjunto.size,
    },
    metar: estado.metar,
    kp: { tramos: estado.kp.length },
    orbitas: { total: estado.gnss.satelites.length, origen: estado.gnss.origen, actualizado: estado.gnss.actualizado },
    enaire: estado.enaire,
    rutas: rutasUI.cuantas(),
    aviso,
    error: [estado.error, estado.fallo].filter(Boolean).join(' | '),
    navegador: navigator.userAgent,
  });
}

async function abrirDiagnostico() {
  const texto = textoDiagnostico({ disponible: CON_AVISO, activo: almacen.aviso(), ultimo: estado.avisoUltimo });
  $('#txt-diagnostico').value = texto;
  $('#estado-diagnostico').textContent = '';
  $('#dlg-diagnostico').showModal();
  await copiarDiagnostico(texto);
}

async function copiarDiagnostico(texto = $('#txt-diagnostico').value) {
  try {
    await navigator.clipboard.writeText(texto);
    $('#estado-diagnostico').textContent = 'Copiado. Pégalo en el chat.';
  } catch {
    // Sin permiso de portapapeles: se deja seleccionado para copiarlo a mano.
    $('#txt-diagnostico').select();
    $('#estado-diagnostico').textContent = 'Mantén pulsado el texto y elige «Copiar».';
  }
}

// ---------- Instalar la app ----------

// Chrome avisa de que la app se puede instalar (beforeinstallprompt); se
// guarda el aviso para lanzarlo desde el botón en vez de esconderlo en el menú ⋮.
let invitacion = null;

const instalada = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;

// Lo último que pasó al instalar (se queda aunque se repinte la pantalla).
let mensajeInstalar = '';

function pintarInstalar() {
  const el = $('#instalar');
  el.hidden = !invitacion && !instalada() && !mensajeInstalar;
  if (el.hidden) return;
  $('#btn-instalar').hidden = !invitacion;
  $('#estado-instalar').textContent =
    mensajeInstalar ||
    (invitacion
      ? 'Se abre desde la pantalla de inicio como una app más, sin la barra del navegador; funciona sin cobertura con la última previsión y permite el aviso de ventana.'
      : 'Instalada: ábrela desde el icono de la pantalla de inicio.');
}

async function instalar() {
  if (!invitacion) return;
  const i = invitacion;
  invitacion = null;
  await i.prompt();
  const { outcome } = await i.userChoice;
  mensajeInstalar =
    outcome === 'accepted'
      ? 'Instalando: en unos segundos tendrás el icono en la pantalla de inicio.'
      : 'Cancelado. Si cambias de idea, está en el menú ⋮ → «Instalar aplicación».';
  pintarInstalar();
}

// ---------- Aviso de ventana ----------

// Solo donde el navegador puede despertar a la app en segundo plano (Chrome
// de Android con la app instalada); en el resto la tarjeta no sale.
const CON_AVISO =
  'serviceWorker' in navigator &&
  'Notification' in window &&
  'periodicSync' in (window.ServiceWorkerRegistration?.prototype ?? {}) &&
  'showNotification' in (window.ServiceWorkerRegistration?.prototype ?? {});

// El instalador no ve lo guardado por la página: se le copia lo que necesita cada vez que cambia.
// olvidar: planes recién guardados o borrados, cuyo último estado visto ya
// no sirve de referencia (si no, un plan rojo que se vuelve a guardar en
// verde no avisaría al pasar a ámbar).
async function sincronizarAviso(olvidar = []) {
  if (!CON_AVISO) return;
  const antes = (await almacen.configAviso()) ?? {};
  // Para el Diagnóstico, que se monta sin esperas (el portapapeles no espera).
  estado.avisoUltimo = antes.ultimo ?? '';
  const vistos = Object.fromEntries(Object.entries(antes.vistos ?? {}).filter(([id]) => !olvidar.includes(id)));
  await almacen.guardarConfigAviso({ ultimo: antes.ultimo ?? '', vistos, activo: almacen.aviso() && !enMoto(), ajustes: estado.ajustes, favoritos: estado.favoritos, planes: planesValidos(almacen.planes()) });
}

// Un mensaje de error del aviso se queda hasta que se vuelve a tocar el
// interruptor: un repintado cualquiera no lo borra.
let textoAviso = null;

function pintarAvisoVentana(texto) {
  if (texto !== undefined) textoAviso = texto;
  texto = textoAviso ?? undefined;
  $('#avisos').hidden = !CON_AVISO;
  if (!CON_AVISO) return;
  const activo = almacen.aviso();
  $('#aj-aviso').checked = activo;
  const n = estado.favoritos.length;
  $('#estado-aviso').textContent =
    texto ??
    (!activo
      ? 'Mira tus favoritos un par de veces al día, con tu dron y tus ajustes, y te avisa si mañana alguno tiene horas en verde.'
      : n
        ? `Activo: mira ${n} favorito${n === 1 ? '' : 's'}. El móvil decide cuándo (suele ser una o dos veces al día) y avisa como mucho una vez al día.`
        : 'Activo, pero aún no tienes favoritos: guarda algún lugar con ☆ en el buscador de lugares.');
}

async function activarAviso(si) {
  textoAviso = null;
  const reg = await navigator.serviceWorker.getRegistration();
  if (si) {
    const permiso = await Notification.requestPermission();
    if (permiso !== 'granted') {
      pintarAvisoVentana('Sin permiso de notificaciones. Dalo en los ajustes del navegador (Configuración de sitios → Notificaciones) y vuelve a intentarlo.');
      $('#aj-aviso').checked = false;
      return;
    }
    try {
      if (!reg?.periodicSync) throw new Error('sin instalador');
      await reg.periodicSync.register(ETIQUETA, { minInterval: INTERVALO });
    } catch (e) {
      estado.fallo = `Aviso: ${e?.name ?? ''} ${e?.message ?? e}`.trim();
      pintarAvisoVentana('El navegador no deja mirar en segundo plano. Instala la app (menú ⋮ → «Instalar aplicación» o «Añadir a pantalla de inicio») y vuelve a activarlo.');
      $('#aj-aviso').checked = false;
      return;
    }
  } else await reg?.periodicSync?.unregister(ETIQUETA).catch(() => {});
  almacen.guardarAviso(si);
  await sincronizarAviso();
  pintarAvisoVentana();
}

// «Aviso activo» guardado no basta: en un móvil nuevo (al importar una copia)
// o si se quitó el permiso, el navegador no lo tiene registrado y nunca
// avisaría. Entonces se apaga y se dice.
async function comprobarAviso() {
  if (!CON_AVISO || !almacen.aviso()) return;
  const reg = await navigator.serviceWorker.ready;
  const etiquetas = await reg.periodicSync?.getTags?.().catch(() => null);
  if (Notification.permission === 'granted' && (!etiquetas || etiquetas.includes(ETIQUETA))) return;
  almacen.guardarAviso(false);
  pintarAvisoVentana('El aviso estaba activado, pero este móvil no lo tiene registrado (pasa al importar una copia o si se quita el permiso). Vuelve a activarlo.');
}

async function probarAviso() {
  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg) {
    pintarAvisoVentana('El instalador aún no está listo: recarga la app y prueba otra vez.');
    return;
  }
  if ((await Notification.requestPermission()) !== 'granted') {
    pintarAvisoVentana('Sin permiso de notificaciones: no se puede probar.');
    return;
  }
  await sincronizarAviso();
  pintarAvisoVentana('Mirando tus favoritos…');
  try {
    const r = await comprobarAvisos(reg, { forzar: true });
    const textos = {
      'sin-favoritos': 'No tienes favoritos: guarda algún lugar con ☆ en el buscador de lugares.',
      'sin-datos': 'No se pudo descargar la previsión de ningún favorito. ¿Hay cobertura?',
      avisado: 'Hecho: te ha llegado la notificación con las ventanas de mañana.',
      'sin-ventana': 'Hecho: mañana ningún favorito tiene ventana verde (te ha llegado la notificación que lo dice).',
    };
    pintarAvisoVentana(textos[r.estado] ?? r.estado);
  } catch (e) {
    estado.fallo = `Aviso: ${e?.message ?? e}`;
    pintarAvisoVentana(`No se pudo probar: ${e?.message ?? e}`);
  }
}

// ---------- Lugar ----------

const claveLugar = (l) => `${l.lat},${l.lon}`;
const favoritosGuardados = () => favoritosValidos(almacen.favoritos());

// «Hoy 10:00–14:00 · Mañana sin ventana», con el mismo motor y ajustes que la
// pantalla principal (dron, misión, altura), para cada favorito.
function resumenFavorito(l) {
  const c = estado.favMeteo.get(claveLugar(l));
  if (!c) return '<span class="resumen-fav nota">Calculando…</span>';
  if (c.error) return '<span class="resumen-fav nota">Sin previsión</span>';
  let dias;
  try {
    // Se recalcula solo si cambian los datos, los ajustes o la hora.
    const clave = [estado.kp, estado.gnss.satelites, estado.ajustes, horaEnCurso()];
    if (!c.memo || !c.memo.clave.every((x, i) => x === clave[i])) {
      c.memo = {
        clave,
        dias: resumenDias(
          construirPrevision({ meteo: c.meteo, kp: estado.kp, satelites: estado.gnss.satelites, lugar: l, ajustes: estado.ajustes }),
        ),
      };
    }
    dias = c.memo.dias;
  } catch {
    return '<span class="resumen-fav nota">Sin previsión</span>';
  }
  return `<span class="resumen-fav">${dias
    .map((d, k) => {
      const v = d.ventana;
      const e = v ? v.estado : 'no';
      return `<span class="chip ${e}">${k === 0 ? 'Hoy' : 'Mañana'} ${v ? `${esc(hora(v.inicio, c.meteo.zona))}–${esc(hora(v.fin, c.meteo.zona))}` : 'sin ventana'}</span>`;
    })
    .join(' ')}</span>`;
}

const FRESCO = 30 * 60000;

async function cargarResumenFavoritos() {
  const pendientes = estado.favoritos.filter((l) => {
    const c = estado.favMeteo.get(claveLugar(l));
    // En moto se descarga sin el acuerdo entre modelos: al volver al dron, otra vez.
    return !c || c.uso !== estado.ajustes.uso || Date.now() - c.t > (c.error ? 60000 : FRESCO);
  });
  await Promise.all(
    pendientes.map(async (l) => {
      const { uso } = estado.ajustes;
      try {
        estado.favMeteo.set(claveLugar(l), { meteo: await cargarSoloPrevision(l.lat, l.lon, { conConsenso: uso !== 'moto' }), uso, t: Date.now() });
      } catch {
        estado.favMeteo.set(claveLugar(l), { error: true, uso, t: Date.now() });
      }
    }),
  );
  if (pendientes.length && $('#dlg-lugar').open) pintarFavoritos();
}

function pintarFavoritos() {
  const es = (l) => estado.lugar && Math.abs(l.lat - estado.lugar.lat) < 1e-4 && Math.abs(l.lon - estado.lugar.lon) < 1e-4;
  const actualEsFav = estado.lugar && estado.favoritos.some(es);
  const items = estado.favoritos.map(
    (l, i) => `<li><button type="button" data-fav="${i}">${esc(l.nombre)} <span class="nota">${esc(l.zona)}</span>${resumenFavorito(l)}</button>
      <button type="button" class="icono" data-quitar="${i}" aria-label="Quitar ${esc(l.nombre)}">✕</button></li>`,
  );
  if (estado.lugar && !actualEsFav)
    items.unshift(`<li><button type="button" data-accion="guardar-fav">☆ Guardar «${esc(estado.lugar.nombre)}»</button></li>`);
  $('#favoritos').innerHTML = items.join('') || '<li class="nota">Aún no tienes favoritos.</li>';
}

let resultados = [];

// Cada búsqueda lleva su número: una lenta que llega tarde no pisa a la nueva.
let turnoBusqueda = 0;
let turnoBusquedaTrabajo = 0;

async function buscar(texto) {
  const n = ++turnoBusqueda;
  const t = texto.trim();
  const coords = t.match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (coords) {
    const lat = Number(coords[1]);
    const lon = Number(coords[2]);
    if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      resultados = [{ nombre: `${lat.toFixed(4)}, ${lon.toFixed(4)}`, zona: 'Coordenadas', lat, lon }];
      pintarResultados();
      return;
    }
  }
  if (t.length < 2) return;
  $('#resultados').innerHTML = '<li class="nota">Buscando…</li>';
  try {
    const r = await buscarLugar(t);
    if (n !== turnoBusqueda) return;
    resultados = r;
    pintarResultados();
  } catch (e) {
    if (n !== turnoBusqueda) return;
    $('#resultados').innerHTML = `<li class="nota">No se pudo buscar (${esc(e.message)}).</li>`;
  }
}

function pintarResultados() {
  $('#resultados').innerHTML = resultados.length
    ? resultados.map((r, i) => `<li><button type="button" data-res="${i}">${esc(r.nombre)} <span class="nota">${esc(r.zona)}</span></button></li>`).join('')
    : '<li class="nota">Nada con ese nombre.</li>';
}

// El mapa se crea al abrirlo (no antes: sin tamaño no sabe qué teselas pedir),
// centrado en el lugar actual o, si no hay, en el centro de la Península.
let mapa = null;
let puntoMapa = null;

// Las zonas de ENAIRE encima del mapa. Por debajo de este zoom el
// rectángulo abarca media España y la respuesta sería enorme (y el servicio
// corta en 300): se pide acercar.
const ZOOM_ZONAS = 9;
const formasMapa = { zonas: [], caja: null, zoom: 0, fallidas: [], cortadas: [], pidiendo: 0, estado: 'lejos', cancelar: null };
// Las zonas del punto tocado: se preguntan a ENAIRE por ESE punto (geometría
// exacta, como la tarjeta «Zonas UAS»), no se sacan de las formas del mapa,
// que están simplificadas para pintar (en zoom bajo borran zonas pequeñas),
// pueden ser de otra parte del mapa o venir cortadas por el tope.
const zonasPunto = { turno: 0, p: null, r: null };

function claseForma(z, alt) {
  return `zona-mapa n${z.restriccion.nivel}${aplica(z, alt, null) === 'no' ? ' sin-efecto' : ''}`;
}

function pintarFormasMapa() {
  if (!mapa) return;
  // En moto no hay zonas de vuelo en el mapa.
  if (enMoto()) {
    mapa.ponerFormas([]);
    $('#zonas-mapa').textContent = '';
    return;
  }
  const alt = estado.ajustes.altitud;
  // Las que no te afectan, debajo; las más duras, encima.
  const orden = [...formasMapa.zonas].sort((a, b) => (aplica(b, alt, null) === 'no') - (aplica(a, alt, null) === 'no') || a.restriccion.nivel - b.restriccion.nivel);
  mapa.ponerFormas(orden.map((z) => ({ anillos: z.anillos, clase: claseForma(z, alt) })));
  const alt2 = `${alt} m`;
  const afectan = formasMapa.zonas.filter((z) => aplica(z, alt, null) !== 'no').length;
  const texto = {
    lejos: 'Acerca el mapa para ver las zonas de ENAIRE.',
    cargando: 'Cargando las zonas de ENAIRE…',
    error: 'No se pudieron cargar las zonas de ENAIRE. Mira el punto en la tarjeta «Zonas UAS» al elegirlo.',
    listo: !formasMapa.zonas.length
      ? 'Sin zonas de ENAIRE en esta parte del mapa.'
      : `Zonas de ENAIRE a la vista: ${formasMapa.zonas.length}; a ${alt2}, ${afectan === 0 ? 'ninguna te afecta' : afectan === 1 ? '1 te afecta' : `${afectan} te afectan`}.`,
  }[formasMapa.estado];
  const falta =
    formasMapa.estado !== 'listo'
      ? ''
      : (formasMapa.fallidas.length ? ` Faltan las capas: ${formasMapa.fallidas.join(', ')}.` : '') +
        (formasMapa.cortadas.length ? ` Hay más zonas de las que caben (${formasMapa.cortadas.join(', ')}): acerca el mapa para verlas todas.` : '');
  $('#zonas-mapa').textContent = texto + falta;
  pintarPuntoMapa();
}

// Qué zonas tocan el punto marcado, contadas a tu altura.
async function consultarPunto(p) {
  const turno = ++zonasPunto.turno;
  Object.assign(zonasPunto, { p, r: { estado: 'mirando' } });
  pintarPuntoMapa();
  const r = await consultarEnaire(p.lat, p.lon).catch(() => ({ estado: 'error', zonas: [], fallidas: [] }));
  if (turno !== zonasPunto.turno) return; // ya han tocado otro punto
  zonasPunto.r = r;
  pintarPuntoMapa();
}

function pintarPuntoMapa() {
  const caja = $('#punto-zonas');
  const { p, r } = zonasPunto;
  if (!p || !puntoMapa || p !== puntoMapa || !r) return void (caja.hidden = true);
  caja.hidden = false;
  const alt = estado.ajustes.altitud;
  const falta = r.fallidas?.length ? ` (no han respondido: ${r.fallidas.join(', ')})` : '';
  if (r.estado === 'mirando') return void (caja.innerHTML = '<li>Preguntando a ENAIRE por este punto…</li>');
  if (r.estado === 'error') return void (caja.innerHTML = '<li>No se pudo preguntar a ENAIRE por este punto. Mira la tarjeta «Zonas UAS» al elegirlo.</li>');
  if (!r.zonas?.length) {
    caja.innerHTML = r.estado === 'fuera' ? '<li>Fuera de las zonas de ENAIRE.</li>' : `<li>Ninguna zona en las capas que han respondido${esc(falta)}: no se puede decir que esté fuera.</li>`;
    return;
  }
  caja.innerHTML =
    valorarZonas(r.zonas, { altitud: alt, elevacion: null })
      .zonas.map((z) => {
        const efecto = z.aplica === 'no' ? `no te afecta a ${alt} m` : z.aplica === 'quiza' ? 'puede afectarte' : `te afecta a ${alt} m`;
        return `<li class="${claseForma(z, alt)}"><strong>${esc(z.nombre)}</strong> · ${esc(z.restriccion.texto)} · ${esc(alturasZona(z).toLowerCase())} · <em>${esc(efecto)}</em></li>`;
      })
      .join('') + (falta ? `<li>Puede haber más${esc(falta)}.</li>` : '');
}

async function verZonasMapa({ caja, zoom }) {
  if (enMoto()) return pintarFormasMapa();
  if (zoom < ZOOM_ZONAS) {
    // Lo que estuviera en camino ya no sirve: que no llegue y pinte.
    formasMapa.pidiendo++;
    formasMapa.cancelar?.abort();
    Object.assign(formasMapa, { estado: 'lejos', zonas: [], caja: null, cancelar: null });
    return pintarFormasMapa();
  }
  // Lo ya pedido vale mientras la vista quepa dentro y no se haya acercado
  // tanto que la simplificación se note (dos niveles: 4 veces más detalle).
  if (formasMapa.estado === 'listo' && cajaDentro(caja, formasMapa.caja) && zoom < formasMapa.zoom + 2) return;
  const pedida = ampliarCaja(caja);
  const turno = ++formasMapa.pidiendo;
  formasMapa.cancelar?.abort(); // en 4G, no seguir bajando lo que ya no se mira
  const cancelar = typeof AbortController === 'function' ? new AbortController() : null;
  formasMapa.cancelar = cancelar;
  formasMapa.estado = 'cargando';
  pintarFormasMapa();
  // Un píxel en grados en este zoom: menos detalle no se vería.
  const r = await cargarFormasEnaire(pedida, Number((360 / (256 * 2 ** zoom)).toPrecision(2)), cancelar?.signal);
  if (turno !== formasMapa.pidiendo) return; // llegó tarde: hay otra más nueva
  // Con una capa caída o cortada no se da por pedida esta parte: al moverse
  // se vuelve a intentar.
  const completa = !r.fallidas.length && !r.cortadas.length;
  Object.assign(formasMapa, { zonas: r.zonas, fallidas: r.fallidas, cortadas: r.cortadas, caja: completa ? pedida : null, zoom, estado: r.error ? 'error' : 'listo', cancelar: null });
  pintarFormasMapa();
}

// El mapa del tiempo: una rejilla de 7 × 7 puntos sobre lo que se ve. O el
// semáforo de cada celda con tu dron («dónde se puede volar»), o las nubes
// de una capa (más oscuro, más cubierto), a la hora de la barra.
const nubesMapa = { celdas: null, caja: null, volar: null, cajaVolar: null, claveVolar: '', pidiendo: 0, vista: null, enCurso: null };
const NOMBRE_CAPA = { bajas: 'Nubes bajas', medias: 'Nubes medias', altas: 'Nubes altas' };

function cuandoMapa(ms) {
  const zona = prevision()?.zona;
  return `${new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', timeZone: zona }).format(new Date(ms))} a las ${hora(ms, zona)}`;
}

function pintarNubesMapa() {
  if (!mapa) return;
  const activo = $('#mapa-nubes').checked;
  $('#mapa-nubes-capa').disabled = !activo;
  $('#mapa-nubes-hora').disabled = !activo;
  const capa = $('#mapa-nubes-capa').value;
  const deVuelo = capa === 'volar' || capa === 'viento';
  const datos = deVuelo ? nubesMapa.volar : nubesMapa.celdas;
  mapa.ponerFlechas([]);
  if (!activo || !datos) {
    mapa.ponerCeldas([]);
    if (!activo) $('#mapa-nubes-texto').textContent = '';
    return;
  }
  const ms = Math.floor(Date.now() / 3600000) * 3600000 + Number($('#mapa-nubes-hora').value) * 3600000;
  if (capa === 'viento') {
    const u = estado.ajustes.unidades;
    const fl = flechasViento(datos, ms);
    mapa.ponerCeldas([]);
    mapa.ponerFlechas(fl.map((f) => ({ ...f, texto: partesViento(f.viento, u)[0], clase: `f-${f.estado}` })));
    const vs = fl.map((f) => f.viento);
    const rs = fl.map((f) => f.racha).filter(Number.isFinite);
    $('#mapa-nubes-texto').textContent = fl.length
      ? `Viento a ${enMoto() ? 10 : estado.ajustes.altitud} m · ${cuandoMapa(ms)}: de ${fmtViento(Math.min(...vs), u)} a ${fmtViento(Math.max(...vs), u)}${rs.length ? `, rachas hasta ${fmtViento(Math.max(...rs), u)}` : ''}. Las flechas apuntan hacia donde va el viento; el color, como el semáforo ${enMoto() ? 'de la moto' : 'con tu dron'}.`
      : `Sin previsión de viento para ${cuandoMapa(ms)}.`;
    return;
  }
  if (capa === 'volar') {
    const celdas = celdasVeredicto(datos, ms).filter((c) => c.estado);
    mapa.ponerCeldas(celdas.map((c) => ({ ...c, opacidad: 0.45, clase: `v-${c.estado}` })));
    const r = resumenVeredictos(celdas);
    const p = prevision();
    $('#mapa-nubes-texto').textContent = celdas.length
      ? `${enMoto() ? 'Dónde hace día de moto' : `Dónde se puede volar${p ? ` con tu ${p.dron.nombre} a ${p.ajustes.altitud} m` : ''}`} · ${cuandoMapa(ms)}: ${r.ok} en verde, ${r.precaucion} en ámbar, ${r.no} en rojo${r.masRojo ? ` (el rojo, sobre todo por ${r.masRojo.toLowerCase()})` : ''}.${enMoto() ? '' : ' Por el tiempo; las zonas de ENAIRE van aparte.'}`
      : `Sin previsión para ${cuandoMapa(ms)}.`;
    return;
  }
  const celdas = celdasEnHora(datos, capa, ms).filter((c) => c.cobertura !== null);
  mapa.ponerCeldas(celdas.map((c) => ({ ...c, opacidad: (c.cobertura / 100) * 0.75 })));
  const media = celdas.length ? Math.round(celdas.reduce((s, c) => s + c.cobertura, 0) / celdas.length) : null;
  $('#mapa-nubes-texto').textContent = `${NOMBRE_CAPA[capa]} · ${cuandoMapa(ms)}${media !== null ? ` · cubren de media un ${media} %` : ''}. Más oscuro, más cubierto.`;
}

async function verNubesMapa(v = nubesMapa.vista) {
  if (v) nubesMapa.vista = v;
  if (!$('#mapa-nubes').checked || !nubesMapa.vista) return pintarNubesMapa();
  const { caja, zoom } = nubesMapa.vista;
  if (zoom < 7) {
    Object.assign(nubesMapa, { celdas: null, volar: null });
    pintarNubesMapa();
    $('#mapa-nubes-texto').textContent = 'Acerca un poco el mapa para verlo.';
    return;
  }
  const volar = ['volar', 'viento'].includes($('#mapa-nubes-capa').value);
  // El semáforo depende de tu dron y tus ajustes: si cambian, se vuelve a pedir.
  const clave = JSON.stringify(estado.ajustes);
  const vale = volar ? nubesMapa.volar && nubesMapa.claveVolar === clave && cajaDentro(caja, nubesMapa.cajaVolar) : nubesMapa.celdas && cajaDentro(caja, nubesMapa.caja);
  if (vale) return pintarNubesMapa();
  // Si ya hay una descarga en camino que cubre esta vista, se espera a esa.
  const tipo = volar ? `volar:${clave}` : 'nubes';
  if (nubesMapa.enCurso && nubesMapa.enCurso.tipo === tipo && cajaDentro(caja, nubesMapa.enCurso.caja)) return;
  const pedida = ampliarCaja(caja, 0.25);
  const turno = ++nubesMapa.pidiendo;
  nubesMapa.enCurso = { tipo, caja: pedida, turno };
  $('#mapa-nubes-texto').textContent = volar ? 'Mirando el tiempo de toda la zona…' : 'Cargando el mapa de nubes…';
  try {
    if (volar) {
      const celdas = await cargarRejillaVuelo(pedida, { ajustes: estado.ajustes, kp: estado.kp });
      if (turno !== nubesMapa.pidiendo) return;
      Object.assign(nubesMapa, { volar: celdas, cajaVolar: pedida, claveVolar: clave });
    } else {
      const celdas = await cargarNubesRejilla(pedida);
      if (turno !== nubesMapa.pidiendo) return;
      Object.assign(nubesMapa, { celdas, caja: pedida });
    }
  } catch {
    if (turno !== nubesMapa.pidiendo) return;
    nubesMapa.enCurso = null;
    mapa.ponerCeldas([]);
    $('#mapa-nubes-texto').textContent = 'No se pudo descargar el mapa del tiempo.';
    return;
  } finally {
    if (nubesMapa.enCurso?.turno === turno) nubesMapa.enCurso = null;
  }
  pintarNubesMapa();
}

function abrirMapa() {
  const panel = $('#panel-mapa');
  panel.hidden = !panel.hidden;
  $('#btn-mapa').setAttribute('aria-expanded', String(!panel.hidden));
  if (panel.hidden) return;
  if (mapa) return pintarFormasMapa(); // la altura pudo cambiar desde la última vez
  const centro = estado.lugar ?? { lat: 40.2, lon: -3.7 };
  mapa = crearMapa($('#mapa'), {
    lat: centro.lat,
    lon: centro.lon,
    z: estado.lugar ? 13 : 6,
    alMarcar: (p) => {
      puntoMapa = p;
      $('#punto-mapa').textContent = `Punto: ${p.lat.toFixed(4)}, ${p.lon.toFixed(4)}`;
      $('#btn-usar-punto').disabled = false;
      if (!enMoto()) consultarPunto(p);
    },
    alVer: (v) => {
      verZonasMapa(v);
      verNubesMapa(v);
    },
  });
}

function usarPuntoMapa() {
  if (!puntoMapa) return;
  const { lat, lon } = puntoMapa;
  ponerLugar({ nombre: 'Punto del mapa', zona: `${lat.toFixed(4)}, ${lon.toFixed(4)}`, lat: Number(lat.toFixed(5)), lon: Number(lon.toFixed(5)) });
  $('#dlg-lugar').close();
}

// Atajos de teclado (en el ordenador): 1-5, las pestañas; ← →, el día
// anterior o siguiente en la previsión; L o /, cambiar de lugar; R,
// actualizar. Nunca mientras se escribe, con un diálogo abierto o con
// Ctrl/Alt/Cmd (los atajos del navegador siguen siendo suyos).
function teclaAtajo(e, { escribiendo, dialogo }) {
  if (e.ctrlKey || e.altKey || e.metaKey || escribiendo || dialogo) return null;
  if (/^[1-5]$/.test(e.key)) return { pestana: Number(e.key) - 1 };
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') return { dia: e.key === 'ArrowLeft' ? -1 : 1 };
  if (e.key === 'l' || e.key === 'L' || e.key === '/') return { lugar: true };
  if (e.key === 'r' || e.key === 'R') return { recargar: true };
  return null;
}

function atajo(e) {
  const el = e.target;
  const escribiendo = el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName));
  const a = teclaAtajo(e, { escribiendo, dialogo: Boolean(document.querySelector('dialog[open]')) });
  if (!a) return;
  if ('pestana' in a) {
    const pestanas = [...document.querySelectorAll('.pestanas [role="tab"]')].filter((b) => b.offsetParent !== null);
    const b = pestanas[a.pestana];
    if (!b) return;
    b.click();
    b.focus();
  } else if ('dia' in a) {
    // Las flechas solo mueven el día en la previsión y sin el foco en un
    // control que las use (la tabla con barra de desplazamiento, un deslizador).
    if (estado.vista !== 'prevision' || (el instanceof HTMLElement && el.closest('[role="slider"], input'))) return;
    cambiarDia(a.dia);
  } else if (a.lugar) abrirLugar();
  else if (a.recargar) recargarTodo();
  else return;
  e.preventDefault();
}

function abrirLugar() {
  pintarFavoritos();
  cargarResumenFavoritos();
  $('#dlg-lugar').showModal();
  // El mapa se queda abierto entre visitas: la altura, el dron o el sitio pudieron cambiar.
  if (mapa && !$('#panel-mapa').hidden) {
    mapa.pintar();
    pintarFormasMapa();
    verNubesMapa();
    if (puntoMapa && !enMoto()) consultarPunto(puntoMapa);
  }
  $('#txt-buscar').focus();
}

// ---------- Eventos ----------

function enlazar() {
  $('#btn-lugar').addEventListener('click', abrirLugar);
  $('#btn-mapa').addEventListener('click', abrirMapa);
  alDeslizar($('#horas'), cambiarDia);
  alDeslizar($('#dias'), cambiarDia);
  $('#btn-usar-punto').addEventListener('click', usarPuntoMapa);
  $('#btn-gps').addEventListener('click', usarGPS);
  $('#btn-diagnostico').addEventListener('click', abrirDiagnostico);
  $('#btn-copiar-diagnostico').addEventListener('click', () => copiarDiagnostico());
  // Un fallo de JavaScript no se ve en el móvil: se guarda para el Diagnóstico.
  window.addEventListener('error', (e) => {
    estado.fallo = `${e.message} (${String(e.filename ?? '').split('/').pop()}:${e.lineno ?? '?'})`;
  });
  window.addEventListener('unhandledrejection', (e) => {
    estado.fallo = `Promesa: ${e.reason?.message ?? e.reason}`;
  });
  $('#btn-recargar').addEventListener('click', recargarTodo);
  document.addEventListener('keydown', atajo);
  document.querySelectorAll('.modo [data-modo]').forEach((b) => b.addEventListener('click', () => cambiarAjustes({ modo: b.dataset.modo })));
  $('#sel-dron').addEventListener('change', (e) => cambiarAjustes({ dron: e.target.value }));
  $('#sel-mision').addEventListener('change', (e) => cambiarAjustes({ mision: e.target.value }));
  $('#sel-altitud').addEventListener('change', (e) => cambiarAjustes({ altitud: Number(e.target.value) }));
  $('#aj-unidades').addEventListener('change', (e) => cambiarAjustes({ unidades: e.target.value }));
  $('#aj-uso').addEventListener('change', (e) => cambiarAjustes({ uso: e.target.value }));
  $('#moto-velocidad').addEventListener('change', (e) => cambiarAjustes({ moto: { velocidad: Number(e.target.value) } }));
  rutasUI.enlazar();
  $('#aj-pantalla').addEventListener('change', (e) => almacen.guardarPantalla(ponerPantalla(e.target.value)));
  solUI.enlazar();
  const numero = (id, clave) => $(id).addEventListener('change', (e) => cambiarAjustes({ [clave]: Number(e.target.value) }));
  numero('#aj-margen', 'margenViento');
  numero('#aj-sats', 'minSats');
  numero('#aj-kp', 'maxKp');
  numero('#aj-interior', 'tempInterior');
  numero('#aj-panel-inclinacion', 'panelInclinacion');
  $('#aj-panel-orientacion').addEventListener('change', (e) =>
    cambiarAjustes(e.target.value === 'seguidor' ? { panelSeguidor: true } : { panelSeguidor: false, panelOrientacion: Number(e.target.value) }),
  );

  $('#aj-noche').addEventListener('change', (e) => cambiarAjustes({ permitirNoche: e.target.checked }));
  $('#mi-dron-nuevo').addEventListener('change', (e) => {
    const id = e.target.value;
    if (!id) return;
    e.target.blur();
    cambiarAjustes({ misDrones: [...new Set([...estado.ajustes.misDrones, id])] });
  });
  $('#lista-mis-drones').addEventListener('click', (e) => {
    const b = e.target.closest('[data-quitar-dron]');
    if (!b) return;
    cambiarAjustes({ misDrones: estado.ajustes.misDrones.filter((x) => x !== b.dataset.quitarDron) });
  });
  const pz = (id, clave, leer = (t) => Number(t.value)) =>
    $(id).addEventListener('change', (e) =>
      cambiarAjustes({ personalizado: { ...estado.ajustes.personalizado, [clave]: leer(e.target) } }),
    );
  pz('#pz-viento', 'maxViento');
  pz('#pz-tmin', 'tempMin');
  pz('#pz-tmax', 'tempMax');
  pz('#pz-ip', 'ip', (t) => (t.checked ? 'IP45' : null));

  document.body.addEventListener('click', (e) => {
    // Una fila de la tabla de horas se abre tocándola entera, no solo la hora.
    const fila = e.target.closest('tr[data-hora]');
    if (fila) {
      const ms = Number(fila.dataset.hora);
      estado.abierta = estado.abierta === ms ? null : ms;
      pintar();
      return;
    }
    const b = e.target.closest('button');
    if (!b) return;
    if (rutasUI.clic(b)) return;
    if (b.dataset.accion === 'lugar') abrirLugar();
    else if (b.dataset.accion === 'ir-rutas') cambiarVista('rutas');
    else if (b.dataset.accion === 'recargar') recargarTodo();
    else if (b.dataset.accion === 'volado') abrirVuelo(Number(b.dataset.ms));
    else if (b.dataset.accion === 'cerrar-vuelo') $('#dlg-vuelo').close();
    else if (b.dataset.accion === 'planificar') abrirPlan();
    else if (b.dataset.accion === 'cerrar-plan') $('#dlg-plan').close();
    else if (b.dataset.hueco) elegirHueco(b);
    else if (b.dataset.accion === 'nuevo-trabajo') abrirTrabajo();
    else if (b.dataset.accion === 'agenda-cambiar') ((estado.agendaEditando = true), pintarTrabajos(), $('#ag-desde').focus());
    else if (b.dataset.accion === 'agenda-apuntar') apuntarAgenda();
    else if (b.dataset.accion === 'agenda-compartir') compartirAgenda(b);
    else if (b.dataset.accion === 'oficina-gps') oficinaPorGps(b);
    else if (b.dataset.fijarTrabajo) fijarEnAgenda(b.dataset.fijarTrabajo, b.dataset.fijar === '1');
    else if (b.dataset.accion === 'ver-noche') {
      estado.nocheAbierta = true;
      pintarHoras(prevision());
      $('#horas tr.noche button')?.focus();
    }
    else if (b.dataset.accion === 'ir-oficina') (cambiarVista('ajustes'), ($('#of-detalles').open = true), $('#oficina').scrollIntoView({ block: 'start' }), $('#of-lugar').focus());
    else if (b.dataset.accion === 'agenda-calendario') agendaAlCalendario();
    else if (b.dataset.agendaMapa) {
      estado.agendaMapa = estado.agendaMapa === b.dataset.agendaMapa ? null : b.dataset.agendaMapa;
      pintarTrabajos();
      document.querySelector(`[data-agenda-mapa="${CSS.escape(b.dataset.agendaMapa)}"]`)?.focus();
    }
    else if (b.dataset.accion === 'exportar-copia') exportarCopia();
    else if (b.dataset.accion === 'privacidad') $('#dlg-privacidad').showModal();
    else if (b.dataset.accion === 'novedades') abrirNovedades(b.dataset.desde ?? null);
    else if (b.dataset.accion === 'cerrar-novedades') (almacen.guardarVersionVista(VERSION), ($('#aviso-novedades').hidden = true));
    else if (b.dataset.accion === 'cerrar-trabajo') $('#dlg-trabajo').close();
    else if (b.dataset.accion === 'trab-deshacer') (estado.dibujo.pop(), pintarDibujo());
    else if (b.dataset.accion === 'trab-vaciar') ((estado.dibujo = []), pintarDibujo());
    else if (b.dataset.accion === 'trab-buscar') buscarTrabajo();
    else if (b.dataset.accion === 'trab-gps') ubicacionTrabajo(b);
    else if (b.dataset.trabRes) elegirResultadoTrabajo(Number(b.dataset.trabRes));
    else if (b.dataset.editarTrabajo) abrirTrabajo(b.dataset.editarTrabajo);
    else if (b.dataset.trabajoDia) {
      // Tocar un día abre su previsión; tocarlo otra vez (o la ✕), la cierra.
      const mismo = estado.trabajoDia?.id === b.dataset.trabajoDia && estado.trabajoDia.clave === b.dataset.clave;
      estado.trabajoDia = mismo ? null : { id: b.dataset.trabajoDia, clave: b.dataset.clave };
      conFoco(pintarTrabajos);
      if (!mismo) document.querySelector(`#lista-trabajos .t-prevision`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    else if (b.dataset.apuntarTrabajo) apuntarTrabajo(b.dataset.apuntarTrabajo);
    else if (b.dataset.borrarTrabajo) borrarTrabajo(b.dataset.borrarTrabajo);
    else if (b.dataset.calendarioPlan) planAlCalendario(b.dataset.calendarioPlan);
    else if (b.dataset.voladoPlan) abrirVueloPlan(b.dataset.voladoPlan);
    else if (b.dataset.informePlan) informePlan(b.dataset.informePlan, b);
    else if (b.dataset.borrarPlan) {
      almacen.guardarPlanes(planesGuardados().filter((x) => x.id !== b.dataset.borrarPlan));
      sincronizarAviso([b.dataset.borrarPlan]);
      pintarPlanes();
    }
    else if (b.dataset.accion === 'informe') imprimirInforme();
    else if (b.dataset.accion === 'compartir') compartir(b);
    else if (b.dataset.diaPaso) cambiarDia(Number(b.dataset.diaPaso));
    else if (b.dataset.accion === 'exportar-diario') exportarDiario();
    else if (b.dataset.accion === 'exportar-csv') exportarCSV();
    else if (b.dataset.borrarVuelo) {
      almacen.guardarDiario(diarioValido(almacen.diario()).filter((e) => e.id !== b.dataset.borrarVuelo));
      pintarDiario();
    }
    else if (b.dataset.accion === 'gps') usarGPS();
    else if (b.dataset.vista) cambiarVista(b.dataset.vista);
    else if (b.dataset.dia) {
      estado.dia = b.dataset.dia;
      estado.abierta = null;
      pintar();
      if (b.dataset.ir) $(`#${b.dataset.ir}`).scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (b.dataset.res) {
      ponerLugar(resultados[Number(b.dataset.res)]);
      $('#dlg-lugar').close();
    } else if (b.dataset.fav) {
      ponerLugar(estado.favoritos[Number(b.dataset.fav)]);
      $('#dlg-lugar').close();
    } else if (b.dataset.quitar) {
      const fuera = claveLugar(estado.favoritos[Number(b.dataset.quitar)]);
      estado.favoritos = favoritosGuardados().filter((l) => claveLugar(l) !== fuera);
      almacen.guardarFavoritos(estado.favoritos);
      pintarFavoritos();
      // El botón ya no existe: el foco, al siguiente de la lista o al buscador.
      ($(`#favoritos [data-quitar="${b.dataset.quitar}"]`) ?? $('#txt-buscar')).focus();
      sincronizarAviso();
    } else if (b.dataset.accion === 'guardar-fav') {
      const lista = [...favoritosGuardados(), { ...estado.lugar }];
      const cabe = almacen.guardarFavoritos(lista);
      if (cabe) estado.favoritos = lista;
      pintarFavoritos();
      if (!cabe) $('#favoritos').insertAdjacentHTML('afterbegin', `<li class="nota">${esc(NO_CABE)}</li>`);
      ($('#favoritos [data-fav]') ?? $('#txt-buscar')).focus();
      sincronizarAviso();
      cargarResumenFavoritos();
    }
  });
  $('#checklist').addEventListener('change', (e) => {
    const i = e.target.dataset.check;
    if (i === undefined) return;
    const hoy = hoyLocal();
    let c = almacen.checklist();
    if (c.dia !== hoy) c = { dia: hoy, hechos: [] };
    const hechos = new Set(c.hechos);
    if (e.target.checked) hechos.add(Number(i));
    else hechos.delete(Number(i));
    almacen.guardarChecklist({ dia: hoy, hechos: [...hechos] });
    conFoco(pintarChecklist);
  });
  $('#form-vuelo').addEventListener('submit', guardarVuelo);
  $('#form-plan').addEventListener('submit', guardarPlan);
  $('#form-trabajo').addEventListener('submit', guardarTrabajo);
  $('#form-agenda').addEventListener('submit', guardarAgenda);
  for (const id of ['#of-lugar', '#of-nombre', '#of-salida', '#of-jornada', '#of-dias', '#of-festivos']) $(id).addEventListener('change', guardarOficina);
  $('#form-agenda').addEventListener('input', () => ($('#ag-error').textContent = ''));
  $('#fichero-copia').addEventListener('change', (e) => importarCopia(e.target.files?.[0]));
  $('#trab-jornadas').addEventListener('change', pintarFraccionable);
  for (const r of document.querySelectorAll('input[name="trab-forma"]')) r.addEventListener('change', () => pintarFormaTrabajo(true));
  $('#trab-fichero').addEventListener('change', (e) => importarTraza(e.target.files?.[0]));
  $('#trab-buscar').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault(); // no enviar el formulario
    buscarTrabajo();
  });
  $('#trab-nombre-zona').addEventListener('input', (e) => delete e.target.dataset.auto);
  $('#form-trabajo').addEventListener('input', () => ($('#trab-error').textContent = ''));
  $('#mapa-nubes').addEventListener('change', () => verNubesMapa());
  $('#mapa-nubes-capa').addEventListener('change', () => verNubesMapa());
  $('#mapa-nubes-hora').addEventListener('input', pintarNubesMapa);
  // <details> no avisa con «click» fiable ni burbujea «toggle»: se escucha en captura.
  document.addEventListener(
    'toggle',
    (e) => {
      const clave = e.target.dataset?.plegable;
      if (clave) plegables.set(clave, e.target.open);
      if (!e.target.matches?.('details.mas-altura')) return;
      // Un <details> que se pinta ya abierto también lanza «toggle»: solo se
      // descarga al abrirlo de verdad (si no, tras un fallo se repetía sin fin).
      const antes = nubesAltura.abierta;
      nubesAltura.abierta = e.target.open;
      if (e.target.open && !antes) cargarAltura();
    },
    true,
  );
  $('#plan-dia').addEventListener('change', () => horasPlan());
  $('#plan-hora').addEventListener('change', () => previaPlan());
  $('#plan-horas').addEventListener('change', () => previaPlan());
  $('#aj-aviso').addEventListener('change', (e) => activarAviso(e.target.checked));
  $('#btn-probar-aviso').addEventListener('click', probarAviso);
  $('#btn-instalar').addEventListener('click', instalar);
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    invitacion = e;
    pintarInstalar();
  });
  window.addEventListener('appinstalled', () => {
    invitacion = null;
    mensajeInstalar = 'Instalada: ábrela desde el icono de la pantalla de inicio.';
    pintarInstalar();
  });
  $('#form-buscar').addEventListener('submit', (e) => {
    e.preventDefault();
    buscar($('#txt-buscar').value);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (tocaDescargar()) descargar();
    reintentarEnaire();
    if (estado.vista === 'rutas') rutasUI.mirar();
  });
  // Otra ventana de la app (la del dron y la de la moto se instalan aparte y
  // comparten lo guardado) ha cambiado algo: se lee, para no pisarlo luego.
  // El uso no: cada ventana sigue en el suyo.
  window.addEventListener('storage', (e) => {
    if (e.key === 'drone-forecast:favoritos') estado.favoritos = favoritosGuardados();
    else if (e.key === 'drone-forecast:ajustes') estado.ajustes = normalizarAjustes({ ...almacen.ajustes(), uso: estado.ajustes.uso });
    else if (e.key === 'drone-forecast:rutas') return rutasUI.releer();
    else return;
    pintar();
  });
  // Vuelve la conexión: lo que falló se pide ya, sin esperar al minuto.
  window.addEventListener('online', () => {
    estado.intento = 0;
    estado.enaireIntento = 0;
    if (tocaDescargar()) descargar();
    reintentarEnaire();
    if (!estado.gnss.satelites.length) refrescarOrbitas(true);
    if (caducarPlanes(true)) (pintarPlanes(), pintarTrabajos());
  });
  // Cada hora en punto cambia «ahora»: se repinta sin descargar.
  setInterval(tic, 60000);
}

// Cada minuto: repintar solo si ha cambiado la hora (no deshace lo que estás
// mirando) y, con la app a la vista, refrescar lo que tenga más de 30 min.
let horaPintada = horaEnCurso();

// La previsión tiene más de 30 min y el último intento fue hace más de 5.
function tocaDescargar() {
  return Boolean(estado.lugar) && !estado.cargando && Date.now() - (estado.descargado ?? 0) > REFRESCO && Date.now() - (estado.intento ?? 0) > REINTENTO;
}

function tic() {
  if (horaEnCurso() !== horaPintada) {
    horaPintada = horaEnCurso();
    pintar();
  }
  if (document.visibilityState !== 'visible') return;
  if (tocaDescargar()) descargar();
  reintentarEnaire();
  refrescarOrbitas();
  if ([...meteoPlanes.values(), ...meteoTrabajos.values()].some((m) => m.estado === 'error' && caduca(m))) (pintarPlanes(), pintarTrabajos());
  if (estado.vista === 'rutas') rutasUI.tic();
  if (!enMoto() && Date.now() - (estado.kpDescargado ?? 0) > KP_CADA) {
    estado.kpDescargado = Date.now();
    cargarKp().then(ponerKp);
  }
}

// Versión nueva: el instalador nuevo toma el control en cuanto se instala
// (skipWaiting + clients.claim), pero la página abierta sigue siendo la vieja
// hasta recargarla. Si ya había un instalador (no es la primera vez), se
// avisa con un botón en vez de recargar a mitad de algo; pero recién abierta y
// sin haber tocado nada no hay nada que perder: se recarga sola. Y al volver a la app
// se pregunta si hay versión nueva (como mucho cada media hora): una app
// instalada que nunca se cierra si no, no se entera.
let ultimaComprobacion = 0;

function vigilarVersionNueva() {
  if (!('serviceWorker' in navigator)) return;
  const habiaControlador = Boolean(navigator.serviceWorker.controller);
  let tocada = false;
  for (const t of ['pointerdown', 'keydown', 'wheel', 'touchstart']) addEventListener(t, () => (tocada = true), { once: true, passive: true, capture: true });
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!habiaControlador) return;
    if (!tocada) return location.reload();
    $('#estado-version').textContent = '';
    $('#actualizar').hidden = false;
  });
  $('#btn-buscar-version').hidden = false;
  $('#btn-buscar-version').addEventListener('click', buscarVersion);
  $('#btn-actualizar').addEventListener('click', () => location.reload());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || Date.now() - ultimaComprobacion < REFRESCO) return;
    ultimaComprobacion = Date.now();
    navigator.serviceWorker
      .getRegistration()
      .then((r) => r?.update())
      .catch(() => {});
  });
}

// A mano, desde Ajustes: pregunta ya si hay versión nueva y dice qué ha pasado.
async function buscarVersion() {
  const decir = (t) => ($('#estado-version').textContent = t);
  if (!$('#actualizar').hidden) return location.reload();
  decir('Buscando…');
  try {
    const r = await navigator.serviceWorker.getRegistration();
    if (!r) return decir('La app aún no se ha guardado en este navegador: recarga la página para tener la última.');
    await r.update();
    const nuevo = r.installing ?? r.waiting;
    if (!nuevo) return decir(`Tienes la última: v${VERSION}.`);
    decir('Hay una versión nueva: descargándola…');
    nuevo.addEventListener('statechange', () => {
      if (nuevo.state === 'redundant') decir('No se pudo descargar entera. Prueba otra vez con mejor cobertura.');
    });
  } catch {
    decir('No se pudo comprobar: ¿hay cobertura?');
  }
}

// Pantalla: la del móvil, clara, oscura o «al sol». Va en <html data-theme>,
// que es lo que leen los colores de styles.css.
const PANTALLAS = ['auto', 'light', 'dark', 'sol'];
function ponerPantalla(v) {
  const valor = PANTALLAS.includes(v) ? v : 'auto';
  if (valor === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = valor;
  $('#aj-pantalla').value = valor;
  return valor;
}

async function arrancar() {
  // …/?uso=moto (o el enlace /moto/, o la app instalada de moto) abre en ese
  // modo y lo deja elegido; sin el parámetro, el último que se eligió.
  const usoPedido = new URLSearchParams(location.search).get('uso');
  if ((usoPedido === 'moto' || usoPedido === 'dron') && usoPedido !== estado.ajustes.uso) {
    estado.ajustes = normalizarAjustes({ ...estado.ajustes, uso: usoPedido });
    almacen.guardarAjustes(estado.ajustes);
  }
  ponerPantalla(almacen.pantalla());
  // Planes de antes de 0.29.1: se quedan con los ajustes de ahora (una vez).
  const migrados = fijarAjustesPlanes(almacen.planes(), estado.ajustes);
  if (migrados.cambiados) almacen.guardarPlanes(migrados.planes);
  pintarAvisoNovedades();
  // Enlace directo a la privacidad (para ponerlo fuera de la app): …/#privacidad
  if (location.hash === '#privacidad') $('#dlg-privacidad').showModal();
  // El instalador primero: si se cierra la app antes de que acabe todo lo
  // demás, que al menos quede para usarla sin cobertura.
  // Con aviso de ventana, el instalador de tipo módulo (lleva sw.js dentro);
  // en el resto, sw.js como siempre.
  if ('serviceWorker' in navigator)
    navigator.serviceWorker
      // updateViaCache: lo que importa el instalador, siempre de la red (Pages
      // lo deja 10 min en la caché del navegador).
      .register(CON_AVISO ? 'sw-modulo.js' : 'sw.js', { updateViaCache: 'none', ...(CON_AVISO ? { type: 'module' } : {}) })
      .then(() => comprobarAviso())
      .then(() => sincronizarAviso())
      .catch((e) => {
        estado.fallo = `Instalador: ${e?.message ?? e}`;
      });
  vigilarVersionNueva();
  aplicarUso();
  colocar();
  // Al girar la tableta o estrechar la ventana, cada bloque a su sitio.
  ancha.addEventListener('change', colocar);
  // El mapa de la oficina se crea al abrir su bloque: cerrado no tiene tamaño.
  $('#of-detalles').addEventListener('toggle', () => $('#of-detalles').open && pintarOficina());
  enlazar();
  pintar();
  pintarGuardada();
  cargarEnaire();
  await Promise.all([descargar(), cargarDatosDron()]);
}

// Kp y órbitas de satélites: solo para el dron. En moto no se descargan (datos
// móviles); si se vuelve al dron, se piden entonces.
let datosDronPedidos = false;
async function cargarDatosDron() {
  if (enMoto() || datosDronPedidos) return;
  datosDronPedidos = true;
  orbitasIntento = Date.now();
  const [kp, gnss] = await Promise.all([cargarKp(), cargarSatelites()]);
  estado.gnss = gnss;
  ponerKp(kp);
}

arrancar();
