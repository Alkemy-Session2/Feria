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
| T-03 | RF1.1: tablas de usuarios, sesiones e intentos de inicio de sesión | Claude Code (Claude Opus 5.5) | 2 min 59 s (comandos) | Pendiente | Pendiente | No registrada | Check y 112 pruebas de integración en verde en la primera ejecución | 1 ronda de revisión | 1 ajuste pedido en la revisión | Aprobado con un ajuste; veredicto definitivo pendiente |
| T-04 | RF1.2: hash de contraseñas, límite de concurrencia, tokens y cookie de sesión | Claude Code (Claude Opus 5.5) | 5 min 25 s (comandos) | Pendiente | Pendiente | No registrada | 39 de 40 pruebas nuevas en verde en la primera ejecución; luego check, 296 pruebas y audit en verde | 1 ronda de revisión | 1 ajuste de seguridad pedido en la revisión | Aprobado con un ajuste; veredicto definitivo pendiente |
| T-05 | RF1.3: protección contra CSRF por `Origin` y `ORIGENES_PERMITIDOS` | Claude Code (Claude Opus 5.5) | 5 min 55 s (comandos, incluye una pausa del usuario) | Pendiente | Pendiente | No registrada | 69 pruebas nuevas en verde en la primera ejecución; 1 error de tipos en una prueba detectado por `npm run check` | Sin rondas de revisión todavía | 1 prueba corregida | Pendiente de revisión humana |
| T-06 | RF1.4: límite de peticiones HTTP en memoria | Claude Code (Claude Opus 5.5) | 6 min 30 s de implementación (11 min 15 s con la consulta previa) | Pendiente | Pendiente | No registrada | 58 de 59 pruebas nuevas en verde en la primera ejecución; código de producción sin cambios por fallos | Sin rondas de revisión todavía; 1 consulta previa con 3 decisiones | 1 expectativa de prueba corregida | Pendiente de revisión humana |
| T-07 | RF1.5: autenticación de cooperativas (login, sesión, logout, bloqueo por correo y seed de usuarios) | Claude Code (Claude Opus 5.5) | 18 min 6 s de implementación desde la reanudación (27 min 25 s de reloj con las consultas) | Pendiente | Pendiente | No registrada | Código de producción sin cambios por fallos de pruebas; 6 expectativas o datos de prueba corregidos; las 436 pruebas anteriores en verde (3 ajustadas al nuevo comportamiento) | 1 ronda de revisión humana; 2 consultas previas | 6 correcciones en pruebas y 1 en la documentación; 3 correcciones de producción tras la revisión final (9 min 24 s de retrabajo) | Pendiente de revisión humana |
| RI-01 | Revisión independiente de RF1.1–RF1.4 y diseño de RF1.5 | Codex | Parcial, 40 s de inspección | No registrado | No medido | No registrada | 4 hallazgos y 10 riesgos o mejoras | No registradas | Sin cambios durante la revisión original | Decisiones y contraste en el informe |
| T-08 | Cierre de observaciones RF1.5 | Codex | 9 min 7 s hasta la verificación | No registrado | No medido | No registrada | RED 77/83, GREEN 83/83 | Sin rondas posteriores registradas | Dos correcciones funcionales | 582 pruebas locales aprobadas, CI pendiente |
| T-09 | RF2 — Gestión privada de productos | Codex | Parcial, 2 min 43 s | No registrado | No medido | No registrada | Ver tramo común | Sin revisión humana registrada | Ver bitácora | Verificación local aprobada |
| T-10 | RF3 — Compra pública | Codex | Parcial, 24 s | No registrado | No medido | No registrada | Ver tramo común | Sin revisión humana registrada | Ver bitácora | Verificación local aprobada |
| T-11 | RF4 — Consultas privadas | Codex | Parcial, 1 min 13 s | No registrado | No medido | No registrada | Ver tramo común | Sin revisión humana registrada | Ver bitácora | Verificación local aprobada |
| T-12 | RF5 — Cambios de estado | Codex | Parcial, 37 s | No registrado | No medido | No registrada | Ver tramo común | Sin revisión humana registrada | Ver bitácora | Verificación local aprobada |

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

### T-03: RF1.1, tablas de usuarios, sesiones e intentos de inicio de sesión

