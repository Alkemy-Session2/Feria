# Diseño de la API de pedidos – Feria Andina

## 1. Objetivo y alcance del MVP

Gestionar pedidos de productos de las cooperativas de Feria Andina: crearlos, consultarlos y cambiar su estado.

### Requisitos originales

| Requisito | Fuente |
|---|---|
| El modelo cubre cooperativas, productos y pedidos. | Prompt del Paso 1. |
| Se consideran cantidades, precios, descuentos y totales. | Prompt del Paso 1. |
| Los pedidos se crean, se consultan por id y cambian de estado. | Plantilla de este documento: `POST /api/pedidos`, `GET /api/pedidos/:id` y `PATCH /api/pedidos/:id/estado`. |
| La cantidad no puede ser negativa, el descuento está entre 0 y 1 y el total se redondea a 2 decimales. | `web/src/carrito/calcularTotal.ts` y sus pruebas (M1). |
| Se validan las entradas externas y no se registran datos personales. | `AGENTS.md`. |
| Backend con Express 5 y TypeScript estricto. | `AGENTS.md`, `api/`. |

### Alcance acordado en el Paso 1

| Incluido | Fuera del alcance actual |
|---|---|
| Pedidos de una única cooperativa. | División automática de carritos con productos de varias cooperativas. |
| Cooperativas y productos previamente cargados. | Alta y edición de cooperativas y productos. |
| Nombre y contacto del comprador. | Cuentas de usuario. |
| Estados `pendiente`, `confirmado`, `entregado` y `cancelado`. | Control de stock. |
| ARS como moneda única. | Elección del motor de base de datos. |
| | Control de acceso: pendiente de definición. |

## 2. Modelo de datos

### Entidades

| Entidad | Responsabilidad |
|---|---|
| Cooperativa | Productor que ofrece productos en la feria. |
| Producto | Artículo de una cooperativa, con su precio y descuento vigentes. |
| Pedido | Compra de un comprador a una cooperativa. Guarda el estado, el nombre y contacto del comprador y el total calculado por el servidor. |
| LineaPedido | Un producto dentro de un pedido, con el nombre, el precio y el descuento vigentes al momento de crear el pedido. |

### Atributos

Convenciones del modelo:

- Identificadores: UUID en texto.
- Fechas: ISO 8601 en UTC.
- Dinero: centavos de ARS como enteros seguros (`Number.isSafeInteger`).
- Descuentos: enteros en puntos básicos, de `0` a `10000` (`10000` = 100 %). Equivalen al rango 0–1 de `calcularTotal`.

**Cooperativa**

| Atributo | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `id` | UUID | Clave primaria | Identificador. |
| `nombre` | texto | Obligatorio, 1–100 caracteres, único | Nombre visible. |
| `activa` | booleano | Obligatorio, por defecto `true` | Si es `false`, no se pueden pedir sus productos. |
| `creadaEn` | fecha y hora | Obligatorio | Fecha de alta. |

**Producto**

| Atributo | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `id` | UUID | Clave primaria | Identificador. |
| `cooperativaId` | UUID | Clave foránea a Cooperativa, obligatorio | Cooperativa que lo vende. |
| `nombre` | texto | Obligatorio, 1–100 caracteres, único dentro de la cooperativa | Nombre visible. |
| `precioCentavos` | entero | Obligatorio, entero seguro mayor que 0 | Precio unitario vigente, definido por el servidor. |
| `descuentoPb` | entero | 0–10000, por defecto 0 | Descuento vigente, definido por el servidor. |
| `activo` | booleano | Obligatorio, por defecto `true` | Baja lógica: los productos con pedidos no se borran. |
| `creadoEn`, `actualizadoEn` | fecha y hora | Obligatorios | Auditoría mínima. |

**Pedido**

| Atributo | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `id` | UUID | Clave primaria | Identificador. No reemplaza la autorización. |
| `cooperativaId` | UUID | Clave foránea a Cooperativa, obligatorio | Única cooperativa del pedido. |
| `estado` | enumerado | `pendiente`, `confirmado`, `entregado` o `cancelado`; inicial `pendiente` | Estado del pedido. |
| `compradorNombre` | texto | Obligatorio, 1–100 caracteres | Dato personal: no se registra en logs. |
| `compradorContacto` | texto | Obligatorio, 1–100 caracteres | Teléfono o correo. Dato personal: no se registra en logs. |
| `totalCentavos` | entero | Entero seguro mayor o igual que 0 | Total oficial en centavos de ARS, calculado por el servidor (regla R5). |
| `creadoEn`, `actualizadoEn` | fecha y hora | Obligatorios | Auditoría mínima. |

