# Contrato de GET /api/productos – Feria Andina

Consulta de solo lectura del catálogo, aprobada en el Módulo 5. Amplía la API de pedidos (`docs/modulo2/api-pedidos.md` y `docs/implementacion-pedidos.md`) sin modificarla: comparte las convenciones generales, el formato de error y el middleware `hostPermitido`.

> **Extensión posterior (detalle, rubro e imagen):** `GET /api/productos` admite el filtro opcional `?rubro=` (`alimentos`, `bebidas`, `artesanias`, `textiles`, `cosmetica_natural`, `otros`) e incluye `descripcion`, `rubro`, `unidad` e `imagenUrl` en cada producto, junto con el endpoint público de detalle `GET /api/productos/{id}`. La especificación vigente y autoritativa es [docs/openapi.yaml](../openapi.yaml).

## Resumen

| Método | Ruta | Éxito | Errores |
|---|---|---|---|
| `GET` | `/api/productos` | `200` con `{ data, paginacion }` | `400 VALIDATION_ERROR`, `421 HOST_NOT_ALLOWED`, `500 INTERNAL_ERROR` |

* No requiere cuerpo ni `Content-Type`: no usa `requireJson` ni el parser JSON.
* Sin autenticación, como el resto de la API: debe mantenerse en el entorno local.
* Otros métodos sobre `/api/productos` (`POST`, `PUT`, `PATCH`, `DELETE`) responden `404 ROUTE_NOT_FOUND`, como cualquier ruta inexistente.

## Parámetros de query

Todos son opcionales.

| Parámetro | Regla | Predeterminado |
|---|---|---|
| `cooperativaId` | UUID con formato 8-4-4-4-12 hexadecimal, sin exigir versión ni variante; se normaliza a minúsculas. | Sin filtro: todas las cooperativas. |
| `limite` | Entero de 1 a 100, escrito solo con dígitos, sin signo, espacios, decimales, exponentes ni ceros a la izquierda. | `20` |
| `desplazamiento` | Entero de 0 a 9007199254740991 (`Number.MAX_SAFE_INTEGER`), con el mismo formato. | `0` |

Se rechazan con `400 VALIDATION_ERROR`:

| Caso | `details` |
|---|---|
| Valor inválido | `{ "field": "<parámetro>", "message": <mensaje de la tabla siguiente> }` |
| Parámetro repetido (`?limite=1&limite=2`) | `{ "field": "<parámetro>", "message": "No puede repetirse." }` |
| Parámetro desconocido, incluidos los nombres con corchetes (`?pagina=2`, `?cooperativaId[]=x`) | Un único `{ "field": "query", "message": "Contiene campos no permitidos." }`, sin repetir los nombres recibidos. |

| Parámetro | Mensaje |
|---|---|
| `cooperativaId` | `Debe ser un UUID válido.` |
| `limite` | `Debe ser un entero entre 1 y 100.` |
| `desplazamiento` | `Debe ser un entero entre 0 y 9007199254740991.` |

Se informan todos los problemas juntos: primero los de cada parámetro y al final el de los parámetros desconocidos. Los mensajes nunca repiten el valor recibido.

## Qué productos se listan

| Caso | Resultado |
|---|---|
| Producto activo de una cooperativa activa | Se lista. |
| Producto inactivo | No se lista. |
| Producto de una cooperativa inactiva | No se lista: `POST /api/pedidos` lo rechazaría con `COOPERATIVE_UNAVAILABLE`. |
| Producto activo con stock 0 | Se lista con `disponible: false`. |
| `cooperativaId` inexistente, inactiva o sin productos | `200` con `data: []`. No se responde `404` ni `422`, para no revelar si la cooperativa existe. |

Orden: por `nombre` y, a igual nombre, por `id`. El orden alfabético depende de la intercalación (collation) de la base de datos.

## Respuesta 200

```http
GET /api/productos?cooperativaId=6f1c2b8e-4a3d-4e7b-9c1a-2d5e8f0a1b23&limite=2
```

```http
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8
```

```json
{
  "data": [
    {
      "id": "a1b2c3d4-0001-4000-8000-000000000001",
      "cooperativaId": "6f1c2b8e-4a3d-4e7b-9c1a-2d5e8f0a1b23",
      "nombre": "Harina de maca 250 g",
      "precioCentavos": 1200,
      "descuentoPb": 0,
      "moneda": "ARS",
      "disponible": false
    },
    {
      "id": "9d4a1e7b-3c5f-4b2a-a6d8-1e3f5a7b9c45",
      "cooperativaId": "6f1c2b8e-4a3d-4e7b-9c1a-2d5e8f0a1b23",
      "nombre": "Miel de altura 500 g",
      "precioCentavos": 550,
      "descuentoPb": 1000,
      "moneda": "ARS",
      "disponible": true
    }
  ],
  "paginacion": { "limite": 2, "desplazamiento": 0, "siguienteDesplazamiento": 2 }
}
```

Ejemplo con los datos del seed de desarrollo, que no se ejecutó contra la base para este documento; el orden exacto depende de la intercalación.

