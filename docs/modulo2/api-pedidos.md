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

Diseño aprobado en el Paso 3. Mantiene el modelo, las reglas R1 a R13 y los contratos del Paso 2.

### Referencia de Qatu

Durante el Paso 3, `docs/referencias-arquitectura.md` estaba vacío y `docs/modulo2/referencias-arquitectura.md` no existía. El diseño usa únicamente las convenciones de Qatu indicadas por el equipo en los prompts:

| Patrón | Tratamiento |
|---|---|
| Monolito modular por funcionalidades | Se reutiliza: un módulo por funcionalidad en `modules/`. |
| Capas Routes, Controllers, Services, Repositories, Schemas y Shared | Se adaptan: solo `pedidos` tiene todas las capas; `cooperativas` y `productos` tienen solo modelo e interfaz de repositorio, porque no tienen endpoints. |
| Respuestas `{ data }` y `{ code, message, details? }` | Se reutilizan (Paso 2). |
| Manejo centralizado de errores | Se reutiliza en `shared/middlewares/errorHandler.ts`. |
| Implementación, dependencias y reglas de negocio de Qatu | Fuera del alcance: no se asume ninguna dependencia de Qatu. |

### Nomenclatura

| Tipo de elemento | Idioma | Ejemplos |
|---|---|---|
| Entidades, módulos funcionales y campos del contrato | Español | `pedidos/`, `pedido.model.ts`, `cooperativaId`, `lineas` |
| Componentes transversales y funciones fábrica | Inglés | `createApp`, `createPedidosService`, `AppError`, `requireJson.ts`, `notFound.ts`, `errorHandler.ts` |
| Sufijos de archivo por responsabilidad | Inglés | `.routes`, `.controller`, `.service`, `.repository`, `.schemas`, `.model`, `.mapper`, `.calculation` |
| Implementaciones concretas de repositorios | Módulo en español; tecnología y sufijo en inglés | `<módulo>.<tecnología>.repository.ts`: `pedidos.memory.repository.ts` implementa la interfaz de `pedidos.repository.ts` |

### Árbol de carpetas y archivos

```text
api/src/
├── app.ts                               createApp(dependencies): rutas, notFound y errorHandler
├── app.test.ts                          prueba existente; se adapta a createApp al implementar
├── server.ts                            composición: repositorios en memoria con seeds, createApp y escucha en 127.0.0.1
├── modules/
│   ├── cooperativas/
│   │   ├── cooperativa.model.ts         tipo Cooperativa
│   │   └── cooperativas.repository.ts   interfaz CooperativasRepository
│   ├── productos/
│   │   ├── producto.model.ts            tipo Producto
│   │   └── productos.repository.ts      interfaz ProductosRepository
│   └── pedidos/
│       ├── pedido.model.ts              tipos Pedido, LineaPedido y EstadoPedido; transiciones (R9)
│       ├── pedido.model.test.ts
│       ├── pedido.calculation.ts        importes con BigInt (R4, R5 y R7)
│       ├── pedido.calculation.test.ts
│       ├── pedido.mapper.ts             Pedido → representación pública (sin comprador, con moneda ARS)
│       ├── pedido.mapper.test.ts
│       ├── pedidos.schemas.ts           validación de body y params (mecanismo: Paso 4)
│       ├── pedidos.schemas.test.ts
│       ├── pedidos.repository.ts        interfaz PedidosRepository
│       ├── pedidos.service.ts           createPedidosService: reglas de negocio
│       ├── pedidos.service.test.ts      con repositorios simulados
│       ├── pedidos.controller.ts        HTTP: schemas → service → mapper
│       ├── pedidos.routes.ts            POST /, GET /:id, PATCH /:id/estado
│       └── pedidos.routes.test.ts       integración HTTP con createApp y repositorios simulados
├── infrastructure/
│   ├── persistence/
│   │   └── memory/
│   │       ├── cooperativas.memory.repository.ts   implementación provisional de CooperativasRepository
│   │       ├── productos.memory.repository.ts      implementación provisional de ProductosRepository
│   │       ├── pedidos.memory.repository.ts        implementación provisional de PedidosRepository
│   │       └── pedidos.memory.repository.test.ts   contrato de atomicidad del adaptador en memoria
│   └── seeds/
│       ├── cooperativas.seed.ts         cooperativas ficticias
│       └── productos.seed.ts            productos ficticios
└── shared/
    ├── errors/
    │   ├── AppError.ts                  AppError (code, message, details), sin estado HTTP
    │   ├── errorStatus.ts               tabla código de error → estado HTTP
    │   └── errorStatus.test.ts
    ├── middlewares/
    │   ├── requireJson.ts               415 si el Content-Type no es application/json
    │   ├── notFound.ts                  404 ROUTE_NOT_FOUND
    │   └── errorHandler.ts              traduce errores a { code, message, details? }
    └── validation.ts                    solo si el Paso 4 elige validación manual
```

