# Arquitectura del MVP 0.2.0

La web React usa rutas por fragmento y un [cliente HTTP](../web/src/shared/api.ts) con solicitudes relativas a `/api`. Vite conserva Host y Origin. Express reúne los módulos en un solo proceso. [server.ts](../api/src/server.ts) compone dependencias y [app.ts](../api/src/app.ts) aplica Host, Origin, rutas y manejo de errores en ese orden.

| Responsabilidad | Límite verificable |
|---|---|
| HTTP | Rutas y controladores delegan validación a Zod. Solo creación de pedidos, catálogo y acceso inicial son públicos. El servidor obtiene la cooperativa privada de la sesión. |
| Dominio | Los servicios conocen interfaces de repositorios. Los precios y descuentos del carrito son orientativos. El [cálculo definitivo](../api/src/modules/pedidos/pedido.calculation.ts) redondea una vez usando enteros. |
| Sesiones | El [repositorio de autenticación](../api/src/infrastructure/persistence/postgres/auth.postgres.repository.ts) revalida el usuario al completar el login y persiste únicamente el resumen del token. |
| Inventario | El [repositorio de productos](../api/src/infrastructure/persistence/postgres/productos.postgres.repository.ts) comprueba propiedad y versión. Los cambios concurrentes del stock invalidan ediciones obsoletas. |
| Pedidos | El [repositorio de pedidos](../api/src/infrastructure/persistence/postgres/pedidos.postgres.repository.ts) acota lectura y escritura por cooperativa. La cancelación condicionada al estado anterior y la reposición comparten transacción. |

Consultar el [contrato HTTP](openapi.yaml), las [decisiones D-01 a D-17](mvp/diseno-autenticacion.md), las [reglas de pedidos](implementacion-pedidos.md) y las [pruebas del contrato](../api/tests/integration/openapi.integration.test.ts).