**LineaPedido**

| Atributo | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `id` | UUID | Clave primaria | Identificador. |
| `pedidoId` | UUID | Clave foránea a Pedido, obligatorio | Pedido al que pertenece. |
| `productoId` | UUID | Clave foránea a Producto, obligatorio; único dentro del pedido | Producto pedido. |
| `nombreProducto` | texto | Obligatorio | Nombre del producto al crear el pedido. |
| `precioUnitarioCentavos` | entero | Entero seguro mayor que 0 | Precio unitario al crear el pedido. |
| `descuentoPb` | entero | 0–10000 | Descuento al crear el pedido. |
| `cantidad` | entero | Entero seguro mayor que 0, sin límite superior arbitrario | Unidades pedidas. |

La línea no almacena un subtotal. Su importe exacto se deriva de sus propios datos históricos (regla R4), así que siempre es coherente con el total.

### Relaciones

| Relación | Cardinalidad | Nota |
|---|---|---|
| Cooperativa → Producto | 1 a 0..N | Cada producto pertenece a una sola cooperativa. |
| Cooperativa → Pedido | 1 a 0..N | Cada pedido pertenece a una sola cooperativa. |
| Pedido → LineaPedido | 1 a 1..N | Un pedido tiene al menos una línea, y una línea no existe sin su pedido. |
| Producto → LineaPedido | 1 a 0..N | La línea conserva una copia de los datos; la referencia al producto sirve para trazabilidad. |

### Diagrama entidad-relación

```mermaid
erDiagram
  COOPERATIVA ||--o{ PRODUCTO : ofrece
  COOPERATIVA ||--o{ PEDIDO : recibe
  PEDIDO ||--|{ LINEA_PEDIDO : contiene
  PRODUCTO ||--o{ LINEA_PEDIDO : "se copia en"

  COOPERATIVA {
    uuid id PK
    string nombre UK
    boolean activa
    datetime creadaEn
  }
  PRODUCTO {
    uuid id PK
    uuid cooperativaId FK
    string nombre
    int precioCentavos
    int descuentoPb
    boolean activo
    datetime creadoEn
    datetime actualizadoEn
  }
  PEDIDO {
    uuid id PK
    uuid cooperativaId FK
    string estado
    string compradorNombre
    string compradorContacto
    int totalCentavos
    datetime creadoEn
    datetime actualizadoEn
  }
  LINEA_PEDIDO {
    uuid id PK
    uuid pedidoId FK
    uuid productoId FK
    string nombreProducto
    int precioUnitarioCentavos
    int descuentoPb
    int cantidad
  }
```

## 3. Contrato de endpoints

Contrato aprobado en el Paso 2. Mantiene el modelo de datos y las reglas del Paso 1 sin cambios.

### Resumen

| Método y ruta | Objetivo | Éxito | Errores |
|---|---|---|---|
| `POST /api/pedidos` | Crear un pedido en estado `pendiente`, con los importes calculados por el servidor. | `201` | `400`, `413`, `415`, `422`, `500` |
| `GET /api/pedidos/:id` | Consultar un pedido por su UUID. | `200` | `400`, `404`, `500` |
| `PATCH /api/pedidos/:id/estado` | Cambiar el estado según las transiciones de R9. | `200` | `400`, `404`, `409`, `413`, `415`, `500` |

No hay endpoints de cooperativas ni de productos (ver «Limitaciones del contrato»).

### Convenciones generales

| Aspecto | Convención |
|---|---|
| Prefijo | Todos los recursos están bajo `/api`. |
| Formato | JSON en UTF-8. POST y PATCH exigen `Content-Type: application/json`; con otro tipo de contenido, o sin él, responden `415`. |
| Respuesta exitosa | `{ "data": ... }` |
| Respuesta de error | `{ "code": string, "message": string, "details"?: [{ "field": string, "message": string }] }` |
| `code` | Código técnico en inglés, en mayúsculas y con snake_case. |
| `message` | Texto descriptivo en español. No incluye stack traces, datos internos ni datos personales. |
| `details` | Solo en `VALIDATION_ERROR`. `field` indica la ruta del campo (por ejemplo, `lineas[0].cantidad` o `comprador.nombre`). Nunca repite el valor recibido. |
| Campos desconocidos | Se rechazan con `400 VALIDATION_ERROR` en todos los niveles del cuerpo, incluidos los objetos anidados. |
| Importes | Enteros seguros en centavos de ARS, con el sufijo `Centavos`. Son históricos y los calcula el backend. |
| Descuentos | Enteros en puntos básicos (`descuentoPb`, de 0 a 10000). |
| Moneda | `"moneda": "ARS"`, constante en la representación del pedido. No es un atributo del modelo. |
| Fechas | Texto ISO 8601 en UTC. |
| Datos personales | El nombre y el contacto del comprador se almacenan, pero no se devuelven en ningún endpoint. |
| Rutas inexistentes | `404` con el formato JSON uniforme (`ROUTE_NOT_FOUND`), en lugar del HTML predeterminado de Express. |

