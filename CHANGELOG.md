# Cambios

Todo lo que ha ido cambiando en Drone Forecast desde la primera versión, lo
más nuevo arriba. Se ve también en la app: toca la versión del pie
(Ajustes) o el aviso «Novedades» que sale tras cada actualización.

Criterio de versión: `0.X.0` cuando cambia cómo decide la app o qué hace;
`0.0.X` para correcciones. La versión sale en el pie de la app.

## Lo más importante hasta ahora

- **El semáforo de vuelo** (0.1.0, 23-10-2026): ¿se puede volar ahora y a
  qué hora?, con el viento a tu altura, rachas, lluvia, temperatura, Kp y
  satélites, para tu dron y en modo recreativo o profesional (fotogrametría,
  termografía, inspección).
- **Las zonas de ENAIRE** (0.4.0 → 0.29.2): si el punto cae en una zona UAS
  y qué pide a tu altura, y después dibujadas en el mapa.
- **Herramientas de trabajo** (0.7.0 → 0.30.0): diario de vuelos (JSON y
  CSV), informe para el cliente, vuelos planificados con aviso si empeoran,
  al calendario y del plan al diario con un toque.
- **Como UAV Forecast, y más** (0.10.0 → 0.17.0): cartel con el veredicto,
  la semana de un vistazo, elegir el punto en el mapa, compartir y la
  próxima ventana.
- **Todos tus drones** (0.3.0 → 0.38.0): toda la gama de DJI (también
  Enterprise y Agras), Autel, Skydio y Parrot, y «Mis drones» para ver cómo
  está cada uno.
- **La previsión en altura, más fina** (0.32.0): hielo en las hélices,
  tormentas, turbulencia, rachas de varios modelos, nubes bajas y niebla.
- **Las nubes y el tiempo en el mapa, como en Windy** (0.33.0 → 0.36.0):
  nubes por capas y por altura, el mapa de «dónde se puede volar» y las
  flechas de viento.
- **Planificador de trabajos** (0.40.0 → 0.42.0): lugar, permiso, horario y
  jornadas; elige los mejores días; trazas y varios puntos (KML, KMZ de DJI
  Pilot, GPX) y trabajos que no se solapan.
- **Modo moto** (0.48.0): la misma previsión pensada para rodar, y rutas
  con la mejor hora de salida según el tiempo por el camino.

## 0.73.0 · 02-01-2027

En modo moto, las rutas enseñan el tiempo por el camino, como en Epic Ride
Weather:

- **El tiempo por el camino:** temperatura, lluvia y viento kilómetro a
  kilómetro, a la hora a la que pasas por cada sitio. Toca la gráfica y te da
  los números de ese punto.
- **Cómo te da el viento:** flechas según hacia dónde vas y qué parte del
  camino lo llevas de cara, de costado o a favor. En el mapa también salen.
- **Compara horas de salida:** todas las del día, una al lado de otra, con su
  temperatura, su lluvia y su racha.
- **La ruta al revés o la vuelta,** con un toque. Si es circular y al revés
  pillas mejor tiempo, te lo dice.
- **¿Qué ruta hago?** Con dos rutas o más, cuál pilla mejor día y a qué hora.
- Si un día llueve a todas horas, ya no propone salir a las 00:00.

## 0.72.0 · 27-12-2026

- **Hasta qué hora aguanta esto:** el cartel de arriba te dice cuándo empeora y
  por qué: «Así hasta las 13:00; luego, no volar: rachas 45 km/h». Antes había
  que buscarlo en la tabla de horas.
- Sale también al compartir, menos si lo único que pasa es que anochece.

## 0.71.0 · 26-12-2026

- **¿Cuánto se equivoca el viento contigo?** Al apuntar un vuelo puedes poner
  el viento que marcaba el mando. Con cinco vuelos medidos, el diario te dice
  si sopla más o menos de lo previsto y cuánto suele fallar.
- **Y te lo recuerda antes de volar:** si en tus vuelos sopla de más o de menos,
  sale bajo las barras del viento. El semáforo no cambia por eso.
- El viento medido va también en la hoja de cálculo (CSV) y en la copia.

## 0.70.0 · 24-12-2026

- **La ficha de cada trabajo y la agenda ya dicen lo mismo:** con la agenda en
  marcha, la ficha enseña los días y horas que le ha dado la agenda. Antes
  hacía su propia cuenta y podía proponer otros días, incluso un domingo.
- **La agenda se salta los festivos nacionales** (Navidad, Año Nuevo, Reyes,
  Viernes Santo…) y te dice cuáles. Si los trabajas, márcalo en Ajustes →
  Oficina; un día fijado va igual. Los de tu comunidad y los locales no los sabe.

## 0.69.0 · 24-12-2026

- **La agenda elige la mejor hora, no la primera:** en fotogrametría espera a
  que suba el sol si la sombra se acorta lo bastante para que compense, y dice
  a cuántos grados estará. En el resto de trabajos, si hay avisos en ámbar,
  busca la hora con menos. El día que le toca a cada trabajo no cambia.
- **«Pocas horas» ahora dice cuántas:** si un trabajo no cabe en un día, verás
  «Solo 2 h», para saber si te compensa partir la jornada.

## 0.68.0 · 24-12-2026

- **En el móvil, los días suben:** van justo después de la tarjeta de ahora,
  antes que el dron y la misión. La pantalla entera es más corta.
- **La noche, recogida en una línea** en la tabla de horas, si no tienes
  permitido volar de noche. Tócala para verla.
- **El veredicto, más corto:** con muchos motivos solo dice cuáles son; los
  números están debajo. De qué modelos sale el viento, plegado.
- **En el ordenador, sin hueco a la izquierda:** las zonas de ENAIRE y la lista
  de antes de despegar van debajo del veredicto.
- **Trabajos y Ajustes, más despejados:** la agenda sale cuando ya hay algún
  trabajo, y los datos de la oficina se abren al tocarlos.

## 0.67.0 · 24-12-2026

- **Alturas reales en el simulador de sol, sin poner nada a mano.** Cada
  edificio lleva la altura que midió el IGN desde avión con láser. Vale también
  para el País Vasco y Navarra.
- **También las sombras de los árboles.**
- **Mucho más rápido:** las sombras salen en un par de segundos y el contorno
  exacto de los edificios llega después, del Catastro. Si el Catastro no
  contesta, siguen funcionando.

## 0.66.0 · 23-12-2026

- **Sombras reales de los edificios en el simulador de sol.** Marca «Sombras de
  los edificios» y verás las que caen a cada hora a 150 m a la redonda, con las
  plantas del Catastro. También te dice a qué horas le da el sol al punto. La
  altura es aproximada (3 m por planta, se puede cambiar) y no cubre el País
  Vasco ni Navarra.
- **Trabajos y «Planificar vuelo» proponen la mejor hora del día,** no la
  primera que vale: la que tiene menos avisos y, en fotogrametría, la de
  sombras más cortas.
- **En los trabajos de fotogrametría se ve la altura del sol** hora a hora: ya
  se entiende por qué una hora sin viento sale en rojo.
- **El día de un trabajo enseña tu horario** y dos horas a cada lado, sin la
  madrugada.
- **Sin cobertura, lo dice claro:** qué ha pasado y de cuándo es la previsión
  que estás viendo.

## 0.65.0 · 23-12-2026

- **Simulador de sol.** Sobre el mapa, el recorrido del sol y la sombra a
  escala de lo que quieras. Mueve la hora, cambia la fecha, toca otro punto o
  pulsa «Ver el día». En el ordenador ocupa casi toda la pantalla. Está en
  «Sol y sombras», debajo del veredicto.
- **Fotogrametría: la mejor hora para evitar sombras** de cada día, entre las
  que se puede volar, con la altura del sol, el azimut y cuánto mide y hacia
  dónde cae la sombra hora a hora.
- **Reflejos:** si hay agua, cristal, placas o invernaderos, márcalo y evita las
  horas en que el sol se refleja dentro de la foto.
- **Plan de vuelo:** GSD, distancia entre líneas, cada cuánto disparar, número
  de fotos, tiempo y velocidad de obturación, con las cámaras de los drones de
  mapeo de DJI o la tuya.

## 0.64.1 · 23-12-2026

- **La app se actualiza de verdad en Chrome.** Se quedaba en la versión con la
  que se instaló, sin avisar de que había otra. Esta versión desbloquea
  también las que estaban atascadas: basta con abrirla.
- **Si hay versión nueva al abrir y aún no has tocado nada, entra sola.** Si ya
  la estás usando, sale el botón de siempre.
- **Botón «Buscar versión nueva»** en Ajustes → Sobre los datos: dice si tienes
  la última o la descarga.

## 0.64.0 · 22-12-2026

Lavado de cara.

- **El veredicto, lo primero,** con el porqué dentro. El modo, el dron y la
  altura van justo debajo.
- **El viento, a la vista:** viento y rachas de ahora en grande, en una barra
  con la raya del límite de tu dron.
- **La semana, como una línea de tiempo:** una fila por día con sus 24 horas
  alineadas. Cuanto más alta la barra, mejor para volar; las horas que solo no
  valen por ser de noche salen en gris.
- **Colores más tranquilos,** sobre todo en el modo oscuro, y letra propia
  para títulos y cifras. La barra de abajo ya no se transparenta.
- **Ajustes, más corto:** cada ajuste en una línea.
- **Corregido en modo moto:** la gráfica del día usaba los límites del dron y
  la tabla decía «Viento a 120 m»; es el de 10 m.

## 0.63.0 · 22-12-2026

- **Rachas:** ahora cuentan todos los modelos, no solo la previsión principal.
  Se usa la mayor de las dos, y si manda la media de los modelos, lo dice. En
  la comparación con los aeropuertos, así se ven venir más rachas fuertes.
- **KMZ dañados o enormes:** un fichero pequeño que al abrirse ocupa
  muchísimo ya no puede colgar el móvil; avisa y sigue.
- **Mapa:** al arrastrarlo ya no se sale por arriba ni por abajo.

## 0.62.0 · 22-12-2026

El viento, contrastado con un año de medidas reales de 40 aeropuertos de
España y alrededores. Verás algo más de viento que antes, y algún verde
pasará a ámbar o a rojo: es a propósito.

- **La previsión se quedaba corta.** Los modelos dan en torno a un 10 % menos
  viento del que se mide, y ahora se suma.