No hay capas vacías: `cooperativas` y `productos` no tienen routes, controllers ni services porque no tienen endpoints propios.

### Responsabilidades y dependencias

| Componente | Responsabilidad | Puede depender de | No puede depender de |
|---|---|---|---|
| `app.ts` (`createApp`) | Crear la app con las dependencias recibidas; desactivar `x-powered-by`; registrar rutas, `notFound` y `errorHandler`. | Express, routes, middlewares, `createPedidosService` | Implementaciones concretas de persistencia |
| `server.ts` | Punto de composición: crear los repositorios en memoria con los seeds, el reloj y el generador de UUID; validar `PORT`; escuchar en `127.0.0.1`. | `app.ts`, `infrastructure/` | — |
| `pedidos.routes.ts` | Asociar rutas con `requireJson`, el parser JSON y el controller. | Express, `requireJson`, controller | Service, repositorios |
| `pedidos.controller.ts` | Leer `req`, validar con schemas, invocar el service, mapear la respuesta y responder `201` con `Location` o `200` con `{ data }`. | Express (tipos), schemas, service, mapper | Repositorios, cálculo |
| `pedidos.schemas.ts` | Validar estructura, tipos, formatos, restricciones y campos desconocidos (400). | `AppError`, utilidades de validación (Paso 4) | Express, service, repositorios |
| `pedidos.service.ts` (`createPedidosService`) | Reglas R1 a R11 y R13: unicidad, disponibilidad, copia histórica, cálculo, transiciones y actualización condicional. | Interfaces de repositorios, modelo, cálculo, `AppError`, `now` y `generateId` inyectados | Express, implementaciones concretas |
| `pedido.calculation.ts` | Funciones puras con `BigInt`; devuelve un `number` seguro o lanza `AMOUNT_OUT_OF_RANGE`. | `AppError` | Todo lo demás |
| `pedido.model.ts` | Tipos del dominio y función pura de transición (R9). | Nada | Todo |
| `pedido.mapper.ts` | Representación pública: sin `comprador`, sin `id` de líneas, con `moneda: 'ARS'`. | Modelo | Express |
| `modules/*/*.repository.ts` | Interfaces asíncronas de acceso a datos, dentro de cada módulo. | Tipos del modelo | Express, almacenamiento concreto |
| `infrastructure/persistence/memory/*.memory.repository.ts` | Implementaciones provisionales que cumplen las interfaces. | Interfaces y modelos | Express, services |
| `infrastructure/seeds/*` | Datos ficticios precargados, separados de la lógica de negocio. | Modelos | Todo lo demás |
| `AppError.ts` | Error de la aplicación con `code`, `message` y `details`, independiente de Express. | Nada | Express |
| `errorStatus.ts` | Traducción de cada código de error a su estado HTTP. | `AppError` | Express |
| `requireJson.ts` | Responder `415 UNSUPPORTED_MEDIA_TYPE` si el `Content-Type` no es JSON. | Express, `AppError` | Módulos |
| `notFound.ts` | Responder `404 ROUTE_NOT_FOUND` en JSON. | Express, `AppError` | Módulos |
| `errorHandler.ts` | Traducir `AppError` con `errorStatus`, los errores del parser (`entity.parse.failed` a `INVALID_JSON`, `entity.too.large` a `PAYLOAD_TOO_LARGE`) y cualquier otro error a `500 INTERNAL_ERROR` genérico. No reenvía `err.message` del parser, que incluye fragmentos del cuerpo, ni registra cuerpos o datos personales (R12). | Express, `AppError`, `errorStatus` | Módulos |

