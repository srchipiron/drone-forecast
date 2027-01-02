// Instalador: la app abre sin cobertura con la última previsión guardada.
// La cáscara se sirve de caché; data/*.json, red primero. Las APIs de fuera
// (Open-Meteo, NOAA) no se tocan aquí: su respaldo es la caché de almacen.js.

const VERSION = '0.73.0';
const CACHE = `drone-forecast-${VERSION}`;
const CASCARA = [
  './',
  'index.html',
  'CHANGELOG.md',
  'styles.css',
  'manifest.webmanifest',
  'icons/icono.svg',
  'icons/icono-192.png',
  'icons/icono-512.png',
  'manifest-moto.webmanifest',
  'moto/',
  'moto/index.html',
  'icons/letra/barlow-semi-condensed-latin-600-normal.woff2',
  'icons/letra/barlow-semi-condensed-latin-700-normal.woff2',
  'icons/moto.svg',
  'icons/moto-192.png',
  'icons/moto-512.png',
  'src/version.js',
  'src/app/almacen.js',
  'src/app/aviso.js',
  'src/app/datos.js',
  'src/app/ficheros.js',
  'src/app/rutas.js',
  'src/app/sol.js',
  'src/app/main.js',
  'src/app/mapa.js',
  'src/app/ubicacion.js',
  'src/motor/astro.js',
  'src/motor/aviso.js',
  'src/motor/cielo.js',
  'src/motor/codigos.js',
  'src/motor/compartir.js',
  'src/motor/conjunto.js',
  'src/motor/copia.js',
  'src/motor/diagnostico.js',
  'src/motor/diario.js',
  'src/motor/drones.js',
  'src/motor/enaire.js',
  'src/motor/factores.js',
  'src/motor/edificios.js',
  'src/motor/fotogrametria.js',
  'src/motor/gestos.js',
  'src/motor/mapa.js',
  'src/motor/grafica.js',
  'src/motor/irradiancia.js',
  'src/motor/kp.js',
  'src/motor/meteo.js',
  'src/motor/metar.js',
  'src/motor/misiones.js',
  'src/motor/moto.js',
  'src/motor/novedades.js',
  'src/motor/nubes.js',
  'src/motor/planificado.js',
  'src/motor/trabajos.js',
  'src/motor/agenda.js',
  'src/motor/traza.js',
  'src/motor/prevision.js',
  'src/motor/rejilla.js',
  'src/motor/relieve.js',
  'src/motor/camino.js',
  'src/motor/ruta.js',
  'src/motor/satelites.js',
  'src/motor/unidades.js',
  'src/motor/veredicto.js',
  'src/motor/ventanas.js',
  'src/motor/viento.js',
];

self.addEventListener('install', (e) => {
  // cache: 'reload' salta la caché HTTP de Pages (10 min): si no, dos
  // despliegues seguidos podían mezclar ficheros de dos versiones.
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(CASCARA.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith('drone-forecast-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.includes('/data/')) {
    e.respondWith(
      fetch(e.request)
        .then((r) => {
          const copia = r.clone();
          if (r.ok) caches.open(CACHE).then((c) => c.put(e.request, copia));
          return r;
        })
        .catch(() => caches.match(e.request)),
    );
    return;
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r ?? fetch(e.request)));
});
