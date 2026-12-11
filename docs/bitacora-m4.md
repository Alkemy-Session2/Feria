# Bitácora M4 · Calidad antes del deploy

## Herramienta usada

Claude Code.

## Regla de negocio elegida

Control de stock de la API de pedidos: validación de cantidades, disponibilidad, descuento al crear, reposición al cancelar, transacciones y concurrencia. La implementación probada es la de `feature/m4-calidad` (ver `docs/implementacion-pedidos.md`).

## Cadena de prompts

### Paso 1 · Análisis de casos borde

- Prompt:

  ~~~text
  Comenzaremos el Módulo 4 de Feria Andina: Calidad antes del deploy.

  Estamos trabajando sobre la rama feature/m4-calidad, que contiene la implementación funcional de la API de pedidos con PostgreSQL.

  ## Paso 1 — Análisis de casos borde

  Actuá como un ingeniero de software especializado en QA y pruebas de backend.

  Revisá el código actual, AGENTS.md, las skills existentes y la documentación del proyecto.

  Elegimos el control de stock como regla de negocio principal para las pruebas.

  Analizá:

  - Validación de cantidades.
  - Disponibilidad de stock.
  - Límites mínimos y máximos.
  - Descuento de stock al crear pedidos.
  - Reposición de stock al cancelar pedidos.
  - Pedidos con múltiples productos.
  - Transacciones y rollback.
  - Solicitudes concurrentes.

  Proponé casos borde basados en el comportamiento real del código.

  Para cada caso indicá:

  - Identificador.
  - Escenario.
  - Datos de entrada.
  - Resultado esperado.
  - Justificación.
  - Tipo de prueba: unitaria o integración.
  - Archivo o función que se probaría.

  Además, proponé los tres tests de integración obligatorios con Supertest y una base PostgreSQL de pruebas independiente:

  - POST de un pedido válido: 201.
  - POST de un pedido inválido: 400.
  - POST de un pedido sin stock suficiente: 409.

  Identificá qué funcionalidades no están cubiertas por las pruebas actuales.

  ## Restricciones

  - No escribir tests todavía.
  - No modificar archivos.
  - No instalar dependencias.
  - No configurar Docker.
  - No modificar la base de datos existente.
  - No realizar refactors ni correcciones.
  - No ejecutar git add, commit, push ni merge.

  Presentá únicamente el diagnóstico y la propuesta de casos de prueba.

  Esperá mi revisión y aprobación antes de implementar los tests.
  ~~~

- Resultado:
  - Diagnóstico del flujo real del stock: validación con Zod, duplicados en el service, bloqueo del catálogo, reglas en `construir`, comprobación y descuento de stock en el repositorio, traducción a `409` y reposición en `cancelar`.
  - Observaciones sobre el comportamiento real, sin cambiar código:

    | Id | Observación |
    |---|---|
    | O1 | `AMOUNT_OUT_OF_RANGE` (`422`) se evalúa antes que el stock (`409`). |
    | O2 | La segunda de dos cancelaciones simultáneas puede recibir cualquiera de los dos mensajes de `409`, según cuándo lea el estado. |
    | O3 | Reponer stock por encima del máximo hace fallar el `CHECK`: `500` y rollback. |
    | O4 | Si falta stock, la transacción termina con `COMMIT` sin escrituras, en lugar de `ROLLBACK`; no hay diferencia observable. |
    | O5 | El script `test` de la API no era recursivo (`src/*.test.ts`). |

  - Casos propuestos (44 casos o grupos): A1–A11 (cantidades), B1–B14 (disponibilidad y precedencia), C1–C4 (límites), D1–D4 (descuento), E1–E9 (reposición), F1–F6 (transacciones) y G1–G6 (concurrencia), más los tres obligatorios T1–T3.
  - Cobertura previa: la API tenía una sola prueba (`app.test.ts`, el `404` de una ruta inexistente). No se probaban la validación, el dominio, el service, los endpoints, el repositorio, las migraciones, la configuración ni la concurrencia.

### Paso 2 · Revisión humana e implementación

- Prompt:

  ~~~text
  Revisé la propuesta de casos borde y apruebo parcialmente el diagnóstico.

  ### Casos unitarios aprobados

  A1–A9, B8, B13, C3, E8 y E9.

  ### Casos de integración aprobados

  T1, T2, T3, B1, B2, B3, B9, D2, E1, E3, E4, E6, F1, G1 y G4.

  En E1, comprobá la reposición individual de cada producto utilizando cantidades diferentes.

  ### Revisión crítica

  - A10 queda fuera del alcance inicial porque evalúa la interpretación de JSON más que el control de stock.
  - B4 ya está cubierto por T3.
  - B10 es redundante respecto de B2.
  - F6 duplica C4.
  - C4 queda pospuesto por requerir una modificación artificial extrema del stock.
  - G5 tiene un resultado esperado incorrecto: confirmar y cancelar podrían responder ambos 200 si la cancelación lee el estado confirmado. No implementar ese caso todavía.
  - Los demás casos quedan pendientes de priorización, no descartados definitivamente.

  Como caso adicional propio, proponé una prueba de rollback que provoque un fallo después de que se haya ejecutado una modificación real de stock dentro de la transacción. Evaluá cómo hacerlo exclusivamente en la base de pruebas, sin modificar el código productivo. Presentá primero su diseño.

  ### Infraestructura aprobada

  - Supertest y @types/supertest como dependencias de desarrollo.
  - PostgreSQL con una base independiente llamada feria_andina_test.
  - TEST_DATABASE_URL en api/.env y un valor ficticio en .env.example.
  - Verificar la identidad real de la base antes de ejecutar cualquier operación destructiva. Debe ser feria_andina_test.
  - Nunca utilizar DATABASE_URL como alternativa para ejecutar pruebas.
  - Migraciones reales sobre la base de pruebas.
  - Fixtures independientes del seed de desarrollo.
  - Limpieza y aislamiento entre pruebas.
  - Cierre correcto del pool.
  - Ejecución en serie de las pruebas que comparten la base.
  - Tests unitarios recursivos y tests de integración mediante scripts separados.
  - Incorporar cobertura de código, verificando su compatibilidad con TypeScript y tsx.

  ### Implementación

  Implementá los casos aprobados utilizando node:test y Supertest, manteniendo las convenciones actuales del proyecto.

  En las pruebas de integración verificá tanto las respuestas HTTP como los datos persistidos y el stock resultante.

  Para las pruebas concurrentes, verificá invariantes y evitá depender de tiempos arbitrarios.

  Creá docs/bitacora-m4.md con la estructura exigida por la actividad. Registrá los casos propuestos, aceptados, descartados, corregidos y las decisiones humanas. No inventes resultados de ejecución.

  Ejecutá las pruebas disponibles y generá el reporte de cobertura. Identificá qué archivos, ramas y funcionalidades siguen sin probarse.

  ### Restricciones

  - No modificar la lógica de negocio para conseguir que los tests pasen.
  - Si encontrás un defecto, informalo antes de corregirlo.
  - No realizar refactors todavía.
  - No comenzar la auditoría de seguridad.
  - No incorporar Docker.
  - No acceder ni modificar la base de desarrollo.
  - No mostrar credenciales.
  - No ejecutar git add, commit, push ni merge.

  Presentá los archivos creados y modificados, los comandos de ejecución, los resultados reales y las limitaciones pendientes.
  ~~~