Inyección de dependencias:

- Sin frameworks: funciones fábrica que reciben sus dependencias, por ejemplo `createPedidosService({ pedidosRepository, productosRepository, cooperativasRepository, now, generateId })`.
- `createApp(dependencies)` recibe los repositorios, `now` y `generateId`, y arma el service.
- `server.ts` inyecta las implementaciones en memoria y `crypto.randomUUID`; las pruebas inyectan repositorios simulados, un reloj fijo y UUID conocidos.

### Diagrama de componentes

```mermaid
flowchart LR
  subgraph Composicion[Composición]
    server[server.ts] --> createApp[app.ts: createApp]
    server --> memoria[infrastructure/persistence/memory]
    memoria --> seeds[infrastructure/seeds]
  end
  subgraph HTTP
    createApp --> rutas[pedidos.routes]
    createApp --> notFound[notFound]
    createApp --> errorHandler[errorHandler]
    rutas --> requireJson[requireJson]
    rutas --> parser[express.json 100kb]
    rutas --> ctrl[pedidos.controller]
  end
  subgraph Pedidos[modules/pedidos]
    ctrl --> schemas[pedidos.schemas]
    ctrl --> service[pedidos.service]
    ctrl --> mapper[pedido.mapper]
    service --> calculo[pedido.calculation]
    service --> modelo[pedido.model]
    service --> repoPed[[PedidosRepository]]
  end
  subgraph Catalogo[modules/cooperativas y modules/productos]
    service --> repoCoop[[CooperativasRepository]]
    service --> repoProd[[ProductosRepository]]
  end
  subgraph Shared[shared]
    schemas --> appError[errors/AppError]
    service --> appError
    calculo --> appError
    errorHandler --> appError
    errorHandler --> errorStatus[errors/errorStatus]
  end
  memoria -. implementa .-> repoPed
  memoria -. implementa .-> repoCoop
  memoria -. implementa .-> repoProd
```

### Diagramas de secuencia

Cada rama de error termina con la respuesta del `errorHandler`; la ejecución no continúa después.

#### POST /api/pedidos

```mermaid
sequenceDiagram
  autonumber
  participant C as Cliente
  participant RJ as requireJson
  participant P as express.json (100kb)
  participant Ct as Controller
  participant Sc as Schemas
  participant Sv as Service
  participant RC as CooperativasRepo
  participant RP as ProductosRepo
  participant Ca as Cálculo (BigInt)
  participant RPe as PedidosRepo
  participant M as Mapper
  participant H as errorHandler

  C->>RJ: POST /api/pedidos
  alt Content-Type no es JSON
    RJ->>H: AppError UNSUPPORTED_MEDIA_TYPE
    H-->>C: 415
  else Content-Type JSON
    RJ->>P: next()
    alt JSON inválido o cuerpo > 100kb
      P->>H: error del parser
      H-->>C: 400 INVALID_JSON o 413 PAYLOAD_TOO_LARGE
    else cuerpo parseado
      P->>Ct: req.body
      Ct->>Sc: validar cuerpo
      alt estructura, tipos, formatos o campos desconocidos
        Sc->>H: AppError VALIDATION_ERROR
        H-->>C: 400 con details
      else DTO válido
        Sc-->>Ct: DTO tipado
        Ct->>Sv: crearPedido(dto)
        alt producto repetido
          Sv->>H: AppError DUPLICATE_PRODUCT
          H-->>C: 422
        else sin repetidos
          Sv->>RC: buscarPorId(cooperativaId)
          RC-->>Sv: Cooperativa o null
          Sv->>RP: buscarPorIds(productoIds)
          RP-->>Sv: Productos encontrados
          alt cooperativa o producto no disponible, o de otra cooperativa
            Sv->>H: AppError COOPERATIVE_UNAVAILABLE, PRODUCT_UNAVAILABLE o PRODUCT_COOPERATIVE_MISMATCH
            H-->>C: 422
          else disponibles (R1, R2)
            Sv->>Sv: copiar nombre, precio y descuento vigentes (R3)
            Sv->>Ca: calcular total
            alt total no es entero seguro
              Ca->>H: AppError AMOUNT_OUT_OF_RANGE
              H-->>C: 422
            else total válido
              Ca-->>Sv: totalCentavos
              Sv->>RPe: crear(pedido con líneas) [atómico]
              RPe-->>Sv: Pedido
              Sv-->>Ct: Pedido
              Ct->>M: mapear
              M-->>Ct: representación sin comprador
              Ct-->>C: 201 + Location + { data }
            end
          end
        end
      end
    end
  end
```

