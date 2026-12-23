// Un mapa mínimo de OpenStreetMap para elegir el punto de vuelo: se arrastra
// con el dedo o el ratón; se acerca con + y −, la rueda, doble clic, dos dedos
// o el teclado; y tocar pone la marca. Sin librerías (la
// app no tiene dependencias) y sin estilos en línea en el HTML: las
// posiciones van por CSSOM (el.style), que la CSP sí deja.

import { TAM, ZOOM_MAX, ZOOM_MIN, aLatLon, aTesela, metrosPorPixel, centroTrasZoom, pasosRueda, cajaVisible, puntoEnPixel, rutaAnillos, teselasVisibles } from '../motor/mapa.js';

const SVG = 'http://www.w3.org/2000/svg';

export const URL_TESELAS = 'https://tile.openstreetmap.org';

/**
 * @param {HTMLElement} caja  contenedor con tamaño (CSS)
 * @param {{lat: number, lon: number, z?: number, alMarcar: (p: {lat: number, lon: number}) => void,
 *   alVer?: (v: {caja: object, zoom: number}) => void}} op
 *   alVer: cuando la vista se queda quieta (al abrir, tras arrastrar o
 *   acercar), con el rectángulo que se ve: quien lo usa decide qué pedir.
 *   alPintar: en cada pintado, para dibujar encima algo propio (el simulador
 *   de sol): {ancho, alto, aPixel(lat, lon), metrosPorPixel}.
 */
