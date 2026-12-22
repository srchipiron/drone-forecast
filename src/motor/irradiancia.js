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
export function irradianciaPanel({ global, directa, difusa, ms, lat, lon, inclinacion, orientacion, seguidor = false }) {
  if (![global, directa, difusa, ms, lat, lon].every(Number.isFinite)) return null;
  if (!seguidor && ![inclinacion, orientacion].every(Number.isFinite)) return null;
  // `ms` es el inicio del tramo de una hora (meteo.js ya ha corrido el dato
  // de Open-Meteo, que es la media de la hora anterior): el sol, a media hora.
  const sol = posicionSol(ms + 1800000, lat, lon);
  if (seguidor) ({ inclinacion, orientacion } = giroSeguidor(sol));
  const b = inclinacion * RAD;
  const difusaCielo = difusa * (1 + Math.cos(b)) / 2;
  const suelo = global * ALBEDO * (1 - Math.cos(b)) / 2;
  if (sol.elevacion <= 0) return Math.max(0, difusaCielo + suelo);
  const e = sol.elevacion * RAD;
  const cosTheta =
    Math.sin(e) * Math.cos(b) + Math.cos(e) * Math.sin(b) * Math.cos((sol.azimut - orientacion) * RAD);
  // La directa es la media de la hora y el sol, el de la media hora: si sale o
  // se pone dentro de ella, dividir por un seno casi cero daba 700 W/m² al
  // atardecer. Por debajo de 5° se divide como a 5°.
  const dni = Math.min(DNI_MAX, directa / Math.max(Math.sin(e), Math.sin(5 * RAD)));
  return Math.max(0, dni * Math.max(0, cosTheta) + difusaCielo + suelo);
}

// Seguidor de un eje horizontal norte-sur (el de las plantas grandes): gira
// de este a oeste siguiendo al sol. Como pvlib.tracking.singleaxis (NREL,
// Anderson y Mikofski 2020):
// - giro máximo ±60°, el habitual en los seguidores comerciales;
// - «backtracking»: con el sol bajo se aplana para que una fila no haga
//   sombra a la siguiente. Se supone una ocupación del terreno (GCR) de 0,4,
//   en lo alto de lo típico (0,3–0,45): más aplanado, así que menos
//   irradiancia. Sin esto, al amanecer y al atardecer saldría más de la real.
const GIRO_MAX = 60;
const GCR = 0.4;

/** Inclinación y orientación de un seguidor este-oeste con el sol dado. */
export function giroSeguidor(sol) {
  if (sol.elevacion <= 0) return { inclinacion: 0, orientacion: 90 }; // de noche, plano
  const e = sol.elevacion * RAD;
  const az = sol.azimut * RAD;
  // Ángulo ideal: el que pone el panel de cara al sol en el plano este-oeste.
  const ideal = Math.atan2(Math.cos(e) * Math.sin(az), Math.sin(e));
  let giro = ideal;
  const t = Math.abs(Math.cos(ideal)) / GCR;
  if (t < 1) giro = ideal - Math.sign(ideal) * Math.acos(t);
  giro = Math.max(-GIRO_MAX, Math.min(GIRO_MAX, giro / RAD));
  return { inclinacion: Math.abs(giro), orientacion: giro >= 0 ? 90 : 270 };
}

/** «30°, sur» para el detalle del factor. */
export function describirPanel(inclinacion, orientacion, seguidor = false) {
  if (seguidor) return 'con seguidor este-oeste';
  const rumbos = ['norte', 'nordeste', 'este', 'sudeste', 'sur', 'suroeste', 'oeste', 'noroeste'];
  const rumbo = rumbos[Math.round((((orientacion % 360) + 360) % 360) / 45) % 8];
  return inclinacion === 0 ? 'en horizontal' : `a ${inclinacion}°, mirando al ${rumbo}`;
}
