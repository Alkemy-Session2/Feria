# Plan del MVP – Feria Andina

Plan de trabajo para la entrega final del MVP. Parte del diagnóstico de `docs/diagnostico-mvp.md` (2026-12-13, commit `7c2878b`) y se actualiza al cerrar cada etapa.

Convenciones de este documento:

* **Pendiente de definición**: depende del enunciado oficial o de una decisión del equipo que todavía no se tomó. No se implementa hasta que se defina.
* **Propuesta**: alternativa técnica sugerida, no aprobada.

## 1. Objetivo del proyecto

Feria Andina permite gestionar pedidos de productos de cooperativas: catálogo, creación de pedidos con control de stock y seguimiento de su estado. La entrega final debe presentar un MVP funcional de punta a punta, con calidad automatizada, uso de IA documentado y una biblioteca de prompts reutilizable.

## 2. Estado actual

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

## 5. Matriz de requerimientos funcionales

**El enunciado oficial de RF1 a RF5 no está en el repositorio. Todos quedan pendientes de definición.** No se asignan funcionalidades, actores ni permisos hasta contar con él.

| RF | Requerimiento original | Criterios de aceptación | Backend | Frontend | Pruebas | Estado |
|---|---|---|---|---|---|---|
| RF1 | Pendiente de definición | Pendiente | Pendiente | Pendiente | Pendiente | Pendiente de definición |
| RF2 | Pendiente de definición | Pendiente | Pendiente | Pendiente | Pendiente | Pendiente de definición |
| RF3 | Pendiente de definición | Pendiente | Pendiente | Pendiente | Pendiente | Pendiente de definición |
| RF4 | Pendiente de definición | Pendiente | Pendiente | Pendiente | Pendiente | Pendiente de definición |
| RF5 | Pendiente de definición | Pendiente | Pendiente | Pendiente | Pendiente | Pendiente de definición |

Capacidades ya implementadas, para mapearlas cuando llegue el enunciado:

| Capacidad | Backend | Frontend | Pruebas |
|---|---|---|---|
| Catálogo con filtro por cooperativa y paginación | Sí | No | Unitarias, HTTP e integración |
| Creación de pedidos de una cooperativa con control de stock | Sí | No | Unitarias, integración y concurrencia |
| Consulta de un pedido por id | Sí | No | Sí |
| Cambio de estado con reposición de stock al cancelar | Sí | No | Sí |
| Listado de pedidos | No | No | — |
| Gestión de productos y stock | No | No | — |
| Autenticación y aislamiento por cooperativa | No | No | — |

## 6. Etapas de implementación

| Etapa | Objetivo | Depende de | Estado |
|---|---|---|---|
| 0 | Obtener el enunciado de RF1–RF5 y tomar las decisiones pendientes (sección 9) | — | Pendiente |
| 1 | Entorno local, CI en `main`, plan y medición de impacto | — | En curso |
| 2 | Autenticación de cooperativas | 0 | Pendiente |
| 3 | Aislamiento de pedidos por cooperativa y listado | 2 | Pendiente |
| 4 | Gestión de productos y stock, solo si un RF lo exige | 0, 2 | Pendiente |
| 5 | Frontend del MVP | 0, 2, 3 | Pendiente |
| 6 | OpenAPI, README, CHANGELOG y AGENTS.md (en cada etapa) | Cada etapa | Continuo |
| 7 | Documentación de IA: `bitacora.md`, `impacto.md`, `cheatsheet.md`, evidencia de skills | 1 | Continuo |
| 8 | Cierre: clon limpio, secretos, versión y enlaces de entrega | Todas | Pendiente |

Las etapas 2 a 5 describen trabajo técnico probable según la rúbrica. Su alcance concreto (endpoints, pantallas, actores y permisos) se fija cuando se cierre la Etapa 0.

### Etapa 0: requisitos y decisiones

* Cambios: completar la sección 5 y las decisiones de la sección 9 en este documento.
* Criterio de aceptación: cada RF tiene su enunciado original, criterios de aceptación y un responsable de verificación.
* Commit propuesto: `docs: define functional requirements in MVP plan`.

### Etapa 1: preparación (esta etapa)

* Cambios: `npm ci` en local, CI en push a `main`, `docs/plan.md`, `docs/impacto.md`.
* Criterios de aceptación:
    * `npm run check` y `npm run test:integration --workspace api` en verde en local;
    * una ejecución exitosa del job `Verificar` con evento `push` en `main`, con enlace;
    * un Pull Request con una prueba fallida no se puede integrar, con evidencia (captura o enlace) después de configurar la protección de `main`.

### Etapa 2: autenticación de cooperativas

* Cambios probables: migraciones de usuarios y sesiones, módulo `auth`, middleware de autenticación registrado después de `hostPermitido`, seed con credenciales ficticias.
* Criterios de aceptación: las rutas privadas responden `401` sin una sesión válida; las contraseñas nunca se guardan ni se registran en texto plano.
* Pendiente de definición: mecanismo de sesión, actores y qué rutas son privadas.

### Etapa 3: aislamiento y listado de pedidos

* Cambios probables: filtrar por la cooperativa autenticada en las consultas del repositorio; listado paginado de pedidos.
* Criterios de aceptación: con dos cooperativas, ninguna puede leer, listar ni modificar los recursos de la otra.
* Riesgo: cambio incompatible del contrato HTTP (`!` y `BREAKING CHANGE:`).

