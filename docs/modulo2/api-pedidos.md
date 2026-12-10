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
| Formato | JSON en UTF-8. POST y PATCH exigen `Content-Type: application/json`, opcionalmente con `charset=utf-8`; con otro tipo de contenido, sin él, con otro charset o con un cuerpo comprimido, responden `415` (detalle en la sección 5). |
| Respuesta exitosa | `{ "data": ... }` |
| Respuesta de error | `{ "code": string, "message": string, "details"?: [{ "field": string, "message": string }] }` |
| `code` | Código técnico en inglés, en mayúsculas y con snake_case. |
| `message` | Texto descriptivo en español. No incluye stack traces, datos internos ni datos personales. |
| `details` | Solo en `VALIDATION_ERROR`. `field` indica la ruta del campo (por ejemplo, `lineas[0].cantidad` o `comprador.nombre`), o `body` si el cuerpo no es un objeto. Nunca repite el valor recibido. Las claves desconocidas con nombres arbitrarios se informan en la ruta del objeto que las contiene (sección 5). |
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
| 400 | `VALIDATION_ERROR` | Cuerpo que no es un objeto o que falta; campos faltantes, desconocidos o con tipo, formato o longitud incorrectos. Incluye `details`. |
| 404 | `ORDER_NOT_FOUND` | No existe un pedido con ese UUID. |
| 404 | `ROUTE_NOT_FOUND` | La ruta no existe. |
| 409 | `INVALID_STATE_TRANSITION` | La transición de estado no está permitida. |
| 413 | `PAYLOAD_TOO_LARGE` | El cuerpo supera el límite establecido. |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | El tipo de contenido no es `application/json` en UTF-8, o el cuerpo está comprimido. |
| 422 | `COOPERATIVE_UNAVAILABLE` | La cooperativa no existe o está inactiva (R2). |
| 422 | `PRODUCT_UNAVAILABLE` | Un producto no existe o está inactivo (R2). |
| 422 | `PRODUCT_COOPERATIVE_MISMATCH` | Un producto no pertenece a la cooperativa del pedido (R1). |
| 422 | `DUPLICATE_PRODUCT` | El mismo `productoId` aparece en más de una línea. |
| 422 | `AMOUNT_OUT_OF_RANGE` | El total no es un entero seguro (R7). |
| 500 | `INTERNAL_ERROR` | Error inesperado. |

El límite del cuerpo (100 kB, es decir, 102 400 bytes), los mensajes de cada código y el detalle de las validaciones están en la sección 5.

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
| 400 | `VALIDATION_ERROR` | El cuerpo no es un objeto o falta, falta un campo, hay un tipo incorrecto, un UUID mal formado, `lineas` vacío, una cantidad no entera, no segura o menor que 1, un texto vacío, de más de 100 caracteres o con caracteres de control, o un campo desconocido en cualquier nivel. |
| 413 | `PAYLOAD_TOO_LARGE` | El cuerpo supera el límite establecido. |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | El `Content-Type` no es `application/json` en UTF-8, o el cuerpo está comprimido. |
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
| 400 | `VALIDATION_ERROR` | `id` sin formato UUID, cuerpo que no es un objeto o que falta, `estado` ausente o desconocido, o campos desconocidos. |
| 404 | `ORDER_NOT_FOUND` | No existe un pedido con ese `id`. |
| 409 | `INVALID_STATE_TRANSITION` | Transición no permitida, por ejemplo `entregado → cancelado`, `confirmado → pendiente` o `confirmado → confirmado`. |
| 413 | `PAYLOAD_TOO_LARGE` | El cuerpo supera el límite establecido. |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | El `Content-Type` no es `application/json` en UTF-8, o el cuerpo está comprimido. |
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
    │   ├── requireJson.ts               delega 415 si el Content-Type no es application/json en UTF-8
    │   ├── requireJson.test.ts
    │   ├── notFound.ts                  delega 404 ROUTE_NOT_FOUND
    │   ├── errorHandler.ts              traduce errores a { code, message, details? }
    │   └── errorHandler.test.ts
    ├── validation.ts                    adaptador Zod → AppError VALIDATION_ERROR (Paso 4)
    └── validation.test.ts
```

No hay capas vacías: `cooperativas` y `productos` no tienen routes, controllers ni services porque no tienen endpoints propios.

### Responsabilidades y dependencias

| Componente | Responsabilidad | Puede depender de | No puede depender de |
|---|---|---|---|
| `app.ts` (`createApp`) | Crear la app con las dependencias recibidas; desactivar `x-powered-by`; registrar rutas, `notFound` y `errorHandler`. | Express, routes, middlewares, `createPedidosService` | Implementaciones concretas de persistencia |
| `server.ts` | Punto de composición: crear los repositorios en memoria con los seeds, el reloj y el generador de UUID; validar `PORT`; escuchar en `127.0.0.1`. | `app.ts`, `infrastructure/` | — |
| `pedidos.routes.ts` | Asociar rutas con `requireJson`, el parser JSON y el controller. | Express, `requireJson`, controller | Service, repositorios |
| `pedidos.controller.ts` | Leer `req`, validar con schemas, invocar el service, mapear la respuesta y responder `201` con `Location` o `200` con `{ data }`. | Express (tipos), schemas, service, mapper | Repositorios, cálculo |
| `pedidos.schemas.ts` | Schemas de Zod: estructura, tipos, formatos, restricciones y campos desconocidos (400). | Zod, `shared/validation.ts` | Express, service, repositorios |
| `pedidos.service.ts` (`createPedidosService`) | Reglas R1 a R11 y R13: unicidad, disponibilidad, copia histórica, cálculo, transiciones y actualización condicional. | Interfaces de repositorios, modelo, cálculo, `AppError`, `now` y `generateId` inyectados | Express, implementaciones concretas |
| `pedido.calculation.ts` | Funciones puras con `BigInt`; devuelve un `number` seguro o lanza `AMOUNT_OUT_OF_RANGE`. | `AppError` | Todo lo demás |
| `pedido.model.ts` | Tipos del dominio y función pura de transición (R9). | Nada | Todo |
| `pedido.mapper.ts` | Representación pública: sin `comprador`, sin `id` de líneas, con `moneda: 'ARS'`. | Modelo | Express |
| `modules/*/*.repository.ts` | Interfaces asíncronas de acceso a datos, dentro de cada módulo. | Tipos del modelo | Express, almacenamiento concreto |
| `infrastructure/persistence/memory/*.memory.repository.ts` | Implementaciones provisionales que cumplen las interfaces. | Interfaces y modelos | Express, services |
| `infrastructure/seeds/*` | Datos ficticios precargados, separados de la lógica de negocio. | Modelos | Todo lo demás |
| `AppError.ts` | Error de la aplicación con `code`, `message` y `details`, independiente de Express. | Nada | Express |
| `errorStatus.ts` | Traducción de cada código de error a su estado HTTP. | `AppError` | Express |
| `requireJson.ts` | Si el `Content-Type` no es `application/json` en UTF-8, delegar `AppError UNSUPPORTED_MEDIA_TYPE` al `errorHandler` con `next`; no responde directamente. | Express, `AppError` | Módulos |
| `notFound.ts` | Delegar `AppError ROUTE_NOT_FOUND` al `errorHandler` con `next`; no responde directamente. | Express, `AppError` | Módulos |
| `validation.ts` | Convertir los problemas de Zod en `AppError VALIDATION_ERROR` con `details` controlados (Paso 4). | Zod, `AppError` | Express, módulos |
| `errorHandler.ts` | Generar todas las respuestas de error: `AppError` con `errorStatus`, errores del parser según su `type`, errores de decodificación de `:id` identificados y cualquier otro error como `500 INTERNAL_ERROR` genérico. No reenvía mensajes de errores, que pueden incluir fragmentos del cuerpo, y registra solo información controlada (R12). Detalle en la sección 5. | Express, `AppError`, `errorStatus` | Módulos, Zod |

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
  alt Content-Type no es application/json en UTF-8
    RJ->>H: AppError UNSUPPORTED_MEDIA_TYPE
    H-->>C: 415
  else Content-Type JSON
    RJ->>P: next()
    alt JSON inválido, cuerpo > 100kb o cuerpo comprimido
      P->>H: error del parser
      H-->>C: 400 INVALID_JSON, 413 PAYLOAD_TOO_LARGE o 415 UNSUPPORTED_MEDIA_TYPE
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
  alt Content-Type no es application/json en UTF-8
    RJ->>H: AppError UNSUPPORTED_MEDIA_TYPE
    H-->>C: 415
  else Content-Type JSON
    RJ->>P: next()
    alt JSON inválido, cuerpo > 100kb o cuerpo comprimido
      P->>H: error del parser
      H-->>C: 400 INVALID_JSON, 413 PAYLOAD_TOO_LARGE o 415 UNSUPPORTED_MEDIA_TYPE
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
| `POST /api/pedidos` | `requireJson` → `express.json({ limit: '100kb', strict: false, inflate: false })` → controller → schemas → service → mapper |
| `PATCH /api/pedidos/:id/estado` | `requireJson` → `express.json({ limit: '100kb', strict: false, inflate: false })` → controller → schemas → service → mapper |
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
| Adaptador de validación | `validation.test.ts` | Rutas de `field`, `body` en la raíz, mensajes controlados y ausencia de mensajes de Zod y de valores recibidos (Paso 4). |
| Middlewares | `requireJson.test.ts`, `errorHandler.test.ts` | Gramática del `Content-Type`; traducción de `AppError`, errores del parser, decodificación de `:id`, errores inesperados y registro controlado (Paso 4). |
| Errores | `errorStatus.test.ts` | La traducción de los 13 códigos a su estado HTTP. |
| Service | `pedidos.service.test.ts` | Con repositorios simulados, reloj fijo y UUID conocidos: R1, R2, R3 (cambiar el precio después no altera el pedido), duplicados, transiciones y la respuesta `null` de `actualizarEstado`. |
| Integración HTTP | `pedidos.routes.test.ts` | Con `createApp` y repositorios simulados, servidor en puerto `0`: 201 con `Location`, 200, 400, 404, 409, 413, 415, 422 y 500; formatos `{ data }` y `{ code, message, details? }`; ninguna respuesta con `comprador`. El caso de PATCH concurrentes usa los adaptadores en memoria (Paso 4). |
| Adaptador en memoria | `pedidos.memory.repository.test.ts` | Contrato de la implementación concreta: creación completa o nada y actualización condicional que devuelve `null` cuando el estado no coincide. |
| Existente | `app.test.ts` | 404 sin `x-powered-by`; se adapta a `createApp` al implementar. |

La matriz detallada de casos de prueba, aprobada en el Paso 4, está en la sección 5.

Pruebas con repositorios simulados y pruebas de implementaciones concretas:

- Las pruebas de service e integración usan repositorios simulados: verifican las reglas y el comportamiento HTTP, no la atomicidad real del almacenamiento. La excepción es la prueba de PATCH concurrentes por HTTP, que inyecta los adaptadores en memoria en `createApp` (Paso 4).
- La atomicidad se verifica en las pruebas de cada implementación concreta: hoy, el adaptador en memoria; cuando se elija una base de datos, su adaptador deberá pasar las mismas pruebas de contrato.

Ajuste de scripts aprobado para la implementación: en `api/package.json`, `test` y `test:watch` usarán el patrón `"src/**/*.test.ts"` entre comillas. Durante el Paso 3 se verificó en una copia aislada que el patrón actual `src/*.test.ts` no descubre pruebas en subdirectorios y el recursivo sí. `api/tsconfig.build.json` ya excluye `src/**/*.test.ts`.