- **Météo-France pesa más** las primeras 48 horas: es el que mejor ve el
  viento en España.
- **Resultado:** de las horas con 29 km/h o más, antes se veían venir una de
  cada tres; ahora, casi seis de cada diez. A cambio, hay más avisos que
  luego no se cumplen: uno de cada cinco, antes uno de cada diez.
- **Corregido: el viento medido en el aeropuerto (METAR) pesaba demasiado.** A
  más de 10 km, sumar toda la diferencia empeoraba la previsión. Ahora cuenta
  la cuarta parte, y si sopla bastante más de lo previsto te avisa igual.

## 0.61.1 · 22-12-2026

- **Al abrir la app tras unas horas, la previsión nueva sale antes:** se
  quedaba con la guardada (a veces, la de ayer) hasta que contestaban todos
  los modelos. Ahora, si tiene más de 3 horas, la principal de ahora sale en
  cuanto llega y lo demás la afina.
- **El mapa de «Dónde se puede volar» usa la media de los modelos,** como la
  pantalla: con uno solo podía pintar en verde un sitio que al abrirlo salía
  en rojo.
- **Marcar en el mapa con el ratón:** el doble clic para acercar añadía dos
  puntos a la traza o a la ruta (ahora, uno), y el botón derecho también
  marcaba.

## 0.61.0 · 22-12-2026

- **El viento medido en el aeropuerto (METAR):** si hay un aeropuerto a
  menos de 30 km (y sin más de 300 m de desnivel; si el más cercano está
  cerrado, el siguiente), la app lee su último METAR y lo compara con lo
  que daban los modelos allí a esa misma hora. Si el aeropuerto mide más (o menos) viento, la previsión de tu sitio se
  corrige con esa diferencia: entera ahora, el 37 % a las 3 h y nada a las
  12 h. En «Condiciones ahora» sale «Medido en Getafe: 30 km/h» con lo que
  daban los modelos y cuánto corrige; y si mide bastante más de lo previsto,
  en ámbar: los modelos se están quedando cortos. Los METAR llegan de la
  NOAA a través de un intermediario propio (la NOAA no deja leerlos
  directamente desde el navegador), y si falla, de otras tres fuentes. En
  el Diagnóstico, qué fuente contestó.
- **El viento, de varios modelos y no de uno:** el viento que decide el
  semáforo es ahora la media de los modelos (ECMWF, GFS, ICON,
  Météo-France, UKMO y WeatherNext 3; con cinco o más, sin el más alto ni el
  más bajo, para que uno que se vaya no arrastre a los demás), llevada a tu
  altura con el perfil del modelo principal. La media de varios modelos
  acierta más que cualquiera de ellos solo. En el detalle del viento verás
  «media de 6 modelos» y, si el principal decía otra cosa, cuánto. Las
  rachas siguen mirando el peor modelo, y la probabilidad, los escenarios.
- **Los planes, los trabajos, la agenda y el aviso de «mañana se puede
  volar» ya miran lo mismo que la pantalla:** usaban un solo modelo y sin el
  relieve, y podían salir en verde donde la pantalla decía rojo. Ahora usan
  también la media de los modelos y el relieve. Solo les faltan los
  escenarios de viento y el METAR, que se miran en la pantalla. Las rutas en
  moto siguen con el modelo principal.
- **La última hora de la tarde, según cómo acaba:** si no tienes permitido el
  vuelo nocturno, la luz se juzga por el final de la hora. Antes, la última
  podía salir en ámbar con media hora de noche dentro. Las ventanas de tarde
  pueden acortarse hasta una hora.
- **Fallos encontrados en una revisión completa del cálculo:**
  - Una hora que acababa en tormenta o en niebla podía salir en verde o en
    ámbar. Ahora vale lo peor del principio y del final.
  - Si no llegan las rachas, la lluvia o la irradiancia, la hora sale en
    ámbar: antes contaba como buena.
  - Termografía fotovoltaica: al amanecer y al atardecer daba por buena la
    irradiancia en paneles al este o al oeste (unos 700 W/m² con el sol en el
    horizonte).
  - En trabajos con traza o varios puntos, la «mejor ventana» del informe era
    la del primer punto. Ahora sale del peor.
  - De madrugada ya se tiene en cuenta la lluvia y la helada de la noche
    anterior.
  - Los planes y trabajos no proponen una hora que está a punto de acabar.
  - Una copia de seguridad estropeada ya no puede dejar la app sin abrir la
    lista de planes o el diario.
  - La agenda con muchos trabajos no se recalcula cada vez que se repinta.
- **Y de la pantalla y la red:**
  - Un GPS que contesta tarde ya no cambia el sitio de otro trabajo, de una
    ruta o del vuelo que estás apuntando.
  - Si el móvil se queda sin espacio, la app suelta lo que puede volver a
    descargar para guardar lo tuyo; y si ni así cabe, lo dice y no cierra lo
    que estabas apuntando. Importar una copia es todo o nada.
  - Al recuperar la cobertura se pide lo que falló: el sitio nuevo, los
    planes, los trabajos y las órbitas de los satélites. «Actualizar» sin
    cobertura ya no borra la previsión de tus planes.
  - Un sitio que ya tenías guardado sale al momento, mientras llega lo nuevo.
  - El mapa de elegir sitio va al sitio nuevo y se pone al día si cambias de
    altura o de dron.
  - Con la app del dron y la de la moto abiertas a la vez, una ya no borra los
    favoritos de la otra.
  - «Nubes por altura» se carga sola al cambiar de sitio si la tenías abierta.
- **El viento de cada hora, el peor de la hora:** el tramo de 14 a 15 h
  usaba el viento de las 14:00 en punto; si a las 15:00 ya soplaba fuerte,
  no se veía. Ahora cuenta el mayor de los dos, como ya se hacía con las
  rachas. En todos los niveles, en los modelos y en los escenarios.
- **Menos rojos falsos por viento de noche:** con calma en el suelo y
  viento arriba, la probabilidad de viento fuerte multiplicaba de más los
  escenarios (uno de 9 km/h en el suelo salía a 52 a 120 m; ahora, a 32).
- **La previsión sale antes en un sitio nuevo:** ya no espera a que lleguen
  el acuerdo entre modelos y los escenarios del viento (hasta ocho
  descargas, alguna pesada con datos móviles). En cuanto llega la previsión
  principal ves el veredicto, con el aviso «Comparando con los demás
  modelos», y se afina sola a los pocos segundos. Si ya tenías una
  previsión en pantalla, se espera a tenerlo todo para no cambiarte lo
  completo por algo a medias. Y si la descarga falla, lo sabes al momento.
- **Más ligera:** la salida y la puesta del sol se calculan con unas 190
  posiciones del sol al día en vez de 1.440 (y más precisas: al segundo);
  se nota en la agenda y en los favoritos, que calculan muchas previsiones.
  Y la app pide todos sus archivos de una vez al abrirla tras actualizarse.

## 0.60.0 · 21-12-2026

- **La oficina, guardada para siempre:** «Estoy en la oficina» la pone con
  tu ubicación, o tócala en el mapa; cada vez te dice «Oficina guardada»
  con sus coordenadas. La app pide además al navegador que no borre lo
  guardado por su cuenta (Safari lo hace con las webs que no se abren en
  unos días); instalada, tampoco. Y va en la copia de seguridad.
- **Fijar un trabajo en la agenda:** cuando ya lo has hablado con el
  cliente, «Fijar» lo deja en su día y la agenda organiza lo demás
  alrededor. Si ese día el tiempo se pone feo, no lo mueve: te avisa
  («ya no se puede volar ese día») para que lo hables o lo sueltes.

## 0.59.0 · 21-12-2026

- **La oficina, en el mapa:** en Ajustes → Oficina se ve dónde está y,
  tocando el mapa, la pones justo en su sitio. Tiene su propio **nombre**
  (ya no sale «Punto del mapa»: si el sitio no tiene nombre, se llama
  «Oficina» y lo puedes cambiar).
- **Días que trabajáis:** por defecto de lunes a viernes; marca el sábado
  (o el domingo) si salís también. La agenda no pone trabajos en los días
  que no se trabaja, y si un trabajo solo tiene fechas en esos días, lo dice.
  Las jornadas seguidas van en días de trabajo seguidos (viernes y lunes).

## 0.58.0 · 21-12-2026

- **La oficina, en Ajustes:** de dónde salís cada día y **a qué hora**,
  y la jornada máxima. La agenda cuenta el coche desde esa hora:
  el primer vuelo es a la hora de salida más el viaje y el montaje, la
  jornada cuenta desde que salís de la oficina (aunque ese día convenga
  salir más tarde para esperar al buen tiempo), y si a un sitio no se llega
  a tiempo, lo dice («demasiado lejos»). Cada día dice cuánto dura la
  jornada, y el total, el coche de media al día. La agenda ya solo pregunta
  las fechas de los permisos.
- **La agenda, para el equipo:**
  - «Compartir» la manda en texto (WhatsApp, correo…): cada día con la
    hora de salir y volver, el coche y cada vuelo con su sitio y su tiempo.
  - «Al calendario» crea un evento por día, de la salida a la vuelta, con
    los vuelos dentro y un recordatorio la víspera.
  - «Ver en el mapa» enseña el recorrido del día: de la base a cada
    trabajo, en orden, y vuelta.
- **En el ordenador, el diálogo de un trabajo o de una ruta es más ancho**
  y su mapa, más grande.
- Con lector de pantalla, cada mapa vuelve a decir para qué sirve tocarlo,
  además de cómo se usa con el teclado.

## 0.57.0 · 21-12-2026

- **Agenda de trabajos** (en Trabajos, arriba): te pregunta de qué fecha a
  qué fecha tenéis los permisos, desde dónde salís cada día y cuántas horas
  da de sí la jornada (9 h si no dices nada), y organiza **todos** los
  trabajos día a día con el mejor tiempo:
  - Los que están cerca van **el mismo día** si hay buen tiempo en los dos
    y da tiempo (coche, media hora de montaje y el vuelo).
  - El que está lejos (Murcia, si salís de Almería) va **en su día**,
    porque se lo come.
  - Mejor otro día en verde que volar en ámbar; los trabajos de varias
    jornadas seguidas, en días seguidos.
  - Te dice a qué hora salir y volver, cuánto coche hay y, si algo no cabe,
    por qué (demasiado lejos, mal tiempo o fuera de fechas).
  - Los días que aún no tienen previsión salen como provisionales.
  - Con un toque, todo pasa a «Vuelos planificados», con aviso si empeora.
