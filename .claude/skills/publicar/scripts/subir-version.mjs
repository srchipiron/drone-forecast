// Sube la versión en los cuatro archivos que la llevan. No toca CHANGELOG.md.
// Uso, desde la raíz del repositorio: node <este archivo> 0.72.0
import { readFileSync, writeFileSync } from 'node:fs';

const nueva = process.argv[2] ?? '';
const partes = (v) => v.split('.').map(Number);
if (!/^\d+\.\d+\.\d+$/.test(nueva)) fallar('Falta la versión, con la forma 0.72.0');
const actual = JSON.parse(readFileSync('package.json', 'utf8')).version;
const [a, b] = [partes(actual), partes(nueva)];
const i = b.findIndex((n, k) => n !== a[k]);
if (i < 0 || b[i] < a[i]) fallar(`${nueva} no es mayor que la actual, ${actual}`);

const sitios = {
  'package.json': (v) => `"version": "${v}"`,
  'src/version.js': (v) => `VERSION = '${v}'`,
  'sw.js': (v) => `const VERSION = '${v}'`,
  'sw-modulo.js': (v) => `import './sw.js?v=${v}'`,
};

// Primero se comprueban todos: o cambian los cuatro o ninguno.
const cambios = Object.entries(sitios).map(([f, linea]) => {
  const s = readFileSync(f, 'utf8');
  if (s.split(linea(actual)).length !== 2) fallar(`${f} no lleva la versión ${actual} una sola vez`);
  return [f, s.replace(linea(actual), linea(nueva))];
});
for (const [f, s] of cambios) writeFileSync(f, s);
console.log(`${actual} → ${nueva}. Falta su entrada en CHANGELOG.md.`);

function fallar(m) {
  console.error(m);
  process.exit(1);
}