## 5. Validaciones y manejo de errores

Diseño aprobado en el Paso 4. Mantiene el modelo, las reglas R1 a R13, los contratos del Paso 2 y la arquitectura del Paso 3. Los códigos de error, sus estados HTTP y el formato `{ code, message, details? }` están en la sección 3.

Estado de las afirmaciones de esta sección:

| Marca | Significado |
|---|---|
| Verificado | Comportamiento comprobado durante el Paso 4 con Express 5.3.0 (body-parser 2.4.0) y Node 22.15.0, mediante scripts ejecutados fuera del repositorio. |
| Verificado (configuración anterior) | Comprobado durante el Paso 4 con `express.json({ limit: '100kb' })`, antes de aprobar `strict: false` e `inflate: false`. Debe confirmarse con la configuración final. |
| A verificar | Comportamiento que se debe confirmar con pruebas durante la implementación. Incluye todo lo relativo a Zod, que todavía no está instalado. |

### Mecanismo de validación

Se usa Zod 4. Su instalación queda para la etapa de implementación y requiere autorización explícita; hasta entonces no se modifican `package.json` ni el lockfile.

| Criterio | Validación manual | Zod 4 |
|---|---|---|
| Inferencia de tipos | Tipos del DTO escritos a mano, que pueden desalinearse de la validación. | `z.infer` deduce el tipo desde el schema. |
| Objetos y arrays anidados | Recorrido manual y armado de rutas. | Nativo, con la ruta de cada problema. |
| Campos desconocidos | Comparación manual de claves en cada nivel. | Objetos estrictos; el tratamiento de `__proto__` debe verificarse. |
| Errores estructurados | Se generan directamente. | Requiere un adaptador que controle rutas y mensajes. |
| Dependencias | Ninguna. | Una dependencia de producción. |
| Experiencia del equipo | — | Qatu usa Zod para validar entradas y centralizar los errores de validación. |

Motivos de la elección: el tipo del DTO y su validación salen de una misma definición, los objetos estrictos anidados son nativos, el equipo ya conoce la herramienta y un único adaptador concentra el formato de los errores.

Reglas para los schemas (`pedidos.schemas.ts`):

- Objetos estrictos en todos los niveles del cuerpo: raíz, `comprador` y cada elemento de `lineas`.
- Sin conversiones implícitas de tipos: no se usan `z.coerce` ni preprocesamientos que conviertan valores. `"2"`, `true` o `null` no son números.
- UUID con una expresión regular propia sobre el formato canónico (sección «Reglas comunes»), no con `z.uuid()`, que según su documentación exige versión y variante (a verificar).
- Cantidad: número entero mayor que 0 con una comprobación explícita de `Number.isSafeInteger`, sin depender del rango que aplique `.int()` (a verificar).
- Textos: `trim` y después comprobaciones propias de longitud y de caracteres de control. No se usan `.min()` ni `.max()` de Zod para la longitud, porque según su documentación cuentan unidades UTF-16 (a verificar).
- `estado`: enumeración exacta de los cuatro estados, sin normalización.
- Cada comprobación declara su mensaje en español.
- Las reglas de negocio no se validan en los schemas: `DUPLICATE_PRODUCT` y las demás reglas son del service.

Adaptador `shared/validation.ts`:

- Recibe un schema y la entrada, y devuelve el DTO tipado o lanza `AppError('VALIDATION_ERROR')` con `details`.
- Es el único componente compartido que conoce Zod. `AppError` no depende de Zod ni de Express.
- Convierte cada problema de Zod en `{ field, message }`:
  - `field`: la ruta en formato `comprador.nombre` o `lineas[0].cantidad`; un problema en la raíz usa `"body"`.
  - `message`: solo mensajes del conjunto controlado de esta sección. Si un problema trae otro mensaje, se reemplaza por «Valor inválido.».
  - Un campo obligatorio ausente se informa como «Campo obligatorio.». Cómo lo representa Zod 4 debe verificarse.
- No copia mensajes internos de Zod, valores recibidos (`input`) ni descripciones del tipo recibido.
- El DTO se construye desde la salida validada; nunca se copia el objeto de entrada con spread.

