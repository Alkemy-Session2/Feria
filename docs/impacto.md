# Impacto de la IA – Feria Andina

Registro de mediciones reales del uso de IA durante el desarrollo del MVP. El objetivo es medir, en al menos cinco tareas, el tiempo, la calidad del resultado y el retrabajo, y llegar a una conclusión basada en esos datos.

## Reglas de medición

* Solo se registran datos medidos u observados. Un dato que no se midió queda como **Pendiente** o **No medido**, nunca se completa a posteriori con una estimación.
* La estimación sin IA se declara siempre como **estimación**, se hace antes de empezar la tarea y no se usa como medición.
* Tiempos:
    * **Ejecución de la IA**: desde el primer comando o respuesta de la herramienta hasta que entrega el resultado, tomado de las marcas de tiempo de la sesión.
    * **Revisión humana**: tiempo que la persona dedica a leer, probar y corregir el resultado. Lo informa la persona.
    * **Total**: ejecución más revisión.
* Calidad del resultado inicial: **Aceptable sin cambios**, **Aceptable con cambios menores** o **Requirió rehacer**, según la revisión humana.
* Iteraciones: cantidad de pedidos de corrección a la IA después del primer resultado.
* Retrabajo: cambios necesarios después de la revisión (archivos o líneas corregidos, commits de corrección y su motivo).
* Verificación: comandos, pruebas o comprobaciones manuales que confirman el resultado, con su salida real.
* Evidencias: commits, enlaces a ejecuciones del pipeline, Pull Requests o secciones de bitácora.

## Plantilla por tarea

Copiar esta tabla para cada tarea nueva.

| Campo | Valor |
|---|---|
| Identificador | T-NN |
| Descripción | |
| Herramienta de IA | |
| Estimación previa sin IA (estimación) | |
| Tiempo de ejecución de la IA | |
| Tiempo de revisión humana | |
| Tiempo total | |
| Calidad del resultado inicial | |
| Correcciones necesarias | |
| Iteraciones | |
| Retrabajo | |
| Método de verificación | |
| Evidencias | |
| Veredicto final | |

## Resumen

| Id | Tarea | Herramienta | Ejecución IA | Revisión humana | Total | Estimación sin IA | Calidad inicial | Iteraciones | Retrabajo | Veredicto |
|---|---|---|---|---|---|---|---|---|---|---|
| T-01 | Etapa 1: entorno local, CI en `main`, plan e impacto | Claude Code | 2 min 57 s (comandos) | No registrado | No registrado | No registrada | 239 pruebas aprobadas, lint, build y OpenAPI correctos, 0 vulnerabilidades | 1 ronda de ajustes | 1 afirmación incorrecta corregida | Aceptado a nivel local; verificación remota pendiente |
| T-02 | Pendiente | | | | | | | | | |
| T-03 | Pendiente | | | | | | | | | |
| T-04 | Pendiente | | | | | | | | | |
| T-05 | Pendiente | | | | | | | | | |

## Tareas

### T-01: preparación de la entrega final (Etapa 1)