### Criterio de códigos de estado

| HTTP | Criterio | Ejemplos |
|---|---|---|
| `400` | Errores de estructura, tipos, formatos y restricciones del contrato de entrada. | JSON mal formado, campos faltantes o desconocidos, tipos incorrectos, UUID con formato inválido, estado que no existe en el dominio. |
| `404` | El recurso identificado en la URL no existe. | Pedido inexistente, ruta inexistente. |
| `409` | La petición es válida, pero entra en conflicto con el estado actual del recurso. | Transición de estado no permitida. |
| `413` | El cuerpo supera el límite de tamaño establecido. | Cuerpo de POST o PATCH demasiado grande. |
| `415` | El tipo de contenido no es JSON en una petición que requiere JSON. | POST o PATCH con `text/plain` o sin `Content-Type`. |
| `422` | Petición estructuralmente válida que incumple una regla de negocio, independientemente de si comprobarla requiere consultar datos almacenados. | Cooperativa o producto no disponible, producto de otra cooperativa, producto repetido, total fuera de rango. |
| `500` | Error inesperado del servidor. | Fallo no controlado; el mensaje es genérico. |

La clasificación no depende de si una validación necesita acceder a la persistencia. Por ejemplo, `DUPLICATE_PRODUCT` se detecta solo con el cuerpo de la petición, pero es `422` porque incumple la regla de unicidad del producto dentro del pedido aprobada en el Paso 1.

### Catálogo de errores

| HTTP | `code` | Cuándo |
|---|---|---|
| 400 | `INVALID_JSON` | El cuerpo no es JSON válido. |
| 400 | `VALIDATION_ERROR` | Campos faltantes, desconocidos o con tipo, formato o longitud incorrectos. Incluye `details`. |
| 404 | `ORDER_NOT_FOUND` | No existe un pedido con ese UUID. |
| 404 | `ROUTE_NOT_FOUND` | La ruta no existe. |
| 409 | `INVALID_STATE_TRANSITION` | La transición de estado no está permitida. |
| 413 | `PAYLOAD_TOO_LARGE` | El cuerpo supera el límite establecido. |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | El tipo de contenido no es `application/json`. |
| 422 | `COOPERATIVE_UNAVAILABLE` | La cooperativa no existe o está inactiva (R2). |
| 422 | `PRODUCT_UNAVAILABLE` | Un producto no existe o está inactivo (R2). |
| 422 | `PRODUCT_COOPERATIVE_MISMATCH` | Un producto no pertenece a la cooperativa del pedido (R1). |
| 422 | `DUPLICATE_PRODUCT` | El mismo `productoId` aparece en más de una línea. |
| 422 | `AMOUNT_OUT_OF_RANGE` | El total no es un entero seguro (R7). |
| 500 | `INTERNAL_ERROR` | Error inesperado. |

El límite concreto del cuerpo y el detalle de las validaciones se definen en los Pasos 3 y 4.

### Representación del pedido

POST, GET y PATCH devuelven el pedido con la misma forma, dentro de `data`. No incluye los datos del comprador.

| Campo | Tipo | Descripción |
|---|---|---|
| `id` | string (UUID) | Identificador del pedido. |
| `cooperativaId` | string (UUID) | Cooperativa del pedido. |
| `estado` | string | `pendiente`, `confirmado`, `entregado` o `cancelado`. |
| `lineas` | array | Al menos una línea. |
| `lineas[].productoId` | string (UUID) | Producto pedido. |
| `lineas[].nombreProducto` | string | Nombre histórico del producto. |
| `lineas[].precioUnitarioCentavos` | number (entero seguro) | Precio unitario histórico. |
| `lineas[].descuentoPb` | number (entero, 0–10000) | Descuento histórico. |
| `lineas[].cantidad` | number (entero seguro) | Unidades. |
| `totalCentavos` | number (entero seguro) | Total oficial calculado por el backend (R5). |
| `moneda` | string | Siempre `"ARS"`. |
| `creadoEn` | string (ISO 8601) | Fecha de creación. |
| `actualizadoEn` | string (ISO 8601) | Fecha de la última modificación. |

