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
| T-02 | Diseño de RF1–RF5 y de autenticación | Claude Code | Parcial: 3 min 1 s (redacción inicial) + 4 min 7 s (ronda de ajustes) | No registrado | No registrado | No registrada | Diseño sin pruebas ejecutables; parámetros de scrypt medidos con un script | 2 rondas de revisión humana | 6 aspectos reforzados y 5 decisiones precisadas | Diseño aprobado: D-01 a D-17 cerradas |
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

### T-02: diseño de RF1–RF5 y de autenticación

| Campo | Valor |
|---|---|
| Identificador | T-02 |
| Descripción | Analizar RF1–RF5 (acordados por el usuario), actualizar `docs/plan.md` y diseñar autenticación, permisos, aislamiento por cooperativa, modelo de datos y contrato en `docs/mvp/diseno-autenticacion.md`, con un informe en `docs/mvp/informe-diseno-mvp.md`. Incluye dos rondas de revisión humana: ajustes y cierre de decisiones. Sin implementación. |
| Herramienta de IA | Claude Code, en la rama `feature/mvp-final` (base `e1fd3ce`). |
| Estimación previa sin IA (estimación) | No registrada hasta que el usuario la proporcione. |
| Tiempo de ejecución de la IA | Parcial, según las marcas de `date` de la sesión. Diseño inicial: 3 min 1 s de redacción de documentos, de 2026-12-13T22:36:08-03:00 a 22:39:09-03:00; no se midió la lectura previa del código ni la redacción del informe. Ronda de ajustes: 4 min 7 s entre el primer y el último comando, de 2026-12-14T01:52:38-03:00 a 01:56:45-03:00; incluye la redacción de `docs/mvp/diseno-autenticacion.md` y `docs/plan.md`, pero no la respuesta final. |
| Tiempo de revisión humana | No registrado hasta que el usuario lo proporcione. |
| Tiempo total | No registrado: requiere el tiempo de revisión humana. |
| Calidad del resultado inicial | No hay pruebas ejecutables: es un diseño. En la primera revisión, el usuario aprobó 8 de las 17 decisiones (D-03, D-05, D-06, D-08, D-13, D-14, D-15 y D-16, algunas ampliadas o con condición) y pidió reforzar el resto. En la segunda, cerró las 9 restantes. |
| Correcciones necesarias | La revisión humana pidió: scrypt con `N = 2^17` (el diseño inicial proponía `2^15` con un `maxmem` sin verificar), límite de operaciones concurrentes de scrypt, límite por origen de conexión además del bloqueo por correo (el diseño inicial lo había descartado), reglas exactas de validación de `Origin`, control de concurrencia optimista obligatorio para el stock (era solo una alternativa) y límite básico para `POST /api/pedidos` (el diseño inicial aceptaba el riesgo sin mitigación). |
| Revisión humana: segunda ronda (cierre) | El usuario aprobó el diseño actualizado y cerró las decisiones pendientes, con estas precisiones: D-02 (la cooperativa inactiva tampoco modifica su catálogo), D-04 (`Secure` obligatorio en producción, desactivable solo en desarrollo local), D-08 y D-15 (20 peticiones cada 15 minutos por IP, configurables), D-09 (parámetros sujetos a verificación en la implementación y en el CI), D-10 (el seed no sobrescribe contraseñas existentes) y D-11 (rechazo de `Origin` duplicado y lista configurable que admite `https`). D-01, D-07, D-12 y D-17 se aprobaron como estaban recomendadas. Pidió además limitar el tamaño de los limitadores en memoria, limpiar los registros vencidos, no confiar en cabeceras de IP, documentar las limitaciones detrás de proxies, mantener las decisiones ya aprobadas y la revisión previa de las dependencias de la web. |
| Iteraciones | 2 rondas de revisión humana: ajustes y cierre. |
| Retrabajo | Primera ronda: reescritura de las secciones 3, 4, 5, 6, 7 y 8 de `docs/mvp/diseno-autenticacion.md` y de las etapas 2 a 8 de `docs/plan.md`. Segunda ronda: cierre de la sección 8, reglas de `Secure`, `Origin` duplicado y lista configurable, límites configurables, limpieza y límites de memoria de los limitadores, limitaciones detrás de proxies y cambio del orden de RF1 (los usuarios del seed pasan al paso 2 porque necesitan el hash). Tiempo de la segunda ronda no registrado. |
| Método de verificación | Revisión humana del diseño. `maxmem` y tiempos de scrypt medidos con un script descartable fuera del repositorio (Node.js 22.23.5, 8 CPU): 134 220 800 bytes mínimos y unos 330 ms por hash. No se ejecutaron `npm run check` ni pruebas porque no cambió código. |
| Evidencias | Diff de `docs/mvp/diseno-autenticacion.md`, `docs/plan.md`, `docs/mvp/informe-diseno-mvp.md`, `AGENTS.md` y este documento. Pendiente: commit. |
| Veredicto final | Diseño aprobado por el usuario el 2026-12-14, con D-01 a D-17 cerradas. Quedan dos condiciones que no reabren decisiones: la verificación de scrypt en el CI (D-09) y la revisión previa de las dependencias de la web (D-16). |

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