- Un trabajo nuevo trae ya las fechas de los permisos de la agenda.

## 0.56.0 · 21-12-2026

- **En el ordenador, a pantalla completa.** Las pestañas pasan a una
  columna a la izquierda y la previsión se ve en dos columnas: el veredicto
  de ahora a un lado; la semana (en una sola fila) y la tabla de horas al
  otro, sin bajar.
- **Atajos de teclado:** 1–5 cambian de pestaña, ← → de día, L (o /)
  abre el lugar y R actualiza. Con ratón, las horas y los días se resaltan
  al pasar por encima.
- **El mapa, como un mapa:** la rueda del ratón acerca y aleja hacia
  donde apuntas, el doble clic acerca, dos dedos también en el móvil, y con
  el foco en el mapa las flechas lo mueven y + / − acercan.

## 0.55.0 · 21-12-2026

- **Más fluida.** Cambiar de dron o de misión ya no repite el cálculo de
  los satélites (lo más lento de la previsión): va más del doble de rápido.
  Y el diario solo se dibuja cuando abres su pestaña.
- **Con teclado o lector de pantalla, el foco ya no salta al principio**
  al abrir una hora o marcar la lista de comprobación: se queda donde
  estabas.

## 0.54.0 · 21-12-2026

La previsión del viento, con los mejores modelos que hay:

- **Probabilidad de viento fuerte con cuatro sistemas de escenarios**, cada
  uno con el mismo peso:
  - **ICON-EU** (servicio meteorológico alemán): 40 escenarios, cada hora,
    el más fino para la península.
  - **ECMWF ENS** (Centro Europeo): 51 escenarios, la referencia mundial.
  - **Google DeepMind WeatherNext 2**: 64 escenarios del modelo de IA.
  - **Google DeepMind WeatherNext 3** (agosto de 2026, ~5 km cada hora):
    Open-Meteo no da sus escenarios uno a uno, sino el reparto de
    probabilidades (percentiles); con él se rehacen escenarios
    equivalentes.
  El detalle dice qué opina cada uno («ICON 20 % · ECMWF 35 % · …»): si
  discrepan, se ve. Los que dan un dato cada 3 o 6 horas se completan hora
  a hora.
- **WeatherNext 3 también entra en el acuerdo entre modelos**: ya son
  seis (ECMWF, GFS, ICON, Météo-France, UKMO y WeatherNext 3). Con más
  modelos, la diferencia entre el más alto y el más bajo crece sola: el
  umbral de «discrepan» se ajusta a cuántos haya, para no dar falsas
  alarmas.
- **Si un modelo falla, se sigue con los demás.** Cada sistema de
  escenarios va en su propia petición, y si Open-Meteo rechaza un modelo
  del acuerdo, se vuelve a pedir con los de siempre en vez de quedarse sin
  nada.
- Los modelos que no dan rachas usan la racha de la previsión principal,
  para no salir más tranquilos de lo que son.
- En moto, nada de esto: no se gastan datos.

## 0.53.0 · 21-12-2026

Mejor previsión del viento:

- **Probabilidad de viento fuerte.** Además de la previsión de siempre, la
  app mira los 40 escenarios del modelo europeo ICON. Son la misma
  previsión con pequeños cambios, para ver cuánto puede variar. Dice qué
  probabilidad hay de que el viento o las rachas pasen el límite de tu dron
  y qué viento es probable a tu altura (de «tanto» a «tanto»). Con
  probabilidad media (40 % o más) pasa a «precaución» aunque la previsión
  diga que está tranquilo; con probabilidad alta (70 % o más), «no vueles».
  Son las bandas de los avisos de AEMET.
- **En lo alto de un cerro, más viento.** Los modelos ven el terreno
  suavizado y en una loma, una sierra o un acantilado se quedan cortos. La
  app mira el relieve a 1 y 2,5 km a la redonda y, si estás en alto, sube
  el viento como dice el Eurocódigo para el viento en colinas: con 100 m
  sobre el entorno a 1 km, sobre un 15 % a 120 m. En llano o en un valle no
  cambia nada. Lo ves en el perfil de viento de cada hora («por el relieve»).
- **Un quinto modelo en el acuerdo entre modelos:** el de la Met Office
  británica (UKMO), junto a ECMWF, GFS, ICON y Météo-France.
- El Diagnóstico dice cuántas horas trajeron los modelos y los escenarios,
  y el relieve del sitio.
- En moto no se descarga nada de esto: no se gastan datos.

## 0.52.0 · 20-12-2026

- **Compartir una ruta en moto.** Cada ruta tiene un botón «Compartir»:
  manda por WhatsApp (o copia) cómo pinta la salida elegida, la hora de
  llegada, desde qué kilómetro hay que tener ojo y las mejores salidas de
  los próximos días, con el enlace a Moto Forecast.
- **Sin cobertura, la previsión de tus sitios sigue ahí.** Antes solo se
  guardaba la del último lugar que miraste: mirar otro sitio con red
  borraba la de casa. Ahora se guardan los cuatro últimos.
- **Un fallo de red ya no borra lo que tenías.** Si no se puede actualizar,
  los vuelos planificados, los trabajos y el Kp se quedan con lo último que
  llegó, en vez de quedarse en blanco.
- **ENAIRE se vuelve a preguntar.** Si no respondió, la app lo intenta de
  nuevo cada 5 min con ella abierta, al volver a ella y en cuanto vuelve la
  cobertura. Antes el «no se pudo consultar» se quedaba para siempre.
- **Tu ubicación, más fiable.** Ya no vale una posición de hace 10 min
  (en coche son kilómetros): como mucho de hace 1 min. Si el móvil solo da
  una aproximada (por antenas), pide el GPS fino; si aun así no llega, se
  ve el «±» y un aviso, porque las zonas de ENAIRE pueden no ser las del
  sitio exacto.
- **La ventana de hoy no empieza en una hora que se acaba.** A las 12:55
  la hora de las 12 ya no cuenta como ventana: no da tiempo a montar y
  despegar (hacen falta al menos 20 min).
- **Correcciones:**
  - La última hora de la previsión salía sin rachas ni lluvia (Open-Meteo
    no da la hora siguiente): ya no se enseña.
  - Si el móvil tenía los datos guardados estropeados, la app se quedaba en
    blanco: ahora arranca con lo que valga.
  - Un hueco en los datos de Kp de NOAA ya no cuenta como Kp 0 (tranquilo).
  - La columna de lluvia dice «—» sin dato, no «—%».
  - El aviso «no se pudo calcular» se quita solo cuando ya calcula.
  - Con muchos planes y trabajos con traza, la app va más fluida.

## 0.51.0 · 19-12-2026

- **Moto Forecast en su propio enlace: `/moto`.** Abre la app ya en modo
  moto (…/drone-forecast/moto/). Si la instalas desde ahí, sale en el móvil
  como **Moto Forecast**, con su icono de moto, y abre siempre en moto.
- **Mejor previsión para rodar:**
  - **Helada de esta noche.** Hasta 6 h después de la última hora bajo cero
    avisa de placas en umbrías y puentes, aunque el aire ya esté a 8 °C.
  - **Niebla que el modelo no ve.** Con el aire casi saturado, sin viento y
    el sol bajo, avisa de «posible niebla» (la de los valles al amanecer).
  - **El asfalto tarda en secarse.** Tras 1 mm o más de lluvia, de noche,
    con frío o con el aire húmedo, sigue «mojado» unas horas más.
  - **Sol de cara en tus rutas.** Con el sol a menos de 15° del horizonte y
    delante de ti, el tramo pasa a «precaución» (salvo con el cielo cubierto
    o niebla).
  - **Viento de costado más claro.** Solo dice «de cara» o «a favor» si
    casi no cruza; si no, dice por qué lado te da y con cuánta fuerza.
- **Rutas al día.** Con la pestaña abierta, la previsión se descarga sola
  cada 30 min, y «si sales ahora» y la mejor salida se rehacen cada 10 min.
  La mejor salida ya no puede ser una hora que ha pasado, y la pestaña va
  más rápida con varias rutas.
- **Un toque suelto ya no borra un GPX importado** al editar la ruta: para
  marcar a mano, «Vaciar» antes.
- **En moto, la mejor ventana de un día de lluvia es de día**, no de
  madrugada.
- **En moto, nada del dron:** el diálogo del lugar y su mapa no hablan de
  vuelo ni consultan ENAIRE, y la app ya no descarga el Kp, las órbitas ni
  el consenso de modelos (menos datos móviles). Al volver al dron, se piden.

## 0.50.0 · 19-12-2026

- **Viento de costado en tus rutas.** En una ruta la app sabe hacia dónde
  vas en cada tramo, y lo que saca la moto del carril es el viento que te da
  de lado, no el de cara. Ahora cada tramo mira la parte de las rachas que
  cruza tu marcha: desde 39 km/h de costado pide precaución, y desde 62 km/h
  dice «mejor no salir» (escala Beaufort: viento fuerte y temporal). Así,
  una misma racha puede ser verde en el tramo en que te da de cara y naranja
  en el siguiente, al girar. Se ve en el mapa y en «Tramo a tramo», que
  ahora dice de dónde te da el viento: de cara, a favor o de costado por la
  izquierda o la derecha.

## 0.49.0 · 19-12-2026

- **Tus rutas en el mapa, por colores.** En cada ruta, «Ver en el mapa»
  enseña el recorrido con cada tramo del color del tiempo que tendrás al
  pasar por él: verde (buen momento), naranja a rayas (con precaución) y
  rojo a puntos (mejor no salir). Al elegir otra hora de salida, los
  colores cambian en el mismo mapa, sin perder el zoom ni lo que lo hayas
  movido. Se ve de un vistazo dónde te pilla la lluvia o el hielo.

## 0.48.0 · 19-12-2026

- **Modo moto.** En Ajustes, «Uso de la app» → **Moto**, y la app cambia
  entera: color verde azulado, título «Moto Forecast» y el semáforo dice
  «Buen momento para rodar», «Rueda con precaución» o «Mejor no salir».
  Desaparece lo del dron (zonas de ENAIRE, satélites, Kp, trabajos, diario,
  planes). Para volver, «Uso de la app» → Dron: todo lo tuyo sigue ahí.
