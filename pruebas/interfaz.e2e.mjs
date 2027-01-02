// Prueba de navegador: la app entera con las APIs simuladas. No va en npm test
// (necesita un Chromium): npm run test:ui. Usa playwright si está instalado
// (global o local) y PLAYWRIGHT_CHROME si se quiere otro navegador.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join, normalize } from 'node:path';
import { execSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { crc32, deflateRawSync } from 'node:zlib';
import { AHORA, respuestaOpenMeteo } from './fixtures/sinteticos.mjs';

function cargarPlaywright() {
  const require = createRequire(import.meta.url);
  for (const base of [process.cwd(), execSync('npm root -g').toString().trim()]) {
    try {
      return createRequire(join(base, 'x.js'))('playwright');
    } catch {
      /* siguiente */
    }
  }
  return require('playwright-core');
}

// Un KMZ como los de DJI Pilot 2: un ZIP con wpmz/waylines.wpml comprimido.
function kmz(nombre, texto) {
  const datos = Buffer.from(texto, 'utf8');
  const comp = deflateRawSync(datos);
  const n = Buffer.from(nombre);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(8, 8);
  local.writeUInt32LE(crc32(datos), 14); local.writeUInt32LE(comp.length, 18); local.writeUInt32LE(datos.length, 22); local.writeUInt16LE(n.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(8, 10);
  central.writeUInt32LE(crc32(datos), 16); central.writeUInt32LE(comp.length, 20); central.writeUInt32LE(datos.length, 24); central.writeUInt16LE(n.length, 28);
  const inicioCentral = 30 + n.length + comp.length;
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0); fin.writeUInt16LE(1, 8); fin.writeUInt16LE(1, 10); fin.writeUInt32LE(46 + n.length, 12); fin.writeUInt32LE(inicioCentral, 16);
  return Buffer.concat([local, n, comp, central, n, fin]);
}

const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const raiz = process.cwd();
const ahora = Date.now();
// 24 h antes de ahora: así el día de hoy sale entero a cualquier hora.
// 22 h antes de ahora: de 168 horas la app juzga 167 (la última no trae
// lluvia ni rachas), y así llegan siempre hasta la medianoche del sexto día,
// también a las 00:xx de Madrid (con 24 h faltaba un día justo a esa hora).
const inicio = Math.floor(ahora / 3600000) * 3600000 - 22 * 3600000;

function meteo() {
  const t = Array.from({ length: 168 }, (_, k) => inicio / 1000 + k * 3600);
  const f = (v) => t.map(() => v);
  return { elevation: 650, timezone: 'Europe/Madrid', hourly: { time: t, temperature_2m: f(18), dew_point_2m: f(8), precipitation_probability: f(5), precipitation: f(0), weather_code: f(1), cloud_cover: f(10), visibility: f(30000), wind_speed_10m: t.map((_, k) => (k % 24 < 12 ? 2 : 9)), wind_speed_80m: f(3), wind_speed_120m: t.map((_, k) => (k % 24 < 12 ? 3.5 : 12)), wind_speed_180m: f(4), wind_direction_10m: f(90), wind_direction_120m: f(95), wind_gusts_10m: f(4), shortwave_radiation: f(650), cloud_cover_low: t.map((_, k) => (k % 24 < 12 ? 80 : 5)), cloud_cover_mid: f(20), cloud_cover_high: f(70) } };
}
const gnss = { actualizado: new Date(ahora).toISOString(), satelites: Array.from({ length: 24 }, (_, k) => ({ nombre: `GPS-${k}`, constelacion: 'GPS', epoca: ahora, n: 2.00563, e: 0.005, i: 55, raan: (k % 6) * 60, argp: 0, M: Math.floor(k / 6) * 90 + (k % 6) * 15 })) };

let gnssVacio = false;
// Para probar una actualización: la misma app, servida con otro número de versión.
let versionServida = null;
const VERSION_REAL = JSON.parse(await readFile(join(raiz, 'package.json'), 'utf8')).version;
const srv = createServer(async (req, res) => {
  const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/+/, '');
  if (p === 'data/gnss.json') return res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(gnssVacio ? { satelites: [] } : gnss));
  try {
    // Como GitHub Pages: una carpeta sirve su index.html.
    const f = !p || p.endsWith('/') ? `${p}index.html` : p;
    let cuerpo = await readFile(join(raiz, f));
    const conVersion = versionServida && ['sw.js', 'sw-modulo.js', 'src/version.js'].includes(f);
    if (conVersion) cuerpo = cuerpo.toString().replaceAll(VERSION_REAL, versionServida);
    // Los 10 min de caché de GitHub Pages: parte de lo que hay que sortear.
    res.writeHead(200, { 'content-type': TIPOS[extname(f)] ?? 'application/octet-stream', ...(versionServida ? { 'cache-control': 'max-age=600' } : {}) }).end(cuerpo);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${srv.address().port}/`;

// Para que context.route también sirva las peticiones del instalador (aviso de ventana).
process.env.PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS = '1';
const { chromium } = cargarPlaywright();
const navegador = await chromium.launch(process.env.PLAYWRIGHT_CHROME ? { executablePath: process.env.PLAYWRIGHT_CHROME } : {});
// Los escenarios del viento (API ensemble): en GitHub sí hay red, y la real
// traería otras horas y otro viento. En cada contexto, si una prueba no los
// fabrica, no llegan (la app sigue sin ellos).
const nuevoContexto = navegador.newContext.bind(navegador);
const pedidasConjunto = [];
navegador.newContext = async (...a) => {
  const c = await nuevoContexto(...a);
  await c.route('https://ensemble-api.open-meteo.com/**', (r) => {
    pedidasConjunto.push(r.request().url());
    return r.abort();
  });
  // Los METAR, igual: si una prueba no los fabrica, no llegan.
  await c.route(/^https:\/\/(xaqslurfikonzbesmyru\.supabase\.co|mesonet\.agron\.iastate\.edu|api\.met\.no|aviationweather\.gov)\//, (r) => r.abort());
  return c;
};
const errores = [];
try {
  const ctx = await navegador.newContext({ timezoneId: 'Europe/Madrid', locale: 'es-ES', viewport: { width: 390, height: 844 }, serviceWorkers: 'block', colorScheme: process.env.ESQUEMA === 'oscuro' ? 'dark' : 'light' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errores.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errores.push(m.text()));
  // Nubes por niveles (terreno a 650 m): una capa densa entre 850 y 800 hPa.
  const nivelesNubes = () => {
    const t = meteo().hourly.time;
    const alturas = { 1000: 110, 975: 320, 950: 540, 925: 760, 900: 990, 850: 1460, 800: 1950, 700: 3010, 600: 4200, 500: 5570, 400: 7180, 300: 9160 };
    const hourly = { time: t };
    for (const [p, a] of Object.entries(alturas)) {
      hourly[`geopotential_height_${p}hPa`] = t.map(() => a);
      hourly[`cloud_cover_${p}hPa`] = t.map(() => (p === '850' || p === '800' ? 90 : p === '300' ? 40 : 0));
    }
    return { elevation: 650, hourly };
  };
  const pedidasMeteo = [];
  // Lo que dan los modelos del acuerdo: con el 10 % que suma la app
  // (SE_QUEDAN_CORTOS), sale el viento de la previsión principal.
  const vientoModelos = () => meteo().hourly.wind_speed_10m.map((v) => v / 1.1);
  await page.route('https://api.open-meteo.com/**', (r) => {
    const u = r.request().url();
    // El relieve: llano (la previsión de siempre, sin corregir).
    if (u.includes('/v1/elevation')) return r.fulfill({ json: { elevation: Array(17).fill(650) } });
    pedidasMeteo.push(u);
    if (u.includes('geopotential_height_')) return r.fulfill({ json: nivelesNubes() });
    // El mapa de nubes: varias coordenadas en una petición → una respuesta por punto.
    const lats = new URL(u).searchParams.get('latitude').split(',');
    // El mapa de «dónde volar»: el tiempo de cada punto; las celdas impares con viento fuerte.
    // Una traza o varios puntos de un trabajo (la previsión de 7 días de cada uno): calma en todos.
    if (lats.length > 1 && new URL(u).searchParams.get('forecast_days') === '7') return r.fulfill({ json: lats.map(() => meteo()) });
    if (lats.length > 1 && new URL(u).searchParams.get('hourly').includes('wind_speed_10m'))
      return r.fulfill({ json: lats.map((_, i) => {
        const m = meteo();
        if (i % 2) for (const k of ['wind_speed_10m', 'wind_speed_80m', 'wind_speed_120m', 'wind_speed_180m', 'wind_gusts_10m']) m.hourly[k] = m.hourly.time.map(() => 25);
        return m;
      }) });
    if (lats.length > 1) return r.fulfill({ json: lats.map((_, i) => ({ hourly: { time: meteo().hourly.time, cloud_cover_low: meteo().hourly.time.map(() => (i % 2 ? 90 : 10)), cloud_cover_mid: meteo().hourly.time.map(() => 30), cloud_cover_high: meteo().hourly.time.map(() => 60) } })) });
    return r.fulfill({ json: u.includes('models=') ? { hourly: { time: meteo().hourly.time, wind_speed_10m_gfs_seamless: vientoModelos(), wind_speed_10m_icon_seamless: vientoModelos() } } : meteo() });
  });
  // Los 40 escenarios de ICON: el mismo viento que la principal, salvo uno de
  // cada cuatro, a 30 m/s a partir de mañana (25 % de pasar el límite).
  const mananaMs = Date.now() + 30 * 3600000;
  const modelosConjunto = new Set();
  await page.route('https://ensemble-api.open-meteo.com/**', (r) => {
    modelosConjunto.add(new URL(r.request().url()).searchParams.get('models'));
    const m = meteo();
    const hourly = { time: m.hourly.time };
    for (let i = 0; i < 40; i++) {
      const suf = i ? `_member${String(i).padStart(2, '0')}` : '';
      hourly[`wind_speed_10m${suf}`] = m.hourly.wind_speed_10m.map((v, k) => (i % 4 === 3 && m.hourly.time[k] * 1000 > mananaMs ? 30 : v));
      hourly[`wind_gusts_10m${suf}`] = m.hourly.wind_gusts_10m;
    }
    if (r.request().url().includes('weathernext3')) hourly.wind_speed_10m = vientoModelos();
    return r.fulfill({ json: { hourly } });
  });
  // ENAIRE: la respuesta real de Getafe (capa aeronáutica), con un <script> metido en un nombre.
  const zonaAero = JSON.parse(await readFile(join(raiz, 'pruebas/fixtures/enaire-getafe-aero.json'), 'utf8'));
  zonaAero.features[0].attributes.name = 'MADRID/Getafe<script>';
  // Las formas para el mapa: las reales alrededor de Getafe, con HTML metido en un nombre.
  const formasAero = JSON.parse(await readFile(join(raiz, 'pruebas/fixtures/enaire-getafe-formas.json'), 'utf8'));
  formasAero.features.find((f) => f.attributes.identifier === 'LEMD_CT').attributes.name = 'CTR MADRID<img src=x onerror="window.__xss=2">';
  const capasPedidas = [];
  const enaireUrls = [];
  const formasPedidas = [];
  const enaireMapa = { urbanaCaida: false, lento: false };
  await page.route('https://servais.enaire.es/**', (r) => {
    const u = r.request().url();
    if (u.includes('esriGeometryEnvelope')) {
      formasPedidas.push(u);
      if (enaireMapa.urbanaCaida && /FeatureServer\/3\//.test(u)) return r.fulfill({ status: 500, body: '' });
      if (enaireMapa.lento) return new Promise((ok) => setTimeout(ok, 1500)).then(() => r.fulfill({ json: /FeatureServer\/2\/query/.test(u) ? formasAero : { features: [] } }));
      return r.fulfill({ json: /FeatureServer\/2\/query/.test(u) ? formasAero : { features: [] } });
    }
    enaireUrls.push(u);
    capasPedidas.push(u.match(/FeatureServer\/(\d+)\//)?.[1]);
    return r.fulfill({ json: /FeatureServer\/2\/query/.test(u) ? zonaAero : { features: [] } });
  });
  await page.route('https://geocoding-api.open-meteo.com/**', (r) => r.fulfill({ json: { results: [{ name: 'Getafe<img src=x onerror="window.__xss=1">', admin1: 'Madrid', country: 'España', latitude: 40.3057, longitude: -3.7329 }] } }));
  await page.route('https://services.swpc.noaa.gov/**', (r) => r.fulfill({ json: [['time_tag', 'kp', 'observed'], ...Array.from({ length: 40 }, (_, k) => [new Date(inicio + k * 3 * 3600000).toISOString().slice(0, 19).replace('T', ' '), '2.00', 'predicted'])] }));

  // Ubicación denegada tal como la da Android (código 1). Chromium sin
  // permiso se queda esperando en vez de fallar, por eso se simula.
  await page.addInitScript(() => {
    navigator.geolocation.getCurrentPosition = (_ok, mal) => setTimeout(() => mal({ code: 1, message: 'User denied Geolocation' }), 10);
  });
  await page.goto(url);
  await page.getByText('¿Dónde vas a volar?').waitFor();

  // Ubicación denegada: el aviso dice dónde dar el permiso (no «busca a mano» a secas).
  await page.getByRole('button', { name: 'Usar mi ubicación' }).first().click();
  await page.locator('#aviso').filter({ hasText: 'Permisos → Ubicación → Permitir' }).waitFor();
  await page.getByRole('button', { name: 'Buscar lugar' }).click();
  await page.fill('#txt-buscar', 'Getafe');
  await page.press('#txt-buscar', 'Enter');
  await page.locator('[data-res="0"]').click();
  await page.locator('#ahora .grande').filter({ hasText: /volar|precaución|No vueles/ }).waitFor();
  assert.equal(await page.evaluate(() => window.__xss), undefined, 'XSS: el nombre del lugar se ejecutó');
  assert.match(await page.textContent('#nombre-lugar'), /Getafe<img/);
  // Los datos simulados empiezan 24 h antes de ahora (no a medianoche como los
  // reales), así que según la hora y el horario de verano caen en 7 u 8 días.
  const dias = await page.locator('#dias .dia').count();
  assert.ok(dias >= 7 && dias <= 8, `días: ${dias}`);
  // Como UAV Forecast: hoy empieza en la hora en curso; mañana trae sus 24 horas.
  assert.ok(await page.locator('#horas tr.hora').count() >= 1, 'horas de hoy');
  assert.match(await page.locator('#horas tr.hora').first().getAttribute('class'), /\bactual\b/, 'hoy empieza en la hora actual');
  const sats = await page.textContent('#ahora [data-factor="satelites"] .c-valor');
  assert.match(sats, /^\d+$/, `satélites: ${sats}`);
  assert.equal(await page.textContent('#ahora [data-factor="kp"] .c-valor'), '2.0');
  assert.equal(await page.textContent('#ahora [data-factor="escenarios"] .c-valor'), '0 %', 'los escenarios, a la altura de vuelo');
  assert.deepEqual([...modelosConjunto].sort(), ['ecmwf_ifs025', 'google_weathernext2_ensemble', 'google_weathernext3_ensemble_mean', 'icon_seamless'], 'cada conjunto en su petición');
  assert.ok(await page.locator('#ahora .cartel').isVisible(), 'cartel del veredicto');
  // Accesibilidad (lo que encontró axe-core): un h1 para orientarse, la barra
  // de pestañas como zona de navegación y el aria-checked solo en los botones del modo.
  assert.equal(await page.locator('h1').count(), 1);
  assert.equal(await page.locator('nav[aria-label="Secciones"] > [role="tablist"] [role="tab"]:visible').count(), 4, 'en dron, cuatro pestañas');
  assert.deepEqual(await page.locator('[aria-checked]').evaluateAll((xs) => xs.map((x) => x.dataset.modo)), ['recreativo', 'profesional']);
  assert.match(await page.textContent('#ahora .ventana-hoy strong'), /^Ninguna en [78] días$/, 'sin nada volable en la semana, lo dice');
  // Y cada día sin ventana dice por qué, en una palabra (también al lector de pantalla).
  assert.match(await page.textContent('#dias .dia:nth-child(2) .d-motivo'), /^[A-ZÑÁÉÍÓÚ][a-zñáéíóú ]+$/);
  assert.match(await page.locator('#dias .dia').nth(1).getAttribute('aria-label'), /sin ventana por [a-zñáéíóú ]+$/);
  // Icono de día o de noche según la hora a la que corra la prueba.
  assert.match(await page.textContent('#ahora .cartel .cielo'), /^(🌤️|🌙) Poco nuboso · 18 °C$/, 'el cielo, como en UAV Forecast');
  // La semana de un vistazo: cada día con una raya por hora de su color.
  assert.ok((await page.locator('#dias .dia').nth(1).locator('.d-barra i').count()) >= 23, 'barra de horas de mañana');
  assert.ok((await page.locator('#dias .dia').nth(1).locator('.d-barra i.ok, .d-barra i.precaucion, .d-barra i.no').count()) >= 23, 'cada raya con su estado');
  // Zonas UAS: resumen a tu altura (120 m), una ficha por zona y lo que no te afecta aparte.
  await page.locator('#zonas .zonas-resumen.precaucion').waitFor();
  assert.deepEqual([...new Set(capasPedidas)].sort(), ['0', '2', '3'], 'solo las capas que existen');
  assert.equal(await page.textContent('#zonas .zonas-titulo'), 'Necesitas autorización a 120 m');
  assert.match(await page.textContent('#zonas .zonas-resumen'), /5 zonas te afectan\./);
  assert.equal(await page.locator('#zonas > .lista-zonas > .zona').count(), 5);
  assert.equal(await page.locator('#zonas .zonas-otras .zona').count(), 1, 'la TMA empieza a 305 m: aparte');
  const zonasTexto = await page.textContent('#zonas');
  assert.match(zonasTexto, /MADRID\/Getafe/, 'el nombre, en texto');
  assert.doesNotMatch(zonasTexto, /<script>/, 'sin la etiqueta que traía');
  assert.equal(await page.locator('#zonas script').count(), 0);
  assert.doesNotMatch(zonasTexto, /<elem>|<font|<p>|&lt;/, 'el HTML de ENAIRE no se ve');
  assert.match(zonasTexto, /Desde 60 m hasta 305 m sobre el suelo/);
  assert.match(zonasTexto, /NO permitido el vuelo a drones excepto coordinación con el Aeródromo\./);
  assert.equal(await page.locator('#zonas .zona-destacado').filter({ hasText: 'altura máxima de 60m' }).count(), 1, 'la frase que repiten el CTR y la ATZ, una vez');
  // Las zonas, plegadas: a la vista lo que piden y su altura; al tocar una, lo que dice ENAIRE.
  assert.equal(await page.locator('#zonas .zona details[open]').count(), 0, 'todas plegadas al empezar');
  const destacadoZona = page.locator('#zonas .zona-destacado').first();
  assert.equal(await destacadoZona.isVisible(), false);
  await page.locator('#zonas .zona summary').first().click();
  assert.equal(await destacadoZona.isVisible(), true, 'al tocarla se ve lo que dice ENAIRE');
  // Un repintado (tocar una hora de la tabla) no la vuelve a plegar. La primera
  // fila: a las 23:xx de Madrid, hoy solo tiene una.
  await page.locator('#horas tr.hora').first().locator('td').nth(2).click();
  await page.locator('#horas .fila-detalle').waitFor();
  assert.equal(await page.locator('#zonas .zona details[open]').count(), 1, 'la zona abierta sigue abierta al repintar');
  await page.locator('#horas tr.hora').first().locator('td').nth(2).click();
  await page.locator('#zonas .zona summary').first().click();
  assert.equal(await page.locator('#zonas .zona details[open]').count(), 0);
  // Lo de más uso primero: los días y la tabla de horas, antes que las zonas.
  assert.ok(await page.evaluate(() => document.querySelector('#horas').compareDocumentPosition(document.querySelector('#zonas')) & Node.DOCUMENT_POSITION_FOLLOWING), 'las zonas, después de la tabla de horas');
  // En el cartel, lo que no está en verde primero; lo verde, plegado con su cuenta.
  const estados = await page.locator('#ahora > ul.condiciones > li.condicion, #ahora ul.condiciones:not(details ul) > li.condicion').evaluateAll((ls) => ls.map((l) => l.classList[1]));
  assert.ok(estados.length > 0 && estados.every((e) => e === 'no' || e === 'precaucion'), `fuera del pliegue solo rojo y ámbar: ${estados}`);
  const pliegue = page.locator('#ahora details.condiciones-verdes');
  if (await pliegue.count()) {
    assert.equal(await pliegue.getAttribute('open'), null, 'plegado al empezar');
    assert.match(await pliegue.locator('summary').textContent(), /^(\d+ condiciones más, en verde( o sin dato)?|Todas en verde( o sin dato)? \(\d+\))$/);
  }
  assert.equal(await page.locator('#zonas a[href="mailto:seguridad_operacional_MCV@aena.es"]').count(), 1);
  assert.equal(await page.locator('#zonas a[href="tel:+34913210900"]').count(), 1);
  assert.equal(await page.locator('#zonas a[href="https://planea.enaire.es/nsf/login"]').first().getAttribute('rel'), 'noopener noreferrer');
  assert.equal(await page.textContent('#ahora .zonas-fila a'), 'Autorización (5) ›', 'resumen en el cartel');
  assert.equal(await page.locator('#ahora .zonas-fila a').getAttribute('href'), '#zonas');
  // A 30 m solo te afectan las dos que empiezan en el suelo.
  await page.selectOption('#sel-altitud', '30');
  assert.match(await page.textContent('#zonas .zonas-resumen'), /2 zonas te afectan\./);
  assert.equal(await page.locator('#zonas .zonas-otras .zona').count(), 4);
  await page.selectOption('#sel-altitud', '120');

  // Compartir: el menú del móvil con lugar, dron y ventanas.
  await page.evaluate(() => {
    navigator.share = async (d) => {
      window.__compartido = d;
    };
  });
  await page.locator('[data-accion="compartir"]').click();
  const compartido = await page.evaluate(() => window.__compartido);
  assert.match(compartido.title, /^Drone Forecast · Getafe/);
  assert.match(compartido.text, /^🚁 Getafe<img[^\n]* · DJI Mini 5 Pro a 120 m\nAhora \(\d\d:00\): [^\n]+\nViento \d+ km\/h, rachas \d+ km\/h\nMejor ventana hoy: [^\n]+\nMañana: [^\n]+\n(Sin ventana en los próximos [78] días\n)?http:\/\/127\.0\.0\.1:\d+\/$/);

  // La primera vez no había instalador: su llegada no es una «versión nueva».
  await page.evaluate(() => navigator.serviceWorker.dispatchEvent(new Event('controllerchange')));
  assert.ok(await page.locator('#actualizar').isHidden(), 'sin instalador previo no hay aviso de versión nueva');

  // Selector de dron: agrupado por marca, con toda la gama de DJI (también la anterior); Mini 5 Pro por defecto.
  assert.equal(await page.inputValue('#sel-dron'), 'mini5pro');
  const marcas = await page.locator('#sel-dron optgroup').evaluateAll((g) => g.map((x) => x.label));
  assert.deepEqual(marcas, ['DJI', 'DJI (anteriores)', 'DJI Enterprise', 'DJI Agras y FlyCart', 'Autel', 'Skydio', 'Parrot']);
  assert.equal(await page.locator('#sel-dron optgroup[label="DJI (anteriores)"] option[value="mini4pro"]').count(), 1, 'los DJI anteriores, en su grupo');

  // Modo profesional: aparece misión y checklist; termografía FV mira la irradiancia.
  assert.ok(await page.locator('#campo-mision').isHidden());
  await page.getByRole('radio', { name: 'Profesional' }).click();
  assert.ok(await page.locator('#campo-mision').isVisible());
  assert.ok(await page.locator('#checklist').isVisible());
  await page.selectOption('#sel-mision', 'termografia_fv');
  // En profesional son tres selectores: a 360 px bajan de línea en vez de salirse.
  await page.setViewportSize({ width: 360, height: 844 });
  assert.ok(
    await page.evaluate(() => {
      const t = document.querySelector('.selectores').getBoundingClientRect();
      return [...document.querySelectorAll('.selectores select')].every((x) => x.getBoundingClientRect().right <= t.right + 1);
    }),
    'los selectores caben a 360 px',
  );
  await page.setViewportSize({ width: 390, height: 844 });
  // Informe para el cliente: se rellena y se manda a imprimir.
  await page.evaluate(() => {
    window.__impreso = 0;
    window.print = () => window.__impreso++;
  });
  await page.locator('[data-accion="informe"]').click();
  assert.equal(await page.evaluate(() => window.__impreso), 1);
  const informe = await page.textContent('#informe');
  assert.match(informe, /Condiciones de vuelo[^]*Termografía fotovoltaica[^]*DJI Mini 5 Pro[^]*CTR MADRID: requiere autorización, desde 60 m hasta 305 m sobre el suelo/);
  assert.match(informe, /Irradiancia/);
  assert.equal(await page.locator('#informe').isVisible(), false, 'en pantalla no se ve');
  await page.locator('#ahora .condicion').filter({ hasText: 'Irradiancia' }).waitFor({ state: 'attached' });
  // Los paneles de la planta: solo con termografía FV, se guardan y cambian la irradiancia.
  assert.equal(await page.locator('#campo-panel-inclinacion').getAttribute('hidden'), null, 'inclinación visible en termografía FV');
  assert.equal(await page.inputValue('#aj-panel-inclinacion'), '30');
  assert.equal(await page.inputValue('#aj-panel-orientacion'), '180');
  // Ajustes está en otra pestaña: se cambia el valor y se lanza el «change», como en el móvil.
  await page.evaluate(() => {
    for (const [sel, v] of [['#aj-panel-inclinacion', '25'], ['#aj-panel-orientacion', '225']]) {
      const el = document.querySelector(sel);
      el.value = v;
      el.dispatchEvent(new Event('change'));
    }
  });
  await page.locator('#ahora .condicion').filter({ hasText: 'Irradiancia' }).waitFor({ state: 'attached' });
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('drone-forecast:ajustes')).panelOrientacion), 225);
  await page.locator('[data-check="0"]').check();
  assert.equal(await page.evaluate(() => document.activeElement?.dataset.check), '0', 'marcar no hace perder el foco');
  // Abrir una hora con el teclado: el foco se queda en su botón tras repintar.
  await page.locator('#horas tr.hora').first().locator('button').focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => document.activeElement?.closest('tr')?.matches('#horas tr.hora:first-of-type') && document.activeElement.getAttribute('aria-expanded')), 'true');
  await page.keyboard.press('Enter');
  await page.reload();
  assert.ok(await page.locator('[data-check="0"]').isChecked(), 'la checklist se guarda');
  assert.equal(await page.inputValue('#sel-mision'), 'termografia_fv', 'los ajustes se guardan');
  assert.equal(await page.inputValue('#aj-panel-inclinacion'), '25', 'la inclinación de los paneles se guarda');
  assert.equal(await page.inputValue('#aj-panel-orientacion'), '225');
  // Seguidor: la inclinación la pone el sol, así que no se pregunta.
  await page.evaluate(() => {
    const el = document.querySelector('#aj-panel-orientacion');
    el.value = 'seguidor';
    el.dispatchEvent(new Event('change'));
  });
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('drone-forecast:ajustes')).panelSeguidor), true);
  assert.notEqual(await page.locator('#campo-panel-inclinacion').getAttribute('hidden'), null, 'con seguidor no se pide inclinación');
  await page.reload();
  assert.equal(await page.inputValue('#aj-panel-orientacion'), 'seguidor', 'el seguidor se guarda');
  await page.evaluate(() => {
    const el = document.querySelector('#aj-panel-orientacion');
    el.value = '225';
    el.dispatchEvent(new Event('change'));
  });
  assert.equal(await page.locator('#campo-panel-inclinacion').getAttribute('hidden'), null, 'sin seguidor vuelve la inclinación');
  await page.getByRole('radio', { name: 'Recreativo' }).click();
  assert.ok(await page.locator('#checklist').isHidden());
  assert.notEqual(await page.locator('#campo-panel-inclinacion').getAttribute('hidden'), null, 'fuera de termografía FV no sale');

  // Tocar una fila (cualquier celda, no solo la hora) la abre con su perfil de viento y sus factores.
  await page.locator('#horas tr.hora').first().locator('td').nth(2).click();
  assert.ok((await page.locator('#horas .fila-detalle .condicion').count()) >= 10);
  assert.match(await page.textContent('#horas .fila-detalle .cielo'), /Poco nuboso · 18 °C/, 'el detalle dice el cielo');
  assert.match(await page.textContent('#horas .fila-detalle .luz-nubes'), /^Nubes: bajas \d+ % · medias 20 % · altas 70 %\. (Encapotado|Solo nubes altas)/, 'y qué nubes y qué luz');
  // La columna del cielo: un icono por hora con su nombre para el lector de pantalla.
  assert.match(await page.locator('#horas tr.hora').first().locator('[role="img"]').getAttribute('aria-label'), /^Poco nuboso$/);
  assert.equal(await page.locator('#horas tr.hora').first().locator('button').getAttribute('aria-expanded'), 'true');
  const perfil = page.locator('#horas .perfil-viento li');
  assert.equal(await perfil.count(), 4, '180, 120, 80 y 10 m');
  assert.match(await page.textContent('#horas .perfil-viento li.vuelo'), /120 m · vuelo/);
  assert.doesNotMatch(await page.textContent('#horas .perfil-viento'), /relieve/, 'en llano no se corrige');
  const barra = page.locator('#horas .perfil-viento li.vuelo meter');
  assert.equal(await barra.getAttribute('high'), '12.00', 'límite del Mini 5 Pro');
  assert.equal(await barra.getAttribute('low'), '8.40', '70% del límite');
  // Cambiar el margen en Ajustes mueve la barra igual que el semáforo.
  const margen = async (v) => page.evaluate((x) => {
    const i = document.querySelector('#aj-margen');
    i.value = x;
    i.dispatchEvent(new Event('change', { bubbles: true }));
  }, v);
  await margen('50');
  assert.equal(await page.locator('#horas .perfil-viento li.vuelo meter').getAttribute('low'), '6.00', 'sigue al margen');
  await margen('70');

  assert.match(await page.textContent('#fuentes'), /24 órbitas del despliegue/);

  // Diagnóstico: abre, trae lo importante y queda copiado (o seleccionado).
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: url.replace(/\/$/, '') });
  // Pestañas: el Diagnóstico vive en Ajustes; Previsión oculta mientras tanto.
  await page.locator('[data-vista="ajustes"]').click();
  assert.equal(await page.locator('#vista-prevision').isHidden(), true);
  assert.equal(await page.locator('[data-vista="ajustes"]').getAttribute('aria-selected'), 'true');
  // Novedades: la primera vez no hay aviso (no hay «antes»); la versión del
  // pie abre el historial entero, con lo más importante y cada versión.
  assert.equal(await page.locator('#aviso-novedades').isVisible(), false);
  const versionApp = JSON.parse(await readFile(join(raiz, 'package.json'), 'utf8')).version;
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('drone-forecast:version-vista'))), versionApp, 'se apunta la versión vista');
  await page.locator('#btn-novedades').click();
  await page.locator('#novedades-cuerpo details').first().waitFor();
  assert.match(await page.textContent('#novedades-cuerpo h3:first-child'), /^Lo más importante hasta ahora$/);
  assert.match(await page.textContent('#novedades-cuerpo'), /Todas las versiones \(\d+\)/);
  assert.match(await page.textContent('#novedades-cuerpo details[open] summary'), new RegExp(`^v${versionApp.replace(/\./g, '\\.')}\\d{2}-\\d{2}-\\d{4}$`), 'la última, abierta y con su fecha');
  assert.match(await page.textContent('#novedades-cuerpo details:last-of-type summary'), /^v0\.1\.0/);
  await page.locator('#dlg-novedades button[value="cerrar"]').click();
  // Tras una actualización (venía de la 0.40.0): un aviso, una sola vez, que
  // abre lo nuevo desde esa versión.
  await page.evaluate(() => localStorage.setItem('drone-forecast:version-vista', JSON.stringify('0.40.0')));
  await page.reload();
  await page.locator('#aviso-novedades').filter({ hasText: `Actualizada a la v${versionApp}.` }).waitFor();
  if (process.env.CAPTURA_NOVEDADES) await page.screenshot({ path: process.env.CAPTURA_NOVEDADES.replace('.png', '-aviso.png') });
  await page.locator('#aviso-novedades [data-accion="novedades"]').click();
  await page.locator('#novedades-cuerpo details').first().waitFor();
  assert.equal(await page.textContent('#novedades-cuerpo h3:first-child'), 'Desde tu última versión (v0.40.0)');
  if (process.env.CAPTURA_NOVEDADES) await page.locator('#dlg-novedades').screenshot({ path: process.env.CAPTURA_NOVEDADES });
  const nuevas = await page.locator('#novedades-cuerpo h3:first-child ~ details[open] summary').allTextContents();
  assert.ok(nuevas.some((t) => t.startsWith('v0.41.0')) && !nuevas.some((t) => t.startsWith('v0.40.0')), nuevas.join(' | '));
  await page.locator('#dlg-novedades button[value="cerrar"]').click();
  assert.equal(await page.locator('#aviso-novedades').isVisible(), false);
  await page.reload();
  await page.locator('#ahora .cartel').waitFor();
  assert.equal(await page.locator('#aviso-novedades').isVisible(), false, 'visto, no vuelve a salir');
  await page.locator('[data-vista="ajustes"]').click();
  // Privacidad y aviso legal: desde el pie y con el enlace directo …/#privacidad.
  await page.locator('[data-accion="privacidad"]').click();
  assert.match(await page.textContent('#dlg-privacidad'), /No hay cuentas[^]*Open-Meteo[^]*ENAIRE Drones/);
  await page.locator('#dlg-privacidad button[value="cerrar"]').click();
  // Copia de seguridad: exportar todo y volver a importarlo (lo de ahora se sustituye, preguntando antes).
  await page.evaluate(() => localStorage.setItem('drone-forecast:trabajos', JSON.stringify([{ id: 'tc', nombre: 'Copia <b>', lugar: { nombre: 'Getafe', lat: 40.3057, lon: -3.7329 }, tipo: 'general', desde: '2026-01-01', hasta: '2099-01-01', horaInicio: 9, horaFin: 14, jornadas: 1, horasJornada: 2, fraccionable: false, ajustes: {}, planes: [] }])));
  const descargaCopia = page.waitForEvent('download');
  await page.locator('[data-accion="exportar-copia"]').click();
  const copia = await descargaCopia;
  assert.match(copia.suggestedFilename(), /^drone-forecast-copia-\d{4}-\d\d-\d\d\.json$/);
  const textoCopia = await readFile(await copia.path(), 'utf8');
  const jCopia = JSON.parse(textoCopia);
  assert.equal(jCopia.app, 'drone-forecast-copia');
  assert.deepEqual(jCopia.datos.trabajos.map((t) => t.nombre), ['Copia <b>']);
  assert.equal(jCopia.datos.lugar.nombre, 'Getafe<img src=x onerror="window.__xss=1">');
  assert.match(await page.textContent('#estado-copia'), /^Copia descargada/);
  // Se borra todo y se importa la copia: primero se cancela, luego se acepta.
  await page.evaluate(() => {
    localStorage.removeItem('drone-forecast:trabajos');
    localStorage.setItem('drone-forecast:favoritos', '[]');
  });
  page.once('dialog', (d) => d.dismiss());
  await page.setInputFiles('#fichero-copia', { name: 'copia.json', mimeType: 'application/json', buffer: Buffer.from(textoCopia) });
  await page.locator('#estado-copia').filter({ hasText: 'No se ha importado nada.' }).waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem('drone-forecast:trabajos')), null);
  let preguntaCopia = '';
  page.once('dialog', (d) => ((preguntaCopia = d.message()), d.accept()));
  await page.setInputFiles('#fichero-copia', { name: 'copia.json', mimeType: 'application/json', buffer: Buffer.from(textoCopia) });
  await page.waitForEvent('load');
  assert.match(preguntaCopia, /^¿Cambiar todo lo de este móvil por la copia del \d{4}-\d\d-\d\d\? Trae \d+ favoritos?, \d+ vuelos? en el diario, \d+ vuelos? planificados?, 1 trabajo\./);
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('drone-forecast:trabajos')).map((t) => t.nombre)), ['Copia <b>']);
  assert.equal(await page.evaluate(() => window.__xss), undefined);
  // Un fichero que no es una copia: lo dice y no toca nada.
  await page.locator('[data-vista="ajustes"]').click();
  await page.setInputFiles('#fichero-copia', { name: 'foto.json', mimeType: 'application/json', buffer: Buffer.from('{"hola":1}') });
  await page.locator('#estado-copia').filter({ hasText: 'No se pudo importar «foto.json»: El fichero no es una copia de Drone Forecast.' }).waitFor();
  await page.evaluate(() => localStorage.removeItem('drone-forecast:trabajos'));
  // Instalar: sin invitación del navegador la tarjeta no sale; con ella, el
  // botón lanza la ventana de instalación del navegador.
  assert.ok(await page.locator('#instalar').isHidden(), 'sin invitación, nada que instalar');
  await page.evaluate(() => {
    const e = new Event('beforeinstallprompt', { cancelable: true });
    e.prompt = async () => {
      window.__instalar = (window.__instalar ?? 0) + 1;
    };
    e.userChoice = Promise.resolve({ outcome: 'accepted' });
    window.dispatchEvent(e);
    window.__cancelada = e.defaultPrevented;
  });
  assert.equal(await page.evaluate(() => window.__cancelada), true, 'se guarda para el botón (no sale la barra del navegador)');
  await page.locator('#btn-instalar').click();
  await page.locator('#estado-instalar').filter({ hasText: 'Instalando' }).waitFor();
  assert.equal(await page.evaluate(() => window.__instalar), 1);
  assert.ok(await page.locator('#btn-instalar').isHidden(), 'la invitación solo sirve una vez');

  // Aviso de ventana: Chromium tiene Periodic Background Sync, así que la
  // tarjeta sale; sin permiso de notificaciones no se queda activado.
  assert.ok(await page.locator('#avisos').isVisible(), 'tarjeta del aviso de ventana');
  await page.evaluate(() => {
    Notification.requestPermission = async () => 'denied';
  });
  await page.locator('#aj-aviso').click();
  await page.locator('#estado-aviso').filter({ hasText: 'Sin permiso de notificaciones' }).waitFor();
  assert.equal(await page.locator('#aj-aviso').isChecked(), false, 'sin permiso no se queda activado');
  // Pantalla «al sol»: se aplica, se guarda y no hace que nada se salga a lo ancho.
  assert.equal(await page.inputValue('#aj-pantalla'), 'auto');
  await page.selectOption('#aj-pantalla', 'sol');
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'sol');
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(255, 255, 255)');
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize), '18px', 'letra un poco más grande');
  await page.reload();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'sol', 'se guarda');
  await page.setViewportSize({ width: 360, height: 800 });
  for (const v of ['prevision', 'trabajos', 'ajustes']) {
    await page.locator(`[data-vista="${v}"]`).click();
    const fuera = await page.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => e.getClientRects().length && e.getBoundingClientRect().right > document.documentElement.clientWidth + 1).slice(0, 5).map((e) => `${e.tagName}.${e.className}#${e.id} «${(e.textContent || '').trim().slice(0, 30)}»`));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), `al sol, nada se sale a 360 px (${v}): ${fuera.join(' | ')}`);
  }
  if (process.env.CAPTURA_SOL) {
    await page.locator('[data-vista="prevision"]').click();
    await page.screenshot({ path: process.env.CAPTURA_SOL });
    await page.locator('[data-vista="ajustes"]').click();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.selectOption('#aj-pantalla', 'auto');
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), undefined);
  // Mis drones: se añaden desde el desplegable (por marcas) y salen como etiquetas; el elegido no se repite en el cartel.
  assert.match(await page.textContent('#lista-mis-drones'), /Aún no has añadido ninguno/);
  assert.ok((await page.locator('#mi-dron-nuevo optgroup').count()) >= 5, 'agrupado por marcas');
  await page.selectOption('#mi-dron-nuevo', 'neo');
  await page.selectOption('#mi-dron-nuevo', 'mini5pro');
  assert.deepEqual(await page.locator('#lista-mis-drones .mi-dron span').allTextContents(), ['DJI Neo', 'DJI Mini 5 Pro']);
  assert.equal(await page.locator('#mi-dron-nuevo option[value="neo"]').count(), 0, 'el que ya tienes no se ofrece otra vez');
  assert.equal(await page.inputValue('#mi-dron-nuevo'), '', 'el desplegable vuelve a «Añadir un dron…»');
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('drone-forecast:ajustes')).misDrones), ['neo', 'mini5pro'], 'se guarda');
  const otros = page.locator('#ahora .otros-drones li');
  assert.equal(await otros.count(), 1, 'solo el Neo: el Mini 5 Pro es el que ya está elegido');
  assert.match(await otros.first().textContent(), /(Volar|Ojo|No)\s+DJI Neo/);
  // Y en la vista de días, su ventana de cada día; tocar uno abre ese día.
  await page.locator('[data-vista="prevision"]').click();
  assert.ok(await page.locator('#dias-drones').isVisible());
  assert.equal(await page.locator('#dias-drones li').count(), 1);
  assert.match(await page.textContent('#dias-drones li strong'), /^DJI Neo$/);
  if (process.env.CAPTURA_DRONES) await page.locator('#dias-drones').screenshot({ path: process.env.CAPTURA_DRONES });
  const chipsNeo = page.locator('#dias-drones .chip');
  assert.equal(await chipsNeo.count(), await page.locator('#dias .dia').count(), 'un día por cada día de la previsión');
  assert.match(await chipsNeo.nth(1).textContent(), /^Mañ\. (\d\d–\d\d h|—)$/);
  await chipsNeo.nth(2).click();
  assert.equal(await page.locator('#dias .dia').nth(2).getAttribute('aria-pressed'), 'true', 'el día tocado se abre');
  await page.locator('#dias .dia').first().click();
  await page.locator('[data-vista="ajustes"]').click();
  await page.locator('[data-quitar-dron="neo"]').click();
  assert.deepEqual(await page.locator('#lista-mis-drones .mi-dron span').allTextContents(), ['DJI Mini 5 Pro']);
  assert.equal(await page.locator('#dias-drones').isVisible(), false, 'sin otros drones, no sale la tarjeta');
  assert.equal(await page.locator('#ahora .otros-drones').count(), 0, 'sin otros drones, no sale');
  await page.getByRole('button', { name: 'Diagnóstico' }).click();
  const diag = await page.inputValue('#txt-diagnostico');
  assert.match(diag, /^Drone Forecast v\d+\.\d+\.\d+/);
  assert.match(diag, /Lugar: Getafe/);
  assert.match(diag, /Órbitas: 24 \(despliegue\)/);
  assert.match(diag, /Ahora \d\d:\d\d → /);
  assert.match(diag, /ENAIRE: dentro · 6 zonas \(MADRID\/Getafe, ATZ MADRID\/GETAFE, /);
  assert.match(diag, /Aviso de ventana: apagado/);
  await page.locator('#estado-diagnostico').filter({ hasText: /Copiado|Copiar/ }).waitFor();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), diag, 'el portapapeles tiene el informe');
  await page.locator('#dlg-diagnostico button[value="cerrar"]').click();
  await page.locator('[data-vista="prevision"]').click();

  // Nada ensancha la página ni a 320 px, y la tabla de horas cabe entera sin
  // deslizarla de lado en un móvil de 360 px (por debajo, se desliza en su marco).
  for (const ancho of [390, 360, 320]) {
    await page.setViewportSize({ width: ancho, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `sin desbordamiento horizontal a ${ancho} px`);
    if (ancho >= 360)
      assert.ok(await page.evaluate(() => { const t = document.querySelector('#horas .tabla-horas-marco'); return t.scrollWidth <= t.clientWidth; }), `la tabla de horas cabe a ${ancho} px`);
    // Todos los días a la vista sin deslizar (en algunos móviles las tiras no se deslizan).
    assert.ok(
      await page.evaluate(() => {
        const t = document.querySelector('#dias').getBoundingClientRect();
        return [...document.querySelectorAll('#dias .dia')].every((d) => {
          const r = d.getBoundingClientRect();
          return r.left >= t.left - 1 && r.right <= t.right + 1 && r.width > 0;
        });
      }),
      `todos los días caben a ${ancho} px`,
    );
    if (ancho >= 360)
      assert.ok(await page.evaluate(() => [...document.querySelectorAll('#dias .dia .d-ventana, #dias .dia .d-nombre')].every((x) => x.scrollWidth <= x.clientWidth + 1)), `el texto de los días no se corta a ${ancho} px`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  // Mañana trae el día entero.
  await page.locator('#dias .dia').nth(1).click();
  // En el móvil, los días van justo debajo del veredicto.
  assert.equal(await page.evaluate(() => document.querySelector('#ahora').nextElementSibling.id), 'dias');
  // La noche, en una línea por tramo hasta que se pide.
  assert.ok(await page.locator('#horas tr.hora').count() < 20, 'la noche, plegada');
  assert.match(await page.locator('#horas .fila-noche').first().textContent(), /^Noche, 00:00–0\d:00 · ver$/);
  await page.locator('#horas [data-accion="ver-noche"]').first().click();
  assert.equal(await page.locator('#horas .fila-noche').count(), 0);
  assert.ok(await page.locator('#horas tr.hora').count() >= 23, 'horas de mañana');
  // Cambiar de día deslizando el dedo (detectado por la app, no por el
  // desplazamiento del navegador) o con las flechas ‹ ›.
  const deslizar = (sel, dx, dy = 0) =>
    page.evaluate(
      ({ sel, dx, dy }) => {
        const el = document.querySelector(sel);
        const r = el.getBoundingClientRect();
        const x = r.left + r.width / 2;
        const y = r.top + 40;
        const t = (cx, cy) => new Touch({ identifier: 1, target: el, clientX: cx, clientY: cy });
        el.dispatchEvent(new TouchEvent('touchstart', { touches: [t(x, y)], changedTouches: [t(x, y)], bubbles: true }));
        el.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [t(x + dx, y + dy)], bubbles: true }));
      },
      { sel, dx, dy },
    );
  const diaActivo = () => page.evaluate(() => [...document.querySelectorAll('#dias .dia')].findIndex((d) => d.classList.contains('activo')));
  assert.equal(await page.textContent('#horas .dia-tabla'), 'Mañana');
  await deslizar('#horas', -120);
  assert.equal(await diaActivo(), 2, 'dedo a la izquierda: día siguiente');
  assert.equal(await page.textContent('#horas .dia-tabla'), await page.locator('#dias .dia').nth(2).locator('.d-nombre').textContent());
  await deslizar('#horas', -100, 90);
  assert.equal(await diaActivo(), 2, 'en diagonal (bajando por la página) no cambia');
  await deslizar('#dias', 120);
  assert.equal(await diaActivo(), 1, 'sobre los días también, y a la derecha vuelve');
  await page.locator('#horas [data-dia-paso="-1"]').click();
  assert.equal(await diaActivo(), 0);
  assert.ok(await page.locator('#horas [data-dia-paso="-1"]').isDisabled(), 'en hoy no hay anterior');
  await deslizar('#horas', 120);
  assert.equal(await diaActivo(), 0, 'antes de hoy no hay nada');
  await page.locator('#horas [data-dia-paso="1"]').click();
  assert.equal(await diaActivo(), 1);

  // Nubes por altura: se piden al abrir la sección, una sola vez, y dicen las capas y si tu altura cae dentro.
  assert.equal(pedidasMeteo.filter((u) => u.includes('geopotential_height_')).length, 0, 'no se piden hasta abrirlo');
  await page.locator('#horas details.mas-altura summary').click();
  await page.locator('#horas .mas-altura rect.nube-altura').first().waitFor();
  assert.ok((await page.locator('#horas .mas-altura rect.nube-altura').count()) > 10);
  assert.equal(await page.locator('#horas .mas-altura line.vuelo').count(), 1, 'tu altura marcada');
  if (process.env.CAPTURA_ALTURA) await page.locator('#horas .mas-altura').screenshot({ path: process.env.CAPTURA_ALTURA });
  assert.match(await page.textContent('#horas .capas-hora'), /^\d\d:00: Capa densa de \d+ m a [\d,]+ km · capa dispersa de/);
  await page.locator('#horas [data-dia-paso="1"]').click();
  await page.locator('#horas .mas-altura rect.nube-altura').first().waitFor();
  await page.locator('#horas [data-dia-paso="-1"]').click();
  assert.equal(pedidasMeteo.filter((u) => u.includes('geopotential_height_')).length, 1, 'abierta sigue abierta y no se vuelve a pedir');
  // Nubes del día por capas (como el mapa de Windy) y el enlace a Windy en el punto.
  const filasNubes = await page.locator('#horas .nubes-dia .nd-celdas').count();
  assert.equal(filasNubes, 3, 'tres capas');
  const celdasNubes = await page.locator('#horas .nubes-dia .nd-celdas').first().locator('i').count();
  assert.ok(celdasNubes >= 1 && celdasNubes <= 25, 'una celda por hora');
  // Altas al 70 % → nd-7; bajas al 80 % por la mañana y 5 % por la tarde (nd-8 y nd-1, el 5 % redondea a 1).
  assert.deepEqual([...new Set(await page.locator('#horas .nubes-dia .nd-celdas').first().locator('i').evaluateAll((is) => is.map((i) => i.className)))], ['nd-7']);
  assert.equal(await page.locator('#horas .nubes-dia .nd-capa').first().evaluate((e) => getComputedStyle(e).fontWeight), '500', 'texto normal, no negrita');
  assert.match(await page.locator('#horas .nubes-dia .nd-rejilla').getAttribute('aria-label'), /^Nubes a lo largo del día: altas hasta 70 %, medias hasta 20 %, bajas hasta \d+ %$/);
  assert.match(await page.locator('#horas .nubes-dia a').getAttribute('href'), /^https:\/\/www\.windy\.com\/\?clouds,40\.306,-3\.733,9$/);
  assert.equal(await page.locator('#horas .nubes-dia a').getAttribute('rel'), 'noopener noreferrer');
  if (process.env.CAPTURA_NUBES) await page.locator('#horas .nubes-dia').screenshot({ path: process.env.CAPTURA_NUBES });
  // Gráfica del día, plegada debajo de la tabla.
  assert.equal(await page.locator('#horas .grafica svg path.viento').count(), 1);
  assert.match(await page.locator('#horas .grafica path.viento').getAttribute('d'), /^M[\d.]+,[\d.]+ L/);
  assert.ok((await page.locator('#horas .grafica rect.franja').count()) >= 23);
  if (process.env.CAPTURA_GRAFICA) await page.locator('#horas .grafica').screenshot({ path: process.env.CAPTURA_GRAFICA });
  if (process.env.CAPTURA_HORAS) await page.locator('#horas .tabla-horas').screenshot({ path: process.env.CAPTURA_HORAS });

  // Vuelo planificado: mañana de 10 a 12, con nota; sale en su tarjeta y se borra.
  // Con 4 satélites de mínimo (la constelación de prueba es pequeña) hay horas
  // en verde, y así se prueban los huecos; al acabar se deja como estaba.
  const minSatsAntes = await page.inputValue('#aj-sats');
  await page.locator('[data-vista="ajustes"]').click();
  await page.fill('#aj-sats', '4');
  await page.locator('#aj-sats').dispatchEvent('change');
  await page.locator('[data-vista="prevision"]').click();
  assert.equal(await page.locator('#planes').isVisible(), false, 'sin planes no hay tarjeta');
  await page.locator('[data-accion="planificar"]').click();
  await page.locator('#dlg-plan').waitFor();
  assert.match(await page.textContent('#plan-lugar'), /^En Getafe<img[^]*a 120 m\.$/);
  // Los huecos de la semana para las horas pedidas: tocar uno elige su día y su hora.
  const hueco = page.locator('#plan-huecos [data-hueco]').last();
  if ((await page.locator('#plan-huecos [data-hueco]').count()) > 0) {
    assert.match(await page.textContent('#plan-huecos .nota'), /^(Con 2 h seguidas en verde:|Ningún día tiene 2 h seguidas en verde; en ámbar:)$/);
    const [ms, k] = [await hueco.getAttribute('data-hueco'), await hueco.getAttribute('data-hueco-dia')];
    await hueco.click();
    assert.equal(await page.inputValue('#plan-dia'), k);
    assert.equal(await page.inputValue('#plan-hora'), ms);
    assert.match(await page.locator('#plan-huecos .chip.activo').getAttribute('data-hueco'), new RegExp(`^${ms}$`), 'el hueco elegido se marca');
  } else assert.fail(`sin huecos con 4 satélites de mínimo: ${await page.textContent('#plan-huecos')}`);
  if (process.env.CAPTURA_HUECOS) await page.locator('#dlg-plan').screenshot({ path: process.env.CAPTURA_HUECOS });
  // Con 4 h seguidas cambian (o desaparecen) los huecos.
  await page.selectOption('#plan-horas', '4');
  assert.match(await page.textContent('#plan-huecos'), /4 h seguidas/);
  await page.selectOption('#plan-dia', '1');
  const horasManana = await page.locator('#plan-hora option').count();
  assert.ok(horasManana >= 23 && horasManana <= 25, `mañana tiene todas sus horas (${horasManana}; 23 o 25 el día del cambio de hora)`);
  await page.selectOption('#plan-hora', { label: '10:00' });
  await page.selectOption('#plan-horas', '2');
  assert.match(await page.textContent('#plan-previa'), /^Ahora mismo: (verde|ámbar|rojo)/);
  await page.fill('#plan-nota', 'Cliente <b>');
  if (process.env.CAPTURA_PLAN) await page.locator('#dlg-plan').screenshot({ path: process.env.CAPTURA_PLAN.replace('.png', '-dialogo.png') });
  await page.locator('#form-plan button[type="submit"]').click();
  await page.locator('#planes .plan').waitFor();
  assert.equal(await page.locator('#dlg-plan').isVisible(), false);
  const textoPlan = await page.textContent('#planes .plan');
  assert.match(textoPlan, /\d{1,2} \w+, 10:00–12:00[^]*Getafe<img[^]*«Cliente <b>»/, textoPlan);
  assert.match(await page.textContent('#planes .estado-plan'), /^(Verde|Ámbar|Rojo)/);
  assert.match(textoPlan, /· DJI Mini 5 Pro a 120 m ·/, 'el plan dice con qué dron y a qué altura se juzga');
  assert.equal(await page.evaluate(() => window.__xss), undefined);
  if (process.env.CAPTURA_PLAN) await page.locator('#planes').screenshot({ path: process.env.CAPTURA_PLAN });
  // Informe para el cliente del plan: sus dos horas, su peor hora y las zonas de su punto.
  await page.evaluate(() => {
    window.__impreso = 0;
    window.print = () => window.__impreso++;
  });
  await page.locator('[data-informe-plan]').click();
  await page.waitForFunction(() => window.__impreso === 1);
  const informePlan = await page.textContent('#informe');
  assert.match(informePlan, /^\s*Vuelo planificado\s*Getafe<img[^]*Vuelo\s*[^\s\d]+ \d{1,2} [^\s,]+, 10:00–12:00 · Cliente <b>[^]*Previsión de esas horas\s*(Verde|Ámbar|Rojo)/);
  assert.match(informePlan, /CTR MADRID: requiere autorización/);
  assert.match(informePlan, /Las horas del vuelo/);
  assert.equal(await page.locator('#informe .horas-informe').first().locator('tr').count(), 3, 'cabecera y las dos horas del plan');
  assert.match(informePlan, /Factores a las 1[01]:00 \(la peor hora del vuelo\)/);
  // Al calendario: sin «Compartir» de ficheros (Chrome de escritorio), se descarga el .ics.
  const descargaIcs = page.waitForEvent('download');
  await page.locator('[data-calendario-plan]').click();
  const ics = await descargaIcs;
  assert.match(ics.suggestedFilename(), /^vuelo-\d{4}-\d\d-\d\d\.ics$/);
  const textoIcs = (await readFile(await ics.path(), 'utf8')).replace(/\r\n /g, '');
  assert.match(textoIcs, /^BEGIN:VCALENDAR\r\n/);
  assert.match(textoIcs, /\r\nDTSTART:\d{8}T\d{6}Z\r\n/);
  assert.match(textoIcs, /\r\nSUMMARY:Vuelo con dron · Getafe<img src=x onerror="window\.__xss=1">\r\n/);
  assert.match(textoIcs, /\r\nDESCRIPTION:Cliente <b>\\nPrevisión al exportarlo: (verde|ámbar|rojo)/);
  // Un plan en otro sitio: su previsión se baja aparte y el informe pregunta a ENAIRE por SU punto.
  await page.evaluate(() => {
    const planes = JSON.parse(localStorage.getItem('drone-forecast:planes'));
    planes.push({ ...planes[0], id: `${planes[0].id}-segovia`, lugar: { nombre: 'Segovia', lat: 40.95, lon: -4.12 }, nota: '' });
    localStorage.setItem('drone-forecast:planes', JSON.stringify(planes));
  });
  await page.reload();
  await page.locator('#planes [data-informe-plan$="-segovia"]').waitFor();
  assert.equal(await page.locator('#planes .plan').count(), 2);
  await page.evaluate(() => {
    window.__impreso = 0;
    window.print = () => window.__impreso++;
  });
  await page.locator('#planes [data-informe-plan$="-segovia"]').click();
  await page.waitForFunction(() => window.__impreso === 1);
  assert.match(await page.textContent('#informe'), /^\s*Vuelo planificado\s*Segovia \(40\.95000, -4\.12000\)/);
  assert.ok(enaireUrls.some((u) => u.includes('geometry=-4.120000%2C40.950000')), 'ENAIRE preguntado por el punto del plan');
  await page.locator('#planes [data-borrar-plan$="-segovia"]').click();
  await page.locator('#planes .plan').first().waitFor();
  await page.locator('[data-borrar-plan]').click();
  assert.equal(await page.locator('#planes').isVisible(), false, 'borrado el único plan, la tarjeta se va');
  // Trabajos: un encargo de 2 jornadas de 1 h que se pueden partir, en todo
  // el día y con el permiso de hoy a dentro de 6 días. La app propone dos
  // días, los apunta como vuelos planificados, se edita y se borra.
  await page.locator('[data-vista="trabajos"]').click();
  assert.equal(await page.textContent('#lista-trabajos'), 'Aún no tienes trabajos.');
  assert.match(await page.textContent('#agenda-resumen'), /Añade tus trabajos/, 'sin trabajos, la agenda espera');
  assert.equal(await page.locator('#form-agenda').isVisible(), false);
  await page.locator('[data-accion="nuevo-trabajo"]').click();
  await page.locator('#dlg-trabajo').waitFor();
  assert.equal(await page.isDisabled('#trab-fraccionable'), true, 'con una jornada no hay nada que partir');
  assert.match(await page.textContent('#trab-dron'), /^Se juzga con DJI Mini 5 Pro a 120 m/);
  // El sitio se elige aquí mismo, sin pasar por el lugar de la previsión.
  assert.equal(await page.textContent('#trab-puntos'), 'Aún sin sitio.');
  const hoyTrab = await page.inputValue('#trab-desde');
  assert.match(hoyTrab, /^\d{4}-\d\d-\d\d$/, 'el permiso empieza hoy por defecto');
  await page.locator('#form-trabajo button[type="submit"]').click();
  assert.match(await page.textContent('#trab-error'), /nombre/, 'sin nombre no se guarda');
  await page.fill('#trab-nombre', 'Orto <i>parcela</i>');
  await page.locator('#form-trabajo button[type="submit"]').click();
  assert.match(await page.textContent('#trab-error'), /Falta el sitio/, 'sin sitio no se guarda');
  await page.fill('#trab-buscar', 'Getafe');
  await page.press('#trab-buscar', 'Enter');
  assert.equal(await page.locator('#dlg-trabajo').isVisible(), true, 'Intro busca, no envía el formulario');
  await page.locator('[data-trab-res="0"]').click();
  assert.equal(await page.textContent('#trab-puntos'), 'Punto: 40.30570, -3.73290.');
  assert.equal(await page.inputValue('#trab-nombre-zona'), 'Getafe<img src=x onerror="window.__xss=1">');
  assert.equal(await page.locator('#trab-mapa .ruta-punto').count(), 1);
  if (process.env.CAPTURA_TRABAJOS) await page.locator('#dlg-trabajo').screenshot({ path: process.env.CAPTURA_TRABAJOS.replace('.png', '-punto.png') });
  await page.fill('#trab-hasta', '2020-01-01');
  await page.locator('#form-trabajo button[type="submit"]').click();
  assert.match(await page.textContent('#trab-error'), /antes de empezar/);
  await page.fill('#trab-hasta', await page.evaluate((d) => new Date(Date.parse(`${d}T12:00:00Z`) + 6 * 86400000).toISOString().slice(0, 10), hoyTrab));
  assert.equal(await page.textContent('#trab-error'), '', 'al corregir, el error se va');
  // Nada del diálogo se sale por la derecha (las fechas lo hacían).
  assert.ok(await page.evaluate(() => { const d = document.querySelector('#dlg-trabajo').getBoundingClientRect(); return [...document.querySelectorAll('#dlg-trabajo input, #dlg-trabajo select')].every((x) => x.getBoundingClientRect().right <= d.right - 1); }), 'los campos caben en el diálogo');
  await page.selectOption('#trab-tipo', 'fotogrametria');
  await page.selectOption('#trab-hora-inicio', '0');
  await page.selectOption('#trab-hora-fin', '24');
  await page.selectOption('#trab-jornadas', '2');
  await page.selectOption('#trab-horas', '1');
  await page.check('#trab-fraccionable');
  if (process.env.CAPTURA_TRABAJOS) await page.locator('#dlg-trabajo').screenshot({ path: process.env.CAPTURA_TRABAJOS.replace('.png', '-dialogo.png') });
  await page.locator('#form-trabajo button[type="submit"]').click();
  await page.locator('#lista-trabajos .trabajo .t-dias').waitFor();
  assert.equal(await page.locator('#dlg-trabajo').isVisible(), false);
  const tarjetaTrab = await page.textContent('#lista-trabajos .trabajo');
  assert.match(tarjetaTrab, /Orto <i>parcela<\/i> · Getafe<img/, tarjetaTrab);
  assert.match(tarjetaTrab, /Fotogrametría \/ ortofoto · permiso del [^]* · de 0 a 24 h · 2 jornadas de 1 h, se pueden partir/);
  assert.match(await page.textContent('#lista-trabajos .t-propuesta'), /^Lo mejor(, con precaución[^:]*)?: [^\s,]+, \d{1,2} [^\s,]+ de \d\d:00 a \d\d:00 y [^\s,]+, \d{1,2} [^\s,]+ de \d\d:00 a \d\d:00\.$/u);
  assert.equal(await page.locator('#lista-trabajos .t-dia').count(), 7, 'un día por cada día del permiso');
  assert.deepEqual(await page.locator('#lista-trabajos .t-dia em').allTextContents(), ['Jornada 1', 'Jornada 2']);
  // Tocar un día abre su previsión hora a hora dentro de la tarjeta, con la jornada marcada.
  const diaJornada = page.locator('#lista-trabajos .t-dia.elegido').first();
  await diaJornada.click();
  await page.locator('#lista-trabajos .t-prevision').waitFor();
  assert.equal(await diaJornada.getAttribute('aria-expanded'), 'true');
  assert.match(await page.textContent('#lista-trabajos .t-prevision thead'), /Sol/, 'en fotogrametría, la altura del sol');
  assert.match(await page.textContent('#lista-trabajos .t-prevision strong'), /^Previsión del [^\s,]+, \d{1,2} [^\s,]+$/u);
  assert.ok((await page.locator('#lista-trabajos .t-prevision tbody tr').count()) >= 1);
  assert.equal(await page.locator('#lista-trabajos .t-prevision tr.en-ventana').count(), 1, 'la jornada de 1 h, marcada');
  assert.match(await page.textContent('#lista-trabajos .t-prevision .nota:last-of-type'), /^Viento a 120 m en km\/h\. En negrita, tu horario \(0–24 h\); con raya, la jornada propuesta\.$/);
  if (process.env.CAPTURA_TRABAJOS) await page.locator('#lista-trabajos .trabajo').screenshot({ path: process.env.CAPTURA_TRABAJOS.replace('.png', '-dia.png') });
  await diaJornada.click();
  assert.equal(await page.locator('#lista-trabajos .t-prevision').count(), 0, 'tocarlo otra vez la cierra');
  // Un día sin previsión todavía lo dice.
  const sinPrev = page.locator('#lista-trabajos .t-dia.sin-prevision');
  if (await sinPrev.count()) {
    await sinPrev.first().click();
    assert.match(await page.textContent('#lista-trabajos .t-prevision'), /Aún no hay previsión para ese día|aún no llega a todo tu horario/);
    await page.locator('#lista-trabajos .t-prevision [aria-label="Cerrar la previsión del día"]').click();
    assert.equal(await page.locator('#lista-trabajos .t-prevision').count(), 0);
  }
  assert.equal(await page.evaluate(() => window.__xss), undefined);
  if (process.env.CAPTURA_TRABAJOS) await page.screenshot({ path: process.env.CAPTURA_TRABAJOS, fullPage: true });
  // Apuntar: dos vuelos planificados con su nota; el botón desaparece (ya coincide).
  await page.locator('[data-apuntar-trabajo]').click();
  assert.match(await page.textContent('#anuncio-trabajos'), /^Apuntados 2 vuelos en «Vuelos planificados»/);
  assert.match(await page.textContent('#lista-trabajos .trabajo'), /Apuntado en vuelos planificados: /);
  assert.equal(await page.locator('[data-apuntar-trabajo]').count(), 0);
  const planesTrab = await page.evaluate(() => JSON.parse(localStorage.getItem('drone-forecast:planes')));
  assert.deepEqual(planesTrab.map((x) => x.nota), ['Orto <i>parcela</i> · jornada 1 de 2', 'Orto <i>parcela</i> · jornada 2 de 2']);
  assert.deepEqual([...new Set(planesTrab.map((x) => x.ajustes.mision))], ['fotogrametria'], 'los vuelos se juzgan como el trabajo');
  // Si la propuesta cambia (aquí, se mueve a mano un vuelo apuntado), lo dice y ofrece moverlos.
  await page.evaluate(() => {
    const planes = JSON.parse(localStorage.getItem('drone-forecast:planes'));
    planes[0].ms -= 3600000 * 24 * 30;
    planes[0].ms = Date.now() + 3600000 * 24 * 6.5;
    localStorage.setItem('drone-forecast:planes', JSON.stringify(planes));
  });
  await page.locator('[data-vista="prevision"]').click();
  await page.locator('[data-vista="trabajos"]').click();
  await page.locator('.t-cambio').waitFor();
  await page.locator('[data-apuntar-trabajo]').filter({ hasText: 'Mover los vuelos a la propuesta nueva' }).click();
  assert.equal(await page.locator('.t-cambio').count(), 0);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('drone-forecast:planes')).length), 2, 'se sustituyen, no se suman');
  // Editar: el formulario trae lo guardado.
  await page.locator('[data-editar-trabajo]').click();
  assert.equal(await page.textContent('#titulo-trabajo'), 'Editar trabajo');
  assert.equal(await page.inputValue('#trab-nombre'), 'Orto <i>parcela</i>');
  assert.equal(await page.inputValue('#trab-jornadas'), '2');
  assert.equal(await page.isChecked('#trab-fraccionable'), true);
  await page.fill('#trab-nombre', 'Orto Getafe');
  await page.locator('#form-trabajo button[type="submit"]').click();
  await page.locator('#lista-trabajos .trabajo').filter({ hasText: 'Orto Getafe ·' }).waitFor();
  assert.equal(await page.locator('#lista-trabajos .trabajo').count(), 1, 'editado, no duplicado');
  // Otro trabajo en varios puntos marcados en el mapa, que pasa a traza; y
  // luego una traza importada de un GPX y una misión de DJI (KMZ).
  await page.locator('[data-accion="nuevo-trabajo"]').click();
  await page.fill('#trab-nombre', 'Inspección línea');
  // Un punto: tocar el mapa lo pone y tocar otra vez lo mueve (sigue siendo uno).
  await page.locator('#trab-mapa .mapa-zoom').waitFor();
  assert.equal(await page.getAttribute('#trab-mapa', 'aria-label'), 'Mapa: arrastra para moverte y toca para poner el punto. Con el teclado: flechas para moverlo, + y − para acercar o alejar.', 'cada mapa conserva su etiqueta');
  await page.locator('#trab-mapa').click({ position: { x: 120, y: 120 } });
  assert.match(await page.textContent('#trab-puntos'), /^Punto: -?\d+\.\d{5}, -?\d+\.\d{5}\.$/);
  assert.equal(await page.inputValue('#trab-nombre-zona'), 'Punto del mapa');
  await page.locator('#trab-mapa').click({ position: { x: 200, y: 150 } });
  assert.equal(await page.locator('#trab-mapa .ruta-punto').count(), 1);
  // La rueda acerca hacia el ratón: el punto marcado sigue bajo el puntero.
  {
    const zTesela = () => page.evaluate(() => Number(document.querySelector('#trab-mapa .mapa-teselas img').src.split('/').at(-3)));
    const punto = async () => {
      const [m, p] = [await page.locator('#trab-mapa').boundingBox(), await page.locator('#trab-mapa .ruta-punto').boundingBox()];
      return { x: p.x + p.width / 2 - m.x, y: p.y + p.height / 2 - m.y, m };
    };
    const z0 = await zTesela();
    const { x, y, m } = await punto();
    await page.mouse.move(m.x + x, m.y + y);
    await page.mouse.wheel(0, -100);
    await page.waitForFunction((z) => Number(document.querySelector('#trab-mapa .mapa-teselas img').src.split('/').at(-3)) === z + 1, z0);
    const tras = await punto();
    assert.ok(Math.abs(tras.x - x) < 2 && Math.abs(tras.y - y) < 2, `el punto no se mueve: ${x},${y} → ${tras.x},${tras.y}`);
    await page.locator('#trab-mapa').focus();
    await page.keyboard.press('-');
    assert.equal(await zTesela(), z0, 'con el foco en el mapa, − aleja');
  }
  await page.locator('[data-accion="trab-vaciar"]').click();
  await page.check('input[name="trab-forma"][value="puntos"]');
  await page.locator('#trab-mapa').click({ position: { x: 80, y: 80 } });
  assert.equal(await page.textContent('#trab-puntos'), '1 punto: añade al menos otro.');
  await page.locator('#trab-mapa').click({ position: { x: 260, y: 180 } });
  assert.match(await page.textContent('#trab-puntos'), /^2 puntos; el tiempo se mirará en [12]\.$/);
  assert.equal(await page.locator('#trab-mapa .ruta-punto').count(), 2);
  assert.equal(await page.locator('#trab-mapa .ruta-linea').count(), 0, 'puntos sueltos: sin línea');
  await page.check('input[name="trab-forma"][value="traza"]');
  assert.match(await page.textContent('#trab-puntos'), /^Traza de 2 puntos, [\d,]+ km; el tiempo se mirará en \d+\.$/);
  assert.equal(await page.locator('#trab-mapa .ruta-linea').count(), 1, 'traza: con línea');
  await page.locator('[data-accion="trab-deshacer"]').click();
  assert.equal(await page.locator('#trab-mapa .ruta-punto').count(), 1);
  await page.locator('[data-accion="trab-vaciar"]').click();
  await page.locator('#form-trabajo button[type="submit"]').click();
  assert.match(await page.textContent('#trab-error'), /al menos dos puntos/);
  // Un fichero que no es una traza: lo dice.
  await page.setInputFiles('#trab-fichero', { name: 'foto.kml', mimeType: 'application/vnd.google-earth.kml+xml', buffer: Buffer.from('<html>nada</html>') });
  await page.locator('#trab-error').filter({ hasText: 'No se pudo leer «foto.kml»' }).waitFor();
  // GPX: una traza de 3 puntos (unos 8 km), con su nombre.
  await page.setInputFiles('#trab-fichero', { name: 'ruta.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from('<gpx><trk><name>Línea <b>3</b></name><trkseg><trkpt lat="40.30" lon="-3.75"/><trkpt lat="40.33" lon="-3.72"/><trkpt lat="40.35" lon="-3.68"/></trkseg></trk></gpx>') });
  await page.locator('#trab-puntos').filter({ hasText: 'Importado' }).waitFor();
  assert.match(await page.textContent('#trab-puntos'), /^Importado: Traza de 3 puntos, [\d,]+ km; el tiempo se mirará en \d\.$/);
  assert.equal(await page.inputValue('#trab-nombre-zona'), 'Línea <b>3</b>', 'el nombre puesto solo («Punto del mapa») lo cambia el del fichero');
  await page.fill('#trab-nombre-zona', 'Línea norte');
  // KMZ de DJI Pilot 2 (comprimido): sustituye a lo anterior y no pisa el nombre escrito a mano.
  const wpml = '<kml xmlns:wpml="http://www.dji.com/wpmz/1.0.2"><Document><Placemark><Point><coordinates>-3.7329,40.3057</coordinates></Point></Placemark><Placemark><Point><coordinates>-3.7200,40.3100</coordinates></Point></Placemark><Placemark><Point><coordinates>-3.7100,40.3200</coordinates></Point></Placemark><Placemark><Point><coordinates>-3.7000,40.3300</coordinates></Point></Placemark></Document></kml>';
  await page.setInputFiles('#trab-fichero', { name: 'mision.kmz', mimeType: 'application/vnd.google-earth.kmz', buffer: kmz('wpmz/waylines.wpml', wpml) });
  await page.locator('#trab-puntos').filter({ hasText: 'Traza de 4 puntos' }).waitFor();
  assert.equal(await page.isChecked('input[name="trab-forma"][value="traza"]'), true);
  assert.equal(await page.inputValue('#trab-nombre-zona'), 'Línea norte');
  if (process.env.CAPTURA_TRABAJOS) await page.locator('#dlg-trabajo').screenshot({ path: process.env.CAPTURA_TRABAJOS.replace('.png', '-traza.png') });
  const pedidasTraza = pedidasMeteo.length;
  await page.locator('#form-trabajo button[type="submit"]').click();
  const tarjetaTraza = page.locator('#lista-trabajos .trabajo').filter({ hasText: 'Inspección línea' });
  await tarjetaTraza.locator('.t-dias').waitFor();
  assert.match(await tarjetaTraza.textContent(), /Línea norte \(traza de [\d,]+ km, el tiempo mirado en \d puntos\)/);
  assert.match(await tarjetaTraza.locator('.t-propuesta').textContent(), /^Lo mejor/);
  const pedidaTraza = pedidasMeteo.slice(pedidasTraza).find((u) => new URL(u).searchParams.get('latitude').includes(','));
  assert.ok(pedidaTraza, 'una sola petición con todos los puntos de la traza');
  assert.equal(new URL(pedidaTraza).searchParams.get('forecast_days'), '7');
  assert.equal(await page.evaluate(() => window.__xss), undefined);
  // Apuntado, el vuelo planificado lleva los puntos de la traza: el aviso y su tarjeta los miran todos.
  await tarjetaTraza.locator('[data-apuntar-trabajo]').click();
  const planTraza = await page.evaluate(() => JSON.parse(localStorage.getItem('drone-forecast:planes')).find((x) => x.nota.startsWith('Inspección línea')));
  const nPuntos = Number((await tarjetaTraza.textContent()).match(/el tiempo mirado en (\d+) puntos/)[1]);
  assert.equal(planTraza.lugar.puntos.length, nPuntos);
  await page.locator('[data-vista="prevision"]').click();
  const tarjetaPlan = page.locator('#planes .plan').filter({ hasText: 'Inspección línea' });
  assert.match(await tarjetaPlan.textContent(), new RegExp(`Línea norte \\(el tiempo en ${nPuntos} puntos\\)`));
  await tarjetaPlan.locator('.estado-plan').filter({ hasText: /^(En marcha · )?(Verde|Ámbar|Rojo)/ }).waitFor();
  await tarjetaPlan.locator('[data-borrar-plan]').click();
  await page.locator('[data-vista="trabajos"]').click();
  // Editar: vuelve con su forma y sus puntos.
  await tarjetaTraza.locator('[data-editar-trabajo]').click();
  assert.equal(await page.isChecked('input[name="trab-forma"][value="traza"]'), true);
  assert.equal(await page.locator('#trab-mapa .ruta-punto').count(), 4);
  await page.locator('[data-accion="cerrar-trabajo"]').click();
  await tarjetaTraza.locator('[data-borrar-trabajo]').click();
  await page.locator('[data-borrar-trabajo]').click();
  assert.equal(await page.locator('#lista-trabajos .trabajo').count(), 0);
  assert.match(await page.textContent('#anuncio-trabajos'), /^Trabajo borrado/);
  // Dos trabajos en el mismo sitio y con el mismo horario; uno «sin solapar»
  // (vais los dos): su día de vuelo no se da a ningún otro.
  assert.equal(await page.isChecked('#trab-exclusivo'), false);
  await page.evaluate(() => {
    const hoy = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    const dentro = new Date(Date.parse(`${hoy}T12:00:00Z`) + 6 * 86400000).toISOString().slice(0, 10);
    const base = { lugar: { nombre: 'Getafe', lat: 40.3057, lon: -3.7329 }, tipo: 'general', desde: hoy, hasta: dentro, horaInicio: 0, horaFin: 24, jornadas: 1, horasJornada: 3, fraccionable: false, ajustes: JSON.parse(localStorage.getItem('drone-forecast:ajustes')), planes: [] }; // con los 4 satélites de mínimo de esta parte de la prueba
    localStorage.setItem('drone-forecast:trabajos', JSON.stringify([{ ...base, id: 'tA', nombre: 'Normal' }, { ...base, id: 'tB', nombre: 'Los dos', exclusivo: true }]));
  });
  await page.reload();
  await page.locator('[data-vista="trabajos"]').click();
  await page.locator('#lista-trabajos .trabajo .t-dias').first().waitFor();
  await page.locator('#lista-trabajos .trabajo:nth-child(2) .t-dias').waitFor();
  assert.match(await page.textContent('#lista-trabajos .trabajo:nth-child(2)'), /1 jornada de 3 h, sin solapar con otros trabajos/);
  const tramo = async (n) => {
    const t = await page.textContent(`#lista-trabajos .trabajo:nth-child(${n}) .t-propuesta`);
    const m = t.match(/([^\s,:]+, \d{1,2} [^\s,]+) de (\d\d):00 a (\d\d):00/u); // «mié», «sáb»: con tilde
    assert.ok(m, t);
    return { dia: m[1], de: Number(m[2]), a: Number(m[3]) || 24 };
  };
  const [normal, exclusivo] = [await tramo(1), await tramo(2)];
  assert.notEqual(normal.dia, exclusivo.dia, `el día del vuelo «sin solapar» queda reservado entero: ${JSON.stringify([normal, exclusivo])}`);
  await page.locator('#lista-trabajos .trabajo:nth-child(2) [data-editar-trabajo]').click();
  assert.equal(await page.isChecked('#trab-exclusivo'), true, 'el formulario lo trae marcado');
  await page.locator('[data-accion="cerrar-trabajo"]').click();
  // La agenda: pregunta las fechas de los permisos (ya puestas, las de los
  // trabajos), de dónde se sale y la jornada; organiza los dos trabajos y
  // los apunta de una vez.
  assert.ok(await page.locator('#form-agenda').isVisible(), 'sin fechas, la agenda pregunta');
  assert.match(await page.textContent('#form-agenda legend'), /¿De qué fecha a qué fecha tenéis los permisos\?/);
  const [agDesde, agHasta] = [await page.inputValue('#ag-desde'), await page.inputValue('#ag-hasta')];
  assert.match(agDesde, /^\d{4}-\d\d-\d\d$/);
  assert.ok(agHasta > agDesde, 'las fechas de los permisos de los trabajos');
  // La oficina va en Ajustes: sin ella, cada día empieza en el primer trabajo.
  assert.match(await page.textContent('#ag-oficina'), /^Sin oficina: cada día empieza en el primer trabajo · de lunes a viernes, jornadas de hasta 9 h\./);
  await page.locator('#ag-oficina [data-accion="ir-oficina"]').click();
  assert.ok(await page.locator('#oficina').isVisible(), 'lleva a Ajustes, a la oficina');
  assert.match(await page.locator('#of-lugar option').first().textContent(), /\(el de la previsión\)$/);
  assert.equal(await page.inputValue('#of-salida'), '08:00');
  assert.equal(await page.inputValue('#of-jornada'), '9');
  // Sin oficina, el mapa está en el lugar de la previsión y el nombre, apagado.
  await page.locator('#of-mapa .mapa-zoom').waitFor();
  assert.ok((await page.locator('#of-mapa').boundingBox()).height > 100, 'el mapa se crea con su tamaño');
  assert.equal(await page.locator('#of-mapa .ruta-punto').count(), 0);
  assert.ok(await page.isDisabled('#of-nombre'));
  await page.selectOption('#of-lugar', 'lugar');
  assert.equal(await page.locator('#of-mapa .ruta-punto').count(), 1, 'la oficina, marcada en el mapa');
  // Tocar el mapa la mueve ahí; el nombre se cambia y se queda.
  await page.locator('#of-mapa').click({ position: { x: 60, y: 60 } });
  assert.match(await page.textContent('#oficina-actual'), /^Oficina guardada en el mapa \(-?\d+\.\d{5}, -?\d+\.\d{5}\)\./);
  assert.match(await page.textContent('#oficina-actual'), /^Oficina guardada en el mapa/);
  // «Estoy en la oficina»: sin permiso lo dice; con él, la pone donde estás.
  await page.locator('[data-accion="oficina-gps"]').click();
  await page.locator('#oficina-actual').filter({ hasText: /ubicación/i }).waitFor();
  assert.doesNotMatch(await page.textContent('#oficina-actual'), /^Oficina guardada/);
  await page.evaluate(() => {
    navigator.geolocation.getCurrentPosition = (ok) => setTimeout(() => ok({ coords: { latitude: 36.84021, longitude: -2.46791, accuracy: 12 } }), 10);
  });
  await page.locator('[data-accion="oficina-gps"]').click();
  await page.locator('#oficina-actual').filter({ hasText: /^Oficina guardada con tu ubicación/ }).waitFor();
  assert.deepEqual(await page.evaluate(() => { const b = JSON.parse(localStorage.getItem('drone-forecast:agenda')).base; return [b.lat, b.lon]; }), [36.84021, -2.46791]);
  await page.selectOption('#of-lugar', 'lugar');
  await page.fill('#of-nombre', 'Nave <b>');
  await page.locator('#of-nombre').dispatchEvent('change');
  assert.match(await page.textContent('#oficina-actual'), /^Saliendo de Nave <b> a las /);
  assert.equal(await page.locator('#of-lugar option').first().textContent(), 'Donde está ahora (Nave <b>)');
  await page.fill('#of-salida', '08:30');
  await page.locator('#of-salida').dispatchEvent('change');
  assert.match(await page.textContent('#oficina-actual'), /^Saliendo de Nave <b> a las 08:30 · de lunes a viernes, jornadas de hasta 9 h\.$/);
  // Los días que se trabaja: también el fin de semana (así la prueba no
  // depende de qué día se pase).
  await page.check('#of-dias input[value="6"]');
  assert.match(await page.textContent('#oficina-actual'), / de lunes a sábado, /);
  await page.check('#of-dias input[value="0"]');
  assert.match(await page.textContent('#oficina-actual'), / todos los días, /);
  // Y los festivos: la prueba no depende de si hoy es Navidad.
  await page.check('#of-festivos');
  assert.match(await page.textContent('#oficina-actual'), / todos los días y festivos, /);
  for (const d of ['0', '1', '2', '3', '4', '5']) await page.uncheck(`#of-dias input[value="${d}"]`);
  await page.locator('#of-dias input[value="6"]').click();
  assert.ok(await page.isChecked('#of-dias input[value="6"]'), 'el último día no se deja quitar');
  await page.check('#of-dias input[value="0"]');
  for (const d of ['1', '2', '3', '4', '5', '6']) await page.check(`#of-dias input[value="${d}"]`);
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('drone-forecast:agenda')).laborables), [0, 1, 2, 3, 4, 5, 6]);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('drone-forecast:agenda')).salidaOficina), 8.5);
  await page.locator('#pestana-trabajos').click();
  assert.match(await page.textContent('#ag-oficina'), /^Saliendo de .+ a las 08:30/);
  await page.fill('#ag-hasta', '2020-01-01');
  await page.locator('#form-agenda button[type="submit"]').click();
  assert.match(await page.textContent('#ag-error'), /va antes que la inicial/);
  // Tres días, todos con previsión (el último del permiso llega a medias y
  // sería provisional).
  const agFin = await page.evaluate((d) => new Date(Date.parse(`${d}T12:00:00Z`) + 3 * 86400000).toISOString().slice(0, 10), agDesde);
  await page.fill('#ag-hasta', agFin);
  assert.equal(await page.textContent('#ag-error'), '');
  await page.locator('#form-agenda button[type="submit"]').click();
  await page.locator('#agenda-plan .ag-dia').first().waitFor();
  assert.equal(await page.locator('#form-agenda').isVisible(), false, 'organizada, el formulario se pliega');
  assert.equal(await page.locator('#agenda-plan .ag-parada').count(), 2, 'los dos trabajos, en la agenda');
  assert.match(await page.textContent('#agenda-plan .ag-parada'), /^\d\d:\d\d–\d\d:\d\d (Normal|Los dos)/);
  // La ficha de cada trabajo dice lo mismo que la agenda.
  const primera = (await page.textContent('#agenda-plan .ag-hora')).split('–');
  const fichas = await page.locator('#lista-trabajos .t-propuesta').allTextContents();
  assert.ok(fichas.every((t) => t.startsWith('En la agenda: ')), fichas.join(' | '));
  assert.ok(fichas.some((t) => t.includes(`de ${primera[0]} a ${primera[1]}`)), `${primera} · ${fichas.join(' | ')}`);
  assert.equal(await page.locator('[data-apuntar-trabajo]').count(), 0, 'se apunta desde la agenda');
  const lineaDia = await page.textContent('#agenda-plan .ag-dia > .nota');
  assert.match(lineaDia, /^Sales a las \d\d:\d\d, vuelves sobre las \d\d:\d\d.* · jornada de \d/);
  assert.ok(lineaDia.match(/Sales a las (\d\d:\d\d)/)[1] >= '08:30', `no antes de la hora de la oficina: ${lineaDia}`);
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('drone-forecast:agenda')).jornadaMax), 9);
  await page.locator('[data-accion="agenda-apuntar"]').click();
  assert.match(await page.textContent('#anuncio-agenda'), /^Apuntados 2 vuelos en «Vuelos planificados»/);
  const notasAgenda = await page.evaluate(() => JSON.parse(localStorage.getItem('drone-forecast:planes')).map((x) => x.nota).filter((n) => /^(Los dos|Normal)/.test(n)).sort());
  assert.equal(notasAgenda.length, 2);
  assert.match(notasAgenda[0], /^(Los dos|Normal) · de \d\d:\d\d a \d\d:\d\d$/);
  // Fijar un trabajo: se queda en su día; soltarlo, la agenda vuelve a moverlo.
  await page.locator('#agenda-plan [data-fijar="1"]').first().click();
  assert.match(await page.textContent('#anuncio-agenda'), /fijado: la agenda ya no lo mueve\.$/);
  assert.equal(await page.locator('#agenda-plan .ag-fijado').count(), 1);
  assert.equal(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('drone-forecast:agenda')).fijados).length), 1);
  await page.locator('#agenda-plan .ag-fijado').click();
  assert.match(await page.textContent('#anuncio-agenda'), /suelto: /);
  assert.equal(await page.locator('#agenda-plan .ag-fijado').count(), 0);
  // El día en el mapa: el recorrido de la base a los trabajos y vuelta.
  await page.locator('[data-agenda-mapa]').first().click();
  await page.locator('.ag-mapa .mapa-zoom').waitFor();
  assert.equal(await page.locator('[data-agenda-mapa]').first().getAttribute('aria-expanded'), 'true');
  assert.equal(await page.locator('.ag-mapa .ruta-linea').count(), 1);
  assert.ok((await page.locator('.ag-mapa .ruta-punto').count()) >= 3, 'base, trabajos y vuelta');
  await page.locator('[data-agenda-mapa]').first().click();
  assert.equal(await page.locator('.ag-mapa').count(), 0, 'otra vez, se cierra');
  // Compartir (sin menú del sistema, al portapapeles) y al calendario.
  await page.locator('[data-accion="agenda-compartir"]').click();
  await page.locator('[data-accion="agenda-compartir"]').filter({ hasText: 'Copiada' }).waitFor();
  assert.match(await page.evaluate(() => navigator.clipboard.readText()), /^Agenda de trabajos · [^\n]+\n\n[^\n]+: salir \d\d:\d\d, volver \d\d:\d\d[^\n]*\n· \d\d:\d\d–\d\d:\d\d (Normal|Los dos) \(Getafe\)/);
  const descargaAgenda = page.waitForEvent('download');
  await page.locator('[data-accion="agenda-calendario"]').click();
  const icsAg = await descargaAgenda;
  assert.match(icsAg.suggestedFilename(), /^agenda-\d{4}-\d\d-\d\d\.ics$/);
  const textoAg = (await readFile(await icsAg.path(), 'utf8')).replace(/\r\n /g, '');
  assert.match(textoAg, /\r\nSUMMARY:Trabajo con dron · Getafe\r\n/);
  // «Cambiar» vuelve a abrir las preguntas con lo guardado.
  await page.locator('[data-accion="agenda-cambiar"]').click();
  assert.ok(await page.locator('#form-agenda').isVisible());
  assert.equal(await page.inputValue('#ag-hasta'), agFin);
  // Un trabajo nuevo trae las fechas de la agenda.
  await page.locator('[data-accion="nuevo-trabajo"]').click();
  assert.equal(await page.inputValue('#trab-hasta'), agFin);
  await page.locator('[data-accion="cerrar-trabajo"]').click();
  await page.evaluate(() => localStorage.removeItem('drone-forecast:agenda'));
  await page.evaluate(() => localStorage.removeItem('drone-forecast:trabajos'));
  await page.evaluate(() => localStorage.removeItem('drone-forecast:planes'));
  await page.locator('[data-vista="prevision"]').click();

  // Con 20 planes (el tope) no se guarda otro a escondidas: lo dice y el diálogo sigue abierto.
  await page.evaluate(() => {
    const base = Math.ceil(Date.now() / 3600000) * 3600000 + 48 * 3600000;
    const planes = Array.from({ length: 20 }, (_, k) => ({ id: `p${k}`, ms: base + k * 3600000, horas: 1, lugar: { nombre: `Sitio ${k}`, lat: 40.3057, lon: -3.7329 }, zona: 'Europe/Madrid', estado: null, nota: '', ajustes: null }));
    localStorage.setItem('drone-forecast:planes', JSON.stringify(planes));
  });
  await page.reload();
  await page.locator('#planes .plan').first().waitFor();
  // Eran planes «de antes» (sin ajustes): al arrancar se quedan con el dron de ahora.
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('drone-forecast:planes')).filter((x) => x.ajustes?.dron === 'mini5pro').length), 20);
  await page.locator('[data-accion="planificar"]').click();
  await page.locator('#form-plan button[type="submit"]').click();
  assert.match(await page.textContent('#plan-previa'), /^Ya tienes 20 vuelos planificados: borra alguno para añadir otro\.$/);
  assert.ok(await page.locator('#dlg-plan').isVisible());
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('drone-forecast:planes')).length), 20);
  await page.locator('[data-accion="cerrar-plan"]').click();
  await page.evaluate(() => localStorage.removeItem('drone-forecast:planes'));
  await page.reload();
  await page.locator('#ahora .cartel').waitFor();
  await page.locator('[data-vista="ajustes"]').click();
  await page.fill('#aj-sats', minSatsAntes);
  await page.locator('#aj-sats').dispatchEvent('change');
  await page.locator('[data-vista="prevision"]').click();

  // Un plan en marcha y otro terminado: «He volado» / «Guardar en el diario» lo apunta con SU hora y se va de la tarjeta.
  await page.evaluate(() => {
    const H = 3600000;
    const hora = Math.floor(Date.now() / H) * H;
    const lugar = { nombre: 'Getafe plan', lat: 40.3057, lon: -3.7329 };
    const base = { horas: 1, lugar, zona: 'Europe/Madrid', estado: 'ok', ajustes: null };
    localStorage.setItem('drone-forecast:planes', JSON.stringify([
      { ...base, id: 'terminado', ms: hora - 3 * H, nota: 'Nave 3' },
      { ...base, id: 'en-marcha', ms: hora, nota: '' },
    ]));
  });
  await page.reload();
  await page.locator('#planes [data-volado-plan="terminado"]').waitFor();
  assert.equal(await page.textContent('#planes [data-volado-plan="terminado"]'), 'Guardar en el diario');
  assert.equal(await page.textContent('#planes [data-volado-plan="en-marcha"]'), 'He volado');
  assert.match(await page.locator('#planes .plan.e-terminado .estado-plan').textContent(), /^Terminado: ¿cómo ha ido\?$/);
  assert.equal(await page.locator('#planes .plan.e-terminado [data-calendario-plan]').count(), 0, 'pasado, sin calendario');
  await page.locator('#planes [data-volado-plan="terminado"]').click();
  await page.locator('#dlg-vuelo').waitFor();
  assert.match(await page.textContent('#vuelo-prevision'), /Getafe plan\. La app decía: /);
  assert.equal(await page.inputValue('#txt-vuelo'), 'Nave 3', 'la nota del plan, de partida');
  await page.locator('#dlg-vuelo input[value="bien"]').check();
  await page.locator('#form-vuelo button[type="submit"]').click();
  await page.locator('#diario .lista-vuelos li').first().waitFor();
  assert.match(await page.textContent('#diario .lista-vuelos li'), /Getafe plan[^]*Bien[^]*«Nave 3»/);
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('drone-forecast:planes')).map((x) => x.id)), ['en-marcha'], 'el apuntado sale de los planes');
  // Se limpia para lo que sigue.
  await page.evaluate(() => {
    localStorage.removeItem('drone-forecast:planes');
    localStorage.removeItem('drone-forecast:diario');
  });
  await page.reload();
  await page.locator('#ahora .cartel').waitFor();

  // Diario: «He volado» → valoración → aparece en el diario y en su resumen.
  await page.locator('[data-accion="volado"]').click();
  await page.locator('#dlg-vuelo input[value="regular"]').check();
  await page.fill('#txt-vuelo', 'Rachas en la cresta <b>');
  // El viento que marcaba el mando, en la unidad de Ajustes; uno imposible, no.
  assert.equal(await page.textContent('#vuelo-unidad'), await page.evaluate(() => ({ kmh: 'km/h', ms: 'm/s', kn: 'nudos' })[JSON.parse(localStorage.getItem('drone-forecast:ajustes'))?.unidades ?? 'kmh']));
  await page.fill('#vuelo-viento', '900');
  await page.locator('#form-vuelo button[type="submit"]').click();
  assert.match(await page.textContent('#vuelo-error'), /¿Seguro que el viento era de 900/);
  await page.fill('#vuelo-viento', '18');
  await page.locator('#form-vuelo button[type="submit"]').click();
  await page.locator('#diario .lista-vuelos li').first().waitFor();
  assert.equal(await page.locator('[data-vista="diario"]').getAttribute('aria-selected'), 'true', 'al guardar te lleva al diario');
  assert.match(await page.textContent('#diario .lista-vuelos'), /Getafe<img[^]*Regular[^]*«Rachas en la cresta <b>»/);
  assert.match(await page.textContent('#diario-cuenta'), /\(1\)/);
  assert.match(await page.textContent('#diario .lista-vuelos'), /medido 18(\.0)? /);
  assert.match(await page.textContent('#diario .viento-medido'), /^Viento medido en 1 vuelo: con 4 más/);
  // Con cinco, dice cuánto se equivoca, también donde se decide si volar.
  const guardado1 = await page.evaluate(() => {
    const d = localStorage.getItem('drone-forecast:diario');
    const e = JSON.parse(d)[0];
    localStorage.setItem('drone-forecast:diario', JSON.stringify([1, 2, 3, 4, 5].map((k) => ({ ...e, id: `m${k}`, vientoMedido: e.prevision.vientoAlt + 2 }))));
    return d;
  });
  await page.reload();
  await page.locator('#ahora .viento-tuyo').waitFor();
  assert.match(await page.textContent('#ahora .viento-tuyo'), /^En tus 5 vuelos medidos sopló .+ más de lo previsto\.$/);
  await page.locator('[data-vista="diario"]').click();
  assert.match(await page.textContent('#diario .viento-medido'), /sopló .+ más de lo previsto\. Lo normal es que se aparte /);
  if (process.env.CAPTURA_DIARIO) await page.screenshot({ path: process.env.CAPTURA_DIARIO });
  await page.evaluate((d) => localStorage.setItem('drone-forecast:diario', d), guardado1);
  await page.reload();
  await page.locator('[data-vista="diario"]').click();
  assert.match(await page.textContent('#diario .resumen-diario'), /1 vuelo: 0 bien · 1 regular · 0 mal/);
  const descarga = page.waitForEvent('download');
  await page.locator('[data-accion="exportar-diario"]').click();
  assert.match((await descarga).suggestedFilename(), /^diario-vuelos-\d{4}-\d\d-\d\d\.json$/);
  const descargaCSV = page.waitForEvent('download');
  await page.locator('[data-accion="exportar-csv"]').click();
  const csv = await descargaCSV;
  assert.match(csv.suggestedFilename(), /^diario-vuelos-\d{4}-\d\d-\d\d\.csv$/);
  const lineasCSV = (await readFile(await csv.path(), 'utf8')).split('\r\n');
  assert.match(lineasCSV[0], /^\uFEFFFecha;Hora;Lugar;/, 'con BOM y separador «;»');
  assert.match(lineasCSV[1], /^\d{4}-\d\d-\d\d;\d\d:\d\d;"Getafe<img src=x onerror=""window\.__xss=1"">";40,30570;-3,73290;DJI [^;]+;[^;]+;120;(Verde|Ámbar|Rojo);[^]*;Regular;Rachas en la cresta <b>$/);
  await page.reload();
  // El diario oculto no se pinta: al abrir su pestaña, sí.
  assert.equal(await page.textContent('#diario-cuenta'), '');
  await page.locator('[data-vista="diario"]').click();
  assert.match(await page.textContent('#diario-cuenta'), /\(1\)/, 'el diario se guarda');
  await page.locator('[data-borrar-vuelo]').click();
  assert.equal(await page.locator('#diario .lista-vuelos li').count(), 0);
  await page.locator('[data-vista="prevision"]').click();

  // Favorito: al guardarlo sale su resumen, y coincide con la pantalla principal.
  await page.locator('#btn-lugar').click();
  await page.locator('[data-accion="guardar-fav"]').click();
  const chips = page.locator('#favoritos .resumen-fav .chip');
  await chips.nth(1).waitFor();
  const resumen = await chips.allTextContents();
  assert.match(resumen[0], /^Hoy (\d\d:\d\d–\d\d:\d\d|sin ventana)$/);
  assert.match(resumen[1], /^Mañana (\d\d:\d\d–\d\d:\d\d|sin ventana)$/);
  const manana = await page.locator('#dias .dia').nth(1).getAttribute('data-ventana');
  assert.equal(resumen[1].replace('Mañana ', ''), manana === 'Sin ventana' ? 'sin ventana' : manana, 'mismo cálculo que la pantalla principal');
  await page.keyboard.press('Escape');

  // Mapa: arrastrar, acercar, tocar el punto y usarlo como lugar.
  const tesela = await readFile(join(raiz, 'icons/icono-192.png'));
  const teselasPedidas = [];
  await page.route('https://tile.openstreetmap.org/**', (x) => {
    teselasPedidas.push(x.request().url());
    return x.fulfill({ body: tesela, contentType: 'image/png' });
  });
  await page.locator('#btn-lugar').click();
  await page.locator('#btn-mapa').click();
  const caja = await page.locator('#mapa').boundingBox();
  assert.ok((await page.locator('#mapa .mapa-teselas img').count()) >= 4, 'teselas que tapan el mapa');
  assert.ok(teselasPedidas.every((u) => /^https:\/\/tile\.openstreetmap\.org\/13\/\d+\/\d+\.png$/.test(u)), 'teselas de OSM en z13');
  const centroX = caja.x + caja.width / 2;
  const centroY = caja.y + caja.height / 2;
  // Las zonas de ENAIRE encima: las 13 del rectángulo, de las tres capas.
  await page.locator('#zonas-mapa').filter({ hasText: 'Zonas de ENAIRE a la vista: 13' }).waitFor();
  assert.match(await page.textContent('#zonas-mapa'), /a 120 m, 12 te afectan\.$/, 'la TMA empieza en 305 m');
  assert.deepEqual([...new Set(formasPedidas.map((u) => u.match(/FeatureServer\/(\d+)\//)[1]))].sort(), ['0', '2', '3']);
  assert.equal(await page.locator('#mapa .mapa-zonas path').count(), 13);
  assert.equal(await page.locator('#mapa .mapa-zonas path.sin-efecto').count(), 1);
  assert.ok(Math.abs(Number(await page.locator('#mapa .mapa-zonas').getAttribute('width')) - caja.width) < 2, 'la capa de zonas mide lo que el mapa');
  // Tocar el centro marca el lugar actual (Getafe) y dice qué zonas lo tocan.
  await page.mouse.click(centroX, centroY);
  assert.equal(await page.textContent('#punto-mapa'), 'Punto: 40.3057, -3.7329');
  assert.ok(await page.locator('#mapa .mapa-marca').isVisible());
  // Las zonas del punto se preguntan a ENAIRE por ESE punto (geometría exacta), no a las formas del mapa.
  await page.locator('#punto-zonas li strong').first().waitFor();
  const enPunto = await page.locator('#punto-zonas li').allTextContents();
  assert.equal(enPunto.length, 6, enPunto.join(' | '));
  assert.ok(enaireUrls.some((u) => u.includes('esriGeometryPoint') && u.includes('geometry=-3.732900%2C40.305700')), 'consulta del punto tocado');
  assert.ok(enPunto.some((t) => t.startsWith('MADRID/Getafe ') && t.includes('te afecta a 120 m')), 'el HTML de fuera sale como texto');
  assert.match(enPunto.at(-1), /^TMA MADRID .*no te afecta a 120 m$/, 'lo que no te afecta, al final');
  assert.equal(await page.evaluate(() => window.__xss), undefined);
  const pedidasAntes = formasPedidas.length;
  // Arrastrar 100 px a la derecha lleva el centro al oeste.
  await page.mouse.move(centroX, centroY);
  await page.mouse.down();
  await page.mouse.move(centroX + 50, centroY, { steps: 3 });
  await page.mouse.move(centroX + 100, centroY, { steps: 3 });
  await page.mouse.up();
  assert.equal(await page.textContent('#punto-mapa'), 'Punto: 40.3057, -3.7329', 'arrastrar no mueve la marca');
  await page.waitForTimeout(600);
  assert.equal(formasPedidas.length, pedidasAntes, 'arrastrar dentro de lo ya pedido no pide otra vez');
  await page.mouse.click(centroX, centroY);
  const [, latM, lonM] = (await page.textContent('#punto-mapa')).match(/Punto: ([\d.-]+), ([\d.-]+)/).map(Number);
  assert.ok(Math.abs(latM - 40.3057) < 1e-3 && lonM < -3.74, `el centro se fue al oeste: ${lonM}`);
  await page.locator('#mapa [data-zoom="1"]').click();
  assert.ok(teselasPedidas.some((u) => u.includes('/14/')), 'acercar pide teselas de z14');
  // Mapa del tiempo: por defecto «dónde se puede volar», con el semáforo de tu dron en cada celda.
  assert.equal(await page.locator('#mapa-nubes-capa').isDisabled(), true);
  await page.locator('#mapa-nubes').check();
  await page.locator('#mapa-nubes-texto').filter({ hasText: 'Dónde se puede volar' }).waitFor();
  assert.equal(await page.locator('#mapa .mapa-nubes rect.celda-nube').count(), 49);
  // Las de viento fuerte (las impares), siempre en rojo; las tranquilas, según la hora (de noche también rojas por la luz).
  const clases = await page.locator('#mapa .mapa-nubes rect.celda-nube').evaluateAll((rs) => rs.map((r) => r.getAttribute('class')));
  assert.ok(clases.filter((_, i) => i % 2).every((c) => c.includes('v-no')), 'las de viento fuerte, en rojo');
  assert.match(await page.textContent('#mapa-nubes-texto'), /^Dónde se puede volar con tu DJI [^·]+ a 120 m · [^\s\d]+ \d+ a las \d\d:00: \d+ en verde, \d+ en ámbar, \d+ en rojo \(el rojo, sobre todo por \S/);
  // Viento a tu altura: una flecha por celda, del mismo tiempo (sin pedir otra vez), con el color del semáforo.
  await page.selectOption('#mapa-nubes-capa', 'viento');
  await page.locator('#mapa-nubes-texto').filter({ hasText: 'Viento a 120 m' }).waitFor();
  assert.equal(await page.locator('#mapa .mapa-flechas .flecha').count(), 49);
  assert.equal(await page.locator('#mapa .mapa-nubes rect.celda-nube').count(), 0, 'sin celdas: solo flechas');
  const fl = await page.locator('#mapa .mapa-flechas .flecha').evaluateAll((gs) => gs.map((g) => g.getAttribute('class')));
  assert.ok(fl.filter((_, i) => i % 2).every((c) => c.includes('f-no')), 'las de viento fuerte, en rojo');
  assert.ok(fl.filter((_, i) => !(i % 2)).every((c) => !c.includes('f-no')), 'las tranquilas, no');
  assert.match(await page.textContent('#mapa-nubes-texto'), /^Viento a 120 m · .*: de \d+ km\/h a \d+ km\/h, rachas hasta \d+ km\/h\. Las flechas apuntan hacia donde va el viento/);
  assert.match(await page.locator('#mapa .mapa-flechas .flecha g').first().getAttribute('transform'), /rotate\(275\)$/, 'viento de 95° → va hacia 275°');
  // Nubes: 49 celdas con su capa y su hora, más oscuro donde más cubre.
  await page.selectOption('#mapa-nubes-capa', 'bajas');
  await page.locator('#mapa-nubes-texto').filter({ hasText: 'Nubes bajas' }).waitFor();
  assert.equal(await page.locator('#mapa .mapa-nubes rect.celda-nube').count(), 49);
  assert.equal(await page.locator('#mapa .mapa-nubes rect.celda-nube.v-no').count(), 0, 'ya no es el semáforo');
  assert.equal(await page.locator('#mapa .mapa-flechas .flecha').count(), 0, 'ni las flechas');
  assert.match(await page.textContent('#mapa-nubes-texto'), /^Nubes bajas · [^\s\d]+ \d+ a las \d\d:00 · cubren de media un \d+ %\. Más oscuro, más cubierto\.$/);
  const opacidades = await page.locator('#mapa .mapa-nubes rect.celda-nube').evaluateAll((rs) => [...new Set(rs.map((r) => r.getAttribute('fill-opacity')))].sort());
  assert.deepEqual(opacidades, ['0.08', '0.68'], 'más oscuro donde más cubre (10 % y 90 %, × 0,75)');
  await page.selectOption('#mapa-nubes-capa', 'altas');
  assert.match(await page.textContent('#mapa-nubes-texto'), /^Nubes altas · .* cubren de media un 60 %/);
  await page.locator('#mapa-nubes-hora').fill('12');
  await page.selectOption('#mapa-nubes-capa', 'volar');
  assert.match(await page.textContent('#mapa-nubes-texto'), /^Dónde se puede volar/);
  // (Las de 7 días con varios puntos son las de las trazas de los trabajos, más arriba.)
  const multi = pedidasMeteo.filter((u) => new URL(u).searchParams.get('latitude').includes(',') && new URL(u).searchParams.get('forecast_days') !== '7');
  assert.equal(multi.filter((u) => u.includes('models=')).length, 1, 'el de «dónde volar», con el acuerdo entre modelos');
  assert.equal(multi.length, 3, `una vez por tipo de mapa (y el acuerdo); cambiar capa u hora no vuelve a pedir: ${multi.map((u) => `${new URL(u).searchParams.get('hourly').slice(0, 20)} lat0=${new URL(u).searchParams.get('latitude').split(',')[0]}`).join(' | ')}`);
  await page.locator('#mapa-nubes').uncheck();
  assert.equal(await page.locator('#mapa .mapa-nubes rect.celda-nube').count(), 0);
  // Una capa que falla no deja esa parte por pedida: al moverse se vuelve a intentar.
  enaireMapa.urbanaCaida = true;
  await page.locator('#mapa [data-zoom="1"]').click(); // z15: dos más que lo pedido, se pide otra vez
  await page.locator('#zonas-mapa').filter({ hasText: 'Faltan las capas: Urbana.' }).waitFor();
  const conFallo = formasPedidas.length;
  await page.mouse.move(centroX, centroY);
  await page.mouse.down();
  await page.mouse.move(centroX + 20, centroY, { steps: 2 });
  await page.mouse.up();
  await page.waitForTimeout(700);
  assert.ok(formasPedidas.length > conFallo, 'con Urbana caída, un arrastre vuelve a pedir');
  enaireMapa.urbanaCaida = false;
  // Una respuesta que llega tarde no pinta zonas cuando ya se ha alejado el mapa.
  for (let i = 0; i < 6; i++) await page.locator('#mapa [data-zoom="-1"]').click(); // z9
  enaireMapa.lento = true;
  await page.waitForTimeout(500); // la de z9 ya está en camino (tarda 1,5 s)
  await page.locator('#mapa [data-zoom="-1"]').click(); // z8: lejos
  await page.waitForTimeout(2200);
  assert.match(await page.textContent('#zonas-mapa'), /^Acerca el mapa/);
  assert.equal(await page.locator('#mapa .mapa-zonas path').count(), 0, 'nada pintado en z8');
  enaireMapa.lento = false;
  if (process.env.CAPTURA_MAPA) await page.locator('#panel-mapa').screenshot({ path: process.env.CAPTURA_MAPA });
  if (process.env.CAPTURA_MAPA_NUBES) {
    await page.locator('#mapa-nubes').check();
    await page.locator('#mapa .mapa-nubes rect.celda-nube').first().waitFor();
    await page.locator('#panel-mapa').screenshot({ path: process.env.CAPTURA_MAPA_NUBES });
    await page.locator('#mapa-nubes').uncheck();
  }
  await page.locator('#btn-usar-punto').click();
  await page.locator('#nombre-lugar').filter({ hasText: 'Punto del mapa' }).waitFor();
  assert.equal(await page.locator('#dlg-lugar').isVisible(), false);
  await page.locator('#ahora .cartel').waitFor();

  // Despliegue sin órbitas (CelesTrak no deja entrar a GitHub): el móvil las
  // pide él mismo, las guarda y, si CelesTrak cae, tira de las guardadas.
  gnssVacio = true;
  const ctx2 = await navegador.newContext({ timezoneId: 'Europe/Madrid', locale: 'es-ES', viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await ctx2.addInitScript(() => {
    if (!localStorage.getItem('drone-forecast:lugar'))
      localStorage.setItem('drone-forecast:lugar', JSON.stringify({ nombre: 'Getafe', zona: '', lat: 40.3057, lon: -3.7329 }));
  });
  const p2 = await ctx2.newPage();
  p2.on('pageerror', (e) => errores.push(e.message));
  for (const r of ['https://api.open-meteo.com/**', 'https://services.swpc.noaa.gov/**']) await p2.route(r, (x) => x.fulfill({ json: r.includes('noaa') ? [] : meteo() }));
  let pedidasCelestrak = 0;
  const omm = (k) => ({ OBJECT_NAME: `SAT ${k}`, EPOCH: new Date(ahora).toISOString().replace('Z', ''), MEAN_MOTION: 2.00563, ECCENTRICITY: 0.005, INCLINATION: 55, RA_OF_ASC_NODE: (k % 6) * 60, ARG_OF_PERICENTER: 0, MEAN_ANOMALY: Math.floor(k / 6) * 90 + (k % 6) * 15 });
  await p2.route('https://celestrak.org/**', (x) => {
    pedidasCelestrak++;
    return x.request().url().includes('gps-ops') ? x.fulfill({ json: Array.from({ length: 24 }, (_, k) => omm(k)) }) : x.fulfill({ status: 503, body: '' });
  });
  await p2.route('https://servais.enaire.es/**', (x) => x.abort());
  await p2.goto(url);
  await p2.locator('#fuentes').filter({ hasText: /24 órbitas de CelesTrak/ }).waitFor({ state: 'attached' });
  await p2.locator('#zonas .zonas-resumen.sin-dato').filter({ hasText: 'No se pudo consultar ENAIRE' }).waitFor();
  assert.match(await p2.textContent('#ahora [data-factor="satelites"] .c-valor'), /^\d+$/);
  const antes = pedidasCelestrak;
  await p2.unroute('https://celestrak.org/**');
  await p2.route('https://celestrak.org/**', (x) => x.abort());
  await p2.reload();
  await p2.locator('#fuentes').filter({ hasText: /24 órbitas guardadas/ }).waitFor({ state: 'attached' });
  assert.equal(antes, 4, 'una petición por constelación');
  gnssVacio = false;

  // Ubicación permitida: el botón pone «Mi ubicación» y descarga su previsión.
  const ctx3 = await navegador.newContext({ timezoneId: 'Europe/Madrid', locale: 'es-ES', viewport: { width: 390, height: 844 }, serviceWorkers: 'block', permissions: ['geolocation'], geolocation: { latitude: 40.3057, longitude: -3.7329, accuracy: 1500 } });
  const p3 = await ctx3.newPage();
  p3.on('pageerror', (e) => errores.push(e.message));
  for (const r of ['https://api.open-meteo.com/**', 'https://services.swpc.noaa.gov/**', 'https://celestrak.org/**']) await p3.route(r, (x) => x.fulfill({ json: r.includes('open-meteo') ? meteo() : [] }));
  await p3.route('https://servais.enaire.es/**', (x) => x.fulfill({ json: { features: [] } }));
  await p3.goto(url);
  await p3.getByRole('button', { name: 'Usar mi ubicación' }).first().click();
  await p3.locator('#nombre-lugar').filter({ hasText: 'Mi ubicación' }).waitFor();
  await p3.locator('#ahora .grande').filter({ hasText: /volar|precaución|No vueles/ }).waitFor();
  await p3.locator('#zonas .zonas-resumen.ok').filter({ hasText: 'No consta en ninguna zona UAS' }).waitFor();
  // Solo una posición por antenas (±1,5 km): se dice, y que las zonas pueden no cuadrar.
  await p3.locator('#aviso').filter({ hasText: 'Ubicación aproximada (±1,5 km)' }).waitFor();

  // Carrera: la previsión del lugar anterior llega tarde y no pisa la del nuevo.
  const ctx4 = await navegador.newContext({ timezoneId: 'Europe/Madrid', locale: 'es-ES', viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await ctx4.addInitScript(() => {
    if (!localStorage.getItem('drone-forecast:lugar'))
      localStorage.setItem('drone-forecast:lugar', JSON.stringify({ nombre: 'Lento', zona: '', lat: 40.3, lon: -3.7 }));
  });
  const p4 = await ctx4.newPage();
  p4.on('pageerror', (e) => errores.push(e.message));
  for (const r of ['https://services.swpc.noaa.gov/**', 'https://celestrak.org/**', 'https://servais.enaire.es/**']) await p4.route(r, (x) => x.fulfill({ json: r.includes('enaire') ? { features: [] } : [] }));
  await p4.route('https://api.open-meteo.com/**', async (x) => {
    const lento = x.request().url().includes('latitude=40.3000');
    const m = meteo();
    m.hourly.temperature_2m = m.hourly.temperature_2m.map(() => (lento ? 18 : 31));
    if (lento) await new Promise((r) => setTimeout(r, 1500));
    await x.fulfill({ json: m });
  });
  await p4.route('https://geocoding-api.open-meteo.com/**', (x) => x.fulfill({ json: { results: [] } }));
  await p4.goto(url);
  await p4.locator('#btn-lugar').click();
  await p4.fill('#txt-buscar', '1.5, 1.5');
  await p4.press('#txt-buscar', 'Enter');
  await p4.locator('[data-res="0"]').click();
  await p4.waitForTimeout(2500);
  assert.match(await p4.textContent('#nombre-lugar'), /1\.5000, 1\.5000/);
  assert.match(await p4.textContent('#ahora'), /31 °C/, 'la previsión es la del lugar nuevo');
  assert.doesNotMatch(await p4.textContent('#ahora'), /18 °C/, 'la del anterior, que llegó tarde, no la pisa');

  // Por partes (0.61.0): sin nada guardado, la previsión principal se pinta
  // en cuanto llega, sin esperar a los escenarios (que aquí no contestan
  // hasta que se les deja); luego afina y el aviso se va.
  {
    const ctxP = await navegador.newContext({ timezoneId: 'Europe/Madrid', locale: 'es-ES', viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await ctxP.addInitScript(() => localStorage.setItem('drone-forecast:lugar', JSON.stringify({ nombre: 'Partes', zona: '', lat: 40.3, lon: -3.7 })));
    const pP = await ctxP.newPage();
    pP.on('pageerror', (e) => errores.push(e.message));
    for (const r of ['https://services.swpc.noaa.gov/**', 'https://celestrak.org/**', 'https://servais.enaire.es/**']) await pP.route(r, (x) => x.fulfill({ json: r.includes('enaire') ? { features: [] } : [] }));
    await pP.route('https://api.open-meteo.com/**', (x) => x.fulfill({ json: x.request().url().includes('/elevation') ? { elevation: Array(17).fill(650) } : meteo() }));
    const colgadas = [];
    await pP.route('https://ensemble-api.open-meteo.com/**', (x) => colgadas.push(x));
    await pP.goto(url);
    await pP.locator('#ahora .grande').filter({ hasText: /volar|precaución|No vueles/ }).waitFor({ timeout: 5000 });
    await pP.locator('#aviso').filter({ hasText: 'Comparando con los demás modelos' }).waitFor();
    assert.ok(colgadas.length > 0, 'los escenarios, aún en camino');
    for (const x of colgadas.splice(0)) await x.abort();
    await pP.unroute('https://ensemble-api.open-meteo.com/**');
    await pP.waitForFunction(() => !document.querySelector('#aviso')?.textContent.includes('Comparando'));
    // Ya completa: se guarda, y al volver no se pinta «a medias».
    assert.ok(await pP.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith('drone-forecast:cache'))), 'guardada para la próxima');
    // Al día siguiente, con la de ayer guardada: la principal nueva sale sin
    // esperar a los escenarios.
    await pP.evaluate(() => {
      const c = JSON.parse(localStorage.getItem('drone-forecast:cache'));
      c[0].guardado -= 20 * 3600000;
      localStorage.setItem('drone-forecast:cache', JSON.stringify(c));
    });
    await pP.route('https://ensemble-api.open-meteo.com/**', (x) => colgadas.push(x));
    await pP.reload();
    await pP.locator('#aviso').filter({ hasText: 'Comparando con los demás modelos' }).waitFor({ timeout: 5000 });
    assert.doesNotMatch(await pP.textContent('#aviso'), /previsión guardada/);
    for (const x of colgadas.splice(0)) await x.abort().catch(() => {});
    await ctxP.close();
  }

  // METAR (0.61.0): Getafe mide 16 kt y los modelos daban 2 m/s allí: la hora
  // de ahora va corregida, se dice de dónde sale y el Diagnóstico cuenta qué
  // fuente contestó.
  {
    const ctxM = await navegador.newContext({ timezoneId: 'Europe/Madrid', locale: 'es-ES', viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await ctxM.addInitScript(() => localStorage.setItem('drone-forecast:lugar', JSON.stringify({ nombre: 'Getafe', zona: '', lat: 40.3, lon: -3.73 })));
    const pM = await ctxM.newPage();
    pM.on('pageerror', (e) => errores.push(e.message));
    for (const r of ['https://services.swpc.noaa.gov/**', 'https://celestrak.org/**', 'https://servais.enaire.es/**']) await pM.route(r, (x) => x.fulfill({ json: r.includes('enaire') ? { features: [] } : [] }));
    await pM.route('https://api.open-meteo.com/**', (x) => {
      const u = x.request().url();
      if (u.includes('/elevation')) return x.fulfill({ json: { elevation: Array(17).fill(650) } });
      if (u.includes('models=') && u.includes('past_days=1')) {
        const t = meteo().hourly.time;
        return x.fulfill({ json: { hourly: { time: t, wind_speed_10m_ecmwf_ifs025: t.map(() => 2), wind_speed_10m_gfs_seamless: t.map(() => 2), wind_speed_10m_icon_seamless: t.map(() => 2) } } });
      }
      return x.fulfill({ json: meteo() });
    });
    const dd = (n) => String(n).padStart(2, '0');
    const ob = new Date(Date.now() - 10 * 60000);
    const raw = `LEGT ${dd(ob.getUTCDate())}${dd(ob.getUTCHours())}${dd(ob.getUTCMinutes())}Z 24016KT CAVOK 20/05 Q1018=`;
    await pM.route('https://mesonet.agron.iastate.edu/**', (x) => x.fulfill({ json: { data: [{ station: 'LEGT', raw }] }, headers: { 'access-control-allow-origin': '*' } }));
    await pM.goto(url);
    const fila = pM.locator('#ahora [data-factor="observado"]');
    await fila.waitFor({ timeout: 10000 });
    assert.match(await fila.textContent(), /Medido en Getafe/);
    assert.match(await fila.textContent(), /LEGT, a \d+ km, hace \d+ min: la previsión daba allí 8 km\/h/);
    assert.match(await fila.textContent(), /Sopla bastante más de lo previsto/);
    await pM.locator('[data-vista="ajustes"]').click();
    await pM.getByRole('button', { name: 'Diagnóstico' }).click();
    assert.match(await pM.inputValue('#txt-diagnostico'), /METAR LEGT: proxy bloqueada · iem ok · metno bloqueada · awc bloqueada · medido 8\.2 m\/s hace \d+ min, modelos 2\.2 → \+6\.0 m\/s/);
    await ctxM.close();
  }

  // Auditoría de la 0.61.0: un GPS que llega tarde, el almacenamiento lleno,
  // un sitio nuevo sin cobertura, el mapa al cambiar de sitio y dos ventanas.
  {
    const ctxA = await navegador.newContext({ timezoneId: 'Europe/Madrid', locale: 'es-ES', viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    const manana = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    await ctxA.addInitScript((dia) => {
      // El GPS contesta cuando la prueba quiera.
      const g = { getCurrentPosition: (ok) => (window.__gps = ok), watchPosition: (ok) => ((window.__gps = ok), 1), clearWatch: () => {} };
      Object.defineProperty(navigator, 'geolocation', { value: g, configurable: true });
      if (localStorage.getItem('drone-forecast:lugar')) return;
      localStorage.setItem('drone-forecast:lugar', JSON.stringify({ nombre: 'Getafe', zona: '', lat: 40.3, lon: -3.73 }));
      const t = { nombre: 'Obra B', lugar: { nombre: 'Sitio B', lat: 40.5, lon: -3.7 }, tipo: 'general', desde: dia, hasta: dia, horaInicio: 9, horaFin: 14, jornadas: 1, horasJornada: 2, fraccionable: false, exclusivo: false, ajustes: {}, planes: [] };
      localStorage.setItem('drone-forecast:trabajos', JSON.stringify([{ ...t, id: 'tb' }]));
      const ms = Math.floor(Date.now() / 3600000) * 3600000 + 3 * 3600000;
      localStorage.setItem('drone-forecast:planes', JSON.stringify([{ id: 'plan-lejos', ms, horas: 1, lugar: { nombre: 'Lejos', lat: 42.1, lon: -4.2 }, zona: 'Europe/Madrid', nota: '', ajustes: {}, estado: 'ok' }]));
    }, manana);
    const pA = await ctxA.newPage();
    pA.on('pageerror', (e) => errores.push(e.message));
    for (const r of ['https://services.swpc.noaa.gov/**', 'https://celestrak.org/**', 'https://servais.enaire.es/**']) await ctxA.route(r, (x) => x.fulfill({ json: r.includes('enaire') ? { features: [] } : [] }));
    let sinRed = false;
    let pedidasA = 0;
    let sinOrbitas = true;
    await ctxA.route('**/data/gnss.json', (x) => (sinOrbitas ? x.abort() : x.fulfill({ json: { actualizado: new Date().toISOString(), satelites: [{ nombre: 'GPS-1', constelacion: 'GPS', epoca: Date.now() - 3600000, n: 2.0056, e: 0.01, i: 55, raan: 1, argp: 2, M: 3 }] } })));
    await ctxA.route('https://api.open-meteo.com/**', (x) => {
      if (sinRed) return x.abort();
      const u = x.request().url();
      if (u.includes('/elevation')) return x.fulfill({ json: { elevation: Array(17).fill(650) } });
      if (!u.includes('models=')) pedidasA++;
      return x.fulfill({ json: meteo() });
    });
    const posicion = () => pA.evaluate(() => window.__gps({ coords: { latitude: 36.72, longitude: -4.42, accuracy: 5 }, timestamp: Date.now() }));
    const guardado = (k) => pA.evaluate((c) => JSON.parse(localStorage.getItem(`drone-forecast:${c}`)), k);
    await pA.goto(url);
    await pA.locator('#ahora .cartel').waitFor();

    // «Actualizar» sin cobertura no borra lo que se sabía de un plan en otro
    // sitio; y las órbitas que no llegaron al abrir se vuelven a pedir.
    const plan = pA.locator('#planes').filter({ hasText: /Verde|Ámbar|Rojo/ });
    await plan.waitFor();
    sinRed = true;
    sinOrbitas = false;
    await pA.click('#btn-recargar');
    await pA.locator('#aviso').filter({ hasText: 'No se pudo descargar' }).waitFor();
    assert.match(await pA.textContent('#aviso'), /no hay cobertura o el servicio no contesta\.[^]*previsión guardada (ahora mismo|hace )/, 'sin red: en castellano y con la edad de lo que se ve');
    await pA.locator('#fuentes').filter({ hasText: '1 órbitas' }).waitFor({ state: 'attached' });
    assert.match(await pA.textContent('#planes'), /Verde|Ámbar|Rojo/);
    assert.doesNotMatch(await pA.textContent('#planes'), /No se pudo/);
    sinRed = false;
    await pA.evaluate(() => window.dispatchEvent(new Event('online')));

    // En una traza, el doble clic (acercar) marca un punto, no dos; el derecho, ninguno.
    await pA.click('#pestana-trabajos');
    await pA.locator('[data-accion="nuevo-trabajo"]').first().click();
    await pA.check('input[name="trab-forma"][value="traza"]', { force: true });
    await pA.locator('#trab-mapa').dblclick({ position: { x: 80, y: 80 } });
    assert.equal(await pA.locator('#trab-mapa circle').count(), 1);
    await pA.locator('#trab-mapa').click({ position: { x: 140, y: 60 }, button: 'right' });
    assert.equal(await pA.locator('#trab-mapa circle').count(), 1);
    await pA.locator('#trab-mapa').click({ position: { x: 140, y: 100 } });
    assert.equal(await pA.locator('#trab-mapa circle').count(), 2);
    await pA.click('[data-accion="cerrar-trabajo"]');

    // El GPS pedido en «Nuevo trabajo» no mueve el trabajo que se abre después.
    await pA.click('#pestana-trabajos');
    await pA.locator('[data-accion="nuevo-trabajo"]').first().click();
    await pA.click('[data-accion="trab-gps"]');
    await pA.waitForFunction(() => window.__gps);
    await pA.click('[data-accion="cerrar-trabajo"]');
    await pA.click('[data-editar-trabajo="tb"]');
    await posicion();
    await pA.waitForTimeout(100);
    await pA.click('#form-trabajo button[type="submit"]');
    assert.deepEqual((await guardado('trabajos')).map((t) => t.lugar.lat), [40.5], 'el trabajo sigue en su sitio');

    // Con «He volado» abierto, un GPS que llega no cambia de sitio.
    await pA.click('#pestana-prevision');
    await pA.evaluate(() => (window.__gps = null));
    await pA.click('#btn-gps');
    await pA.waitForFunction(() => window.__gps);
    await pA.click('#ahora [data-accion="volado"]');
    await posicion();
    // Y con el almacenamiento lleno, el diálogo no se cierra como si nada.
    await pA.evaluate(() => {
      window.__set = Storage.prototype.setItem;
      Storage.prototype.setItem = () => {
        throw new DOMException('lleno', 'QuotaExceededError');
      };
    });
    await pA.check('#form-vuelo input[value="bien"]');
    await pA.click('#form-vuelo button[type="submit"]');
    await pA.locator('#vuelo-error').filter({ hasText: 'No se ha guardado' }).waitFor();
    assert.ok(await pA.locator('#dlg-vuelo').evaluate((d) => d.open));
    await pA.evaluate(() => (Storage.prototype.setItem = window.__set));
    await pA.click('#form-vuelo button[type="submit"]');
    assert.equal((await guardado('diario'))[0].lugar.nombre, 'Getafe', 'el vuelo, donde decía el diálogo');

    // Sitio nuevo sin cobertura: al volver la red se pide solo.
    await pA.click('#pestana-prevision');
    await pA.click('#btn-lugar');
    await pA.click('#btn-mapa');
    await pA.locator('#mapa').click({ position: { x: 100, y: 100 } });
    assert.equal(await pA.locator('#btn-usar-punto').isDisabled(), false);
    sinRed = true;
    await pA.fill('#txt-buscar', '41.39, 2.16');
    await pA.press('#txt-buscar', 'Enter');
    await pA.click('[data-res="0"]');
    await pA.locator('#aviso').filter({ hasText: 'No se pudo descargar' }).waitFor();
    sinRed = false;
    pedidasA = 0;
    await pA.evaluate(() => window.dispatchEvent(new Event('online')));
    await pA.locator('#ahora .cartel').waitFor();
    assert.equal(pedidasA > 0, true);
    // El mapa ya no guarda el punto del sitio anterior.
    await pA.click('#btn-lugar');
    assert.equal(await pA.locator('#btn-usar-punto').isDisabled(), true);

    // Dos ventanas con lo mismo guardado: ninguna pisa los favoritos de la otra.
    const pB = await ctxA.newPage();
    await pB.goto(url);
    await pB.locator('#ahora .cartel').waitFor();
    await pB.click('#btn-lugar');
    await pB.click('[data-accion="guardar-fav"]');
    await pA.locator('#favoritos [data-fav]').waitFor({ timeout: 5000 }).catch(() => {});
    await pA.fill('#txt-buscar', '40.31, -3.72');
    await pA.press('#txt-buscar', 'Enter');
    await pA.click('[data-res="0"]');
    await pA.locator('#ahora .cartel').waitFor();
    await pA.click('#btn-lugar');
    await pA.click('[data-accion="guardar-fav"]');
    assert.equal((await guardado('favoritos')).length, 2);
    // Al quitar uno, el foco no se pierde.
    await pA.click('[data-quitar="0"]');
    assert.equal(await pA.evaluate(() => document.activeElement !== document.body), true);
    await ctxA.close();
  }

  // Auditoría (17-12-2026): búsqueda lenta que pisaba a la nueva, «Nubes por
  // altura» que tras un fallo se descargaba sin fin, y sin cobertura un
  // reintento por minuto que además cerraba la gráfica abierta.
  {
    const ctxA = await navegador.newContext({ timezoneId: 'Europe/Madrid', locale: 'es-ES', viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    const pA = await ctxA.newPage();
    pA.on('pageerror', (e) => errores.push(e.message));
    let sinRed = false;
    let previsiones = 0;
    let altura = 0;
    await pA.route('https://api.open-meteo.com/**', (r) => {
      const u = r.request().url();
      if (u.includes('geopotential')) {
        altura++;
        return r.abort();
      }
      if (!u.includes('models=') && !u.includes('/v1/elevation')) previsiones++;
      if (sinRed) return r.abort();
      return r.fulfill({ json: meteo() });
    });
    await pA.route('https://geocoding-api.open-meteo.com/**', async (r) => {
      const q = new URL(r.request().url()).searchParams.get('name');
      if (q === 'Lento') await new Promise((ok) => setTimeout(ok, 1500));
      return r.fulfill({ json: { results: [{ name: q, admin1: 'X', country: 'España', latitude: 40.3, longitude: -3.7 }] } });
    });
    await pA.route('https://servais.enaire.es/**', (r) => r.fulfill({ json: { features: [] } }));
    for (const r of ['https://services.swpc.noaa.gov/**', 'https://celestrak.org/**']) await pA.route(r, (x) => x.fulfill({ json: [] }));
    await pA.clock.install();
    await pA.goto(url);
    await pA.getByText('¿Dónde vas a volar?').waitFor();
    await pA.getByRole('button', { name: 'Buscar lugar' }).click();
    await pA.fill('#txt-buscar', 'Lento');
    await pA.press('#txt-buscar', 'Enter');
    await pA.waitForTimeout(100);
    await pA.fill('#txt-buscar', 'Rapido');
    await pA.press('#txt-buscar', 'Enter');
    await pA.locator('#resultados').filter({ hasText: 'Rapido' }).waitFor();
    await pA.waitForTimeout(2000);
    assert.match(await pA.textContent('#resultados'), /Rapido/, 'la búsqueda lenta no pisa a la nueva');
    await pA.locator('[data-res="0"]').click();
    await pA.locator('#ahora .cartel').waitFor();
    await pA.locator('details.mas-altura summary').click();
    await pA.locator('details.mas-altura').filter({ hasText: 'No se pudieron descargar' }).waitFor();
    await pA.waitForTimeout(1500);
    assert.equal(altura, 1, `nubes por altura: ${altura} peticiones tras un fallo`);
    await pA.locator('details.mas-grafica summary').click();
    sinRed = true;
    const antes = previsiones;
    await pA.clock.runFor(41 * 60000);
    await pA.waitForTimeout(500);
    assert.ok(previsiones - antes <= 3, `sin cobertura, ${previsiones - antes} descargas en 10 min`);
    assert.equal(await pA.locator('details.mas-grafica[open]').count(), 1, 'la gráfica abierta sigue abierta');
    await ctxA.close();
  }

  // Previsión caducada (sin cobertura y con lo guardado de hace días): no se
  // enseña una hora vieja como si fuera «ahora».
  const ctx5 = await navegador.newContext({ timezoneId: 'Europe/Madrid', locale: 'es-ES', viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await ctx5.addInitScript(() => {
    localStorage.setItem('drone-forecast:lugar', JSON.stringify({ nombre: 'Viejo', zona: '', lat: 40.3, lon: -3.7 }));
  });
  const p5 = await ctx5.newPage();
  p5.on('pageerror', (e) => errores.push(e.message));
  for (const r of ['https://services.swpc.noaa.gov/**', 'https://celestrak.org/**', 'https://servais.enaire.es/**']) await p5.route(r, (x) => x.fulfill({ json: r.includes('enaire') ? { features: [] } : [] }));
  await p5.route('https://api.open-meteo.com/**', (x) => {
    const m = meteo();
    m.hourly.time = m.hourly.time.map((t) => t - 10 * 86400);
    return x.fulfill({ json: m });
  });
  await p5.goto(url);
  await p5.locator('#ahora .grande').filter({ hasText: 'Sin previsión para ahora' }).waitFor();
  assert.equal(await p5.locator('#ahora [data-accion="recargar"]').count(), 1);

  // Ordenador: pestañas a la izquierda, previsión en dos columnas y atajos de teclado.
  {
    const ctxE = await navegador.newContext({ timezoneId: 'Europe/Madrid', locale: 'es-ES', viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
    await ctxE.addInitScript(() => {
      if (!localStorage.getItem('drone-forecast:lugar')) localStorage.setItem('drone-forecast:lugar', JSON.stringify({ nombre: 'Escritorio', zona: '', lat: 40.3, lon: -3.7 }));
    });
    const pE = await ctxE.newPage();
    pE.on('pageerror', (e) => errores.push(e.message));
    await pE.route('https://api.open-meteo.com/**', (x) => x.fulfill({ json: meteo() }));
    for (const r of ['https://services.swpc.noaa.gov/**', 'https://celestrak.org/**']) await pE.route(r, (x) => x.fulfill({ json: [] }));
    await pE.route('https://servais.enaire.es/**', (x) => x.fulfill({ json: { features: [] } }));
    await pE.goto(url);
    await pE.locator('#ahora .cartel').waitFor();
    await pE.locator('#horas tr.hora').first().waitFor();
    const caja = async (sel) => pE.locator(sel).first().boundingBox();
    const [nav, ahora, horas, dias] = [await caja('.pestanas'), await caja('#ahora'), await caja('#horas'), await caja('#dias')];
    assert.ok(nav.x === 0 && nav.width < 120 && nav.height > 800, `pestañas a la izquierda: ${JSON.stringify(nav)}`);
    assert.ok(horas.x > ahora.x + ahora.width, 'la tabla de horas, a la derecha del veredicto');
    assert.ok(horas.y < ahora.y + ahora.height, 'y a la vez en pantalla');
    assert.ok(horas.y < 900, 'la semana entera cabe encima de la tabla');
    assert.equal(await pE.locator('.col-ahora > #zonas, .col-ahora > #checklist').count(), 2, 'zonas y lista de antes de despegar, bajo el veredicto');
    // Las barras de todos los días, a la misma escala: empiezan y acaban igual.
    const barras = await pE.locator('#dias .d-barra').evaluateAll((bs) => bs.map((b) => [b.children.length, Math.round(b.getBoundingClientRect().x), Math.round(b.getBoundingClientRect().width)].join()));
    assert.equal(new Set(barras).size, 1, `24 celdas y el mismo ancho: ${barras}`);
    assert.ok(await pE.locator('#horas .solo-raton').isVisible(), 'con ratón, la pista habla de las flechas');
    assert.equal(await pE.locator('#pestana-diario').getAttribute('aria-keyshortcuts'), '3');
    // Atajos: 2 → Trabajos; 1 → Previsión; → el día siguiente; L, el lugar.
    await pE.evaluate(() => document.activeElement?.blur());
    await pE.keyboard.press('2');
    assert.equal(await pE.locator('#pestana-trabajos').getAttribute('aria-selected'), 'true');
    await pE.keyboard.press('1');
    assert.equal(await pE.locator('#pestana-prevision').getAttribute('aria-selected'), 'true');
    await pE.evaluate(() => document.activeElement?.blur());
    await pE.keyboard.press('ArrowRight');
    assert.equal(await pE.locator('#dias .dia').nth(1).getAttribute('aria-pressed'), 'true', '→ pasa a mañana');
    await pE.keyboard.press('ArrowLeft');
    assert.equal(await pE.locator('#dias .dia').first().getAttribute('aria-pressed'), 'true');
    await pE.keyboard.press('l');
    assert.ok(await pE.locator('#dlg-lugar').isVisible(), 'L abre el lugar');
    await pE.keyboard.type('2');
    assert.equal(await pE.locator('#pestana-prevision').getAttribute('aria-selected'), 'true', 'escribiendo, los números son números');
    await pE.locator('#dlg-lugar [value="cerrar"]').click();
    // El diálogo de un trabajo, ancho y con un mapa grande.
    await pE.locator('#pestana-trabajos').click();
    await pE.locator('[data-accion="nuevo-trabajo"]').click();
    await pE.locator('#trab-mapa .mapa-zoom').waitFor();
    const [dlg, mapaT] = [await caja('#dlg-trabajo'), await caja('#trab-mapa')];
    assert.ok(dlg.width > 760 && mapaT.height > 400, `diálogo ${dlg.width} px, mapa ${mapaT.height} px de alto`);
    await ctxE.close();
  }

  // Almacenamiento roto (otra versión, a medias, a mano): la app arranca igual.
  const ctxR = await navegador.newContext({ timezoneId: 'Europe/Madrid', locale: 'es-ES', viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await ctxR.addInitScript(() => {
    if (sessionStorage.getItem('sembrado')) return;
    sessionStorage.setItem('sembrado', '1');
    localStorage.setItem('drone-forecast:ajustes', 'null');
    localStorage.setItem('drone-forecast:lugar', JSON.stringify({ nombre: 'Roto', lat: 'x', lon: 3 }));
    localStorage.setItem('drone-forecast:favoritos', '"no es una lista"');
  });
  const pR = await ctxR.newPage();
  const erroresR = [];
  pR.on('pageerror', (e) => erroresR.push(e.message));
  let enaireCae = true;
  // Casa, en lo alto de un cerro: 100 m sobre lo que hay a 1 km.
  await pR.route('https://api.open-meteo.com/**', (x) =>
    x.fulfill({ json: x.request().url().includes('/v1/elevation') ? { elevation: [800, ...Array(8).fill(700), ...Array(8).fill(780)] } : meteo() }),
  );
  await pR.route('https://services.swpc.noaa.gov/**', (x) => x.fulfill({ json: [] }));
  await pR.route('https://celestrak.org/**', (x) => x.fulfill({ json: [] }));
  await pR.route('https://servais.enaire.es/**', (x) => (enaireCae ? x.fulfill({ status: 503, body: '' }) : x.fulfill({ json: { features: [] } })));
  await pR.goto(url);
  await pR.locator('#nombre-lugar').filter({ hasText: 'Elegir lugar' }).waitFor();
  assert.deepEqual(erroresR, [], 'con el almacén roto no revienta');

  // Dos lugares con red: los dos quedan guardados para cuando no la haya.
  const elegir = async (lat, lon, nombre) => {
    await pR.evaluate(([la, lo, n]) => localStorage.setItem('drone-forecast:lugar', JSON.stringify({ nombre: n, zona: '', lat: la, lon: lo })), [lat, lon, nombre]);
    await pR.reload();
    await pR.locator('#ahora .grande').filter({ hasText: /volar|precaución|No vueles/ }).waitFor();
  };
  await elegir(40.3, -3.7, 'Casa');
  // ENAIRE no respondió: al volver la conexión se pregunta otra vez, sin esperar.
  await pR.locator('#zonas').filter({ hasText: /ENAIRE/ }).waitFor();
  assert.equal(await pR.locator('#zonas .zonas-resumen.ok').count(), 0);
  enaireCae = false;
  await pR.evaluate(() => window.dispatchEvent(new Event('online')));
  await pR.locator('#zonas .zonas-resumen.ok').filter({ hasText: 'No consta en ninguna zona UAS' }).waitFor();
  // El cerro acelera el viento: lo dice el perfil de la hora y el diagnóstico.
  await pR.locator('#horas tr.hora').first().locator('button').click();
  assert.match(await pR.textContent('#horas .perfil-viento li.vuelo'), /\(por el relieve\)/);
  await pR.locator('[data-vista="ajustes"]').click();
  await pR.getByRole('button', { name: 'Diagnóstico' }).click();
  assert.match(await pR.inputValue('#txt-diagnostico'), /Relieve: 100 m sobre el entorno · pendiente 10 % · viento \+16 %/);
  await pR.keyboard.press('Escape');
  await pR.locator('[data-vista="prevision"]').click();
  await elegir(41.65, -0.88, 'Campo');
  await pR.route('https://api.open-meteo.com/**', (x) => x.abort());
  await elegir(40.3, -3.7, 'Casa');
  await pR.locator('#aviso').filter({ hasText: 'No se pudo descargar' }).waitFor();
  assert.equal(await pR.locator('#ahora .grande').filter({ hasText: /volar|precaución|No vueles/ }).count(), 1, 'sin red, la de casa sigue guardada aunque luego se mirara otro sitio');
  await ctxR.close();

  // El instalador de verdad (sin bloquear): con Periodic Background Sync se
  // registra el de tipo módulo, guarda la app para abrir sin red y, al
  // despertar, avisa de la ventana verde de mañana en un favorito.
  const ctx6 = await navegador.newContext({ timezoneId: 'Europe/Madrid', locale: 'es-ES', viewport: { width: 390, height: 844 } });
  await ctx6.grantPermissions(['notifications'], { origin: url.replace(/\/$/, '') });
  const tranquilo = () => {
    const m = meteo();
    for (const k of ['wind_speed_10m', 'wind_speed_80m', 'wind_speed_120m', 'wind_speed_180m']) m.hourly[k] = m.hourly[k].map(() => 3);
    return m;
  };
  await ctx6.route('https://api.open-meteo.com/**', (x) => x.fulfill({ json: tranquilo() }));
  for (const r of ['https://services.swpc.noaa.gov/**', 'https://celestrak.org/**']) await ctx6.route(r, (x) => x.fulfill({ json: [] }));
  await ctx6.route('https://servais.enaire.es/**', (x) => x.fulfill({ json: { features: [] } }));
  await ctx6.addInitScript(() => {
    localStorage.setItem('drone-forecast:favoritos', JSON.stringify([{ nombre: 'Getafe', zona: 'Madrid', lat: 40.3, lon: -3.73 }]));
    localStorage.setItem('drone-forecast:aviso', 'true');
    localStorage.setItem('drone-forecast:lugar', JSON.stringify({ nombre: 'Getafe', zona: 'Madrid', lat: 40.3, lon: -3.73 }));
    // Con los 24 satélites de prueba se ven unos 7: el aviso usa estos ajustes, no los de fábrica.
    localStorage.setItem('drone-forecast:ajustes', JSON.stringify({ minSats: 4 }));
    // Como si se hubiera activado en este móvil: el navegador lo tiene registrado
    // (Chromium sin instalar la app no deja registrarlo de verdad).
    if (window.PeriodicSyncManager) PeriodicSyncManager.prototype.getTags = async () => ['aviso-ventana'];
  });
  const p6 = await ctx6.newPage();
  p6.on('pageerror', (e) => errores.push(e.message));
  await p6.goto(url);
  const sw6 = await p6.evaluate(async () => (await navigator.serviceWorker.ready).active.scriptURL);
  assert.match(sw6, /\/sw-modulo\.js$/, 'en Chromium va el instalador con aviso');
  assert.ok(await p6.evaluate(async () => (await (await caches.open((await caches.keys()).find((k) => k.startsWith('drone-forecast-')))).keys()).length >= 25), 'el de tipo módulo también guarda la app');
  // La página le deja al instalador favoritos y ajustes.
  for (let i = 0; i < 40; i++) {
    const n = await p6.evaluate(async () => {
      const r = await caches.match(new URL('aviso-config.json', location.href).href, { cacheName: 'df-aviso' });
      return r ? ((await r.json()).favoritos ?? []).length : 0;
    });
    if (n === 1) break;
    assert.ok(i < 39, 'la página no le ha dejado los favoritos al instalador');
    await p6.waitForTimeout(250);
  }
  const cdp = await ctx6.newCDPSession(p6);
  const registros = new Promise((ok) => cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => e.registrations.length && ok(e.registrations)));
  await cdp.send('ServiceWorker.enable');
  const [reg6] = await registros;
  await cdp.send('ServiceWorker.dispatchPeriodicSyncEvent', { origin: url.replace(/\/$/, ''), registrationId: reg6.registrationId, tag: 'aviso-ventana' });
  // getNotifications() es asíncrona: se pregunta hasta que llega (15 s como mucho).
  let notif;
  for (let i = 0; i < 60 && !notif; i++) {
    [notif] = await p6.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => ({ titulo: n.title, cuerpo: n.body })));
    if (!notif) await p6.waitForTimeout(250);
  }
  assert.ok(notif, 'el instalador no ha avisado');
  assert.equal(notif.titulo, 'Mañana se puede volar en Getafe');
  assert.match(notif.cuerpo, /^Getafe: \d\d:00–\d\d:00 \(\d+ h\)$/);
  // Activado en otro móvil (una copia importada): aquí no está registrado, así
  // que se apaga y se dice, en vez de enseñarlo activo sin que avise nunca.
  {
    const ctx7 = await navegador.newContext({ timezoneId: 'Europe/Madrid', locale: 'es-ES', viewport: { width: 390, height: 844 } });
    await ctx7.grantPermissions(['notifications'], { origin: url.replace(/\/$/, '') });
    await ctx7.route('https://api.open-meteo.com/**', (x) => x.fulfill({ json: meteo() }));
    for (const r of ['https://services.swpc.noaa.gov/**', 'https://celestrak.org/**']) await ctx7.route(r, (x) => x.fulfill({ json: [] }));
    await ctx7.route('https://servais.enaire.es/**', (x) => x.fulfill({ json: { features: [] } }));
    await ctx7.addInitScript(() => {
      localStorage.setItem('drone-forecast:aviso', 'true');
      if (window.PeriodicSyncManager) PeriodicSyncManager.prototype.getTags = async () => [];
    });
    const p7 = await ctx7.newPage();
    p7.on('pageerror', (e) => errores.push(e.message));
    await p7.goto(url);
    await p7.waitForFunction(() => localStorage.getItem('drone-forecast:aviso') === 'false', null, { timeout: 15000 });
    assert.match(await p7.textContent('#estado-aviso'), /no lo tiene registrado[^]*Vuelve a activarlo/);
    assert.equal(await p7.locator('#aj-aviso').isChecked(), false);
    await ctx7.close();
  }
  // Hasta cuándo aguanta lo de ahora: a las 10:30 en calma y a las 13:00, rachas.
  {
    const ctxH = await navegador.newContext({ timezoneId: 'Europe/Madrid', locale: 'es-ES', viewport: { width: 320, height: 700 }, serviceWorkers: 'block' });
    await ctxH.route(/^https:/, (x) => {
      const u = new URL(x.request().url());
      return u.hostname === 'api.open-meteo.com' && u.pathname.endsWith('/forecast') ? x.fulfill({ json: respuestaOpenMeteo({ viento: 3, racha: (k) => (k % 24 < 13 ? 4 : 25) }) }) : x.abort();
    });
    // Las órbitas de la prueba son de hoy, no de la fecha fija: sin ellas.
    await ctxH.route('**/data/gnss.json', (x) => x.abort());
    await ctxH.addInitScript(() => localStorage.setItem('drone-forecast:lugar', JSON.stringify({ nombre: 'Madrid', zona: '', lat: 40.4168, lon: -3.7038 })));
    const pH = await ctxH.newPage();
    pH.on('pageerror', (e) => errores.push(e.message));
    await pH.clock.setFixedTime(AHORA);
    await pH.goto(url);
    await pH.locator('#ahora .cartel').waitFor();
    assert.match(await pH.textContent('#ahora .cartel .hasta'), /^Así hasta las 13:00; luego, no volar: rachas \d+ km\/h$/);
    assert.match(await pH.textContent('#anuncio'), /Así hasta las 13:00/, 'el lector de pantalla también lo oye');
    assert.ok(await pH.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'cabe a 320 px');
    // A las 14:30 ya está en rojo: no hay nada que aguante.
    await pH.clock.setFixedTime(AHORA + 4 * 3600000);
    await pH.reload();
    await pH.locator('#ahora.no .cartel').waitFor();
    assert.equal(await pH.locator('#ahora .hasta').count(), 0);
    await ctxH.close();
  }
  // Próxima ventana: dice el día y las horas, y tocarla lleva a ese día.
  const proxima = p6.locator('#ahora .ventana-hoy button');
  assert.match(await proxima.textContent(), /^(Hoy|Mañana) · \d\d:00–\d\d:00 ›$/);
  const diaProxima = await proxima.getAttribute('data-dia');
  await proxima.click();
  assert.equal(await p6.locator('#dias .dia.activo').getAttribute('data-dia'), diaProxima, 'lleva al día de la ventana');

  // Mañana tiene ventana verde: sus horas llevan la raya de «mejor ventana».
  await p6.locator('#dias .dia').nth(1).click();
  const enVentana = p6.locator('#horas tr.en-ventana');
  assert.ok((await enVentana.count()) >= 2, 'horas de la mejor ventana marcadas');
  assert.equal(await p6.locator('#horas tr.en-ventana:not(.ok)').count(), 0, 'en una ventana verde todas sus horas son verdes');
  assert.equal(await p6.locator('#horas tr.en-ventana.v-ok').count(), await enVentana.count());

  // Sin red, la app abre desde lo guardado por el instalador.
  await ctx6.setOffline(true);
  await p6.reload();
  await p6.locator('#ahora').waitFor();
  // Versión nueva: con un instalador ya al mando, el relevo saca el aviso con su botón.
  assert.ok(await p6.locator('#actualizar').isHidden());
  assert.ok(await p6.evaluate(() => Boolean(navigator.serviceWorker.controller)), 'la página ya la controla el instalador');
  await p6.locator('h2').first().click();
  await p6.evaluate(() => navigator.serviceWorker.dispatchEvent(new Event('controllerchange')));
  await p6.locator('#actualizar').filter({ hasText: 'Hay una versión nueva' }).waitFor();

  // ---------- Fotogrametría y simulador de sol ----------
  {
    const ctxS = await navegador.newContext({ timezoneId: 'Europe/Madrid', locale: 'es-ES', viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
    await ctxS.route('https://**', (x) => x.abort());
    await ctxS.route('https://api.open-meteo.com/**', (x) => x.fulfill({ json: meteo() }));
    // Un bloque de 5 plantas de 16 × 20 m a unos 12 m al sur del punto.
    let catastroCae = true;
    let alturaBloque = 0; // 0: el IGN no contesta
    await ctxS.route('https://wcs-mds.idee.es/**', (x) => {
      if (!alturaBloque) return x.fulfill({ status: 500, body: '' });
      const q = new URL(x.request().url()).searchParams;
      const [a, b, c] = q.get('BBOX').split(',').map(Number);
      const lado = (c - a) / 150;
      const k = 1 / Math.cos((40.3 * Math.PI) / 180);
      const edif = q.get('COVERAGE') === 'mdsn_e025';
      const z = (i, j) => { const e = ((i - 74.5) * lado) / k, n = ((74.5 - j) * lado) / k; return edif && Math.abs(e) < 8 && n > -32 && n < -12 ? alturaBloque : !edif && e > 40 && e < 46 && n > 40 && n < 46 ? 9 : 0; };
      x.fulfill({ headers: { 'access-control-allow-origin': '*' }, body: `ncols 150\nnrows 150\nxllcorner ${a}\nyllcorner ${b}\ncellsize ${lado}\n${Array.from({ length: 150 }, (_, j) => Array.from({ length: 150 }, (_, i) => z(i, j).toFixed(3)).join(' ')).join('\n')}\n` });
    });
    await ctxS.route('https://ovc.catastro.meh.es/**', (x) => {
      if (catastroCae) return x.fulfill({ status: 500, body: '' });
      const [a, b, c, d] = new URL(x.request().url()).searchParams.get('bbox').split(',').map(Number);
      const [cx, cy] = [(a + c) / 2, (b + d) / 2];
      const k = 1 / Math.cos((40.3 * Math.PI) / 180); // metros de Mercator por metro
      const p = [[-8, -32], [8, -32], [8, -12], [-8, -12], [-8, -32]].map(([e, n]) => `${cx + e * k} ${cy + n * k}`).join(' ');
      x.fulfill({ headers: { 'access-control-allow-origin': '*' }, body: `<?xml version="1.0"?><gml:FeatureCollection><bu-ext2d:BuildingPart gml:id="x"><gml:Surface srsName="urn:ogc:def:crs:EPSG::3857"><gml:posList srsDimension="2" count="5"> ${p}</gml:posList></gml:Surface><bu-ext2d:numberOfFloorsAboveGround>5</bu-ext2d:numberOfFloorsAboveGround></bu-ext2d:BuildingPart></gml:FeatureCollection>` });
    });
    await ctxS.addInitScript(() => {
      localStorage.setItem('drone-forecast:lugar', JSON.stringify({ nombre: 'Getafe', zona: 'Madrid', lat: 40.3, lon: -3.73 }));
      if (!localStorage.getItem('drone-forecast:ajustes')) localStorage.setItem('drone-forecast:ajustes', JSON.stringify({ modo: 'profesional', mision: 'fotogrametria', dron: 'm3e', altitud: 100 }));
    });
    try {
      const pS = await ctxS.newPage();
      pS.on('pageerror', (e) => errores.push(e.message));
      await pS.goto(url);
      await pS.locator('#ahora .cartel').waitFor();
      await pS.locator('#dias .dia').nth(1).click();
      assert.match(await pS.textContent('#foto h2'), /Sol y sombras · Mañana/);
      assert.match(await pS.textContent('#foto-resumen'), /El sol llega a su punto más alto a las \d\d:\d\d, con \d+°/);
      assert.ok((await pS.locator('#foto-horas tbody tr').count()) >= 8, 'una fila por hora de sol');
      assert.match(await pS.locator('#foto-horas tbody tr').nth(3).textContent(), /\d+° (E|SE|S)/);
      // Las cuentas: M3E a 100 m, GSD de 2,69 cm; se guardan al cambiar.
      await pS.locator('#foto .mas-cuentas summary').click();
      assert.match(await pS.textContent('#foto-cuentas'), /2,69 cm/);
      await pS.locator('#foto-hectareas').fill('20');
      await pS.locator('#foto-hectareas').press('Tab');
      await pS.selectOption('#foto-camara', 'propia');
      assert.ok(await pS.locator('#foto-p-focal').isVisible());
      assert.deepEqual(await pS.evaluate(() => { const f = JSON.parse(localStorage.getItem('drone-forecast:ajustes')).foto; return [f.hectareas, f.camara]; }), [20, 'propia']);
      // El simulador: en el ordenador, el mapa y los mandos, uno al lado del otro.
      await pS.locator('#foto [data-accion="simulador-sol"]').click();
      const [mS, dS] = [await pS.locator('#sol-mapa').boundingBox(), await pS.locator('.sol-panel').boundingBox()];
      assert.ok(mS.width > 800 && mS.height > 500 && dS.x >= mS.x + mS.width, `mapa grande y mandos a la derecha: ${JSON.stringify([mS, dS])}`);
      await pS.locator('#sol-fecha').fill('2026-06-21');
      await pS.locator('#sol-momentos button', { hasText: 'Sol más alto' }).click();
      assert.match(await pS.textContent('#sol-datos'), /73,\d°/, 'mediodía de junio en Madrid');
      assert.match(await pS.textContent('#sol-datos'), /hacia el norte/);
      const sombraS = () => pS.locator('.s-sombra').evaluate((l) => Math.hypot(l.x2.baseVal.value - l.x1.baseVal.value, l.y2.baseVal.value - l.y1.baseVal.value));
      const corta = await sombraS();
      assert.ok((await pS.locator('.mapa-sol').boundingBox()).width > 800, 'el dibujo del sol llena el mapa');
      await pS.locator('#sol-fecha').fill('2026-12-21');
      assert.ok((await sombraS()) > corta * 4, 'en diciembre, a la misma hora, la sombra es mucho más larga');
      // Vienen activadas. Si no llega nada se dice, y queda la altura a mano.
      assert.ok(await pS.locator('#sol-edificios').isChecked());
      await pS.locator('#sol-edificios-estado', { hasText: 'No han llegado las alturas (HTTP 500)' }).waitFor();
      assert.ok(await pS.locator('#sol-objeto').isVisible());
      const otraVez = async (texto) => { await pS.locator('#sol-edificios').uncheck(); await pS.locator('#sol-edificios').check(); await pS.locator('#sol-edificios-estado', { hasText: texto }).waitFor(); };
      // Solo el IGN (Catastro caído): a cuadros, con sus alturas.
      alturaBloque = 15;
      await otraVez('El Catastro no contesta');
      assert.ok((await pS.locator('.s-celda').getAttribute('d')).length > 20);
      assert.equal(await pS.locator('#sol-objeto').isVisible(), false, 'con alturas medidas no se pide ninguna');
      catastroCae = false;
      await pS.locator('#sol-edificios').uncheck();
      await pS.evaluate(() => document.querySelector('#dlg-sol').close());
      await pS.reload();
      await pS.locator('#foto [data-accion="simulador-sol"]').click();
      assert.equal(await pS.locator('#sol-edificios').isChecked(), false, 'se acuerda de que se quitaron');
      await pS.locator('#sol-fecha').fill('2026-12-21');
      await pS.locator('#sol-momentos button', { hasText: 'Sol más alto' }).click();
      await pS.locator('#sol-edificios').check();
      await pS.locator('#sol-edificios-estado', { hasText: /^Alturas medidas, a 150 m a la redonda\.$/ }).waitFor();
      assert.ok((await pS.locator('.s-arbol').getAttribute('d')).length > 20, 'los árboles');
      assert.match(await pS.textContent('#sol-datos'), /En el puntoA la sombra[^]*Sol directo\d\d:\d\d–\d\d:\d\d, \d\d:\d\d–\d\d:\d\d/, 'en diciembre a mediodía, tapado: sol por la mañana y por la tarde');
      const tinta = () => pS.locator('.mapa-sombras').evaluate((l) => { const d = l.getContext('2d').getImageData(0, 0, l.width, l.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) n += d[i] > 128; return n; });
      const invierno = await tinta();
      await pS.locator('#sol-fecha').fill('2026-06-21');
      assert.match(await pS.textContent('#sol-datos'), /En el puntoAl sol/);
      const verano = await tinta();
      assert.ok(verano > 0 && invierno > verano * 2.5, `sombra dibujada, mucho más larga en diciembre: ${invierno} y ${verano}`);
      const antesS = await pS.textContent('#sol-reloj');
      await pS.locator('#sol-marcha').click();
      await pS.waitForFunction((a) => document.querySelector('#sol-reloj').textContent !== a, antesS);
      await pS.locator('#sol-marcha', { hasText: 'Parar' }).click();
      await pS.setViewportSize({ width: 360, height: 780 });
      assert.ok(await pS.evaluate(() => { const d = document.querySelector('#dlg-sol'); return d.scrollWidth <= d.clientWidth + 1; }), 'en el móvil no se desborda');
      await pS.locator('#dlg-sol button[value="cerrar"]').click();
      assert.ok(await pS.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'la tarjeta de fotogrametría cabe a 360 px');
    } finally {
      await ctxS.close();
    }
  }

  // ---------- Versión nueva de verdad ----------
  // Se instala una versión, se «publica» otra y se vuelve a abrir. Con los dos
  // instaladores: el de módulo no se enteraba nunca (arreglado en 0.64.1).
  for (const modulo of [true, false]) {
    const cual = modulo ? 'sw-modulo.js' : 'sw.js';
    const ctxV = await navegador.newContext({ timezoneId: 'Europe/Madrid', locale: 'es-ES' });
    await ctxV.route('https://**', (x) => x.abort());
    if (!modulo) await ctxV.addInitScript(() => delete ServiceWorkerRegistration.prototype.periodicSync);
    const abrir = async () => {
      const p = await ctxV.newPage();
      p.on('pageerror', (e) => errores.push(e.message));
      await p.goto(url);
      return p;
    };
    try {
      versionServida = '0.0.1';
      let pV = await abrir();
      assert.match(await pV.evaluate(async () => (await navigator.serviceWorker.ready).active.scriptURL), new RegExp(`/${cual.replace('.', '\\.')}$`));
      await pV.waitForFunction(() => navigator.serviceWorker.controller);
      assert.match(await pV.textContent('#version'), /0\.0\.1/);
      await pV.close();
      // Sin tocar nada, se recarga sola en la nueva.
      versionServida = '0.0.2';
      pV = await abrir();
      await pV.waitForFunction(() => /0\.0\.2/.test(document.querySelector('#version')?.textContent), null, { timeout: 15000 });
      // Si ya se está usando, no: se busca a mano y sale el botón.
      await pV.locator('#pestana-ajustes').click();
      await pV.locator('#btn-buscar-version').click();
      await pV.locator('#estado-version').filter({ hasText: 'Tienes la última: v0.0.2' }).waitFor();
      versionServida = '0.0.3';
      await pV.locator('#btn-buscar-version').click();
      await pV.locator('#btn-actualizar').click({ timeout: 15000 });
      await pV.waitForFunction(() => /0\.0\.3/.test(document.querySelector('#version')?.textContent), null, { timeout: 15000 });
    } finally {
      versionServida = null;
      await ctxV.close();
    }
  }

  // ---------- Modo moto ----------
  {
    const ctxM = await navegador.newContext({ timezoneId: 'Europe/Madrid', locale: 'es-ES', viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    const enaireM = [];
    const variosM = [];
    const consensoM = [];
    const conjuntoAntes = pedidasConjunto.length;
    const dronM = [];
    await ctxM.route('https://api.open-meteo.com/**', (x) => {
      const lats = new URL(x.request().url()).searchParams.get('latitude').split(',');
      if (x.request().url().includes('models=')) consensoM.push(x.request().url());
      if (lats.length === 1) return x.fulfill({ json: meteo() });
      variosM.push(lats.length);
      // A lo largo de la ruta: por la tarde (desde las 12 UTC) llueve fuerte en todos los puntos.
      return x.fulfill({ json: lats.map((la) => {
        const m = meteo();
        // Por la hora UTC, no por la posición en la lista: si no, la prueba
        // depende de a qué hora se lance.
        const tarde = (t) => new Date(t * 1000).getUTCHours() >= 12 || Number(la) > 42; // y en el norte, a todas horas
        m.hourly.precipitation = m.hourly.time.map((t) => (tarde(t) ? 5 : 0));
        m.hourly.precipitation_probability = m.hourly.time.map((t) => (tarde(t) ? 90 : 5));
        m.hourly.weather_code = m.hourly.time.map((t) => (tarde(t) ? 63 : 1));
        return m;
      }) });
    });
    await ctxM.route('https://servais.enaire.es/**', (x) => (enaireM.push(x.request().url()), x.fulfill({ json: { features: [] } })));
    for (const r of ['https://services.swpc.noaa.gov/**', 'https://celestrak.org/**', 'https://tile.openstreetmap.org/**']) await ctxM.route(r, (x) => (r.includes('tile') ? x.abort() : (dronM.push(r), x.fulfill({ json: [] }))));
    // Las órbitas de respaldo (data/gnss.json) también son solo del dron.
    ctxM.on('request', (q) => q.url().includes('data/gnss.json') && dronM.push(q.url()));
    await ctxM.addInitScript(() => {
      if (sessionStorage.getItem('moto-iniciado')) return;
      sessionStorage.setItem('moto-iniciado', '1');
      localStorage.setItem('drone-forecast:lugar', JSON.stringify({ nombre: 'Getafe', zona: 'Madrid', lat: 40.3, lon: -3.73 }));
      localStorage.setItem('drone-forecast:ajustes', JSON.stringify({ moto: { velocidad: 80 } }));
    });
    const pm = await ctxM.newPage();
    pm.on('pageerror', (e) => errores.push(e.message));
    // El enlace /moto/ abre la app ya en moto, y lo deja elegido.
    await pm.goto(`${url}moto/`);
    await pm.waitForURL(/\?uso=moto$/);
    await pm.locator('#ahora .cartel').waitFor();
    assert.equal(await pm.evaluate(() => JSON.parse(localStorage.getItem('drone-forecast:ajustes')).uso), 'moto');
    assert.equal(await pm.getAttribute('link[rel="manifest"]', 'href'), 'manifest-moto.webmanifest', 'instalada desde aquí es Moto Forecast');
    assert.equal(await pm.getAttribute('link[rel="icon"]', 'href'), 'icons/moto.svg');
    const manifiesto = await pm.evaluate(async () => (await fetch('manifest-moto.webmanifest')).json());
    assert.equal(manifiesto.start_url, './?uso=moto');
    assert.equal(manifiesto.name, 'Moto Forecast');
    for (const i of manifiesto.icons) assert.equal(await pm.evaluate(async (src) => (await fetch(src)).status, i.src), 200, i.src);
    // La app entera cambia de cara: título, color, pestañas y textos.
    assert.equal(await pm.evaluate(() => document.documentElement.dataset.uso), 'moto');
    assert.equal(await pm.title(), 'Moto Forecast');
    assert.ok(await pm.locator('#pestana-rutas').isVisible(), 'en moto está la pestaña Rutas');
    for (const sel of ['#pestana-trabajos', '#pestana-diario', '#zonas', '#planes', '#checklist', '.perfil:not(.perfil-moto)']) assert.ok(await pm.locator(sel).first().isHidden(), `${sel} no se ve en moto`);
    assert.ok(await pm.locator('.perfil-moto').isVisible());
    assert.equal(await pm.inputValue('#moto-velocidad'), '80');
    assert.match(await pm.textContent('#ahora .grande'), /^(Buen momento para rodar|Rueda con precaución|Mejor no salir)$/);
    assert.match(await pm.textContent('#ahora .cuando'), /en moto a 80 km\/h$/);
    assert.equal(await pm.locator('#ahora [data-accion="volado"], #ahora [data-accion="planificar"], #ahora .zonas-fila').count(), 0, 'nada de dron en el cartel');
    // Los factores son los de la moto, sin satélites ni Kp.
    const nombres = await pm.locator('#ahora .condicion .c-nombre').allTextContents();
    assert.ok(nombres.includes('Hielo en la carretera') && nombres.includes('Frío en marcha'), nombres.join(', '));
    assert.ok(!nombres.some((n) => /Satélites|Kp|Techo/.test(n)), nombres.join(', '));
    assert.deepEqual(await pm.locator('#horas thead th').allTextContents().then((t) => t.slice(2)), ['Viento', 'Racha', '°C', 'Lluvia', 'Cielo']);
    assert.equal(enaireM.length, 0, 'en moto no se consulta ENAIRE');
    assert.equal(consensoM.length, 0, 'en moto no se pide el consenso de modelos');
    assert.equal(pedidasConjunto.length, conjuntoAntes, 'ni los escenarios del viento');
    assert.deepEqual(dronM, [], 'en moto no se descargan Kp ni órbitas');
    // El diálogo del lugar habla de moto, y su mapa no consulta ENAIRE.
    await pm.click('#btn-lugar');
    assert.equal((await pm.locator('#titulo-lugar').innerText()).trim(), 'Lugar');
    await pm.click('#btn-mapa');
    assert.ok(await pm.locator('.leyenda-mapa').isHidden(), 'sin la leyenda de zonas UAS');
    assert.match(await pm.textContent('#punto-mapa'), /sitio que quieras mirar/);
    const cajaMapa = await pm.locator('#mapa').boundingBox();
    await pm.mouse.click(cajaMapa.x + cajaMapa.width / 2, cajaMapa.y + cajaMapa.height / 2);
    await pm.waitForTimeout(400);
    assert.equal(enaireM.length, 0, 'tocar el mapa en moto no consulta ENAIRE');
    assert.equal(await pm.locator('#btn-usar-punto').isDisabled(), false);
    await pm.keyboard.press('Escape');

    // Una ruta importada de un GPX: Getafe → Toledo, unos 60 km.
    await pm.click('#pestana-rutas');
    assert.match(await pm.textContent('#lista-rutas'), /Aún no tienes rutas/);
    await pm.click('[data-accion="nueva-ruta"]');
    await pm.fill('#ruta-nombre', 'A Toledo');
    const trk = Array.from({ length: 21 }, (_, k) => `<trkpt lat="${(40.3 - k * 0.022).toFixed(4)}" lon="${(-3.73 - k * 0.0145).toFixed(4)}"/>`).join('');
    await pm.setInputFiles('#ruta-fichero', { name: 'toledo.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from(`<?xml version="1.0"?><gpx><trk><trkseg>${trk}</trkseg></trk></gpx>`) });
    await pm.locator('#ruta-resumen').filter({ hasText: /km/ }).waitFor();
    await pm.click('#form-ruta button[type="submit"]');
    const tarjeta = pm.locator('#lista-rutas .ruta');
    await tarjeta.locator('.ruta-veredicto').waitFor();
    assert.equal(await tarjeta.locator('h3').textContent(), 'A Toledo');
    assert.match(await tarjeta.locator('.ruta-datos').textContent(), /^\d+ km · .* a 80 km\/h con paradas$/);
    assert.ok(variosM.length >= 1 && variosM[0] >= 2, 'el tiempo de varios puntos de la ruta en una sola descarga');
    // La mejor salida de cada día esquiva la lluvia de la tarde: sale y llega por la mañana.
    const salidas = tarjeta.locator('.ruta-salidas [data-ruta-salida]');
    assert.ok((await salidas.count()) >= 5, 'una mejor salida por día');
    const ms = Number(await salidas.nth(1).getAttribute('data-ms'));
    assert.ok(new Date(ms).getUTCHours() < 12, `mañana sale a las ${new Date(ms).toISOString()}`);
    await salidas.nth(1).click();
    assert.match(await tarjeta.locator('.ruta-veredicto strong').textContent(), /^✓ Saliendo el .*: Buen momento$/);
    // Saliendo a las 13 UTC, todo el camino con lluvia fuerte.
    // Las horas que se comparan son las de ese día, y cada una con su lluvia.
    const horasDia = tarjeta.locator('.ruta-horas button');
    const tarde = await horasDia.evaluateAll((bs) => bs.findIndex((x) => new Date(Number(x.dataset.ms)).getUTCHours() === 13));
    assert.match(await horasDia.nth(tarde).textContent(), /lluvia 90 %/);
    await horasDia.nth(tarde).click();
    assert.equal(await horasDia.nth(tarde).getAttribute('aria-pressed'), 'true');
    assert.ok(await horasDia.nth(tarde).evaluate((x) => x === document.activeElement), 'repintar no pierde el foco');
    assert.ok(await horasDia.nth(tarde).evaluate((x) => { const [a, b] = [x.getBoundingClientRect(), x.parentElement.getBoundingClientRect()]; return a.left >= b.left - 1 && a.right <= b.right + 1; }), 'ni mueve la tira de horas');
    assert.ok(await pm.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'las tiras se deslizan: la página no se ensancha');
    // El tiempo por el camino: abierto en la ruta recién creada, y al tocarlo dice los números de ese sitio.
    const camino = tarjeta.locator('.camino');
    assert.ok(await camino.isVisible());
    assert.match(await camino.textContent(), /probabilidad de hasta el 90 %/);
    assert.match(await camino.locator('.camino-viento').textContent(), /^\d+ % del camino con viento de cara, \d+ % de costado y \d+ % a favor\.$/);
    const grafica = camino.locator('.camino-graficas svg').nth(2);
    await grafica.scrollIntoViewIfNeeded();
    const cg = await grafica.boundingBox();
    await pm.mouse.click(cg.x + cg.width - 4, cg.y + cg.height / 2);
    assert.match(await camino.locator('.camino-punto').textContent(), /Llegada · \d\d:\d\d .*lluvia 90 %.*viento \d+ km\/h de costado por la izquierda · rachas/);
    assert.equal(await camino.locator('.cursor[visibility="visible"]').count(), 5, 'la misma raya en todas las gráficas');
    // La vuelta: los mismos sitios al revés, sin descargar nada, y el viento por el otro lado.
    const descargas = variosM.length;
    await tarjeta.locator('[data-invertir-ruta]').click();
    assert.match(await tarjeta.locator('.ruta-sentido').textContent(), /Viaje de vuelta/);
    assert.match(await tarjeta.locator('.ruta-tramos').textContent(), /de costado por la derecha/);
    assert.equal(variosM.length, descargas);
    await tarjeta.locator('[data-invertir-ruta]').click();
    assert.ok(await pm.locator('#cual-ruta').isHidden(), 'con una sola ruta no hay nada que comparar');
    assert.match(await tarjeta.locator('.ruta-veredicto').getAttribute('class'), /\b(no|precaucion)\b/);
    assert.match(await tarjeta.locator('.ruta-veredicto').textContent(), /lluvia/i);
    // En el mapa, cada tramo con su color: saliendo a las 13 UTC, toda la ruta con lluvia.
    await tarjeta.locator('details[data-plegar$=":mapa"] > summary').click();
    const trozos = tarjeta.locator('.mapa-ruta-tarjeta .ruta-trozo');
    await trozos.first().waitFor({ state: 'attached' });
    const clasesTarde = await trozos.evaluateAll((xs) => xs.map((x) => x.getAttribute('class')));
    assert.ok(clasesTarde.length >= 1 && clasesTarde.every((c) => /t-(no|precaucion)/.test(c)), clasesTarde.join(', '));
    assert.equal(await tarjeta.locator('.mapa-ruta-tarjeta .ruta-borde').count(), 1, 'con su borde claro debajo');
    assert.equal(await tarjeta.locator('.mapa-ruta-tarjeta .ruta-extremo').count(), 2, 'solo salida y llegada marcadas');
    assert.ok((await tarjeta.locator('.mapa-ruta-tarjeta .mapa-flechas .flecha').count()) >= 2, 'con las flechas del viento');
    assert.match(await tarjeta.locator('.mapa-ruta-tarjeta .ruta-trozo').first().getAttribute('d'), /^M[\d.-]+ [\d.-]+L/);
    // Al elegir la mejor salida de la mañana, el mismo mapa (no uno nuevo) se pone en verde.
    await tarjeta.locator('.mapa-ruta-tarjeta').evaluate((x) => (x.dataset.marcaPrueba = '1'));
    await salidas.nth(1).click();
    assert.ok(await tarjeta.locator('details[data-plegar$=":mapa"]').evaluate((x) => x.open), 'el mapa sigue abierto tras repintar');
    assert.equal(await tarjeta.locator('.mapa-ruta-tarjeta').getAttribute('data-marca-prueba'), '1', 'es el mismo mapa, con su zoom');
    const clasesManana = await tarjeta.locator('.mapa-ruta-tarjeta .ruta-trozo').evaluateAll((xs) => xs.map((x) => x.getAttribute('class')));
    assert.deepEqual(clasesManana, ['ruta-trozo t-ok'], 'saliendo por la mañana, toda la ruta en verde');
    // Tramo a tramo, de dónde te da el viento: la ruta baja hacia el SSO y el viento es de levante.
    assert.match(await tarjeta.locator('.ruta-tramos').textContent(), /viento \d+ km\/h de costado por la izquierda/);
    assert.equal(await pm.evaluate(() => JSON.parse(localStorage.getItem('drone-forecast:rutas')).length), 1);
    // Compartir la ruta (con quien sales a rodar), con la salida elegida.
    await pm.evaluate(() => {
      navigator.share = async (d) => {
        window.__rutaCompartida = d;
      };
    });
    await tarjeta.locator('[data-compartir-ruta]').click();
    const rc = await pm.evaluate(() => window.__rutaCompartida);
    assert.equal(rc.title, 'Moto Forecast · A Toledo');
    // Va elegida la mejor salida de mañana (seca): en verde y sin línea de «ojo».
    assert.match(rc.text, /^🏍️ A Toledo · \d+ km · \d+ min a 80 km\/h\nSaliendo el [^\n]+ a las \d\d:00: ✓ buen momento, llegada hacia las \d\d:\d\d\nMejor salida: [^\n]+\nhttp:\/\/127\.0\.0\.1:\d+\/\?uso=moto$/u);

    // Al recargar sigue en moto y con su ruta.
    await pm.reload();
    await pm.locator('#ahora .cartel').waitFor();
    assert.equal(await pm.title(), 'Moto Forecast');
    await pm.click('#pestana-rutas');
    await pm.locator('#lista-rutas .ruta .ruta-veredicto').waitFor();
    // Con otra ruta por el norte, donde no para de llover: qué ruta hacer, y un toque la elige.
    await pm.evaluate(() => {
      const r = JSON.parse(localStorage.getItem('drone-forecast:rutas'));
      localStorage.setItem('drone-forecast:rutas', JSON.stringify([{ ...r[0], id: 'norte', nombre: 'Norte <b>x</b>', puntos: [{ lat: 43.2, lon: -4 }, { lat: 43.4, lon: -3.8 }] }, ...r]));
    });
    await pm.reload();
    await pm.locator('#ahora .cartel').waitFor();
    await pm.click('#pestana-rutas');
    const cual = pm.locator('#cual-ruta .cual-lista [data-ruta-elegir]');
    await cual.nth(1).waitFor();
    assert.ok((await cual.allTextContents()).every((x) => /A Toledo, a las \d\d:00/.test(x)));
    await cual.nth(1).click();
    const elegidaR = pm.locator('#lista-rutas .ruta').nth(1);
    assert.match(await elegidaR.locator('.ruta-veredicto strong').textContent(), /^✓ Saliendo el/);
    assert.ok(await elegidaR.locator('.camino').isVisible());
    assert.equal(await pm.locator('#lista-rutas h3 b').count(), 0, 'el nombre, escapado');

    // De vuelta a dron: vuelve todo lo del dron y se consulta ENAIRE.
    await pm.click('#pestana-ajustes');
    await pm.selectOption('#aj-uso', 'dron');
    assert.equal(await pm.title(), 'Drone Forecast');
    assert.ok(await pm.locator('#pestana-rutas').isHidden());
    assert.ok(await pm.locator('#pestana-trabajos').isVisible());
    await pm.click('#pestana-prevision');
    assert.match(await pm.textContent('#ahora .grande'), /^(Se puede volar|Con precaución|No vueles)$/);
    assert.equal(await pm.locator('#ahora [data-accion="volado"]').count(), 1);
    await pm.waitForFunction(() => document.querySelector('#zonas') && !document.querySelector('#zonas').hidden);
    assert.ok(enaireM.length > 0, 'en dron sí se consulta ENAIRE');
    await pm.waitForFunction(() => true);
    for (let i = 0; i < 40 && !consensoM.length; i++) await pm.waitForTimeout(100);
    assert.ok(consensoM.length > 0, 'de vuelta al dron, se pide el consenso');
    assert.ok(dronM.some((u) => u.includes('noaa')), 'y el Kp');
    // Y otra vez a moto desde Ajustes, estando en una pestaña que en moto no existe.
    await pm.click('#pestana-trabajos');
    await pm.click('#pestana-ajustes');
    await pm.click('#pestana-diario');
    await pm.evaluate(() => {
      const s = document.querySelector('#aj-uso');
      s.value = 'moto';
      s.dispatchEvent(new Event('change', { bubbles: true }));
    });
    assert.ok(await pm.locator('#vista-prevision').isVisible(), 'desde Diario salta a Previsión');
    assert.equal(await pm.locator('#vista-diario').isHidden(), true);
    await ctxM.close();
  }

  if (process.env.CAPTURA) await page.screenshot({ path: process.env.CAPTURA, fullPage: true });
  assert.equal(errores.length, 0, errores.join('\n'));
  console.log('ok - interfaz');
} finally {
  await navegador.close();
  srv.close();
}
