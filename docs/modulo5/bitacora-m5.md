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

## Paso 5: documentación (README y OpenAPI)

Paso 1 de la actividad de M5. Se pidió:

* reescribir el README a partir de los archivos reales y del diagnóstico del Paso 1;
* crear `docs/openapi.yaml` en OpenAPI 3.1 con los cuatro endpoints;
* incorporar un validador como dependencia de desarrollo;
* comparar la especificación con la implementación.

No se modificaron la lógica de negocio ni las pruebas.

### Elección del validador

Datos tomados del registro de npm (`npm view`) el 2026-12-10:

| Candidato | Versión | Dependencias directas | `engines.node` | Evaluación |
|---|---|---|---|---|
| `@seriousme/openapi-schema-validator` | 2.12.0 | 4 (`ajv`, `ajv-draft-04`, `ajv-formats`, `yaml`) | Sin restricción | Elegido. |
| `@redocly/cli` | 2.90.0 | No informadas por `npm view` | `>=22.13.0` | Excluye Node 22.12, que el proyecto admite. Es una herramienta más amplia (lint, bundle, documentación) de lo que se necesita. |
| `@apidevtools/swagger-parser` | 13.1.0 | 7 | `>=22.19.0` | Excluye Node 22.12 a 22.18. Es una biblioteca sin CLI: requería escribir un script. |
| `@stoplight/spectral-cli` | 6.17.1 | 20 | `^22.0 \|\| >= 24.0` | Linter de estilo más que validador. Muchas dependencias e incluye `@scarf/scarf`, que reporta instalaciones. |

`@seriousme/openapi-schema-validator` se eligió porque:
* valida el documento contra los esquemas JSON oficiales de OpenAPI 3.1 y comprueba que las `$ref` internas se resuelvan;
* trae la CLI `validate-api`, que termina con código 1 si el documento es inválido;
* tiene pocas dependencias, sin telemetría ni restricción de versión de Node;
* está publicado con licencia MIT.

Cambios en dependencias y scripts:
* Instalado con `npm install --save-dev` en la raíz, porque `docs/openapi.yaml` no pertenece a ningún workspace: `"@seriousme/openapi-schema-validator": "^2.12.0"`.
* `npm audit`: 0 vulnerabilidades.
* npm reformateó el array `workspaces` de `package.json`; se restauró a una línea.
* Script nuevo: `npm run openapi:validate` (`validate-api docs/openapi.yaml`).

Limitación: valida la estructura del documento, no el estilo, ni que los ejemplos cumplan sus esquemas, ni que la especificación coincida con la API. Eso se cubrió con la comparación de más abajo.

Para comprobar que el validador detecta errores, se validaron dos copias alteradas en una carpeta temporal. Ambas se rechazaron con código 1:
* con una `$ref` a un esquema inexistente: «Can't resolve #/components/schemas/PedidoInexistente»;
* con una propiedad desconocida en una operación: `unevaluatedProperties`.

### Contenido de `docs/openapi.yaml`

* `info` describe la falta de autenticación, la regla del `Host`, el formato de éxito y de error, y los contratos de referencia.
* `servers`: `http://127.0.0.1:3000` y `http://localhost:3000`.
* Cuatro operaciones: `listarProductos`, `crearPedido`, `obtenerPedido` y `cambiarEstadoPedido`.
* Componentes:
    * parámetros `PedidoId`, `CooperativaIdQuery`, `Limite` y `Desplazamiento`;
    * esquemas de petición y respuesta con `additionalProperties: false`;
    * `CodigoError` con los 15 códigos;
    * una respuesta reutilizable por error, con su `code` restringido. Las respuestas sin `details` lo prohíben con `not: required`.
* Ejemplos con los datos del seed, que coinciden con las respuestas reales (ver «Comparación»).

Reglas que OpenAPI no puede expresar y quedaron en las descripciones:
* el recorte de espacios antes de medir la longitud de los textos (el esquema describe el valor ya recortado);
* el formato estricto de `limite` y `desplazamiento`: solo dígitos y sin ceros a la izquierda;
* el rechazo de parámetros de query desconocidos o repetidos;
* el orden de precedencia de las validaciones;
* las respuestas `400` que Node emite por su cuenta cuando el `Host` falta o es inválido.

### Comparación con la implementación

Script temporal, no versionado. Usa `createApp` con los repositorios reales sobre `feria_andina_test` (la identidad la verifica `BaseDePruebas`) y datos iguales a los del seed. Para provocar `500` usa repositorios que fallan. Hace lo siguiente:

1. Compara las rutas registradas en el router de Express con las del documento.
2. Envía 41 peticiones que provocan cada código documentado de cada operación. Exige que el estado esté documentado para esa operación y que el cuerpo cumpla el esquema de esa respuesta, validado con Ajv 2020 y formatos. En el `201` comprueba además el encabezado `Location`.
3. Exige que cada estado documentado se haya observado al menos una vez.
4. Valida los ejemplos del documento contra sus propios esquemas y los compara con las respuestas reales.
5. Prueba comportamientos no documentados, solo para registrarlos.

Para confirmar que la validación detecta errores, se comprobó aparte que Ajv rechaza:
* un producto con `stock`;
* un UUID en mayúsculas en una respuesta;
* un `400` sin `details`;
* un `404` con `details`;
* un texto con caracteres de control.

Resultados:

| Comprobación | Resultado |
|---|---|
| Rutas de Express frente a las del documento | Iguales: `GET /api/productos`, `POST /api/pedidos`, `GET /api/pedidos/:id`, `PATCH /api/pedidos/:id/estado` |
| 41 peticiones | Las 41 con el estado esperado y el cuerpo conforme al esquema |
| Estados documentados sin observar | Ninguno. Están todos: `200`, `201`, `400`, `404`, `409`, `413`, `415`, `421`, `422` y `500`, cada uno en las operaciones donde corresponde |
| Ejemplos frente a sus esquemas | Todos válidos |
| Ejemplo de `GET /api/productos` frente a la respuesta real | Idénticos |
| Ejemplo de `POST /api/pedidos` frente a la respuesta real | Idénticos, salvo el `id` y las fechas |

Diferencias encontradas y decisión:

| # | Diferencia | Decisión |
|---|---|---|
| D1 | `OPTIONS` sobre una ruta existente responde `200` con `Allow` y cuerpo de texto (por ejemplo `GET, HEAD`), generado por Express. Contradice la precedencia de M2 («método no definido: `404`»), que no contempló `OPTIONS`. | No corregido, porque cambiaría el comportamiento de la API, y no documentado en OpenAPI. Pendiente de decisión. |
| D2 | `HEAD /api/productos` responde `200` sin cuerpo: Express lo deriva del `GET`. | No documentado; mismo criterio que D1. |
| D3 | `/api/productos/`, con barra final, y `/API/PRODUCTOS` responden igual que `/api/productos`, porque el enrutamiento de Express no es estricto ni distingue mayúsculas. | No documentado; mismo criterio que D1. |
| D4 | El ejemplo de M2 muestra `Content-Type: application/json`; la API envía `application/json; charset=utf-8`. | Sin impacto en OpenAPI, que usa el tipo de medio `application/json`. M2 no se modifica. |
| D5 | El mensaje de `409` por cambio concurrente de estado no se provocó en la comparación, porque requiere una carrera entre peticiones. | Documentado a partir del código (`pedidos.service.ts`). |
| D6 | M2 (`docs/modulo2/api-pedidos.md`) no tiene `INSUFFICIENT_STOCK`, `HOST_NOT_ALLOWED` ni el catálogo. | El OpenAPI integra M2, `docs/implementacion-pedidos.md` (cambios 2 y 12) y `docs/modulo5/api-productos.md`. M2 no se modifica. |