Representación de los campos desconocidos, para no exponer claves arbitrarias que puedan contener datos sensibles:

| Clave desconocida | `field` | `message` |
|---|---|---|
| Nombre de la lista cerrada de nombres del modelo y del contrato, por ejemplo `precio`, `descuento`, `total`, `subtotal`, `estado`, `id`, `precioCentavos`, `descuentoPb`, `totalCentavos` o `moneda` | Ruta completa, por ejemplo `lineas[1].precio` o `total` | «Campo no permitido.» |
| Cualquier otra clave, incluidas `__proto__` y claves con forma de dato personal | Ruta del objeto que la contiene: `body`, `comprador` o `lineas[1]` | «Contiene campos no permitidos.», un solo detalle por objeto |

La lista cerrada contiene únicamente nombres de atributos del modelo (sección 2) y de campos del contrato (sección 3), y los campos que el contrato menciona como rechazados (`precio`, `descuento`, `total`, `subtotal`). Las claves desconocidas tampoco se registran en los logs.

Propiedad `__proto__`: `JSON.parse` la crea como propiedad propia del objeto (verificado, configuración anterior). Debe rechazarse como clave desconocida en cualquier nivel. No se asume que Zod la rechace: se verificará durante la implementación y, si no la detecta, el adaptador comprobará las claves propias de cada objeto antes de aplicar el schema.

### Flujo por capas y precedencia

| Capa | Valida | Errores que puede generar |
|---|---|---|
| 1. Router de Express | Ruta, método y decodificación de `:id` | Sin coincidencia: `notFound`. Codificación porcentual inválida en `:id`: `URIError` con estado 400 |
| 2. `requireJson` (POST y PATCH) | `Content-Type` y charset | `UNSUPPORTED_MEDIA_TYPE` |
| 3. `express.json` (POST y PATCH) | Sintaxis JSON, tamaño y codificación de contenido | Errores del parser con `type` |
| 4. Controller | Nada por sí mismo: entrega `req.params` y `req.body` al adaptador de validación | — |
| 5. Schemas y adaptador | Forma del cuerpo, estructura, tipos, formatos, longitudes, caracteres de control y campos desconocidos | `VALIDATION_ERROR` con `details` |
| 6. Service, modelo y cálculo | Reglas de negocio, en el orden aprobado | `ORDER_NOT_FOUND`, `INVALID_STATE_TRANSITION` y los cinco códigos de `422` |
| 7. Repositorios | Atomicidad y actualización condicional | `null`, que el service convierte en `409`; fallas inesperadas |
| 8. Mapper | Representación sin datos personales | — |
| 9. `errorHandler` | Traducción de cualquier error a `{ code, message, details? }` | Todos |

Precedencia que resulta de este orden:

1. Ruta inexistente o método no definido: `404`. Excepción: si `:id` tiene una codificación porcentual inválida, Express falla al decodificarlo antes de comprobar el método y responde `400` (verificado).
2. Codificación inválida en `:id`: `400`.
3. Tipo de contenido o charset no admitidos: `415`.
4. Cuerpo demasiado grande (`413`), codificación de contenido no admitida (`415`) o JSON sintácticamente inválido (`400`).
5. Error de validación: `400`.
6. Pedido inexistente: `404`.
7. Transición no permitida (`409`) o regla de negocio incumplida (`422`).

Los schemas reúnen todos los errores de estructura en un solo `details`. Las reglas de negocio se detienen en el primer incumplimiento.

```mermaid
flowchart TD
  A[Petición] --> B{¿Ruta definida?}
  B -- No --> NF[notFound: AppError ROUTE_NOT_FOUND]
  B -- Sí --> C{¿id decodificable?}
  C -- No --> E1[URIError del router, status 400]
  C -- Sí --> B2{¿Método definido?}
  B2 -- No --> NF
  B2 -- Sí --> D{¿POST o PATCH?}
  D -- No, es GET --> CT[Controller]
  D -- Sí --> RJ{requireJson: ¿application/json en UTF-8?}
  RJ -- No --> E2[AppError UNSUPPORTED_MEDIA_TYPE]
  RJ -- Sí --> P{express.json}
  P -- Sintaxis, tamaño o codificación --> E3[Error del parser con type]
  P -- Correcto --> CT
  CT --> S{Schemas: ¿estructura válida?}
  S -- No --> E4[AppError VALIDATION_ERROR con details]
  S -- Sí --> SV{Service: ¿reglas cumplidas?}
  SV -- No --> E5[AppError 404, 409 o 422]
  SV -- Sí --> R[(Repositorio)]
  R -- null en la actualización condicional --> E5
  R -- Falla inesperada --> E6[Error desconocido]
  R -- Correcto --> M[Mapper sin datos del comprador]
  M --> OK[201 con Location o 200 con data]
  NF & E1 & E2 & E3 & E4 & E5 & E6 --> H[errorHandler]
  H --> T{¿Qué error es?}
  T -- AppError --> T1[errorStatus: código a HTTP]
  T -- Parser con type conocido --> T2[Código del catálogo según type]
  T -- Decodificación de parámetro identificada --> T3[400 VALIDATION_ERROR en id]
  T -- Cualquier otro --> T4[500 INTERNAL_ERROR y registro controlado]
  T1 & T2 & T3 & T4 --> RES[JSON con code, message y details opcional]
```

El diagrama no se validó con una herramienta de Mermaid.

### Validaciones HTTP

#### Tipo de contenido: `requireJson`

`requireJson` se aplica solo a POST y PATCH, antes del parser. Admite únicamente estas dos formas del encabezado `Content-Type`, sin distinguir mayúsculas y con espacios opcionales alrededor de `;` y `=`:

- `application/json`
- `application/json; charset=utf-8`, con el valor del charset entre comillas o sin ellas.

Sin `charset`, el cuerpo se interpreta como UTF-8, la codificación que exige JSON.

Cualquier otro valor responde `415 UNSUPPORTED_MEDIA_TYPE`: encabezado ausente o vacío, otros tipos (incluidos los `+json` y `text/plain`), charset distinto de `utf-8` (incluidos `utf8`, `utf-16le` y `latin1`), parámetros distintos de `charset`, `charset` repetido o sin valor, parámetros vacíos (`;;`) y listas de tipos.

Mecanismo: el encabezado completo se compara contra esa gramática cerrada, anclada al principio y al final. No se divide por `;` ni se toma solo el tipo de medio. Alternativas descartadas:

- Dividir el encabezado por `;`: acepta encabezados mal formados.
- `util.MIMEType` de Node: es permisivo (verificado). Acepta `application/json;;` y `charset` sin valor, y con `charset` repetido conserva el primero.
- El paquete `content-type`: requeriría agregar una dependencia directa.

`requireJson` es necesario aunque el parser también filtre, porque el parser por sí solo acepta `application/json;;`, `application/json; charset` y `charset=utf-16le` (verificado).

`requireJson` no responde: llama a `next(new AppError('UNSUPPORTED_MEDIA_TYPE'))` y el `errorHandler` genera la respuesta.

#### Parser: `express.json`

Configuración: `express.json({ limit: '100kb', strict: false, inflate: false })`, con el tipo por defecto (`application/json`).

| Opción | Efecto |
|---|---|
| `limit: '100kb'` | 102 400 bytes. Un cuerpo de 102 400 bytes se acepta y uno de 102 401 da `entity.too.large` (verificado). |
| `strict: false` | El parser solo comprueba la sintaxis: entrega cualquier valor JSON, incluidos strings, números, booleanos, `null` y arrays, y los schemas deciden (verificado). |
| `inflate: false` | No se admiten cuerpos comprimidos: cualquier `Content-Encoding` distinto de `identity` da `encoding.unsupported` con estado 415 (verificado con `gzip`; `identity` se acepta, verificado). |

#### Matriz de validaciones HTTP

