// Viento a la altura de vuelo a partir de los niveles que da el modelo
// (10, 80, 120 y 180 m). Entre niveles se interpola en logaritmo de la altura,
// que es como crece el viento cerca del suelo.

export const NIVELES = [10, 80, 120, 180];
const ALFA = 0.14; // ley potencial en terreno abierto, para lo que no da el modelo

export function vientoEnAltura(niveles, altura) {
  const pares = NIVELES.map((h) => [h, niveles[h]]).filter(([, v]) => Number.isFinite(v));
  if (!pares.length) return { valor: null, estimado: true };
  const h = Math.max(2, altura);
  if (pares.length === 1 || h <= pares[0][0]) {
    const [h0, v0] = pares[0];
    return { valor: v0 * (h / h0) ** ALFA, estimado: h !== h0 };
  }
  for (let k = 0; k < pares.length - 1; k++) {
    const [h1, v1] = pares[k];
    const [h2, v2] = pares[k + 1];
    if (h <= h2) {
      const f = (Math.log(h) - Math.log(h1)) / (Math.log(h2) - Math.log(h1));
      return { valor: v1 + (v2 - v1) * f, estimado: false };
    }
  }
  const [hN, vN] = pares[pares.length - 1];
  return { valor: vN * (h / hN) ** ALFA, estimado: true };
}

// Rachas en altura: el modelo solo da la racha a 10 m. Se suma el mismo
// exceso sobre el viento medio, lo prudente: arriba el exceso suele ser menor.
export function rachaEnAltura(racha10, viento10, vientoAlt) {
  if (!Number.isFinite(racha10)) return null;
  if (!Number.isFinite(viento10) || !Number.isFinite(vientoAlt)) return racha10;
  return Math.max(vientoAlt, vientoAlt + (racha10 - viento10));
}

// El perfil de una hora: el viento en cada nivel del modelo y a la altura de
// vuelo, de arriba abajo. Si la altura de vuelo coincide con un nivel, ese
// nivel se marca como el de vuelo en vez de repetirlo. relieve: lo que el
// cerro acelera el viento a la altura de vuelo (relieve.js); solo cambia esa
// fila, que es la que se juzga.
export function perfilViento(niveles, altitud, relieve = 1) {
  const filas = NIVELES.filter((h) => Number.isFinite(niveles[h])).map((h) => ({
    altura: h,
    valor: h === altitud ? niveles[h] * relieve : niveles[h],
    vuelo: h === altitud,
    estimado: false,
    relieve: h === altitud && relieve !== 1,
  }));
  if (!filas.some((f) => f.vuelo)) {
    const v = vientoEnAltura(niveles, altitud);
    if (Number.isFinite(v.valor)) filas.push({ altura: altitud, valor: v.valor * relieve, vuelo: true, estimado: v.estimado, relieve: relieve !== 1 });
  }
  return filas.sort((a, b) => b.altura - a.altura);
}

// ---------- El viento de consenso ----------
// La media de varios modelos acierta más que cualquiera de ellos solo: sus
// errores, en parte independientes, se compensan. Con cinco o más se quitan
// el más alto y el más bajo (media recortada): un modelo que se va no
// arrastra a los demás.
//
// Los dos números de abajo salen de comparar un año (sep. 2024 a ago. 2025)
// de estos modelos, a pocas horas vista, con los METAR de 40 aeropuertos de
// España y alrededores (docs/verificacion-viento.md). Con ellos, el error
// medio baja de 1,15 a 0,97 m/s y las horas de 8 m/s o más que se ven venir
// suben del 32 al 59 %. La mejora aguanta en los 21 aeropuertos que no se
// usaron para elegir la mezcla.
export const MIN_MEZCLA = 3;
// Météo-France (AROME, de 1 a 2 km de malla, y ARPEGE) es el que mejor ve el
// viento en España: el 40 % es suyo y el resto, de la media recortada.
export const MODELO_FINO = 'meteofrance_seamless';
export const PESO_FINO = 0.4;
// AROME llega a unas 48 h. Más allá no se ha comprobado que Météo-France
// acierte más que los otros: todos pesan igual.
export const HORAS_FINO = 48;
// Los modelos se quedan cortos en torno a un 10 %, con viento flojo y fuerte.
export const SE_QUEDAN_CORTOS = 1.1;
function mezclar(valores, horasVista) {
  const v = Object.values(valores ?? {})
    .filter((x) => Number.isFinite(x) && x >= 0)
    .sort((a, b) => a - b);
  if (v.length < MIN_MEZCLA) return null;
  const usados = v.length >= 5 ? v.slice(1, -1) : v;
  const media = usados.reduce((s, x) => s + x, 0) / usados.length;
  const f = valores[MODELO_FINO];
  const fino = horasVista <= HORAS_FINO && Number.isFinite(f) && f >= 0;
  return { valor: fino ? media * (1 - PESO_FINO) + f * PESO_FINO : media, n: v.length, recortada: usados.length < v.length, fino };
}

export function mezclaViento(valores, horasVista = 0) {
  const m = mezclar(valores, horasVista);
  return m && { ...m, valor: m.valor * SE_QUEDAN_CORTOS };
}

// Las rachas, con la misma mezcla pero sin el 10 %: en las rachas los modelos
// no se quedan cortos (con él, siete de cada diez avisos eran falsos). Contra
// los mismos METAR acierta más que cualquier modelo solo. La app se queda con
// la mayor de esta y la de la previsión principal (rachaCorregida).
export const mezclaRachas = (rachas, horasVista = 0) => mezclar(rachas, horasVista);

// Cuánto cambia el viento a una altura cuando a 10 m cambia 1 m/s: la ley
// potencial de terreno abierto. No se usa el cociente del modelo (viento de
// arriba ÷ de abajo): en las noches en calma con viento arriba es de 4 o más,
// y 2 m/s de diferencia en el suelo se volvían 8 a la altura de vuelo.
export const pendienteViento = (altura) => (Math.max(2, altura) / 10) ** ALFA;

// Los niveles del modelo principal llevados a otro viento a 10 m (el de
// consenso, el corregido con el METAR): a cada nivel, su diferencia.
export function nivelesConMezcla(niveles, v10) {
  const base = niveles?.[10];
  if (!Number.isFinite(v10) || !Number.isFinite(base)) return niveles;
  return Object.fromEntries(NIVELES.map((h) => [h, Number.isFinite(niveles[h]) ? Math.max(0, niveles[h] + (v10 - base) * pendienteViento(h)) : niveles[h]]));
}

// El viento de un tramo de una hora: los modelos dan el instante en punto, y
// en una hora el viento puede subir mucho. Se toma el mayor de los dos
// extremos (a las 14:00 y a las 15:00 para el tramo de 14 a 15), lo mismo
// que las rachas, que ya son el máximo del tramo.
export function vientoTramo(a, b) {
  const fa = Number.isFinite(a);
  const fb = Number.isFinite(b);
  if (fa && fb) return Math.max(a, b);
  return fa ? a : fb ? b : null;
}