Correcciones: la primera versión de `docs/openapi.yaml` pasó la validación y la comparación sin cambios. No se corrigió nada del documento; los únicos ajustes fueron del script temporal, que tuvo que ejecutarse como ESM (`.mts`).

### README

Reescrito con estas secciones:
* introducción y estado del proyecto;
* requisitos;
* inicio rápido desde un clon limpio;
* configuración;
* base de datos, con las dos bases y los identificadores del seed;
* API, con ejemplos;
* pruebas, con la estructura de `api/tests/`;
* verificación y compilación;
* estructura;
* seguridad y limitaciones.

Corrige los hallazgos R1 a R9 del Paso 1. El inicio rápido está marcado como no verificado en un clon limpio.

Los comandos y ejemplos se ejecutaron contra el servidor real, sin usar la base de desarrollo:

* `DATABASE_URL` se tomó de `TEST_DATABASE_URL` en el entorno del proceso, sin imprimirla.
* Antes de migrar, un control comprobó con `current_database()` que la base era `feria_andina_test`.

| Comando o ejemplo | Resultado |
|---|---|
| `npm run db:migrate --workspace api` | `No migrations to run!`: la base ya estaba migrada por las pruebas |
| `npm run db:seed --workspace api` | `Seed aplicado: 2 cooperativas y 6 productos` |
| `npm run dev:api` | `API disponible en http://127.0.0.1:3000` |
| `curl` del catálogo | Respuesta idéntica a la del README |
| `curl` de creación | `201 Created`, `Location: /api/pedidos/{id}`, `Content-Type: application/json; charset=utf-8`, total 5592 |
| `curl` de consulta y confirmación | `200`, con estado `pendiente` y luego `confirmado` |
| `curl` con `limite=0` | El `400` del README |
| `curl` con `Host: atacante.example:3000` | `421 HOST_NOT_ALLOWED` |

El servidor se detuvo al terminar. La base de pruebas quedó con los datos del seed y un pedido; las pruebas de integración la vacían antes de cada caso.

### Otros cambios

* `AGENTS.md`:
    * agrega `docs/openapi.yaml` y `npm run openapi:validate`;
    * regla nueva: al agregar o cambiar un endpoint, actualizar `docs/openapi.yaml` en el mismo cambio y validarlo.
* `.github/copilot-instructions.md` y la skill `nuevo-endpoint`: la misma regla.

### Resultados

| Comando | Resultado |
|---|---|
| `npm run openapi:validate` | `{ "valid": true }` |
| `npm run check` | Correcto: web 12/12, API 131/131 y compilación |
| `npm run test:integration --workspace api` | 27/27 |
| `npm audit` | 0 vulnerabilidades |

## Paso 6: enrutamiento de Express, prueba de contrato y `check`

### Decisiones humanas

* Mantener el comportamiento actual de Express para `OPTIONS`, `HEAD`, mayúsculas y barras finales (D1 a D3), y documentarlo en OpenAPI y en esta bitácora.
* Convertir el script temporal de comparación en una prueba de contrato reutilizable en `api/tests/integration/`, porque usa PostgreSQL.
* Declarar explícitamente las dependencias de esa prueba.
* Incorporar la validación de OpenAPI a `npm run check`.

### Comportamiento observado

Sondeo con `createApp` y repositorios falsos, antes de documentar:

| Petición | Respuesta real |
|---|---|
| `OPTIONS /api/productos` y `OPTIONS /api/pedidos/{id}` | `200`, `Allow: GET, HEAD`, `Content-Type: text/plain`, `X-Content-Type-Options: nosniff`, cuerpo `GET, HEAD` |
| `OPTIONS /api/pedidos` | `200`, `Allow: POST`, cuerpo `POST` |
| `OPTIONS /api/pedidos/{id}/estado` | `200`, `Allow: PATCH`, cuerpo `PATCH` |
| `OPTIONS /api/pedidos/123` | `200`: no valida el formato de `id` porque no ejecuta el manejador |
| `OPTIONS /api/pedidos/%E0` | `400 VALIDATION_ERROR` (`field: id`): el router falla al decodificar el parámetro |
| `OPTIONS` con Host ajeno / ruta inexistente | `421 HOST_NOT_ALLOWED` / `404 ROUTE_NOT_FOUND` |
| `HEAD /api/productos`, `HEAD /api/pedidos/{id}` | El mismo estado que el `GET` (`200`, `400`, `404`, `421`), con `Content-Type: application/json` y `Content-Length`, sin cuerpo |
| `HEAD /api/pedidos`, `HEAD /api/pedidos/{id}/estado` | `404`: esas rutas no tienen `GET` |
| `/API/PRODUCTOS`, `/Api/Pedidos/{id}`, `/api/productos/`, `/Api/Pedidos/{id}/ESTADO/` | Igual que la ruta canónica |
| `/api/productos//` | `404 ROUTE_NOT_FOUND` |

### Cambios en `docs/openapi.yaml`

* `info.description`: sección «Enrutamiento» con las reglas de mayúsculas, la barra final (y el `404` con dos barras), `HEAD` y `OPTIONS`.
* Operaciones `head`:
    * en `/api/productos` (`listarProductosEncabezados`) y en `/api/pedidos/{id}` (`obtenerPedidoEncabezados`);
    * documentan los mismos estados que el `GET`, con la respuesta `SinCuerpo`.
* Operaciones `options`:
    * en las cuatro rutas, con `200`, el encabezado `Allow` y el cuerpo `text/plain` como `const` (respuesta `OpcionesGetHead` o definición propia), y `421`;
    * en las rutas con `{id}`, también `400` por la codificación inválida, con el parámetro `IdSinValidar`.
* `npm run openapi:validate`: válido.

### Prueba de contrato

`api/tests/integration/openapi.integration.test.ts`, ejecutada por `test:integration` y `test:coverage`. Reemplaza al script temporal y cubre más casos.

* Usa `createApp` con los repositorios de PostgreSQL sobre `feria_andina_test` y datos iguales a los del seed. Antes de cada caso, `beforeEach` vacía la base y vuelve a cargar esos datos. Para provocar `500` usa repositorios que fallan.
* La lista de casos define 60 peticiones:
    * cada una exige el estado esperado y que esté documentado para la operación;
    * exige que la respuesta cumpla lo documentado: el esquema JSON del cuerpo, el tipo de contenido, los encabezados documentados (`Location`, `Allow`) y, en `HEAD`, la ausencia de cuerpo.