| Campo | Valor |
|---|---|
| Identificador | T-03 |
| Descripción | Implementar el paso RF1.1 del diseño aprobado: migración `1796860800002_usuarios_sesiones.sql` con `usuarios`, `sesiones` e `intentos_login`, limpieza de las tablas nuevas en `testDatabase.ts`, pruebas de integración de las restricciones y de la reversibilidad, y entrada en `CHANGELOG.md`. |
| Herramienta de IA | Claude Code con el modelo Claude Opus 5.5 (`claude-opus-5-5`, según la configuración de la sesión), en la rama `feature/mvp-final` (base `00ba0f7`). |
| Estimación previa sin IA (estimación) | No registrada hasta que el usuario la proporcione. |
| Tiempo de ejecución de la IA | 2 min 59 s entre el primer y el último comando: de 2026-12-14T16:35:51-03:00 (inicio, antes de la revisión) a 16:38:50-03:00 (después de actualizar `docs/plan.md`), según las marcas de `date` de la sesión. No incluye la redacción de esta entrada ni de la respuesta final. |
| Tiempo del ajuste posterior a la revisión | 54 s entre el primer y el último comando: de 2026-12-14T16:42:46-03:00 a 16:43:40-03:00, según `date`. No incluye la actualización de los documentos. |
| Tiempo de revisión humana | Pendiente: no registrado hasta que el usuario lo proporcione. |
| Tiempo total | Pendiente: requiere el tiempo de revisión humana. |
| Archivos | Nuevos: `api/migrations/1796860800002_usuarios_sesiones.sql` y `api/tests/integration/autenticacion.migracion.integration.test.ts`. Modificados: `api/tests/support/testDatabase.ts`, `CHANGELOG.md`, `docs/plan.md` y este documento; en el ajuste, también `docs/mvp/diseno-autenticacion.md`. |
| Calidad del resultado inicial | Typecheck, lint, `npm run check` y `npm run test:integration --workspace api` en verde en la primera ejecución: web 12/12, API 131/131 sin PostgreSQL e integración 112/112 (96 anteriores y 16 nuevas), OpenAPI válido. |
| Correcciones necesarias | Ninguna por fallos de verificación. Antes de la primera ejecución se simplificó el helper `migrarEnEsquema` (se quitó una variable sin uso) y se pasó `count` solo cuando está definido. |
| Revisión humana | El usuario aprobó la implementación con un ajuste antes del commit: agregar a `intentos_login` un `CHECK` de longitud del correo de 3 a 254 caracteres, igual que en `usuarios`, como defensa en profundidad (la primera versión lo había omitido porque el diseño no lo fijaba). Confirmó mantener las fechas sin `DEFAULT now()`, la restricción de minúsculas con `lower()` y el aislamiento de la prueba de reversibilidad. |
| Iteraciones | 1 ronda de revisión humana. |
| Retrabajo | Restricción nueva `intentos_login_correo_longitud` en la migración (todavía sin versionar ni aplicar en desarrollo), una prueba de integración nueva (vacío, 2 y 255 caracteres rechazados; 3 y 254 aceptados), registro en el diseño y adaptación de la base de pruebas: se revirtió la migración con `node-pg-migrate` (`down` de 1, sin editar `pgmigrations` a mano; las tablas estaban vacías) y las pruebas de integración la volvieron a aplicar. Después del ajuste: `npm run check` en verde (web 12/12, API 131/131, OpenAPI válido), integración 113/113 (17 nuevas), `git diff --check` sin errores; la base de pruebas tiene la restricción nueva y la de desarrollo sigue con 2 migraciones. |
| Método de verificación | `npm run typecheck --workspace api`, `npm run check`, `npm run test:integration --workspace api` (dos ejecuciones), `git diff --check` y consultas de solo lectura a ambas bases: la de pruebas tiene las tres migraciones, las tablas nuevas vacías y ningún esquema aislado sobrante; la de desarrollo sigue con dos migraciones y sin las tablas nuevas. |
| Evidencias | Diff de los archivos listados. Pendientes: commit y ejecución del job `Verificar` en el CI. |
| Veredicto final | Aprobado con un ajuste, ya aplicado. Veredicto definitivo pendiente del commit y del CI. |

### T-04: RF1.2, hash de contraseñas, límite de concurrencia, tokens y cookie de sesión

| Campo | Valor |
|---|---|
| Identificador | T-04 |
| Descripción | Implementar el paso RF1.2 del diseño aprobado: hash y verificación de contraseñas con scrypt, limitador de concurrencia con `SERVICE_BUSY`, tokens de sesión con su hash SHA-256 y lectura del token desde `Cookie`, con pruebas unitarias. Sin endpoints, repositorios, seed ni middlewares. |
| Herramienta de IA | Claude Code con el modelo Claude Opus 5.5 (`claude-opus-5-5`, según la configuración de la sesión), en la rama `feature/mvp-final` (base `4501ca7`). |
| Estimación previa sin IA (estimación) | No registrada hasta que el usuario la proporcione. |
| Tiempo de ejecución de la IA | 5 min 25 s entre el primer y el último comando: de 2026-12-14T16:49:48-03:00 (inicio, antes de la revisión) a 16:55:13-03:00 (después de actualizar `docs/plan.md`), según las marcas de `date` de la sesión. No incluye la redacción de esta entrada ni de la respuesta final. |
| Tiempo del ajuste posterior a la revisión | 1 min 25 s entre el primer y el último comando: de 2026-12-14T17:10:40-03:00 a 17:12:05-03:00, según `date`. No incluye la actualización de los documentos. |
| Tiempo de revisión humana | Pendiente: no registrado hasta que el usuario lo proporcione. |
| Tiempo total | Pendiente: requiere el tiempo de revisión humana. |
| Archivos | Nuevos: `api/src/shared/security/claves.ts`, `limitadorConcurrencia.ts`, `tokenSesion.ts` y `cookieSesion.ts`; `api/tests/unit/security/claves.test.ts`, `claves.produccion.test.ts`, `limitadorConcurrencia.test.ts`, `tokenSesion.test.ts` y `cookieSesion.test.ts`. Modificados: `api/src/shared/errors/AppError.ts`, `api/src/shared/errors/errorStatus.ts`, `AGENTS.md` (estructura de `shared/`), `CHANGELOG.md`, `docs/plan.md` y este documento. En el ajuste: nuevo `api/tests/support/nodeEnv.ts` y modificados `claves.ts`, `claves.test.ts`, `claves.produccion.test.ts` y `docs/mvp/diseno-autenticacion.md`. |
| Calidad del resultado inicial | Typecheck y lint correctos en la primera ejecución. De las 40 pruebas nuevas, 39 pasaron y 1 falló por un error de la propia prueba (ver correcciones); el código no cambió. Después: `npm run check` en verde (web 12/12, API 171/171 sin PostgreSQL, OpenAPI válido), integración 113/113, `npm audit` sin vulnerabilidades y `git diff --check` sin errores. |
| Prueba con parámetros reales de scrypt | `N = 2^17`, `r = 8`, `p = 1`, `maxmem` de 129 MiB, en Node.js 22.23.5 local: hash de 328, 354 y 490 ms y verificación de 321, 318 y 320 ms en tres ejecuciones. Después del ajuste: hash de 343 y 471 ms y verificación de 337 y 343 ms. Pendiente: el tiempo en el job `Verificar` del CI. |
| Correcciones necesarias | 1) La prueba que verifica que el error de validación no incluye la contraseña fallaba con la contraseña vacía, porque toda cadena incluye a la vacía; se corrigió la prueba. 2) La prueba del SHA-256 de referencia se escribió primero con un valor que no estaba calculado; se reemplazó por el valor obtenido con `sha256sum` antes de ejecutar la prueba. 3) Un nombre de variable en snake_case (`clave_derivada`) se pasó a camelCase antes de ejecutar. 4) La primera edición automática de `CHANGELOG.md` no encontró el texto de anclaje y no se aplicó; se repitió con el texto correcto. |
| Revisión humana | El usuario aprobó la implementación con un ajuste de seguridad: los parámetros reducidos de scrypt deben admitirse solo con `NODE_ENV` exactamente `test`, también rechazándolos sin `NODE_ENV` (la primera versión los admitía con `NODE_ENV` sin definir y aceptaba el entorno como opción). Confirmó los parámetros de scrypt, el límite de 2 y 8, los tokens, la política de contraseñas por caracteres Unicode, y pasar a RF1.5 el seed de usuarios, `Retry-After: 1` y la validación Zod con el criterio de `claves.ts`. Pidió verificar que la composición pueda compartir una única instancia del limitador. |
| Iteraciones | 1 ronda de revisión humana. |
| Retrabajo | Primera versión: una ejecución adicional de las pruebas de seguridad después de corregir una prueba. Ajuste: `claves.ts` lee `NODE_ENV` del proceso y exige `test` (se quitó la opción `entorno`); helper `nodeEnv.ts` que fija y restaura `NODE_ENV`; 6 pruebas más (40 → 46): `test` permitido, `production`, `development`, sin definir y otros 8 valores rechazados, restauración de `NODE_ENV`, producción como predeterminada en 4 entornos y dos servicios con un único limitador. Durante el ajuste, un reemplazo de texto en `claves.test.ts` dejó restos de la prueba anterior y produjo un error de sintaxis; se detectó con typecheck y lint y se corrigió antes de ejecutar las pruebas. Resultados finales: `npm run check` en verde (web 12/12, API 177/177, OpenAPI válido), integración 113/113, `npm audit` sin vulnerabilidades y `git diff --check` sin errores. |
| Método de verificación | `npm run typecheck --workspace api`, ESLint sobre los archivos nuevos, `tsx --test` sobre `tests/unit/security/` (dos ejecuciones), `npm run check`, `npm run test:integration --workspace api`, `npm audit`, `git diff --check` y búsqueda de patrones de secretos en los archivos nuevos (sin coincidencias). |
| Evidencias | Diff de los archivos listados. Pendientes: commit y ejecución del job `Verificar` en el CI. |
| Veredicto final | Aprobado con un ajuste, ya aplicado. Veredicto definitivo pendiente del commit y del CI. |