#### Clasificación de los casos

| Estado | Casos | Motivo |
|---|---|---|
| Aceptados, unitarios | A1–A9, B8, B13, C3, E8, E9 | Decisión del equipo. |
| Aceptados, integración | T1–T3, B1–B3, B9, D2, E1, E3, E4, E6, F1, G1, G4 | Decisión del equipo. |
| Descartados del alcance inicial | A10 | Evalúa la interpretación de JSON más que el control de stock. |
| Descartados por redundancia | B4, B10, F6 | B4 ya lo cubre T3; B10 repite B2; F6 duplica C4. |
| Pospuestos | C4 | Requiere una modificación artificial extrema del stock. |
| Corregidos (no implementados) | G5 | El resultado esperado propuesto era incorrecto (ver abajo). |
| Ajustados | E1 | Debe comprobar la reposición de cada producto con cantidades diferentes. |
| Pendientes de priorización | A11, B5–B7, B11, B12, B14, C1, C2, D1, D3, D4, E2, E5, E7, F2–F5, G2, G3, G6 | No descartados definitivamente. |

Corrección de G5: la propuesta afirmaba que, al confirmar y cancelar a la vez un pedido `pendiente`, solo una petición podía responder `200`. El equipo detectó que, si la confirmación se aplica primero y la cancelación lee después el estado `confirmado`, la transición `confirmado → cancelado` también está permitida, así que ambas pueden responder `200`. El caso no se implementa hasta redefinir su resultado esperado.

#### Implementación

| Archivo | Contenido |
|---|---|
| `api/src/modules/pedidos/pedidos.schemas.test.ts` | A1–A9. |
| `api/src/modules/pedidos/pedido.calculation.test.ts` | C3. |
| `api/src/modules/pedidos/pedidos.service.test.ts` | B8, B13, E8 y E9, con un doble del repositorio (`mock.fn`) definido en la prueba. |
| `api/src/modules/pedidos/pedidos.integration.test.ts` | T1–T3, B1–B3, B9, D2, E1, E3, E4, E6, F1, G1 y G4, con Supertest, `createApp` y el repositorio real de PostgreSQL. |
| `api/src/test-support/testDatabase.ts` | Helper de la base de pruebas, excluido de la compilación. |

Detalles:
- La base de pruebas:
  - Solo se usa `TEST_DATABASE_URL`; si falta, las pruebas fallan con un mensaje que no incluye la cadena de conexión.
  - Antes de migrar y antes de cada limpieza se verifica con `current_database()` que la base sea `feria_andina_test`.
  - Las migraciones reales se aplican con la API programática de `node-pg-migrate`, sobre la misma conexión verificada.
- Los datos:
  - Cada prueba empieza con `TRUNCATE` de las cuatro tablas y carga sus propios datos ficticios (una cooperativa y tres productos con stock 10, 1 y 0), independientes del seed de desarrollo.
  - El pool se cierra en `after`.
- E1 crea un pedido con 3 unidades de P1 y 1 de P2, comprueba el stock intermedio (7 y 0) y la reposición individual (10 y 1).
- F1 provoca el fallo inyectando un `generateId` que repite el mismo UUID: la segunda línea viola la clave primaria de `lineas_pedido` después de insertar el pedido. Además comprueba que el registro del `500` contiene solo el código, el método y el patrón de ruta.
- Las pruebas concurrentes (G1, G4) lanzan las peticiones con `Promise.all` y verifican invariantes sin esperas ni tiempos:
  - Qué códigos de estado aparecen, sin importar su orden.
  - El stock final y la cantidad de pedidos y líneas.
  - En G4, cualquiera de los dos mensajes de `409` (O2).
- No se modificó la lógica de negocio.

Scripts de `api/package.json`:

| Script | Ejecuta |
|---|---|
| `test` | Unitarias recursivas: `src/**/!(*.integration).test.ts`. |
| `test:integration` | `src/**/*.integration.test.ts`, en serie (`--test-concurrency=1`), cargando `api/.env`. |
| `test:coverage` | Todas las pruebas, en serie, con `--experimental-test-coverage` y excluyendo del reporte las pruebas y `src/test-support/`. |

Compatibilidad de la cobertura: se verificó en un proyecto temporal fuera del repositorio que la cobertura nativa de Node 22 con `tsx` informa líneas y ramas sobre los archivos `.ts` originales, y que el patrón con `!(...)` excluye los archivos de integración. No se agregó `c8`.

#### Resultados reales de ejecución

Ejecutados con Node 22.15.0 y la base `feria_andina_test`, en PostgreSQL 18.4 configurado por el equipo.

| Comando | Resultado |
|---|---|
| `npm test --workspace api` | 17 pruebas, 17 aprobadas, 0 fallidas. |
| `npm run test:integration --workspace api` | 15 pruebas, 15 aprobadas, 0 fallidas. Se repitió 5 veces más para detectar resultados intermitentes; las 5 corridas aprobaron las 15 pruebas. |
| `npm run test:coverage --workspace api` | 32 pruebas, 32 aprobadas, 0 fallidas. |
| `npm run check` (raíz) | Tipos, 12 pruebas de web, 17 unitarias de la API y compilación: correctos. |

Que las pruebas concurrentes aprueben confirma los invariantes en esas ejecuciones, pero no garantiza que las peticiones se hayan solapado en la base en cada corrida.

#### Cobertura

Reporte de `test:coverage`, que combina las pruebas unitarias y las de integración:

