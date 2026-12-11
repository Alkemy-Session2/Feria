# Bitácora del Módulo 5 – Feria Andina

Documentación, integración continua y automatización. Registro de diagnósticos, decisiones humanas y resultados reales de ejecución.

## Paso 1: diagnóstico de documentación

Revisión del README, los `package.json`, `api/.env.example`, la estructura, las migraciones, el seed, los scripts y la API. Solo lectura: no se modificaron archivos.

Hallazgos principales:

* La API implementaba solo tres endpoints, todos de pedidos: `POST /api/pedidos`, `GET /api/pedidos/:id` y `PATCH /api/pedidos/:id/estado`. No existía ningún endpoint de productos ni de cooperativas: `modules/cooperativas/` y `modules/productos/` solo tenían el modelo.
* README:
    * la introducción decía «Configuración inicial» y estaba desactualizada;
    * afirmaba que `src/modules/` agrupaba cooperativas, productos y pedidos;
    * no mencionaba el `421 HOST_NOT_ALLOWED`;
    * los pasos para un clon limpio estaban repartidos en varias secciones;
    * faltaban la referencia de la API, los identificadores del seed y parte de `docs/` en la estructura;
    * no indicaba una versión mínima de PostgreSQL, solo que se verificó con 18.4.
* Faltaban `docs/openapi.yaml`, un pipeline de integración continua, un linter, un validador de OpenAPI y scripts de raíz para la integración y la cobertura.
* Las pruebas de integración necesitan PostgreSQL y fallan, sin saltearse, si falta `TEST_DATABASE_URL`.

### Decisiones humanas

| Tema | Decisión |
|---|---|
| Endpoint de productos | Incorporar `GET /api/productos` para cumplir el requisito de OpenAPI de productos y pedidos. |
| PostgreSQL en CI | Usarlo como servicio de GitHub Actions para las pruebas de integración. |
| Docker | No incorporar Dockerfile ni Docker Compose. |
| OpenAPI | Versión 3.1, con un validador como dependencia de desarrollo. |
| ESLint | Incorporarlo en la etapa correspondiente. |
| Pruebas en CI | Ejecutar las unitarias y las de integración. |
| Cobertura | Sin umbrales mínimos por ahora. |
| Documentación | La de M5 va en `docs/modulo5/`, excepto `docs/openapi.yaml`. |

## Paso 2: diseño de GET /api/productos

Propuesta presentada después de analizar el modelo, las migraciones, el seed y la arquitectura modular. Solo lectura.

### Decisiones humanas

| # | Decisión | Alternativa descartada | Motivo |
|---|---|---|---|
| 1 | Exponer `disponible` (`stock > 0`) en lugar de la cantidad de stock. | Exponer `stock`. | Coherencia con M4: `INSUFFICIENT_STOCK` no revela el stock disponible. |
| 2 | Paginación con `limite` (1 a 100, predeterminado 20), `desplazamiento` y `siguienteDesplazamiento`, sin `total`. | Sin paginación. | Evitar un listado sin límite, con una sola consulta y sin contar el catálogo. |
| 3 | Extraer `aEnteroSeguro` a `infrastructure/persistence/postgres/enteros.ts` sin cambiar su comportamiento. | Copiar la función. | Evitar duplicación; el repositorio de pedidos ya está cubierto por pruebas. |
| 4 | Rechazar los parámetros desconocidos con `400`. | Ignorarlos. | Igual criterio que los cuerpos; un error de tipeo como `cooperativaid` no debe devolver todo el catálogo sin avisar. |

También se aprobaron:

* Listar solo los productos activos de cooperativas activas, e incluir los agotados con `disponible: false`.
* Una cooperativa inexistente o inactiva devuelve `200` con lista vacía.
* No usar códigos de error nuevos.
* No modificar las migraciones ni el seed.

## Paso 3: implementación de GET /api/productos

Implementado con la skill `nuevo-endpoint` y `AGENTS.md`. Contrato: `docs/modulo5/api-productos.md`.

### Criterios adicionales aprobados

* `siguienteDesplazamiento` no supera `Number.MAX_SAFE_INTEGER`: si `desplazamiento + limite` lo superara, vale `null`.
* Rechazar los parámetros desconocidos, repetidos o inválidos.
* Conservar todas las pruebas anteriores y sus expectativas.

### Cambios

Archivos nuevos:

* `api/src/modules/productos/`:
    * `productos.repository.ts`: interfaz `ProductosRepository` de solo lectura y tipo `ProductoCatalogo`;
    * `productos.schemas.ts`: validación de la query con Zod;
    * `productos.service.ts`: pide `limite + 1` productos y calcula `siguienteDesplazamiento`;
    * `producto.mapper.ts`: representación pública campo por campo;
    * `productos.controller.ts` y `productos.routes.ts`: ruta con el patrón completo, sin `requireJson` ni parser JSON.
* `api/src/infrastructure/persistence/postgres/productos.postgres.repository.ts`: consulta parametrizada; selecciona `stock > 0` y nunca la cantidad.
* `api/src/infrastructure/persistence/postgres/enteros.ts`: `aEnteroSeguro`, extraída sin cambios del repositorio de pedidos.