### T-05: RF1.3, protección contra CSRF por el encabezado `Origin`

| Campo | Valor |
|---|---|
| Identificador | T-05 |
| Descripción | Implementar el paso RF1.3 del diseño aprobado (D-11): `ORIGENES_PERMITIDOS` validada al arrancar, middleware `origenPermitido` después de `hostPermitido`, `403 ORIGIN_NOT_ALLOWED`, OpenAPI y pruebas. Sin rate limiting, endpoints de autenticación, repositorios, seed ni middleware de sesión. |
| Herramienta de IA | Claude Code con el modelo Claude Opus 5.5 (`claude-opus-5-5`, según la configuración de la sesión), en la rama `feature/mvp-final` (base `ee803ae`). |
| Estimación previa sin IA (estimación) | No registrada hasta que el usuario la proporcione. |
| Tiempo de ejecución de la IA | 5 min 55 s entre el primer y el último comando: de 2026-12-14T18:15:16-03:00 (inicio, antes de la revisión de archivos) a 18:21:11-03:00 (después de las verificaciones finales), según las marcas de `date` de la sesión. Incluye una interrupción del usuario, que reanudó con «sigue», de duración no medida. No incluye esta entrada ni la respuesta final. |
| Tiempo de revisión humana | Pendiente: no registrado hasta que el usuario lo proporcione. |
| Tiempo total | Pendiente: requiere el tiempo de revisión humana. |
| Archivos | Nuevos: `api/src/shared/middlewares/origenPermitido.ts`, `api/tests/security/origenPermitido.test.ts` y `api/tests/unit/config/origenesPermitidos.test.ts`. Modificados: `api/src/infrastructure/config.ts`, `api/src/app.ts`, `api/src/server.ts`, `api/src/shared/errors/AppError.ts`, `api/src/shared/errors/errorStatus.ts`, `api/tests/integration/openapi.integration.test.ts` (casos de contrato), `api/tests/http/app.test.ts`, `api/tests/http/productos.http.test.ts`, `api/tests/security/hostPermitido.test.ts`, `api/tests/integration/pedidos.integration.test.ts` y `productos.integration.test.ts` (solo para pasar la lista predeterminada a `createApp`), `docs/openapi.yaml`, `api/.env.example`, `README.md`, `AGENTS.md`, `CHANGELOG.md`, `docs/plan.md` y este documento. |
| Calidad del resultado inicial | El código de producción no cambió después de escribirse. Las 13 pruebas de configuración y las 56 de seguridad pasaron en la primera ejecución con `tsx --test`. Con el registro del middleware quitado de forma temporal, fallaron 40 de las 56 (las 16 restantes son peticiones permitidas o exentas), lo que confirma que las pruebas detectan la falta de la protección. |
| Correcciones necesarias | 1) El repositorio falso del catálogo en `origenPermitido.test.ts` devolvía una forma que no cumplía el tipo `ProductoCatalogo[]`; `tsx` no verifica tipos, así que lo detectó el typecheck de `npm run check` y se corrigió la prueba. |
| Iteraciones | Sin rondas de revisión humana todavía. |
| Retrabajo | Una ejecución adicional de `npm run check` después de corregir la prueba. Sin cambios en el código de producción por fallos. |
| Resultados | `npm run check` en verde: web 12/12, API 246/246 (177 anteriores y 69 nuevas), build y OpenAPI válido. `npm run test:integration --workspace api`: 117/117 (113 anteriores y 4 casos de contrato nuevos), sin omitidas, sobre `feria_andina_test`. En total, 375 pruebas (las 302 anteriores y 73 nuevas). `npm audit` sin vulnerabilidades y `git diff --check` sin errores. |
| Método de verificación | `tsc --noEmit`, `tsx --test` sobre los archivos nuevos, prueba de mutación quitando el registro del middleware (restaurado después), `npm run check`, `npm run test:integration --workspace api`, `npm audit`, `git diff --check` y una consulta de solo lectura a la base de desarrollo (base, cantidad de migraciones y existencia de `usuarios`, sin mostrar la conexión). |
| Evidencias | Diff de los archivos listados. Pendientes: commit y ejecución del job `Verificar` en el CI. |
| Veredicto final | Pendiente de revisión humana. |