| Archivo | Líneas % | Ramas % | Funciones % |
|---|---|---|---|
| `app.ts` | 100,00 | 100,00 | 100,00 |
| `infrastructure/persistence/postgres/pedidos.postgres.repository.ts` | 81,69 | 81,40 | 100,00 |
| `modules/pedidos/pedido.calculation.ts` | 95,74 | 85,71 | 100,00 |
| `modules/pedidos/pedido.mapper.ts` | 50,00 | 100,00 | 100,00 |
| `modules/pedidos/pedido.model.ts` | 96,15 | 100,00 | 100,00 |
| `modules/pedidos/pedidos.controller.ts` | 88,89 | 100,00 | 75,00 |
| `modules/pedidos/pedidos.routes.ts` | 100,00 | 100,00 | 100,00 |
| `modules/pedidos/pedidos.schemas.ts` | 98,65 | 100,00 | 100,00 |
| `modules/pedidos/pedidos.service.ts` | 93,62 | 87,88 | 93,75 |
| `shared/errors/AppError.ts` | 67,16 | 100,00 | 100,00 |
| `shared/errors/errorStatus.ts` | 89,47 | 100,00 | 100,00 |
| `shared/middlewares/errorHandler.ts` | 84,27 | 61,90 | 100,00 |
| `shared/middlewares/notFound.ts` | 71,43 | 100,00 | 100,00 |
| `shared/middlewares/requireJson.ts` | 83,33 | 66,67 | 100,00 |
| `shared/validation.ts` | 85,71 | 85,19 | 100,00 |
| Total | 85,50 | 84,34 | 97,33 |

Limitaciones de la medición:
- La cobertura de Node es experimental.
- Con TypeScript marca como no cubiertas algunas líneas que no generan código: imports de tipos, interfaces, uniones de tipos, comentarios y firmas. Por ejemplo, las líneas 1–24 de `AppError.ts` o las interfaces de `pedido.mapper.ts`. Por eso el porcentaje de líneas subestima la cobertura real; el de ramas y el de funciones son más representativos.
- Solo aparecen los archivos cargados durante las pruebas. `infrastructure/config.ts`, `persistence/postgres/pool.ts`, `server.ts`, `seeds/dev.seed.ts` y las migraciones de bajada no se ejecutan en ninguna prueba y no figuran en el reporte.

#### Funcionalidades, archivos y ramas sin probar

| Área | Sin probar |
|---|---|
| Repositorio | Conversión de un `bigint` fuera de rango (líneas 66–67); `ROLLBACK` fallido que descarta el cliente (133–134); defensa `rowCount` del descuento (231–232); `actualizarEstado` con conflicto concurrente (256). |
| Service | `COOPERATIVE_UNAVAILABLE`, `PRODUCT_UNAVAILABLE`, `PRODUCT_COOPERATIVE_MISMATCH` (líneas 36–51), `ORDER_NOT_FOUND` y `obtenerPedido`. |
| Endpoints | `GET /api/pedidos/:id` (controller `obtener`). |
| Cálculo | Validación defensiva de `comprobarLinea` (17–18). |
| HTTP | `415` de `requireJson`; errores del parser (`400 INVALID_JSON`, `413`); `URIError` del router; rama `headersSent` del `errorHandler`. |
| Validación | Claves desconocidas, `__proto__` y errores en la raíz del cuerpo (`validation.ts`, 23–24, 55–56 y 84–95). |
| Infraestructura | `loadConfig`, el pool, el inicio y apagado de `server.ts`, el seed y las migraciones de bajada. |
| Stock | Los casos pendientes de priorización, entre ellos el pospuesto C4 y el corregido G5. |

#### Defectos encontrados

Ninguno en la lógica de negocio: los casos aprobados pasaron sin modificar el código productivo. Las observaciones O1–O4 describen comportamientos actuales, no defectos. La O5 (script no recursivo) se resolvió con el script `test` aprobado.

#### Caso adicional: rollback después de modificar el stock (diseño, sin implementar)

- Objetivo: provocar un fallo después de que el `UPDATE` de stock de `crear` ya se ejecutó dentro de la transacción, y comprobar que el pedido, las líneas y el stock se revierten.
- Problema: en `crear`, el descuento de stock es la última sentencia antes del `COMMIT`, así que no hay otra sentencia productiva que pueda fallar después.
- Mecanismo propuesto, solo en la base de pruebas y sin tocar código productivo:
  - En la prueba, después de verificar la identidad de la base, crear una función que lance un error con un `SQLSTATE` propio.
  - Asociarla a un `CONSTRAINT TRIGGER ... AFTER UPDATE OF stock ON productos DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (NEW.id = '<producto de la prueba>')`.
  - Al ser diferido, el trigger se ejecuta en el `COMMIT`, cuando el stock ya se modificó. El `COMMIT` falla, `enTransaccion` intenta el `ROLLBACK` y propaga el error, y la API responde `500`.
- Verificación:
  - La respuesta es `500 INTERNAL_ERROR`.
  - No hay pedidos ni líneas, y el stock de todos los productos del pedido, incluido el que disparó el trigger, sigue en su valor inicial.
  - El registro del `500` es el controlado.
- Aislamiento:
  - El `WHEN` limita el trigger a un producto exclusivo de la prueba.
  - El trigger y la función se eliminan en `context.after`, con `DROP ... IF EXISTS`, porque `TRUNCATE` no los borra.
- A verificar al implementarlo: que el usuario de la base de pruebas tenga permiso para crear funciones y triggers sobre las tablas, cosa que se espera porque es su dueño; y que el `ROLLBACK` posterior a un `COMMIT` fallido no genere un error adicional.
- Estado: aprobado e implementado en el Paso 3 como caso R1.

### Paso 3 · Rollback en el COMMIT y cierre de la etapa

- Prompt:

  ~~~text
  Apruebo los resultados del Paso 1 y la propuesta adicional de rollback después de modificar el stock.

  Implementá únicamente los siguientes ajustes para cerrar esta etapa:

  1. Agregá la prueba de integración de rollback mediante un constraint trigger diferido en PostgreSQL que provoque un error durante el COMMIT.

  2. Verificá que:
     - La respuesta sea 500 INTERNAL_ERROR.
     - No queden pedidos ni líneas persistidos.
     - El stock de todos los productos conserve su valor inicial.
     - El trigger y su función se eliminen incluso si la prueba falla.
     - Todas las operaciones se ejecuten exclusivamente sobre feria_andina_test.

  3. Ejecutá nuevamente las pruebas unitarias, de integración, cobertura y npm run check.

  4. Guardá un reporte de cobertura real en docs/evidencias/m4/coverage-api.txt, sin incluir credenciales ni información sensible.

  5. Actualizá docs/bitacora-m4.md con los resultados reales, el caso adicional aprobado y las limitaciones de la herramienta de cobertura.

  6. Actualizá únicamente las referencias desactualizadas de las skills relacionadas con la existencia de pruebas y los comandos disponibles.

  No implementes los demás casos pendientes. La cobertura actual es suficiente para el alcance de esta actividad.

  No modifiques la lógica de negocio, no realices refactors, no comiences la auditoría de seguridad y no incorpores Docker.

  No ejecutes git add, commit, push ni merge.

  Presentá un resumen final de los resultados.
  ~~~

