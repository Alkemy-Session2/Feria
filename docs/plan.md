# Plan del MVP – Feria Andina

Plan de trabajo para la entrega final del MVP. Parte del diagnóstico inicial (2026-12-13, commit `7c2878b`; ver `docs/mvp/diagnostico-mvp.md`) y se actualiza al cerrar cada etapa. El diseño de autenticación y permisos está en `docs/mvp/diseno-autenticacion.md`.

Convenciones de este documento:

* **Pendiente de definición** o **pendiente de aprobación**: depende de una decisión del usuario que todavía no se tomó. No se implementa hasta que se apruebe.
* **Propuesta**: alternativa técnica sugerida, no aprobada.

## 1. Objetivo del proyecto

Feria Andina permite gestionar pedidos de productos de cooperativas: catálogo, creación de pedidos con control de stock y seguimiento de su estado. La entrega final debe presentar un MVP funcional de punta a punta, con calidad automatizada, uso de IA documentado y una biblioteca de prompts reutilizable.

## 2. Estado de la entrega al 15 de diciembre de 2026

La candidata 0.2.0 cubre los RF acordados. El [PR #2](https://github.com/Alkemy-Session2/Feria/pull/2) sigue abierto. [Verificar pasó para 9262754](https://github.com/Alkemy-Session2/Feria/actions/runs/49472244913), antes de incorporar E2E al workflow. Tras la simplificación, la suite consta de 200 pruebas y tres recorridos en Chromium. La sección 10 distingue las tareas locales de la evidencia remota pendiente. Los avances fechados y las propuestas de commits que siguen son registros históricos.

### Línea base histórica

Estado al inicio de la rama `feature/mvp-final`, creada desde `main` (`7c2878b`, después de publicar `v0.1.0` como Pre-release).

| Área | Estado |
|---|---|
| API | `GET /api/productos`, `POST /api/pedidos`, `GET /api/pedidos/{id}` y `PATCH /api/pedidos/{id}/estado`, con validación estricta, errores uniformes y control transaccional de stock. |
| Persistencia | PostgreSQL con `pg`, dos migraciones (`catalogo` y `pedidos`) y seed de datos ficticios. |
| Seguridad | Validación del `Host` (`hostPermitido`), escucha en `127.0.0.1`, sin registrar datos del comprador ni errores de `pg`. **Sin autenticación ni autorización.** |
| Web | Solo un encabezado (`web/src/App.tsx`) y la función `calcularTotal`, que la interfaz no usa. |
| Pruebas | Web 12/12; API 131/131 sin PostgreSQL; 96/96 de integración sobre `feria_andina_test` (verificado el 2026-12-13). |
| CI | Job `Verificar` en GitHub Actions. Desde esta etapa se ejecuta en Pull Requests y pushes a `main`. La protección de `main` no está verificada. |
| Documentación | README, CHANGELOG, OpenAPI 3.1, bitácoras de M2, M4 y M5, comparativa de M1, 4 skills. Faltan `bitacora.md` y `cheatsheet.md`; `impacto.md` y este plan se crean en la Etapa 1. |

## 3. Alcance de la entrega final

Requisitos de la entrega (criterios de la rúbrica):

1. **Producto funcional**: RF1 a RF5 de punta a punta; cada cooperativa solo consulta y modifica sus propios recursos; interfaz adaptable a móviles.
2. **Calidad y automatización**: pruebas de reglas de negocio con casos borde, pruebas de integración de los endpoints principales, CI en verde en `main`, Pull Requests con pruebas fallidas bloqueados, README verificado desde un clon limpio, OpenAPI consistente.
3. **Uso de IA documentado**: `docs/plan.md`, `docs/bitacora.md` e `docs/impacto.md` (al menos cinco tareas medidas en tiempo, calidad y retrabajo, con conclusión).
4. **Biblioteca de prompts y cheatsheet**: skills en `.agents/skills/` con nombre, descripción y evidencia de uso real; `docs/cheatsheet.md` de una página.
5. **Condiciones de entrega**: enlace a la última ejecución exitosa del pipeline en `main`, ausencia de secretos y `.env` versionados, CHANGELOG actualizado.

Fuera del alcance mientras no lo pida un RF: pagos, Docker Compose, microservicios, despliegue público e infraestructura adicional.

## 4. Arquitectura y tecnologías

Se conservan sin cambios de tecnología:

* Monorepo con npm workspaces (`web/`, `api/`) y un único `package-lock.json`.
* `web/`: React 19, TypeScript estricto, Vite y Vitest.
* `api/`: Express 5, TypeScript estricto y ESM, Zod 4, PostgreSQL con `pg` y SQL parametrizado, `node-pg-migrate`, `node:test` y Supertest.
* Monolito modular: `modules/<funcionalidad>/` con routes, controller, service, schemas, mapper y la interfaz del repositorio; `infrastructure/` con los repositorios de PostgreSQL; `shared/` con errores, middlewares y validación. `createApp(dependencies)` recibe las dependencias inyectadas.
* Calidad: ESLint 10, `npm run check`, OpenAPI 3.1 validado y GitHub Actions.

Reutilizable sin cambios importantes: `createApp`, `AppError` y `errorStatus`, `validation.ts`, los middlewares, `pedido.calculation.ts`, el contrato transaccional de creación y cancelación y el patrón de repositorios con resultados tipados.

## 5. Requerimientos funcionales

**Origen:** el enunciado oficial de RF1 a RF5 no está en el repositorio. Los requerimientos de esta sección son el **alcance funcional acordado por el usuario** para el MVP (2026-12-13). No son una transcripción del enunciado oficial; si este aparece, hay que contrastarlos con él.

### 5.1 Requerimientos acordados

**RF1 — Autenticación de cooperativas**

* Inicio y cierre de sesión.
* Identificación de la cooperativa asociada al usuario autenticado.
* Protección de las operaciones privadas.
* Cada cooperativa solo puede acceder y modificar sus propios recursos.

**RF2 — Catálogo y gestión de productos**

* Catálogo público de productos disponibles para consultar.
* Filtrado por cooperativa.
* Creación y edición de productos por la cooperativa propietaria.
* Gestión de precios, descuentos, stock y disponibilidad.
* Desactivación de productos sin eliminar el historial de pedidos.

**RF3 — Carrito y creación de pedidos**

* Agregar, quitar y modificar cantidades de productos.
* Calcular subtotales y total.
* Respetar las reglas existentes de precios, descuentos y stock.
* Crear pedidos proporcionando los datos necesarios del comprador.
* Mantener el cálculo definitivo y la validación en el backend.
* Conservar la regla de una cooperativa por pedido.

**RF4 — Consulta de pedidos**

* Listar los pedidos de la cooperativa autenticada.
* Consultar los detalles de un pedido propio.
* Filtrar por estado.
* Incorporar paginación.
* Impedir el acceso a pedidos de otras cooperativas.

**RF5 — Gestión de estados**

* Confirmar pedidos.
* Marcar pedidos como entregados.
* Cancelar pedidos según las transiciones existentes.
* Restaurar el stock cuando corresponda.
* Impedir modificaciones de pedidos pertenecientes a otras cooperativas.

**Transversales:** interfaz adaptable a escritorio y móviles; validaciones en frontend y backend; aislamiento entre cooperativas aplicado en el servidor; manejo consistente de errores; pruebas unitarias, de integración, de seguridad y de recorridos funcionales; OpenAPI actualizado; pipeline de CI aprobado.

### 5.2 Matriz de estado

| RF | Backend | Frontend | Pruebas | Estado |
|---|---|---|---|---|
| RF1 | Autenticación, sesiones, bloqueo por correo, CSRF y límites | Acceso y restauración de sesión | Unitarias, HTTP, seguridad, integración, contrato y navegador | Verificado en local. CI previo en 9262754 |
| RF2 | Catálogo público y gestión privada con versión, stock y baja lógica | Catálogo y editor con control de versión | Unitarias, HTTP, integración, concurrencia, contrato y navegador | Verificado en local. CI previo en 9262754 |
| RF3 | Cooperativas activas, catálogo y creación pública con snapshots, total y stock versionado | Carrito, compra y comprobante | Unitarias, integración, concurrencia y navegador | Verificado en local. CI previo en 9262754 |
| RF4 | Resúmenes paginados por estado y detalle con comprador solo para la dueña | Listado y detalle privado | Aislamiento, HTTP, integración, contrato y navegador | Verificado en local. CI previo en 9262754 |
| RF5 | Transiciones privadas y reposición única con incremento de versión | Transiciones y cancelación confirmada | Unitarias, HTTP, integración, contrato y navegador | Verificado en local. CI previo en 9262754 |

### 5.3 Análisis por requerimiento

El diseño técnico de autenticación, permisos y contrato está en `docs/mvp/diseno-autenticacion.md` (aprobado el 2026-12-14). Las decisiones `D-NN` citadas están en su sección 8.

#### RF1 — Autenticación de cooperativas

| Aspecto | Detalle |
|---|---|
| Implementado | Al relevamiento inicial, nada. Hoy, la API de autenticación de los pasos 2.1 a 2.5 (ver la etapa 2); la tabla conserva el resto del análisis inicial. |
| Reutilizable | `createApp` con inyección de dependencias, `AppError` y `errorStatus`, `validation.ts`, `requireJson`, el patrón de repositorios de PostgreSQL y `testDatabase.ts`. |
| Modificaciones | `app.ts` (dependencias y orden de middlewares), `server.ts` (composición), `config.ts` (configuración de la cookie), `AppError.ts` y `errorStatus.ts` (códigos nuevos), seed. |
| Interfaz implementada | Pantalla de inicio de sesión. |
| Criterios de aceptación | Inicio con credenciales válidas devuelve `201` y una cookie `HttpOnly` y `SameSite=Strict`; credenciales inválidas, `401` idéntico para correo inexistente y contraseña incorrecta; cerrar sesión invalida la cookie en el servidor; toda ruta privada sin sesión responde `401`; la base no guarda contraseñas ni tokens en claro; 5 fallos bloquean el correo 15 minutos y el límite por origen de conexión responde `429` con `Retry-After`; un `Origin` fuera de la lista responde `403`; con la cola de scrypt llena, `503`. |
| Casos de prueba | Hash y verificación; token y hash del token; parser de cookies; sesión vencida, cerrada o de usuario inactivo; fijación de sesión; bloqueo por intentos; límite por origen de conexión; límite de concurrencia de scrypt; reglas exactas de `Origin`; registros sin secretos. |
| Dependencias | Ninguna. Es la base de RF2 (gestión), RF4 y RF5. |

#### RF2 — Catálogo y gestión de productos

| Aspecto | Detalle |
|---|---|
| Implementado | `GET /api/productos`: productos activos de cooperativas activas, filtro `cooperativaId`, paginación y `disponible` sin revelar el stock. |
| Reutilizable | Todo el módulo `productos` de lectura, sus schemas de query y sus pruebas. |
| Modificaciones | `ProductosRepository` suma operaciones de escritura y de listado propio; nuevas rutas privadas; columna `productos.version`, que también incrementan los `UPDATE` de stock de pedidos. El catálogo público no cambia. |
| Interfaz implementada | Pantallas de catálogo con filtro y gestión privada de productos. |
| Criterios de aceptación | El catálogo público sigue igual; la cooperativa crea y edita solo sus productos; desactivar un producto lo quita del catálogo sin alterar los pedidos que lo contienen (R3, R11); un producto ajeno responde `404`; nombres repetidos en la misma cooperativa, `409`; precios, descuentos y stock fuera de rango, `400`; una edición con una versión desactualizada, `409 PRODUCT_VERSION_CONFLICT` sin cambios (D-13); con la cooperativa inactiva, crear o editar productos responde `422 COOPERATIVE_UNAVAILABLE` y listarlos sigue permitido (D-02). |
| Casos de prueba | Límites de precio, descuento y stock; nombre repetido; edición de un producto ajeno; `cooperativaId` en el cuerpo rechazado; desactivar y reactivar; cambio de precio sin efecto en pedidos existentes; edición de stock concurrente con la creación de un pedido; pedido creado entre la lectura y la edición; dos ediciones con la misma versión. |
| Dependencias | RF1 para la gestión. El catálogo público no depende de nada. |

#### RF3 — Carrito y creación de pedidos

| Aspecto | Detalle |
|---|---|
| Implementado | `POST /api/pedidos` con R1 a R11: una cooperativa por pedido, snapshots, total exacto en el servidor, stock transaccional y datos del comprador sin exponer. |
| Reutilizable | Todo el backend sin cambios de contrato. En la web, `calcularTotal` o una función equivalente en centavos para la vista previa. |
| Modificaciones | `POST /api/pedidos` agrega el límite por origen de conexión (`429`) y la validación de `Origin` (`403`); cuerpo y respuesta sin cambios. |
| Interfaz implementada | Carrito en la web (agregar, quitar y cambiar cantidades, una cooperativa por carrito), subtotales y total de vista previa, formulario del comprador con validación, confirmación con la respuesta del servidor y manejo de `409 INSUFFICIENT_STOCK` y de los `422`. |
| Criterios de aceptación | El carrito no admite productos de dos cooperativas; la vista previa coincide con el total del servidor en los casos de prueba; el pedido creado muestra el total devuelto por el servidor; los errores de stock, de disponibilidad y de límite de peticiones se informan sin perder el carrito. |
| Casos de prueba | Lógica del carrito con Vitest (cantidades 0, negativas, no enteras, cambio de cooperativa); equivalencia del cálculo con los ejemplos de R4 y R5; recorrido de API de anónimo a pedido creado. |
| Dependencias | RF2 (catálogo público y `GET /api/cooperativas`). No requiere RF1. |

#### RF4 — Consulta de pedidos

| Aspecto | Detalle |
|---|---|
| Implementado | Listado privado con estado y paginación, índice y detalle propio con comprador. |
| Reutilizable | Service, mapper, schemas de id y repositorio (`buscarPorId`, lectura de líneas); paginación del catálogo como modelo. |
| Modificaciones | Ruta privada; `buscarPorId` recibe la cooperativa y filtra en SQL; datos del comprador solo en el detalle para la dueña (D-05, aprobada). Cambio incompatible del contrato. |
| Interfaz implementada | Pantallas de listado y detalle. |
| Criterios de aceptación | La cooperativa ve solo sus pedidos, filtra por estado y pagina; un pedido ajeno responde `404`; el listado no incluye datos del comprador; sin sesión, `401`. |
| Casos de prueba | Matriz de acceso cruzado con dos cooperativas; filtros y límites de paginación; estado inválido en la query; orden estable. |
| Dependencias | RF1; RF3 para tener pedidos que listar. |

#### RF5 — Gestión de estados

| Aspecto | Detalle |
|---|---|
| Implementado | `PATCH /api/pedidos/:id/estado` con las transiciones de R9, control concurrente y reposición de stock al cancelar en la misma transacción. |
| Reutilizable | Todo: `puedeTransicionar`, `actualizarEstado`, `cancelar` y sus pruebas. |
| Modificaciones | Ruta privada; `actualizarEstado` y `cancelar` filtran por cooperativa en el `UPDATE`. |
| Interfaz implementada | Acciones de confirmar, entregar y cancelar en el detalle del pedido en la web, solo las permitidas por el estado actual. |
| Criterios de aceptación | Solo la cooperativa dueña cambia el estado; un pedido ajeno responde `404` y no cambia ni su estado ni el stock; cancelar repone el stock una sola vez; transiciones inválidas, `409`. |
| Casos de prueba | Acceso cruzado sobre `PATCH`; reposición de stock solo en la cooperativa dueña; el `409` por cambio concurrente (D5, cubierto en RF5). |
| Dependencias | RF1 y RF4 (la web llega al detalle desde el listado). |

### 5.4 Actores y permisos

Comprador anónimo (catálogo y creación de pedidos, sin seguimiento posterior: D-06, aprobada), usuario de cooperativa (solo productos y pedidos propios), cooperativas y usuarios cargados por seed, sin administrador global ni registro público. La matriz completa por operación está en `docs/mvp/diseno-autenticacion.md`, sección 2.

## 6. Etapas de implementación

| Etapa | Objetivo | Depende de | Estado |
|---|---|---|---|
| 0 | Alcance funcional (RF1–RF5) y diseño de autenticación | — | Completada: RF acordados y diseño aprobado el 2026-12-14, con D-01 a D-17 cerradas |
| 1 | Entorno local, CI en `main`, plan y medición de impacto | — | Completada en local (`379d86e`, `8c40289`, `e1fd3ce`); verificación remota pendiente |
| 2 | RF1: autenticación de cooperativas (backend) | 0 | Verificada en el PR en 9262754 |
| 3 | RF4 y RF5: aislamiento y listado de pedidos (backend) | 2 | Verificada en el PR en 9262754 |
| 4 | RF2: gestión de productos y cooperativas públicas (backend) | 2 | Verificada en el PR en 9262754 |
| 5 | Web: base, catálogo, carrito y creación de pedidos (RF2 público y RF3) | 4 (solo `GET /api/cooperativas`) | Verificada localmente |
| 6 | Web: sesión, pedidos y productos de la cooperativa (RF1, RF2, RF4 y RF5) | 2, 3, 4, 5 | Verificada localmente |
| 7 | Recorridos funcionales, documentación técnica y de IA | Continuo | Recorridos verificados localmente |
| 8 | Cierre: clon limpio, secretos, versión y enlaces de entrega | Todas | Cierre local preparado, publicación pendiente |

Cada etapa actualiza en el mismo cambio `docs/openapi.yaml`, los casos de contrato, README, CHANGELOG y, cuando corresponda, `AGENTS.md` y `docs/implementacion-pedidos.md`. Cada commit deja `npm run check` y `test:integration` en verde.

### Etapa 2: autenticación (RF1)

| # | Commit propuesto | Contenido | Criterio de aceptación |
|---|---|---|---|
| 2.1 | `feat(api): add users, sessions and login attempts tables` | Solo la migración `1796860800002` y la limpieza de las tablas nuevas en `api/tests/support/testDatabase.ts` | Pruebas de integración de las restricciones y de la reversión, sobre la base de pruebas |
| 2.2 | `feat(security): add password hashing and session tokens` | scrypt (`N = 2^17`, `maxmem` de 129 MiB), limitador de concurrencia (2 simultáneas, cola de 8), tokens, hash del token y parser de cookies | Pruebas unitarias en verde, incluida una con los parámetros reales, también en el CI (D-09) |
| 2.3 | `feat(security): reject requests from unknown origins` | `origenPermitido` con las reglas exactas de D-11 (incluido el rechazo de `Origin` duplicado) y `ORIGENES_PERMITIDOS` validada al arrancar, después de `hostPermitido` | Pruebas de seguridad y HTTP de cada regla y de la precedencia `421` → `403` |
| 2.4 | `feat(security): add HTTP rate limiting` | Limitador en memoria por `req.socket.remoteAddress`, con tamaño máximo y limpieza de vencidos, `TOO_MANY_REQUESTS` y `Retry-After`; aplicado a `POST /api/pedidos` y con la instancia de sesión creada para 2.5 | Pruebas unitarias y de seguridad (cabeceras de IP ignoradas) |
| 2.5 | `feat(auth): implement cooperative user authentication` | Migración `1796860800003` (`intentos_login.ciclo`, autorizada en RF1.5), módulo `auth`, repositorio PostgreSQL, `POST`, `GET` y `DELETE /api/auth/sesion`, `cargarSesion`, `requireSesion`, cookie con `Secure` según D-04, bloqueo por correo, límite por origen configurable (D-08), `SERVICE_BUSY` con `Retry-After: 1`, usuarios del seed con `SEED_USUARIOS_CLAVE` sin sobrescribir contraseñas existentes, una única instancia del limitador de scrypt, validación Zod de la contraseña con el criterio de `claves.ts`, OpenAPI, `.env.example`, README, `CHANGELOG.md` y reglas nuevas en `AGENTS.md` | Criterios de RF1 sobre la API; seed repetido sin cambios |

#### Avance del paso 2.1 (RF1.1)

Implementado el 2026-12-14, aprobado en revisión humana con un ajuste y versionado en `4501ca7`.

* Archivos: `api/migrations/1796860800002_usuarios_sesiones.sql` (nuevo), `api/tests/integration/autenticacion.migracion.integration.test.ts` (nuevo), `api/tests/support/testDatabase.ts` y `CHANGELOG.md`.
* Criterios verificados sobre `feria_andina_test`:
  - [x] Las tres tablas con las columnas, tipos, restricciones, claves foráneas e índices de `docs/mvp/diseno-autenticacion.md`, sección 4.
  - [x] Correo único, en minúsculas y de 3 a 254 caracteres; cooperativa obligatoria y existente; varios usuarios por cooperativa.
  - [x] Hash de token único y de 32 bytes; expiración posterior a la creación; intentos fallidos no negativos; correo de `intentos_login` en minúsculas y de 3 a 254 caracteres.
  - [x] `ON DELETE RESTRICT` de cooperativas a usuarios y `ON DELETE CASCADE` de usuarios a sesiones.
  - [x] Migración reversible (UP, DOWN y UP) en un esquema aislado que se borra al terminar.
  - [x] `npm run check` y `npm run test:integration --workspace api` en verde (113 de integración, 17 nuevas); base de desarrollo sin cambios.
* Revisión humana: aprobada con un ajuste, el `CHECK` de longitud del correo en `intentos_login`, aplicado en la migración antes de versionarla. La base de pruebas se adaptó revirtiendo la migración con `node-pg-migrate` (sin editar `pgmigrations` a mano) y volviéndola a aplicar con las pruebas.
* Pendiente: ejecución en el CI y aplicar `db:migrate` a la base de desarrollo (a cargo del usuario).

#### Avance del paso 2.2 (RF1.2)

Implementado el 2026-12-14, aprobado en revisión humana con un ajuste y versionado en `ee803ae`.

* Archivos nuevos en `api/src/shared/security/`: `claves.ts` (scrypt), `limitadorConcurrencia.ts`, `tokenSesion.ts` y `cookieSesion.ts`. Modificados: `AppError.ts` y `errorStatus.ts` (`SERVICE_BUSY`, `503`).
* Pruebas nuevas en `api/tests/unit/security/`: 46, incluida una con los parámetros reales de scrypt que corre en `npm test` y en el job `Verificar`. Helper nuevo `api/tests/support/nodeEnv.ts` para fijar y restaurar `NODE_ENV`.
* Criterios verificados en local:
  - [x] scrypt con `N = 2^17`, `r = 8`, `p = 1` y `maxmem` de 129 MiB: hash y verificación correctos (entre 318 y 490 ms por operación en las ejecuciones locales; 330 a 471 ms después del ajuste).
  - [x] Contraseñas de 12 a 128 caracteres, sin recortar ni normalizar; sal aleatoria por hash; comparación con `timingSafeEqual`.
  - [x] Hash almacenado validado (prefijo exacto, longitudes y base64url canónico) antes de ejecutar scrypt; los parámetros reducidos de pruebas solo se admiten con `NODE_ENV` exactamente `test` (sin definir también se rechaza).
  - [x] Verificación contra un hash ficticio para correos inexistentes.
  - [x] Como máximo 2 operaciones simultáneas y 8 en cola, `SERVICE_BUSY` al superarlo y liberación del lugar ante fallos; dos servicios con el mismo limitador comparten el límite.
  - [x] Tokens de 32 bytes en base64url canónico y hash SHA-256 de 32 bytes.
  - [x] Lectura del token desde `Cookie` con rechazo de ausente, vacío, inválido y duplicado.
  - [x] `npm run check`, `npm run test:integration --workspace api`, `npm audit` y `git diff --check` en verde.
* Revisión humana: aprobada con un ajuste, los parámetros reducidos de scrypt solo con `NODE_ENV=test`. Confirmó pasar a 2.5 el seed de usuarios, `Retry-After: 1` y la validación Zod de la contraseña con el criterio de `claves.ts`.
* Pendiente: evidencia de la prueba de scrypt en el CI (D-09).

#### Avance del paso 2.3 (RF1.3)

Implementado el 2026-12-14 y versionado en `58b3fae`.

* Archivos nuevos: `api/src/shared/middlewares/origenPermitido.ts`, `api/tests/security/origenPermitido.test.ts` y `api/tests/unit/config/origenesPermitidos.test.ts`. Modificados: `config.ts` (`ORIGENES_PERMITIDOS`), `app.ts` (dependencia `origenesPermitidos` y registro del middleware), `server.ts`, `AppError.ts` y `errorStatus.ts` (`ORIGIN_NOT_ALLOWED`, `403`), `docs/openapi.yaml`, la prueba de contrato, las pruebas existentes que crean la aplicación (solo para pasar la lista predeterminada), `api/.env.example`, README, `AGENTS.md` y `CHANGELOG.md`.
* Criterios verificados en local:
  - [x] `ORIGENES_PERMITIDOS` opcional, con la lista predeterminada del diseño; cada entrada debe cumplir `new URL(entrada).origin === entrada`, con esquema `http` o `https`, sin comodines, `null`, vacías ni repetidas. Sin normalizar: una entrada inválida impide arrancar y el mensaje da la posición, no el valor.
  - [x] `GET`, `HEAD` y `OPTIONS` exentos; cualquier otro método, incluido uno no estándar, se evalúa.
  - [x] `Origin` repetido (leído de `rawHeaders`), vacío, `null`, con varios valores o distinto carácter por carácter: `403 ORIGIN_NOT_ALLOWED`.
  - [x] Sin `Origin`: se acepta sin `Sec-Fetch-Site` o con `same-origin` o `none`; se rechaza con `cross-site`, `same-site` u otro valor, vacío o repetido.
  - [x] Sin `Referer`, `X-Forwarded-*` ni CORS.
  - [x] Precedencia `421` → `403` → `415`, `413` y `400`; el rechazo no llega al controlador ni a la persistencia y no se registra.
  - [x] OpenAPI con `403` en `POST /api/pedidos` y `PATCH /api/pedidos/{id}/estado` y casos de contrato.
  - [x] `npm run check`, `npm run test:integration --workspace api`, `npm audit` y `git diff --check` en verde.
* Pendiente: ejecución en el CI.

#### Avance del paso 2.4 (RF1.4)

Implementado el 2026-12-14 y versionado en `6ed0368`. Antes de implementar, el usuario definió lo que el diseño no fijaba: topes de 1 a 100 peticiones y de 1 a 60 minutos, las variables `LIMITE_*_CAPACIDAD` (1 a 10 000, predeterminado 10 000) y crear ya la instancia de sesión (ver `docs/mvp/diseno-autenticacion.md`, historial).

* Archivos nuevos: `api/src/shared/security/limitadorPeticiones.ts`, `api/src/shared/middlewares/limitePeticiones.ts`, `api/tests/support/limitadores.ts`, `api/tests/unit/config/limitesPeticiones.test.ts`, `api/tests/unit/security/limitadorPeticiones.test.ts` y `api/tests/security/limitePeticiones.test.ts`.
* Modificados: `config.ts` (`LIMITE_SESION_*`, `LIMITE_PEDIDOS_*`), `server.ts` (una instancia por ruta), `app.ts` (dependencia `limitadores`), `pedidos.routes.ts` (límite antes de `requireJson` en `POST /api/pedidos`), `AppError.ts` y `errorStatus.ts` (`TOO_MANY_REQUESTS`, `429`), `docs/openapi.yaml`, la prueba de contrato, las pruebas que crean la aplicación (solo para pasar limitadores nuevos con los valores predeterminados), `api/.env.example`, README, `AGENTS.md`, `CHANGELOG.md` y el diseño.
* Criterios verificados en local:
  - [x] Seis variables validadas al arrancar como enteros decimales en rango; mínimos, máximos, predeterminados y valores inválidos probados.
  - [x] Ventana fija por clave, renovación en el borde exacto, `Retry-After` redondeado hacia arriba y contadores e instancias independientes.
  - [x] Como máximo la capacidad configurada; barrido de vencidas como máximo una vez por minuto y siempre que está lleno; expulsión de la clave más antigua; sin temporizadores.
  - [x] Clave solo por `req.socket.remoteAddress` (`::ffff:` normalizado, `desconocido` si falta); las cabeceras de IP no cambian la clave.
  - [x] Orden `421` → `403` → `429` → `415`, `413` y `400`; los rechazos por `Host` u `Origin` no consumen el límite; `GET`, `HEAD`, `OPTIONS` y `PATCH` tampoco.
  - [x] Un `429` no llega al controlador ni crea pedidos ni cambia el stock en PostgreSQL.
  - [x] OpenAPI con `429`, `Retry-After` y casos de contrato.
  - [x] `npm run check`, `npm run test:integration --workspace api`, `npm audit` y `git diff --check` en verde.
* El resultado del CI de ese commit no se verificó desde este entorno.

#### Avance del paso 2.5 (RF1.5)

Implementado el 2026-12-14. El commit `0e378c8` incluye solo los archivos de RF1.5 que ya estaban versionados: `api/src/app.ts` importa `./modules/auth/`, pero ese módulo, la migración `1796860800003`, el repositorio, el seed de usuarios, las pruebas nuevas y la documentación quedaron fuera de ese corte, así que ese commit no compila por sí solo. Antes de implementar, el usuario aprobó las reglas de reserva previa, ciclos, devolución y éxito tardío, y autorizó la migración `1796860800003` (ver `docs/mvp/diseno-autenticacion.md`, historial).

* Archivos nuevos: `api/migrations/1796860800003_intentos_login_ciclo.sql`; `api/src/modules/auth/` (`auth.model.ts`, `auth.schemas.ts`, `auth.repository.ts`, `auth.service.ts`, `auth.controller.ts`, `auth.routes.ts`, `auth.cookie.ts` y `sesion.middleware.ts`); `api/src/infrastructure/persistence/postgres/auth.postgres.repository.ts`; `api/src/infrastructure/seeds/usuarios.seed.ts`; `api/tests/support/autenticacion.ts`; pruebas en `tests/unit/auth/`, `tests/unit/config/` (`sesionCookie`, `seedUsuarios`), `tests/security/autenticacion.test.ts` y `tests/integration/` (`autenticacion`, `intentosLoginCiclo.migracion`, `usuariosSeed`).
* Modificados: `app.ts`, `server.ts`, `config.ts` (`SESION_COOKIE_SEGURA`), `AppError.ts`, `errorStatus.ts` y `errorHandler.ts` (`AUTHENTICATION_REQUIRED`, `INVALID_CREDENTIALS`, `Retry-After`), `validation.ts` (mensajes controlados nuevos), `dev.seed.ts`, las pruebas que crean la aplicación (dependencias de autenticación inertes), la prueba de la migración `1796860800002` (la reversión ahora retrocede dos migraciones), la prueba del limitador de sesión (ahora se aplica a `POST /api/auth/sesion`), `docs/openapi.yaml` y su prueba de contrato, `api/.env.example`, README, `AGENTS.md`, `.github/copilot-instructions.md`, `CHANGELOG.md`, `docs/impacto.md` y el diseño.
* Criterios verificados en local:
  - [x] `POST`, `GET`, `HEAD`, `DELETE` y `OPTIONS /api/auth/sesion` con el contrato del diseño, `Cache-Control: no-store` y la cookie de D-04.
  - [x] Bloqueo por correo con reserva previa: 10 intentos simultáneos producen 5 reservas, 5 rechazos y 5 derivaciones de scrypt; vencimiento exacto, ciclos, devoluciones y éxitos tardíos con intercalados fijados por la prueba sobre PostgreSQL.
  - [x] Sesiones: solo el SHA-256 en la base, 8 horas absolutas, cierre, reutilización tras el cierre, usuario desactivado, sesiones vencidas e independientes.
  - [x] Seed de usuarios: creación, repetición sin duplicados ni cambios de contraseña, variable ausente e inválida.
  - [x] OpenAPI con los tres endpoints y un caso de contrato por estado documentado.
  - [x] Las 436 pruebas anteriores siguen pasando (tres se ajustaron al nuevo comportamiento).
  - [x] Tras la revisión final: 573 pruebas (web 12, API 366 e integración 195), 19 más que en la primera entrega de RF1.5.
  - [x] `npm run check`, `npm run test:integration --workspace api`, `npm audit` y `git diff --check` en verde.
* Verificación manual (informada por el usuario): migración `1796860800003` y seed aplicados en la base de desarrollo; endpoints de autenticación probados a mano con resultado correcto.
* Revisión final (2026-12-14): tres problemas encontrados y corregidos con autorización del usuario, con pruebas de regresión escritas antes (RED) y verificadas después (GREEN). Detalle en `docs/mvp/revision-independiente-rf1.md`:
  1. Usuario desactivado, eliminado o con la contraseña cambiada durante scrypt: ahora `401 INVALID_CREDENTIALS` sin sesión, sin reinicio, sin revocar la sesión previa y sin cookie (antes `201`, o `500` si se eliminaba).
  2. `Cache-Control: no-store` también en los `403` y `421` del segmento `/api/auth` (antes solo en las respuestas del router).
  3. Una devolución con el bloqueo ya vencido no toca la fila (antes borraba la marca de vencimiento y el intento siguiente volvía a bloquear).
  Sin hallazgos: la cookie previa, la atomicidad del reinicio y la sesión, y la devolución única por petición. Además se corrigió una prueba de intercalado que dependía del orden de llegada de las verificaciones.
* El commit `40c0695` incorporó los archivos nuevos de la API y las pruebas de T-08. La verificación de T-08 incluye además el parser corregido y la documentación del árbol local.
* Revisión independiente de Codex sobre `6ed0368`: contrastada en `docs/mvp/revision-independiente-rf1.md`; FA-01 se corrigió en T-08. La transacción final del inicio de sesión también revalida el correo. Se añadieron pruebas de dos éxitos concurrentes, renovación entre usuarios y fallo de la transacción sin emisión de cookie.
* Pendiente: revisión humana, versionar el parser y los demás cambios locales, y verificar el CI. `gen_random_uuid()` sin extensiones requiere PostgreSQL 13 o posterior; se probó solo en local, con PostgreSQL 16.16 (el CI usa la 18).
* Las rutas de pedidos y productos siguen sin exigir sesión: se protegen en las etapas 3 y 4.

### Etapa 3: pedidos de la cooperativa (RF4 y RF5)

**Avance de las etapas 3 y 4.** El backend se implementó en el orden RF2, RF3, RF4 y RF5. La numeración de migraciones conserva el diseño aprobado. El índice 0004 se suma al índice anterior y 0005 inicializa la versión en 1. Las pruebas verifican aislamiento entre dos cooperativas, D-02, edición concurrente con pedidos, snapshots, reposición única y reversibilidad en un esquema de pruebas. El contrato de integración para la web está en [OpenAPI](openapi.yaml). Ver [bitácora](bitacora.md) y [mediciones](impacto.md). Las tablas de commits son propuestas históricas.


| # | Commit propuesto | Contenido | Criterio de aceptación |
|---|---|---|---|
| 3.1 | `feat(api)!: scope order detail and status changes to the owner cooperative` | Rutas privadas, filtro por cooperativa en el repositorio, pruebas existentes autenticadas, pie `BREAKING CHANGE:` | Matriz de acceso cruzado de detalle y estado |
| 3.2 | `feat(api): list orders of the authenticated cooperative` | `GET /api/pedidos`, índice, OpenAPI y contrato | Criterios de RF4 |
| 3.3 | `feat(api): show buyer details to the owner cooperative` | `comprador` en `GET /api/pedidos/:id` (D-05, aprobada) y registro en `docs/implementacion-pedidos.md` | El comprador aparece solo en el detalle propio |
| 3.4 | Cubierto por el paso 2.4 (`6ed0368`) | Límite por origen de conexión en `POST /api/pedidos`, 20 cada 15 minutos, configurable (D-15). Ya implementado: en esta etapa solo se verifica que siga vigente con las rutas privadas | `429` al superarlo, sin crear el pedido ni descontar stock |

### Etapa 4: productos (RF2)

| # | Commit propuesto | Contenido | Criterio de aceptación |
|---|---|---|---|
| 4.1 | `feat(api): list active cooperatives` | `GET /api/cooperativas` | Solo activas, sin datos internos |
| 4.2 | `feat(api): add product versions for optimistic locking` | Migración `1796860800005` (`productos.version`); los `UPDATE` de stock de pedidos incrementan la versión | Pruebas existentes de pedidos en verde; versión incrementada al crear y cancelar |
| 4.3 | `feat(api): let cooperatives list and create their products` | `GET` y `POST /api/cooperativa/productos` | Criterios de RF2 sobre creación y listado propio |
| 4.4 | `feat(api): let cooperatives edit and deactivate their products` | `PATCH /api/cooperativa/productos/:id` con `version` obligatoria y `409 PRODUCT_VERSION_CONFLICT` | Criterios de RF2 sobre edición, desactivación y concurrencia |

### Etapa 5: web pública (RF2 y RF3)

**Resultado de etapas 5 y 6 sobre eb5c075.** Se completaron ambas interfaces. La propuesta original de dependencias y commits figura debajo. Se usaron fragmentos nativos, Vitest y Playwright con Chrome instalado. Ver la bitácora para la revisión D-16 y las diferencias con el plan.

| # | Commit propuesto | Contenido | Criterio de aceptación |
|---|---|---|---|
| 5.0 | `build(web): add React Router, Testing Library and Playwright` | Solo después de la revisión previa de D-16 (versiones, licencias, `npm audit`, tamaño, navegadores de Playwright e impacto en el CI); un commit por dependencia si se prefiere | `npm ci`, `npm run check` y `npm audit` en verde |
| 5.1 | `feat(web): add API client, dev proxy and responsive layout` | Proxy de Vite, cliente HTTP con manejo de errores `{ code, message }`, rutas con React Router, estilos adaptables | La web consume la API local sin CORS |
| 5.2 | `feat(web): add public catalog with cooperative filter` | Catálogo con filtro, paginación y estados de carga, error y vacío | RF2 público en 360 px y escritorio |
| 5.3 | `feat(web): add cart and order checkout` | Carrito, vista previa, formulario del comprador, confirmación | Criterios de RF3 |

### Etapa 6: web de la cooperativa (RF1, RF2, RF4 y RF5)

| # | Commit propuesto | Contenido | Criterio de aceptación |
|---|---|---|---|
| 6.1 | `feat(web): add cooperative login and session handling` | Inicio y cierre de sesión, consulta de la sesión al iniciar, redirección ante `401` | Criterios de RF1 en el navegador |
| 6.2 | `feat(web): add order list, detail and status actions` | Listado con filtro y paginación, detalle y acciones permitidas | Criterios de RF4 y RF5 |
| 6.3 | `feat(web): add product management` | Listado propio, alta, edición y desactivación; recarga ante `409 PRODUCT_VERSION_CONFLICT` | Criterios de RF2 |

### Etapa 7: recorridos y documentación

* `test(api): add end-to-end order journeys`: recorridos de API de la sección 7.
* `test(web): add browser journeys with Playwright`: recorridos en Chromium a 360, 768 y 1440 px, incluidos en la propuesta de CI 0.2.0.
* `docs: ...`: OpenAPI, README, `docs/implementacion-pedidos.md`, `docs/bitacora.md`, `docs/impacto.md` y `docs/cheatsheet.md`.

### Etapa 8: cierre

Estado actual en la sección 10. Se conserva el plan de publicación original a continuación.

* Checklist de la sección 10 completo y README verificado desde un clon limpio local con cambios de la candidata y base de prueba aislada.
* Preparar la versión `0.2.0` (D-14, aprobada): un único cambio de versión en la raíz, `web/`, `api/` y `docs/openapi.yaml`, y `[Unreleased]` pasa a `[0.2.0]` con fecha. Ejecutar `npm version`, crear el tag y publicar requieren autorización explícita en ese momento.

## 7. Estrategia de pruebas

Tras QA-02 pasaron 8 pruebas web, 47 unitarias de API, 6 HTTP, 42 de seguridad y 97 de integración con contrato. Los tres recorridos E2E se cuentan aparte. Las matrices históricas describen el alcance en cada etapa. El [registro de QA-02](bitacora.md#qa-02) detalla las comprobaciones retiradas.

| Tipo | Dónde | Qué cubre | Requiere PostgreSQL |
|---|---|---|---|
| Unitarias | `api/tests/unit/<módulo>/` | Reglas de negocio, cálculo, schemas, hash de contraseñas, limitadores, tokens, cookies y services con casos borde | No |
| HTTP | `api/tests/http/` | `createApp` con dobles: `401` en rutas privadas, paginación, campos públicos y errores del catálogo | No |
| Seguridad | `api/tests/security/` | `hostPermitido`, casos de `origenPermitido`, límites por conexión, cookies y ausencia de secretos y datos personales en respuestas y registros | No |
| Integración | `api/tests/integration/` | Endpoints sobre `feria_andina_test`, transacciones, concurrencia y matriz de acceso cruzado con dos cooperativas | Sí |
| Contrato | `api/tests/integration/openapi.integration.test.ts` | Éxito por operación, errores seleccionados, coincidencia de rutas, esquemas y ejemplos | Sí |
| Recorridos de API | `api/tests/integration/` | Anónimo crea un pedido; la cooperativa lo lista, confirma y entrega; cancelación con reposición de stock | Sí |
| Web | `web/src/**/*.test.ts(x)` | Lógica del carrito, cálculo de la vista previa y cliente HTTP (Vitest); componentes en los recorridos de navegador | No |
| Navegador | Playwright en `web/e2e.ts` | Recorridos a 360, 768 y 1440 px | Sí |
| Manual | Pendiente de evidencia humana | Cada RF en el navegador, en 360 px y en escritorio | Sí |

Reglas:

* Las pruebas de integración usan solo `TEST_DATABASE_URL`, y `tests/support/testDatabase.ts` verifica con `current_database()` que la base sea `feria_andina_test`.
* Datos y credenciales ficticios, sin servicios externos; cerrar recursos abiertos.
* Cada endpoint nuevo o modificado: actualizar `docs/openapi.yaml` y agregar sus casos de contrato.
* Cada ruta privada: casos sin sesión y con la sesión de otra cooperativa.
* Detalle de los casos por RF en la sección 5.3 y en `docs/mvp/diseno-autenticacion.md`, sección 7.
* D5 se verifica con cambios de estado incompatibles en PostgreSQL y traducción del conflicto en el servicio. Los recorridos cubren la interfaz con Chromium de Playwright después de integración.

## 8. Criterios de aceptación generales

* `npm run check` y `npm run test:integration --workspace api` en verde antes de abrir cada Pull Request.
* El job `Verificar` en verde en el Pull Request y después del merge en `main`.
* OpenAPI, README, CHANGELOG y AGENTS.md consistentes con el cambio.
* Conventional Commits; un cambio lógico por commit; los cambios incompatibles con `!` y `BREAKING CHANGE:`.
* Cada tarea relevante registrada en `docs/impacto.md` y sus decisiones en la bitácora.

## 9. Riesgos y decisiones pendientes

### Bloqueantes para la entrega remota

* Activar la regla obligatoria en main, verificar el último SHA del PR y obtener la ejecución posterior al merge. La fecha límite externa no está documentada.

### Decisiones pendientes

| Tema | Estado |
|---|---|
| D-01 a D-17 | Cerradas el 2026-12-14; ver `docs/mvp/diseno-autenticacion.md`, sección 8 |
| Verificación de los parámetros de scrypt en el CI (D-09) | La prueba de producción se incluye en npm test, aprobado en la ejecución 49472244913 |
| Revisión previa de React Router, Testing Library y Playwright (D-16) | Playwright revisado e instalado. Router y Testing Library omitidos por alcance |
| Ejecución del cambio a `0.2.0` (D-14) | Versión preparada localmente. Tag y publicación manuales pendientes |
| Revisión humana cruzada | Requiere otro integrante con permisos de aprobación |
| `docs/referencias-arquitectura.md` | [Mapa de componentes y límites](referencias-arquitectura.md) completado |

### Riesgos

* Los RF son un alcance acordado, no el enunciado oficial: si este aparece, puede haber diferencias.
* El cambio incompatible de `GET` y `PATCH` de pedidos obliga a adaptar pruebas existentes y a versionar.
* El `POST /api/pedidos` público permite crear pedidos para agotar stock: el límite por origen de conexión lo reduce, pero en local es global y no frena a un atacante con muchas direcciones (D-15, riesgo residual aceptado).
* Detrás de un proxy inverso, el límite por IP vería solo la dirección del proxy; no se confía en cabeceras de IP y configurar `trust proxy` queda fuera del MVP (`docs/mvp/diseno-autenticacion.md`, sección 3).
* scrypt con `N = 2^17` usa unos 128 MiB y 330 ms por operación (medido en local); el límite de concurrencia acota la memoria, pero el tiempo en el runner de CI no está medido.
* Las mediciones de impacto solo son válidas si se registran durante cada tarea.
* La protección de `main` se configura fuera del repositorio y necesita evidencia propia.
* No se dispone de evidencia de aprobación cruzada del último SHA. No atribuir contribuciones ni revisiones sin registro.
* El CI solo prueba Node.js 22.x.

## 10. Checklist de entrega final

- [x] RF1–RF5 definidos en este plan, como alcance acordado por el usuario (sección 5).
- [x] Diseño de autenticación aprobado (`docs/mvp/diseno-autenticacion.md`): D-01 a D-17 cerradas el 2026-12-14.
- [x] RF1–RF5 funcionando de punta a punta.
- [x] Aislamiento entre cooperativas probado en integración.
- [x] Interfaz verificada en Chromium con ventanas de 360, 768 y 1440 px.
- [x] Pruebas de reglas de negocio con casos borde.
- [x] Pruebas de integración de los endpoints principales.
- [ ] Job `Verificar` en verde en `main`, con enlace a la última ejecución.
- [ ] Protección de `main` con `Verificar` obligatorio, con evidencia.
- [x] README verificado desde un clon limpio local con cambios de la candidata y base de prueba aislada.
- [x] `docs/openapi.yaml` consistente con la implementación.
- [x] `docs/plan.md` actualizado.
- [x] `docs/bitacora.md` con decisiones, propuestas aceptadas y descartadas, justificación y verificación.
- [x] `docs/impacto.md` con al menos cinco tareas medidas y la conclusión.
- [x] Skills con nombre, descripción y evidencia de uso real.
- [x] `docs/cheatsheet.md` de una página.
- [x] Inventario y búsqueda por patrones sin secretos reales detectados ni `.env` versionados.
- [x] `CHANGELOG.md` actualizado.
- [ ] Verificar el nuevo SHA del PR con los recorridos E2E en GitHub Actions.
- [ ] Obtener aprobación humana, integrar y publicar v0.2.0 desde el SHA verificado en main.

### Procedimiento manual y evidencias

1. En [Settings → Branches](https://github.com/Alkemy-Session2/Feria/settings/branches), crear una regla clásica para `main`. Activar **Require a pull request before merging**, **Require status checks to pass before merging**, **Require branches to be up to date before merging** y **Do not allow bypassing the above settings**. Seleccionar el check **Verificar** de GitHub Actions, guardar y comprobar que aparece como requerido. No habilitar borrados ni pushes forzados.
2. Solicitar revisión independiente del [PR #2](https://github.com/Alkemy-Session2/Feria/pull/2). Si se dispone de otro revisor habilitado, exigir una aprobación en la regla. El autor no puede aprobar su propio PR. Guardar la URL de la revisión y una captura de la regla.
3. Tras subir los cambios, esperar el check del último SHA. Si la rama se actualiza, volver a comprobarlo. Tras aprobación y merge, abrir [CI en main](https://github.com/Alkemy-Session2/Feria/actions/workflows/ci.yml?query=branch%3Amain), comparar el SHA y guardar el enlace directo a la ejecución exitosa, no solo el filtro.
4. En [Releases](https://github.com/Alkemy-Session2/Feria/releases/new), crear el tag `v0.2.0` apuntando al commit verificado. Si main avanzó, no etiquetar automáticamente su punta. Usar las notas del [CHANGELOG](../CHANGELOG.md), incluir migraciones, cambios incompatibles y evidencia del CI. Revisar antes de publicar y guardar el enlace de la release.
