# Changelog

Todos los cambios notables de este proyecto se documentan en este archivo.

El formato se basa en [Keep a Changelog 1.1.0](https://keepachangelog.com/es-ES/1.1.0/) y el proyecto sigue [Semantic Versioning](https://semver.org/lang/es/). Las versiones de la raíz, `web/` y `api/` son siempre la misma.

## [Unreleased]

## [0.3.0] - 2026-12-17

### Changed

- El dashboard (`#/dashboard`) usa el mismo estilo que el resto de la web: se muestra con el encabezado y el pie comunes, reemplaza la barra lateral por la barra de navegación y pestañas de vistas, y adopta la paleta de la aplicación. Se quita el selector de tema oscuro y claro.
- `POST /api/pedidos`, `GET /api/pedidos`, `GET /api/pedidos/{id}` y `PATCH /api/pedidos/{id}/estado` incluyen `medioPago` (`efectivo` | `mercadopago`) y `estadoPago` (`pendiente` | `aprobado` | `rechazado`). Los pedidos en efectivo mantienen confirmación manual por la cooperativa (y marcan `estadoPago = aprobado` al entregarse); los pedidos con pago aprobado en Mercado Pago pasan automáticamente de `pendiente` a `confirmado` y no pueden cancelarse desde el panel (`409 INVALID_STATE_TRANSITION`).
- `GET /api/cooperativas`, `GET` / `POST /api/auth/sesion` y las respuestas públicas de productos incluyen `logoUrl` en las cooperativas y los nuevos atributos `descripcion`, `rubro`, `unidad` e `imagenUrl` (URL `https://res.cloudinary.com/...`) en los productos.
- **Cambio incompatible.** `POST /api/pedidos` exige sesión vigente (`401 AUTHENTICATION_REQUIRED`).
- `POST /api/auth/sesion` y `GET /api/auth/sesion` devuelven `usuario.rol` (`comprador`, `cooperativa` o `admin`), `nombre`, `apellido`, `telefono` y `cooperativa` (`null` para `comprador` y `admin`). Las rutas privadas de cooperativas responden `403 FORBIDDEN` ante otros roles.

### Added

- Integración con Mercado Pago Checkout Pro mediante cuenta única en la API (`MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `MP_URL_RETORNO_BASE`, `MP_MODO_SANDBOX` y `LIMITE_PAGOS_*`), migración `1796860800009_pagos_mercadopago`, endpoints `GET /api/pedidos/{id}/comprobante`, `POST /api/pedidos/{id}/pago/preferencia`, `POST /api/pedidos/{id}/pago/sincronizar` y `POST /api/pagos/webhook` (HMAC-SHA256), más selector de medio de pago y retorno en `#/carrito` y `#/confirmacion/:id`.
- Restablecimiento de contraseña asistido por el administrador: `POST /api/admin/restablecimientos` (solo `admin`) genera para una cuenta activa de comprador o cooperativa un enlace de un solo uso que vence a los 30 minutos (`404 USER_NOT_FOUND` si no existe), y `POST /api/auth/clave/restablecer` (sin sesión, con el límite del inicio de sesión) fija la clave nueva, cierra todas las sesiones de la cuenta y limpia su bloqueo por intentos fallidos (`400 RESET_TOKEN_INVALID` si el enlace no es válido, venció o ya se usó). En la web, "¿Olvidaste tu contraseña?" en el inicio de sesión (`#/recuperar`), la pantalla `#/restablecer?token=…` y el formulario "Restablecer contraseña" en `#/admin`.
- Migración `1796860800010_restablecimientos_clave`: tabla de enlaces de restablecimiento con solo el SHA-256 del token, vencimiento, uso único y el administrador que lo generó.
- Pedidos del comprador: cada pedido creado con `POST /api/pedidos` queda asociado a la cuenta de la sesión, que puede consultarlo con `GET /api/mis-pedidos` (filtro por `estado` y paginación) y `GET /api/mis-pedidos/{id}` (detalle con líneas, cooperativa y datos de contacto; un pedido de otra cuenta responde `404 ORDER_NOT_FOUND`). En la web, `#/mis-pedidos` y `#/mis-pedidos/:id`, con acceso desde el menú del comprador y desde la confirmación de compra.
- Migración `1796860800008_pedidos_usuario`: agrega `usuario_id` (nulo en los pedidos anteriores, `ON DELETE SET NULL`) en `pedidos` y un índice para el listado del comprador.
- Perfil propio editable (`#/perfil` en web, `PATCH /api/auth/perfil` y `PATCH /api/auth/clave` en API): permite actualizar `nombre`, `apellido` y `telefono` manteniendo el correo en solo lectura, y cambiar la contraseña exigiendo la actual con revocación de sesiones secundarias.
- Documentación interactiva de la API con Scalar (`GET /api/docs`) y especificación en vivo (`GET /api/openapi.yaml`), habilitando también `http://localhost:3000` y `http://127.0.0.1:3000` en `ORIGENES_PERMITIDOS_PREDETERMINADOS`.
- Página pública de detalle de producto (`#/producto/:id`) con productos relacionados de la misma cooperativa, filtro por rubro en el catálogo, subida de logo por cooperativa e imágenes y atributos (`descripcion`, `rubro`, `unidad`) en el editor de productos (`react-hook-form` + `zod`).
- Dashboard operativo (`#/dashboard`) con acceso autenticado por rol (`admin` y `cooperativa`), resumen de ventas totales, control de inventario por sucursal (productos en stock y faltantes), reabastecimiento directo con control de versión, gestión de pedidos y envíos con detalle de cliente y líneas solicitadas, y buscador de productos entre sucursales.
- Endpoints exclusivos para rol `admin`: `GET /api/admin/dashboard` (con filtro opcional `?cooperativaId=`), `PATCH /api/admin/cooperativas/{cooperativaId}/productos/{id}` (reabastecimiento/edición con versión) y `PATCH /api/admin/cooperativas/{cooperativaId}/pedidos/{id}/estado` (transiciones de estado con reposición de stock al cancelar).
- Migración `1796860800007_productos_y_cooperativas_detalle`: agrega `logo_url` en `cooperativas` y `descripcion`, `rubro`, `unidad` e `imagen_url` en `productos`, con restricciones de longitud y dominio exclusivo `https://res.cloudinary.com/...`.
- Endpoints `POST /api/cooperativa/imagenes` (subida binaria JPEG/PNG/WebP hasta 2 MB firmada hacia Cloudinary, con `LIMITE_IMAGENES_*` y `503 IMAGE_STORAGE_UNAVAILABLE`), `PATCH /api/cooperativa/logo` (logo propio por cooperativa) y `GET /api/productos/{id}` (detalle público con filtro `?rubro=` en `GET /api/productos`).
- Registro público de compradores (`#/registro`), checkout autenticado manteniendo el carrito local (`#/carrito`) y panel web de administración (`#/admin`) para gestionar cooperativas y crear sus cuentas con validación por campo mediante `react-hook-form` y `zod`.
- Endpoints de administración global (`/api/admin/cooperativas`, `/api/admin/cooperativas/{id}` y `/api/admin/usuarios`) exclusivos para rol `admin`, junto con los códigos `COOPERATIVE_NOT_FOUND` (`404`) y `COOPERATIVE_NAME_CONFLICT` (`409`).
- Endpoint público `POST /api/auth/registro` para crear cuentas de rol `comprador` (por defecto) con `nombre`, `apellido`, `telefono` opcional, `correo` y `clave`, límite propio `LIMITE_REGISTRO_*` y código `409 EMAIL_ALREADY_EXISTS`.
- Migración `1796860800006_usuarios_roles_y_perfil`: agrega `rol` (`comprador` por defecto, `cooperativa` y `admin`), `nombre`, `apellido` y `telefono` opcional en `usuarios`, y permite `cooperativa_id` nulo para `comprador` y `admin`.
- `npm run db:seed --workspace api` crea también el usuario administrador `admin@example.test` cuando `SEED_USUARIOS_CLAVE` está definida.

## [0.2.0] - 2026-12-15

### Changed

- **Cambio incompatible.** `GET /api/pedidos/{id}` y `PATCH /api/pedidos/{id}/estado` requieren sesión de la cooperativa propietaria. Devuelven `401` sin sesión y `404` para pedidos ajenos. Solo el detalle propio incluye `comprador`. El POST continúa público y el PATCH no expone al comprador.
- El alta de pedidos y la reposición por cancelación incrementan la versión de cada producto afectado. Las ediciones requieren la versión vigente (`409 PRODUCT_VERSION_CONFLICT`).
- La integración continua (`.github/workflows/ci.yml`) también se ejecuta en cada push a `main`, además de en cada Pull Request dirigido a `main`. En `main` no se cancela la ejecución en curso; si se acumulan varios pushes, GitHub conserva solo el más reciente como pendiente.
- Los recorridos E2E usan Chromium de Playwright en local y en CI. Instalarlo con `npm exec --workspace web -- playwright install --only-shell chromium`. El navegador de pruebas usa el puerto 15173.

### Fixed

- La prueba de borrado restringido comprueba el SQLSTATE específico de PostgreSQL 18 y de versiones anteriores.

### Added

- Web adaptable con catálogo por cooperativa, carrito persistente, compra y comprobante. Panel con acceso por cookie, gestión de productos con versión y pedidos con detalle y transiciones.
- Proxy local de Vite en 5173 fijo hacia 3000. Recorridos de Playwright con Chromium y PostgreSQL de pruebas mediante `npm run test:e2e --workspace web`.
- `GET /api/cooperativas` lista cooperativas activas. `GET /api/pedidos` lista resúmenes propios paginados con filtro por estado.
- Gestión privada mediante `GET` y `POST /api/cooperativa/productos` y `PATCH /api/cooperativa/productos/{id}`, incluida baja lógica. Las cooperativas inactivas conservan lectura de productos y gestión de pedidos existentes.
- Aplicar `npm run db:migrate --workspace api` antes de arrancar. Las migraciones 1796860800004 y 1796860800005 agregan el índice de pedidos y la versión de productos, inicialmente 1.
- Migración `1796860800002_usuarios_sesiones` con las tablas `usuarios`, `sesiones` e `intentos_login`, base de la autenticación de cooperativas. Requiere ejecutar `npm run db:migrate --workspace api` sobre cada base existente; las pruebas de integración la aplican solas a la base de pruebas.
- Código de error `SERVICE_BUSY` (`503`, con `Retry-After: 1`) para rechazar operaciones cuando el servicio está saturado. Lo devuelve `POST /api/auth/sesion` cuando la verificación de contraseñas alcanza su capacidad.
- Autenticación de usuarios de cooperativas con sesión en cookie (`/api/auth/sesion`):
  - `POST` inicia sesión con `{ correo, clave }` y responde `201` con el usuario y su cooperativa; el token viaja solo en la cookie `__Host-feria_sesion` (`HttpOnly`, `SameSite=Strict`, `Path=/`, `Secure`, `Max-Age=28800`). La sesión dura 8 horas, sin renovación.
  - `GET` (y `HEAD`) devuelve el usuario y la cooperativa de la sesión vigente; `DELETE` la cierra (`204`, con la cookie vencida).
  - Nuevos códigos de error `AUTHENTICATION_REQUIRED` e `INVALID_CREDENTIALS` (`401`). Todas las respuestas del segmento `/api/auth` llevan `Cache-Control: no-store`, también los errores `403` y `421`.
  - Si el usuario se elimina, se desactiva o cambia su correo o contraseña mientras se verifica, el inicio de sesión responde `401 INVALID_CREDENTIALS` sin crear la sesión.
- Migración `1796860800003_intentos_login_ciclo`: columna `ciclo` en `intentos_login`, con un valor propio para cada fila existente. Usa `gen_random_uuid()`, disponible sin extensiones desde PostgreSQL 13 (probado en local con PostgreSQL 16). Requiere ejecutar `npm run db:migrate --workspace api` sobre cada base existente.
- Variable `SESION_COOKIE_SEGURA` (predeterminada `true`): solo acepta `true` o `false`, y `false` (cookie `feria_sesion` sin `Secure`, para HTTP local) solo con `NODE_ENV=development`. Cualquier otro valor o combinación impide iniciar la API.
- `npm run db:seed --workspace api` crea los usuarios de desarrollo `altiplano@example.test` y `valleverde@example.test` con la contraseña de la nueva variable `SEED_USUARIOS_CLAVE` (12 a 128 caracteres). Sin la variable no crea usuarios. Repetir el seed no cambia la contraseña de un usuario existente.

### Security

- La API rechaza cookies de sesión ambiguas o con espacios o tabulaciones antes de `=` o en los extremos del token. Se conserva la separación habitual entre cookies.
- Utilidades de seguridad para la autenticación de cooperativas (`api/src/shared/security/`):
  - hash y verificación de contraseñas con scrypt (`N = 2^17`, `r = 8`, `p = 1`, `maxmem` de 129 MiB), sal aleatoria por contraseña, comparación en tiempo constante, contraseñas de 12 a 128 caracteres sin recortar ni normalizar, y verificación contra un hash ficticio para correos inexistentes;
  - validación estricta del hash almacenado antes de calcular, para que un valor alterado no pueda pedir más memoria ni CPU;
  - límite de 2 operaciones de scrypt simultáneas y 8 en espera; al superarlo, `SERVICE_BUSY`;
  - tokens de sesión de 32 bytes aleatorios en base64url y su hash SHA-256 de 32 bytes para guardar en la base;
  - lectura estricta del token desde el encabezado `Cookie`, que descarta cookies de sesión ausentes, vacías, inválidas o duplicadas.
- Bloqueo por correo en `POST /api/auth/sesion`, persistente en PostgreSQL e independiente del límite por conexión: 5 intentos fallidos bloquean el correo 15 minutos (`429 TOO_MANY_REQUESTS` con `Retry-After`, sin evaluar la contraseña). Cada intento se reserva antes de verificar la contraseña, de modo que peticiones simultáneas no superan el máximo. Un correo inexistente, una contraseña incorrecta y un usuario inactivo responden igual (`401 INVALID_CREDENTIALS`). La base guarda solo el SHA-256 del token de sesión; el token y la contraseña no se registran ni se guardan en texto plano.
- Protección contra CSRF por el encabezado `Origin` en todo método distinto de `GET`, `HEAD` y `OPTIONS`, también en `POST /api/pedidos` y `PATCH /api/pedidos/{id}/estado`: un `Origin` repetido o distinto, carácter por carácter, de los orígenes permitidos responde `403 ORIGIN_NOT_ALLOWED` antes de leer el cuerpo. Sin `Origin` (curl, Postman) la petición se acepta, salvo que `Sec-Fetch-Site` indique otro valor que `same-origin` o `none`. Nueva variable opcional `ORIGENES_PERMITIDOS` (predeterminada `http://localhost:5173,http://127.0.0.1:5173`), validada al arrancar: un valor inválido impide iniciar la API. La API sigue sin responder CORS.
- Límite de peticiones por dirección de la conexión en `POST /api/pedidos`: por defecto 20 cada 15 minutos. Al superarlo responde `429 TOO_MANY_REQUESTS` con `Retry-After` en segundos, antes de leer el cuerpo y sin crear el pedido. Usa solo la dirección del socket, nunca `X-Forwarded-For` ni otras cabeceras de IP. Nuevas variables opcionales `LIMITE_PEDIDOS_MAXIMO` (1 a 100), `LIMITE_PEDIDOS_VENTANA_MINUTOS` (1 a 60) y `LIMITE_PEDIDOS_CAPACIDAD` (1 a 10 000), y las equivalentes `LIMITE_SESION_*` para `POST /api/auth/sesion`, validadas al arrancar: un valor inválido impide iniciar la API. El estado vive en memoria: se pierde al reiniciar y no se comparte entre instancias. `POST /api/auth/sesion` aplica su propio límite, con los mismos valores predeterminados.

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

[Unreleased]: https://github.com/Alkemy-Session2/Feria/compare/v0.3.0...HEAD
[0.3.0]: https://github.com/Alkemy-Session2/Feria/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/Alkemy-Session2/Feria/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/Alkemy-Session2/Feria/releases/tag/v0.1.0