### T-06: RF1.4, límite de peticiones HTTP en memoria

| Campo | Valor |
|---|---|
| Identificador | T-06 |
| Descripción | Implementar el paso RF1.4 del diseño aprobado (D-08 y D-15): limitador de ventana fija por dirección de la conexión, con capacidad acotada y limpieza sin temporizadores; configuración `LIMITE_SESION_*` y `LIMITE_PEDIDOS_*`; middleware con `429 TOO_MANY_REQUESTS` y `Retry-After`; aplicado a `POST /api/pedidos` y con la instancia de sesión creada para RF1.5; OpenAPI y pruebas. Sin endpoints de autenticación, bloqueo por correo, repositorios ni seed. |
| Herramienta de IA | Claude Code con el modelo Claude Opus 5.5 (`claude-opus-5-5`, según la configuración de la sesión), en la rama `feature/mvp-final` (base `58b3fae`). |
| Estimación previa sin IA (estimación) | No registrada hasta que el usuario la proporcione. |
| Tiempo de ejecución de la IA | Inicio a las 2026-12-14T18:25:07-03:00 (antes de la revisión) y fin a las 18:36:22-03:00 (después de las verificaciones finales), según `date`: 11 min 15 s en total. Incluye la consulta de las tres decisiones que el diseño no definía, con la espera de las respuestas del usuario y su pedido de copiar las preguntas en `md/salida.md`. Desde la reanudación (18:29:52) hasta el fin: 6 min 30 s. No incluye esta entrada ni la respuesta final. |
| Tiempo de revisión humana | Pendiente: no registrado hasta que el usuario lo proporcione. |
| Tiempo total | Pendiente: requiere el tiempo de revisión humana. |
| Decisiones consultadas | El diseño no fijaba topes, capacidad configurable ni el momento de crear la instancia de sesión. El usuario eligió `MAXIMO` de 1 a 100 y `VENTANA_MINUTOS` de 1 a 60 (no la opción recomendada, de 1 a 1000 y de 1 a 1440), `LIMITE_*_CAPACIDAD` como variable de entorno de 1 a 10 000 (la recomendación era fija en el código) y crear ya la instancia de sesión (la recomendación era crearla en RF1.5). |
| Archivos | Nuevos: `api/src/shared/security/limitadorPeticiones.ts`, `api/src/shared/middlewares/limitePeticiones.ts`, `api/tests/support/limitadores.ts`, `api/tests/unit/config/limitesPeticiones.test.ts`, `api/tests/unit/security/limitadorPeticiones.test.ts` y `api/tests/security/limitePeticiones.test.ts`. Modificados: `api/src/infrastructure/config.ts`, `api/src/server.ts`, `api/src/app.ts`, `api/src/modules/pedidos/pedidos.routes.ts`, `api/src/shared/errors/AppError.ts`, `api/src/shared/errors/errorStatus.ts`, `api/tests/integration/openapi.integration.test.ts` (casos de contrato), `api/tests/http/app.test.ts`, `api/tests/http/productos.http.test.ts`, `api/tests/security/hostPermitido.test.ts`, `api/tests/security/origenPermitido.test.ts`, `api/tests/integration/pedidos.integration.test.ts` y `productos.integration.test.ts` (solo para pasar limitadores nuevos con los valores predeterminados), `docs/openapi.yaml`, `docs/mvp/diseno-autenticacion.md`, `api/.env.example`, `README.md`, `AGENTS.md`, `CHANGELOG.md`, `docs/plan.md` y este documento. |
| Calidad del resultado inicial | Typecheck y lint correctos en la primera ejecución, y las 375 pruebas anteriores siguieron en verde tras integrar los limitadores. De las 59 pruebas nuevas, 58 pasaron en la primera ejecución; la que falló tenía una expectativa mal calculada (ver correcciones), y el código de producción no cambió. Pruebas de mutación: sin el limitador en la ruta fallan 9 de las 17 pruebas HTTP; con el limitador después del parser fallan 2. |
| Correcciones necesarias | 1) La prueba del barrido periódico esperaba 1 clave y había 2: a los 59,999 s una de las claves ya había vencido y se renovó al consultarla, así que seguía vigente en el barrido. Se corrigió la prueba. 2) La primera edición automática de `docs/openapi.yaml` usó un texto de anclaje que aparecía dos veces; el script se detuvo antes de escribir y se repitió con un anclaje único. |
| Iteraciones | Sin rondas de revisión humana todavía. Una consulta previa a la implementación. |
| Retrabajo | Una ejecución adicional de las pruebas unitarias tras corregir la prueba, y una de `npm run check` y de integración tras repetir la edición de OpenAPI. |
| Resultados | `npm run check` en verde: web 12/12, API 305/305 (246 anteriores y 59 nuevas: 42 unitarias y 17 de seguridad), build y OpenAPI válido. `npm run test:integration --workspace api`: 119/119 (117 anteriores y 2 casos de contrato nuevos), sin omitidas, sobre `feria_andina_test`. En total, 436 pruebas (las 375 anteriores y 61 nuevas). `npm audit` sin vulnerabilidades y `git diff --check` sin errores. Base de desarrollo: 3 migraciones, igual que al cerrar RF1.3 (consulta de solo lectura). |
| Método de verificación | `tsc --noEmit`, ESLint, `tsx --test` sobre los archivos nuevos, dos pruebas de mutación de la ruta (restaurada después), `npm run check`, `npm run test:integration --workspace api`, `npm audit`, `git diff --check` y una consulta de solo lectura a la base de desarrollo, sin mostrar la conexión. |
| Evidencias | Diff de los archivos listados. Pendientes: commit y ejecución del job `Verificar` en el CI. |
| Veredicto final | Pendiente de revisión humana. |