### Etapa 4: gestión de productos y stock

* Solo si un RF lo exige. Mismo criterio de aislamiento que la Etapa 3.

### Etapa 5: frontend

* Cambios probables: cliente HTTP, proxy de Vite hacia la API, pantallas que exijan los RF, estados de carga, error y vacío, diseño adaptable.
* Criterios de aceptación: el recorrido de cada RF se completa en el navegador contra la API real, en 360 px de ancho y en escritorio.

### Etapa 8: cierre

* Criterios de aceptación: checklist de la sección 10 completo.

## 7. Estrategia de pruebas

| Tipo | Dónde | Qué cubre | Requiere PostgreSQL |
|---|---|---|---|
| Unitarias | `api/tests/unit/<módulo>/` | Reglas de negocio, cálculo, schemas y services con casos borde | No |
| HTTP | `api/tests/http/` | `createApp` con dobles: códigos de estado, validación y formato de errores | No |
| Seguridad | `api/tests/security/` | Regresiones de `hostPermitido`; en etapas siguientes, autenticación y acceso cruzado | No |
| Integración | `api/tests/integration/` | Endpoints con Supertest sobre `feria_andina_test`, transacciones, concurrencia y aislamiento | Sí |
| Contrato | `api/tests/integration/openapi.integration.test.ts` | Un caso por cada estado documentado en `docs/openapi.yaml` | Sí |
| Web | `web/src/**/*.test.ts(x)` | Lógica del cliente y componentes | No |

Reglas:

* Las pruebas de integración usan solo `TEST_DATABASE_URL`, y `tests/support/testDatabase.ts` verifica con `current_database()` que la base sea `feria_andina_test`.
* Datos ficticios, sin servicios externos; cerrar recursos abiertos.
* Cada endpoint nuevo o modificado: actualizar `docs/openapi.yaml` y agregar sus casos de contrato.
* Aislamiento entre cooperativas: una matriz de acceso cruzado (leer, listar y modificar recursos ajenos) en integración.
* Pendientes conocidos: el `409` por cambio concurrente de estado (D5) y las pruebas de componentes de la web (requieren una dependencia nueva, a autorizar).

## 8. Criterios de aceptación generales

* `npm run check` y `npm run test:integration --workspace api` en verde antes de abrir cada Pull Request.
* El job `Verificar` en verde en el Pull Request y después del merge en `main`.
* OpenAPI, README, CHANGELOG y AGENTS.md consistentes con el cambio.
* Conventional Commits; un cambio lógico por commit.
* Cada tarea relevante registrada en `docs/impacto.md` y sus decisiones en la bitácora.

## 9. Riesgos y decisiones pendientes

### Bloqueantes

* Enunciado oficial de RF1–RF5.
* Fecha de entrega, para dimensionar el alcance.

### Decisiones pendientes

| Tema | Opciones | Estado |
|---|---|---|
| Actores y permisos | Según el enunciado de los RF | Pendiente de definición |
| Quién crea los pedidos | Comprador sin cuenta o cooperativa autenticada | Pendiente de definición |
| Mecanismo de sesión | Propuesta: token opaco hasheado en la base, en una cookie `HttpOnly` y `SameSite=Strict`, sin dependencias nuevas. Alternativa: token Bearer | Pendiente |
| Acceso a un recurso de otra cooperativa | Propuesta: `404`, para no revelar su existencia. Alternativa: `403` | Pendiente |
| Dependencias de la web | Router y Testing Library con jsdom, o navegación simple sin dependencias | Pendiente |
| Versión | Un cambio incompatible del contrato llevaría a `0.2.0`; requiere autorización | Pendiente |
| Revisión humana cruzada | Requiere otro integrante con permisos de aprobación | Pendiente |
| `docs/referencias-arquitectura.md` | Está vacío: completarlo o eliminarlo | Pendiente |

### Riesgos

* Las mediciones de impacto solo son válidas si se registran durante cada tarea.
* Los cambios de contrato pueden romper los casos de contrato y requieren actualizar OpenAPI en el mismo cambio.
* La protección de `main` se configura fuera del repositorio y necesita evidencia propia.
* El historial muestra un único autor; no hay evidencia de trabajo en equipo ni de revisiones.
* El CI solo prueba Node.js 22.x.

## 10. Checklist de entrega final

- [ ] RF1–RF5 definidos en este plan.
- [ ] RF1–RF5 funcionando de punta a punta.
- [ ] Aislamiento entre cooperativas probado en integración.
- [ ] Interfaz adaptable verificada en móvil y escritorio.
- [ ] Pruebas de reglas de negocio con casos borde.
- [ ] Pruebas de integración de los endpoints principales.
- [ ] Job `Verificar` en verde en `main`, con enlace a la última ejecución.
- [ ] Protección de `main` con `Verificar` obligatorio, con evidencia.
- [ ] README verificado desde un clon limpio.
- [ ] `docs/openapi.yaml` consistente con la implementación.
- [ ] `docs/plan.md` actualizado.
- [ ] `docs/bitacora.md` con decisiones, propuestas aceptadas y descartadas, justificación y verificación.
- [ ] `docs/impacto.md` con al menos cinco tareas medidas y la conclusión.
- [ ] Skills con nombre, descripción y evidencia de uso real.
- [ ] `docs/cheatsheet.md` de una página.
- [ ] Sin secretos ni `.env` versionados.
- [ ] `CHANGELOG.md` actualizado.
