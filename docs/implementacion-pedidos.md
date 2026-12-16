# Implementación de la API de pedidos – Feria Andina

Registro de las decisiones de implementación que modifican o amplían el diseño aprobado en `docs/modulo2/api-pedidos.md` (M2). Ese documento no se modifica: sigue siendo la referencia para el modelo, los contratos, las validaciones y los errores, salvo en los puntos de esta tabla.

## Actualización de roles y registro (después de 0.2.0)

* `POST /api/pedidos` ahora requiere una sesión vigente (`401 AUTHENTICATION_REQUIRED` sin ella), manteniendo la validación por cooperativa en `GET /api/pedidos`, `GET /api/pedidos/:id` y `PATCH /api/pedidos/:id/estado` con `requireCooperativa` (`403 FORBIDDEN` para roles `comprador` y `admin`).

## Actualización del MVP — RF3, RF4 y RF5

Las secciones siguientes conservan el registro de M2–M5. Para el contrato vigente consultar [OpenAPI](openapi.yaml). La creación permanece pública, transaccional y sin datos del comprador en la respuesta. Cada descuento y reposición de stock incrementa la versión. El límite de edición de 1 000 000 000 se aplica al valor ingresado, sin recortar las reposiciones.

Las consultas y los cambios de estado requieren sesión. El repositorio limita consultas y escrituras por `cooperativa_id`. Solo el detalle de la cooperativa dueña devuelve el comprador (D-05). El listado omite tanto líneas como datos personales. El índice compuesto permite ordenar por fecha descendente e ID dentro de una cooperativa y estado. Se conserva el índice anterior para consultas sin estado. Una cooperativa inactiva mantiene acceso a sus pedidos existentes (D-02).

La cancelación condiciona la actualización al estado leído y a la cooperativa, bloquea los productos en orden de ID y revierte si la cantidad de reposiciones no coincide con las líneas. Una edición posterior del producto conserva los valores históricos de las líneas.

## Cambios respecto de M2

| # | Tema | Diseño de M2 | Implementación | Motivo |
|---|---|---|---|---|
| 1 | Control de stock | Fuera del alcance. | `Producto.stock`: entero seguro no negativo. Se descuenta al crear el pedido y se repone al cancelarlo. | Requisito de M4. |
| 2 | Stock insuficiente | No existía. | Nuevo código `INSUFFICIENT_STOCK`, `409`, sin `details`, con el mensaje «No hay stock suficiente para uno o más productos.». Se evalúa después de `AMOUNT_OUT_OF_RANGE`; el orden aprobado de las demás reglas no cambia. El catálogo pasa de 13 a 14 códigos. | Requisito de M4. Encaja en el criterio de `409` (conflicto con el estado actual de un recurso: el inventario). Sin `details` no se revela el stock disponible. |
| 3 | Reposición al cancelar | No existía. | Al pasar de `pendiente` o `confirmado` a `cancelado` se repone el stock de todas las líneas, en la misma transacción que el cambio de estado. | Mantener el inventario consistente. `cancelado` es final, así que la reposición ocurre una sola vez. |
| 4 | Orden de las líneas | No definido. | Columna `lineas_pedido.posicion`, tomada del orden del array de la petición. GET y PATCH devuelven las líneas en ese orden. | PostgreSQL no garantiza el orden de las filas sin `ORDER BY`. |
| 5 | Persistencia | Sin motor elegido; repositorios en memoria provisionales. | PostgreSQL con `pg` y SQL parametrizado, sin ORM. No se implementan repositorios en memoria. | Persistencia real con transacciones y bloqueos explícitos. |
| 6 | Contrato de `PedidosRepository` | `crear(pedido)`, `buscarPorId`, `actualizarEstado` que devuelve `null` en caso de conflicto. | `crear(solicitud, construir)`, `buscarPorId`, `actualizarEstado` y `cancelar`, con resultados tipados: `creado` o `stockInsuficiente`, y `actualizado` o `estadoCambiado`. `actualizarEstado` no admite `cancelado`. | Ver «Contrato de creación». Cancelar es una operación separada porque además repone el stock. |
| 7 | `CooperativasRepository` y `ProductosRepository` | Interfaces de solo lectura usadas por el service. | Eliminadas. El repositorio de pedidos lee el catálogo dentro de la transacción de creación. | Con el contrato nuevo, el service ya no lee el catálogo por separado. |
| 8 | Concurrencia entre la lectura del catálogo y la creación | Limitación documentada. | Resuelta: la cooperativa y los productos se leen bloqueados en la misma transacción que crea el pedido. | Consecuencia del contrato de creación. |
| 9 | Registro de las rutas | `app.use('/api/pedidos', pedidosRouter)`. | El router se registra en la raíz y declara cada ruta con su patrón completo (`/api/pedidos/:id`). El comportamiento HTTP no cambia. | Cuando se ejecuta el `errorHandler`, Express ya restauró `req.baseUrl`. Con el patrón completo, el registro de los `500` incluye `/api/pedidos/:id` sin ids ni URL. |
| 10 | Adaptadores en memoria y sus pruebas (A1–A6, I19) | Planificados. | No se implementan. Las pruebas de contrato deberán ejecutarse contra PostgreSQL. | Decisión aprobada para esta implementación. |
| 11 | Validación de `PATCH` | Los schemas reúnen todos los errores de estructura. | Se valida primero `:id` y después el cuerpo. Si ambos son inválidos, solo se informa `id`. | Simplicidad. El estado HTTP (`400`) no cambia. |
| 12 | Host permitido | No existía. | Middleware global `hostPermitido`, registrado en `createApp` antes del router y de los parsers. Exige exactamente un encabezado `Host` real (contado en `req.rawHeaders`) con la autoridad `localhost` (sin distinguir mayúsculas), `127.0.0.1` o `[::1]`, y un puerto opcional de 1 a 65535 sin ceros a la izquierda. Una URL en forma absoluta debe apuntar a una autoridad permitida. No usa `req.hostname` ni `X-Forwarded-Host`. Si no se cumple, responde el nuevo código `HOST_NOT_ALLOWED`, `421`, sin `details`, con el mensaje «El host de la petición no está permitido.», en todas las rutas, antes de cualquier otra validación. El catálogo pasa de 14 a 15 códigos. | Corrección de V2 (A02:2025 Security Misconfiguration) de la auditoría de M4: sin validar el Host, un sitio que use DNS rebinding hacia `127.0.0.1` puede usar la API, que solo está protegida por escuchar en la máquina local. Mitiga ese riesgo, pero no reemplaza la autenticación ni la autorización. |