### T-07: RF1.5, autenticación de cooperativas

| Campo | Valor |
|---|---|
| Identificador | T-07 |
| Descripción | Implementar el paso RF1.5: módulo `auth` (modelo, schemas, repositorio, service, controller, rutas, cookie y middleware de sesión), repositorio PostgreSQL con reserva atómica de intentos, ciclos y devolución, `POST`, `GET` y `DELETE /api/auth/sesion`, bloqueo persistente por correo, `SESION_COOKIE_SEGURA` (D-04), usuarios del seed con `SEED_USUARIOS_CLAVE`, migración autorizada `1796860800003`, OpenAPI, pruebas y documentación. Sin RF2, frontend, registro, recuperación de contraseñas, administración de usuarios ni JWT. |
| Herramienta de IA | Claude Code con el modelo Claude Opus 5.5 (`claude-opus-5-5`, según la configuración de la sesión), en la rama `feature/mvp-final` (base `6ed0368`). |
| Estimación previa sin IA (estimación) | No registrada hasta que el usuario la proporcione. |
| Tiempo de ejecución de la IA | Según `date`: inicio a las 2026-12-14T18:47:37-03:00 y fin a las 19:15:02-03:00 (después de las verificaciones finales): 27 min 25 s de reloj. Incluye dos esperas de consulta, que se separan: (1) desde la primera consulta, hacia las 18:49 (hora aproximada, no tomada con `date`), hasta las 18:53:22; (2) desde las 18:53:52, después de proponer la migración, hasta la reanudación a las 18:56:56 (3 min 4 s). Implementación desde la reanudación hasta el fin: 18 min 6 s. No incluye esta entrada ni la respuesta final. |
| Tiempo de espera de consultas | Unos 7 min en total (la primera espera es aproximada). Incluye el pedido del usuario de copiar las preguntas en `md/salida.md` en lugar del diálogo. |
| Tiempo de revisión humana | Pendiente: no registrado hasta que el usuario lo proporcione. |
| Tiempo total | Pendiente: requiere el tiempo de revisión humana. |
| Decisiones consultadas | 1) Reserva previa a scrypt, devolución ante `SERVICE_BUSY` y prioridad del éxito; el usuario aprobó la opción A y corrigió la regla del éxito tardío (otro ciclo sin bloqueo crea la sesión sin tocar el contador). 2) Normalización del correo (solo minúsculas) y `cargarSesion` solo en `GET` y `DELETE`. 3) El esquema no distinguía ciclos: se autorizó la migración `1796860800003` y la renumeración de las migraciones previstas. |
| Archivos | Ver `docs/plan.md`, «Avance del paso 2.5 (RF1.5)». |
| Calidad del resultado inicial | Typecheck y lint correctos en la primera ejecución del código de producción; ninguna corrección del código de producción por fallos de pruebas. Fallos en la primera ejecución de las pruebas nuevas, todos de la prueba: el orden del encabezado `Allow` (Express lo ordena alfabéticamente), `.env.example` todavía sin la variable del seed, el mensaje real de `TOO_MANY_REQUESTS`, tokens de prueba con formato inválido, un tipo de TypeScript y la verificación de `Location` aplicada a un `201` sin ese encabezado. Una prueba de intercalado suponía que la llegada de las verificaciones seguía el orden de las llamadas; se corrigió antes de fallar. Pruebas de mutación del repositorio: sin filtrar la devolución por ciclo fallan 7 pruebas; reiniciando el contador con un éxito de otro ciclo fallan 3 (archivo restaurado y comprobado con `cmp`). |
| Correcciones necesarias | Las seis de pruebas mencionadas y la nota de compatibilidad de PostgreSQL, que se precisó con la versión realmente probada (16.16). |
| Iteraciones | Dos consultas previas a la implementación. Primera ronda de revisión humana: el usuario aplicó la migración y el seed en su base de desarrollo, probó los endpoints a mano y pidió una revisión final de cookie previa, usuario activo al crear la sesión, atomicidad, concurrencia y `Cache-Control`. Esa revisión encontró 3 problemas en el código de producción, pendientes de autorización para corregirlos (ver `docs/plan.md`, «Avance del paso 2.5»). |
| Retrabajo | Ejecuciones adicionales de los archivos de prueba afectados tras cada corrección. Retrabajo de la revisión final, autorizado por el usuario: desde las 2026-12-14T19:43:35-03:00 hasta las 19:52:59-03:00 según `date` (9 min 24 s), con las tres correcciones RED/GREEN, la prueba no determinista corregida, OpenAPI, el contraste con Codex y la documentación. No incluye la revisión previa que encontró los problemas (no se midió) ni esta entrada. Incluye unos 2 minutos de diagnóstico y restauración: `docs/mvp/revision-independiente-rf1.md`, creado por Codex durante la sesión, se sobrescribió por error y se restauró desde el registro de la sesión de Codex antes de agregarle el contraste. |
| Resultados del retrabajo | RED: 3 de 4 pruebas de integración de revalidación (la de D-02 pasó, como correspondía) y 2 unitarias; 3 de 5 de devoluciones; 4 de 5 de seguridad de `Cache-Control` y la unitaria de rutas. GREEN: todas. `npm run check`: web 12/12 y API 366/366 (356 anteriores y 10 nuevas); `npm run test:integration --workspace api`: 195/195 (186 anteriores y 9 nuevas). Total: 573 pruebas (554 anteriores y 19 nuevas). `npm audit` sin vulnerabilidades y `git diff --check` sin errores. CI sin verificar. |
| Verificación manual | Realizada por el usuario, según su informe: aplicó la migración `1796860800003` y el seed en la base de desarrollo y comprobó a mano que los endpoints de autenticación funcionan. No registró tiempos ni detalle de los casos probados. |
| Resultados | `npm run check` en verde: web 12/12, API 356/356 (305 anteriores y 51 nuevas: 30 unitarias y 21 de seguridad), build y OpenAPI válido. `npm run test:integration --workspace api`: 186/186 (119 anteriores y 67 nuevas: 31 de autenticación, 1 de la migración, 3 del seed y 32 de contrato), sin omitidas, sobre `feria_andina_test`. En total, 554 pruebas (las 436 anteriores y 118 nuevas). `npm audit` sin vulnerabilidades y `git diff --check` sin errores. Base de desarrollo: 3 migraciones, sin la columna `ciclo` y sin usuarios, igual que antes (consulta de solo lectura). |
| Método de verificación | `tsc --noEmit`, ESLint, `tsx --test` por archivo, dos pruebas de mutación del repositorio, `npm run check`, `npm run test:integration --workspace api`, `npm audit`, `git diff --check` y una consulta de solo lectura a la base de desarrollo, sin mostrar la conexión. |
| Evidencias | Diff de los archivos listados. Pendientes: commit y ejecución del job `Verificar` en el CI (PostgreSQL 18). |
| Veredicto final | Pendiente de revisión humana. |

