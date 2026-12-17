# Acuerdos de trabajo del equipo

## Horario de superposición
- Lunes a viernes de 19 a 21 h (hora de Argentina).
- Las decisiones que afectan a todo el equipo se toman en ese horario o quedan escritas en un issue.

## Qué va por cada canal
| Canal | Para qué |
|---|---|
| Issues de GitHub | Bugs, mejoras y decisiones técnicas, con contexto y criterios de aceptación. |
| Pull requests | Revisión de código: los comentarios sobre un cambio van en el PR, no en el chat. |
| Chat del equipo | Avisos rápidos y coordinación del día: "abrí el PR #N", "el CI está en rojo". |
| Videollamada | Retro, planificación y desbloqueos que llevan más de 15 minutos por escrito. |

Nunca se comparten por ningún canal contraseñas, tokens ni archivos `.env`.

## Tiempos de respuesta
- Review de un PR: dentro de 24 h hábiles desde que se pide.
- Si el CI de `develop` o de `main` queda en rojo, quien lo rompió lo arregla o lo revierte en el día.
- Mensajes en el chat: dentro del horario de superposición.

## Definición de terminado
Un cambio está terminado cuando:
- Tiene un issue y un PR con `Closes #N` que explica qué cambia, por qué y cómo probarlo.
- El CI pasa (lint, tipos, pruebas, integración, E2E, build y OpenAPI).
- Si cambia un endpoint, `docs/openapi.yaml` y sus pruebas de contrato están actualizados.
- Si es un cambio notable, tiene su entrada en `CHANGELOG.md`.
- Otra persona del equipo lo revisó y lo aprobó.
- Está mergeado en `develop` y probado en el servidor antes de pasar a `main`.