## Contrato de creación

`crear(solicitud, construir)` garantiza que las reglas, los snapshots (R3) y el total se calculan con los mismos datos que quedan bloqueados hasta guardar el pedido.

1. El service comprueba `DUPLICATE_PRODUCT`, sin acceder a la persistencia.
2. El repositorio abre una transacción, lee la cooperativa (`FOR SHARE`) y los productos ordenados por `id` (`FOR UPDATE`).
3. Llama a `construir`, una función del service que aplica `COOPERATIVE_UNAVAILABLE`, `PRODUCT_UNAVAILABLE`, `PRODUCT_COOPERATIVE_MISMATCH` y `AMOUNT_OUT_OF_RANGE`, copia los snapshots y calcula el total. Si lanza un error, la transacción se revierte.
4. Si algún producto no tiene stock suficiente, devuelve `stockInsuficiente` sin haber escrito nada.
5. Inserta el pedido y sus líneas, descuenta el stock y confirma la transacción.

La lógica de negocio no conoce PostgreSQL: solo recibe un catálogo ya leído.

## Persistencia

| Elemento | Decisión |
|---|---|
| Driver | `pg`, con consultas parametrizadas. |
| Migraciones | `node-pg-migrate`, en archivos SQL de `api/migrations/` con secciones `-- Up Migration` y `-- Down Migration`. |
| Configuración | `PORT` y `DATABASE_URL`, validadas en `infrastructure/config.ts`. Los scripts cargan `api/.env` con `--env-file-if-exists` de Node, sin `dotenv`. |
| Registro | Nunca se registran la cadena de conexión ni los mensajes de error de `pg`, que pueden incluir el usuario, el host o valores de las filas. |
| Columnas | snake_case en la base y camelCase en el dominio. El mapeo está en el repositorio. |
| Enteros grandes | Importes, stock y cantidades usan `bigint` con `CHECK` hasta `9007199254740991`. `pg` los devuelve como texto, y el repositorio los convierte a `number` solo si son enteros seguros; si no, lanza un error interno (`500`). |
| Estados | `text` con `CHECK` de los cuatro valores, en lugar de un `ENUM`, para facilitar futuras migraciones. |
| Identificadores | Los genera la aplicación (`crypto.randomUUID`), como aprobó M2. |
| Borrado | Claves foráneas con `ON DELETE RESTRICT` (R11). |
| Auditoría de productos | Descontar o reponer stock actualiza `productos.actualizado_en`. |
| Seed | `infrastructure/seeds/dev.seed.ts`, independiente de las migraciones, con `ON CONFLICT (id) DO NOTHING`: ejecutarlo otra vez no sobrescribe el stock. |

## Transacciones y bloqueos