- **Lo que mira en moto:** viento y rachas (a partir de 39 y 50 km/h,
  Beaufort y avisos de AEMET), lluvia y asfalto mojado (también si ha llovido
  hace poco), tormentas, **hielo en la carretera** (bajo 3 °C, como avisa la
  DGT), **frío en marcha** (la sensación térmica a tu velocidad de crucero:
  a 4 °C y 90 km/h se sienten −4 °C), calor fuerte, niebla y noche.
- **Rutas.** Pestaña nueva en moto. Marca la ruta tocando el mapa,
  buscando pueblos o importando un GPX, KML o KMZ de tu app de rutas.
  La app mira el tiempo a lo largo del camino **a la hora a la que pasarás
  por cada sitio** (con una parada de 15 min cada 2 h). Te dice:
  - cómo te va si sales ahora y a qué hora llegas;
  - la **mejor hora para salir** cada día de la semana;
  - qué pasa si sales a otra hora;
  - tramo a tramo, dónde y cuándo empieza lo malo.
- La velocidad de crucero se elige arriba (40–130 km/h) y cada ruta tiene la
  suya. Las rutas van en la copia de seguridad.

## 0.47.1 · 18-12-2026

- **Nombres de zonas de ENAIRE sin código raro.** Algunas zonas traen HTML
  en el nombre. Por ejemplo, la del Hospital de Torrecárdenas (Almería) salía
  como «Hospital de Torrecárdenas <br><b>Datos NO AIP.</b>…». Ahora el nombre
  es solo «Hospital de Torrecárdenas», y lo demás («Datos NO AIP. Fuente de
  la información: AESA.») va dentro de la zona, con lo que dice ENAIRE.

## 0.47.0 · 18-12-2026

- **Termografía fotovoltaica en plantas con seguidores.** En «Hacia dónde
  miran los paneles» hay una opción nueva: **Seguidor (giran de este a
  oeste)**. La irradiancia se calcula con el panel siguiendo al sol (hasta
  60° de giro). Al amanecer y al atardecer, los seguidores se aplanan para
  no hacerse sombra entre filas, y la app también lo tiene en cuenta:
  esas horas no salen mejor de lo que son. Con seguidor no se pide la
  inclinación.

## 0.46.2 · 18-12-2026

- **Lo que abres se queda abierto.** Una zona de ENAIRE desplegada, «Zonas
  que no te afectan», «Nubes del día» o la gráfica del viento ya no se
  vuelven a plegar al tocar una hora de la tabla, al cambiar la hora o al
  llegar datos nuevos.

## 0.46.1 · 17-12-2026

Revisión a fondo de la app. Lo que se ha arreglado:

- **La lluvia y las rachas, en su hora.** Open-Meteo da la lluvia, su
  probabilidad, las rachas y la radiación como resumen de la hora anterior
  (el dato de las 16:00 es lo que pasa de 15 a 16), y la app los ponía en la
  hora siguiente. Una hora con chubasco o con rachas fuertes podía salir en
  verde, dentro de la mejor ventana. Ahora cada dato cae en su hora. En
  termografía FV, la ventana de la tarde ya no se alarga una hora de más.
- **Rachas de otro modelo**: si la previsión principal no trae rachas y otro
  modelo las ve por encima del límite de tu dron, la hora sale en ámbar (antes
  seguía en verde).
- **Sin cobertura**, la app ya no reintenta la descarga cada minuto: lo hace
  cada 5. Antes gastaba batería y datos y cerraba la gráfica del viento cada
  vez. La gráfica abierta sigue abierta al repintar.
- **«Nubes por altura»**: si fallaba la descarga, la repetía sin parar
  (cientos de peticiones en segundos). Ahora lo intenta una vez y, si quieres
  otra, la cierras y la vuelves a abrir.
- **Buscar un sitio**: una búsqueda lenta ya no sustituye a la que has hecho
  después.
- **Aviso de ventana tras importar una copia**: en un móvil nuevo salía
  «Activo» pero nunca avisaba, porque el navegador no lo tenía registrado.
  Ahora se apaga y te pide que lo vuelvas a activar. Los mensajes de error del
  aviso tampoco desaparecen al repintar.
- **Copias de seguridad más seguras**: un plan con un identificador o una
  zona horaria raros se descarta (podía meter líneas en el `.ics` o dejar la
  app sin previsión). Una zona horaria desconocida en la previsión ya no la
  tumba.
- Detalles:
  - Un enlace raro en un aviso de ENAIRE ya no deja la capa como
    «incompleta».
  - Un dron personalizado con la temperatura mínima por encima de la máxima
    se corrige solo.
  - En inspección, «Turbulencia junto a estructuras» ya no pisa a la
    turbulencia general.
  - Al cambiar de lugar, el aviso de «previsión guardada» ya no habla del
    anterior.

## 0.46.0 · 17-12-2026

- **Termografía fotovoltaica: la irradiancia, en el plano de los paneles.**
  La norma (IEC TS 62446-3) pide los 600 W/m² sobre el módulo, y la app los
  medía en horizontal. En invierno, unos paneles inclinados al sur reciben
  bastante más que el suelo: con el sol de diciembre en Madrid, 480 W/m² en
  horizontal son más de 700 en un panel a 30°. Antes esas horas salían en
  rojo y ahora salen en verde. Al revés, si los paneles miran al este, por
  la tarde reciben menos.
- En **Ajustes**, con la misión «Termografía fotovoltaica», pones la
  **inclinación** de los paneles y **hacia dónde miran**. Por defecto, 30° y
  al sur, lo más habitual. El factor «Irradiancia» dice con qué paneles se ha
  calculado. Si falta algún dato para calcularla en los paneles, usa la
  horizontal de siempre y lo avisa.

## 0.45.0 · 25-11-2026

Preparando la app para abrirla a más gente:

- **Copia de seguridad.** En Ajustes, **Exportar todo** baja un fichero con
  tus ajustes, lugar, favoritos, diario, vuelos planificados y trabajos; con
  **Importar una copia** lo recuperas en otro móvil (o si la app cambia de
  dirección, porque lo que guarda el navegador no viaja solo). Antes de
  sustituir nada te dice qué trae y te pregunta. Un fichero roto o que no es
  una copia no toca nada.
- **Privacidad y aviso legal**, en el pie (Ajustes): qué guarda la app (todo
  en tu móvil, sin cuentas ni estadísticas), a quién pregunta y qué le
  envía, y que la decisión de volar es siempre del piloto. Tiene enlace
  directo: la dirección de la app con `#privacidad` al final.

## 0.44.0 · 23-11-2026

- **La previsión de cada día del trabajo, con un toque.** En la tarjeta de
  un trabajo, toca cualquier día del permiso y se abre debajo su previsión
  hora a hora (viento a tu altura, rachas, temperatura, lluvia, cielo,
  satélites y Kp), con el dron, la altura y el tipo de trabajo de ese
  trabajo. Tu horario va en negrita y la jornada propuesta, con raya; en una
  traza, cada hora es la del peor punto. Tocar el día otra vez (o la ✕) la
  cierra.

## 0.43.0 · 23-11-2026

- **Novedades dentro de la app.** Toca la versión del pie (en Ajustes) y ves
  todo lo que ha cambiado desde la primera versión: arriba **lo más
  importante hasta ahora** y debajo cada versión con su fecha, la más nueva
  primero. Funciona también sin conexión.
- **Tras cada actualización**, arriba en Previsión sale «Actualizada a la
  vX» con **Ver las novedades**: te enseña solo lo nuevo desde la versión
  que tenías. Sale una vez; con la ✕ lo quitas.
- El historial lleva ahora la fecha de cada versión.

## 0.42.0 · 23-11-2026
- **El aviso de los vuelos de una traza mira la traza entera.** Los vuelos
  que apuntas desde un trabajo en una traza o en varios sitios llevan sus
  puntos de tiempo: el aviso en segundo plano y la tarjeta de «Vuelos
  planificados» juzgan cada hora con el peor de ellos, no solo con el
  primero. Si a mitad de la traza se pone a soplar, te avisa. La tarjeta
  dice en cuántos puntos se mira.

## 0.41.1 · 23-11-2026
- **«No solapar con otros trabajos» reserva el día del vuelo, entero, y solo
  ese.** Antes guardaba solo las horas del vuelo y otro trabajo podía caer
  esa misma tarde. Ahora el día que se elige para volarlo queda para él (y
  tampoco cae en un día con un vuelo planificado a mano). Las fechas del
  permiso nunca se reservan: los demás días siguen libres para otros
  trabajos.

## 0.41.0 · 23-11-2026
- **Trabajos en una traza o en varios puntos.** En «Zona de trabajo» eliges
  **Un punto** (como hasta ahora), **Varios puntos** o **Traza**. Los puntos
  se marcan tocando el mapa del formulario (con «Quitar el último» y «Borrar
  todo»), o se **importan de un fichero KML, KMZ o GPX**: Google Earth, una
  ruta de GPS o una misión de **DJI Pilot 2** (el KMZ tal cual).
- El tiempo se mira a lo largo de la traza (un punto cada 3 km, hasta 12) o
  en cada sitio, en una sola descarga, y **cada hora manda el punto peor**:
  si en un tramo hace viento, ese rato el trabajo no se puede. La tarjeta
  dice la longitud de la traza y en cuántos puntos se ha mirado.
- Los vuelos que apuntes en «Vuelos planificados» se vigilan en el primer
  punto de la zona.
- **Trabajos va por su cuenta**: el sitio se elige en el propio formulario
  (buscar un sitio o unas coordenadas, tu ubicación, tocar el mapa o importar
  un fichero), sin pasar por el lugar de la pantalla de Previsión.
- **No solapar con otros trabajos.** Marca un trabajo así cuando salís los
  dos (o todo el equipo): sus horas no se reparten a ningún otro trabajo, y
  él tampoco pisa a los demás ni a tus vuelos planificados a mano. Se
  reparte primero el permiso que antes acaba; los días que pierde un trabajo
  por eso dicen «Otro trabajo».

## 0.40.1 · 23-11-2026
- **El aviso en segundo plano y la app sin conexión, arreglados.** El fichero
  del instalador con aviso (`sw-modulo.js`) no se subía a la web: desde la
  0.11.0 el aviso de ventana y de vuelos planificados nunca llegó a funcionar,
  y en Chrome la app tampoco quedaba guardada para usarla sin cobertura (el
  error «Instalador: … 404» del diagnóstico). Ahora se publica, y una prueba
  falla si algo que la app pide se queda fuera.