Archivos modificados:

* `pedidos.postgres.repository.ts`: importa `aEnteroSeguro` en lugar de definirla.
* `shared/validation.ts`:
    * `validar` recibe un parámetro opcional `raiz`, `body` por defecto, para que los errores de la query se informen como `query`;
    * tres mensajes nuevos en `MENSAJES_CONTROLADOS`;
    * `FORMATO_UUID` exportado.
* `pedidos.schemas.ts`: importa `FORMATO_UUID` desde `shared/validation.ts` en lugar de definirlo. Es la misma expresión regular; ninguna regla cambia.
* `app.ts`: `AppDependencies` suma `productosRepository`; el router de productos se registra después de `hostPermitido` y antes de `notFound`.
* `server.ts`: construye el repositorio de productos con el mismo pool.
* `app.test.ts`, `hostPermitido.test.ts` y `pedidos.integration.test.ts`: solo pasan `productosRepository` a `createApp`, que ahora lo exige. Ninguna aserción cambió.
* `AGENTS.md`, `.github/copilot-instructions.md`, las skills `nuevo-endpoint` y `refactor-seguro`, y el README: dependencia nueva de `createApp`, endpoint nuevo y contrato en `docs/modulo5/`. El README solo se corrigió donde quedaba incorrecto; la versión definitiva queda para una etapa posterior.

No se modificaron las migraciones, el seed, los códigos de error ni las reglas de negocio de pedidos.

### Pruebas nuevas

| Archivo | Script | Pruebas | Qué verifican |
|---|---|---|---|
| `productos.schemas.test.ts` | `npm test` | 31 | Valores predeterminados y extremos, normalización del UUID, query con prototipo nulo, 13 límites y 5 desplazamientos inválidos, 4 UUID inválidos, parámetros repetidos y desconocidos, varios errores juntos, mensajes sin el valor recibido. |
| `productos.service.test.ts` | `npm test` | 6 | Pide `limite + 1`, página con y sin siguiente, página vacía, siguiente igual a `Number.MAX_SAFE_INTEGER` y `null` cuando lo superaría. |
| `productos.http.test.ts` | `npm test` | 16 | `200` con exactamente los campos del contrato y sin stock, filtro y paginación, lista vacía, 6 casos de `400` sin consultar el repositorio, `421`, `500` sin el mensaje interno y con registro mínimo, y `404` para `POST`, `PUT`, `PATCH` y `DELETE`. |
| `productos.integration.test.ts` | `test:integration` | 11 | Sobre `feria_andina_test`: excluye productos inactivos y de cooperativas inactivas, incluye agotados con `disponible: false`, ordena por nombre y por `id`, filtra por cooperativa, devuelve lista vacía para una cooperativa inexistente, inactiva o sin productos, recorre páginas, maneja desplazamientos fuera de rango hasta el máximo, convierte un precio de `9007199254740991` sin pérdida y no modifica el stock. |

La prueba «informa todos los problemas juntos» esperaba primero el error de los parámetros desconocidos. Falló en la primera ejecución porque Zod los informa al final, así que se corrigió esa expectativa de la prueba nueva; ninguna prueba anterior se modificó.

### Resultados

Ejecutados el 2026-12-10 con Node 22.15.0. Las pruebas de integración usaron solo `feria_andina_test`, cuya identidad verifica `testDatabase.ts`.

| Comando | Resultado |
|---|---|
| `npm test` | Web 12/12; API 131/131 (antes 78) |
| `npm run test:integration --workspace api` | 27/27 (antes 16) |
| `npm run test:coverage --workspace api` | 158/158 |
| `npm run check` | Correcto: tipos, pruebas y compilación de web y API |

Cobertura de la API, según el reporte experimental de Node:

| Medida | M4 (V2) | M5 |
|---|---|---|
| Líneas | 87,03 % | 90,25 % |
| Ramas | 85,16 % | 87,89 % |
| Funciones | 100 % | 100 % |

| Archivo nuevo | Líneas | Ramas | Funciones |
|---|---|---|---|
| `productos.schemas.ts` | 98,36 % | 91,67 % | 100 % |
| `productos.service.ts` | 56,10 % | 100 % | 100 % |
| `producto.mapper.ts` | 48,00 % | 100 % | 100 % |
| `productos.controller.ts` | 96,97 % | 100 % | 100 % |
| `productos.routes.ts` | 100 % | 100 % | 100 % |
| `productos.postgres.repository.ts` | 88,24 % | 100 % | 100 % |
| `enteros.ts` | 83,33 % | 50 % | 100 % |

Limitaciones de la herramienta:

* Las líneas que marca sin cubrir en `productos.service.ts`, `producto.mapper.ts` y `productos.postgres.repository.ts` son importaciones de tipos e interfaces, que no generan código ejecutable; todas sus funciones y ramas se ejecutaron.
* En `enteros.ts` falta el lanzamiento del error para un entero fuera de rango, la misma comprobación defensiva que antes estaba sin cubrir en el repositorio de pedidos.
* En `productos.schemas.ts` la herramienta marca una rama sin cubrir, pero no dice cuál.

