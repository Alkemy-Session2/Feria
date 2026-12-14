# Changelog

Todos los cambios notables de este proyecto se documentan en este archivo.

El formato se basa en [Keep a Changelog 1.1.0](https://keepachangelog.com/es-ES/1.1.0/) y el proyecto sigue [Semantic Versioning](https://semver.org/lang/es/). Las versiones de la raíz, `web/` y `api/` son siempre la misma.

## [Unreleased]

### Added

- Migración `1796860800002_usuarios_sesiones` con las tablas `usuarios`, `sesiones` e `intentos_login`, base de la autenticación de cooperativas. Todavía no hay endpoints que las usen. Requiere ejecutar `npm run db:migrate --workspace api` sobre cada base existente; las pruebas de integración la aplican solas a la base de pruebas.
- Código de error `SERVICE_BUSY` (`503`) para rechazar operaciones cuando el servicio está saturado. Todavía no lo devuelve ningún endpoint.

### Security

- Utilidades de seguridad para la futura autenticación de cooperativas, todavía sin endpoints que las usen (`api/src/shared/security/`):
  - hash y verificación de contraseñas con scrypt (`N = 2^17`, `r = 8`, `p = 1`, `maxmem` de 129 MiB), sal aleatoria por contraseña, comparación en tiempo constante, contraseñas de 12 a 128 caracteres sin recortar ni normalizar, y verificación contra un hash ficticio para correos inexistentes;
  - validación estricta del hash almacenado antes de calcular, para que un valor alterado no pueda pedir más memoria ni CPU;
  - límite de 2 operaciones de scrypt simultáneas y 8 en espera; al superarlo, `SERVICE_BUSY`;
  - tokens de sesión de 32 bytes aleatorios en base64url y su hash SHA-256 de 32 bytes para guardar en la base;
  - lectura estricta del token desde el encabezado `Cookie`, que descarta cookies de sesión ausentes, vacías, inválidas o duplicadas.
- Protección contra CSRF por el encabezado `Origin` en todo método distinto de `GET`, `HEAD` y `OPTIONS`, también en `POST /api/pedidos` y `PATCH /api/pedidos/{id}/estado`: un `Origin` repetido o distinto, carácter por carácter, de los orígenes permitidos responde `403 ORIGIN_NOT_ALLOWED` antes de leer el cuerpo. Sin `Origin` (curl, Postman) la petición se acepta, salvo que `Sec-Fetch-Site` indique otro valor que `same-origin` o `none`. Nueva variable opcional `ORIGENES_PERMITIDOS` (predeterminada `http://localhost:5173,http://127.0.0.1:5173`), validada al arrancar: un valor inválido impide iniciar la API. La API sigue sin responder CORS.
- Límite de peticiones por dirección de la conexión en `POST /api/pedidos`: por defecto 20 cada 15 minutos. Al superarlo responde `429 TOO_MANY_REQUESTS` con `Retry-After` en segundos, antes de leer el cuerpo y sin crear el pedido. Usa solo la dirección del socket, nunca `X-Forwarded-For` ni otras cabeceras de IP. Nuevas variables opcionales `LIMITE_PEDIDOS_MAXIMO` (1 a 100), `LIMITE_PEDIDOS_VENTANA_MINUTOS` (1 a 60) y `LIMITE_PEDIDOS_CAPACIDAD` (1 a 10 000), y las equivalentes `LIMITE_SESION_*` para el futuro inicio de sesión, validadas al arrancar: un valor inválido impide iniciar la API. El estado vive en memoria: se pierde al reiniciar y no se comparte entre instancias.

### Changed

- La integración continua (`.github/workflows/ci.yml`) también se ejecuta en cada push a `main`, además de en cada Pull Request dirigido a `main`. En `main` no se cancela la ejecución en curso; si se acumulan varios pushes, GitHub conserva solo el más reciente como pendiente.

## [0.1.0] - 2026-12-11

Primera versión de desarrollo. Resume todo el historial del proyecto, porque no hubo versiones anteriores.

### Added

- API de pedidos:
  - `POST /api/pedidos` crea un pedido `pendiente` de una única cooperativa. El servidor copia el nombre, el precio y el descuento vigentes de cada producto y calcula el total en centavos, con un único redondeo.
  - `GET /api/pedidos/{id}` consulta un pedido, con sus líneas en el orden en que se pidieron.
  - `PATCH /api/pedidos/{id}/estado` cambia el estado según las transiciones permitidas; `entregado` y `cancelado` son finales.
  - Validación estricta de la entrada: `Content-Type` JSON en UTF-8, cuerpos de hasta 100 kB, campos desconocidos rechazados y errores con el formato `{ code, message, details? }`.
- Persistencia en PostgreSQL:
  - SQL parametrizado, migraciones con `node-pg-migrate` y seed de datos ficticios para desarrollo.
  - Control de stock transaccional: descuento al crear el pedido, reposición al cancelarlo y `409 INSUFFICIENT_STOCK` sin revelar el stock disponible.
- `GET /api/productos`: catálogo de productos activos de cooperativas activas, con filtro por cooperativa, paginación (`limite`, `desplazamiento`, `siguienteDesplazamiento`) y `disponible` en lugar de la cantidad de stock.
- Especificación OpenAPI 3.1 en `docs/openapi.yaml`, incluido el enrutamiento de Express (`HEAD`, `OPTIONS`, mayúsculas y barra final). Se valida con `npm run openapi:validate`, que también forma parte de `npm run check`.
- Pruebas de la API en `api/tests/`: unitarias, HTTP, de seguridad, de integración con PostgreSQL sobre la base `feria_andina_test` y de contrato contra el OpenAPI, con reporte de cobertura.
- Web: función `calcularTotal` del carrito, con validación de cantidades y descuentos y sus pruebas con Vitest. Todavía no la usa la interfaz.
- Documentación:
  - README con inicio rápido verificado en un clon limpio (Ubuntu 24.04).
  - Diseño de la API de pedidos, decisiones de implementación y contrato del catálogo.
  - Bitácoras de los módulos y guías para asistentes de IA (`AGENTS.md`, skills).
- Análisis estático con ESLint 10 (`npm run lint`), incluido en `npm run check`: reglas recomendadas de JavaScript y de typescript-eslint, React Hooks y React Refresh en la web.
- Integración continua con GitHub Actions (`.github/workflows/ci.yml`) en cada Pull Request dirigido a `main`: lint, typecheck, pruebas unitarias, HTTP y de seguridad, pruebas de integración y de contrato con PostgreSQL como servicio, build y validación de OpenAPI.
- Requisito de Node.js: `^22.13.0 || ^24.0.0 || >=26.0.0`, porque ESLint 10 no admite versiones anteriores a 22.13.0 en la rama 22.

### Security

- La API solo atiende peticiones con el encabezado `Host` igual a `localhost`, `127.0.0.1` o `[::1]`; las demás reciben `421 HOST_NOT_ALLOWED`. Mitiga el DNS rebinding, pero no reemplaza la autenticación.
- El servidor escucha solo en `127.0.0.1`. La API no tiene autenticación ni autorización: no debe exponerse fuera del entorno local.
- Los datos del comprador se guardan, pero no se devuelven ni se registran. Los errores no exponen mensajes internos, valores recibidos, la cadena de conexión ni errores de PostgreSQL.

[Unreleased]: https://github.com/Alkemy-Session2/Feria/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/Alkemy-Session2/Feria/releases/tag/v0.1.0
