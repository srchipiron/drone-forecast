// Códigos de tiempo de la OMM (los que da Open-Meteo en weather_code) que
// usan los semáforos del dron y de la moto.

export const TORMENTA = new Set([95, 96, 99]);
export const NIEBLA = new Set([45, 48]);
export const NIEVE = new Set([71, 73, 75, 77, 85, 86]);
// Engelante: llovizna o lluvia que se congela al tocar (WMO 56, 57, 66, 67).
export const ENGELANTE = new Set([56, 57, 66, 67]);
// Humedad visible (niebla, llovizna, lluvia, nieve, chubascos): lo que hace
// falta, con frío, para que se forme hielo.
export const HUMEDAD_VISIBLE = new Set([45, 48, 51, 53, 55, 61, 63, 65, 71, 73, 75, 77, 80, 81, 82, 85, 86]);
