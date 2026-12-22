// Sol y tiempo sidéreo. Precisión de décimas de grado: de sobra para saber
// si es de día, si hay hora dorada o si el sol da de lleno en un panel.

const RAD = Math.PI / 180;

export function diasJ2000(ms) {
  return ms / 86400000 + 2440587.5 - 2451545.0;
}

// Ángulo de rotación terrestre (≈ GMST), en radianes.
export function gmst(ms) {
  const t = diasJ2000(ms);
  const vueltas = 0.779057273264 + 1.00273781191135448 * t;
  return 2 * Math.PI * (((vueltas % 1) + 1) % 1);
}

export function posicionSol(ms, lat, lon) {
  const d = diasJ2000(ms);
  const g = (357.529 + 0.98560028 * d) * RAD;
  const q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const e = (23.439 - 0.00000036 * d) * RAD;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const H = gmst(ms) + lon * RAD - ra;
  const phi = lat * RAD;
  const elev = Math.asin(
    Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H),
  );
  const az = Math.atan2(
    -Math.sin(H),
    Math.tan(dec) * Math.cos(phi) - Math.sin(phi) * Math.cos(H),
  );
  return { elevacion: elev / RAD, azimut: ((az / RAD) % 360 + 360) % 360 };
}

// Salida y puesta (sol a -0,833°) y hora dorada dentro de [desde, desde+24h).
// Se muestrea cada 10 minutos (funciona también sin salida ni puesta) y cada
// cruce se afina por bisección hasta el segundo: unas 190 posiciones del sol
// por día en vez de las 1.440 de muestrear cada 2 minutos, y más precisión.
// En 10 minutos el sol no cruza un umbral dos veces salvo rozándolo cerca del
// polo, donde la hora exacta de ese roce no le importa a nadie.
const PASO_SOL = 10 * 60000;
export function eventosSol(desde, lat, lon) {
  const elev = (t) => posicionSol(t, lat, lon).elevacion;
  const umbrales = [-0.833, 6];
  const cruces = umbrales.map(() => ({ subidas: [], bajadas: [] }));
  const afinar = (a, b, ea, umbral) => {
    // ea - umbral y eb - umbral tienen distinto signo: se estrecha [a, b].
    while (b - a > 1000) {
      const m = (a + b) / 2;
      const em = elev(m);
      if ((ea - umbral) * (em - umbral) <= 0) b = m;
      else { a = m; ea = em; }
    }
    return Math.round((a + b) / 2);
  };
  let prev = elev(desde);
  for (let t = desde + PASO_SOL; t <= desde + 86400000; t += PASO_SOL) {
    const ahora = elev(t);
    umbrales.forEach((u, i) => {
      if ((prev - u) * (ahora - u) < 0 || (ahora === u && prev !== u)) {
        (ahora > prev ? cruces[i].subidas : cruces[i].bajadas).push(afinar(t - PASO_SOL, t, prev, u));
      }
    });
    prev = ahora;
  }
  const [horizonte, dorada] = cruces;
  return {
    salida: horizonte.subidas[0] ?? null,
    puesta: horizonte.bajadas[0] ?? null,
    doradaManana: dorada.subidas[0] ?? null,
    doradaTarde: dorada.bajadas[0] ?? null,
  };
}

// Qué luz hay: 'dia', 'dorada' (sol bajo, -4° a 6°), 'crepusculo' o 'noche'.
export function tipoLuz(elevacion) {
  if (elevacion >= 6) return 'dia';
  if (elevacion >= -0.833) return 'dorada';
  if (elevacion >= -6) return 'crepusculo';
  return 'noche';
}