export function crearMapa(caja, { lat, lon, z = 12, alMarcar, alVer = () => {}, alPintar = null }) {
  caja.innerHTML = `<div class="mapa-teselas"></div><svg class="mapa-nubes" aria-hidden="true"></svg><svg class="mapa-zonas" aria-hidden="true"></svg><svg class="mapa-flechas" aria-hidden="true"></svg><svg class="mapa-ruta" aria-hidden="true"></svg><div class="mapa-marca" hidden></div>
    <div class="mapa-zoom"><button type="button" data-zoom="1" aria-label="Acercar">+</button><button type="button" data-zoom="-1" aria-label="Alejar">−</button></div>
    <p class="mapa-credito">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a></p>`;
  const capa = caja.querySelector('.mapa-teselas');
  const marca = caja.querySelector('.mapa-marca');
  const svg = caja.querySelector('.mapa-zonas');
  const svgNubes = caja.querySelector('.mapa-nubes');
  const svgFlechas = caja.querySelector('.mapa-flechas');
  const svgRuta = caja.querySelector('.mapa-ruta');
  /** @type {{puntos: {lat: number, lon: number}[], linea: boolean}} */
  let ruta = { puntos: [], linea: false, trozos: [] };
  /** @type {{lat: number, lon: number, rumbo: number, texto: string, clase: string}[]} */
  let flechas = [];
  /** @type {{oeste: number, este: number, sur: number, norte: number, opacidad: number}[]} */
  let celdas = [];
  const imgs = new Map();
  /** @type {{anillos: number[][][], clase: string}[]} */
  let formas = [];
  let espera = 0;
  let fotograma = 0;
  let zoom = z;
  let c = aTesela(lat, lon, zoom);
  let marcado = null;

  function pintar() {
    const { width: ancho, height: alto } = caja.getBoundingClientRect();
    // Más allá de los polos no hay mapa: el centro no sale de él.
    c.y = Math.max(0, Math.min(2 ** zoom, c.y));
    const vistas = new Set();
    for (const t of teselasVisibles(c.x, c.y, zoom, ancho, alto)) {
      const clave = `${t.z}/${t.i}/${t.y}`;
      vistas.add(clave);
      let img = imgs.get(clave);
      if (!img) {
        img = document.createElement('img');
        img.alt = '';
        img.draggable = false;
        img.src = `${URL_TESELAS}/${t.z}/${t.x}/${t.y}.png`;
        capa.append(img);
        imgs.set(clave, img);
      }
      img.style.transform = `translate(${t.izq}px, ${t.arriba}px)`;
    }
    for (const [clave, img] of imgs) if (!vistas.has(clave)) (img.remove(), imgs.delete(clave));
    pintarFormas(ancho, alto);
    pintarCeldas(ancho, alto);
    pintarFlechas(ancho, alto);
    pintarRuta(ancho, alto);
    if (alPintar) {
      const enPixel = (la, lo) => {
        const t = aTesela(la, lo, zoom);
        return [(t.x - c.x) * TAM + ancho / 2, (t.y - c.y) * TAM + alto / 2];
      };
      alPintar({ ancho, alto, aPixel: enPixel, metrosPorPixel: metrosPorPixel(aLatLon(c.x, c.y, zoom).lat, zoom) });
    }
    marca.hidden = !marcado;
    if (marcado) {
      const m = aTesela(marcado.lat, marcado.lon, zoom);
      marca.style.transform = `translate(${Math.round((m.x - c.x) * TAM + ancho / 2)}px, ${Math.round((m.y - c.y) * TAM + alto / 2)}px)`;
    }
  }

  // Las zonas, un <path> por zona, reutilizados de una vez a otra. La regla
  // par-impar respeta los huecos de las zonas que los tienen.
  function pintarFormas(ancho, alto) {
    svg.setAttribute('width', String(Math.round(ancho)));
    svg.setAttribute('height', String(Math.round(alto)));
    const rutas = svg.children;
    formas.forEach((f, i) => {
      let r = rutas[i];
      if (!r) {
        r = document.createElementNS(SVG, 'path');
        r.setAttribute('fill-rule', 'evenodd');
        svg.append(r);
      }
      r.setAttribute('class', f.clase);
      r.setAttribute('d', rutaAnillos(f.anillos, c.x, c.y, zoom, ancho, alto));
    });
    while (rutas.length > formas.length) rutas[rutas.length - 1].remove();
  }

  // Las nubes: un rectángulo por celda de la rejilla, debajo de las zonas.
  function pintarCeldas(ancho, alto) {
    svgNubes.setAttribute('width', String(Math.round(ancho)));
    svgNubes.setAttribute('height', String(Math.round(alto)));
    const rects = svgNubes.children;
    celdas.forEach((k, i) => {
      let r = rects[i];
      if (!r) {
        r = document.createElementNS(SVG, 'rect');
        svgNubes.append(r);
      }
      r.setAttribute('class', `celda-nube${k.clase ? ` ${k.clase}` : ''}`);
      const a = aTesela(k.norte, k.oeste, zoom);
      const b = aTesela(k.sur, k.este, zoom);
      const x = (a.x - c.x) * TAM + ancho / 2;
      const y = (a.y - c.y) * TAM + alto / 2;
      r.setAttribute('x', x.toFixed(1));
      r.setAttribute('y', y.toFixed(1));
      r.setAttribute('width', ((b.x - a.x) * TAM).toFixed(1));
      r.setAttribute('height', ((b.y - a.y) * TAM).toFixed(1));
      r.setAttribute('fill-opacity', k.opacidad.toFixed(2));
    });
    while (rects.length > celdas.length) rects[rects.length - 1].remove();
  }

  // Flechas de viento: una por celda, rotada hacia donde va el viento, con
  // la fuerza escrita debajo. Se rehacen enteras (son 49 como mucho).
  function pintarFlechas(ancho, alto) {
    svgFlechas.setAttribute('width', String(Math.round(ancho)));
    svgFlechas.setAttribute('height', String(Math.round(alto)));
    svgFlechas.replaceChildren(
      ...flechas.map((f) => {
        const t = aTesela(f.lat, f.lon, zoom);
        const x = ((t.x - c.x) * TAM + ancho / 2).toFixed(1);
        const y = ((t.y - c.y) * TAM + alto / 2).toFixed(1);
        const g = document.createElementNS(SVG, 'g');
        g.setAttribute('class', `flecha ${f.clase}`);
        const cuerpo = document.createElementNS(SVG, 'g');
        cuerpo.setAttribute('transform', `translate(${x} ${y}) rotate(${Math.round(f.rumbo)})`);
        const palo = document.createElementNS(SVG, 'line');
        palo.setAttribute('x1', '0');
        palo.setAttribute('x2', '0');
        palo.setAttribute('y1', '9');
        palo.setAttribute('y2', '-6');
        const punta = document.createElementNS(SVG, 'polygon');
        punta.setAttribute('points', '0,-12 -5,-4 5,-4');
        cuerpo.append(palo, punta);
        const texto = document.createElementNS(SVG, 'text');
        texto.setAttribute('x', x);
        texto.setAttribute('y', (Number(y) + 22).toFixed(1));
        texto.textContent = f.texto;
        g.append(cuerpo, texto);
        return g;
      }),
    );
  }

  // Una traza (línea) o varios puntos de un trabajo: los puntos numerados.
  function pintarRuta(ancho, alto) {
    svgRuta.setAttribute('width', String(Math.round(ancho)));
    svgRuta.setAttribute('height', String(Math.round(alto)));
    const hijos = [];
    const d = (pts) => rutaAnillos([pts.map((p) => [p.lon, p.lat])], c.x, c.y, zoom, ancho, alto, false);
    if (ruta.trozos.length) {
      // Por tramos, con el color de su estado: debajo, un borde claro que la
      // separa del mapa; encima, cada trozo con su color y su trazo.
      const borde = document.createElementNS(SVG, 'path');
      borde.setAttribute('class', 'ruta-borde');
      borde.setAttribute('d', ruta.trozos.map((t) => d(t.puntos)).join(' '));
      hijos.push(borde);
      for (const t of ruta.trozos) {
        const trozo = document.createElementNS(SVG, 'path');
        trozo.setAttribute('class', `ruta-trozo t-${t.estado}`);
        trozo.setAttribute('d', d(t.puntos));
        hijos.push(trozo);
      }
    } else if (ruta.linea && ruta.puntos.length > 1) {
      const linea = document.createElementNS(SVG, 'path');
      linea.setAttribute('class', 'ruta-linea');
      linea.setAttribute('d', d(ruta.puntos));
      hijos.push(linea);
    }
    // Con muchos (una traza importada), solo el primero y el último.
    // Por tramos, solo salida y llegada, en neutro: el color es del tiempo.
    const marcas = ruta.puntos.length > 30 || ruta.trozos.length ? [ruta.puntos[0], ruta.puntos.at(-1)] : ruta.puntos;
    marcas.forEach((p) => {
      const t = aTesela(p.lat, p.lon, zoom);
      const punto = document.createElementNS(SVG, 'circle');
      punto.setAttribute('class', ruta.trozos.length ? 'ruta-punto ruta-extremo' : 'ruta-punto');
      punto.setAttribute('cx', ((t.x - c.x) * TAM + ancho / 2).toFixed(1));
      punto.setAttribute('cy', ((t.y - c.y) * TAM + alto / 2).toFixed(1));
      punto.setAttribute('r', '6');
      hijos.push(punto);
    });
    svgRuta.replaceChildren(...hijos);
  }

  function avisarVista() {
    clearTimeout(espera);
    espera = setTimeout(() => {
      const { width, height } = caja.getBoundingClientRect();
      alVer({ caja: cajaVisible(c.x, c.y, zoom, width, height), zoom });
    }, 350);
  }

  // Acerca d pasos dejando quieto el punto a (dx, dy) píxeles del centro.
  function acercar(d, dx = 0, dy = 0) {
    const nz = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom + d));
    if (nz === zoom) return;
    c = centroTrasZoom(c, zoom, nz, dx, dy);
    zoom = nz;
    for (const img of imgs.values()) img.remove();
    imgs.clear();
    pintar();
    avisarVista();
  }
  const desdeCentro = (x, y) => {
    const r = caja.getBoundingClientRect();
    return [x - r.left - r.width / 2, y - r.top - r.height / 2];
  };

  // Arrastrar mueve; un toque sin moverse (menos de 6 px) pone la marca; dos
  // dedos acercan o alejan un paso cada vez que la distancia entre ellos se
  // multiplica o divide por 1,6 (un paso de zoom es ×2; con 1,6 responde antes
  // y no hace falta abrir la mano entera).
  const dedos = new Map();
  let ultimoToque = { t: -Infinity, x: 0, y: 0 };
  let inicio = null;
  let pellizco = null;
  const repintar = () => {
    if (!fotograma) fotograma = requestAnimationFrame(() => ((fotograma = 0), pintar()));
  };
  const entreDedos = () => {
    const [a, b] = [...dedos.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };
  caja.addEventListener('pointerdown', (e) => {
    // Solo el botón principal: el derecho abre el menú del navegador, no marca.
    if (e.button > 0 || e.target.closest('button, a')) return;
    caja.setPointerCapture(e.pointerId);
    dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (dedos.size === 2) {
      // El segundo dedo convierte el gesto en pellizco: ya no es un toque.
      inicio = null;
      pellizco = { ...entreDedos(), c: { ...c } };
    } else if (dedos.size === 1) inicio = { x: e.clientX, y: e.clientY, c: { ...c }, movido: false };
  });
  caja.addEventListener('pointermove', (e) => {
    if (!dedos.has(e.pointerId)) return;
    dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pellizco && dedos.size === 2) {
      const ahora = entreDedos();
      c = { x: pellizco.c.x - (ahora.x - pellizco.x) / TAM, y: pellizco.c.y - (ahora.y - pellizco.y) / TAM };
      const r = ahora.d / pellizco.d;
      if (r > 1.6 || r < 1 / 1.6) {
        acercar(r > 1 ? 1 : -1, ...desdeCentro(ahora.x, ahora.y));
        pellizco = { ...ahora, c: { ...c } };
      } else repintar();
      return;
    }
    if (!inicio) return;
    const dx = e.clientX - inicio.x;
    const dy = e.clientY - inicio.y;
    if (Math.hypot(dx, dy) > 6) inicio.movido = true;
    if (!inicio.movido) return;
    c = { x: inicio.c.x - dx / TAM, y: inicio.c.y - dy / TAM };
    // Una vez por fotograma como mucho: pointermove llega más a menudo, y
    // con muchas zonas rehacer todas las rutas en cada evento se arrastra.
    repintar();
  });
  const soltar = (e, cancelado) => {
    if (!dedos.delete(e.pointerId)) return;
    if (pellizco) {
      // Al levantar un dedo del pellizco no se marca nada ni se sigue arrastrando.
      if (dedos.size === 0) (pellizco = null), avisarVista();
      return;
    }
    if (!inicio) return;
    const tocado = !inicio.movido && !cancelado;
    const movido = inicio.movido;
    inicio = null;
    if (fotograma) (cancelAnimationFrame(fotograma), (fotograma = 0), pintar());
    if (!tocado) return movido && avisarVista();
    const r = caja.getBoundingClientRect();
    // El segundo toque de un doble clic es para acercar: sin esto, en una traza
    // añadía otro punto encima del primero.
    const doble = e.timeStamp - ultimoToque.t < 500 && Math.hypot(e.clientX - ultimoToque.x, e.clientY - ultimoToque.y) < 10;
    ultimoToque = { t: doble ? -Infinity : e.timeStamp, x: e.clientX, y: e.clientY };
    if (doble) return;
    marcado = puntoEnPixel(c.x, c.y, zoom, r.width, r.height, e.clientX - r.left, e.clientY - r.top);
    pintar();
    alMarcar(marcado);
  };
  caja.addEventListener('pointerup', (e) => soltar(e, false));
  caja.addEventListener('pointercancel', (e) => soltar(e, true));
  caja.addEventListener('click', (e) => {
    const b = e.target.closest('[data-zoom]');
    if (b) acercar(Number(b.dataset.zoom));
  });
  // La rueda acerca hacia el puntero. Sobre el mapa no desplaza la página ni
  // el diálogo: es lo que se espera de un mapa. Ctrl+rueda (y pellizcar en
  // el panel táctil, que llega igual) también.
  let rueda = 0;
  caja.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      // deltaMode 1 son líneas (Firefox con algunos ratones): ~33 px cada una.
      rueda += e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1) * (e.ctrlKey ? 4 : 1);
      const { pasos, resto } = pasosRueda(rueda);
      rueda = resto;
      if (pasos) acercar(pasos, ...desdeCentro(e.clientX, e.clientY));
    },
    { passive: false },
  );
  // Doble clic acerca hacia ese punto (con Mayúsculas, aleja). El primer clic
  // ya habrá puesto la marca ahí, que es donde se miraba.
  caja.addEventListener('dblclick', (e) => {
    if (e.target.closest('button, a')) return;
    e.preventDefault();
    acercar(e.shiftKey ? -1 : 1, ...desdeCentro(e.clientX, e.clientY));
  });
  // Con el foco en el mapa: flechas para moverse (un tercio de tesela) y
  // + / − para acercar, como en los mapas de siempre.
  caja.tabIndex = 0;
  caja.setAttribute('role', 'application');
  caja.setAttribute('aria-roledescription', 'mapa');
  // La etiqueta de cada mapa (qué hace tocarlo), más cómo se usa con teclado.
  // La original se guarda: el mismo hueco puede recibir otro mapa después.
  caja.dataset.etiqueta ??= caja.getAttribute('aria-label') ?? 'Mapa';
  caja.setAttribute('aria-label', `${caja.dataset.etiqueta}. Con el teclado: flechas para moverlo, + y − para acercar o alejar.`);
  caja.dataset.mapa = '';
  caja.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.target !== caja) return;
    const paso = 1 / 3;
    const mover = { ArrowLeft: [-paso, 0], ArrowRight: [paso, 0], ArrowUp: [0, -paso], ArrowDown: [0, paso] }[e.key];
    if (mover) {
      c = { x: c.x + mover[0], y: c.y + mover[1] };
      pintar();
      avisarVista();
    } else if (e.key === '+' || e.key === '=') acercar(1);
    else if (e.key === '-' || e.key === '_') acercar(-1);
    else return;
    e.preventDefault();
    e.stopPropagation();
  });
  pintar();
  avisarVista();
  return {
    pintar,
    zoom: () => zoom,
    marcado: () => marcado,
    /** Pinta estas zonas (sustituye a las anteriores). */
    ponerFormas(nuevas) {
      formas = nuevas;
      pintar();
    },
    /** Pinta las flechas de viento (sustituye a las anteriores). */
    ponerFlechas(nuevas) {
      flechas = nuevas;
      pintar();
    },
    /**
     * Pinta una traza (linea) o varios puntos (sustituye a lo anterior). Con
     * trozos ({estado, puntos}[]), la línea va por tramos con su color.
     */
    ponerRuta(puntos, linea, trozos = []) {
      ruta = { puntos, linea, trozos };
      pintar();
    },
    /** Lleva la vista a este punto con este zoom. */
    centrar(lat, lon, z = zoom) {
      zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));
      c = aTesela(lat, lon, zoom);
      for (const img of imgs.values()) img.remove();
      imgs.clear();
      pintar();
      avisarVista();
    },
    /** Quita la marca del último toque. */
    quitarMarca() {
      marcado = null;
      pintar();
    },
    /** Pinta las celdas de nubes (sustituye a las anteriores). */
    ponerCeldas(nuevas) {
      celdas = nuevas;
      pintar();
    },
  };
}