* Comprobaciones del documento:
    * las rutas del router de Express coinciden con las operaciones `GET`, `POST` y `PATCH` documentadas;
    * cada ruta documenta `OPTIONS`, y `HEAD` si tiene `GET`;
    * cada estado documentado tiene un caso, y cada caso un estado documentado;
    * los ejemplos cumplen sus esquemas.
* Los ejemplos de `GET /api/productos` y `POST /api/pedidos` se comparan con las respuestas reales.
* Tres pruebas del enrutamiento: mayúsculas, barra final (una sí, dos no) y métodos no definidos (`404`).

Para confirmar que detecta desvíos, se modificó temporalmente `docs/openapi.yaml` de dos maneras:
* `Allow` documentado como `GET` en lugar de `GET, HEAD`;
* sin la respuesta `422` de `POST /api/pedidos`.

Fallaron 9 pruebas: las 3 de `OPTIONS` con `GET, HEAD`, las 5 de `422` y la de correspondencia entre estados y casos. El archivo se restauró desde una copia y se verificó que el hash coincidiera con el original.

Dependencias de desarrollo declaradas en `api/package.json`, con `npm install --save-dev --workspace api`:
* `ajv` ^8.20.0, que valida con JSON Schema 2020-12, el dialecto de OpenAPI 3.1;
* `ajv-formats` ^3.0.1, para `format: date-time`;
* `yaml` ^2.9.1, para leer el documento.

Ya estaban en el lockfile como dependencias transitivas del validador, en las mismas versiones (`npm ls`), así que no se descargó ninguna versión nueva. `supertest` y `pg` ya estaban declaradas. `npm audit`: 0 vulnerabilidades.

### `npm run check`

Ahora es `npm run typecheck && npm test && npm run build && npm run openapi:validate`. Sigue sin ejecutar las pruebas de integración, incluida la de contrato, porque requieren PostgreSQL.

### Otros cambios

* README:
    * reglas de enrutamiento en la sección API;
    * la prueba de contrato en la tabla de pruebas;
    * `check` con la validación.
* `AGENTS.md`, `.github/copilot-instructions.md` y la skill `nuevo-endpoint`:
    * cada endpoint nuevo o modificado agrega a la prueba de contrato un caso por estado documentado;
    * documenta `HEAD` y `OPTIONS` si corresponde.
* El README sigue sin marcarse como verificado en un clon limpio.
* No se modificaron la lógica de negocio, las pruebas existentes ni los documentos históricos (M2 y M4).

### Resultados

| Comando | Resultado |
|---|---|
| `npm run check` | Correcto: web 12/12, API 131/131, compilación y `{ "valid": true }` |
| `npm test` | Web 12/12; API 131/131 |
| `npm run test:integration --workspace api` | 96/96 (27 anteriores y 69 de la prueba de contrato) |
| `npm run test:coverage --workspace api` | 227/227 |
| `npm run build --workspace api` | Sin archivos de prueba en `api/dist/` |
| `npm audit` | 0 vulnerabilidades |

Cobertura de la API: 91,73 % de líneas, 93,75 % de ramas y 100 % de funciones, frente a 90,11 %, 87,89 % y 100 % del Paso 4. La subida viene de los casos de error de la prueba de contrato:

| Archivo | Ramas en el Paso 4 | Ramas ahora |
|---|---|---|
| `errorHandler.ts` | 63,64 % | 83,33 % |
| `requireJson.ts` | 66,67 % | 100 % |

## Paso 7: verificación manual del README desde un clon limpio

Realizada por el equipo en una segunda computadora. Los datos y resultados de esta sección son los que informó el equipo; el asistente no ejecutó esta verificación ni tiene capturas de ella.

### Entorno

| Elemento | Valor |
|---|---|
| Sistema operativo | Ubuntu 24.04 |
| Editor | WebStorm |
| Node.js | 22.23.5 |
| npm | 10.9.9 |
| Git | 2.43.0 |
| PostgreSQL | Cliente `psql` 16.16. La versión del servidor no se registró. |
| Rama | `feature/m5-automatizacion` |
| Commit | `68659ce` (`docs(api): add OpenAPI specification and contract tests`) |

### Problema y solución

* Problema: en el paso 2, `psql -h 127.0.0.1 -p 5432 -U postgres`, el comando que indicaba el README, falló con «password authentication failed for user postgres».
* Solución: entrar como administrador con `sudo -u postgres psql`, sin modificar las credenciales del administrador.

### Resultado

Con esa solución se completaron los seis pasos del inicio rápido:

1. Instalación de dependencias (`npm ci`).
2. Creación del rol y de las bases `feria_andina` y `feria_andina_test`.
3. Configuración de `api/.env`.
4. Migraciones y seed.
5. Ejecución del frontend y del backend.
6. Consulta de productos y verificaciones.

El equipo informó el resultado del conjunto, no la salida ni la cantidad de pruebas de cada comando, así que no se registran.

### Cambios en el README

* Base de datos: se agregó `sudo -u postgres psql` como alternativa para Ubuntu y otras distribuciones Linux, con el mensaje de error que indica cuándo usarla.
* Se quitó la advertencia de que el inicio rápido no estaba verificado en un clon limpio.
* Nueva subsección «Entornos verificados»:
    * la verificación manual de M2 con PostgreSQL 18.4;
    * esta verificación, con Ubuntu 24.04, Node.js 22.23.5, npm 10.9.9 y el cliente `psql` 16.16.
* Se aclara que esas combinaciones no son versiones mínimas. La fila de PostgreSQL en «Requisitos» dice que no hay una versión mínima comprobada.

No se modificó código de producción ni pruebas.

## Paso 8: changelog y Semantic Versioning

Primera parte del paso «Pull Request, changelog y Semantic Versioning». El Pull Request todavía no se abrió.

### Diagnóstico

* Versiones: `0.0.0` en los tres `package.json`, en las entradas propias de `package-lock.json` y en `info.version` de `docs/openapi.yaml`.
* Tags: ninguno, ni local ni remoto (`git tag -l`, `git ls-remote --tags origin`). Releases: no se pudieron listar porque `gh` no está instalado; sin tags remotos no puede haber releases publicadas.
* Commits de `feature/m5-automatizacion` respecto de `main`: `80126d8`, `68659ce` y `2122d84`. Los tres cumplen el formato de Conventional Commits, pero:
    * `80126d8` (`feat`) junta el endpoint con el traslado de pruebas;
    * `68659ce` (`docs`) también agrega una prueba, dependencias de desarrollo y un cambio en `npm run check`.
* En el resto del historial hay merges con el mensaje por defecto y dos commits `feat` que agregan skills de IA.
* `main` local (`cb21177`, merge de M4) está 6 commits adelante de `origin/main` (`d4562ab`). Queda pendiente decidir cómo resolverlo antes del Pull Request.

### Decisiones humanas

* Versión inicial `0.1.0`, la misma para la raíz, `web/` y `api/`.
* `CHANGELOG.md` según Keep a Changelog 1.1.0, con encabezados en inglés y descripciones en español.
* El changelog inicial resume todo el historial funcional del proyecto, no solo M5.
* Los cambios quedan en `[Unreleased]` hasta preparar la publicación, que fijará la fecha.
* No reescribir el historial de commits.

### Justificación