No se exponen el `id` de las líneas, los importes exactos en diezmilésimos de centavo ni subtotales redondeados por línea.

### POST /api/pedidos

1. Objetivo y comportamiento:
    * crea un pedido de una única cooperativa (R1), en estado `pendiente`;
    * el servidor lee los productos vigentes, copia en cada línea el nombre, el precio y el descuento (R3), calcula el total (R4, R5 y R7) y lo guarda (R6);
    * el cliente solo envía la cooperativa, los productos con sus cantidades y los datos del comprador; estos últimos se almacenan, pero no se devuelven.
2. Parámetros:
    * ruta: ninguno;
    * query: ninguno;
    * body: JSON.
3. Campos del body:

| Campo | Tipo | Obligatorio | Restricciones |
|---|---|---|---|
| `cooperativaId` | string (UUID) | Sí | UUID válido. La cooperativa debe existir y estar activa. |
| `comprador` | objeto | Sí | Solo admite `nombre` y `contacto`. |
| `comprador.nombre` | string | Sí | 1 a 100 caracteres después de quitar los espacios de los extremos. |
| `comprador.contacto` | string | Sí | 1 a 100 caracteres después de quitar los espacios de los extremos. Sin formato obligatorio. |
| `lineas` | array | Sí | Al menos 1 elemento. |
| `lineas[].productoId` | string (UUID) | Sí | Producto activo de la cooperativa indicada; no se repite en el array. |
| `lineas[].cantidad` | number | Sí | Entero seguro mayor que 0. No se aceptan textos como `"2"`. |

Cualquier otro campo, por ejemplo `precio`, `descuento`, `total`, `estado` o `id`, se rechaza con `400 VALIDATION_ERROR`, también dentro de `comprador` y de cada línea.

4. Ejemplo de petición:

```http
POST /api/pedidos
Content-Type: application/json
```

```json
{
  "cooperativaId": "6f1c2b8e-4a3d-4e7b-9c1a-2d5e8f0a1b23",
  "comprador": {
    "nombre": "Ana Ejemplo",
    "contacto": "ana@example.com"
  },
  "lineas": [
    { "productoId": "0b7e9a4c-1d2f-4a6b-8c3e-5f7a9b1c2d34", "cantidad": 3 },
    { "productoId": "9d4a1e7b-3c5f-4b2a-a6d8-1e3f5a7b9c45", "cantidad": 1 }
  ]
}
```

5. Ejemplo de respuesta exitosa:

```http
HTTP/1.1 201 Created
Location: /api/pedidos/c2a8f4d1-7e3b-4c9a-b5d2-8f1e3a6c9b07
Content-Type: application/json
```

```json
{
  "data": {
    "id": "c2a8f4d1-7e3b-4c9a-b5d2-8f1e3a6c9b07",
    "cooperativaId": "6f1c2b8e-4a3d-4e7b-9c1a-2d5e8f0a1b23",
    "estado": "pendiente",
    "lineas": [
      {
        "productoId": "0b7e9a4c-1d2f-4a6b-8c3e-5f7a9b1c2d34",
        "nombreProducto": "Quinua real 1 kg",
        "precioUnitarioCentavos": 1999,
        "descuentoPb": 1500,
        "cantidad": 3
      },
      {
        "productoId": "9d4a1e7b-3c5f-4b2a-a6d8-1e3f5a7b9c45",
        "nombreProducto": "Miel de altura 500 g",
        "precioUnitarioCentavos": 550,
        "descuentoPb": 1000,
        "cantidad": 1
      }
    ],
    "totalCentavos": 5592,
    "moneda": "ARS",
    "creadoEn": "2026-12-09T19:30:00.000Z",
    "actualizadoEn": "2026-12-09T19:30:00.000Z"
  }
}
```

6. Código de éxito:
    * `201 Created`, con el encabezado `Location: /api/pedidos/{id}`.
7. Errores:

| HTTP | `code` | Condición |
|---|---|---|
| 400 | `INVALID_JSON` | El cuerpo no es JSON válido. |
| 400 | `VALIDATION_ERROR` | Falta un campo, hay un tipo incorrecto, un UUID mal formado, `lineas` vacío, una cantidad no entera, no segura o menor que 1, un texto vacío o de más de 100 caracteres, o un campo desconocido en cualquier nivel. |
| 413 | `PAYLOAD_TOO_LARGE` | El cuerpo supera el límite establecido. |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | El `Content-Type` no es `application/json`. |
| 422 | `COOPERATIVE_UNAVAILABLE` | La cooperativa no existe o está inactiva (R2). |
| 422 | `PRODUCT_UNAVAILABLE` | Un producto no existe o está inactivo (R2). |
| 422 | `PRODUCT_COOPERATIVE_MISMATCH` | Un producto pertenece a otra cooperativa (R1). |
| 422 | `DUPLICATE_PRODUCT` | Un `productoId` aparece en más de una línea. |
| 422 | `AMOUNT_OUT_OF_RANGE` | El total no es un entero seguro (R7). |
| 500 | `INTERNAL_ERROR` | Error inesperado. |

