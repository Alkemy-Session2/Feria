# Bitácora del backend MVP

## 2026-12-14 — RF2 a RF5

Base local `3707afd`, rama `feature/mvp-final`, versión `0.1.0`. El único cambio previo observado fue `.gitignore`, que quedó intacto. La línea base de 582 pruebas corresponde a la verificación anterior. Se trabajó con las skills `nuevo-endpoint` para implementar y contrastar el contrato y `debug-error` para corregir los fallos de integración. Los tiempos se registran en [impacto](impacto.md), T-09 a T-12.

### Decisiones por requisito

| RF | Decisión aplicada | Alternativa descartada y motivo | Evidencia |
|---|---|---|---|
| RF2 | El módulo de productos distingue el catálogo público del inventario privado. Alta con versión 1. Al editar se bloquea la cooperativa y luego el producto propio. El nombre es único dentro de cada cooperativa. | Una escritura absoluta sin verificar versión podría reintroducir unidades vendidas. Se exige versión aun cuando cambia solo el nombre. | `api/tests/unit/productos/gestion.test.ts` y `api/tests/integration/productos.integration.test.ts` prueban límites, dos ediciones, edición simultánea con venta, baja, reactivación y D-02. |
| RF3 | Se publican ID y nombre de cooperativas activas. Se reutilizan el catálogo y la creación transaccional con cálculo en el servidor. La reserva incrementa la versión. | No se persiste el carrito ni se aceptan precios del cliente. El detalle histórico sigue leyendo los snapshots. | La integración de productos comprueba una venta seguida de edición y el detalle histórico. La de pedidos mantiene los casos de rollback y última unidad. |
| RF4 | La consulta obtiene la cooperativa de la sesión. El listado selecciona resúmenes y cuenta líneas, sin seleccionar datos del comprador. Orden por fecha descendente e ID ascendente. D-05 reserva el comprador para el detalle propio. | No se filtran filas en memoria. SQL limita por cooperativa. Se conserva el índice anterior para las consultas sin estado a falta de mediciones representativas. | `api/tests/integration/pedidos.integration.test.ts` compara el 404 de un pedido ajeno e inexistente y comprueba orden, filtros y paginación. |
| RF5 | La escritura exige dueño y estado esperado. La cancelación bloquea productos por ID, repone una sola vez y verifica el número de filas. Las cooperativas inactivas gestionan pedidos existentes. | Autorizar solo en el controlador dejaría sin protección las escrituras del repositorio. Se prueban también las llamadas directas con otra cooperativa. | Casos de cancelación concurrente, cambios incompatibles y stock versionado en las pruebas de pedidos. |

### Persistencia y contratos

Las migraciones se aplican en orden de archivo. `1796860800004_pedidos_listado.sql` crea el índice compuesto y `1796860800005_productos_version.sql` inicializa productos existentes en versión 1. Las pruebas históricas de migraciones ejecutan solo los pasos de su corte. `api/tests/integration/mvp.migracion.integration.test.ts` aplica y revierte las dos migraciones con un producto preexistente en un esquema aislado. No se tocaron migraciones previas ni la base de desarrollo.

El [contrato OpenAPI 3.1](openapi.yaml) abarca ocho patrones de ruta y 131 combinaciones de operación y estado, incluidas HEAD y OPTIONS. La integración contrasta las rutas y los estados con Express y valida ejemplos y respuestas. El cambio incompatible afecta al detalle y al cambio de estado de pedidos. Un cliente anónimo puede comprar pero no seguir la URL de detalle sin sesión propietaria.

### Verificación y retrabajo

- La primera integración dio 258/267. Nueve casos de PATCH todavía enviaban solicitudes sin la cookie desde el helper de contrato. Se corrigió ese helper manteniendo el caso anónimo y las expectativas de negocio. Se añadieron tres casos de integración para migraciones y concurrencia y una prueba unitaria de conflicto al confirmar.
- Segunda integración y verificación final con `npm run test:integration --workspace api`: 270/270 en ambas, sin omisiones, exclusivamente en `feria_andina_test`. Las repeticiones no se suman al total.
- `npm run check` pasó lint, tipos, 12 pruebas web, 377 de API, compilación y OpenAPI. Total local de 659 pruebas distintas. `npm audit` informó cero vulnerabilidades y `git diff --check` pasó.
- Sin evidencia del CI ni de pruebas del frontend integrado. La interfaz, la versión 0.2.0 y las operaciones de Git quedan fuera de este trabajo.
