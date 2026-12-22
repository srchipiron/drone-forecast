import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deflateRawSync } from 'node:zlib';
import { leerFicheroTraza } from '../src/app/ficheros.js';

// Un KMZ mínimo: un ZIP con un solo fichero comprimido.
function kmz(nombre, texto) {
  const comp = deflateRawSync(Buffer.from(texto));
  const n = Buffer.from(nombre);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(n.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(comp.length, 20);
  central.writeUInt16LE(n.length, 28);
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0);
  fin.writeUInt16LE(1, 10);
  fin.writeUInt32LE(46 + n.length, 12);
  fin.writeUInt32LE(30 + n.length + comp.length, 16);
  return new Blob([local, n, comp, central, n, fin]);
}

test('KMZ: se abre entero, con acentos, y uno que se infla sin fin se corta', async () => {
  const texto = `<kml>${'ñandú €'.repeat(60000)}</kml>`;
  assert.equal(await leerFicheroTraza(kmz('doc.kml', texto)), texto);
  const bomba = kmz('doc.kml', Buffer.alloc(60 * 1024 * 1024, 32));
  assert.ok(bomba.size < 100000);
  await assert.rejects(leerFicheroTraza(bomba), /demasiado grande al abrirlo/);
});