#### GET /api/pedidos/:id

```mermaid
sequenceDiagram
  autonumber
  participant C as Cliente
  participant Ct as Controller
  participant Sc as Schemas
  participant Sv as Service
  participant RPe as PedidosRepo
  participant M as Mapper
  participant H as errorHandler

  C->>Ct: GET /api/pedidos/:id
  Ct->>Sc: validar id
  alt UUID con formato inválido
    Sc->>H: AppError VALIDATION_ERROR
    H-->>C: 400
  else UUID válido
    Sc-->>Ct: id
    Ct->>Sv: obtenerPedido(id)
    Sv->>RPe: buscarPorId(id)
    RPe-->>Sv: Pedido o null
    alt no existe
      Sv->>H: AppError ORDER_NOT_FOUND
      H-->>C: 404
    else existe
      Sv-->>Ct: Pedido (datos históricos)
      Ct->>M: mapear
      M-->>Ct: representación sin comprador
      Ct-->>C: 200 { data }
    end
  end
```

#### PATCH /api/pedidos/:id/estado

```mermaid
sequenceDiagram
  autonumber
  participant C as Cliente
  participant RJ as requireJson
  participant P as express.json (100kb)
  participant Ct as Controller
  participant Sc as Schemas
  participant Sv as Service
  participant Mo as Modelo (transiciones)
  participant RPe as PedidosRepo
  participant M as Mapper
  participant H as errorHandler

  C->>RJ: PATCH /api/pedidos/:id/estado
  alt Content-Type no es JSON
    RJ->>H: AppError UNSUPPORTED_MEDIA_TYPE
    H-->>C: 415
  else Content-Type JSON
    RJ->>P: next()
    alt JSON inválido o cuerpo > 100kb
      P->>H: error del parser
      H-->>C: 400 INVALID_JSON o 413 PAYLOAD_TOO_LARGE
    else cuerpo parseado
      P->>Ct: req
      Ct->>Sc: validar id y { estado }
      alt UUID inválido, estado desconocido o campos desconocidos
        Sc->>H: AppError VALIDATION_ERROR
        H-->>C: 400
      else válido
        Sc-->>Ct: id y estado
        Ct->>Sv: cambiarEstado(id, estado)
        Sv->>RPe: buscarPorId(id)
        RPe-->>Sv: Pedido o null
        alt no existe
          Sv->>H: AppError ORDER_NOT_FOUND
          H-->>C: 404
        else existe
          Sv->>Mo: puedeTransicionar(actual, nuevo)
          Mo-->>Sv: sí o no
          alt transición no permitida (incluye el mismo estado y volver a pendiente)
            Sv->>H: AppError INVALID_STATE_TRANSITION
            H-->>C: 409
          else permitida
            Sv->>RPe: actualizarEstado(id, actual, nuevo, now()) [atómico]
            RPe-->>Sv: Pedido o null
            alt null: el estado cambió de forma concurrente
              Sv->>H: AppError INVALID_STATE_TRANSITION
              H-->>C: 409
            else actualizado
              Sv-->>Ct: Pedido
              Ct->>M: mapear
              M-->>Ct: representación sin comprador
              Ct-->>C: 200 { data }
            end
          end
        end
      end
    end
  end
```

### Contratos de repositorios

Interfaces asíncronas, definidas dentro de cada módulo. Los services solo dependen de ellas.