- Publicar ya no falla a ratos con «No artifacts named github-pages».

## 0.40.0 · 23-11-2026
- **Planificador de trabajos** (pestaña nueva, **Trabajos**). Para cada
  encargo pones el nombre, el lugar (el de arriba o un favorito), el tipo de
  trabajo (fotogrametría, termografía, inspección…), las **fechas del
  permiso**, el **horario** en que se puede volar, cuántas **jornadas** lleva
  y cuántas horas de vuelo por jornada, y si **se puede partir** en días
  sueltos (un vuelo el martes y otro el jueves) o tienen que ser seguidos.
- La app elige los mejores días dentro del permiso según la previsión: el
  tramo de horas en verde dentro de tu horario (o en ámbar, si no hay verde),
  y lo enseña con un día por casilla, cada uno con su hueco o con por qué no
  se puede («Viento», «Lluvia», «Sin previsión»…).
- Si el permiso va más allá de la previsión (7 días), te dice lo que ya se
  sabe y lo que falta por ver.
- **Apuntar los vuelos** los pasa a «Vuelos planificados», con el aviso si
  empeoran. Si la previsión cambia y aparecen días mejores, te lo dice y los
  mueves con un toque.
- Se juzga con el dron y la altura que tienes puestos al crearlo, como
  misión el tipo de trabajo.

## 0.39.0 · 23-11-2026
- **Los días sin vuelo dicen por qué.** Debajo de «Sin vuelo», cada tarjeta
  de la semana lleva la razón en una palabra: **Viento**, **Rachas**,
  **Lluvia**, **Tormenta**, **Hielo**, **Frío**, **Nubes bajas**… Es lo que
  más horas con luz tumba ese día (de noche siempre está la luz en rojo y no
  cuenta). Si a hoy ya solo le quedan horas de noche, pone **Noche**. Así
  sabes de un vistazo si merece la pena mirar el día o si no hay nada que
  hacer.

## 0.38.0 · 23-11-2026
- **«Mis drones» más fácil.** En Ajustes, tus drones salen ahora como
  etiquetas, cada una con su ✕ para quitarla, y debajo un desplegable
  **Añadir un dron…** agrupado por marcas (DJI, DJI anteriores, Enterprise,
  Agras y FlyCart, Autel, Skydio, Parrot). Antes eran 50 casillas en dos
  columnas con los nombres partidos; la pantalla de Ajustes es ahora un
  tercio más corta.

## 0.37.0 · 22-11-2026
Una pantalla principal más clara y más corta (de casi 4 pantallas de móvil
a menos de 3):

- **Lo que más usas, antes.** Debajo del cartel van ahora los días y la
  tabla hora a hora; las zonas de ENAIRE pasan después.
- **El cartel va al grano.** Arriba solo lo que no está en verde, lo peor
  primero; las condiciones en verde (o sin dato) quedan plegadas debajo
  («8 condiciones más, en verde»), por si las quieres ver.
- **Las zonas de ENAIRE, plegadas.** De cada una se ve qué pide, cómo se
  llama y de qué altura a qué altura; al tocarla, lo que dice ENAIRE y a
  quién llamar.
- **«Nubes del día» se lee bien.** Texto normal y nítido, no en negrita
  diminuta, y las franjas de nubes ocupan todo el ancho.
- Las condiciones nuevas tienen su icono (turbulencia, tormentas, hielo) y
  dicen las cosas en palabras («Tormentas: aire estable», «Hielo en
  hélices: −2 °C»); las cifras técnicas pasan al detalle.
- La línea de las nubes ya no sale en el cartel (se leía mal sobre el
  color); sigue en el detalle de cada hora.

## 0.36.0 · 22-11-2026
- **Flechas de viento en el mapa.** En el «Mapa del tiempo», elige **Viento
  a tu altura**: una flecha por zona que apunta hacia donde va el viento,
  con su fuerza escrita en tus unidades y del color del semáforo con tu
  dron (verde, ámbar o rojo). Es el viento a la altura a la que vuelas, no
  a 10 m. Abajo te dice entre cuánto y cuánto sopla en la zona y hasta
  dónde llegan las rachas, a la hora de la barra.
- Si mueves el mapa mientras se está cargando, ya no se descarga dos veces
  lo mismo.

## 0.35.0 · 22-11-2026
- **Mapa de «dónde se puede volar».** En el mapa de elegir punto, marca
  **Mapa del tiempo**: ahora lo primero que enseña es el semáforo de toda
  la zona, celda a celda, **con tu dron, tu altura y tus límites**, a la
  hora que elijas con la barra (próximas 48 horas). Si tu punto sale en
  rojo, ves si a unos kilómetros hay un sitio en verde. Abajo te dice
  cuántas celdas hay de cada color y por qué está el rojo (viento, rachas,
  lluvia…).
- Es el mismo juicio que el cartel de la pantalla principal, por el tiempo.
  Las zonas de ENAIRE se siguen viendo encima, aparte.
- Las nubes bajas, medias y altas siguen en el mismo menú del mapa.

## 0.34.0 · 22-11-2026
- **Nubes por altura, como el «airgram» de Windy.** En la vista de horas,
  abre **Nubes por altura**: un gráfico con las horas a lo ancho y la altura
  sobre el suelo a lo alto (de 100 m a 9 km). Cada nivel sale más oscuro
  cuanto más densa es la nube, y tu altura de vuelo va marcada con una raya
  roja. Debajo te lo dice en palabras para la hora que tengas abierta: «Capa
  densa de 600 m a 1,8 km · capa dispersa de 7,5 a 9 km», y avisa si tu
  altura queda DENTRO de una capa.
- **Mapa de nubes.** En el mapa de elegir punto, marca **Mapa de nubes** y
  verás la zona cubierta o despejada: elige nubes bajas, medias o altas y
  mueve la barra para ver las próximas 48 horas. Más oscuro, más cubierto;
  abajo dice cuánto cubren de media.
- Los datos son de los modelos (la misma fuente de siempre, Open-Meteo):
  se piden solo al abrir cada cosa, para no gastar datos.

## 0.33.0 · 22-11-2026
- **Las nubes por capas, como en Windy.** En la vista de horas sale «Nubes
  del día: bajas, medias y altas», una franja por capa y por hora (más
  oscuro, más cubierto). Así sabes qué nubes vienen: las bajas tapan y dan
  luz plana; las altas (cirros) dejan pasar el sol y al atardecer suelen
  dar color. Debajo, **Mapa de nubes en Windy** abre Windy en tu punto con
  la capa de nubes, para ver lo que viene de alrededor.
- Al tocar una hora, el detalle dice cuánto cubre cada capa y qué luz vas a
  tener para las fotos (sol directo, tamizado, plana, o nubes a ratos con
  sombras que se mueven).
- **La base de nubes mira las nubes bajas**: un cielo cubierto de nubes
  altas ya no te pone en ámbar o rojo, porque no tapan el dron.
- **Aviso de niebla que se puede formar**: con el aire saturado, sin viento
  y sin sol (de noche y al amanecer), ámbar aunque la previsión no pinte
  niebla.

## 0.32.0 · 21-11-2026
Una previsión más fina a la altura de vuelo, mirando lo que miran las
grandes apps de drones y del tiempo (Aloft, UAV Forecast, Windy). El rojo
(«No vueles») sigue saliendo solo cuando la previsión principal pasa un
límite claro; lo dudoso sale en ámbar con su porqué, para que no se escape
nada.

- **Hielo en las hélices.** Con 3 °C o menos a tu altura, la app mira si hay
  humedad visible (niebla, llovizna, nubes a tu altura, aire saturado): si
  la hay, ámbar, porque el hielo en las palas les quita sustentación. Con
  lluvia o llovizna engelante, rojo. Con calor ni sale.
- **Riesgo de tormenta aunque no esté prevista.** Con aire muy inestable
  (mucha energía para nubes de tormenta, el CAPE), ámbar: pueden formarse de
  repente, sobre todo por la tarde. La tormenta prevista sigue en rojo.
- **Las rachas de los cuatro modelos.** Además de la previsión principal, se
  miran las rachas que ven ECMWF, GFS, ICON y Météo-France. Si alguno las ve
  por encima del límite de tu dron, ámbar y te dice cuál.
- **Turbulencia.** Avisa del viento muy racheado (rachas mucho más fuertes
  que el viento medio), del viento que cambia de dirección entre el suelo y
  los 120 m y del que crece mucho con la altura.
- **Toda la gama de DJI.** Además de la actual, ya están los modelos
  anteriores (Mini 2, Mini SE, Mini 3, Mini 3 Pro, Mini 4 Pro, Air 2, Air 2S,
  Air 3, Mavic 2, Mavic 3 / Classic / Pro, Avata, Avata 2, FPV, Phantom 4
  Pro / RTK / Multispectral, Inspire 2 y 3), los Enterprise (Mavic 2
  Enterprise Advanced, Mavic 3 Multispectral, Matrice 30, 300, 350 y 3D) y
  los de carga y campo (FlyCart 30, Agras T50 y T25), con el viento y la
  temperatura de su ficha. Si tenías guardado un modelo anterior, ahora
  sale tal cual en vez de su sucesor.

## 0.31.0 · 21-11-2026
- **Modo «Al sol».** En Ajustes → **Pantalla** puedes elegir «Al sol
  (máximo contraste)»: fondo blanco puro, texto negro, colores del
  semáforo más oscuros, bordes marcados y la letra un poco más grande. Se
  lee bastante mejor a pleno sol en el campo. Todo el texto pasa el nivel
  más alto de contraste (WCAG AAA).
- En el mismo sitio puedes fijar la pantalla clara u oscura, o dejar la del
  móvil (como hasta ahora). Se recuerda al volver a abrir la app.

## 0.30.0 · 19-11-2026
- **Del vuelo planificado al diario, con un toque.** Cuando llega la hora de
  un plan, su tarjeta dice «En marcha» y tiene **He volado**. Cuando
  termina, se queda 12 horas más con «Terminado: ¿cómo ha ido?» y el botón
  **Guardar en el diario**.
- Al guardarlo, el diario apunta el vuelo con su lugar y su hora (no la de
  ahora), lo que decía la previsión en su peor hora y, de partida, la nota
  del plan. Después el plan sale de la tarjeta.