#### Caso R1 (aprobado): rollback después de descontar el stock

| Aspecto | Implementación |
|---|---|
| Archivo | `api/src/modules/pedidos/pedidos.integration.test.ts`, prueba `R1`. |
| Fallo | `CONSTRAINT TRIGGER prueba_m4_fallo_en_commit AFTER UPDATE OF stock ON productos DEFERRABLE INITIALLY DEFERRED`, con `WHEN` limitado a un producto exclusivo de la prueba. Su función lanza una excepción cuando PostgreSQL evalúa el trigger en el `COMMIT`. |
| Pedido | 2 unidades de P1 y 3 del producto exclusivo (stock 5). |
| Comprobaciones | `500 INTERNAL_ERROR` con el cuerpo genérico; ningún pedido ni línea; stock inicial de los cuatro productos (10, 5, 1 y 0); registro del `500` limitado al código, el método y el patrón de ruta. |
| Momento del fallo | Un espía de prueba sobre `pg.Client.prototype.query`, que se restaura al terminar, registra cómo terminó cada sentencia. La prueba exige que el `UPDATE` de stock haya terminado sin error y que la única sentencia fallida sea `COMMIT`. |
| Base de pruebas | El trigger y la función se crean y eliminan con `ejecutarEnBaseDePruebas`, que verifica `current_database() = 'feria_andina_test'` en la misma conexión antes de ejecutar el SQL. |
| Limpieza | Se registra en `context.after` antes de crear nada; elimina el trigger y la función con `DROP ... IF EXISTS` y comprueba en `pg_trigger` y `pg_proc` que no quedaron. La creación también empieza con esos `DROP`, por si quedaron restos de una ejecución interrumpida. |
| Limpieza ante fallos | Se verificó con un archivo de prueba temporal, ya eliminado, que creaba el mismo trigger y fallaba a propósito: había 1 trigger después de crearlo y 0 triggers y 0 funciones después de la limpieza. |

No se modificó la lógica de negocio ni el esquema de migraciones: el trigger existe solo durante la prueba y solo en `feria_andina_test`.

#### Documentación y skills

- Evidencia de cobertura: `docs/evidencias/m4/coverage-api.txt`, generado a partir de la salida real de `test:coverage`; se verificó que no contiene cadenas de conexión ni credenciales.
- Skills `debug-error`, `nuevo-endpoint` y `refactor-seguro`: solo se actualizaron las referencias a las pruebas existentes y a los scripts `test`, `test:integration` y `test:coverage`.

#### Resultados reales de ejecución

Node 22.15.0 y PostgreSQL 18.4 (versión consultada a la base `feria_andina_test`).

| Comando | Resultado |
|---|---|
| `npm test --workspace api` | 17 pruebas, 17 aprobadas, 0 fallidas. |
| `npm run test:integration --workspace api` | 16 pruebas, 16 aprobadas, 0 fallidas, en cada una de 5 ejecuciones consecutivas. |
| `npm run test:coverage --workspace api` | 33 pruebas, 33 aprobadas, 0 fallidas. |
| `npm run check` (raíz) | Correcto: tipos, 12 pruebas de web, 17 unitarias de la API y compilación. |

#### Cobertura

El reporte completo está en `docs/evidencias/m4/coverage-api.txt`. Totales: 85,50 % de líneas, 84,43 % de ramas y 97,33 % de funciones. Respecto del Paso 2, las ramas del repositorio pasaron de 81,40 % a 81,82 %. Las funcionalidades y ramas sin probar no cambiaron (sección «Funcionalidades, archivos y ramas sin probar» del Paso 2). El equipo consideró la cobertura suficiente para el alcance de esta actividad.

#### Limitaciones de la herramienta de cobertura

- `--experimental-test-coverage` es experimental en Node 22.
- Con TypeScript ejecutado por `tsx`, la cobertura se calcula sobre el JavaScript transformado y se traduce con source maps. Las líneas que no generan código (imports de tipos, interfaces, uniones de tipos, comentarios y algunas firmas) aparecen como no cubiertas, así que el porcentaje de líneas subestima la cobertura real.
- Los porcentajes de líneas no fueron estables entre ejecuciones de archivos que no cambiaron: entre el Paso 2 y el Paso 3, `pedido.mapper.ts` pasó de 50,00 % a 47,62 %, `pedido.model.ts` de 96,15 % a 98,08 %, `notFound.ts` de 71,43 % a 85,71 % y `requireJson.ts` de 83,33 % a 79,17 %. Esas variaciones salen de la atribución de líneas de la herramienta, no de cambios en las pruebas de esos archivos. Las cifras de ramas y funciones son más confiables para comparar.
- El reporte incluye solo los archivos cargados durante las pruebas: `config.ts`, `pool.ts`, `server.ts`, el seed y las migraciones de bajada no aparecen.
- La cobertura combina las pruebas unitarias y las de integración, así que requiere la base de pruebas. `npm run check` no mide cobertura.
- No se fijaron umbrales mínimos de cobertura.

#### Limitaciones pendientes

- Siguen sin implementar los casos pendientes de priorización, el C4 pospuesto y el G5 a redefinir, por decisión del equipo.
- Las pruebas concurrentes verifican invariantes, pero no garantizan que las peticiones se hayan solapado en la base en cada ejecución.
- La auditoría de seguridad, los refactors y el resto de las actividades de M4 no se iniciaron.

## Refactors

Archivo analizado: `api/src/infrastructure/persistence/postgres/pedidos.postgres.repository.ts`, con la skill `refactor-seguro`. Los números de línea del diagnóstico son los del archivo antes del primer refactor.

### Diagnóstico de code smells