| Repositorio | Operación | Contrato |
|---|---|---|
| `CooperativasRepository` | `buscarPorId(id)` | Devuelve la `Cooperativa` o `null`. Solo lectura. |
| `ProductosRepository` | `buscarPorIds(ids)` | Devuelve los productos encontrados, sin garantizar el orden; los inexistentes no aparecen. Solo lectura. |
| `PedidosRepository` | `crear(pedido)` | Guarda el pedido con todas sus líneas en una operación atómica: se guarda todo o nada. |
| `PedidosRepository` | `buscarPorId(id)` | Devuelve el `Pedido` con sus líneas y los datos del comprador (uso interno), o `null`. |
| `PedidosRepository` | `actualizarEstado(id, estadoEsperado, estadoNuevo, actualizadoEn)` | Actualización condicional atómica: solo cambia si el estado actual sigue siendo `estadoEsperado`. Devuelve el pedido actualizado o `null`. |

#### Adaptador provisional en memoria

Implementación provisional para el entorno local. No es una elección de base de datos: los datos se pierden al reiniciar el proceso.

| Contrato | Cómo lo cumple el adaptador en memoria |
|---|---|
| Interfaz asíncrona | Los métodos devuelven promesas, pero la lectura, la comprobación y la escritura de cada operación ocurren sin `await` intermedios. |
| Creación atómica | El pedido y sus líneas se construyen completos antes de guardarse y se guardan como un único objeto en una sola escritura sobre un `Map`. Si algo falla antes, no queda nada guardado. |
| Actualización condicional | Dentro del mismo método, sin `await`, compara el estado actual con `estadoEsperado` y, solo si coincide, escribe el nuevo estado y `actualizadoEn`. Como Node ejecuta JavaScript en un único hilo, ninguna otra petición puede intercalarse. |
| Aislamiento | Guarda y devuelve copias, para que modificar un objeto devuelto no altere los datos guardados. |
| Datos iniciales | Las cooperativas y los productos se cargan desde `infrastructure/seeds/`, con datos ficticios. |
| Alcance | Válido solo para un proceso. No sirve para varias instancias ni conserva datos entre reinicios. |

### Configuración de Express

`server.ts` crea los repositorios en memoria con los seeds, llama a `createApp(dependencies)`, valida `PORT` y escucha solo en `127.0.0.1`.

Registro en `createApp`:

| Orden | Elemento |
|---|---|
| 1 | `app.disable('x-powered-by')` |
| 2 | `app.use('/api/pedidos', pedidosRouter)` |
| 3 | `notFound` |
| 4 | `errorHandler`, el último middleware |

El parser JSON no se registra globalmente: se aplica solo a las rutas que necesitan cuerpo JSON.

| Ruta | Cadena de procesamiento |
|---|---|
| `POST /api/pedidos` | `requireJson` → `express.json({ limit: '100kb' })` → controller → schemas → service → mapper |
| `PATCH /api/pedidos/:id/estado` | `requireJson` → `express.json({ limit: '100kb' })` → controller → schemas → service → mapper |
| `GET /api/pedidos/:id` | controller → schemas → service → mapper |

No se usan wrappers asíncronos: Express 5 propaga al `errorHandler` los errores de los handlers `async`. Se verificó con Express 5.3.0 durante el Paso 3, junto con el comportamiento del parser: JSON inválido da un error `entity.parse.failed` con estado 400, un cuerpo mayor al límite da `entity.too.large` con estado 413, y con `text/plain` o sin `Content-Type` no lanza error y deja `req.body` como `undefined`. Por eso hace falta `requireJson`.

### Estrategia de pruebas

Se mantienen `node:test`, `node:assert/strict` y las pruebas junto a sus componentes. Las pruebas existentes se conservan; su configuración se adapta recién al comenzar la implementación.