| Campo | Valor |
|---|---|
| Identificador | T-01 |
| Descripción | Normalizar el entorno local (`npm ci`, ESLint local), ejecutar el CI también en cada push a `main` con `concurrency` válida para ambos eventos, actualizar la documentación del CI y crear `docs/plan.md` y este documento. |
| Herramienta de IA | Claude Code, en la rama `feature/mvp-final`. |
| Estimación previa sin IA (estimación) | No registrada hasta que el usuario la proporcione. |
| Tiempo de ejecución de la IA | 2 min 57 s de ejecución de comandos: desde 2026-12-13T20:28:10-03:00 (primer comando) hasta 2026-12-13T20:31:07-03:00 (fin de la verificación final), según las marcas de tiempo de `date` en la sesión. No incluye la redacción de los documentos y del informe, la redacción del prompt ni la ronda de ajustes posterior. |
| Tiempo de revisión humana | No registrado hasta que el usuario lo proporcione. |
| Tiempo total | No registrado: requiere el tiempo de revisión humana. |
| Calidad del resultado inicial | Calidad técnica verificada en local: 239 pruebas aprobadas (web 12, API 131 sin PostgreSQL y 96 de integración), lint correcto, build correcto, OpenAPI válido y 0 vulnerabilidades. |
| Correcciones necesarias | La revisión humana detectó que la documentación afirmaba que cada push a `main` tendría su propia ejecución completa. Es incorrecto: aunque `cancel-in-progress` sea `false`, GitHub Actions reemplaza las ejecuciones pendientes del mismo grupo de concurrencia por la más reciente. Se corrigió en `ci.yml`, `README.md`, `CHANGELOG.md` y `docs/diagnostico-mvp.md`. Además, se pidió agregar los documentos nuevos a la estructura de `AGENTS.md`. |
| Iteraciones | 1 ronda de ajustes solicitada por el usuario después del primer resultado. |
| Retrabajo | Corrección de una afirmación sobre la concurrencia en 4 archivos y actualización de `AGENTS.md`. Sin cambios en el workflow más allá de su comentario. Tiempo del retrabajo no registrado. |
| Método de verificación | Local: `npm ci`, `npm run lint`, `npm run check`, `npm run test:integration --workspace api`, `npm audit` y análisis del YAML del workflow (resultados en la tabla siguiente). En GitHub: una ejecución del job `Verificar` en el Pull Request y otra con evento `push` en `main` después del merge (pendientes). |
| Evidencias | Diff de `.github/workflows/ci.yml`, `README.md`, `AGENTS.md`, `.github/copilot-instructions.md`, `CHANGELOG.md`, `docs/plan.md` y `docs/impacto.md`. Pendientes: commits, enlace a la ejecución del Pull Request y enlace a la ejecución en `main`. |
| Veredicto final | Aceptado a nivel local. Verificación remota pendiente: ejecución del job `Verificar` en el Pull Request y con evento `push` en `main`. |

Verificaciones locales ejecutadas por la IA en esta tarea:

| Comando | Resultado |
|---|---|
| `npm ci` | 324 paquetes instalados, 0 vulnerabilidades. |
| `npm run lint` | Correcto con ESLint 10.16.0 local (`node_modules/eslint`). Antes de `npm ci` fallaba porque se resolvía un ESLint 6.4.0 global. |
| `npm run check` | Correcto: lint, typecheck, web 12/12, API 131/131, build y `"valid": true`. |
| `npm run test:integration --workspace api` | 96/96, 9 suites, sin omitidas, sobre `feria_andina_test`. |
| `npm audit` | 0 vulnerabilidades. |
| Workflow | El YAML se analiza sin errores; disparadores `pull_request` y `push` a `main`; job `Verificar`; acciones fijadas por SHA. `actionlint` no está instalado. |

## Antecedentes históricos

Mediciones de módulos anteriores. No cuentan como tareas medidas del MVP porque no registran todos los campos.

| Tarea | Datos disponibles | Limitaciones | Fuente |
|---|---|---|---|
| `calcularTotal` (M1) | Tiempo de generación de la primera versión: 23 s con Claude Code y 30 s con Codex. Ambas cumplieron el prompt sin correcciones; luego se aplicaron 4 mejoras a la versión de Codex. | Solo mide la generación; la revisión no se cronometró; no hay estimación sin IA ni medición del retrabajo en tiempo. El documento fue redactado con una de las herramientas evaluadas. | `docs/comparativa-m1.md` |
| Diseño de la API de pedidos (M2) | Ajustes y aprobaciones por paso. | Sin tiempos ni conteo de iteraciones. | `docs/modulo2/bitacora-m2.md` |
| Pruebas de stock y seguridad (M4) | Un caso borde aportado por la IA y uno descartado por no respetar las reglas de negocio. | Sin tiempos ni métricas. | `docs/modulo4/bitacora-m4.md` |
| `GET /api/productos` y skill `describir-pr` (M5) | Uso real de `nuevo-endpoint` y `describir-pr`; el humano cambió el título propuesto y omitió una sección. | Sin tiempos; los motivos de los cambios no se registraron. | `docs/modulo5/bitacora-m5.md`, Pasos 3 y 11 |
| Ejecuciones del CI (M5) | 29 s a 47 s por ejecución (GREEN, RED y GREEN). | Miden el pipeline, no una tarea de desarrollo. | `docs/modulo5/bitacora-m5.md`, Pasos 12 a 15 |

## Conclusión

Pendiente: se redacta cuando haya al menos cinco tareas completas, a partir de los datos registrados.