### RI-01

**Revisión técnica independiente de RF1.** Codex inspeccionó en modo estático y de solo lectura RF1.1–RF1.4 y el diseño de RF1.5 en `6ed0368`. La implementación local de RF1.5 quedó fuera de esa revisión. Esta actividad es independiente de T-07.

| Campo | Registro original |
|---|---|
| Inicio | 2026-12-14 22:29:55 UTC |
| Última consulta | 2026-12-14 22:30:35 UTC |
| Inspección medida | 40 segundos, solo entre las dos marcas indicadas |
| Redacción | No medida |
| Tiempo humano | No registrado |
| Tiempo total | No medido |
| Pruebas ejecutadas por Codex | Ninguna |
| Archivos modificados por Codex | Ninguno |
| Resultado | Cuatro hallazgos comprobados y diez riesgos de diseño o mejoras. Sin vulnerabilidades críticas ni altas comprobadas en el corte auditado. |

El [informe de revisión independiente](mvp/revision-independiente-rf1.md) registra las decisiones humanas y el contraste posterior con RF1.5 en `0e378c8`. La medición original excluye ese contraste y la escritura de ambos documentos.

### T-08 — Cierre de observaciones de RF1.5

| Campo | Registro |
|---|---|
| Herramienta y alcance | Codex sobre el árbol de trabajo. Implementación independiente de T-07 y de la revisión RI-01. |
| Medición | 2026-12-14, de 22:56:26 a 23:05:33 UTC. 9 min 7 s desde la primera consulta hasta el control posterior a las suites, incluidas las esperas de autorización. Excluye el cierre documental y el informe final. |
| Revisión humana, tiempo total y estimación sin IA | Sin registro de tiempo humano, total sin medir y sin estimación previa. |
| Correcciones | FA-01 eliminó el recorte del token y rechaza nombres ambiguos. RF15-01 exige el correo normalizado junto al ID en la lectura con bloqueo compartido. FA-04 sincronizó las instrucciones de Copilot. |
| RED/GREEN | Tres archivos focalizados. Antes fallaron cinco casos de cookies y el cambio de correo (201 en lugar de 401). Tras corregir ambas causas pasaron 83/83 sin cambiar las expectativas. |
| Cobertura adicional | Dos éxitos retenidos con la misma cookie, renovación de A a B y rechazo de la finalización sin Set-Cookie. Estos tres casos pasaron desde la primera ejecución funcional. El rollback real ya se probaba por separado. |
| Incidencias | El sandbox bloqueó sockets de tsx y la resolución DNS del registro npm. Se repitieron los comandos con permisos autorizados, sin instalar dependencias. |
| Verificación | `npm run check` correcto, web 12/12, API sin PostgreSQL 372/372. `npm run test:integration --workspace api` 198/198 sin omisiones. Total 582 pruebas distintas. `npm audit` informó cero vulnerabilidades. `git diff --check` sin hallazgos. |
| Evidencias y límites | [Plan, paso 2.5](plan.md) e [informe original](mvp/revision-independiente-rf1.md). Durante el trabajo apareció el commit externo `40c0695` con las pruebas y el repositorio. Los resultados incluyen los cambios locales del parser y OpenAPI. No se verificó el CI. FA-02, FA-03 y RF15-07 siguen pospuestos. |

### T-09 a T-12 — Implementación del backend MVP

Trabajo continuo de Codex el 2026-12-14 sobre el árbol local de `3707afd`. Los intervalos UTC corresponden a consultas del reloj durante la sesión. Cada tramo agrupa el trabajo principal de un RF y puede incluir preparación del siguiente. Las tareas no se cronometraron de forma aislada.

| ID | Actividad | Inicio UTC | Fin UTC | Duración parcial | Decisiones y alcance |
|---|---|---|---|---|---|
| T-09 | RF2 — Gestión privada de productos | 23:13:31 | 23:16:14 | 2 min 43 s | Inspección inicial, paginación compartida, validación, versión y pruebas de inventario. Se preparó también el índice de RF4 para respetar el orden de migraciones. |
| T-10 | RF3 — Compra pública | 23:16:14 | 23:16:38 | 24 s | Listado de cooperativas y versión al reservar y reponer. Se conservaron cálculo, datos históricos y catálogo. |
| T-11 | RF4 — Consultas privadas | 23:16:38 | 23:17:51 | 1 min 13 s | Filtro SQL por sesión, listado paginado y comprador solo en el detalle. Adaptación de pruebas con sesiones. |
| T-12 | RF5 — Cambios de estado | 23:17:51 | 23:18:28 | 37 s | Actualizaciones por dueño y estado, control de reposición y pruebas de acceso directo. Los nueve fallos posteriores del contrato se corrigieron en el tramo común. |