| Tipo | Archivo | Qué cubre |
|---|---|---|
| Cálculo | `pedido.calculation.test.ts` | Ejemplo de 5592 centavos, redondeo de la mitad hacia arriba (427 centavos con 50 % dan 214), descuentos 0 y 10000, desbordamiento (`AMOUNT_OUT_OF_RANGE`). |
| Modelo | `pedido.model.test.ts` | Las 16 combinaciones de estado actual y nuevo de R9. |
| Mapper | `pedido.mapper.test.ts` | Que la representación no incluye `comprador` ni datos personales, incluye `moneda: 'ARS'` y no expone el `id` de las líneas. |
| Validación | `pedidos.schemas.test.ts` | Tipos, UUID, longitudes, enteros seguros, estados desconocidos, campos desconocidos anidados y forma de `details`. |
| Errores | `errorStatus.test.ts` | La traducción de los 13 códigos a su estado HTTP. |
| Service | `pedidos.service.test.ts` | Con repositorios simulados, reloj fijo y UUID conocidos: R1, R2, R3 (cambiar el precio después no altera el pedido), duplicados, transiciones y la respuesta `null` de `actualizarEstado`. |
| Integración HTTP | `pedidos.routes.test.ts` | Con `createApp` y repositorios simulados, servidor en puerto `0`: 201 con `Location`, 200, 400, 404, 409, 413, 415, 422 y 500; formatos `{ data }` y `{ code, message, details? }`; ninguna respuesta con `comprador`. |
| Adaptador en memoria | `pedidos.memory.repository.test.ts` | Contrato de la implementación concreta: creación completa o nada y actualización condicional que devuelve `null` cuando el estado no coincide. |
| Existente | `app.test.ts` | 404 sin `x-powered-by`; se adapta a `createApp` al implementar. |

Pruebas con repositorios simulados y pruebas de implementaciones concretas:

- Las pruebas de service e integración usan repositorios simulados: verifican las reglas y el comportamiento HTTP, no la atomicidad real del almacenamiento.
- La atomicidad se verifica en las pruebas de cada implementación concreta: hoy, el adaptador en memoria; cuando se elija una base de datos, su adaptador deberá pasar las mismas pruebas de contrato.

Ajuste de scripts aprobado para la implementación: en `api/package.json`, `test` y `test:watch` usarán el patrón `"src/**/*.test.ts"` entre comillas. Durante el Paso 3 se verificó en una copia aislada que el patrón actual `src/*.test.ts` no descubre pruebas en subdirectorios y el recursivo sí. `api/tsconfig.build.json` ya excluye `src/**/*.test.ts`.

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
| Persistencia | Sin motor de base de datos elegido; el modelo es relacional e independiente del motor. | Pendiente |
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
| Persistencia provisional | Repositorios en memoria para el entorno local, con datos ficticios precargados desde `infrastructure/seeds/`. Los datos se pierden al reiniciar. No es una elección definitiva de base de datos. | Aprobada (Paso 3) |
| Inyección de dependencias | Funciones fábrica sin frameworks: `createApp(dependencies)` y `createPedidosService(...)`, con repositorios, `now` y `generateId` inyectados. | Aprobada (Paso 3) |
| Organización | `modules/` por funcionalidad, con sufijos por responsabilidad; interfaces de repositorio dentro de cada módulo; `infrastructure/` para implementaciones provisionales y seeds; `shared/` para errores y middlewares. | Aprobada (Paso 3) |
| Nomenclatura | Entidades, módulos y campos del contrato en español; componentes transversales y funciones fábrica en inglés. Las implementaciones concretas de repositorios siguen el patrón `<módulo>.<tecnología>.repository.ts`. | Aprobada (Paso 3) |
| Errores internos | `AppError` independiente de Express; la traducción a estado HTTP está en `errorStatus.ts`. | Aprobada (Paso 3) |
| Parser JSON | `requireJson` y `express.json({ limit: '100kb' })` solo en las rutas con cuerpo JSON, no de forma global. | Aprobada (Paso 3) |
| Errores asíncronos | Sin wrappers: se usa la propagación nativa de Express 5. | Aprobada (Paso 3) |
| Mecanismo de validación | Validación manual o Zod. | Pendiente (Paso 4) |
| Scripts de pruebas | Patrón recursivo `"src/**/*.test.ts"` en `test` y `test:watch` de la API. | Aprobado para la implementación |
| Arquitectura | Monolito modular por funcionalidades, con las capas Routes, Controllers, Services, Repositories, Schemas y Shared. Toma como referencia el patrón de Qatu, sin copiar su código, sus dependencias ni sus reglas de negocio. Detalle en la sección 4. | Decisión del equipo; diseño aprobado (Paso 3) |