## 0.29.2 · 19-11-2026
Correcciones del mapa de zonas de ENAIRE (otra revisión a fondo):

- **Al tocar un punto del mapa, sus zonas se preguntan a ENAIRE por ese
  punto exacto**, igual que la tarjeta «Zonas UAS». Antes se sacaban de las
  formas dibujadas, que están simplificadas para pintar: con el mapa alejado
  una zona pequeña podía no estar, y si movías el mapa después de marcar
  podía decir «Fuera de las zonas de ENAIRE» o «no te afecta» estando
  dentro. Si alguna capa de ENAIRE no responde, ya no dice «fuera».
- Si en la parte del mapa que miras hay más zonas de las que ENAIRE manda de
  una vez, lo dice («acerca el mapa para verlas todas») en vez de dar por
  completo lo que llegó.
- Si una capa de ENAIRE falla, al mover el mapa se vuelve a intentar (antes
  se quedaba sin ella hasta salir de esa zona).
- Al alejar el mapa, una respuesta que llegaba tarde ya no pinta zonas a
  medias; y lo que ya no miras se deja de descargar (ahorra datos en 4G).
- Arrastrar el mapa con muchas zonas va más suave.
- Los vuelos planificados antes de 0.29.1 se quedan con el dron que tengas
  puesto al abrir la app, y ya no cambian si luego cambias de dron.

## 0.29.1 · 19-11-2026
Correcciones en los vuelos planificados (una revisión a fondo de lo nuevo):

- **Cada plan se juzga con su dron y su altura**, los de cuando lo
  planificaste, y la tarjeta lo dice («… · DJI Mavic 3 Enterprise a 120 m»).
  Antes, si cambiabas de dron para otro trabajo, te podían llegar avisos de
  «empeora» sin que hubiera cambiado el tiempo, o no llegarte uno de verdad.
- **El aviso de «pasa a rojo» suena y vibra** aunque tengas en la bandeja el
  de «pasa a ámbar» (antes lo sustituía en silencio). Si el plan mejora, el
  aviso viejo de «empeora» se quita solo.
- **Un plan que borras ya no puede volver a avisarte**: si lo borrabas justo
  mientras el móvil miraba en segundo plano, se podía quedar vigilándolo.
- Si vuelves a guardar un plan (por ejemplo, con otra duración), el aviso
  vuelve a contar desde cómo está ahora la previsión.
- La tarjeta y el aviso en segundo plano juzgan igual: la tarjeta ya no dice
  «ha empeorado» por algo que nunca te llegaría como aviso.
- La previsión de los planes en otros lugares se renueva cada media hora
  (con la app abierta días, el informe para el cliente podía salir con una
  previsión vieja).
- Con 20 planes (el tope), al intentar guardar otro te lo dice en vez de
  descartarlo sin avisar.

## 0.29.0 · 19-11-2026
- **Te sugiere cuándo planificar.** Al planificar un vuelo, debajo de la
  previsión sale **Con 2 h seguidas en verde:** y un botón por cada día en
  que caben esas horas seguidas en verde, con la hora a la que empieza el
  hueco («Mañana 10:00», «sáb 21 9:00»…). Tócalo y se eligen ese día y esa
  hora. Si cambias la duración, cambian los huecos.
- Si ningún día tiene esas horas en verde, te enseña los huecos en ámbar y
  lo dice; si tampoco hay, te dice que no caben en toda la previsión.

## 0.28.0 · 19-11-2026
- **Informe para el cliente de un vuelo planificado.** Cada plan de
  **Vuelos planificados** tiene **Informe para el cliente** (en cuanto la
  previsión llega a ese día). Es el informe de siempre, listo para imprimir
  o guardar en PDF, pero de ese vuelo: el día y las horas planificadas, tu
  nota, cómo está la previsión de esas horas, la tabla solo con ellas y los
  factores de la peor hora.
- Las zonas de ENAIRE son las del punto del plan, aunque estés mirando otro
  lugar en la pantalla: la app se las pregunta a ENAIRE en el momento.

## 0.27.0 · 19-11-2026
- **Un vuelo planificado, al calendario.** Cada plan de la tarjeta
  **Vuelos planificados** tiene **Al calendario**. En el móvil abre el menú
  de compartir: elige tu calendario para guardarlo, o WhatsApp o el correo
  para mandárselo al cliente. Si el navegador no deja compartir ficheros,
  lo descarga (un `.ics`, que se abre con cualquier calendario).
- El evento lleva la fecha y las horas, el lugar con un enlace al mapa, tu
  nota y cómo estaba la previsión al exportarlo, y un recordatorio la
  víspera para que mires la previsión otra vez.

## 0.26.0 · 19-11-2026
- **La semana con todos tus drones.** Si tienes marcados otros drones en
  Ajustes → Mis drones, debajo de la fila de días sale **Con tus otros
  drones**: para cada uno, la mejor ventana de cada día («Mañ. 10–14 h»), en
  verde o ámbar como arriba, o «—» si ese día no se puede volar con él. Así
  ves de un vistazo qué día sale el vuelo con el dron que aguanta más
  viento. Tocar un día lo abre en la tabla de horas.

## 0.25.0 · 19-11-2026
- **Vuelos planificados.** Con el botón **Planificar vuelo** (debajo del
  cartel) eliges el día, la hora de empezar y cuánto dura el vuelo, por
  ejemplo el de un cliente, y una nota. Antes de guardarlo ya te dice cómo
  está la previsión de esas horas.
- Los planes salen en la tarjeta **Vuelos planificados** de la pantalla
  principal, con su estado de ahora (verde, ámbar o rojo, y por qué). Si ha
  empeorado desde que lo planificaste, lo dice en rojo.
- **Te avisa si empeora.** Con el aviso activado en Ajustes, el móvil mira
  tus planes cuando revisa en segundo plano y te manda una notificación si
  la previsión pasa de verde a ámbar o rojo, o de ámbar a rojo. Si mejora y
  luego vuelve a empeorar, te avisa otra vez. Los planes que ya pasaron
  desaparecen solos.
- Para planificar, el día tiene que estar dentro de la previsión (7 días).

## 0.24.0 · 18-11-2026
- **El diario, a hoja de cálculo.** En Diario, el botón **Exportar a hoja
  de cálculo (CSV)** baja un fichero que se abre tal cual en Excel o en
  Hojas de cálculo de Google, con una fila por vuelo: fecha, hora, lugar,
  coordenadas, dron, misión, altura, lo que decía la previsión (verde, ámbar
  o rojo, viento, rachas, Kp, satélites y por qué avisaba), tu valoración y
  tu nota. Va con «;» y coma decimal, que es lo que entienden en español, y
  con los acentos bien.
- La copia en JSON sigue ahí, como **Copia de seguridad (JSON)**.

## 0.23.0 · 18-11-2026
- **Las zonas de ENAIRE, dibujadas en el mapa.** Al elegir el punto en el
  mapa (Lugar → Elegir en el mapa) ves encima las zonas UAS de la parte que
  estás mirando: rojo si está prohibido, naranja si hace falta autorización,
  amarillo si hay condiciones. Las que no te afectan a la altura a la que
  vuelas salen solo con el borde a trazos. Debajo del mapa te dice cuántas
  hay a la vista y cuántas te afectan.
- **Toca un punto y sabrás qué zonas lo pisan** antes de elegirlo: cada
  una con lo que pide, de qué altura a qué altura va y si te afecta a tu
  altura. Así puedes mover el punto de despegue hasta salir de una zona sin
  ir probando lugar a lugar.
- Si alejas mucho el mapa te pide acercarlo (con media España a la vista
  serían miles de zonas). Si alguna capa de ENAIRE no responde, lo dice.

## 0.22.0 · 18-11-2026
- **Aviso de versión nueva.** Cuando se instala una versión nueva de la
  app, sale abajo «Hay una versión nueva de la app» con el botón
  **Actualizar**. Antes, con la app instalada y sin cerrarla del todo,
  podías seguir viendo la versión vieja sin saberlo (por eso los avisos de
  ENAIRE te salían aún con el formato antiguo). Además, al volver a la app
  comprueba si hay versión nueva (como mucho cada media hora).
- **ENAIRE, probado con tus zonas de Murcia** (San Javier, Academia
  General del Aire, TLP): cuando una zona trae varios correos («;») salen
  todos como botones, y los tipos de zona se dicen en palabras
  («Restringida (R)», «Temporalmente Segregada (TSA)», «CTA (área de
  control)», «Helipuerto»).
- Las alturas se leen mejor: «Desde 3200 m hasta 30.450 m sobre el nivel
  del mar», sin repetirlo.

## 0.21.0 · 17-11-2026
**Los avisos de ENAIRE, rehechos con sus datos reales.**

- **Tarjeta propia, «Zonas UAS · ENAIRE»**, debajo del cartel. Arriba, lo
  que importa a tu altura de vuelo: «Necesitas autorización a 120 m · 5
  zonas te afectan», «Prohibido volar», «A 30 m no te afecta ninguna zona»…
  En el cartel queda una fila con el resumen («Zonas UAS: Autorización (5)
  ›») que te lleva a la tarjeta.
- **Cada zona con lo útil**: qué hace falta (prohibido, autorización,
  condiciones), **desde qué altura y hasta cuál** aplica («Desde 60 m hasta
  305 m sobre el suelo»), qué es (CTR, ATZ, aeródromo, restricción al vuelo
  fotográfico), el motivo y el horario si lo tiene.
- **Te dice si te afecta a tu altura.** Si una zona empieza más arriba de
  donde vuelas, va aparte, en gris («No te afecta a 30 m»). Al cambiar la
  altura se recalcula. Las zonas referidas al nivel del mar se comparan con
  la altura del terreno.
- **La frase importante, resaltada**: la que ENAIRE marca («NO permitido el
  vuelo a drones excepto coordinación con el Aeródromo»), sin repetirla si
  varias zonas dicen lo mismo.
- **Contactos que se tocan**: correo, teléfonos y enlaces (ENAIRE Planea,
  Aena, circulares AIC) como botones.
- **Se acabó el HTML a la vista**: antes salían etiquetas como
  «<elem>» o «<font color…>». Ahora el texto completo de ENAIRE está limpio,
  plegado debajo de cada zona.
