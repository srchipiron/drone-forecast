---
name: mejorar
description: Elige y hace una mejora de la app Drone Forecast, con sus pruebas. Úsala cuando Javi diga «sigue mejorando la aplicación», «mejora la app», «sigue», «haz una auditoría de la app», «arregla y mejora» o pida la siguiente de la lista de pendientes.
---

# Mejorar la app

Una mejora pequeña y bien probada, o ninguna: un PR roto es peor que un día
sin PR. Las reglas del código están en `CLAUDE.md`; aquí va solo el método.

## 1. Antes de empezar

- Mira los PR abiertos y el último despliegue de `main` (workflow Desplegar).
  Lo que esté en rojo se arregla primero, en su misma rama.
- Un PR propio en verde y sin conflictos se fusiona (skill `publicar`).

## 2. Elegir

1. Lo que Javi haya pedido en su mensaje.
2. Si no concreta, la primera línea `- [ ]` de `docs/pendiente.md`.
3. Si no queda ninguna y Javi ha pedido mejorar, audita el uso real: recorre
   la app como quien planifica o vuela y arregla lo que más estorbe. Si nadie
   lo ha pedido (tarea automática), termina diciendo que la lista está vacía.

Si una línea no se puede hacer bien (falta un dato, una API no responde),
márcala `- [~]` con el motivo y pasa a la siguiente. Una mejora grande se
parte: haz la primera parte y deja el resto como línea nueva justo debajo.

## 3. Hacer

- Parte de `main` actualizado, en la rama que indique la sesión o en una nueva.
- Si nadie está mirando (tarea automática), no toques `.github/`, `.claude/`
  ni `CLAUDE.md`: marca la línea `[~]` y explica qué habría que cambiar ahí.

## 4. Probar

- Prueba nueva para lo nuevo: en `pruebas/*.test.mjs` si es del motor o de un
  script; en `pruebas/interfaz.e2e.mjs` si es de la pantalla.
- **Rómpela a propósito** (quita o cambia lo que vigila) y comprueba que falla.
  Luego déjalo bien. Si no falla, la prueba no vale: arréglala.

## 5. Entregar

Si salió de `docs/pendiente.md`, márcala `- [x]` con la versión. Entrega con
la skill `publicar`.
