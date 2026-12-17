// Irradiancia en el plano de los paneles. La IEC TS 62446-3 (termografía de
// fotovoltaica) pide los ≥ 600 W/m² medidos en el plano del módulo, no en
// horizontal: un panel inclinado al sur recibe en invierno bastante más que el
// suelo, y con la cifra horizontal se perdían ventanas buenas.
//
// Modelo isotrópico de cielo (Liu y Jordan, 1963), el de los libros de texto:
//   G_panel = DNI·cos θ + DHI·(1 + cos β)/2 + GHI·ρ·(1 − cos β)/2
// con θ el ángulo entre el sol y la normal del panel, β la inclinación y
// ρ = 0,2 el albedo de suelo habitual. Es conservador (la difusa real se
// concentra hacia el sol), que es el lado bueno para decir «hay irradiancia».

import { posicionSol } from './astro.js';

const RAD = Math.PI / 180;
const ALBEDO = 0.2;
// La directa normal no puede pasar de la constante solar (1361 W/m²); con el
// sol muy bajo, dividir por sen(elevación) dispararía el número.
const DNI_MAX = 1361;

/**
 * @param {object} p
 * @param {number|null} p.global   radiación global horizontal (W/m²)
 * @param {number|null} p.directa  directa sobre horizontal (W/m²)
 * @param {number|null} p.difusa   difusa horizontal (W/m²)
 * @param {number} p.ms            inicio del tramo de una hora
 * @param {number} p.lat
 * @param {number} p.lon
 * @param {number} p.inclinacion   grados sobre la horizontal (0 = plano)
 * @param {number} p.orientacion   azimut del panel en grados desde el norte (180 = sur)
 * @returns {number|null}  W/m² en el plano del panel, o null si falta algún dato
 */
export function irradianciaPanel({ global, directa, difusa, ms, lat, lon, inclinacion, orientacion }) {
  if (![global, directa, difusa, ms, lat, lon, inclinacion, orientacion].every(Number.isFinite)) return null;
  // `ms` es el inicio del tramo de una hora (meteo.js ya ha corrido el dato
  // de Open-Meteo, que es la media de la hora anterior): el sol, a media hora.
  const sol = posicionSol(ms + 1800000, lat, lon);
  const b = inclinacion * RAD;
  const difusaCielo = difusa * (1 + Math.cos(b)) / 2;
  const suelo = global * ALBEDO * (1 - Math.cos(b)) / 2;
  if (sol.elevacion <= 0) return Math.max(0, difusaCielo + suelo);
  const e = sol.elevacion * RAD;
  const cosTheta =
    Math.sin(e) * Math.cos(b) + Math.cos(e) * Math.sin(b) * Math.cos((sol.azimut - orientacion) * RAD);
  const dni = Math.min(DNI_MAX, directa / Math.sin(e));
  return Math.max(0, dni * Math.max(0, cosTheta) + difusaCielo + suelo);
}

/** «30°, sur» para el detalle del factor. */
export function describirPanel(inclinacion, orientacion) {
  const rumbos = ['norte', 'nordeste', 'este', 'sudeste', 'sur', 'suroeste', 'oeste', 'noroeste'];
  const rumbo = rumbos[Math.round((((orientacion % 360) + 360) % 360) / 45) % 8];
  return inclinacion === 0 ? 'en horizontal' : `a ${inclinacion}°, mirando al ${rumbo}`;
}
