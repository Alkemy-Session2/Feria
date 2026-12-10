# Biblioteca de prompts reutilizables – Feria Andina

## Objetivo

Se incorporó una biblioteca de prompts estructurados para estandarizar el uso de herramientas de inteligencia artificial durante el desarrollo de Feria Andina.

El objetivo es mantener instrucciones consistentes entre los integrantes del equipo, reducir errores y garantizar que el código generado respete las convenciones, restricciones y requisitos del proyecto.

## Skills disponibles

| Skill | Propósito |
|---|---|
| `nuevo-endpoint` | Implementar endpoints siguiendo los contratos de la API, incluyendo validaciones y pruebas. |
| `debug-error` | Reproducir errores, identificar su causa raíz y verificar las correcciones mediante pruebas de regresión. |
| `refactor-seguro` | Mejorar la estructura del código sin modificar su comportamiento observable. |

Las skills se encuentran en `../../.agents/skills`.

## Estructura de los prompts

Cada skill contiene cinco componentes:

- **Rol:** define la responsabilidad que debe asumir la IA.
- **Objetivo:** establece el resultado esperado.
- **Contexto:** proporciona información técnica y referencias a archivos del proyecto.
- **Restricciones:** delimita las acciones permitidas y los criterios de calidad.
- **Formato:** establece cómo debe presentar los resultados.

Además, las tres skills incluyen ejemplos few-shot basados en código existente del repositorio.

## Ejemplos de uso

### Nuevo endpoint

> Utilizá la skill `../../.agents/skills/nuevo-endpoint/SKILL.md` para implementar el endpoint de creación de pedidos según el contrato documentado.

### Depuración de errores

> Utilizá la skill `../../.agents/skills/debug-error/SKILL.md` para analizar el siguiente stack trace, identificar la causa raíz y proponer una corrección validada mediante pruebas.

### Refactorización segura

> Utilizá la skill `../../.agents/skills/refactor-seguro/SKILL.md` para mejorar la estructura de la función indicada sin modificar su comportamiento ni las pruebas existentes.

## Control de calidad y seguridad

Las instrucciones establecen criterios comunes para el uso de IA:

- Respetar las convenciones definidas en `../../AGENTS.md`.
- No incorporar dependencias sin autorización.
- No exponer credenciales ni información sensible.
- Verificar los cambios mediante las pruebas del proyecto.
- No realizar modificaciones fuera del alcance solicitado.
- Mantener la revisión humana de los resultados.
- Realizar manualmente las operaciones de commit, push y merge.

## Beneficios para el equipo

La biblioteca permite reutilizar instrucciones previamente definidas, reducir la variabilidad de los resultados generados por IA y facilitar la incorporación de nuevos desarrolladores.

Las skills se mantienen versionadas dentro del repositorio, permitiendo que el equipo las revise, actualice y mejore de forma colaborativa.