**Tramo común de 23:18:28 a 23:30:41 UTC (12 min 13 s).** Contrato, documentación, pruebas adicionales, esperas de autorización y verificaciones de los cuatro RF. Desde la primera consulta hasta la última integración se midieron **17 min 10 s** en total, sin duplicar el tramo común. No incluye el cierre de la bitácora, este registro ni el informe final. Tiempo humano, duración total con revisión y estimación sin IA sin registrar.

Se aplicó `nuevo-endpoint` al contrato y `debug-error` al diagnóstico. La primera integración pasó 258/267. Los nueve fallos se debían al helper de PATCH sin sesión. Se agregó la cookie al helper y se mantuvo el caso sin sesión. Tras ampliar la cobertura de concurrencia y migraciones, la integración pasó 270/270 dos veces. En la verificación final, `npm run check` pasó con 12 pruebas web y 377 de API. Total local de 659 pruebas distintas, 77 más que la línea base informada. `npm audit` sin vulnerabilidades y `git diff --check` correcto. CI y valoración humana pendientes. Ver [decisiones, pruebas y límites](bitacora.md).

## Antecedentes históricos

Mediciones de módulos anteriores. No cuentan como tareas medidas del MVP porque no registran todos los campos.

| Tarea | Datos disponibles | Limitaciones | Fuente |
|---|---|---|---|
| `calcularTotal` (M1) | Tiempo de generación de la primera versión: 23 s con Claude Code y 30 s con Codex. Ambas cumplieron el prompt sin correcciones; luego se aplicaron 4 mejoras a la versión de Codex. | Solo mide la generación; la revisión no se cronometró; no hay estimación sin IA ni medición del retrabajo en tiempo. El documento fue redactado con una de las herramientas evaluadas. | `docs/comparativa-m1.md` |
| Diseño de la API de pedidos (M2) | Ajustes y aprobaciones por paso. | Sin tiempos ni conteo de iteraciones. | `docs/modulo2/bitacora-m2.md` |
| Pruebas de stock y seguridad (M4) | Un caso borde aportado por la IA y uno descartado por no respetar las reglas de negocio. | Sin tiempos ni métricas. | `docs/modulo4/bitacora-m4.md` |
| `GET /api/productos` y skill `describir-pr` (M5) | Uso real de `nuevo-endpoint` y `describir-pr`; el humano cambió el título propuesto y omitió una sección. | Sin tiempos; los motivos de los cambios no se registraron. | `docs/modulo5/bitacora-m5.md`, Pasos 3 y 11 |
| Ejecuciones del CI (M5) | 29 s a 47 s por ejecución (GREEN, RED y GREEN). | Miden el pipeline, no una tarea de desarrollo. | `docs/modulo5/bitacora-m5.md`, Pasos 12 a 15 |

## WEB-01 · Implementación web del MVP con Codex

Medición UTC del 2026-12-14 desde la primera inspección a las 23:37:18 hasta las 23:46:02. Transcurrieron 8 min 44 s de reloj, incluidas las esperas. Se excluyen la revisión final del diff y la entrega en conversación. Sin medición humana, estimación contrafáctica ni tiempo individual por RF porque comparten cliente, componentes y recorridos.

- Línea base y dependencias hasta las 23:38:01. Se verificaron las 12 pruebas previas y se revisó D-16.
- Implementación hasta las 23:42:17. Cliente, pantallas públicas y privadas, estimación exacta, formularios, estilos y recursos locales. Se aplicó refactor-seguro para conservar la función y pruebas de M1.
- Retrabajo y verificación desde las 23:42:17. Con debug-error se separaron hooks y utilidades tras cinco errores de Fast Refresh y se retiró una importación sin uso detectada por TypeScript. Se reforzó el bloqueo durante la compra y se amplió el recorrido a entrega y expiración. Un comando se relanzó desde la raíz y el sandbox requirió autorización para npm y tsx. Retrabajo incluido sin cronometraje separado.
- Resultado local detallado en bitacora.md. Pasaron 665 pruebas y tres recorridos de navegador. Sin resultados de CI.

## WEB-02 · Rediseño visual con Codex

El 15 de diciembre de 2026 se midieron dos intervalos UTC desde el pedido con ambas rutas. De 00:01:09 a 00:03:43 se compararon las referencias, se adaptó la presentación y se inició la prueba de capturas. De 01:18:10 a 01:19:07 se registraron verificaciones y documentación. Suman 3 min 31 s observados dentro de 1 h 17 min 58 s de reloj. Entre mediciones hubo un salto de 1 h 14 min 27 s alrededor de la consulta de puertos y el ajuste del servidor de prueba. No se puede atribuir ese intervalo a trabajo activo ni medir el retrabajo por separado. No incluye el cierre del informe. Tiempo humano y CI sin registrar.

Se aplicó refactor-seguro para conservar los flujos y las aserciones. Retrabajo por puerto ocupado y permisos de tsx. El servidor de pruebas pasó a usar puerto dinámico y se repitieron las verificaciones. Pasaron 18 pruebas de Vitest, 377 de API sin base, compilación, lint, tipos y OpenAPI. Los tres recorridos RF1–RF5 pasaron con y sin captura. Se generaron 18 PNG enlazados en la bitácora. Auditoría sin vulnerabilidades. No se volvió a ejecutar la suite independiente de integración de la API.

## CI-01 · Diagnóstico de Verificar y aislamiento de E2E

2026-12-15 UTC, 04:06:25 a 04:34:15. Tiempo de reloj de 27 min 50 s, incluidas esperas de ejecución y permisos. Sin medición de tiempo activo ni humano. Se excluye el informe final.

Con debug-error se aisló el fallo del job 152254213658 en integración y contrato. El log respondió 403. No se reprodujo localmente, con 270/270 tanto en UTC con CI=true como en el entorno habitual. La causa remota y su corrección siguen pendientes del primer error del log. No se atribuye un resultado remoto a las comprobaciones locales.

Retrabajo local separado del fallo remoto. E2E falló por el puerto 5173 ocupado. Al aislar el servidor de prueba y su origen en 15173, los tres recorridos pasaron sin cambiar aserciones. Pasaron npm ci, check, audit y diff --check. Evidencia y evaluación de E2E para CI en la bitácora.

