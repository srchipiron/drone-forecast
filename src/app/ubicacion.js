// La ubicación del móvil. Antes, cualquier fallo decía «no hay permiso»; en
// Android lo normal es otra cosa: la ubicación del sistema apagada o el GPS
// tardando. Aquí se distingue cada caso y se dice qué tocar.

// Códigos de GeolocationPositionError.
const DENEGADO = 1;
const NO_DISPONIBLE = 2;
const TIEMPO = 3;

export function mensajeUbicacion(error) {
  switch (error?.code) {
    case DENEGADO:
      return (
        'El navegador no tiene permiso para tu ubicación. En Chrome: toca el candado ' +
        '(o ⋮ → Información del sitio) → Permisos → Ubicación → Permitir. Si ya está ' +
        'permitido, revisa en Ajustes de Android → Aplicaciones → Chrome → Permisos → Ubicación. ' +
        'Mientras, busca el lugar a mano.'
      );
    case NO_DISPONIBLE:
      return 'El móvil no sabe dónde está: activa la Ubicación en los ajustes rápidos de Android y vuelve a pulsar el botón de ubicación.';
    case TIEMPO:
      return 'El GPS ha tardado demasiado. Prueba otra vez con el cielo despejado, o busca el lugar a mano.';
    default:
      return 'No se pudo obtener la ubicación. Busca el lugar a mano.';
  }
}

function una(geo, opciones) {
  return new Promise((resolver, fallar) => geo.getCurrentPosition(resolver, fallar, opciones));
}

// Más de 300 m de error es una posición por antenas o wifi, no por GPS: con
// las zonas de ENAIRE, que a veces se juegan en unos cientos de metros (el
// borde de un CTR, la valla de un aeródromo), puede caer en el lado
// equivocado. Entonces se pide el GPS fino; y si tampoco, se avisa.
export const IMPRECISA = 300;

// Primero rápida (red o una de hace menos de un minuto: antes valía una de
// hace 10 min, y en coche eso son kilómetros); si se agota el tiempo o sale
// imprecisa, con el GPS fino. Un permiso denegado no se reintenta.
export async function pedirUbicacion(geo) {
  if (!geo) throw { code: 0, message: 'sin geolocalización' };
  let rapida;
  try {
    rapida = await una(geo, { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 });
  } catch (e) {
    if (e?.code !== TIEMPO && e?.code !== NO_DISPONIBLE) throw e;
    return una(geo, { enableHighAccuracy: true, timeout: 30000, maximumAge: 0 });
  }
  if (!(rapida?.coords?.accuracy > IMPRECISA)) return rapida;
  try {
    const fina = await una(geo, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
    return fina.coords.accuracy < rapida.coords.accuracy ? fina : rapida;
  } catch {
    return rapida; // mejor una aproximada que ninguna: se avisa al pintarla
  }
}

// «±25 m», «±1,2 km»; nada si el navegador no lo dice.
export function textoPrecision(metros) {
  if (!Number.isFinite(metros) || metros <= 0) return '';
  if (metros < 1000) return `±${Math.max(5, Math.round(metros / 5) * 5)} m`;
  return `±${(metros / 1000).toLocaleString('es-ES', { maximumFractionDigits: 1 })} km`;
}
