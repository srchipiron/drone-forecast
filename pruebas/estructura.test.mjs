// Guardarraíles de forma: versión documentada, instalador completo y motor puro.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';

const leer = (f) => readFileSync(f, 'utf8');
const pkg = JSON.parse(leer('package.json'));

function recorrer(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? recorrer(p) : [p];
  });
}

test('la versión es la misma en package.json, src/version.js y sw.js, y tiene entrada en el CHANGELOG', () => {
  assert.match(leer('src/version.js'), new RegExp(`'${pkg.version.replace(/\./g, '\\.')}'`));
  assert.match(leer('sw.js'), new RegExp(`const VERSION = '${pkg.version.replace(/\./g, '\\.')}'`));
  assert.match(leer('CHANGELOG.md'), new RegExp(`^## ${pkg.version.replace(/\./g, '\\.')}\\b`, 'm'));
});

test('el instalador precarga todos los módulos de src/ y nada que no exista', () => {
  const sw = leer('sw.js');
  const lista = [...sw.matchAll(/^\s+'([^']+)',$/gm)].map((m) => m[1]);
  for (const f of recorrer('src')) assert.ok(lista.includes(f), `falta ${f} en la precarga de sw.js`);
  for (const f of lista) if (f !== './') assert.ok(existsSync(f), `${f} no existe`);
});

test('el motor no importa de la app ni usa el navegador o Node', () => {
  for (const f of recorrer('src/motor')) {
    const s = leer(f);
    assert.doesNotMatch(s, /from '\.\.\/app\//, `${f} importa de la app`);
    assert.doesNotMatch(s, /from 'node:/, `${f} importa de Node`);
    assert.doesNotMatch(s, /\b(window|document|localStorage|fetch)\b/, `${f} usa el navegador`);
  }
});

test('solo almacen.js toca localStorage y Cache Storage', () => {
  for (const f of recorrer('src/app')) if (!f.endsWith('almacen.js')) assert.doesNotMatch(leer(f), /localStorage|\bcaches\./, f);
});

test('el instalador con aviso lleva dentro el de siempre', () => {
  const m = leer('sw-modulo.js');
  // Con la versión: es lo único que Chrome compara para saber si hay otra nueva.
  const { version } = JSON.parse(leer('package.json'));
  assert.ok(m.includes(`\nimport './sw.js?v=${version}';\n`), `sw-modulo.js tiene que importar sw.js?v=${version}`);
  for (const [, ruta] of m.matchAll(/from '\.\/([^']+)'/g)) assert.ok(existsSync(ruta), `${ruta} no existe`);
});

test('la política de contenido solo deja hablar con las APIs que se usan', () => {
  const csp = leer('index.html').match(/Content-Security-Policy" content="([^"]+)"/)[1];
  assert.match(csp, /script-src 'self'/);
  assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval|\*/);
  const conecta = csp.match(/connect-src ([^;]+)/)[1].split(/\s+/);
  assert.deepEqual(conecta.sort(), ["'self'", 'https://api.open-meteo.com', 'https://ensemble-api.open-meteo.com', 'https://geocoding-api.open-meteo.com', 'https://services.swpc.noaa.gov', 'https://celestrak.org', 'https://servais.enaire.es',
    // Las sombras de los edificios del simulador (edificios.js).
    'https://ovc.catastro.meh.es', 'https://wcs-mds.idee.es',
    // El METAR (metar.js): nuestro intermediario y las tres fuentes directas.
    'https://xaqslurfikonzbesmyru.supabase.co', 'https://mesonet.agron.iastate.edu', 'https://api.met.no', 'https://aviationweather.gov'].sort());
  // Imágenes: las propias y las teselas del mapa de OpenStreetMap, nada más.
  assert.deepEqual(csp.match(/img-src ([^;]+)/)[1].split(/\s+/).sort(), ["'self'", 'data:', 'https://tile.openstreetmap.org'].sort());
});

test('sin estilos en línea (la CSP los bloquearía)', () => {
  assert.doesNotMatch(leer('index.html'), /style="/);
  for (const f of recorrer('src')) assert.doesNotMatch(leer(f), /style="/, f);
});

// Un error de sintaxis en main.js (dos `const` con el mismo nombre) pasaba
// todas las pruebas de node y solo lo pillaba la del navegador: la app se
// quedaba en blanco. Se comprueba la sintaxis de todo lo que se publica.
test('todos los módulos que se publican tienen la sintaxis bien', async () => {
  const { execFileSync } = await import('node:child_process');
  const ficheros = [...recorrer('src').filter((f) => f.endsWith('.js')), ...readdirSync('.').filter((f) => /^sw.*\.js$/.test(f))];
  for (const f of ficheros) {
    try {
      execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
    } catch (e) {
      assert.fail(`${f}: ${String(e.stderr).split('\n').slice(0, 5).join(' ')}`);
    }
  }
});

// sw-modulo.js no se copiaba al publicar: el aviso en segundo plano daba 404
// desde 0.11.0 y en Chrome ni siquiera se instalaba la app sin conexión.
test('se publica todo lo que la página y los instaladores piden', () => {
  const flujo = leer('.github/workflows/desplegar.yml');
  const cp = flujo.match(/^\s*cp -r (.+) _site\/$/m);
  assert.ok(cp, 'no encuentro la línea cp -r … _site/ del despliegue');
  const publicado = cp[1].split(/\s+/);
  const raiz = (ruta) => ruta.replace(/^\.\//, '').split('/')[0];
  const pedidos = new Set(['index.html']);
  // Lo que index.html carga de la propia app (href/src relativos).
  for (const m of leer('index.html').matchAll(/(?:href|src)="(?!https?:|data:|#)([^"]+)"/g)) pedidos.add(raiz(m[1]));
  // Los instaladores que registra la app y lo que precarga sw.js.
  for (const m of leer('src/app/main.js').matchAll(/register\(([^)]*)\)/g)) for (const f of m[1].matchAll(/'([^']+\.js)'/g)) pedidos.add(raiz(f[1]));
  for (const m of leer('sw.js').matchAll(/^\s+'([^']+)',$/gm)) if (m[1] !== './') pedidos.add(raiz(m[1]));
  assert.ok(pedidos.has('sw-modulo.js') && pedidos.has('sw.js'), `la prueba no ve los instaladores: ${[...pedidos]}`);
  for (const f of pedidos) assert.ok(publicado.includes(f), `${f} no se copia a _site en el despliegue`);
});

test('index.html precarga (modulepreload) justo los módulos que importa la app', () => {
  // El grafo de import estáticos desde main.js.
  const vistos = new Set();
  const pila = ['src/app/main.js'];
  while (pila.length) {
    const f = pila.pop();
    if (vistos.has(f)) continue;
    vistos.add(f);
    for (const m of leer(f).matchAll(/^\s*(?:import|export)\s[^;]*?from\s+'(\.[^']+)'/gms)) pila.push(join(dirname(f), m[1]));
  }
  vistos.delete('src/app/main.js');
  const html = leer('index.html');
  const precarga = [...html.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map((m) => m[1]);
  assert.equal(new Set(precarga).size, precarga.length, 'sin repetidos');
  assert.deepEqual([...precarga].sort(), [...vistos].sort());
  assert.ok(html.indexOf('modulepreload') < html.indexOf('<script type="module" src="src/app/main.js">'));
});