- **Arreglado**: la app pedía a ENAIRE una capa que no existe, así que a
  menudo decía «No se pudo consultar ENAIRE del todo», y la restricción de
  cada zona no se leía bien. Ahora se usan los campos reales de ENAIRE.
- El informe para el cliente lista cada zona con su restricción y sus
  alturas.

## 0.20.0 · 17-11-2026
- **Compartir dice más.** Si hoy y mañana no se puede volar, el mensaje
  añade cuándo es la próxima ventana («Próxima ventana: mar 23
  10:00–14:00»), o que no la hay en toda la semana. Y si tienes marcados
  «Mis drones», una línea con cómo está cada uno ahora («Otros drones ahora:
  DJI Mavic 3 Enterprise ✓, DJI Neo ✕»).
- La mejora diaria tiene trabajo otra vez: hay cinco propuestas nuevas en
  la lista (zonas de ENAIRE en el mapa, autonomía estimada, diario a CSV,
  vuelo planificado y ventanas de la semana para todos tus drones). Puedes
  reordenarlas o quitar las que no quieras.

## 0.19.1 · 17-11-2026
- **Vuelve el DJI Mavic 3 Enterprise (M3E / M3T)**, en el grupo DJI
  Enterprise: viento máximo 12 m/s y de -10 a 40 °C, según la ficha de DJI.
  Ya no se vende, pero Aeroscan lo usa. Antes, quien lo tenía guardado
  pasaba sin avisar al Matrice 4E; ahora se queda con el suyo. También se
  puede marcar en «Mis drones».

## 0.19.0 · 30-10-2026
- **Instalar la app con un botón.** Cuando Chrome permite instalarla, en
  Ajustes sale la tarjeta «Instalar la app» con su botón: un toque y
  Chrome pregunta si quieres añadirla a la pantalla de inicio. Instalada
  se abre como una app más, funciona sin cobertura con la última previsión
  y es lo que hace falta para el aviso de ventana. Antes había que
  buscarlo en el menú ⋮ del navegador.
- Si ya la tienes instalada y la abres desde el icono, la tarjeta lo dice.

## 0.18.1 · 29-10-2026
- **Accesibilidad revisada con axe** (la herramienta estándar de
  auditoría), en todas las pantallas y en claro y oscuro: ahora sale sin
  ningún problema. Arreglado: la página entera se anunciaba como un botón
  «marcado» (la marca del modo Recreativo/Profesional se colaba donde no
  debía); faltaba un título principal para los lectores de pantalla, y la
  barra de abajo no contaba como zona de navegación. A la vista no cambia
  nada.

## 0.18.0 · 29-10-2026
**Tus otros drones.**

- En **Ajustes → Mis drones** marca los que tienes. El cartel añade
  debajo de las condiciones cómo está ahora cada uno: «✓ Volar Parrot
  ANAFI UKR», «! Ojo DJI Matrice 4E / 4T (viento a 120 m, rachas)»,
  «✕ No DJI Neo». Sirve para saber, cuando el que tienes elegido no puede,
  si te vale llevar otro.
- Se calcula igual que el veredicto principal (mismo lugar, hora, altura y
  misión), solo cambia el dron.

## 0.17.0 · 29-10-2026
- **Próxima ventana**, en lugar de «Mejor ventana hoy». Si hoy queda una
  ventana, sale la de hoy; si no, el primer día de la semana con horas en
  verde, por ejemplo «Sáb 31 · 08:00–14:00». Tócala y la tabla salta a ese
  día. Si en toda la semana no hay verde, sale la primera «con
  precaución»; y si no hay nada volable, lo dice («Ninguna en 7 días»).

## 0.16.0 · 29-10-2026
- **El cielo de cada hora, con su icono**, como en UAV Forecast: en la
  tabla hora a hora, la columna «Cielo» enseña ☀️, ⛅, ☁️, 🌧️, ⛈️ o 🌙
  según la hora, en vez del porcentaje de nubes. Si la base de las nubes
  queda cerca de tu altura de vuelo, la celda sale en ámbar o rojo.
- Al abrir una hora, el detalle empieza por el cielo y la temperatura
  («⛅ Nubes y claros · 16 °C»).
- Arreglado el título de la tabla, que salía pegado («Hora a hora ·Hoy»).

## 0.15.1 · 29-10-2026
- **Más rápida.** Calcular la previsión de la semana tarda menos de la
  mitad que antes: la app ya no rehace el formato de la fecha en cada hora.
  Se nota al abrirla, al cambiar de lugar o de ajustes y al ver los
  favoritos, sobre todo en móviles modestos.

## 0.15.0 · 29-10-2026
**Pasar de día deslizando el dedo.**

- Desliza a la izquierda sobre la tabla hora a hora (o sobre los días) y
  pasas al día siguiente; a la derecha, vuelves al anterior. La tabla
  entra desde el lado hacia el que vas.
- Encima de la tabla sale el día que estás viendo, con flechas ‹ › a los
  lados para pasar de día con un toque.
- Bajar por la página sigue funcionando igual: solo cuenta como cambio de
  día un gesto rápido y claramente de lado.

## 0.14.1 · 29-10-2026
- **Todos los días a la vista, sin deslizar.** En algunos móviles la tira de
  días no se movía con el dedo y no había forma de llegar a los últimos
  (por ejemplo, al miércoles). Ahora salen en filas de cuatro, todos a la
  vez: cada uno con su nombre, su ventana en corto («10–14 h», o «Sin
  vuelo») y la raya de colores de sus horas. Toca el que quieras.
- Lo mismo con los selectores de dron, misión y altura: en modo
  profesional, si no caben en una línea bajan a la siguiente en vez de
  esconderse por la derecha.

## 0.14.0 · 29-10-2026
**Elegir el punto de vuelo en el mapa**, como en UAV Forecast.

- En el buscador de lugares, **Elegir en el mapa** abre un mapa de
  OpenStreetMap centrado donde estás mirando. Arrástralo con el dedo,
  acércate con + y −, y toca el sitio exacto donde vas a volar: sale una
  marca roja y sus coordenadas. **Usar este punto** lo pone como lugar
  («Punto del mapa») y descarga su previsión y sus zonas de ENAIRE.
- Sirve para parajes, fincas o cubiertas que el buscador no encuentra por
  nombre, y afina la consulta de ENAIRE, que depende del punto exacto.
- Se puede guardar en favoritos como cualquier otro lugar.

## 0.13.0 · 29-10-2026
- **Compartir:** botón nuevo junto a «He volado». Abre el menú del móvil
  (WhatsApp, correo…) con un resumen listo para mandar: lugar, dron y
  altura, si se puede volar ahora (y por qué no, si no), el viento y las
  ventanas de hoy y mañana, con el enlace a la app.
- **La mejor ventana, marcada en la tabla:** las horas de la mejor ventana
  del día llevan una raya verde a la izquierda (ámbar si es «con
  precaución»), para encontrarla de un vistazo al bajar por la tabla.
- «Mejor ventana hoy» ya no se parte en dos líneas cuando no hay ventana:
  dice «Ninguna».

## 0.12.0 · 29-10-2026
**Más como UAV Forecast.**

- **La semana de un vistazo:** cada día de la tira lleva debajo una raya por
  hora con el color de su semáforo. Sin abrir el día ya ves si hay verde y
  a qué horas (las horas que ya han pasado salen apagadas).
- **El cielo en el cartel:** debajo del veredicto, cómo está el cielo y la
  temperatura, por ejemplo «☀️ Despejado · 18 °C» (de noche, con luna).

## 0.11.0 · 29-10-2026
**Aviso de ventana:** la app te avisa cuando mañana haya horas en verde en
alguno de tus favoritos.

- En **Ajustes → Aviso de ventana**, activa la casilla y da permiso de
  notificaciones. A partir de ahí, el móvil mira tus favoritos una o dos
  veces al día, con tu dron, tu altura y tus ajustes, y si mañana alguno
  tiene ventana verde te llega una notificación: «Mañana se puede volar en
  Getafe — Getafe: 08:00–14:00 (6 h)». Como mucho un aviso al día, y solo
  por ventanas verdes (las de «con precaución» no avisan).
- Tocar la notificación abre la app.
- **Probar ahora** mira los favoritos en el momento y te manda la
  notificación, haya ventana o no, para comprobar que llega.
- Funciona en Chrome de Android **con la app instalada** (menú ⋮ →
  «Instalar aplicación»). En los navegadores que no pueden mirar en segundo
  plano, la tarjeta no sale.
- El botón Diagnóstico dice si el aviso está activo y qué día avisó por
  última vez.

## 0.10.0 · 29-10-2026
**La previsión se lee como en UAV Forecast.**

- **Cartel arriba del todo** con el veredicto en grande y del color del
  estado («Se puede volar», «Con precaución», «No vueles»), la hora, tu dron
  y la altura.
- **Condiciones ahora**: una fila por dato (viento con su flecha, rachas,
  lluvia, temperatura, visibilidad, nubes, luz, Kp, satélites, acuerdo
  entre modelos) con su marca ✓ ! ✕. Si algo no está en verde, debajo
  dice por qué. Ya no hay que abrir «Todos los factores».
- **Tabla hora a hora** en vez de la tira que había que deslizar de lado
  (y que en algunos móviles no se deslizaba): una fila por hora con viento
  y su dirección, racha, temperatura, lluvia, nubes, satélites y Kp. Cada
  dato que falla sale en ámbar o rojo, y las horas sin luz, en gris. Hoy
  empieza en la hora en curso. Cabe entera en un móvil de 360 px.
- Toca cualquier parte de una fila para ver su perfil de viento por
  alturas y el detalle de esa hora. La gráfica del día sigue ahí, plegada
  debajo de la tabla.
- Fuera el indicador circular.

## 0.9.0 · 29-10-2026
**Pantalla nueva, pensada como un instrumento de vuelo:** se mira y se
decide en un segundo, a pleno sol.

- **Indicador circular de viento**: el viento a tu altura de vuelo frente al
  límite de tu dron, con marcas en «cómodo» y «límite», y el veredicto al
  lado en grande.
- **Lo importante, arriba del todo.** Modo, dron y altura van en una sola
  fila compacta; la altura se elige de una lista (20 a 120 m, o hasta 180 en
  profesional).
- **Horas en una tira deslizable**, que empieza en la hora actual, en vez de
  una lista larga de 24 filas. Al tocar una hora, debajo sale su perfil de
  viento y sus factores.