## CI-02 · Compatibilidad de la prueba de borrado con PostgreSQL 18

2026-12-15 UTC, 05:29:55 a 05:33:12. Tiempo transcurrido de 3 min 17 s hasta registrar la medición, incluidas esperas, descarga y retirada del contenedor. Se excluyen la revisión final del diff y la entrega. Tiempo humano y retrabajo por separado sin medir.

La skill `debug-error` permitió contrastar el log del job 152275536452 (269/270) con PostgreSQL 18.7 Alpine. Se reprodujo el fallo de SQLSTATE (0/1) y se corrigió la expectativa por versión en una sola prueba (1/1). Se simplificó la consulta a SHOW server_version_num antes de repetir la integración completa. Sin cambios de aplicación, migraciones o workflow. Resultado local de 665 pruebas distintas, incluidas 270 de integración verificadas tanto en 16.16 como en 18.7. Auditoría sin vulnerabilidades. CI remoto pendiente.

## MVP-01 · Cierre de la candidata 0.2.0

Codex, 2026-12-15 UTC. Primera consulta a las 05:38:22 y corte de medición a las 06:09:51. Tiempo de reloj de 31 min 29 s. Incluye esperas de autorización, instalaciones, ejecución y pausas entre lecturas. No mide trabajo activo ni tiempo humano. Excluye la última comprobación del diff y la entrega.

- Calidad observable. Instalación y compilación desde un clon temporal, seis migraciones y seed en feria_andina_test, respuesta 200 de la API compilada, 665 pruebas distintas, tres recorridos y auditoría sin vulnerabilidades. La secuencia integración seguida de E2E pasó también en PostgreSQL 18.7. Ver MVP-01 en la [bitácora](bitacora.md).
- Retrabajo. El recorrido anterior dependía del canal Chrome del sistema. Se sustituyó por Chromium de Playwright y se sincronizaron workflow y guías. Se repitieron los recorridos para validar el orden y el aislamiento. Sin correcciones funcionales ni cambios en las aserciones.
- Verificación humana y remota. No medidas para la candidata. [CI del PR](https://github.com/Alkemy-Session2/Feria/actions/runs/49472244913) confirmó CI-02 antes de este cierre. Sin evidencia todavía del nuevo workflow en main.

## Conclusión

Las mediciones muestran dónde se necesitó revisión. T-03 pasó 112 pruebas de integración inicialmente y recibió un ajuste humano. T-04 y T-06 comenzaron con 39/40 y 58/59 casos nuevos aprobados. T-05 detectó un problema de tipos pese a pasar sus 69 pruebas nuevas. T-07 necesitó tres correcciones de producción tras la revisión final. Estos cinco registros distinguen calidad inicial, tiempo observado y retrabajo, aunque sus intervalos no son directamente comparables.

La evidencia más clara de la utilidad de reproducir el entorno es CI-01 frente a CI-02. Las 270 pruebas locales en PostgreSQL 16 no identificaron el cambio de SQLSTATE. Con el log y PostgreSQL 18 se reprodujo el fallo y se corrigió una sola expectativa sin relajar las comprobaciones. Para próximos trabajos conviene registrar desde el principio la versión del entorno, el primer fallo y el tiempo de revisión humana. No se puede calcular ahorro porcentual ni atribuir productividad a una herramienta sin línea base comparable y tiempos humanos medidos.

## QA-01 · Simplificación de pruebas · 2026-12-15

- Intervalo de inspección y verificación de Codex de 06:21:47 a 06:42:09 UTC (20 min 22 s, incluidas esperas). Sin medición humana.
- Se eliminaron 68 de 665 casos ejecutables (10,2 %). El desglose figura en la bitácora. Las 597 pruebas restantes y los tres recorridos E2E pasaron localmente. Pasaron también lint, tipos, compilación y validación OpenAPI. npm audit informó cero vulnerabilidades.
- El informe global de `test:coverage` de API pasó de 93,89 % a 93,77 % de líneas. Ramas y funciones quedaron en 96,88 % y 99,52 %, respectivamente, como al inicio.
- Retrabajo de la revisión con `refactor-seguro`. Se corrigió una llave sobrante detectada por lint y se completó la copia temporal de referencia con los archivos de soporte necesarios. La primera reducción bajó la cobertura de ramas a 96,73 %. Al recuperar tres casos de contrato se recuperó el porcentaje inicial. Comparar solo nombres de pruebas habría ocultado esa diferencia.
- Resultados locales en feria_andina_test. La regresión del SQLSTATE se conserva, sin una nueva ejecución en ambas versiones de PostgreSQL ni en CI remoto.

## QA-02 · 2026-12-15 · Reducción a 200 pruebas

- Intervalo medido de inspección, edición y verificaciones de Codex de 06:46:51 a 06:51:20 UTC, 4 min 29 s incluidas esperas. No se midió tiempo humano.
- Se retiraron 397 de 597 pruebas (66,5 %). La primera selección aún excedía el límite. Se depuraron más casos equivalentes, imports, dobles y preparaciones sin uso. Se priorizó comprobar SHA-256 sobre la sesión almacenada y conservar la normalización del correo frente a intentos de acceso.
- Pasaron `npm run check` (8 web y 95 API, lint, tipos, compilación y OpenAPI), 97 pruebas de integración y contrato en `feria_andina_test`, y los tres recorridos E2E. Cobertura reejecutó 192 pruebas de API sin omisiones. `npm audit` informó cero vulnerabilidades y `git diff --check` pasó.
- Cobertura global de API según el mismo script de Node en QA-01 y QA-02. Las líneas pasaron de 93,77 % a 93,03 %, las ramas de 96,88 % a 93,20 % y las funciones se mantuvieron en 99,52 %.
- La selección asistida por IA redujo duplicación, con una pérdida medible de cobertura de ramas. Un porcentaje de funciones estable no garantiza las variantes de error retiradas. Véanse el [alcance y los archivos de QA-02](bitacora.md#qa-02). Verificación local sin repetir la matriz PostgreSQL 16/18 ni ejecutar CI remoto.
