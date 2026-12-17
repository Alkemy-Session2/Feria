# Retro · Sprint del proyecto integrador

Fecha: 17/12/2026 · Formato: Empezar · Dejar · Seguir

## Empezar
- Abrir el issue antes del PR y vincularlo con `Closes #N`. El issue del rediseño del dashboard (#24) se creó después de que el PR (#21) ya estaba mergeado.
- Revisar la rama destino antes de crear el PR. El PR #16 se mergeó a `main` en lugar de `develop`, y arreglarlo llevó dos PRs más: el revert (#18) y el revert del revert (#19).
- Acordar el estilo visual antes de hacer una pantalla nueva. El dashboard llegó con una paleta oscura y una barra lateral propias, y hubo que rediseñarlo entero (#21) para que se pareciera al resto de la web.
- Probar en el servidor antes del día de la demo. Recién al desplegar aparecieron el `Host` que reenviaba Nginx, la cookie que exige HTTPS y el límite de peticiones que ve todas las conexiones como `127.0.0.1`.

## Dejar
- Dejar de resolver conflictos de merge con "aceptar ambos" sin revisar el resultado. En la integración de dashboard y recuperar contraseña quedaron archivos con las dos versiones mezcladas, y llegó a commitearse un merge roto.
- Dejar de subir al servidor archivos que no están en Git. Para llegar a la demo, el dashboard nuevo se publicó desde una compilación local antes del merge, y durante un rato el sitio no coincidió con `main`.
- Dejar de escribir pruebas que dependen del orden en que corren. Una prueba E2E falló porque otra anterior había cambiado la contraseña de la misma cuenta.

## Seguir
- El CI en cada PR (lint, tipos, pruebas, integración con PostgreSQL, E2E y validación de OpenAPI). Detectó que los esquemas del dashboard no coincidían con las respuestas reales después de juntar las ramas.
- El flujo `feature → develop → main` con PRs y versiones con tag (`v0.1.0`, `v0.2.0`, `v0.3.0`) y CHANGELOG.
- Medir el uso de IA por tarea en `docs/impacto.md`. Por ejemplo, la autenticación se implementó en 27 min 25 s, con revisión humana.
- Los scripts de despliegue y actualización: con un comando se actualiza el servidor sin escribir secretos.

## Acuerdos de acción
| Acuerdo | Responsable | Se revisa |
|---|---|---|
| Todo PR nace de un issue, usa la plantilla `.github/pull_request_template.md` y tiene `Closes #N`. Quien revisa no aprueba un PR sin issue. | Quien revisa el PR | En la próxima retro: contar cuántos PRs del sprint tienen issue |
| Antes de mergear un PR de `develop` a `main`, quien mergea despliega esa versión en el servidor y prueba el recorrido de la demo (comprar, confirmar pedido y reabastecer). | Quien mergea a `main` | En cada release |
| Los conflictos de merge se resuelven en una rama propia, se corre `npm run check` antes de pushear y el PR muestra qué se eligió en cada archivo. | Quien resuelve el conflicto | En la próxima retro |