Ejemplo de error de validación:

```json
{
  "code": "VALIDATION_ERROR",
  "message": "La petición contiene datos inválidos.",
  "details": [
    { "field": "lineas[0].cantidad", "message": "Debe ser un entero mayor que 0." },
    { "field": "lineas[1].precio", "message": "Campo no permitido." }
  ]
}
```

8. Reglas del Paso 1:
    * R1, R2, R3, R4, R5, R6, R7, R8 y R12;
    * la unicidad del producto dentro del pedido;
    * el estado inicial es `pendiente`.

### GET /api/pedidos/:id

1. Objetivo y comportamiento:
    * devuelve el pedido con sus líneas, su total y su estado;
    * no recalcula importes: devuelve los datos históricos guardados (R3 y R10).
2. Parámetros:
    * ruta: `id`;
    * query: ninguno;
    * body: ninguno.
3. Campos:

| Campo | Ubicación | Tipo | Obligatorio | Restricciones |
|---|---|---|---|---|
| `id` | ruta | string (UUID) | Sí | Formato UUID; si es inválido, `400`. |

4. Ejemplo de petición:

```http
GET /api/pedidos/c2a8f4d1-7e3b-4c9a-b5d2-8f1e3a6c9b07
```

5. Ejemplo de respuesta exitosa:

```json
{
  "data": {
    "id": "c2a8f4d1-7e3b-4c9a-b5d2-8f1e3a6c9b07",
    "cooperativaId": "6f1c2b8e-4a3d-4e7b-9c1a-2d5e8f0a1b23",
    "estado": "pendiente",
    "lineas": [
      {
        "productoId": "0b7e9a4c-1d2f-4a6b-8c3e-5f7a9b1c2d34",
        "nombreProducto": "Quinua real 1 kg",
        "precioUnitarioCentavos": 1999,
        "descuentoPb": 1500,
        "cantidad": 3
      },
      {
        "productoId": "9d4a1e7b-3c5f-4b2a-a6d8-1e3f5a7b9c45",
        "nombreProducto": "Miel de altura 500 g",
        "precioUnitarioCentavos": 550,
        "descuentoPb": 1000,
        "cantidad": 1
      }
    ],
    "totalCentavos": 5592,
    "moneda": "ARS",
    "creadoEn": "2026-12-09T19:30:00.000Z",
    "actualizadoEn": "2026-12-09T19:30:00.000Z"
  }
}
```

6. Código de éxito:
    * `200 OK`.
7. Errores:

| HTTP | `code` | Condición |
|---|---|---|
| 400 | `VALIDATION_ERROR` | El `id` no tiene formato UUID. |
| 404 | `ORDER_NOT_FOUND` | No existe un pedido con ese `id`. |
| 500 | `INTERNAL_ERROR` | Error inesperado. |

8. Reglas del Paso 1:
    * R3, R5, R10, R12 y R13.

### PATCH /api/pedidos/:id/estado

1. Objetivo y comportamiento:
    * cambia el estado si la transición es válida según R9, y actualiza `actualizadoEn`;
    * no modifica las líneas ni los importes (R10);
    * la comprobación del estado actual y su actualización deben ser atómicas, para que dos peticiones simultáneas no apliquen transiciones incompatibles. El mecanismo depende de la persistencia, que sigue pendiente.
2. Parámetros:
    * ruta: `id`;
    * query: ninguno;
    * body: JSON.
3. Campos:

| Campo | Ubicación | Tipo | Obligatorio | Restricciones |
|---|---|---|---|---|
| `id` | ruta | string (UUID) | Sí | Formato UUID; si es inválido, `400`. |
| `estado` | body | string | Sí | Uno de los cuatro estados del dominio: `pendiente`, `confirmado`, `entregado` o `cancelado`. Un valor desconocido genera `400`. No se admiten otros campos. |

Validación del estado:

