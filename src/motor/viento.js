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
// errores, en parte independientes, se compensan (es la idea del National
// Blend of Models del servicio meteorológico de EE. UU. y de los «consensos»
// que usan los predictores). Sin años de observaciones para pesar a cada uno,
// todos pesan lo mismo, que es lo que mejor funciona sin entrenar. Con cinco
// o más se quitan el más alto y el más bajo (media recortada): un modelo
// que se va no arrastra a los demás.
export const MIN_MEZCLA = 3;
export function mezclaViento(valores) {
  const v = Object.values(valores ?? {})
    .filter((x) => Number.isFinite(x) && x >= 0)
    .sort((a, b) => a - b);
  if (v.length < MIN_MEZCLA) return null;
  const usados = v.length >= 5 ? v.slice(1, -1) : v;
  return { valor: usados.reduce((s, x) => s + x, 0) / usados.length, n: v.length, recortada: usados.length < v.length };
}

// Los niveles del modelo principal llevados al viento de consenso a 10 m: el
// mismo perfil (cuánto más sopla arriba que abajo), con el viento de abajo
// cambiado. Casi en calma el cociente no vale (se dispara): hasta 2 m/s se
// usa la ley potencial de terreno abierto.
export function nivelesConMezcla(niveles, v10) {
  const base = niveles?.[10];
  if (!Number.isFinite(v10) || !Number.isFinite(base)) return niveles;
  const salida = {};
  for (const h of NIVELES) {
    const v = niveles[h];
    if (!Number.isFinite(v)) {
      salida[h] = v;
      continue;
    }
    const perfil = base >= 2 ? v / base : (h / 10) ** ALFA;
    salida[h] = Math.max(0, v + (v10 - base) * perfil);
  }
  return salida;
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
