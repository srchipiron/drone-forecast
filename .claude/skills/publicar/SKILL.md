---
name: publicar
description: Publica un cambio de Drone Forecast; pasa las pruebas, sube la versión, escribe las novedades, abre el PR, lo fusiona con GitHub en verde y comprueba la web. Úsala cuando Javi diga «abre el PR y fusiónalo», «publícalo», «súbelo a la web», «saca versión nueva» o «no veo la versión en la web», y al terminar una mejora.
---

# Publicar

Tiene efectos fuera: abre PR, fusiona y cambia la web. Claude puede usarla sin
que Javi la nombre porque él decidió que los PR los fusiona Claude
(`CLAUDE.md`). Si Javi ha dicho que no se publique, no se publica.

## 1. Versión y novedades

- `0.X.0` si la app hace algo nuevo; `0.0.X` si es una corrección.
- `node .claude/skills/publicar/scripts/subir-version.mjs 0.X.0` la cambia en
  los cuatro archivos.
- Escribe a mano la entrada de `CHANGELOG.md`, para quien **usa** la app.
- Un cambio que no llega a la app (documentos, `.claude/`) no sube versión.

## 2. Pruebas

Se pueden pasar a la vez, y las dos en verde:

```sh
npm test
PLAYWRIGHT_CHROME=$(ls /opt/pw-browsers/chromium-*/chrome-linux*/chrome | head -1) npm run test:ui
```

La ruta es la del contenedor de Claude, y hace falta: sin ella arranca otro
navegador y la prueba falla en «el instalador no ha avisado» aunque la app
esté bien. Si no hay navegador, dilo en el PR.

## 3. PR

- Commit, push y PR contra `main`. En el PR: qué cambia para Javi en dos
  líneas, cómo se ha probado (incluida la prueba rota a propósito) y qué no se
  ha podido comprobar (por ejemplo, APIs a las que no se llega).
- Suscríbete a la actividad del PR.

## 4. Fusionar

Merge normal, no squash, y solo si se cumple todo:

- Todas las comprobaciones de GitHub en verde en la cabeza actual (`pruebas` e
  `interfaz`; `preparar` y `publicar` salen saltadas en los PR) y sin
  conflictos con `main`.
- El PR no toca `.github/`, `.claude/` ni `CLAUDE.md`. Si los toca, díselo a
  Javi y que decida.

Si algo falla, arréglalo en la misma rama. Nunca fusiones en rojo ni
saltándote una prueba.

## 5. Comprobar la web

- El despliegue de `main` (Desplegar) tiene que acabar en verde; si no,
  arreglarlo es lo siguiente.
- `https://srchipiron.github.io/drone-forecast/sw-modulo.js` tiene que llevar
  la versión nueva.

Termina con un resumen de tres líneas: qué cambió, el enlace al PR y si está
publicado, y qué tiene que mirar Javi en el móvil.