- **Pestañas abajo**: Previsión, Diario y Ajustes. Al guardar un vuelo, la
  app te lleva al diario.
- **El color solo marca el estado**: verde, ámbar o rojo. Todo lo demás es
  neutro, con bordes finos que al sol se ven mejor que las sombras. Las
  cifras son grandes y no bailan al cambiar.
- **Modo oscuro en azul noche**, como una cabina.

## 0.8.0 · 28-10-2026
- **Diseño nuevo al estilo de las apps de Apple:**
  - Fondo gris agrupado de iOS y tarjetas redondeadas sin bordes.
  - Letra San Francisco y títulos grandes.
  - Barra superior translúcida, con desenfoque, como en iOS.
- **El veredicto ocupa una tarjeta a todo color**, como la app Tiempo: verde,
  naranja o roja según se pueda volar. Los datos (viento, rachas, satélites,
  Kp) van sobre un panel translúcido y las zonas de ENAIRE y los factores, en
  una tarjeta clara dentro.
- **Controles de iOS**: el selector Recreativo/Profesional es un control
  segmentado, las listas llevan separadores finos y los desplegables, la
  flecha «›» que gira.
- **Modo oscuro en negro puro**, como en el iPhone.
- **Los colores de iOS**, ajustados para leerse al sol: todos los textos
  cumplen el contraste recomendado (AA), en claro y en oscuro, y una prueba
  automática lo vigila.

## 0.7.1 · 28-10-2026
Correcciones tras una revisión completa de la app:

- **Una hora sin dato de viento ya no sale en verde.** Si el modelo no da
  viento, la hora queda en ámbar («mira tú el viento antes de despegar»).
- **Cambiar de lugar rápido ya no mezcla previsiones.** Antes, si tocabas un
  favorito mientras se descargaba otro, podías ver el nombre del nuevo con
  el tiempo del anterior. Lo mismo con el GPS lento: si eliges un sitio a
  mano mientras busca, gana el tuyo.
- **Sin cobertura y con la previsión guardada de hace días**, la app ya no
  enseña una hora vieja como «ahora». Dice que no hay previsión para ahora y
  te ofrece reintentar.
- **Satélites siempre al día.** Si las órbitas del servidor tienen más de
  3 días, el móvil las pide directamente.
- **En recreativo, la altura no pasa de 120 m** aunque vengas del modo
  profesional con 180.
- **La pantalla ya no se rehace cada minuto**: «Todos los factores» no se
  cierra solo y no se borra lo que estás escribiendo en Ajustes. Con la app
  abierta, la previsión se refresca sola cada 30 minutos y el Kp cada 3 horas.
- **Recargar también vuelve a consultar ENAIRE** si antes falló.
- **Más legible al sol y para daltónicos:**
  - Mejor contraste en el modo oscuro.
  - Cada factor lleva su símbolo (✓, ! o ✕), no solo el color.
  - Los días dicen «con precaución» además de ir en ámbar.
  - Botones y casillas más grandes para el dedo.
- **Más rápida:** la previsión solo se recalcula cuando cambia algo.
- La lista de comprobación se vacía a medianoche de tu móvil, no a la 01:00.
- El modo sin cobertura se instala nada más abrir la app, y una actualización
  ya no puede mezclar ficheros de dos versiones.

## 0.7.0 · 28-10-2026
- **Gráfica del día**, encima de la lista de horas: el viento (línea azul) y
  las rachas (discontinua) a tu altura de vuelo, con las rayas de «cómodo» y
  «límite» de tu dron. Debajo va una franja con el color del semáforo de cada
  hora y una marca en la hora actual.
- **Diario de vuelos.** Al terminar, pulsa «He volado» y valora el vuelo
  (bien, regular o mal), con una nota si quieres. Se guarda junto a lo que
  decía la app en ese momento. El diario resume cuántos vuelos salieron bien
  cuando la app decía verde o ámbar: así sabrás si el margen de viento te va
  corto o largo. Se puede exportar a JSON y borrar vuelo a vuelo.
- **Informe para el cliente** (modo profesional): un botón genera una página
  para imprimir o guardar en PDF desde el móvil. Lleva el lugar, la misión, el
  dron, el día, la mejor ventana, las zonas de ENAIRE, la tabla hora a hora y
  los factores.
- **Acuerdo entre modelos con detalle**: además de si coinciden, dice el
  viento que da cada modelo (ECMWF, GFS, ICON y Météo-France).

## 0.6.0 · 28-10-2026
- **Perfil de viento.** Al tocar una hora, antes de los factores, sale el
  viento a 180, 120, 80 y 10 m, con tu altura de vuelo marcada. Cada altura
  lleva una barra verde, ámbar o roja con los mismos límites que el
  semáforo, así ves de un vistazo si bajando un poco el viento te deja volar.

## 0.5.0 · 28-10-2026
- **Resumen de favoritos.** Al abrir «Lugar de vuelo», cada favorito enseña
  su mejor ventana de hoy y de mañana, en verde o ámbar, calculada con tu
  dron, tu misión y tu altura. Así eliges dónde volar sin abrirlos uno a uno.
  La previsión de cada favorito se guarda 30 minutos.

## 0.4.0 · 28-10-2026
- **Zonas UAS de ENAIRE en la tarjeta principal.** La app pregunta a
  ENAIRE si el lugar cae en alguna zona geográfica UAS: aeronáutica,
  infraestructuras, urbana o medioambiental.
  - Si cae, te dice en cuáles, con su nombre y si piden autorización.
  - Si no consta en ninguna, lo dice, pero te manda igualmente al mapa
    oficial (NOTAM y zonas temporales).
  - Si ENAIRE no responde, dice «No se pudo consultar». Nunca dice «sin
    zonas» por un fallo.
  - Es informativo: no cambia el semáforo del tiempo. Lo que manda es el
    mapa de ENAIRE Drones.
- El Diagnóstico incluye lo que respondió ENAIRE.

## 0.3.0 · 28-10-2026
- **Drones de la gama actual**, agrupados por marca en el selector:
  - **DJI:** Neo, Flip, Mini 4K, Mini 5 Pro, Air 3S, Mavic 4 Pro y Avata 360.
  - **DJI Enterprise:** Matrice 4E/4T, 4D/4TD, 5TD y 400.
  - **Otras marcas:** Autel EVO Max 4T, Skydio X10 y Parrot ANAFI UKR.

  Los límites de viento y temperatura salen de la ficha oficial de cada
  fabricante. Si la ficha da dos vientos, vale el más bajo.
- **Fuera los DJI viejos** (Mini 3, Mini 4 Pro, Air 3, Mavic 3, Avata 2,
  Mavic 3 Enterprise, Matrice 30 y 350). Si tenías uno elegido, la app pasa
  sola a su sucesor: el Mini 4 Pro al Mini 5 Pro, el Air 3 al Air 3S, el
  Matrice 350 al 400… Revisa en el selector que es el tuyo.
- Solo cuenta como «aguanta lluvia ligera» un IP55 o más. El IP43 del EVO Max
  y el IP53 del ANAFI UKR protegen de salpicaduras, no de lluvia, y la app los
  trata como drones sin protección.

## 0.2.1 · 28-10-2026
- **El botón de ubicación ya no dice siempre «no hay permiso».** Ahora
  distingue qué pasa y te dice qué tocar: si Chrome no tiene permiso (y
  dónde dárselo), si la ubicación del móvil está apagada o si el GPS ha
  tardado. Si tarda, reintenta solo con el GPS fino antes de rendirse.
- Mientras busca, el icono de ubicación gira.
- El motivo exacto queda apuntado en el Diagnóstico.
- **ENAIRE Drones, a mano**: bajo el veredicto sale «¿Hace falta permiso
  aquí?», que abre el mapa de zonas UAS de ENAIRE. Antes solo estaba al
  final de la página.

## 0.2.0 · 23-10-2026
- **Botón Diagnóstico**, al final de la página. Copia de un toque un texto
  corto con lo que la app sabe: versión, lugar, ajustes, de dónde y de cuándo
  es cada dato (previsión, Kp, órbitas), los factores de la hora actual, la
  mejor ventana y el último error. Si algo sale raro, pégalo en el chat. Si el
  navegador no deja copiar, el texto queda seleccionado para copiarlo a mano.
- Los fallos internos de la app quedan apuntados para el Diagnóstico, aunque
  en pantalla no se vean.

## 0.1.1 · 23-10-2026
- **Satélites aunque el servidor no pueda bajar las órbitas.** CelesTrak no
  deja entrar a los servidores de GitHub, así que la primera versión salió sin
  órbitas y el recuento de satélites decía «sin dato». Ahora, si pasa eso, el
  móvil las pide él mismo a CelesTrak y las guarda 12 horas.
- El pie dice cuántas órbitas hay y de dónde salieron (del despliegue,
  de CelesTrak o guardadas), para saber desde el móvil que funciona.

## 0.1.0 · 23-10-2026
Primera versión.

- **¿Se puede volar ahora?** Un semáforo (verde, ámbar, rojo) con el motivo,
  y debajo todos los factores: viento a tu altura de vuelo, rachas, lluvia,
  temperatura, visibilidad, base de nubes, luz, índice Kp, satélites visibles
  y acuerdo entre modelos.
- **Mejor ventana de cada día**, para los 7 próximos: el tramo seguido más
  largo en verde (o en ámbar, si no hay verde). La de hoy empieza en la hora
  en curso, nunca en una que ya pasó.
- **Hora a hora**: toca una hora para ver por qué está de ese color.
- **Tu dron decide**: límites de viento y temperatura de los DJI más comunes
  (Mini, Air, Mavic, Avata, Matrice) o uno personalizado. Un dron IP55 pasa
  de «no» a «precaución» con lluvia ligera.
- **Recreativo o profesional**, arriba del todo. En profesional eliges la
  misión (fotogrametría, termografía fotovoltaica, termografía de edificios,
  inspección) y el semáforo añade lo que exige ese trabajo: irradiancia,
  salto térmico, sol en fachada, sombras de nubes... También sale la lista
  de comprobación antes de despegar, que se vacía cada día.
- **Satélites GNSS** (GPS, Galileo, GLONASS, BeiDou) por encima de 10°,
  calculados en el móvil con las órbitas del día.
- **Funciona sin cobertura** con la última previsión guardada.
- Enlace a las zonas UAS de ENAIRE Drones.