| Caso | Resultado |
|---|---|
| Estado desconocido, por ejemplo `"enviado"` | `400 VALIDATION_ERROR` |
| Estado reconocido con transición permitida por R9 | `200` |
| Estado reconocido con transición no permitida, incluidos volver a `pendiente` o pedir el mismo estado actual | `409 INVALID_STATE_TRANSITION` |

Transiciones permitidas (R9):

| Estado actual | Puede pasar a |
|---|---|
| `pendiente` | `confirmado`, `cancelado` |
| `confirmado` | `entregado`, `cancelado` |
| `entregado` | Ninguno (estado final) |
| `cancelado` | Ninguno (estado final) |

4. Ejemplo de petición:

```http
PATCH /api/pedidos/c2a8f4d1-7e3b-4c9a-b5d2-8f1e3a6c9b07/estado
Content-Type: application/json
```

```json
{ "estado": "confirmado" }
```

5. Ejemplo de respuesta exitosa:

```json
{
  "data": {
    "id": "c2a8f4d1-7e3b-4c9a-b5d2-8f1e3a6c9b07",
    "cooperativaId": "6f1c2b8e-4a3d-4e7b-9c1a-2d5e8f0a1b23",
    "estado": "confirmado",
    "lineas": [
      {
        "productoId": "0b7e9a4c-1d2f-4a6b-8c3e-5f7a9b1c2d34",
        "nombreProducto": "Quinua real 1 kg",
        "precioUnitarioCentavos": 1999,
        "descuentoPb": 1500,
        "cantidad": 3
      },
      {
        "productoId": "9d4a1e7b-3c5f-4b2a-a6d8-1e3f5a7b9c45",
        "nombreProducto": "Miel de altura 500 g",
        "precioUnitarioCentavos": 550,
        "descuentoPb": 1000,
        "cantidad": 1
      }
    ],
    "totalCentavos": 5592,
    "moneda": "ARS",
    "creadoEn": "2026-12-09T19:30:00.000Z",
    "actualizadoEn": "2026-12-09T19:45:00.000Z"
  }
}
```

6. Código de éxito:
    * `200 OK`.
7. Errores:

| HTTP | `code` | Condición |
|---|---|---|
| 400 | `INVALID_JSON` | El cuerpo no es JSON válido. |
| 400 | `VALIDATION_ERROR` | `id` sin formato UUID, `estado` ausente o desconocido, o campos desconocidos. |
| 404 | `ORDER_NOT_FOUND` | No existe un pedido con ese `id`. |
| 409 | `INVALID_STATE_TRANSITION` | Transición no permitida, por ejemplo `entregado → cancelado`, `confirmado → pendiente` o `confirmado → confirmado`. |
| 413 | `PAYLOAD_TOO_LARGE` | El cuerpo supera el límite establecido. |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | El `Content-Type` no es `application/json`. |
| 500 | `INTERNAL_ERROR` | Error inesperado. |

8. Reglas del Paso 1:
    * R9, R10 y R13.

### Flujo completo

1. Crear:
    * `POST /api/pedidos` con el cuerpo del ejemplo;
    * responde `201`, con `Location`, el pedido `pendiente` y `"totalCentavos": 5592` ($ 55,92 ARS): 50 974 500 + 4 950 000 = 55 924 500 diezmilésimos de centavo, que se redondean a 5592 centavos.
2. Consultar:
    * `GET /api/pedidos/c2a8f4d1-7e3b-4c9a-b5d2-8f1e3a6c9b07`;
    * responde `200` con la misma representación.
3. Confirmar:
    * `PATCH /api/pedidos/c2a8f4d1-7e3b-4c9a-b5d2-8f1e3a6c9b07/estado` con `{ "estado": "confirmado" }`;
    * responde `200` con `"estado": "confirmado"`.
4. Entregar:
    * el mismo `PATCH` con `{ "estado": "entregado" }`;
    * responde `200` con `"estado": "entregado"`.
5. Intento no permitido:
    * el mismo `PATCH` con `{ "estado": "cancelado" }`;
    * responde `409`:

    ```json
    {
      "code": "INVALID_STATE_TRANSITION",
      "message": "No se puede pasar de entregado a cancelado."
    }
    ```

6. Cambio posterior de precio:
    * si el precio de un producto cambia después, `GET` sigue devolviendo `1999` y `5592`, por la regla R3.

### Limitaciones del contrato