| Id | Code smell | Ubicación | Problema | Riesgo del refactor | Decisión |
|---|---|---|---|---|---|
| S1 | Listas paralelas de columnas repetidas (Data Clumps / Shotgun Surgery) | `crear`, líneas 197–228 | El array de líneas se recorría 9 veces con `map`, y `productoId` y `cantidad` se calculaban dos veces. Cada columna de `lineas_pedido` aparece en tres listas posicionales que deben coincidir (tipos de `unnest`, alias y parámetros), y un desorden entre columnas del mismo tipo no lo detecta el compilador. | Bajo | Aprobado: primer refactor. |
| S2 | Invariante de orden de bloqueos duplicado en SQL literal | `crear` (166–169) y `cancelar` (279–282) | `WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE` está escrito dos veces; solo un comentario las vincula, y ninguna prueba falla si se desalinean. | Bajo | Pospuesto: impacto menor sobre la mantenibilidad. |
| S3 | Método extenso con varios niveles de abstracción (Long Method) | `crear`, líneas 159–236 | 78 líneas en cuatro pasos numerados que mezclan la orquestación transaccional, la decisión de stock y el armado de parámetros SQL. | Medio-bajo | Aprobado: segundo refactor, implementado. |
| S4 | Responsabilidades mezcladas en el archivo | Filas y mapeos de catálogo (14–31, 72–88), `aEnteroSeguro` y `enTransaccion` (59–70, 115–140), columnas literales de cooperativas (163) | Más de un tercio del archivo no es específico de pedidos. | Bajo | Pospuesto: con un único repositorio, extraerlo sería una abstracción prematura. |

Evaluado y descartado:
- La similitud entre `actualizarEstado` y `cancelar`: uno corre en el pool y el otro en una transacción, y un helper común ocultaría esa diferencia.
- `enTransaccion`: es correcta y la prueban F1 y R1.
- El `COMMIT` sin escrituras cuando falta stock (O4) y la regla de stock dentro del repositorio: son decisiones del contrato aprobado, no smells.

### Refactor 1 · S1: columnas de las líneas preparadas una sola vez

- Cambio:
  - Nueva interfaz privada `ColumnasDeLineas`, con una propiedad con nombre por columna: `ids`, `productoIds`, `posiciones`, `nombresProducto`, `preciosUnitariosCentavos`, `descuentosPb` y `cantidades`.
  - Nueva función privada `columnasDeLineas(lineas)`, que recorre las líneas una sola vez con `forEach` y usa el índice como `posicion`.
  - `crear` la llama una vez antes de las escrituras y reutiliza `productoIds` y `cantidades` en el `INSERT` de líneas y en el `UPDATE` de stock.
- Sin cambios:
  - El texto SQL, el orden y los valores de los parámetros.
  - El orden de las sentencias, la transacción y la verificación de `rowCount`.
  - Las exportaciones, las pruebas y los contratos HTTP.
- Equivalencia:
  - `forEach` recorre en el mismo orden que `map`, así que `posiciones` sigue siendo el índice del array.
  - Los arrays se construyen dentro de la misma transacción, antes del primer `INSERT`, igual que antes.
  - Ahora el `INSERT` y el `UPDATE` reciben las mismas instancias de `productoIds` y `cantidades`. `pg` solo las serializa y no las modifica, así que no hay diferencia observable.
- Verificación del SQL:
  - Un script temporal, fuera del repositorio, llamó a `crear` con un pool falso que registraba cada sentencia y sus parámetros.
  - Usó un pedido de tres líneas con valores distintos en cada columna y en un orden distinto al de los ids.
  - La salida JSON de antes y de después (7 sentencias, de `BEGIN` a `COMMIT`, 3085 bytes) fue idéntica byte a byte.

Resultados reales:

| Comando | Antes | Después |
|---|---|---|
| `npm test` (raíz) | Web 12/12; API 17/17 | Web 12/12; API 17/17 |
| `npm run test:integration --workspace api` | 16/16 | 16/16 |
| `npm run check` | Correcto | Correcto |

Después del refactor pasaron, entre otras, las pruebas de persistencia (T1), descuento de stock (B1, G1), reposición (E1, E6, G4) y rollback (F1, R1).

Limitaciones:
- El archivo crece en 34 líneas (46 agregadas y 12 eliminadas), porque la interfaz explícita y la función ocupan más que los `map` en línea. El beneficio es que cada columna tiene nombre y que las listas compartidas se calculan una vez, no que el archivo sea más corto.
- La correspondencia entre los tipos de `unnest`, el alias y los parámetros sigue siendo posicional dentro del SQL: el refactor nombra los arrays, pero no lo puede verificar el compilador.
- Siguen sin prueba la defensa `rowCount` y los demás puntos listados en la sección «Funcionalidades, archivos y ramas sin probar».
- Commit: `f8e341c` (`f8e341c912a7ef45949a8e9de2b65c060cfd94ca`), `refactor(api): build order line columns once in postgres repository`, realizado por el equipo.

### Refactor 2 · S3: Extract Method en `crear`

- Problema:
  - `crear` ocupaba 76 líneas (195–270 después de S1).
  - Hacía cuatro cosas, marcadas con comentarios numerados: leer y bloquear el catálogo, construir el pedido, comprobar el stock y escribir.
  - El paso 4 mezclaba la secuencia transaccional con el detalle de tres sentencias SQL y sus parámetros, así que para ver el orden de las operaciones había que leer unas 40 líneas de SQL.
- Refactor aplicado: tres funciones privadas, no exportadas, que reciben el mismo `pg.PoolClient` de la transacción.

  | Función | Parámetros | Contenido |
  |---|---|---|
  | `insertarPedido` | `cliente`, `pedido: Pedido` | El `INSERT` en `pedidos`. |
  | `insertarLineas` | `cliente`, `pedidoId`, `columnas: ColumnasDeLineas` | El `INSERT ... SELECT FROM unnest` de las líneas. |
  | `descontarStock` | `cliente`, `columnas`, `actualizadoEn` | El `UPDATE` de stock y la verificación defensiva de `rowCount`, que lanza el mismo error. |

  `crear` conserva la lectura y el bloqueo del catálogo, `construir` y la comprobación de stock previa a las escrituras. Prepara las columnas una sola vez con `columnasDeLineas` (S1) y llama a las tres funciones en el orden original.

- Beneficios:
  - `crear` pasó de 76 a 39 líneas.
  - Su paso 4 se lee como la secuencia de escrituras: insertar el pedido, insertar las líneas y descontar el stock.
  - Cada sentencia tiene un nombre que expresa su propósito, y la verificación `rowCount` queda junto al `UPDATE` que controla.
- Equivalencia:
  - Las sentencias se ejecutan en el mismo orden, con el mismo cliente y dentro del mismo `enTransaccion`.
  - Cada `await` se mantiene, así que un error de cualquier sentencia sigue provocando el `ROLLBACK` y se propaga sin cambios.
  - `insertarLineas` recibe `pedido.id` como `pedidoId`. `descontarStock` recibe `pedido.creadoEn` como `actualizadoEn`, igual que antes.
  - La verificación compara `rowCount` con `columnas.productoIds.length` en lugar de `pedido.lineas.length`. Es el mismo número, porque `columnasDeLineas` agrega un elemento por línea.
  - Para que el SQL quedara idéntico byte a byte, las líneas de continuación de los template literals conservan su indentación original, aunque las funciones extraídas tienen menos anidación.
