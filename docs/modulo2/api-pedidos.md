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

Pendiente: se define en el Paso 2.

### POST /api/pedidos
### GET /api/pedidos/:id
### PATCH /api/pedidos/:id/estado

## 4. Estructura del backend

Pendiente: se define en el Paso 3, siguiendo la decisión de arquitectura del equipo (sección 7).

### Rutas
### Controladores
### Servicios
### Validaciones

## 5. Validaciones y manejo de errores

Pendiente: se define en el Paso 4.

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
| Control de acceso | Sin definir. | Pendiente |
| Stock | Fuera del alcance actual. | Aprobada |
| Arquitectura | Monolito modular por funcionalidades, con las capas Routes, Controllers, Services, Repositories, Schemas o validaciones y Shared. Toma como referencia el patrón de Qatu, sin copiar su código, sus dependencias ni sus reglas de negocio. El detalle se define en el Paso 3. | Decisión del equipo |