| Caso | Resultado | Responsable | Estado |
|---|---|---|---|
| `application/json` con un objeto JSON | Sigue al controller | Parser | Verificado |
| `Application/JSON; Charset="UTF-8"` | Sigue | `requireJson` | Parser verificado con `charset="UTF-8"`; `requireJson`, a verificar |
| `charset=latin1`, `charset=utf-16le`, `charset=utf8` | `415 UNSUPPORTED_MEDIA_TYPE` | `requireJson` | Verificado que el parser rechaza `latin1` y acepta `utf-16le`; `requireJson`, a verificar |
| `application/json;;`, `application/json; charset`, `application/json; charset=utf-8; foo=bar`, `charset` repetido | `415` | `requireJson` | Verificado que el parser acepta los dos primeros; `requireJson`, a verificar |
| `application/json x`, `application/json, text/plain` | `415` | `requireJson` | Verificado que el parser los ignora y deja `req.body` como `undefined` |
| `application/merge-patch+json`, `text/plain`, sin `Content-Type` | `415` | `requireJson` | Verificado que el parser los ignora (configuración anterior) |
| `Content-Encoding: gzip` u otro distinto de `identity` | `415 UNSUPPORTED_MEDIA_TYPE` | Parser (`encoding.unsupported`) y `errorHandler` | Verificado con `gzip` |
| `Content-Encoding: identity` | Sigue | Parser | Verificado |
| JSON sintácticamente inválido o cuerpo con solo espacios | `400 INVALID_JSON` | Parser (`entity.parse.failed`) y `errorHandler` | Verificado |
| `"x"`, `1`, `true`, `null` o `[1]` | `400 VALIDATION_ERROR`, `field: "body"`, «Debe ser un objeto JSON.» | Schemas | Verificado que el parser los entrega |
| `{}` | `400 VALIDATION_ERROR` con un detalle por cada campo obligatorio | Schemas | Verificado que el parser entrega `{}` |
| `Content-Length: 0` | El parser entrega `{}`: `400 VALIDATION_ERROR` con los campos obligatorios | Schemas | Verificado |
| Sin cuerpo (sin `Content-Length` ni `Transfer-Encoding`) y `Content-Type` válido | `req.body` queda `undefined`: `400 VALIDATION_ERROR`, `field: "body"` | Schemas | Verificado (configuración anterior) |
| Cuerpo de 102 400 bytes / 102 401 bytes | Se acepta / `413 PAYLOAD_TOO_LARGE` | Parser y `errorHandler` | Verificado |
| Claves duplicadas, por ejemplo `{"a":1,"a":2}` | Se conserva el último valor, sin error | Parser | Verificado (configuración anterior) |
| Clave `__proto__` | Llega como propiedad propia; se rechaza como clave desconocida | Schemas y adaptador | Parser verificado (configuración anterior); rechazo, a verificar |
| `Content-Length` mayor que el cuerpo o conexión cortada (`request.size.invalid`, `request.aborted`) | `400 INVALID_JSON` si todavía se puede responder | Parser y `errorHandler` | En la prueba, el cliente recibió `400` sin cuerpo JSON (configuración anterior) |

Errores de transporte: si el cliente interrumpió la conexión, no siempre es posible devolver una respuesta JSON. El diseño no garantiza respuesta en ese caso.

#### Comportamientos de Express aceptados

| Comportamiento | Decisión | Estado |
|---|---|---|
| `HEAD` sobre las rutas GET | Respuesta automática de Express, sin cuerpo. | Verificado |
| `OPTIONS` sobre rutas existentes | Respuesta automática `200` con `Allow` y cuerpo de texto. Es una excepción explícita al formato JSON de los endpoints funcionales. | Verificado |
| Métodos no definidos, por ejemplo `DELETE /api/pedidos/:id` o `GET /api/pedidos` | `404 ROUTE_NOT_FOUND`; no se agrega `405` al catálogo. | Verificado |
| Mayúsculas y barra final en la ruta, por ejemplo `/API/PEDIDOS/{id}/` | Se aceptan, como hace Express por defecto. | Verificado |
| Claves JSON duplicadas | Se acepta el último valor, como limitación del parser estándar. | Verificado (configuración anterior) |
| Parámetros de query | Se ignoran. | Verificado |
| Codificación porcentual inválida en `:id` | `400 VALIDATION_ERROR` en `id`, también con métodos no definidos y antes de `requireJson`. | Verificado el comportamiento de Express; respuesta, a verificar |

No se incorporan endpoints funcionales nuevos.

### Validaciones de entrada por endpoint

Todas las validaciones de esta sección las hacen los schemas con el adaptador `shared/validation.ts`, y todo incumplimiento da `400 VALIDATION_ERROR` con un elemento en `details`. Ningún mensaje repite el valor recibido.

#### Reglas comunes

| Regla | Definición |
|---|---|
| UUID | Formato canónico `8-4-4-4-12` hexadecimal, sin exigir versión ni variante. Se aceptan mayúsculas y se normalizan a minúsculas. Son inválidos los formatos con llaves, sin guiones o con espacios. |
| Textos | `trim` de los extremos; los espacios internos se conservan. Después del `trim`, la longitud se mide en puntos de código Unicode (recorriendo el string con su iterador, no con `.length`) y no se admiten caracteres de control (categoría Unicode `Cc`, que incluye tabulaciones y saltos de línea). No se aplica normalización NFC. |
| Conversiones de tipo | No se admiten. |
| Campos desconocidos | Se rechazan en todos los niveles, con la representación de «Mecanismo de validación». |
| Cuerpo | Debe ser un objeto JSON; si no lo es o falta, el detalle usa `field: "body"`. |

Mensajes controlados de los detalles:

| Mensaje | Uso |
|---|---|
| «Campo obligatorio.» | Campo ausente. |
| «Debe ser un objeto JSON.» | Cuerpo que no es un objeto o que falta (`field: "body"`). |
| «Debe ser un objeto.» | `comprador` o una línea que no son objetos. |
| «Debe ser un texto.» | Tipo distinto de string en `nombre` o `contacto`. |
| «Debe ser un UUID válido.» | UUID con formato o tipo inválido. |
| «Debe tener entre 1 y 100 caracteres.» | Longitud fuera de rango después del `trim`. |
| «No puede contener caracteres de control.» | Texto con caracteres de la categoría `Cc` después del `trim`. |
| «Debe ser una lista con al menos un elemento.» | `lineas` vacía o que no es un array. |
| «Debe ser un entero mayor que 0.» | Cantidad no entera, no segura, menor que 1 o de otro tipo. |
| «Debe ser uno de: pendiente, confirmado, entregado, cancelado.» | Estado desconocido o de otro tipo. |
| «Campo no permitido.» | Clave desconocida de la lista cerrada. |
| «Contiene campos no permitidos.» | Clave desconocida arbitraria, informada en el objeto que la contiene. |
| «Valor inválido.» | Cualquier problema sin mensaje controlado. |

#### POST /api/pedidos