- Verificación del SQL:
  - Camino exitoso: el mismo script temporal de S1 dio una salida idéntica a la del commit `f8e341c` (7 sentencias, 3085 bytes).
  - Defensa `rowCount`: el pool falso informó 2 filas descontadas de 3. Antes y después, la salida fue idéntica: 7 sentencias, el error «El descuento de stock no se aplicó a todas las líneas.» y `ROLLBACK`.
  - Stock insuficiente: antes y después, la salida fue idéntica: 4 sentencias, `stockInsuficiente` y `COMMIT` sin escrituras.
  - La versión anterior se tomó con `git show HEAD:...` a una copia temporal, sin modificar el árbol de trabajo.

Resultados reales:

| Comando | Antes | Después |
|---|---|---|
| `npm test` (raíz) | Web 12/12; API 17/17 | Web 12/12; API 17/17 |
| `npm run test:integration --workspace api` | 16/16 | 16/16 |
| `npm run check` | Correcto | Correcto |

Después del refactor pasaron, entre otras, F1 y R1 (rollback), G1 y G4 (concurrencia), T1 (persistencia) y E1 (reposición).

Limitaciones:
- El archivo tiene 12 líneas más (53 agregadas y 41 eliminadas), por las firmas y el comentario de las funciones extraídas.
- La indentación de las líneas de continuación del SQL dentro de `insertarLineas` y `descontarStock` queda desalineada respecto del código que las rodea. Se mantuvo a propósito para no cambiar el texto enviado a PostgreSQL. Normalizarla cambiaría solo espacios, pero sería un cambio separado.
- La defensa `rowCount` sigue sin prueba automatizada. Su comportamiento se comparó solo con el pool falso del script temporal.
- Los pasos 1 a 3 de `crear` no se extrajeron porque no estaban en el alcance aprobado. El bloqueo de productos sigue duplicado con `cancelar` (S2, pospuesto).
- Commit: `ea1b256` (`ea1b256ee5a6b0b811c0d95bb26b9e873fe9cff7`), `refactor(api): extract order persistence methods`, realizado por el equipo.

## Seguridad

Referencia: OWASP Top 10:2025. Herramienta: Claude Code, con el rol de ingeniero de seguridad. El diagnóstico no modificó archivos ni bases de datos y no se ejecutó `npm audit fix`. Las sondas HTTP usaron archivos temporales, ya eliminados, con un repositorio falso.

### Auditoría de dependencias

| Comando | Resultado real |
|---|---|
| `npm audit` (raíz) | 0 vulnerabilidades, directas o transitivas, en 261 dependencias (87 de producción y 174 de desarrollo). |
| `npm audit --omit=dev` | 0 vulnerabilidades. |
| `npm audit signatures` | 187 paquetes con firma del registro verificada y 40 con attestations verificadas. |

Versiones relevantes: `express@5.3.0`, `body-parser@2.4.0`, `path-to-regexp@8.4.2`, `pg@8.23.1` y `zod@4.6.7`.

Limitaciones:
- `npm audit` solo detecta vulnerabilidades ya publicadas.
- Los rangos de versión usan `^` y no hay CI que repita la auditoría.

### Búsqueda de secretos

Alcance:
- Árbol de trabajo, archivos rastreados y los 26 commits de todas las ramas locales y remotas. No hay stashes.
- Patrones buscados: cadenas de conexión, asignaciones de `password`, `token`, `secret` o `api_key`, claves privadas, tokens de GitHub y AWS, JWT y `PASSWORD '...'` en SQL.
- Los valores se registran enmascarados.

| Hallazgo | Ubicación | Clasificación |
|---|---|---|
| `api/.env` | Local | Ignorado por `.gitignore` y ausente de todo el historial. No se leyó. |
| `postgres://feria_andina:ca***@127.0.0.1…` | `api/.env.example:8` y `:13` | Valor de ejemplo (marcador para reemplazar). |
| `postgres://USUARIO:CO***@HOST…` | `api/.env.example:7` | Plantilla. |
| `CREATE ROLE … PASSWORD 'el***'` | `README.md:20` | Valor de ejemplo. |
| `postgres://` en un mensaje de error | `api/src/infrastructure/config.ts:24` | Falso positivo. |
| Claves privadas, tokens o API keys | — | No se encontraron. |

Limitaciones:
- La búsqueda usa patrones, así que no detecta secretos con formatos no previstos.
- No se revisaron objetos inalcanzables ni el reflog, y se excluyó `package-lock.json`.
- Sin leer `api/.env` no se puede confirmar que la clave real sea distinta de los marcadores.

### Hallazgos en los endpoints

Endpoints analizados: `POST /api/pedidos`, `GET /api/pedidos/:id` y `PATCH /api/pedidos/:id/estado`.

| Id | Tipo | Vulnerabilidad o riesgo | Categoría 2025 | Severidad | Evidencia |
|---|---|---|---|---|---|
| V1 | Confirmada | Sin autenticación ni autorización: quien conozca el UUID consulta el pedido o cambia su estado. | A01 Broken Access Control (relacionada con A07) | Alta si se expone; media en local | `pedidos.routes.ts:16-18` no tiene middleware de identidad; la sonda obtuvo `GET` con `200` sin credenciales. Pendiente desde M2 (R13). |
| V2 | Confirmada | Sin validación del encabezado `Host`: el DNS rebinding saltea el aislamiento en `127.0.0.1`, que es la protección que compensa V1. | A02 Security Misconfiguration | Media | La sonda envió `Host: atacante.example` y obtuvo `200`; ningún código lee el Host. |
| V3 | Confirmada | Cualquiera puede reservar todo el stock: sin límite por pedido o comprador, sin vencimiento de los pendientes ni limitación de peticiones. | A06 Insecure Design | Media | La prueba B1 vacía el stock con un único `POST` anónimo. |
| V4 | Confirmada | La API usa el rol dueño de la base (sin mínimo privilegio). | A02 Security Misconfiguration | Baja | `README.md:19-21`; la misma credencial migra y atiende la API. |
| P1 | Potencial | Sin tiempos de espera de conexión, sentencia, bloqueo ni transacción inactiva. | A10 Mishandling of Exceptional Conditions | Baja-media | `pool.ts:9`. No se midió. |
| P2 | Potencial | Registro insuficiente: solo los `500`, sin fecha, identificador de petición ni eventos de negocio. | A09 Security Logging and Alerting Failures | Baja-media | `errorHandler.ts:82-87`. |
| P3 | Potencial | Sin `X-Content-Type-Options`, `Cache-Control` ni `Content-Security-Policy`. | A02 Security Misconfiguration | Baja | Verificado con la sonda. Las respuestas no reflejan valores recibidos. |
| P4 | Potencial | HTTP sin TLS y `pg` sin TLS. | A04 Cryptographic Failures | Baja en local | Aceptable solo en `127.0.0.1`. |
| P5 | Potencial | Auditoría de dependencias solo manual. | A03 Software Supply Chain Failures | Baja | Sin CI. |