| Campo | Tipo | Descripción |
|---|---|---|
| `data[].id` | UUID | Identificador del producto, el que se usa como `productoId` en `POST /api/pedidos`. |
| `data[].cooperativaId` | UUID | Cooperativa del producto. |
| `data[].nombre` | texto | Nombre vigente. |
| `data[].precioCentavos` | entero | Precio unitario vigente en centavos de ARS, de 1 a 9007199254740991. |
| `data[].descuentoPb` | entero | Descuento vigente en puntos básicos, de 0 a 10000. |
| `data[].moneda` | `"ARS"` | Siempre `ARS`. |
| `data[].disponible` | booleano | `true` si el stock es mayor que 0. |
| `paginacion.limite` | entero | Límite aplicado. |
| `paginacion.desplazamiento` | entero | Desplazamiento aplicado. |
| `paginacion.siguienteDesplazamiento` | entero o `null` | Valor para pedir la página siguiente, o `null` si no hay más productos. |

No se exponen:

* La cantidad de stock: coherente con `INSUFFICIENT_STOCK`, que tampoco revela el stock disponible (`docs/implementacion-pedidos.md`, cambio 2).
* `activo`, que siempre sería `true`, ni las fechas de creación y actualización.
* Un precio final por unidad: el total de un pedido se redondea sobre todas sus líneas y podría no coincidir.

## Paginación

* El servidor pide a la base `limite + 1` productos. Si recibe el producto extra, lo descarta y `siguienteDesplazamiento` vale `desplazamiento + limite`; si no, vale `null`. No se cuenta el catálogo ni se devuelve un total.
* `siguienteDesplazamiento` nunca supera `Number.MAX_SAFE_INTEGER`: si `desplazamiento + limite` lo superara, vale `null`, porque esa página no se podría pedir.
* Un desplazamiento mayor que el catálogo devuelve `data: []` y `siguienteDesplazamiento: null`.
* Cada página es una lectura independiente, sin transacción: si el catálogo cambia entre una página y otra, un producto puede saltearse o repetirse.

## Errores

Mismo formato que el resto de la API: `{ "code", "message", "details"? }`, con `details` solo en `VALIDATION_ERROR`.

| Estado | Código | Cuándo |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Un parámetro inválido, repetido o desconocido. |
| 404 | `ROUTE_NOT_FOUND` | Otro método sobre la ruta, o una ruta inexistente. |
| 421 | `HOST_NOT_ALLOWED` | El encabezado `Host` no es `localhost`, `127.0.0.1` ni `[::1]` (ver `docs/implementacion-pedidos.md`, cambio 12). Se evalúa antes que la query. |
| 500 | `INTERNAL_ERROR` | Error inesperado. Se registra solo `{ code, method, route: "/api/productos" }`. |

```json
{
  "code": "VALIDATION_ERROR",
  "message": "La petición contiene datos inválidos.",
  "details": [
    { "field": "limite", "message": "Debe ser un entero entre 1 y 100." },
    { "field": "query", "message": "Contiene campos no permitidos." }
  ]
}
```

## Implementación

| Capa | Archivo |
|---|---|
| Rutas | `api/src/modules/productos/productos.routes.ts` |
| Controller | `api/src/modules/productos/productos.controller.ts` |
| Validación de la query | `api/src/modules/productos/productos.schemas.ts` |
| Service (paginación) | `api/src/modules/productos/productos.service.ts` |
| Representación pública | `api/src/modules/productos/producto.mapper.ts` |
| Interfaz del repositorio | `api/src/modules/productos/productos.repository.ts` |
| PostgreSQL | `api/src/infrastructure/persistence/postgres/productos.postgres.repository.ts` |

Consulta, con parámetros `$1` (cooperativa o `NULL`), `$2` (`limite + 1`) y `$3` (`desplazamiento`):

```sql
SELECT p.id, p.cooperativa_id, p.nombre, p.precio_centavos, p.descuento_pb,
  p.stock > 0 AS disponible
FROM productos p
JOIN cooperativas c ON c.id = p.cooperativa_id
WHERE p.activo AND c.activa
  AND ($1::uuid IS NULL OR p.cooperativa_id = $1)
ORDER BY p.nombre, p.id
LIMIT $2 OFFSET $3
```

La cantidad de stock no se selecciona: solo sale de la base la comparación `stock > 0`. `precio_centavos` se convierte con `aEnteroSeguro` (`infrastructure/persistence/postgres/enteros.ts`); si no fuera un entero seguro, la respuesta es `500`. No requiere migraciones: el filtro por cooperativa usa el índice único `(cooperativa_id, nombre)`.

## Limitaciones

* Sin autenticación ni límite de peticiones, como el resto de la API.
* Sin búsqueda por nombre ni otros filtros.
* La paginación por desplazamiento no es estable si el catálogo cambia entre páginas, y su costo crece con el desplazamiento.
* El orden alfabético depende de la intercalación de la base, que puede diferir entre entornos.
