// Intermediario de METAR para Drone Forecast (Supabase Edge Function «metar»).
//
// El Aviation Weather Center de la NOAA no deja leer sus METAR desde el
// navegador (no envía la cabecera CORS). Esta función los pide ella y los
// devuelve con la cabecera. Solo eso:
// - solo METAR (texto), y solo de aeropuertos de España, Gibraltar y Melilla
//   (indicativos LE**, GC**, GE**, LX**): no es un proxy abierto;
// - sin claves y sin guardar nada (Supabase sí registra las peticiones);
// - con caché de 5 minutos (un METAR sale cada 30).
//
// Se despliega a mano (MCP de Supabase o `supabase functions deploy metar
// --no-verify-jwt`). La app la usa como una fuente más (src/motor/metar.js).

// De uno a cinco indicativos separados por comas.
const ICAO = /^(LE|GC|GE|LX)[A-Z]{2}(,(LE|GC|GE|LX)[A-Z]{2}){0,4}$/;
const CABECERAS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, OPTIONS',
  'content-type': 'text/plain; charset=utf-8',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CABECERAS });
  if (req.method !== 'GET') return new Response('Solo GET', { status: 405, headers: CABECERAS });
  const icao = (new URL(req.url).searchParams.get('ids') ?? '').toUpperCase();
  if (!ICAO.test(icao)) return new Response('Indicativo no válido', { status: 400, headers: CABECERAS });
  try {
    const r = await fetch(`https://aviationweather.gov/api/data/metar?ids=${icao}&format=raw&hours=2`, {
      headers: { 'user-agent': 'drone-forecast (https://github.com/srchipiron/drone-forecast)' },
      signal: AbortSignal.timeout(6000),
    });
    if (!r.ok && r.status !== 204) return new Response(`NOAA: HTTP ${r.status}`, { status: 502, headers: CABECERAS });
    const texto = r.status === 204 ? '' : (await r.text()).slice(0, 5000);
    return new Response(texto, { headers: { ...CABECERAS, 'cache-control': 'public, max-age=300' } });
  } catch (e) {
    return new Response(`NOAA no responde: ${e instanceof Error ? e.message : e}`, { status: 504, headers: CABECERAS });
  }
});
