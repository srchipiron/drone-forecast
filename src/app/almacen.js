// La persistencia, en un solo sitio. Todo con try/catch: en modo privado o
// con el almacenamiento lleno la app tiene que seguir funcionando.

const P = 'drone-forecast:';

// No empieza por «drone-forecast-»: el instalador borra esas cachés al
// cambiar de versión, y esto tiene que sobrevivir.
const CACHE_AVISO = 'df-aviso';
// Misma carpeta para la página y para el instalador (los dos viven en la raíz de la app).
const URL_AVISO = () => new URL('aviso-config.json', self.location.href).href;

function leer(clave, porDefecto) {
  try {
    const v = localStorage.getItem(P + clave);
    return v === null ? porDefecto : JSON.parse(v);
  } catch {
    return porDefecto;
  }
}

function escribir(clave, valor) {
  try {
    localStorage.setItem(P + clave, JSON.stringify(valor));
    return true;
  } catch {
    return false;
  }
}

// Cuatro lugares: casa y los tres sitios de siempre. Cada previsión de 7 días
// ocupa unos 100-200 kB y el navegador da unos 5 MB para todo.
const CACHE_LUGARES = 4;
// Lo guardado: una lista (desde 0.52) o el objeto suelto de antes.
function previsionesGuardadas() {
  const v = leer('cache', null);
  return (Array.isArray(v) ? v : [v]).filter((c) => c && typeof c === 'object');
}

export const almacen = {
  ajustes: () => leer('ajustes', {}),
  guardarAjustes: (a) => escribir('ajustes', a),
  lugar: () => leer('lugar', null),
  guardarLugar: (l) => escribir('lugar', l),
  favoritos: () => leer('favoritos', []),
  guardarFavoritos: (f) => escribir('favoritos', f),
  // Las últimas previsiones descargadas, una por lugar, para enseñar algo sin
  // cobertura. Antes era una sola: mirar otro sitio con red borraba la de casa.
  cache: (lat, lon) => previsionesGuardadas().find((c) => c.lat === lat && c.lon === lon) ?? null,
  guardarCache(c) {
    let lista = [c, ...previsionesGuardadas().filter((x) => x.lat !== c.lat || x.lon !== c.lon)].slice(0, CACHE_LUGARES);
    // Almacenamiento lleno: se van soltando las más viejas hasta que quepa.
    while (lista.length && !escribir('cache', lista)) lista = lista.slice(0, -1);
    return lista.length > 0;
  },
  // Órbitas bajadas de CelesTrak desde el móvil (unos 20 kB).
  orbitas: () => leer('orbitas', null),
  guardarOrbitas: (o) => escribir('orbitas', o),
  diario: () => leer('diario', []),
  planes: () => leer('planes', []),
  guardarPlanes: (l) => escribir('planes', l),
  trabajos: () => leer('trabajos', []),
  // La agenda del equipo: fechas de los permisos, base y jornada máxima.
  agenda: () => leer('agenda', null),
  guardarAgenda: (a) => escribir('agenda', a),
  // Rutas en moto (modo moto).
  rutas: () => leer('rutas', []),
  guardarRutas: (l) => escribir('rutas', l),
  // La última versión de la que se enseñaron las novedades.
  versionVista: () => leer('version-vista', null),
  guardarVersionVista: (v) => escribir('version-vista', v),
  guardarTrabajos: (l) => escribir('trabajos', l),
  guardarDiario: (d) => escribir('diario', d),
  checklist: () => leer('checklist', { dia: '', hechos: [] }),
  guardarChecklist: (c) => escribir('checklist', c),
  pantalla: () => leer('pantalla', 'auto'),
  guardarPantalla: (v) => escribir('pantalla', v),
  aviso: () => leer('aviso', false) === true,
  guardarAviso: (v) => escribir('aviso', Boolean(v)),
  // La copia de seguridad: lo tuyo, sin cachés (previsión y órbitas se
  // vuelven a bajar) ni lo que se rehace solo.
  todo: () => ({
    ajustes: leer('ajustes', {}),
    lugar: leer('lugar', null),
    favoritos: leer('favoritos', []),
    diario: leer('diario', []),
    planes: leer('planes', []),
    trabajos: leer('trabajos', []),
    agenda: leer('agenda', null),
    rutas: leer('rutas', []),
    pantalla: leer('pantalla', 'auto'),
    aviso: leer('aviso', false) === true,
  }),
  /** Sustituye lo guardado por lo de una copia (ya validada). */
  restaurar: (d) =>
    [
      escribir('ajustes', d.ajustes),
      d.lugar ? escribir('lugar', d.lugar) : true,
      escribir('favoritos', d.favoritos),
      escribir('diario', d.diario),
      escribir('planes', d.planes),
      escribir('trabajos', d.trabajos),
      d.agenda ? escribir('agenda', d.agenda) : true,
      escribir('rutas', d.rutas ?? []),
      escribir('pantalla', d.pantalla),
      escribir('aviso', d.aviso),
    ].every(Boolean),
  // El instalador no ve localStorage: lo que necesita el aviso de ventana
  // (ajustes, favoritos, último día avisado) va también en Cache Storage.
  configAviso: async () => {
    try {
      const r = await caches.match(URL_AVISO(), { cacheName: CACHE_AVISO });
      return r ? await r.json() : null;
    } catch {
      return null;
    }
  },
  guardarConfigAviso: async (c) => {
    try {
      const cache = await caches.open(CACHE_AVISO);
      await cache.put(URL_AVISO(), new Response(JSON.stringify(c), { headers: { 'Content-Type': 'application/json' } }));
      return true;
    } catch {
      return false;
    }
  },
};