| Campo | Ubicación | Tipo | Obligatorio | Restricciones | Normalización | Válidos | Inválidos |
|---|---|---|---|---|---|---|---|
| (cuerpo) | body | objeto | Sí | Objeto JSON | — | `{...}` | `"x"`, `1`, `true`, `null`, `[]`, cuerpo ausente |
| `cooperativaId` | body | string | Sí | UUID canónico | A minúsculas | `6f1c2b8e-4a3d-4e7b-9c1a-2d5e8f0a1b23` | `"abc"`, `123`, `"{6f1c2b8e-…}"`, `""` |
| `comprador` | body | objeto | Sí | Solo `nombre` y `contacto` | — | `{ "nombre": …, "contacto": … }` | `"Ana"`, `[]`, `null` |
| `comprador.nombre` | body | string | Sí | 1 a 100 puntos de código después del `trim`; sin caracteres de control | `trim` | `"  Ana Ejemplo "` → `"Ana Ejemplo"`; 100 emojis | `""`, `"   "`, 101 puntos de código, `"Ana\nEjemplo"`, `42` |
| `comprador.contacto` | body | string | Sí | Igual que `nombre`; sin formato obligatorio | `trim` | `"ana@example.com"`, `"+54 9 11 0000-0000"` | `""`, 101 puntos de código, un número |
| `lineas` | body | array | Sí | Al menos 1 elemento; sin máximo propio, acotado por el límite de 102 400 bytes | — | `[{…}]` | `[]`, `{}`, `null` |
| `lineas[i]` | body | objeto | Sí | Solo `productoId` y `cantidad` | — | `{ "productoId": …, "cantidad": 1 }` | `"x"`, `null` |
| `lineas[i].productoId` | body | string | Sí | UUID canónico; la repetición no se controla aquí | A minúsculas | UUID | `"p1"`, `7` |
| `lineas[i].cantidad` | body | number | Sí | Entero, seguro y mayor que 0 | — | `1`, `3`, `9007199254740991` | `0`, `-1`, `1.5`, `"2"`, `9007199254740992`, `true`, `null` |
| Claves desconocidas | body | — | — | Rechazadas en la raíz, en `comprador` y en cada línea | — | — | `total`, `lineas[1].precio`, `comprador.dni`, `__proto__` |

En JSON, `3.0` y `1e2` se convierten en `3` y `100` al parsear: no se distinguen de los enteros y se aceptan. `DUPLICATE_PRODUCT` no es un error de estructura: lo detecta el service con `422`.

#### GET /api/pedidos/:id

| Campo | Ubicación | Tipo | Obligatorio | Restricciones | Normalización | Válidos | Inválidos |
|---|---|---|---|---|---|---|---|
| `id` | ruta | string | Sí; sin `id` la ruta no existe | UUID canónico | A minúsculas | `c2a8f4d1-7e3b-4c9a-b5d2-8f1e3a6c9b07` y su versión en mayúsculas | `abc`, `a%20b`, `%E0%A4%A` (este último lo traduce el `errorHandler`) |
| Query | query | — | — | Se ignora | — | — | — |

#### PATCH /api/pedidos/:id/estado

| Campo | Ubicación | Tipo | Obligatorio | Restricciones | Normalización | Válidos | Inválidos |
|---|---|---|---|---|---|---|---|
| `id` | ruta | string | Sí | Igual que en GET | A minúsculas | UUID | `abc` |
| (cuerpo) | body | objeto | Sí | Objeto JSON con solo `estado` | — | `{ "estado": "confirmado" }` | `"confirmado"`, `[]`, cuerpo ausente |
| `estado` | body | string | Sí | Exactamente uno de `pendiente`, `confirmado`, `entregado` o `cancelado` | Ninguna | `"confirmado"` | `"enviado"`, `"Confirmado"`, `" confirmado"`, `1`, `null` |
| Claves desconocidas | body | — | — | Rechazadas | — | — | `motivo`, `id` |

Que un estado reconocido no esté permitido como transición no lo deciden los schemas: es `409` y lo resuelve el service.

### Reglas de negocio

| Regla | Componente | Comprobación | Error |
|---|---|---|---|
| Unicidad del producto en el pedido | `pedidos.service` | Compara los `productoId` ya normalizados, sin acceder a la persistencia. | `422 DUPLICATE_PRODUCT` |
| R2, cooperativa | `pedidos.service` con `CooperativasRepository.buscarPorId` | `null` o `activa: false`. | `422 COOPERATIVE_UNAVAILABLE` |
| R2, productos | `pedidos.service` con `ProductosRepository.buscarPorIds`, en una sola llamada | Algún `productoId` falta en el resultado o tiene `activo: false`. | `422 PRODUCT_UNAVAILABLE` |
| R1 | `pedidos.service` | Algún producto disponible tiene otro `cooperativaId`. | `422 PRODUCT_COOPERATIVE_MISMATCH` |
| R3 | `pedidos.service` | Copia en cada línea el nombre, el precio y el descuento leídos; nunca valores del cliente. | — |
| R4 y R5 | `pedido.calculation` | Con `BigInt`: suma de `precio × cantidad × (10000 − descuentoPb)` y un único redondeo, `(suma + 5000n) / 10000n`. | — |
| R7 | `pedido.calculation` | Si el total supera `Number.MAX_SAFE_INTEGER`, lanza el error; si no, lo convierte a `number`. | `422 AMOUNT_OUT_OF_RANGE` |
| R6 | Schemas | Precio, descuento o total enviados por el cliente son claves desconocidas. | `400 VALIDATION_ERROR` |
| R8 | Schemas (cantidad); seeds y modelo (descuento) | La cantidad la valida el schema; el descuento lo define el servidor. | `400 VALIDATION_ERROR` |
| Creación atómica | `PedidosRepository.crear` | Todo o nada. | Una falla inesperada da `500` |
| Existencia del pedido | `pedidos.service` con `buscarPorId` | `null`. | `404 ORDER_NOT_FOUND` |
| R9 | `pedido.model`, función pura de transición | Tabla de transiciones; el mismo estado o volver a `pendiente` no están permitidos. | `409 INVALID_STATE_TRANSITION` |
| Actualización condicional | `PedidosRepository.actualizarEstado` | Devuelve `null` si el estado ya no es el esperado. | `409 INVALID_STATE_TRANSITION`, con el mensaje de conflicto concurrente |
| R10 | `pedidos.service` | PATCH solo cambia `estado` y `actualizadoEn`. | — |
| R11 | — | No hay borrado; la desactivación se refleja en R2. | — |
| R12 | Mapper, adaptador de validación y `errorHandler` | Sin datos personales en respuestas, errores ni logs. | — |
| R13 | — | Sin control de acceso: limitación documentada. | — |

Orden de evaluación en POST. Se informa solo el primer incumplimiento, porque `details` solo existe en `VALIDATION_ERROR`; cada regla se evalúa sobre todas las líneas antes de pasar a la siguiente, así que el resultado no depende del orden de las líneas:

1. `DUPLICATE_PRODUCT`.
2. `COOPERATIVE_UNAVAILABLE`.
3. `PRODUCT_UNAVAILABLE`, para productos inexistentes o inactivos, incluidos los inactivos de otra cooperativa.
4. `PRODUCT_COOPERATIVE_MISMATCH`, para productos disponibles de otra cooperativa.
5. `AMOUNT_OUT_OF_RANGE`.
6. Creación atómica del pedido.

Orden en PATCH:

1. `buscarPorId`: si devuelve `null`, `404`.
2. Función de transición: si no está permitida, `409` con el mensaje de la transición.
3. `actualizarEstado` condicional: si devuelve `null`, `409` con el mensaje de conflicto concurrente.

Concurrencia entre la lectura del catálogo y la creación: entre `buscarPorIds` y `crear` hay operaciones asíncronas, así que una desactivación simultánea de un producto o de la cooperativa podría no verse. El pedido usa los datos leídos como vigentes. Hoy el catálogo solo se carga desde los seeds y no hay operaciones que lo modifiquen; es una limitación que deberá revisarse al incorporar persistencia real y operaciones de modificación del catálogo.

### Manejo centralizado de errores

| Componente | Responsabilidad |
|---|---|
| `shared/errors/AppError.ts` | Lista constante de los 13 códigos y su tipo `ErrorCode`; mensajes predeterminados en español por código; clase `AppError` con `code`, `message` (el predeterminado o uno específico, como el de cada transición) y `details` opcional de solo lectura. No depende de Express ni de Zod y no contiene estados HTTP. |
| `shared/errors/errorStatus.ts` | Tabla exhaustiva `Record<ErrorCode, number>` de los 13 códigos: TypeScript obliga a que ninguno quede sin estado. |
| `shared/middlewares/requireJson.ts` | Comprueba el `Content-Type` y delega con `next(new AppError('UNSUPPORTED_MEDIA_TYPE'))`. No responde directamente. |
| `shared/middlewares/notFound.ts` | Delega con `next(new AppError('ROUTE_NOT_FOUND'))`. No responde directamente ni repite la ruta pedida. |
| `shared/validation.ts` | Convierte los problemas de Zod en `AppError('VALIDATION_ERROR')` con `details` controlados. |
| `shared/middlewares/errorHandler.ts` | Genera todas las respuestas de error, con el procedimiento siguiente. |