| Limitación | Consecuencia | Estado |
|---|---|---|
| Sin control de acceso | Cualquiera que conozca el UUID puede consultar el pedido o cambiar su estado (R13). La API queda limitada al entorno local y no está preparada para exposición pública. | Pendiente |
| Sin endpoints de cooperativas ni productos | La web no puede obtener desde la API los `productoId`, nombres ni precios necesarios para armar un pedido. La integración con el frontend queda limitada. | Aceptada para el alcance actual |
| Datos del comprador no expuestos | Ningún endpoint devuelve el nombre ni el contacto, así que ni el comprador ni la cooperativa pueden recuperarlos desde la API. | Aceptada hasta definir el control de acceso |
| Sin idempotencia en POST | Un reenvío, por ejemplo un doble clic, puede crear pedidos duplicados. | Pendiente |
| Contacto sin formato | Solo se valida la longitud. | Aceptada por ahora |
| Atomicidad del cambio de estado | Requisito definido; el mecanismo depende de la persistencia. | Pendiente |
| Total de la web | `calcularTotal` (`web/src/carrito/calcularTotal.ts`) usa coma flotante y puede diferir del total oficial en casos de medio centavo; por ejemplo, un producto de 427 centavos con 50 % de descuento da `2.13` en `calcularTotal([{ precio: 4.27, cantidad: 1, descuento: 0.5 }])`, mientras que la API calcula 214 centavos (213,5 redondeado hacia arriba). El total oficial es siempre el de la API. | Documentada |
| Parser JSON | `api/src/app.ts` todavía no configura un parser JSON. Los errores `INVALID_JSON`, `PAYLOAD_TOO_LARGE` y `UNSUPPORTED_MEDIA_TYPE` dependen de esa configuración. | Para la implementación |

## 4. Estructura del backend

Pendiente: se define en el Paso 3, siguiendo la decisión de arquitectura del equipo (sección 7).

### Rutas
### Controladores
### Servicios
### Validaciones

## 5. Validaciones y manejo de errores

Pendiente: se define en el Paso 4. Las convenciones de error, el criterio de códigos de estado y el catálogo de errores aprobados en el Paso 2 están en la sección 3.

## 6. Reglas de negocio

| # | Regla | Origen |
|---|---|---|
| R1 | Un pedido pertenece a una única cooperativa, y todas sus líneas son productos de esa cooperativa. Un pedido con productos de otra cooperativa es inválido; no hay división automática. | Decisión del Paso 1 |
| R2 | Solo se pueden pedir productos activos de cooperativas activas, que ya están cargados en el sistema. | Propuesta del Paso 1, aprobada; carga previa decidida en la revisión |
| R3 | Al crear el pedido, el servidor copia en cada línea el nombre, el precio y el descuento vigentes del producto. Los cambios posteriores del producto no afectan pedidos existentes. | Decisión del Paso 1 |
| R4 | Importe exacto de una línea, en diezmilésimos de centavo: `precioUnitarioCentavos × cantidad × (10000 − descuentoPb)`. Es un entero, por lo que no hay redondeo por línea. | Decisión del Paso 1 |
| R5 | Total del pedido: suma de los importes exactos de las líneas, dividida por `10000` y redondeada una sola vez al centavo, con la mitad hacia arriba. Es el mismo criterio conceptual que `calcularTotal` (sumar y redondear al final), pero con aritmética entera exacta. | Decisión del Paso 1; requisito original de redondear el total |
| R6 | El cálculo oficial de los importes lo hace el backend. Los precios, descuentos y totales que envíe el cliente no se aceptan. | Decisión del Paso 1 |
| R7 | Aritmética segura: los cálculos internos usan `BigInt` para no perder precisión ni desbordar. Todo importe expuesto en JSON es un entero seguro compatible con `number`. Si el total no es un entero seguro, el pedido se rechaza. | Decisión del Paso 1 |
| R8 | La cantidad es un entero seguro mayor que 0. El descuento está entre 0 y 10000 puntos básicos. | Requisito original (cantidad no negativa, descuento 0–1), ajustado en el Paso 1 |
| R9 | Transiciones de estado: `pendiente → confirmado → entregado`, y `pendiente` o `confirmado → cancelado`. `entregado` y `cancelado` son finales. Cualquier otra transición se rechaza. | Requisito original (cambio de estado); estados y transiciones aprobados en el Paso 1 |
| R10 | Las líneas no se modifican después de crear el pedido; solo cambia su estado. | Propuesta del Paso 1, aprobada |
| R11 | Las cooperativas y los productos con pedidos no se borran: se desactivan con `activa` y `activo`. | Propuesta del Paso 1, aprobada |
| R12 | El nombre y el contacto del comprador no se registran en logs, y las pruebas usan valores ficticios. | Requisito original (`AGENTS.md`) |
| R13 | Conocer el UUID de un pedido no autoriza a consultarlo ni a modificarlo. El control de acceso queda pendiente de definición. | Decisión del Paso 1 |

