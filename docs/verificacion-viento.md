# Verificación del viento

Hecha el 22-12-2026. De aquí salen los números de `src/motor/viento.js` y
`src/motor/metar.js`.

**Datos.** Viento de cada modelo en el archivo abierto de Open-Meteo
(`openmeteo.s3.amazonaws.com/data`), en el punto de malla más cercano, frente
a los METAR del archivo de la NOAA (`noaa-global-hourly-pds`), del 1-9-2024
al 25-8-2025. 40 aeropuertos: 37 de España, más Gibraltar, Biarritz y Perpiñán
(los que tenían datos en el archivo). Cada hora se juzga como en la app: el mayor
de sus dos extremos frente al mayor viento medio medido en esa hora
(323.931 horas).

| | Error medio | Sesgo | Horas de ≥ 8 m/s que se ven venir | Avisos de ≥ 8 m/s que no se cumplen |
|---|---|---|---|---|
| Media recortada (0.61) | 1,15 m/s | −0,77 | 32 % | 10 % |
| 60 % recortada + 40 % Météo-France | 1,04 m/s | −0,55 | 44 % | 13 % |
| Lo mismo × 1,1 (0.62) | 0,97 m/s | −0,20 | 59 % | 21 % |

La mezcla se eligió con 19 aeropuertos. En los otros 21 el error baja de 1,05
a 0,91 m/s; el factor 1,1 se eligió mirando los 40. Mejoran 35 de 40.

**METAR lejos del aeropuerto.** En las cuatro parejas de aeropuertos a
menos de 30 km, todas de Madrid, lo mejor es sumar entre el 20 y el 40 % de la
diferencia. Sumarla entera, como hacía la 0.61, empeora el error de 0,87 a
1,06 m/s.

**Rachas** (0.63). Los primeros 19 aeropuertos, 159.881 horas; racha medida de
12 m/s o más:

| | Se ven venir | Avisos que no se cumplen |
|---|---|---|
| ICON | 61 % | 71 % |
| Météo-France | 79 % | 69 % |
| 60 % recortada + 40 % Météo-France | 74 % | 61 % |
| La mayor de ICON y la mezcla | 80 % | 70 % |

La app usa la mayor de la previsión principal y la mezcla. Qué modelo da
Open-Meteo como principal en cada sitio no se ha comprobado: con ICON, la
mejora es la de la tabla.

**Lo que no dice.**

- El archivo guarda las primeras horas de cada pasada: es la previsión para
  hoy, no para dentro de tres días. Que Météo-France gane también a 48 h es
  una suposición razonable, no una medida.
- Solo hay medidas a 10 m. La corrección se lleva a la altura de vuelo con la
  misma ley que ya se usaba.
- Son aeropuertos: llanos y despejados. En un valle o en una cresta puede ser
  distinto. En Canarias el error sigue siendo mayor que en la península.
- El METAR solo da rachas si superan al viento medio en 10 nudos, y mira 10
  minutos de cada media hora; los modelos dan la mayor de toda la hora. Por
  eso los avisos falsos de rachas salen inflados: sirven para comparar unas
  opciones con otras, no como cifra suelta.
- Cambiar el ECMWF de 25 km por el de 9 km no mejora la mezcla (1,136 y
  1,135 m/s): se deja como está.