Procedimiento del `errorHandler`, en este orden:

1. Si `res.headersSent` es verdadero, delega con `next(err)` al manejador por defecto de Express, que cierra la conexión.
2. `AppError`: responde con `errorStatus[code]` y `{ code, message, details? }`; `details` solo se incluye si existe.
3. Error del parser, identificado por su propiedad `type` dentro de una lista conocida: responde según la tabla siguiente. Nunca usa `err.message`, que puede contener fragmentos del cuerpo (verificado en el Paso 3).
4. Error de decodificación de un parámetro de ruta, identificado con todas estas condiciones: es un `URIError`, tiene la propiedad propia `status` igual a `400` y su mensaje empieza con `Failed to decode param`. El router de Express agrega `status` a estos errores; un `URIError` nativo no tiene esa propiedad (verificado). Responde `400 VALIDATION_ERROR` con `details: [{ "field": "id", "message": "Debe ser un UUID válido." }]`, porque `:id` es el único parámetro de ruta de la API. No reenvía el mensaje, que incluye el valor recibido. Este mecanismo depende del comportamiento interno del router de Express (la propiedad `status` y el texto del mensaje): debe verificarse mediante pruebas de regresión al actualizar la dependencia.
5. Cualquier otro error, incluido cualquier `URIError` que no cumpla esas condiciones: `500 INTERNAL_ERROR` con el mensaje genérico y el registro controlado.

| `type` del parser | Estado del parser | Código |
|---|---|---|
| `entity.parse.failed` | 400 | `INVALID_JSON` |
| `entity.too.large` | 413 | `PAYLOAD_TOO_LARGE` |
| `encoding.unsupported` | 415 | `UNSUPPORTED_MEDIA_TYPE` |
| `charset.unsupported` | 415 | `UNSUPPORTED_MEDIA_TYPE` (normalmente lo intercepta antes `requireJson`) |
| `request.size.invalid`, `request.aborted` | 400 | `INVALID_JSON`, si todavía se puede responder |
| Cualquier otro (`stream.encoding.set`, `stream.not.readable` o tipos futuros) | — | `500 INTERNAL_ERROR` |

Registro de los errores `500`: un registro estructurado con `console.error` que contiene únicamente:

- el código de error (`INTERNAL_ERROR`);
- el método HTTP;
- el patrón de ruta conocido, cuando está disponible: el prefijo constante del router (`/api/pedidos`) seguido de `req.route.path`, por ejemplo `/api/pedidos/:id/estado`. El patrón no incluye identificadores, valores de parámetros ni la URL completa. Si no hay ruta asociada, el campo se omite.

No se registran mensajes originales de excepciones, stack traces (ni completos ni parciales), cuerpos, encabezados, query strings, URL completas, claves desconocidas ni datos personales. Los errores `4xx` no se registran. Las respuestas nunca incluyen stack traces, detalles internos, valores recibidos ni datos personales.

### Catálogo de errores con mensajes y ejemplos

Los códigos y los estados son los aprobados en el Paso 2. Solo `VALIDATION_ERROR` admite `details`.

| Código | HTTP | Condición | Responsable | Mensaje |
|---|---|---|---|---|
| `INVALID_JSON` | 400 | JSON sintácticamente inválido, cuerpo con solo espacios o cuerpo incompleto | `errorHandler` (parser) | «El cuerpo de la petición no es JSON válido.» |
| `VALIDATION_ERROR` | 400 | Cuerpo que no es un objeto o que falta, estructura, tipos, formatos, longitudes, caracteres de control, campos faltantes o desconocidos, `id` inválido | Schemas y adaptador; `errorHandler` para la decodificación de `:id` | «La petición contiene datos inválidos.» |
| `ORDER_NOT_FOUND` | 404 | No existe un pedido con ese `id` | Service | «No existe un pedido con ese identificador.» |
| `ROUTE_NOT_FOUND` | 404 | Ruta o método no definidos | `notFound` | «La ruta solicitada no existe.» |
| `INVALID_STATE_TRANSITION` | 409 | Transición no permitida por R9, o cambio concurrente | Service | «No se puede pasar de {actual} a {nuevo}.» o, si el estado cambió durante la petición, «El estado del pedido cambió mientras se procesaba la petición.» |
| `PAYLOAD_TOO_LARGE` | 413 | Más de 102 400 bytes | `errorHandler` (parser) | «El cuerpo de la petición supera el límite de 100 kB.» |
| `UNSUPPORTED_MEDIA_TYPE` | 415 | `Content-Type` ausente, mal formado o distinto de `application/json`, charset distinto de UTF-8, o cuerpo comprimido | `requireJson`; `errorHandler` (parser) | «El cuerpo debe enviarse como application/json en UTF-8 y sin compresión.» |
| `COOPERATIVE_UNAVAILABLE` | 422 | La cooperativa no existe o está inactiva | Service | «La cooperativa no existe o no está activa.» |
| `PRODUCT_UNAVAILABLE` | 422 | Algún producto no existe o está inactivo | Service | «Uno o más productos no existen o no están activos.» |
| `PRODUCT_COOPERATIVE_MISMATCH` | 422 | Algún producto es de otra cooperativa | Service | «Todos los productos deben pertenecer a la cooperativa del pedido.» |
| `DUPLICATE_PRODUCT` | 422 | Un `productoId` aparece en más de una línea | Service | «Cada producto puede aparecer en una sola línea del pedido.» |
| `AMOUNT_OUT_OF_RANGE` | 422 | El total no es un entero seguro | `pedido.calculation` | «El total del pedido supera el máximo admitido.» |
| `INTERNAL_ERROR` | 500 | Cualquier error no previsto | `errorHandler` | «Ocurrió un error inesperado.» |

Ejemplos:

```json
{ "code": "INVALID_JSON", "message": "El cuerpo de la petición no es JSON válido." }
```

```json
{
  "code": "VALIDATION_ERROR",
  "message": "La petición contiene datos inválidos.",
  "details": [
    { "field": "comprador.nombre", "message": "No puede contener caracteres de control." },
    { "field": "lineas[0].cantidad", "message": "Debe ser un entero mayor que 0." },
    { "field": "lineas[1].precio", "message": "Campo no permitido." },
    { "field": "lineas[1]", "message": "Contiene campos no permitidos." }
  ]
}
```

```json
{
  "code": "VALIDATION_ERROR",
  "message": "La petición contiene datos inválidos.",
  "details": [
    { "field": "body", "message": "Debe ser un objeto JSON." }
  ]
}
```

```json
{ "code": "ORDER_NOT_FOUND", "message": "No existe un pedido con ese identificador." }
```

```json
{ "code": "ROUTE_NOT_FOUND", "message": "La ruta solicitada no existe." }
```

```json
{ "code": "INVALID_STATE_TRANSITION", "message": "No se puede pasar de entregado a cancelado." }
```

```json
{ "code": "INVALID_STATE_TRANSITION", "message": "El estado del pedido cambió mientras se procesaba la petición." }
```

```json
{ "code": "PAYLOAD_TOO_LARGE", "message": "El cuerpo de la petición supera el límite de 100 kB." }
```

```json
{ "code": "UNSUPPORTED_MEDIA_TYPE", "message": "El cuerpo debe enviarse como application/json en UTF-8 y sin compresión." }
```

```json
{ "code": "COOPERATIVE_UNAVAILABLE", "message": "La cooperativa no existe o no está activa." }
```

```json
{ "code": "PRODUCT_UNAVAILABLE", "message": "Uno o más productos no existen o no están activos." }
```