* `0.1.0`:
    * no hubo versiones publicadas; `0.0.0` era el valor inicial;
    * hay funcionalidades nuevas (`feat`), que en `0.y.z` suben el componente menor;
    * no `1.0.0`, porque la API no tiene autenticación, se usa solo en local y su contrato todavía puede cambiar.
* Versión unificada: la web y la API se desarrollan y verifican juntas, con un único lockfile y un único changelog.
* Changelog escrito a mano: algunos mensajes del historial no reflejan todo su contenido y no se van a reescribir, así que generarlo desde los commits daría entradas incorrectas.
* Secciones: solo `Added` y `Security`. Al no haber una versión anterior, no hay nada que listar en `Changed`, `Fixed` ni `Removed`; por eso la corrección de V2 (validación del `Host`) aparece en `Security`.

### Cambios

* Versión:
    * `npm version 0.1.0 --workspaces --include-workspace-root --no-git-tag-version` actualizó los tres `package.json` y las 4 entradas propias de `package-lock.json`, sin crear commits ni tags;
    * el comando reescribió `"workspaces"` en varias líneas; se restauró el formato original en una línea;
    * `info.version: 0.1.0` en `docs/openapi.yaml`.
* `CHANGELOG.md`, nuevo: `[Unreleased]` con `Added` (API de pedidos, persistencia y stock, catálogo, OpenAPI, pruebas, `calcularTotal`, documentación) y `Security` (validación del `Host`, escucha local sin autenticación, datos del comprador y errores).
* README: versión, Semantic Versioning y enlace al changelog; `CHANGELOG.md` en el árbol de estructura.
* `AGENTS.md` y `.github/copilot-instructions.md`:
    * Conventional Commits con formato, tipos, un cambio lógico por commit, `BREAKING CHANGE:` y sin reescribir commits publicados;
    * cada cambio notable agrega una entrada en `[Unreleased]`;
    * versión única igual a `info.version` del OpenAPI;
    * cambiar la versión, fechar el changelog, crear tags o publicar releases requiere autorización explícita.

### Verificación

| Verificación | Resultado |
|---|---|
| Consistencia de versiones | `0.1.0` en los tres `package.json`, en las 4 entradas propias del lockfile y en `docs/openapi.yaml` |
| Dependencias | El lockfile solo cambió en la versión de la raíz, `web` y `api`. El árbol de `npm ls --all` tiene los mismos 406 nodos y versiones que antes. |
| `npm ci` | El primer intento falló con `EPERM` al borrar `node_modules/@esbuild/win32-x64/esbuild.exe`, bloqueado en Windows. No quedaba ningún proceso que lo usara; el segundo intento terminó bien: 198 paquetes, 0 vulnerabilidades. |
| `npm run check` | Correcto: web 12/12, API 131/131, compilación y `{ "valid": true }` |
| `npm run test:integration --workspace api` | 96/96 |
| `npm audit` | 0 vulnerabilidades |
| Comportamiento de producción | Sin cambios en `api/src`, `web/src`, migraciones ni configuración. Ningún código lee la versión, y los `dist/` no la contienen. |
| Tags y releases | No se crearon |

## Paso 9: ESLint e integración continua con GitHub Actions

### Corrección al diagnóstico del Paso 8

El Paso 8 informó que `main` estaba 6 commits adelante de `origin/main`. Esa comparación usó la referencia local `origin/main`, que no estaba actualizada. El equipo verificó que ambas están sincronizadas. Después de `git fetch origin main`, `git rev-list --left-right --count main...origin/main` devolvió `0 0`, y la rama solo contiene los commits de M5.

### Decisiones humanas

* ESLint 10 con flat config y reglas `recommended` sin análisis de tipos.
* Opción A: TypeScript 6.0.3 en la raíz, exclusivamente para typescript-eslint; web y API siguen con TypeScript 7.0.2.
* Requisito de Node: `^22.13.0 || ^24.0.0 || >=26.0.0`.
* Se mantiene `build` de la web como `tsc --noEmit && vite build`. Se acepta que el chequeo de tipos de la web se repita en el CI, a cambio de que `build` siga funcionando solo.
* Pipeline:
    * un solo job en `ubuntu-24.04` con Node 22.x, sin matriz, y servicio `postgres:18-alpine`;
    * acciones fijadas por SHA con la versión en un comentario;
    * `contents: read` y `persist-credentials: false`;
    * sin cobertura y sin credenciales reales.
* La demostración RED/GREEN se hará después, en el Pull Request de M5, rompiendo a propósito una prueba existente.

### Coexistencia de TypeScript 6 y 7

* Motivo: el paquete `typescript` 7.0.2 solo exporta `version` (`createSourceFile` no existe), pero el parser de typescript-eslint necesita la API de compilación en JavaScript.
    * typescript-eslint 8.75.0, incluida su canary, admite `typescript >=4.8.4 <6.1.0`.
    * Su soporte para TypeScript 7 (`@typescript/native`) exige 7.1.0 o superior, que hoy solo existe como beta y rc.
* Instalación: `typescript` 6.0.3, versión exacta, como dependencia de desarrollo de la raíz. npm deja la 6.0.3 en `node_modules/` y la 7.0.2 en `web/node_modules/` y `api/node_modules/`.
* Versión efectiva, verificada después de `npm ci`:

| Lugar | `tsc -v` | Quién lo usa |
|---|---|---|
| Raíz | 6.0.3 | Solo typescript-eslint (`@typescript-eslint/typescript-estree` 8.75.0, peer `>=4.8.4 <6.1.0`: compatible) |
| `web` (`npm exec --workspace web -- tsc -v`) | 7.0.2 | `typecheck` y `build` de la web |
| `api` (`npm exec --workspace api -- tsc -v`) | 7.0.2 | `typecheck` y `build` de la API |

* El lockfile conserva el binario de TypeScript 7 para Linux (`@typescript/typescript-linux-x64`), que necesita el runner del CI.
* `npm ls` solo informa como faltantes los binarios opcionales de otros sistemas operativos y termina con código 0.
* Es temporal: cuando typescript-eslint admita una versión estable de TypeScript 7, se quita TypeScript 6 de la raíz.

### ESLint

* Dependencias de desarrollo de la raíz:
    * `eslint` ^10.16.0 y `@eslint/js` ^10.0.1;
    * `typescript-eslint` ^8.75.0 y `typescript` 6.0.3;
    * `globals` ^17.15.0;
    * `eslint-plugin-react-hooks` ^7.1.1 y `eslint-plugin-react-refresh` ^0.5.8.
* Se instalaron sin `--force` ni `--legacy-peer-deps`.
* `eslint.config.js`, en la raíz:
    * ignora `dist/`, `coverage/` y `node_modules/`;
    * aplica `@eslint/js` y `typescript-eslint` recomendados a todo `*.{js,ts,tsx}`;
    * en `web/src`: globales del navegador, `react-hooks` recomendado y `react-refresh` para Vite;
    * en `api/`, `web/vite.config.ts` y `eslint.config.js`: globales de Node.
* No se desactivó ninguna regla.
* `npm run lint` (`eslint .`) analizó 50 archivos sin hallazgos:

| Carpeta | Archivos |
|---|---|
| `api/src` | 31 |
| `api/tests` | 12 |
| `web/src` | 5 |
| Configuración (`web/vite.config.ts`, `eslint.config.js`) | 2 |

No hubo que modificar código.

* Para confirmar que las reglas funcionan, se pasó código por `--stdin`, sin crear archivos:
    * en la API, una variable sin usar y un `any` dieron `no-unused-vars` y `no-explicit-any`;
    * en la web, un hook condicional, una función impura en el render y una exportación que no es un componente dieron `rules-of-hooks`, `purity` y `only-export-components`.
* `no-undef` está desactivada en TypeScript por la configuración recomendada de typescript-eslint, porque `tsc` ya detecta los nombres inexistentes.
* `npm run check` ahora es `lint && typecheck && test && build && openapi:validate`.
* Todas las dependencias del lockfile admiten Node 22.13.0 y 24.0.0 según su campo `engines`.

### Workflow `.github/workflows/ci.yml`

* Se ejecuta en cada Pull Request a `main`, con `permissions: contents: read` y `concurrency` por Pull Request.
* Un job `Verificar` en `ubuntu-24.04`, con un límite de 15 minutos.
* Servicio `postgres:18-alpine`:
    * usuario `feria_andina_ci`, clave `solo-para-ci` y base `feria_andina_test`;
    * valores ficticios, no secretos;
    * health check con `pg_isready`.
* `TEST_DATABASE_URL` se define solo en el paso de integración. `DATABASE_URL` no se define. Las migraciones las aplica la propia prueba (`testDatabase.ts`).
* Pasos: checkout, setup-node con `cache: npm`, `npm ci`, `lint`, `typecheck`, `npm test`, `test:integration`, `build` y `openapi:validate`, cada uno una sola vez.

Verificación de las acciones en sus repositorios oficiales:

| Acción | Etiqueta | SHA (`git ls-remote`) | `action.yml` en ese SHA |
|---|---|---|---|
| [`actions/checkout`](https://github.com/actions/checkout) | v7.0.1 (también `v7`) | `3d3c42e5aac5ba805825da76410c181273ba90b1` | `runs.using: node24`; `persist-credentials` con valor predeterminado `true`, por eso se fija en `false` |
| [`actions/setup-node`](https://github.com/actions/setup-node) | v7.2.0 (también `v7`) | `8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` | `runs.using: node24`; entradas `node-version` y `cache`; la caché automática solo se activa si `package.json` declara `packageManager`, por eso se usa `cache: npm` |

* Runner: el README de `actions/checkout` indica que las acciones con `node24` requieren Actions Runner v2.327.1 o posterior. Los runners alojados por GitHub se actualizan solos; no se verificó la versión del runner porque no se ejecutó el pipeline.
* Fuentes consultadas:
    * https://github.com/actions/checkout/releases
    * https://raw.githubusercontent.com/actions/checkout/3d3c42e5aac5ba805825da76410c181273ba90b1/action.yml
    * https://github.com/actions/setup-node/releases
    * https://raw.githubusercontent.com/actions/setup-node/8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce/action.yml
    * https://hub.docker.com/_/postgres
    * https://docs.github.com/en/actions/using-containerized-services/creating-postgresql-service-containers

Validación de la sintaxis:
* El archivo se validó contra el esquema oficial de workflows de SchemaStore (https://json.schemastore.org/github-workflow.json), con el Ajv y el `yaml` ya instalados y un script temporal fuera del repositorio. Resultado: válido.
* Una copia con dos errores (`contents: lectura` y `timeout-minute`) fue rechazada.
* No se usó `actionlint`, que habría requerido instalar otra herramienta.

Secretos: el workflow no usa `secrets.`, no define `DATABASE_URL` y no contiene patrones de tokens (`ghp_`, `AKIA`).

El pipeline no se ejecutó todavía en GitHub; su funcionamiento remoto no está verificado.

### Resultados locales

| Verificación | Resultado |
|---|---|
| `npm ci` | 323 paquetes, 0 vulnerabilidades, sin advertencias de `engines` ni de peers |
| `npm ls typescript` | 6.0.3 en la raíz (typescript-eslint), 7.0.2 en `web` y en `api` |
| `npm run lint` | 50 archivos, 0 problemas |
| `npm run check` | Correcto: lint, typecheck, web 12/12, API 131/131, build y `{ "valid": true }` |
| `npm run test:integration --workspace api` | 96/96 |
| `npm audit` | 0 vulnerabilidades |
| Versiones propias | `0.1.0` en los tres `package.json` y en `docs/openapi.yaml` |
| Código de producción y pruebas | Sin cambios |

### Documentación

* README:
    * requisito de Node;
    * `npm run lint` y `check` con lint;
    * TypeScript 6 y 7;
    * sección «Integración continua»;
    * `ci.yml` y `eslint.config.js` en el árbol.
* `CHANGELOG.md`, en `[Unreleased]`, sección `Added`: ESLint, CI y el requisito de Node. Como todavía no hay una versión publicada, no se usó `Changed`.
* `AGENTS.md` y `.github/copilot-instructions.md`: Node, `lint`, `check`, la coexistencia de TypeScript y el CI.

## Paso 10: automatizaciones reutilizables (skill `describir-pr`)

### Skill

* `.agents/skills/describir-pr/SKILL.md` sigue la estructura de las skills de M2: metadatos YAML, Rol, Objetivo, Contexto, Restricciones, Formato y ejemplo few-shot.
* Obtiene los cambios con comandos de Git de solo lectura, más `git fetch`:
    * rama actual y cambios sin commit;
    * `git fetch origin <base>` y `rev-list` para comprobar la sincronización con la base. La corrección del Paso 9 mostró que comparar con una referencia remota desactualizada da un diagnóstico falso. `git fetch` no es estrictamente de solo lectura, porque escribe las referencias remotas y sus objetos en el repositorio local, pero está permitido: no modifica ramas locales, el área de preparación, los archivos de trabajo ni el remoto;
    * commits, `diff --stat`, `--name-status` y el diff de cada archivo.
* Clasifica los cambios en funcionales, técnicos, de documentación y de seguridad, con las rutas habituales de este repositorio.
* Propone:
    * un título en formato Conventional Commits;
    * una descripción con «Qué cambia», «Por qué», «Cómo probarlo», «Riesgos y limitaciones» y «Evidencias de verificación»;
    * la lista de revisión humana y los datos faltantes.
* Restricciones:
    * no inventa motivos ni resultados; las evidencias deben venir de comandos ejecutados, de archivos del repositorio o del usuario, citando la fuente;
    * el CI queda «Pendiente» sin un enlace o un estado aportado por el usuario;
    * no lee ni cita secretos, y si el diff contiene algo parecido a un secreto, se detiene y avisa;
    * no abre ni publica el Pull Request ni ejecuta operaciones de Git que escriban.
* El ejemplo few-shot usa el commit real `90ca902` (validación del `Host`). Sus evidencias se toman de `docs/modulo4/evidencias/m4/security-red.txt` y `security-green.txt`, y el CI figura como pendiente porque en M4 no existía.

### Integración con Claude Code

* Claude Code carga las skills del proyecto desde `.claude/skills/`, no desde `.agents/skills/`.
* Un enlace simbólico no es viable en este repositorio: `core.symlinks` es `false` en Windows, y Git lo guardaría como un archivo de texto.
* `.claude/skills/describir-pr/SKILL.md` es un registro mínimo:
    * en los metadatos, `argument-hint: "[rama-base]"`;
    * `disable-model-invocation: true`, para que solo se ejecute cuando una persona escribe `/describir-pr`;
    * `allowed-tools` limitado a lectura, a comandos de Git de solo lectura y a `git fetch`;
    * el cuerpo pide leer y seguir `.agents/skills/describir-pr/SKILL.md`, la única fuente de instrucciones, sin copiarlas.
* Verificación: se inició una sesión de Claude Code 2.1.334 en modo `--print`, con un solo turno, sin herramientas y con el prompt «Respondé solo: OK», para no ejecutar la skill. Su mensaje inicial (`system/init`) incluye `describir-pr` en `skills` y en `slash_commands`.
* No se ejecutó `/describir-pr`, para no generar todavía la descripción del Pull Request.
* Las skills `nuevo-endpoint`, `debug-error` y `refactor-seguro` no aparecen en esa lista porque no tienen registro en `.claude/skills/`. Se usan pidiendo al agente que lea su archivo.

### Por qué cada tarea se automatiza de una manera distinta

* `npm run check` es un script porque la verificación es determinista:
    * los mismos comandos (lint, tipos, pruebas, compilación y validación de OpenAPI) dan siempre el mismo resultado para el mismo código;
    * un script los ejecuta en orden, se detiene en el primer error y no requiere interpretación;
    * la IA no aporta nada ahí, y agregaría costo y variabilidad;
    * el CI reutiliza los mismos scripts, así que lo que se verifica en local es lo mismo que se verifica en el Pull Request.
* La descripción del Pull Request se automatiza con IA porque es una tarea de interpretación:
    * hay que leer commits y diffs, agrupar cambios por intención, explicar el motivo, detectar riesgos y decidir qué necesita revisión;
    * un script podría listar archivos, pero no explicar qué cambia ni por qué;
    * la IA ahorra ese trabajo de redacción;
    * como puede equivocarse o completar con lo que parece plausible, la skill la limita a los datos reales, la obliga a citar fuentes y a marcar lo no verificado, y su resultado es solo una propuesta.
* La aprobación y el merge quedan bajo control humano:
    * integrar en `main` acepta un cambio y su responsabilidad: si el diseño es correcto, si los riesgos son aceptables y si las decisiones respetan lo autorizado (contrato aprobado, seguridad, alcance);
    * ni el CI ni la IA pueden juzgar eso: el CI solo prueba lo que tiene pruebas, y la IA puede describir con convicción algo incorrecto;
    * además, `AGENTS.md` exige autorización explícita para commits, push, merge y publicaciones;
    * si se configura la protección de `main` con el estado `Verificar` obligatorio, impediría integrar código que falla, pero no reemplaza la aprobación de una persona. Al cierre de M5 esa protección no está verificada (ver «Limitaciones pendientes»).

### Cambios en la documentación

* `AGENTS.md`:
    * ubicación de las skills y del registro de Claude Code, con la regla de no duplicar instrucciones;
    * regla de Pull Requests: la IA propone la descripción; abrir, publicar, aprobar y hacer merge son decisiones humanas.
* README: sección «Automatizaciones» (qué se automatiza, cómo y con qué criterio de aceptación) y las carpetas de skills en el árbol.
* `CHANGELOG.md`: no se modificó. La skill es una herramienta interna del equipo, sin efecto para quien usa o despliega el proyecto.

No se modificó código de producción ni pruebas.

## Paso 11: ejecución real de `/describir-pr main`

### Ejecución

* La ejecutó el equipo en Claude Code, con `/describir-pr main`, sobre `feature/m5-automatizacion` cuando su último commit era `7f5cb24`, antes de abrir el Pull Request.
* La skill siguió `.agents/skills/describir-pr/SKILL.md`:
    * `git fetch origin main`; `rev-list` dio `0 6`: la rama estaba al día con la base y aportaba 6 commits, sin cambios sin commit;
    * leyó los commits, `diff --stat`, `--name-status` y el diff de los archivos de código, configuración, workflow y changelog, junto con la bitácora;
    * ejecutó `npm run check` (correcto: web 12/12, API 131/131, build y `"valid": true`) y `npm run test:integration --workspace api` (96/96 sobre `feria_andina_test`).
* Resultado, en el formato de la skill:
    * análisis: 45 archivos clasificados por tipo; observó que `80126d8` mezcla el endpoint con el traslado de pruebas y que `68659ce` (`docs`) agrega pruebas, dependencias y un cambio en `npm run check`, sin proponer reescribirlos;
    * título propuesto: `feat(api): add product catalog, OpenAPI contract and CI quality checks`;
    * descripción con «Qué cambia», «Por qué», «Cómo probarlo», «Riesgos y limitaciones» y «Evidencias de verificación». El CI figuraba como «Pendiente»;
    * revisión humana: dependencias y lockfile, workflow y permisos, `shared/validation.ts`, contrato OpenAPI, cambio del mínimo de Node y de `npm run check`, versión y changelog, datos de prueba ficticios;
    * datos faltantes: estado del CI, si el cambio de requisitos es incompatible, nota sobre los dos commits y una línea en blanco dentro de una lista de `CHANGELOG.md`.
* No inventó resultados: las evidencias citadas eran los comandos de esa sesión o la bitácora, y el CI quedó pendiente. No abrió el Pull Request ni ejecutó operaciones de Git que escriban.

### Uso en el Pull Request #1

Pull Request: https://github.com/Alkemy-Session2/Feria/pull/1 (`feature/m5-automatizacion` hacia `main`). La persona autora lo abrió y publicó su descripción. Según la página del Pull Request, consultada al cierre del módulo:

* La descripción publicada tiene las secciones «Qué cambia», «Por qué», «Cómo probarlo» y «Riesgos y limitaciones». Su contenido coincide en lo esencial con la propuesta, incluida la nota sobre los dos commits que mezclan cambios.
* Diferencias con la propuesta:
    * el título publicado es «Feature/m5 automatizacion», el que GitHub genera desde la rama, y no el propuesto en formato Conventional Commits;
    * no incluye la sección «Evidencias de verificación»;
    * en «Riesgos y limitaciones» figura la demostración RED/GREEN como pendiente, porque se publicó antes de hacerla.
* Revisiones: la página indica «No reviews». No hay aprobaciones registradas.
* Los motivos de los cambios que la persona autora hizo a la propuesta no quedaron registrados: a completar por el autor.

## Paso 12: demostración RED/GREEN en GitHub Actions

### Procedimiento

* Prueba elegida: «suma varios productos válidos», en `web/src/carrito/calcularTotal.test.ts`, que espera `24.95` (10 × 2 + 5,5 × 0,9).
* RED: se cambió solo el valor esperado de la aserción, de `24.95` a `24.96`, sin tocar código de producción. Antes del commit se verificó en local:
    * `npm run lint` y `npm run typecheck`: correctos;
    * `npm run test --workspace web`: 1 prueba falla y 11 pasan, de 12; el error es `expected 24.95 to be 24.96`.
* GREEN: se restauró `24.95`. El archivo quedó idéntico a su versión de `7f5cb24`. Antes del commit se verificó en local:
    * `npm run check`: correcto, con lint, typecheck, web 12/12, API 131/131, build y `"valid": true`;
    * `npm run test:integration --workspace api`: 96/96, sin omitidas.
* Commits:
    * `cfc200c test(web): intentionally fail assertion for CI demonstration`;
    * `da440b0 test(web): restore assertion after CI demonstration`.

### Evidencias de GitHub Actions

Workflow CI (`ci.yml`), job «Verificar», evento `pull_request` del Pull Request #1. Las duraciones del job son las informadas por el equipo; la página de cada ejecución muestra además la duración total de la ejecución.

| Ejecución | Commit | Resultado | Duración del job | Duración total | Enlace |
|---|---|---|---|---|---|
| GREEN inicial (apertura del PR) | `7f5cb24` | Éxito, 1/1 checks | 31 s | 34 s | https://github.com/Alkemy-Session2/Feria/actions/runs/48703421491 |
| RED | `cfc200c` | Falla, 0/1 checks | 43 s | 47 s | https://github.com/Alkemy-Session2/Feria/actions/runs/48704001688 |
| GREEN final | `da440b0` | Éxito, 1/1 checks | 30 s | 33 s | https://github.com/Alkemy-Session2/Feria/actions/runs/48704286745 |

* En la ejecución RED, las anotaciones de GitHub señalan `web/src/carrito/calcularTotal.test.ts`, línea 22: `suma varios productos válidos`, `expected 24.95 to be 24.96`. El paso termina con `Process completed with exit code 1`.
* Las anotaciones apuntan al paso 8 del job. Por el orden del workflow, ese paso es «Pruebas unitarias, HTTP y de seguridad» (`npm test`). Es una deducción: el nombre del paso no se ve en la página pública sin iniciar sesión.
* Como el job se detiene en el primer paso que falla, en RED no se ejecutaron integración, build ni la validación de OpenAPI.

### Qué demuestra y qué no

* Demuestra que el pipeline detecta una prueba que falla en un Pull Request a `main` y que vuelve a pasar cuando se corrige, con los mismos scripts que se ejecutan en local.
* No demuestra que el merge haya quedado bloqueado durante RED. No hay evidencia de que `main` tenga protección con el estado `Verificar` obligatorio, y la página del Pull Request consultada no muestra el estado del merge.
* Los commits `cfc200c` y `da440b0` quedan en el historial de la rama. No se reescriben porque ya están publicados.

## Paso 13: revisión final de M5

Revisión de los cambios de `feature/m5-automatizacion` respecto de `origin/main` (8 commits, `0 8` en `rev-list` después de `git fetch`). No se modificó código de producción ni pruebas.

| Tema | Resultado |
|---|---|
| Seguridad del código | `hostPermitido` sin cambios y registrado antes de las rutas; la ruta nueva queda detrás de él. `GET /api/productos` usa SQL parametrizado, no selecciona la cantidad de stock y valida la query de forma estricta. `shared/validation.ts` agrega mensajes controlados y la raíz `query`; los `details` no incluyen valores recibidos. |
| Regresiones | Las pruebas movidas solo cambian sus imports y pasan `productosRepository` a `createApp`. Local: `npm run check` correcto (web 12/12, API 131/131) e integración 96/96. CI: GREEN final en `da440b0`. |
| Dependencias | Solo de desarrollo: ESLint 10 y sus plugins, `typescript` 6.0.3 (solo para typescript-eslint), `@seriousme/openapi-schema-validator`, `ajv`, `ajv-formats` y `yaml`. Todas las entradas del lockfile se resuelven desde `registry.npmjs.org` con `integrity`, salvo los workspaces propios. `npm audit`: 0 vulnerabilidades. |
| Contrato OpenAPI | `docs/openapi.yaml` (OpenAPI 3.1) documenta `/api/productos`, `/api/pedidos`, `/api/pedidos/{id}` y `/api/pedidos/{id}/estado`, con `HEAD` y `OPTIONS`. `openapi:validate` da `"valid": true`, y la prueba de contrato está en `test:integration`. Sin cambios en `docs/modulo2/api-pedidos.md`. |
| Workflow | Solo `pull_request` hacia `main` (no `pull_request_target`), `permissions: contents: read`, `persist-credentials: false`, acciones fijadas por SHA de 40 caracteres, `timeout-minutes: 15`, `concurrency` por Pull Request y sin `secrets.`. Las credenciales del servicio PostgreSQL son ficticias y solo valen dentro del runner. No se verificó que cada SHA corresponda a la etiqueta del comentario. |
| Secretos y `.env` | El único archivo `.env*` versionado es `api/.env.example`, con valores ficticios. Ningún `.env` aparece agregado en el historial. `.gitignore` excluye `.env`, `.env.*` y claves. Sin patrones de tokens o claves privadas en el diff. |
| Versión | `0.1.0` en los tres `package.json`, en las entradas de la raíz, `web` y `api` de `package-lock.json` y en `info.version` de `docs/openapi.yaml`. Sin tags ni releases creados. |
| `CHANGELOG.md` | Se quitó la línea en blanco que cortaba la lista de `Added`. `[Unreleased]` se mantiene hasta que se autorice la publicación. |
| Bitácora | Paso 10: la frase sobre la protección de `main` se cambió a condicional, porque esa protección no está verificada. |

Estos cambios de documentación se registraron en el commit `97bb0ed docs: record CI demonstration and final M5 review`, el noveno del Pull Request #1.

## Paso 14: preparación de la versión 0.1.0

### Última ejecución del pipeline

| Commit | Resultado | Duración del job | Enlace |
|---|---|---|---|
| `97bb0ed` | Éxito | 39 s, informada por el equipo | https://github.com/Alkemy-Session2/Feria/actions/runs/48704787090 |

### Decisión humana

Pasar los cambios de `[Unreleased]` a `[0.1.0] - 2026-12-11`. El 11 de diciembre de 2026 es la fecha prevista de publicación. Se conserva una sección `[Unreleased]` vacía.

### Cambios

* `CHANGELOG.md`:
    * `[Unreleased]` vacía, seguida de `[0.1.0] - 2026-12-11` con las secciones `Added` y `Security` existentes, sin cambios en sus entradas;
    * la introducción de la versión ya no dice «prevista como `0.1.0`».
* Decisión humana: el tag oficial será `v0.1.0`. Al final de `CHANGELOG.md` se agregaron los enlaces de Keep a Changelog:
    * `[Unreleased]`: comparación `v0.1.0...HEAD`;
    * `[0.1.0]`: release del tag `v0.1.0`.
  Ambos enlaces darán 404 hasta que se cree el tag y la release.
* README: la línea de versión dice «Versión: `0.1.0`», sin indicar si está publicada.

### Verificación

| Verificación | Resultado |
|---|---|
| Consistencia de versiones | `0.1.0` en los tres `package.json`, en `package-lock.json` (raíz, `web` y `api`) y en `info.version` de `docs/openapi.yaml` |
| Cambios pendientes | Solo `CHANGELOG.md`, `README.md` y esta bitácora; sin cambios en código de producción, pruebas ni configuración |
| `npm run check` | Correcto: lint, typecheck, web 12/12, API 131/131, build y `"valid": true` |
| Tags y releases | No se crearon. La versión `0.1.0` no está publicada. |

Esta tabla refleja el estado al preparar la versión. Los cambios de este paso se registraron en el commit `f8a4823 chore(release): finalize changelog for version 0.1.0`, el décimo del Pull Request #1. La publicación posterior se registra en el Paso 15.

## Paso 15: merge, tag y publicación de `v0.1.0`

Actualización documental posterior a la publicación de `v0.1.0`. Las operaciones de Git y de GitHub (merge, tag y release) las hizo el equipo manualmente. Esta sección solo las registra, a partir de los datos que confirmó el equipo, del repositorio local después de `git fetch origin --tags` y de las páginas públicas de GitHub. No se modificó código, dependencias, versiones, changelog ni workflows.

### Pipeline final

| Commit | Resultado | Duración | Enlace |
|---|---|---|---|
| `f8a4823` | Éxito; evento `pull_request` | Job «Verificar» 29 s; ejecución completa 31 s | https://github.com/Alkemy-Session2/Feria/actions/runs/48705480811 |

### Merge del Pull Request #1

* Estado: integrado en `main`. Según la página del Pull Request, JoaquinZerpa integró los 10 commits de `feature/m5-automatizacion` el 11 de diciembre de 2026, con «1 check passed».
* Commit de integración: `b0cd1ff2cefe710ec583043f41232ef8d75890fa`, con el mensaje `feat: complete M5 development automation and CI`.
    * Es un merge commit con dos padres: `cb21177` (el `main` anterior) y `f8a4823` (el último commit de la rama).
    * Los commits de la rama, incluidos `cfc200c` y `da440b0` de la demostración RED/GREEN, se conservan en el historial.
    * Después de `git fetch`, `main` local coincide con `origin/main` (`0 0` en `rev-list`).
* El título del Pull Request sigue siendo «Feature/m5 automatizacion», pero el mensaje del commit de integración sigue Conventional Commits.
* Revisiones: la página del Pull Request indica «No reviews». No hay registro de una revisión ni de una aprobación de otra persona.

### Tag y release

* Tag anotado `v0.1.0`, que apunta a `b0cd1ff`. Fecha del tag: 2026-12-11. Mensaje: «Feria Andina v0.1.0». Verificado en local con `git for-each-ref`.
* Release «Feria Andina v0.1.0», publicada el 2026-12-11 por JoaquinZerpa: https://github.com/Alkemy-Session2/Feria/releases/tag/v0.1.0
* Tipo: Pre-release, porque el proyecto todavía no está preparado para producción. La API no tiene autenticación y solo debe usarse en local. Las notas de la release lo indican.
* Coincide con lo ya registrado:
    * `CHANGELOG.md` tiene `[0.1.0] - 2026-12-11` y los enlaces de comparación con `v0.1.0`, que ahora tienen destino;
    * la versión es `0.1.0` en los `package.json`, el lockfile y `docs/openapi.yaml`.

### Tareas de M5 completadas

| Tarea | Estado | Evidencia |
|---|---|---|
| Ejecutar el pipeline en GitHub | Completada | Ejecuciones de los Pasos 12, 14 y 15 |
| Demostración RED/GREEN | Completada | Paso 12 |
| Merge del Pull Request #1 | Completada | Commit `b0cd1ff` |
| Publicar `0.1.0` (tag `v0.1.0` y release) | Completada, como Pre-release | Tag anotado y release |

## Limitaciones pendientes

* `GET /api/productos` no tiene autenticación ni límite de peticiones, como el resto de la API.
* La paginación por desplazamiento puede saltear o repetir productos si el catálogo cambia entre páginas, y su costo crece con el desplazamiento.
* El orden alfabético depende de la intercalación de la base; las pruebas usan nombres sin acentos para no depender de ella.
* La verificación desde un clon limpio se hizo en Ubuntu 24.04; Windows y macOS no se verificaron desde un clon limpio. La versión del servidor PostgreSQL de esa verificación no se registró.
* La prueba de contrato no está en `npm run check` porque necesita PostgreSQL; hay que ejecutar `test:integration`.
* No cubre el `409` por cambio concurrente de estado (D5), que requiere una carrera entre peticiones.
* El enrutamiento sin distinguir mayúsculas y con barra final se mantiene por decisión; queda documentado, no restringido.
* Pendientes después de M5:
    * protección de `main`: no hay evidencia de que esté configurada ni de que exija el estado `Verificar`. No se puede afirmar que un fallo del pipeline bloquee el merge;
    * revisión humana cruzada: el Pull Request #1 se integró sin revisiones registradas («No reviews»). Exigir la aprobación de otra persona antes del merge sigue pendiente;
    * el título del Pull Request #1 no sigue Conventional Commits. No afecta al historial, porque el commit de integración sí lo sigue. No se volvió a verificar si la descripción se actualizó con las evidencias RED/GREEN.
* Completados en M5, según el Paso 15: ejecutar el pipeline en GitHub, la demostración RED/GREEN, el merge del Pull Request #1 y la publicación de `v0.1.0` como Pre-release.
* El CI solo ejecuta Node.js 22.x; las versiones 24 y 26 admitidas por `engines` no se verifican en el pipeline.
* Solo `describir-pr` se puede invocar con `/` en Claude Code; las otras skills no tienen registro en `.claude/skills/`.
* TypeScript 6.0.3 convive con TypeScript 7 hasta que typescript-eslint admita una versión estable de TypeScript 7.

## Enlaces de entrega

| Entregable | Enlace o referencia |
|---|---|
| Pull Request #1 (integrado) | https://github.com/Alkemy-Session2/Feria/pull/1 |
| Commit de integración en `main` | `b0cd1ff2cefe710ec583043f41232ef8d75890fa` |
| Release `v0.1.0` (Pre-release, 2026-12-11) | https://github.com/Alkemy-Session2/Feria/releases/tag/v0.1.0 |
| Pipeline GREEN inicial (`7f5cb24`) | https://github.com/Alkemy-Session2/Feria/actions/runs/48703421491 |
| Pipeline RED (`cfc200c`) | https://github.com/Alkemy-Session2/Feria/actions/runs/48704001688 |
| Pipeline GREEN (`da440b0`) | https://github.com/Alkemy-Session2/Feria/actions/runs/48704286745 |
| Pipeline final aprobado (`f8a4823`) | https://github.com/Alkemy-Session2/Feria/actions/runs/48705480811 |
| Workflow de CI | `.github/workflows/ci.yml` |
| Especificación OpenAPI | `docs/openapi.yaml` |
| Contrato del catálogo | `docs/modulo5/api-productos.md` |
| Changelog | `CHANGELOG.md` |
| Skill de descripción de Pull Requests | `.agents/skills/describir-pr/SKILL.md` |

Esta bitácora se actualizó después de publicar `v0.1.0`. El Paso 15, los cambios en «Limitaciones pendientes» y esta sección no forman parte del contenido de ese tag.