## Paso 4: reorganización de las pruebas del backend

Pedido antes de continuar con productos: sacar las pruebas de `api/src/` y separarlas por tipo en `api/tests/`, sin eliminar pruebas, sin cambiar sus expectativas y sin cambiar el comportamiento de la API.

### Estructura

| Carpeta | Contenido | Script |
|---|---|---|
| `tests/unit/<módulo>/` | Schemas, cálculo y services | `test` |
| `tests/http/` | HTTP con `createApp` y repositorios falsos, sin PostgreSQL | `test` |
| `tests/security/` | Regresiones de seguridad | `test` |
| `tests/integration/` | Supertest con PostgreSQL (`feria_andina_test`) | `test:integration` |
| `tests/support/` | Utilidades de prueba | — |

| Antes | Después |
|---|---|
| `src/modules/pedidos/pedido.calculation.test.ts` | `tests/unit/pedidos/pedido.calculation.test.ts` |
| `src/modules/pedidos/pedidos.schemas.test.ts` | `tests/unit/pedidos/pedidos.schemas.test.ts` |
| `src/modules/pedidos/pedidos.service.test.ts` | `tests/unit/pedidos/pedidos.service.test.ts` |
| `src/modules/productos/productos.schemas.test.ts` | `tests/unit/productos/productos.schemas.test.ts` |
| `src/modules/productos/productos.service.test.ts` | `tests/unit/productos/productos.service.test.ts` |
| `src/app.test.ts` | `tests/http/app.test.ts` |
| `src/modules/productos/productos.http.test.ts` | `tests/http/productos.http.test.ts` |
| `src/shared/middlewares/hostPermitido.test.ts` | `tests/security/hostPermitido.test.ts` |
| `src/modules/pedidos/pedidos.integration.test.ts` | `tests/integration/pedidos.integration.test.ts` |
| `src/modules/productos/productos.integration.test.ts` | `tests/integration/productos.integration.test.ts` |
| `src/test-support/testDatabase.ts` | `tests/support/testDatabase.ts` |

Los nombres de archivo se conservaron. En el contenido solo cambiaron las rutas de los imports relativos. Lo comprobé con un diff contra `HEAD` para los archivos versionados; los de productos nunca se versionaron y se movieron con el mismo script, que solo reescribe imports. El directorio de migraciones de `testDatabase.ts` (`../../migrations`) sigue apuntando a `api/migrations/` porque la profundidad es la misma.

### Configuración

* `api/package.json`:
    * `test` y `test:watch`: `tests/unit/**`, `tests/http/**` y `tests/security/**`;
    * `test:integration`: `tests/integration/**`;
    * `test:coverage`: todas las de `tests/**`, excluyendo `tests/**` del reporte.
* `api/tsconfig.json`: `rootDir` pasa a `.` e `include` a `["src", "tests"]`, para que `typecheck` verifique también las pruebas.
* `api/tsconfig.build.json`: `rootDir: "src"` e `include: ["src"]`; las exclusiones de pruebas ya no hacen falta. `dist/server.js` sigue en el mismo lugar, así que `start` no cambia.
* Documentación: README, `AGENTS.md`, `.github/copilot-instructions.md` y las skills `debug-error`, `nuevo-endpoint` y `refactor-seguro`. La convención «pruebas junto al código» queda solo para la web.

### Resultados

| Comando | Resultado |
|---|---|
| `npm test` | Web 12/12; API 131/131, igual que antes de mover |
| `npm run test:integration --workspace api` | 27/27, sobre `feria_andina_test` |
| `npm run test:coverage --workspace api` | 158/158 |
| `npm run check` | Correcto |
| `tsc -p tsconfig.build.json` en una carpeta temporal vacía | 31 archivos, todos de `src/`; ninguno de pruebas ni de soporte |

Cobertura: 90,11 % de líneas, 87,89 % de ramas y 100 % de funciones. Las ramas y las funciones no cambiaron. Las líneas por archivo variaron entre dos ejecuciones seguidas con el mismo código: líneas de cierre o de declaración en `pedido.mapper.ts`, `producto.mapper.ts`, `productos.schemas.ts` y `errorHandler.ts` aparecen cubiertas en una ejecución y no en la otra. Es una limitación de la cobertura experimental de Node, no un cambio de comportamiento.

## Limitaciones pendientes

* `GET /api/productos` no tiene autenticación ni límite de peticiones, como el resto de la API.
* La paginación por desplazamiento puede saltear o repetir productos si el catálogo cambia entre páginas, y su costo crece con el desplazamiento.
* El orden alfabético depende de la intercalación de la base; las pruebas usan nombres sin acentos para no depender de ella.
* No se probó la ruta contra el servidor real (`npm run dev:api`) ni contra la base de desarrollo: la verificación usó `createApp` con Supertest y `feria_andina_test`.
* Pendientes de M5: `docs/openapi.yaml` y su validador, ESLint, el pipeline de GitHub Actions, el changelog y el README definitivo.