| Operación | Transacción | Bloqueos, en este orden |
|---|---|---|
| Crear | Sí | Cooperativa `FOR SHARE`, productos `FOR UPDATE` ordenados por `id`. |
| Consultar | No: dos lecturas; las líneas no cambian después de crear el pedido (R10). | — |
| Confirmar o entregar | No: un único `UPDATE ... WHERE id = $1 AND estado = $2` atómico. | Fila del pedido. |
| Cancelar | Sí | Fila del pedido (`UPDATE` condicional), productos `FOR UPDATE` ordenados por `id`. |

* El stock nunca es negativo: hay tres barreras.
    * La comprobación sobre las filas bloqueadas.
    * `UPDATE ... WHERE stock >= cantidad`, cuyo número de filas debe coincidir con el de líneas.
    * `CHECK (stock BETWEEN 0 AND …)`.
* La reposición no se duplica.
    * El `UPDATE` de cancelación exige `estado = esperado AND estado IN ('pendiente', 'confirmado')`.
    * Una segunda cancelación simultánea espera el bloqueo de la fila, encuentra `cancelado` y devuelve `estadoCambiado` (`409`).
* Para evitar deadlocks, los productos se bloquean siempre en el mismo orden (`id`).
* Ante cualquier error se ejecuta `ROLLBACK`. Si el `ROLLBACK` también falla, el cliente se descarta en lugar de volver al pool.

## Verificación

Verificación manual realizada por el equipo contra PostgreSQL 18.4, con los comandos del README y solicitudes HTTP manuales:

| Aspecto | Resultado informado |
|---|---|
| Migraciones (`db:migrate`) | Correctas. |
| Seed (`db:seed`) | Correcto. |
| Inicio del servidor (`dev:api`) | Correcto. |
| `POST /api/pedidos` | Crea pedidos correctamente. |
| `GET /api/pedidos/:id` | Consulta pedidos correctamente. |
| `PATCH /api/pedidos/:id/estado` | Cambia el estado correctamente. |
| Stock | Se descuenta al crear y se repone al cancelar. |

Alcance de esta verificación:

* Fue manual y secuencial.
* En M4 se agregaron pruebas automatizadas del control de stock (unitarias y de integración con PostgreSQL), registradas en `docs/modulo4/bitacora-m4.md`. Cubren casos seleccionados de rollback (F1) y concurrencia (G1, G4); el resto de los escenarios de atomicidad y concurrencia descritos en «Transacciones y bloqueos» sigue sin pruebas automatizadas.
* Durante la implementación, sin acceso a la base, solo se comprobaron `npm run check` y los fallos controlados al iniciar sin `DATABASE_URL` o con el servidor inaccesible.

## Limitaciones registradas antes del MVP

El control de acceso y la gestión del catálogo se actualizaron en el MVP según la primera sección. El POST continúa sin idempotencia.

* Las pruebas automatizadas cubren solo los casos aprobados en M4 (ver `docs/modulo4/bitacora-m4.md`).
* Siguen pendientes de M2 la idempotencia de `POST` y el control de acceso: la API debe mantenerse en el entorno local. La validación de `Host` (cambio 12) solo impide que un sitio externo use la API mediante DNS rebinding; cualquier proceso o usuario de la máquina local sigue pudiendo consultar y modificar pedidos.
* La lista de hosts permitidos es fija. Publicar la API detrás de un proxy o con otro nombre requiere revisar esa lista junto con la autenticación, la autorización y TLS.
* Reponer stock puede superar el máximo del `CHECK` solo si el stock creció en el medio, lo que hoy no es posible sin endpoints de catálogo. En ese caso la cancelación se revierte y responde `500`.
* `db:migrate` ejecuta `node-pg-migrate` desde `../node_modules`, así que depende de que npm workspaces instale las dependencias en la raíz, como ocurre por defecto.

## Ampliación de pagos con Mercado Pago (Checkout Pro)

* `POST /api/pedidos` acepta `medioPago` (`efectivo` por defecto o `mercadopago`) y registra `comprador_usuario_id` del usuario autenticado, junto con `estadoPago` (`pendiente`, `aprobado`, `rechazado`).
* Los cuatro estados aprobados del pedido (`pendiente`, `confirmado`, `entregado`, `cancelado`) se mantienen sin cambios.
* Cuando `medioPago === 'mercadopago'`, el comprador puede iniciar el pago en `POST /api/pedidos/:id/pago/preferencia` y sincronizarlo al volver desde Mercado Pago en `POST /api/pedidos/:id/pago/sincronizar` (además de `POST /api/pagos/webhook` con firma HMAC-SHA256 `x-signature`). Al verificarse el cobro `approved` contra Mercado Pago con monto exacto en `ARS` y `external_reference`, el pedido pasa automáticamente de `pendiente` a `confirmado`.
* Los pedidos en `efectivo` conservan la transición manual desde el panel de la cooperativa; al marcarse como `entregado`, `estadoPago` pasa a `aprobado`.