### Ejemplos de cálculo

Pedido con dos líneas:

| Línea | Precio | Cantidad | Descuento | Importe exacto (diezmilésimos de centavo) |
|---|---|---|---|---|
| A | 1999 | 3 | 1500 pb (15 %) | 1999 × 3 × 8500 = 50 974 500 |
| B | 550 | 1 | 1000 pb (10 %) | 550 × 1 × 9000 = 4 950 000 |
| | | | Suma | 55 924 500 |

Total: 55 924 500 / 10000 = 5592,45 centavos, que se redondea a 5592 centavos, es decir, $ 55,92 ARS. `calcularTotal` da el mismo resultado: `55.92`.

Por qué no se almacenan subtotales redondeados: con una línea de 1 centavo al 50 % y otra de 2 centavos al 75 %, cada línea vale 0,5 centavos exactos.

- Redondeando cada línea: 1 + 1 = 2 centavos.
- Redondeando solo el total (R5): 0,5 + 0,5 = 1 centavo.

### Desbordamiento

`Number.MAX_SAFE_INTEGER` es 9 007 199 254 740 991. Un producto de 1 000 000 de centavos por 1 000 000 de unidades, multiplicado por `10000`, ya supera ese límite. Por eso:

- Los cálculos internos de R4 y R5 usan `BigInt`, que es nativo del lenguaje y no requiere dependencias.
- `BigInt` no sale del backend: `JSON.stringify` no lo serializa, y los clientes leen los números JSON como `number`.
- Todo importe expuesto en JSON (por ejemplo, `precioUnitarioCentavos` o `totalCentavos`) es un entero seguro compatible con `number` (R7).

## 7. Decisiones técnicas

| Tema | Decisión | Estado |
|---|---|---|
| Moneda | ARS, única para todo el sistema. | Aprobada |
| Dinero | Centavos enteros. | Aprobada |
| Descuentos | Puntos básicos enteros (0–10000). | Aprobada |
| Redondeo | Un solo redondeo del total al centavo, con la mitad hacia arriba. No se almacenan subtotales redondeados. | Aprobada |
| Aritmética | Exacta y controlando desbordamientos: `BigInt` solo en los cálculos internos; los importes expuestos en JSON son enteros seguros compatibles con `number`. El backend es la fuente oficial de los importes. | Aprobada |
| Identificadores | UUID. No sustituyen la autorización. | Aprobada |
| Datos del comprador | Solo nombre y contacto, sin cuentas de usuario. | Aprobada |
| Persistencia | Sin motor elegido; el modelo es relacional e independiente del motor. | Pendiente |
| Control de acceso | Sin definir. Hasta definirlo, la API queda limitada al entorno local y no está preparada para exposición pública. | Pendiente |
| Stock | Fuera del alcance actual. | Aprobada |
| Formato de respuestas | Éxito con `{ data }`; error con `{ code, message, details? }` y `details` con `field` y `message`. Códigos técnicos en inglés, en mayúsculas y con snake_case; mensajes en español. Convenciones de Qatu. | Aprobada (Paso 2) |
| Códigos de estado | `400` estructura, tipos, formatos y restricciones del contrato de entrada, `404` recurso inexistente, `409` conflicto de estado, `413` cuerpo demasiado grande, `415` tipo de contenido no admitido, `422` regla de negocio (aunque no requiera consultar datos almacenados), `500` error inesperado. La clasificación no depende del acceso a la persistencia. | Aprobada (Paso 2) |
| Campos desconocidos | Se rechazan con `400` en todos los niveles del cuerpo. | Aprobada (Paso 2) |
| Datos del comprador en respuestas | No se devuelven en ningún endpoint; se almacenan internamente. | Aprobada (Paso 2) |
| Rutas inexistentes | `404` con formato JSON uniforme (`ROUTE_NOT_FOUND`) en lugar del HTML de Express. | Aprobada (Paso 2) |
| Endpoints de cooperativas y productos | No se incorporan; limita la integración con el frontend. | Aprobada (Paso 2) |
| Idempotencia del POST | Riesgo de pedidos duplicados documentado. | Pendiente |
| Formato del contacto | Solo se valida la longitud. | Aprobada por ahora (Paso 2) |
| Arquitectura | Monolito modular por funcionalidades, con las capas Routes, Controllers, Services, Repositories, Schemas o validaciones y Shared. Toma como referencia el patrón de Qatu, sin copiar su código, sus dependencias ni sus reglas de negocio. El detalle se define en el Paso 3. | Decisión del equipo |