```json
{ "code": "PRODUCT_COOPERATIVE_MISMATCH", "message": "Todos los productos deben pertenecer a la cooperativa del pedido." }
```

```json
{ "code": "DUPLICATE_PRODUCT", "message": "Cada producto puede aparecer en una sola línea del pedido." }
```

```json
{ "code": "AMOUNT_OUT_OF_RANGE", "message": "El total del pedido supera el máximo admitido." }
```

```json
{ "code": "INTERNAL_ERROR", "message": "Ocurrió un error inesperado." }
```

### Matriz de casos de prueba

Pruebas planificadas: ninguna está implementada todavía. Las verificaciones ya ejecutadas son las marcadas como «Verificado» en esta sección. Todas las pruebas usan datos ficticios.

#### Unitarias

| Id | Componente | Caso | Esperado |
|---|---|---|---|
| U1 | `pedido.calculation` | Ejemplo aprobado: 1999 × 3 al 15 % y 550 × 1 al 10 % | `5592` |
| U2 | `pedido.calculation` | 427 centavos al 50 % | `214`, mitad hacia arriba |
| U3 | `pedido.calculation` | Dos líneas de medio centavo | `1`, un solo redondeo |
| U4 | `pedido.calculation` | Descuento de 10000 puntos básicos | `0` |
| U5 | `pedido.calculation` | Precio 1, cantidad `9007199254740991`, descuento 0 | `9007199254740991`, el límite válido |
| U6 | `pedido.calculation` | Precio 2, cantidad `9007199254740991`, descuento 0 | `AMOUNT_OUT_OF_RANGE` |
| U7 | `pedido.model` | Las 16 combinaciones de R9 | 4 permitidas y 12 rechazadas |
| U8 | Schemas, POST | Cuerpo válido con espacios en `nombre` y UUID en mayúsculas | DTO con `trim` y UUID en minúsculas |
| U9 | Schemas, POST | Cada campo obligatorio ausente | «Campo obligatorio.» con la ruta exacta |
| U10 | Schemas, POST | Tipos incorrectos: `cantidad` como `"2"`, `true` o `null`; `nombre: 42`; `lineas: {}` | `VALIDATION_ERROR`, sin conversión |
| U11 | Schemas, POST | Cuerpo `"x"`, `1`, `true`, `null`, `[]`, `undefined` y `{}` | `field: "body"` o los campos obligatorios |
| U12 | Schemas, POST | Longitudes: 1 y 100 puntos de código válidos; `""`, `"   "` y 101 inválidos | Según el límite |
| U13 | Schemas, POST | Unicode: 100 emojis (200 unidades UTF-16) válidos; 101 emojis inválidos; letras con tilde compuestas y descompuestas, sin normalizar | Longitud medida en puntos de código |
| U14 | Schemas, POST | Caracteres de control: `"Ana\nEjemplo"`, `"Ana\u0000"` y `"Ana\u007F"` inválidos; `"  Ana\n"` válido después del `trim` | «No puede contener caracteres de control.» |
| U15 | Schemas, POST | Cantidad: 1 y `9007199254740991` válidas; 0, -1, 1.5 y `9007199254740992` inválidas | Según el caso |
| U16 | Schemas, POST | Claves desconocidas de la lista cerrada en la raíz, en `comprador` y en `lineas[1]` | «Campo no permitido.» con la ruta completa |
| U17 | Schemas, POST | Claves desconocidas arbitrarias con forma de dato personal ficticio, por ejemplo `"ana@example.com"` | Detalle en el objeto que la contiene; la respuesta no contiene la clave |
| U18 | Schemas, POST | `__proto__` en la raíz, en `comprador` y en una línea | Rechazada como clave desconocida; el DTO no la contiene y el prototipo no cambia |
| U19 | Schemas, POST | Varios errores juntos | Todos en `details`, sin valores recibidos |
| U20 | Schemas, POST | `lineas` con el mismo `productoId` dos veces | Válido para el schema |
| U21 | Schemas, GET y PATCH | `id` válido, en mayúsculas, `abc` o con llaves | Según el caso |
| U22 | Schemas, PATCH | Los cuatro estados; `"enviado"`, `"Confirmado"`, `" confirmado"`, `1` y una clave extra | Los cuatro son válidos; el resto da `VALIDATION_ERROR` |
| U23 | `shared/validation.ts` | Problemas en la raíz, anidados y con mensajes no controlados | `field: "body"`, rutas con corchetes y «Valor inválido.»; nunca mensajes de Zod ni valores |
| U24 | `errorStatus` | Los 13 códigos | El estado aprobado |
| U25 | `pedido.mapper` | Pedido con comprador | Sin `comprador`, nombre ni contacto; con `moneda: "ARS"`; líneas sin `id` |
| U26 | `pedidos.service`, POST | Caso exitoso con reloj fijo y UUID conocidos | Pedido `pendiente` con las copias de R3 y el total |
| U27 | `pedidos.service`, POST | Duplicado; cooperativa inexistente o inactiva; producto inexistente o inactivo; producto de otra cooperativa | El código de `422` correspondiente |
| U28 | `pedidos.service`, POST | Varios incumplimientos a la vez | El primero según el orden aprobado |
| U29 | `pedidos.service`, POST | Cambiar el precio en el repositorio simulado después de crear | El pedido conserva los valores históricos |
| U30 | `pedidos.service`, GET y PATCH | Pedido inexistente, transición no permitida y `actualizarEstado` que devuelve `null` | `404`, `409` con el mensaje de la transición y `409` con el mensaje de conflicto concurrente |
| U31 | `requireJson` | `application/json`, `Application/JSON; Charset="UTF-8"` | Pasan |
| U32 | `requireJson` | Sin encabezado, vacío, `text/plain`, `+json`, `utf8`, `utf-16le`, `latin1`, `;;`, `charset` sin valor, `charset` repetido, parámetro extra, `application/json x`, listas | `UNSUPPORTED_MEDIA_TYPE` |
| U33 | `errorHandler` | `AppError` con y sin `details`; cada `type` del parser; `URIError` del router; `URIError` sin `status`; `Error` genérico; `headersSent` | El procedimiento de esta sección |
| U34 | `errorHandler` | Excepción con un mensaje de varias líneas que contiene datos personales ficticios, con `console.error` simulado mediante `mock.method` | Respuesta genérica; el registro contiene solo el código, el método y el patrón de ruta, sin el mensaje ni el stack trace |

#### Integración HTTP

Con `createApp` y repositorios simulados, en el puerto `0`, salvo I19, que usa los adaptadores en memoria.