Controles existentes verificados:
- A05: consultas parametrizadas; las interpolaciones solo insertan constantes de columnas.
- Validación estricta con Zod: claves desconocidas, `__proto__`, textos, enteros seguros y estados.
- Cuerpo de hasta 100 kB, sin compresión.
- Un `POST` con `text/plain` responde `415`, y sin encabezados CORS el navegador bloquea el preflight de otros orígenes.
- Las respuestas y los registros no incluyen datos del comprador.
- Errores `500` genéricos y `x-powered-by` desactivado.
- Máquina de estados y transacciones, verificadas por las pruebas.
- Escucha en `127.0.0.1` y secretos en variables de entorno.

Evaluados y descartados:
- La falta de un máximo de líneas: está acotada por los 100 kB del cuerpo y el rechazo de duplicados.
- Distinguir `404` de `400` para saber si un pedido existe: no es aprovechable con UUID aleatorios.
- El estado incluido en `INVALID_STATE_TRANSITION`: el `GET` ya lo expone.

### Decisión: corregir V2

V1 y V3 son más graves, pero requieren un diseño de autenticación y decisiones de negocio fuera del alcance de M4. El equipo aprobó corregir V2 con estas decisiones:

| Decisión | Valor |
|---|---|
| Estado HTTP | `421 Misdirected Request`. |
| Código de error | `HOST_NOT_ALLOWED`. |
| Hosts permitidos | Lista fija: `localhost`, `127.0.0.1` y `[::1]`, con un puerto opcional válido. |
| Ubicación | Middleware global antes del router. |
| Fuente | El encabezado `Host` real; nunca `X-Forwarded-Host`. |

La corrección no resuelve V1, que sigue pendiente.

### Fase RED de V2

Pruebas de regresión en `api/src/shared/middlewares/hostPermitido.test.ts`:
- Usan `node:test`, Supertest y `createApp` con un repositorio falso que cuenta sus llamadas. No necesitan PostgreSQL.
- Usan sockets TCP para las peticiones que un cliente HTTP no permite construir.

| Grupo | Pruebas | Resultado RED |
|---|---|---|
| `GET`, `POST` y `PATCH` con un Host ajeno: `421` y ninguna llamada al repositorio | 3 | Fallan (`200`, `201` y `200`). |
| Hosts locales con y sin puerto (`localhost`, `127.0.0.1`, `[::1]`; puertos 1, 3000 y 65535) | 8 | Pasan (control). |
| Hosts malformados, ambiguos o engañosos: dominios con prefijos o sufijos, otras formas de loopback, IPv6 sin corchetes o expandida, puertos inválidos, credenciales, rutas, listas y codificación porcentual | 36 | Fallan (`200`). |
| `X-Forwarded-Host`: Host ajeno con XFH local, también con `trust proxy` | 2 | Fallan (`200`). |
| `X-Forwarded-Host` ajeno con Host local | 1 | Pasa (control). |
| Peticiones crudas que llegan a Express: Host vacío, HTTP/1.0 sin Host, Host duplicado (3 variantes) y URL en forma absoluta hacia otro host | 6 | Fallan (`200`). |
| Peticiones crudas que Node.js rechaza con `400` antes de Express: HTTP/1.1 sin Host, NUL en el Host y Host plegado en dos líneas | 3 | Pasan (control). |

Resultados reales:
- `hostPermitido.test.ts`: 59 pruebas, 12 aprobadas y 47 fallidas. Las 47 fallan por aserción (`ERR_ASSERTION`): 46 obtienen `200` y una `201`, cuando se esperaba `421`. Ninguna falla por importación, tipos o configuración.
- `npm test --workspace api`: 76 pruebas, 29 aprobadas y 47 fallidas. Las 17 pruebas previas pasan.
- `npm run test:integration --workspace api`: 16/16.
- `npm run typecheck` y `npm run build`: correctos.
- Evidencia: `docs/evidencias/m4/security-red.txt`.

Diferencia entre Node.js y Express (verificada con peticiones crudas en Node 22.15.0):
- Node.js responde `400` sin cuerpo JSON, antes de llegar a la aplicación, cuando falta el Host en HTTP/1.1, cuando el Host contiene caracteres de control y cuando el encabezado está plegado en dos líneas.
- Node.js deja pasar el Host vacío, el Host duplicado (conserva solo el primer valor en `req.headers.host`), HTTP/1.0 sin Host, los espacios internos y la forma absoluta de la URL. Esos casos los tiene que rechazar el middleware.

Limitaciones de la fase RED:
- Mientras no se implemente el middleware, `npm test` y `npm run check` fallan por diseño.
- Algunas expectativas fijan criterios que convendrá confirmar en GREEN: rechazar el punto final (`localhost.`), los ceros a la izquierda en el puerto, la IPv6 expandida y el Host duplicado aunque ambos valores sean locales.
- No se prueban mayúsculas (`LOCALHOST`), así que queda sin definir si se aceptan.
- Las pruebas no reproducen un ataque de DNS rebinding en un navegador real: verifican el control del lado del servidor.

### Fase GREEN de V2

Criterios adicionales aprobados por el equipo después de la fase RED:
- Rechazar `localhost.` (con punto final), los puertos con ceros a la izquierda y la IPv6 expandida.
- Rechazar siempre un `Host` duplicado.
- Aceptar `localhost` en cualquier combinación de mayúsculas.
- Aceptar solo puertos de 1 a 65535.
- Mensaje: «El host de la petición no está permitido.».

Implementación:

| Archivo | Cambio |
|---|---|
| `api/src/shared/middlewares/hostPermitido.ts` (nuevo) | Middleware `hostPermitido`. |
| `api/src/shared/errors/AppError.ts` | Código `HOST_NOT_ALLOWED` con su mensaje. |
| `api/src/shared/errors/errorStatus.ts` | `HOST_NOT_ALLOWED: 421`. |
| `api/src/app.ts` | `app.use(hostPermitido)` antes del router de pedidos, que es donde se aplican los parsers de JSON. |
| `api/src/shared/middlewares/hostPermitido.test.ts` | Solo se agregaron dos valores a la lista de hosts permitidos: `LOCALHOST` y `LocalHost:3000`. |