| Id | Caso | Esperado |
|---|---|---|
| I1 | POST válido | `201`, `Location: /api/pedidos/{id}` y `{ data }` con `totalCentavos: 5592` |
| I2 | GET de un pedido existente | `200`, la misma representación |
| I3 | PATCH `pendiente → confirmado → entregado` | `200` y `200`, con `actualizadoEn` actualizado |
| I4 | POST y PATCH con `text/plain`, sin `Content-Type`, con `+json` y con encabezados mal formados (`application/json;;`, `application/json; charset`) | `415` |
| I5 | POST con `charset=latin1`, `charset=utf-16le` y `charset=utf8` | `415` |
| I6 | POST con `Content-Encoding: gzip` | `415` |
| I7 | JSON mal formado y cuerpo con solo espacios, con datos personales ficticios en el texto | `400 INVALID_JSON`; la respuesta no contiene el texto enviado |
| I8 | JSON válido con valores primitivos en el nivel superior: `"x"`, `1`, `true`, `null`, y un array | `400 VALIDATION_ERROR`, `field: "body"` |
| I9 | `{}`, `Content-Length: 0` y petición sin cuerpo con `Content-Type` válido | `400 VALIDATION_ERROR`, con los campos obligatorios o `field: "body"` |
| I10 | Cuerpos de exactamente 102 400 bytes y de 102 401 bytes | No responde `413` / `413 PAYLOAD_TOO_LARGE` |
| I11 | Claves desconocidas sensibles y `__proto__` | `400`; la respuesta no contiene las claves arbitrarias |
| I12 | Producto inexistente, inactivo, repetido o de otra cooperativa; total fuera de rango | El código de `422` correspondiente |
| I13 | GET y PATCH con `id` inválido o con `%E0%A4%A` | `400 VALIDATION_ERROR`, `field: "id"`, sin el valor recibido |
| I14 | GET y PATCH de un pedido inexistente | `404 ORDER_NOT_FOUND` |
| I15 | PATCH `entregado → cancelado`, el mismo estado y volver a `pendiente` | `409` |
| I16 | PATCH con estado desconocido sobre un pedido inexistente | `400`, por la precedencia |
| I17 | Repositorio simulado que lanza una excepción con un mensaje de varias líneas que contiene datos personales ficticios | `500 INTERNAL_ERROR` genérico; ni la respuesta ni el registro contienen esos datos |
| I18 | `DELETE /api/pedidos/:id`, `GET /api/pedidos` y una ruta inexistente | `404 ROUTE_NOT_FOUND` en JSON, sin `x-powered-by` |
| I19 | Dos PATCH simultáneos sobre el mismo pedido `pendiente`, uno a `confirmado` y otro a `cancelado`, con los adaptadores en memoria | Uno responde `200` y el otro `409` con el mensaje de conflicto concurrente |
| I20 | `HEAD /api/pedidos/{id}` | Mismo estado que GET, sin cuerpo |
| I21 | `OPTIONS /api/pedidos/{id}` | `200` con `Allow`, como excepción documentada al formato JSON |
| I22 | Todas las respuestas anteriores | Sin `comprador`, nombre ni contacto; los errores tienen solo `code`, `message` y `details` opcional |

#### Adaptador en memoria (`pedidos.memory.repository.test.ts`)

| Id | Caso | Esperado |
|---|---|---|
| A1 | `crear` y después `buscarPorId` | Pedido completo con sus líneas y el comprador, para uso interno |
| A2 | Modificar el objeto devuelto | Lo guardado no cambia |
| A3 | Falla antes de guardar | No queda nada guardado |
| A4 | `actualizarEstado` con el estado esperado correcto e incorrecto | Pedido actualizado o `null` |
| A5 | Dos `actualizarEstado` simultáneos desde `pendiente`, con `Promise.all` | Exactamente uno se aplica y el otro devuelve `null` |
| A6 | `buscarPorIds` con ids inexistentes | Solo los encontrados |

### Limitaciones y verificaciones pendientes

| Tema | Detalle |
|---|---|
| Implementación | Corresponde a la siguiente actividad. La matriz de 62 casos o grupos de pruebas de esta sección es una planificación: ninguno está implementado ni ejecutado. |
| Zod | Zod 4 no está instalado ni fue verificado experimentalmente. Deben verificarse con pruebas: el tratamiento de claves desconocidas y de `__proto__`, la representación de los campos ausentes, el rango de `.int()`, el conteo de `.min()` y `.max()`, y que el DTO validado no conserve claves de la entrada. |
| `requireJson` | La gramática cerrada del `Content-Type` debe verificarse con los casos de U31 y U32. |
| Configuración final del parser | Los casos marcados «Verificado (configuración anterior)» deben confirmarse con `strict: false` e `inflate: false`. |
| Errores `422` sin `details` | No indican qué línea o producto falló. |
| `OPTIONS` | Responde en texto, fuera del formato JSON. |
| Claves JSON duplicadas | Se acepta el último valor sin aviso. |
| Codificación inválida en `:id` | Responde `400` aunque el método no esté definido, porque Express decodifica antes de comprobar el método. |
| Identificación del `URIError` | Depende del comportamiento interno del router de Express (la propiedad `status` y el texto del mensaje); debe verificarse mediante pruebas de regresión al actualizar la dependencia. |
| Errores de transporte | Si la conexión se interrumpió, no siempre hay respuesta JSON. |
| Cuerpos comprimidos | No se admiten en el MVP. |
| Registro de errores `500` | Sin mensajes ni stack traces, el diagnóstico de un fallo requiere reproducirlo localmente. |
| Concurrencia entre la lectura del catálogo y la creación | Limitación futura: revisarla al incorporar persistencia real y operaciones de modificación del catálogo. |
| Almacenamiento | Los repositorios en memoria son provisionales (sección 4). |
| Control de acceso e idempotencia del POST | Siguen pendientes (sección 3). Sin control de acceso, la API queda limitada al entorno local y no está preparada para exposición pública. |
| Diagramas Mermaid | Ninguno de los diagramas de este documento se validó con una herramienta de Mermaid. |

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
| Parser JSON | `requireJson` y `express.json` solo en las rutas con cuerpo JSON, no de forma global. Opciones: `limit: '100kb'` (102 400 bytes), `strict: false` e `inflate: false`; el parser comprueba la sintaxis y los schemas, la estructura. | Aprobada (Paso 3); opciones ajustadas en el Paso 4 |
| Errores asíncronos | Sin wrappers: se usa la propagación nativa de Express 5. | Aprobada (Paso 3) |
| Mecanismo de validación | Zod 4, con schemas estrictos en todos los niveles, sin conversiones implícitas y con `shared/validation.ts` como adaptador hacia `AppError`. La instalación requiere autorización explícita en la implementación. | Aprobada (Paso 4) |
| Tipo de contenido | Solo `application/json` en UTF-8, comprobado contra una gramática cerrada del encabezado completo; cuerpos comprimidos no admitidos. | Aprobada (Paso 4) |
| UUID | Formato canónico hexadecimal, sin versión ni variante exigidas, normalizado a minúsculas. | Aprobada (Paso 4) |
| Textos | `trim`; longitud de 1 a 100 en puntos de código Unicode; sin caracteres de control; sin normalización NFC. | Aprobada (Paso 4) |
| Estados del pedido en la entrada | Coincidencia exacta con los cuatro estados, sin normalizar. | Aprobada (Paso 4) |
| Cuerpo que no es objeto o ausente | `400 VALIDATION_ERROR` con `field: "body"`. | Aprobada (Paso 4) |
| Claves desconocidas en `details` | Ruta completa solo para nombres de la lista cerrada del modelo y del contrato; las claves arbitrarias se informan en el objeto que las contiene. | Aprobada (Paso 4) |
| Errores del parser y de decodificación | Clasificación por `type` dentro del catálogo; `URIError` solo si se identifica como decodificación de un parámetro de ruta. | Aprobada (Paso 4) |
| Mensajes de error | Predeterminados en `AppError.ts`, en español; mensaje específico para conflictos concurrentes. | Aprobada (Paso 4) |
| Registro de errores | Solo para `500`: código, método y patrón de ruta conocido. Sin mensajes, stack traces, cuerpos, encabezados, query, URL ni datos personales. | Aprobada (Paso 4) |
| Orden de las reglas de negocio en POST | `DUPLICATE_PRODUCT`, `COOPERATIVE_UNAVAILABLE`, `PRODUCT_UNAVAILABLE`, `PRODUCT_COOPERATIVE_MISMATCH`, `AMOUNT_OUT_OF_RANGE` y creación atómica. | Aprobada (Paso 4) |
| Comportamientos de Express | `HEAD` y `OPTIONS` automáticos (este último fuera del formato JSON), `404` para métodos no definidos, rutas con mayúsculas y barra final, último valor de claves duplicadas y query ignorada. | Aprobada (Paso 4) |
| Scripts de pruebas | Patrón recursivo `"src/**/*.test.ts"` en `test` y `test:watch` de la API. | Aprobado para la implementación |
| Arquitectura | Monolito modular por funcionalidades, con las capas Routes, Controllers, Services, Repositories, Schemas y Shared. Toma como referencia el patrón de Qatu, sin copiar su código, sus dependencias ni sus reglas de negocio. Detalle en la sección 4. | Decisión del equipo; diseño aprobado (Paso 3) |