Funcionamiento de `hostPermitido`:
1. Recorre `req.rawHeaders` y exige exactamente un encabezado `Host`. Detecta el duplicado aunque `req.headers.host` conserve solo el primer valor, y rechaza el Host ausente (HTTP/1.0) y el vacío.
2. Valida la autoridad completa con `^(?:localhost|127\.0\.0\.1|\[::1\])(?::([1-9][0-9]{0,4}))?$` (sin distinguir mayúsculas) y comprueba que el puerto no supere 65535.
3. Acepta como destino una ruta (`/...`) o una URL absoluta cuya autoridad, tomada tal como llegó, también sea permitida. Cualquier otra forma se rechaza.
4. No usa `req.hostname` ni `X-Forwarded-Host`, así que `trust proxy` no lo afecta.
5. Delega `AppError('HOST_NOT_ALLOWED')` al `errorHandler`. No llama al repositorio ni a ninguna otra parte de la aplicación.

No se modificaron la lógica de negocio, la persistencia, las transacciones, las migraciones ni las dependencias.

Comparación RED/GREEN de `hostPermitido.test.ts`:

| Fase | Pruebas | Aprobadas | Fallidas | Detalle |
|---|---|---|---|---|
| RED | 59 | 12 | 47 | 46 con `200` y una con `201`, donde se esperaba `421`. |
| GREEN | 61 | 61 | 0 | Las 59 pruebas de RED conservan su nombre y sus expectativas (comparado por nombre: no falta ninguna). Se agregaron 2 de mayúsculas. |

Resultados reales de GREEN:

| Comando | Resultado |
|---|---|
| `npm test` (raíz) | Web 12/12; API 78/78 (17 previas y 61 de Host). |
| `npm run test:integration --workspace api` | 16/16, sobre `feria_andina_test`. |
| `npm run test:coverage --workspace api` | 94/94. |
| `npm run check` (raíz) | Correcto. |
| `npm audit` (raíz) | 0 vulnerabilidades. |

Evidencias:
- `docs/evidencias/m4/security-red.txt`: sin cambios desde la fase RED.
- `docs/evidencias/m4/security-green.txt`: detalle de GREEN.
- `docs/evidencias/m4/coverage-api.txt`: cobertura actualizada.

Cobertura después de S1, S3 y V2:

| Medida | Paso 3 | GREEN |
|---|---|---|
| Líneas | 85,50 % | 87,03 % |
| Ramas | 84,43 % | 85,16 % |
| Funciones | 97,33 % | 100,00 % |

Cambios por archivo:
- `hostPermitido.ts`: 98,48 % de líneas y 94,44 % de ramas. Solo aparece como no cubierta la línea 1, el import de tipos. La herramienta informa una rama sin cubrir, pero no indica cuál.
- `pedidos.controller.ts`: las funciones pasaron de 75 % a 100 %, porque las pruebas de Host ejercitan `GET /api/pedidos/:id`.
- `pedidos.postgres.repository.ts`: las ramas bajaron de 81,82 % a 79,49 %. Las líneas sin cubrir son las mismas defensas de antes (66–67, 133–134, la verificación `rowCount` en 232–233 y 302), así que la variación sale de cómo la herramienta cuenta las ramas después de extraer funciones en S3, no de comportamiento que haya quedado sin probar.

Documentación actualizada:
- `docs/implementacion-pedidos.md`: cambio 12, nuevo error `421 HOST_NOT_ALLOWED`, y limitaciones.
- `AGENTS.md`: `hostPermitido` en la estructura de `shared/middlewares/`, y una regla de seguridad que exige mantener el middleware antes de las rutas, autorizar solo con el Host real y pedir autorización para ampliar la lista.

Limitaciones:
- La validación de `Host` mitiga el DNS rebinding contra la API local, pero no reemplaza la autenticación ni la autorización. V1 sigue abierta: cualquier proceso o usuario de la máquina local puede consultar y modificar pedidos, y V3 y V4 siguen pendientes.
- No se reprodujo un ataque real de DNS rebinding en un navegador. Las pruebas verifican el control del lado del servidor con peticiones Supertest y peticiones TCP crudas.
- La lista de hosts es fija. Una publicación detrás de un proxy o con otro nombre requiere revisarla junto con la autenticación y TLS.
- Los rechazos por Host no se registran (P2, A09:2025, sigue pendiente).
- Node.js rechaza antes de Express, con `400`, las peticiones HTTP/1.1 sin Host, con caracteres de control o con el encabezado plegado. Esos casos no reciben `421 HOST_NOT_ALLOWED`.
- Commit: pendiente; lo realizará el equipo. Hash: pendiente.

## Decisiones humanas registradas

- Aprobar solo una parte de los casos propuestos y priorizar los que verifican el stock directamente.
- Descartar o posponer A10, B4, B10, C4 y F6, con los motivos de la tabla anterior.
- Detectar y corregir el resultado esperado de G5, que la IA había propuesto mal.
- Pedir en E1 cantidades distintas por producto para verificar la reposición individual.
- Proponer un caso de rollback después de modificar el stock y exigir primero su diseño.
- Infraestructura: una base de pruebas independiente con verificación de identidad, prohibición de usar `DATABASE_URL` en las pruebas, migraciones reales, datos propios, ejecución en serie, scripts separados y cobertura.
- Mantener la lógica de negocio sin cambios y pedir que cualquier defecto se informe antes de corregirlo.
- Aprobar el caso R1 con su diseño de trigger diferido y exigir que la limpieza ocurra aunque la prueba falle y que todo se ejecute solo sobre `feria_andina_test`.
- Considerar suficiente la cobertura alcanzada y no implementar más casos en esta etapa.
- Refactor: aprobar S1 y S3 en commits independientes, posponer S2 por su menor impacto y S4 para evitar abstracciones prematuras con un único repositorio.
- Seguridad: corregir V2 (A02:2025) con `421 HOST_NOT_ALLOWED`, una lista fija de hosts locales, un middleware global antes del router y la validación del Host real sin `X-Forwarded-Host`. Las demás vulnerabilidades quedan pendientes. Se trabaja primero la fase RED.
- Seguridad, después de RED: aprobar los criterios adicionales (rechazar el punto final, los ceros a la izquierda en el puerto, la IPv6 expandida y el Host duplicado; aceptar mayúsculas; puertos de 1 a 65535) y el mensaje del `421`. Autorizar la fase GREEN sin corregir V1, V3 ni V4.
