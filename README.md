# Feria Andina

Monorepo con npm workspaces: una web en React (`web/`) y una API REST en Express con PostgreSQL (`api/`).

* La API implementa el catálogo de productos y la creación, consulta y cambio de estado de pedidos, con control de stock.
* La web integra el catálogo, la compra y el panel privado de cooperativas.
* La gestión de productos y pedidos usa sesiones de cooperativa. El catálogo y la creación de pedidos son públicos. El servidor escucha solo en `127.0.0.1`.

Referencia de la API: `docs/openapi.yaml` (OpenAPI 3.1).

Versión preparada: `0.2.0`. Es la misma para la raíz, `web/` y `api/`, sigue [Semantic Versioning](https://semver.org/lang/es/) y sus cambios se registran en [`CHANGELOG.md`](CHANGELOG.md).

**Migración desde 0.1.0.** El detalle y el cambio de estado de pedidos ahora requieren sesión de la cooperativa propietaria. Las integraciones deben iniciar sesión y conservar la cookie. Sin sesión reciben 401 y para pedidos ajenos, 404. Aplicar las migraciones antes de arrancar. El catálogo y el alta de pedidos siguen públicos.

[Plan](docs/plan.md) · [Bitácora y capturas](docs/bitacora.md) · [Impacto](docs/impacto.md) · [Guía rápida](docs/cheatsheet.md) · [Arquitectura](docs/referencias-arquitectura.md)

## Requisitos

| Herramienta | Versión |
| --- | --- |
| Node.js | `^22.13.0 \|\| ^24.0.0 \|\| >=26.0.0` (campo `engines` de `package.json`; ESLint 10 exige 22.13.0 como mínimo en la rama 22) |
| npm | 10 o superior |
| PostgreSQL | Instalado y administrado por separado. Se probaron 16.16 y 18.7. La migración 0003 usa `gen_random_uuid()`, disponible sin extensiones desde PostgreSQL 13. |
| `psql` | Para crear el rol y las bases; puede ser otro cliente de PostgreSQL. |
| Chromium de Playwright | Solo para E2E. Se instala tras `npm ci`. |
| `curl` | Solo para los ejemplos de la API. |

Typecheck, `npm test` y la compilación no requieren PostgreSQL. El servidor, las migraciones, el seed, las pruebas de integración y la cobertura sí.

## Inicio rápido desde un clon limpio

Para probar la candidata antes del merge, clonar la rama de trabajo. Después del merge omitir `--branch feature/mvp-final` para usar la rama predeterminada.

```sh
git clone --branch feature/mvp-final https://github.com/Alkemy-Session2/Feria.git
cd Feria
```

1. Instalar las dependencias fijadas en `package-lock.json`, desde la raíz:

   ```sh
   npm ci
   ```

2. Crear el rol y las dos bases de datos (ver [Base de datos](#base-de-datos)).
3. En un clon nuevo, crear la configuración local. Definir `DATABASE_URL` para desarrollo y `TEST_DATABASE_URL` exclusivamente para `feria_andina_test`. Para usar el panel definir también `SEED_USUARIOS_CLAVE` antes del primer seed. No compartir ni versionar el archivo.

   ```sh
   cp api/.env.example api/.env
   ```

4. Aplicar las migraciones y cargar los datos de desarrollo:

   ```sh
   npm run db:migrate --workspace api
   npm run db:seed --workspace api
   ```

5. Levantar la API y la web en terminales separadas:

   ```sh
   npm run dev:api
   npm run dev:web
   ```

   La API queda en `http://127.0.0.1:3000` y la web en `http://127.0.0.1:5173` (puerto fijo para conservar el origen permitido).

6. Verificar:

   ```sh
   npm run check
   npm run test:integration --workspace api
   npm exec --workspace web -- playwright install --only-shell chromium
   npm run test:e2e --workspace web
   npm audit
   ```

### Usar la web

Para ingresar al panel con las cuentas ficticias, definir `SEED_USUARIOS_CLAVE` antes del seed inicial (ver Usuarios de desarrollo más abajo). Abrir `http://127.0.0.1:5173/`. Vite reenvía `/api` a `http://127.0.0.1:3000` sin cambiar Host ni Origin. Mantener ambos puertos libres y usar el mismo host durante toda la sesión. El origen de preview en 4173 queda fuera de la lista predeterminada para escrituras.

| Ruta | Función |
| --- | --- |
| `#/`, `#/catalogo/:id` | Catálogo paginado y filtro por cooperativa y rubro |
| `#/producto/:id` | Ficha pública del producto con descripción, selector de cantidad y productos de la cooperativa |
| `#/carrito`, `#/confirmacion` | Cantidades, compra y comprobante temporal. Guardar el número antes de recargar |
| `#/ingresar`, `#/registro` | Acceso e inscripción de cuentas |
| `#/perfil` | Edición de datos personales propios y cambio de contraseña |
| `#/panel`, `#/panel/productos` | Inicio privado y catálogo propio. El filtro de estado opera sobre la página visible |
| `#/panel/pedidos`, `#/panel/pedidos/:id` | Filtro de estado en el servidor, detalle autorizado y acciones |

`web/src/App.tsx` compone rutas por fragmento y layouts. `shared/` reúne tipos, cliente HTTP, errores, formatos y paginación. `auth/` restaura la sesión HttpOnly y avisa de cambios entre pestañas. `productos/`, `carrito/` y `pedidos/` implementan los flujos. Solo se guarda el carrito público en localStorage. El total se redondea una vez en centavos y el servidor fija el importe definitivo. Las ilustraciones son locales y orientativas.

### Recorridos con Chromium

`npm test --workspace web` ejecuta Vitest sin navegador. Para E2E seguir el paso 6. En Linux, si faltan bibliotecas, agregar `--with-deps` después de `install` en el comando de Playwright. Puede requerir permisos del sistema. Playwright usa la versión de Chromium correspondiente al lockfile.

Ejecutar integración y E2E **en serie**. Ambos validan la identidad de `feria_andina_test`, aplican migraciones y vacían sus tablas. E2E levanta Vite en 127.0.0.1:15173 y Express en un puerto local dinámico. Dejar libre 15173. El comando opcional `npm run test:e2e --workspace web -- --capturas` reemplaza las imágenes en `docs/mvp/capturas/`. El CI ejecuta los recorridos sin escribir capturas.

### Entornos verificados

| Verificación | Sistema | Node.js | npm | PostgreSQL | Alcance |
| --- | --- | --- | --- | --- | --- |
| Manual del equipo, Módulo 2 | No registrado | No registrado | No registrado | 18.4 | Migraciones, seed, inicio del servidor y endpoints de pedidos |
| Manual desde un clon limpio, commit `68659ce` | Ubuntu 24.04 | 22.23.5 | 10.9.9 | Cliente `psql` 16.16; versión del servidor no registrada | Los seis pasos del inicio rápido |

Se conservan arriba las verificaciones históricas. Para 0.2.0 se probó un clon local de `9262754` con los cambios de la candidata, Node 22.23.5, npm 10.9.9 y PostgreSQL 18.7 aislado. Se ejercitaron instalación, compilación, migraciones, seed, integración y Chromium sin crear archivos de entorno ni escribir en desarrollo. Ver [bitácora](docs/bitacora.md).

## Configuración

La API lee las variables del entorno o de `api/.env`, si existe. `api/.env` está ignorado por Git: nunca versionarlo ni compartirlo.

| Variable | Obligatoria | Uso |
| --- | --- | --- |
| `PORT` | No (predeterminado `3000`) | Puerto de la API, de 1 a 65535. |
| `DATABASE_URL` | Para `dev`, `start` y `db:*` | Base de desarrollo, `postgres://USUARIO:CLAVE@HOST:PUERTO/BASE`. |
| `ORIGENES_PERMITIDOS` | No (predeterminado `http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000`) | Orígenes aceptados en `Origin` para los métodos que modifican (protección contra CSRF). Lista separada por comas, sin espacios, de orígenes `http` o `https` exactos. |
| `LIMITE_PEDIDOS_MAXIMO`, `LIMITE_SESION_MAXIMO`, `LIMITE_REGISTRO_MAXIMO`, `LIMITE_IMAGENES_MAXIMO` | No (predeterminado `20`) | Peticiones permitidas por dirección de la conexión en cada ventana, de 1 a 100. |
| `LIMITE_PEDIDOS_VENTANA_MINUTOS`, `LIMITE_SESION_VENTANA_MINUTOS`, `LIMITE_REGISTRO_VENTANA_MINUTOS`, `LIMITE_IMAGENES_VENTANA_MINUTOS` | No (predeterminado `15`) | Duración de la ventana en minutos, de 1 a 60. |
| `LIMITE_PEDIDOS_CAPACIDAD`, `LIMITE_SESION_CAPACIDAD`, `LIMITE_REGISTRO_CAPACIDAD`, `LIMITE_IMAGENES_CAPACIDAD` | No (predeterminado `10000`) | Direcciones que cada limitador guarda como máximo, de 1 a 10 000. |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Para subir imágenes vía `/api/cooperativa/imagenes` | Credenciales de Cloudinary en `api/.env` (o todas ausentes para iniciar con subida deshabilitada `503`). |
| `SESION_COOKIE_SEGURA` | No (predeterminado `true`) | `Secure` en la cookie de sesión (D-04). Solo `true` o `false`; `false` (cookie `feria_sesion` sin `Secure`, para HTTP local) solo con `NODE_ENV=development`. |
| `NODE_ENV` | No | Solo influye en `SESION_COOKIE_SEGURA=false`, que exige exactamente `development`. |
| `SEED_USUARIOS_CLAVE` | No | Contraseña de los usuarios de desarrollo que crea `db:seed`, de 12 a 128 caracteres. Sin la variable no se crean usuarios. Definirla solo en `api/.env`. |
| `TEST_DATABASE_URL` | Para `test:integration` y `test:coverage` | Base de pruebas. Debe llamarse `feria_andina_test`; las pruebas nunca usan `DATABASE_URL`. |

* Al iniciar, la API valida `PORT`, `DATABASE_URL`, `ORIGENES_PERMITIDOS`, `SESION_COOKIE_SEGURA` y los `LIMITE_*` y comprueba la conexión. Si algo falla, termina con un mensaje que no incluye la cadena de conexión.
* Con `Ctrl+C` (`SIGINT`) o `SIGTERM`, deja de aceptar conexiones, espera las peticiones en curso y cierra el pool.
* Solo atiende peticiones con el encabezado `Host` igual a `localhost`, `127.0.0.1` o `[::1]`, con un puerto opcional. Cualquier otro host, por ejemplo la IP de la máquina o un nombre propio, recibe `421 HOST_NOT_ALLOWED`.
* Protección contra CSRF: en todo método distinto de `GET`, `HEAD` y `OPTIONS`, si la petición trae `Origin`, debe aparecer una sola vez y ser idéntico, carácter por carácter, a una entrada de `ORIGENES_PERMITIDOS`. Sin `Origin` (curl, Postman, Supertest) se acepta, salvo que `Sec-Fetch-Site` indique un valor distinto de `same-origin` o `none`. Si no, responde `403 ORIGIN_NOT_ALLOWED` antes de leer el cuerpo. Cada entrada de `ORIGENES_PERMITIDOS` debe ser exactamente la forma canónica de un origen (`new URL(entrada).origin === entrada`): no se admiten ruta, barra final, query, fragmento, credenciales, comodines, `null`, entradas vacías ni repetidas, y la API no arranca si alguna no cumple. El mensaje nombra la posición de la entrada, no su valor. Un origen configurado solo sirve si el `Host` también es `localhost`, `127.0.0.1` o `[::1]`. La API no responde CORS.
* Límite de peticiones en `POST /api/pedidos`: por defecto 20 cada 15 minutos por dirección de la conexión (`req.socket.remoteAddress`). Cuenta toda petición que pasa `Host` y `Origin`, con éxito o con error, antes de leer el cuerpo; al superarlo responde `429 TOO_MANY_REQUESTS` con `Retry-After` en segundos. Las consultas y los cambios de estado no lo consumen. `POST /api/auth/sesion` tiene su propio limitador (`LIMITE_SESION_*`), con los mismos valores predeterminados y el mismo funcionamiento; `GET` y `DELETE` de la sesión no lo consumen.
  - Cada `LIMITE_*` debe ser un entero decimal dentro de su rango; un valor vacío, decimal, negativo, no numérico o fuera de rango impide arrancar.
  - El estado vive en memoria: se pierde al reiniciar el proceso y no se comparte entre varias instancias, así que con N procesos el límite efectivo se multiplica por N.
  - Nunca usa `X-Forwarded-For`, `X-Real-IP`, `Forwarded` ni `req.ip`. Por eso, detrás de un proxy o NAT todos los clientes comparten el contador; en local, todas las peticiones (también las del proxy de Vite) llegan desde `127.0.0.1` y el límite actúa como uno global.
  - Con la capacidad llena, una dirección nueva expulsa a la más antigua, que vuelve a empezar de cero: una capacidad pequeña reduce la efectividad del límite.
  - No reemplaza la autenticación ni el bloqueo por correo tras 5 intentos fallidos, que es independiente y persistente (ver «Autenticación»).
* La web no necesita variables de entorno.

## Base de datos

Con un usuario administrador de PostgreSQL, crear un rol y dos bases. El nombre del rol y la clave son ejemplos a reemplazar; la base de pruebas tiene que llamarse `feria_andina_test`.

Formas de abrir `psql` como administrador:

* Con usuario y clave: `psql -h 127.0.0.1 -p 5432 -U postgres`.
* En Ubuntu y otras distribuciones Linux, donde el usuario `postgres` suele autenticarse por el sistema operativo y no por clave: `sudo -u postgres psql`. Si el comando anterior falla con «password authentication failed for user postgres», usar este, sin cambiar las credenciales del administrador.

```sql
CREATE ROLE feria_andina LOGIN PASSWORD 'elegir-una-clave';
CREATE DATABASE feria_andina OWNER feria_andina;
CREATE DATABASE feria_andina_test OWNER feria_andina;
```

Si hay varias versiones de PostgreSQL instaladas, cada una escucha en su propio puerto: usar el mismo en `psql` y en las cadenas de conexión.

| Comando, desde la raíz | Resultado |
| --- | --- |
| `npm run db:migrate --workspace api` | Aplica a `DATABASE_URL` las migraciones pendientes de `api/migrations/`. |
| `npm run db:migrate:down --workspace api` | Revierte la última migración aplicada. |
| `npm run db:seed --workspace api` | Carga datos ficticios de desarrollo. Si ya existen, no los modifica, tampoco su stock ni la contraseña de los usuarios. |

Para actualizar una instalación local desde RF1, con `DATABASE_URL` apuntando a la base de desarrollo, ejecutar `npm run db:migrate --workspace api` desde la raíz antes de iniciar la API. Se aplican en orden el índice de pedidos (`1796860800004`) y la versión de productos (`1796860800005`). Los productos existentes quedan en versión 1. No hace falta repetir el seed.

La base de pruebas no se migra a mano: las pruebas de integración aplican las migraciones pendientes antes de empezar.

Datos del seed (`api/src/infrastructure/seeds/dev.seed.ts`):

| Cooperativa | `id` |
| --- | --- |
| Cooperativa Altiplano | `6f1c2b8e-4a3d-4e7b-9c1a-2d5e8f0a1b23` |
| Cooperativa Valle Verde | `7a2d3c9f-5b4e-4f8a-8d2b-3e6f9a1b2c34` |

Usuarios de desarrollo, solo si `SEED_USUARIOS_CLAVE` está definida (en `api/.env`, nunca en un archivo versionado). Sin la variable, el seed lo informa y no crea usuarios; con un valor de menos de 12 o más de 128 caracteres, se detiene sin mostrarlo. Los hashes se calculan con los parámetros de producción de scrypt, antes de abrir la transacción. Repetir el seed, aunque la variable cambie, no modifica la contraseña de un usuario existente; para cambiarla, borrar el usuario y volver a ejecutar el seed.

| Usuario | Cooperativa | `id` |
| --- | --- | --- |
| `altiplano@example.test` | Cooperativa Altiplano | `c0a8e1f2-0001-4000-8000-000000000001` |
| `valleverde@example.test` | Cooperativa Valle Verde | `c0a8e1f2-0002-4000-8000-000000000002` |

| Producto | Cooperativa | `id` | Precio (centavos) | Descuento (pb) | Stock | Activo |
| --- | --- | --- | --- | --- | --- | --- |
| Quinua real 1 kg | Altiplano | `0b7e9a4c-1d2f-4a6b-8c3e-5f7a9b1c2d34` | 1999 | 1500 | 50 | Sí |
| Miel de altura 500 g | Altiplano | `9d4a1e7b-3c5f-4b2a-a6d8-1e3f5a7b9c45` | 550 | 1000 | 20 | Sí |
| Harina de maca 250 g | Altiplano | `a1b2c3d4-0001-4000-8000-000000000001` | 1200 | 0 | 0 | Sí |
| Chuño 1 kg | Altiplano | `a1b2c3d4-0002-4000-8000-000000000002` | 800 | 0 | 10 | No |
| Café de altura 500 g | Valle Verde | `b2c3d4e5-0001-4000-8000-000000000001` | 2500 | 0 | 30 | Sí |
| Tejido de alpaca | Valle Verde | `b2c3d4e5-0002-4000-8000-000000000002` | 15000 | 500 | 5 | Sí |

## API

Los ejemplos de cuerpos, parámetros, errores y respuestas para integrar la web están en [OpenAPI](docs/openapi.yaml). Para las operaciones privadas conservar la cookie HttpOnly de la sesión. La web no necesita recibir el token en JSON.

- Los listados paginados aceptan `limite` (1–100, predeterminado 20) y `desplazamiento` (desde 0). Usar `paginacion.siguienteDesplazamiento` hasta que sea `null`. Los pedidos se ordenan por fecha de creación descendente e ID ascendente. El filtro `estado` admite pendiente, confirmado, entregado o cancelado.
- Alta de ejemplo: `{"nombre":"Maíz","precioCentavos":1200,"stock":10}`. Descuento predeterminado de 0 puntos básicos y producto activo. El stock de entrada es absoluto, entre 0 y 1 000 000 000.
- Para desactivar, enviar por PATCH `{"version":1,"activo":false}` con la versión leída. Toda edición, venta o reposición incrementa la versión. Ante `409 PRODUCT_VERSION_CONFLICT`, volver a leer y confirmar los cambios antes de guardar. Un nombre repetido dentro de la cooperativa devuelve `409 PRODUCT_NAME_CONFLICT`.

| Método y ruta | Uso | Éxito |
| --- | --- | --- |
| `GET /api/docs` | Referencia interactiva de la API con Scalar (`/api/openapi.yaml`) | `200` |
| `GET /api/openapi.yaml` | Especificación OpenAPI 3.1 en YAML | `200` |
| `GET /api/cooperativas` | Cooperativas activas con `logoUrl`, por nombre e ID | `200` |
| `GET /api/productos` | Catálogo público por cooperativa y rubro, con paginación y disponibilidad | `200` |
| `GET /api/productos/{id}` | Ficha pública de un producto activo con datos de su cooperativa | `200` |
| `GET /api/cooperativa/productos` | Inventario privado, incluidos productos inactivos y agotados | `200` |
| `POST /api/cooperativa/productos` | Alta en la cooperativa de la sesión | `201` |
| `PATCH /api/cooperativa/productos/{id}` | Edición con versión, incluida la baja lógica | `200` |
| `PATCH /api/cooperativa/logo` | Actualiza o borra el logo propio de la cooperativa (URL Cloudinary) | `200` |
| `POST /api/cooperativa/imagenes` | Sube una imagen JPEG/PNG/WebP (≤ 2 MB) a Cloudinary para la cooperativa | `201` |
| `POST /api/pedidos` | Crea un pedido pendiente (requiere sesión) y descuenta el stock | `201`, con `Location` |
| `GET /api/pedidos` | Resúmenes privados por estado, sin líneas ni comprador | `200` |
| `GET /api/pedidos/{id}` | Detalle propio con líneas históricas y comprador | `200` |
| `PATCH /api/pedidos/{id}/estado` | Confirma, entrega o cancela un pedido; cancelar repone el stock | `200` |
| `POST /api/auth/registro` | Registra un usuario comprador y abre sesión | `201`, con `Set-Cookie` |
| `PATCH /api/auth/perfil` | Actualiza nombre, apellido o teléfono del usuario autenticado | `200` |
| `PATCH /api/auth/clave` | Cambia la contraseña actual y revoca otras sesiones | `204` |
| `POST /api/auth/sesion` | Inicia la sesión de un usuario (`comprador`, `cooperativa` o `admin`); el token viaja solo en la cookie | `201`, con `Set-Cookie` |
| `GET /api/auth/sesion` | Usuario y cooperativa de la sesión actual | `200` |
| `DELETE /api/auth/sesion` | Cierra la sesión actual | `204`, con la cookie vencida |
| `GET /api/admin/cooperativas` | Lista todas las cooperativas (solo `admin`) | `200` |
| `POST /api/admin/cooperativas` | Crea una cooperativa (solo `admin`) | `201` |
| `PATCH /api/admin/cooperativas/{id}` | Edita nombre o estado de cooperativa (solo `admin`) | `200` |
| `POST /api/admin/usuarios` | Crea usuario de rol `cooperativa` (solo `admin`) | `201` |

* Salvo el cierre de sesión sin cuerpo (204), las respuestas exitosas tienen la forma `{ "data": ... }`; los listados de productos y pedidos agregan `paginacion`.
* Los errores tienen la forma `{ "code", "message", "details"? }`, donde `details` solo aparece en `VALIDATION_ERROR`.
* Los importes son enteros en centavos de ARS y los descuentos, enteros en puntos básicos.
* Solo el detalle de un pedido propio incluye `comprador`. La URL de `Location` requiere sesión de la cooperativa propietaria.
* Una ruta o un método que no existe responde `404 ROUTE_NOT_FOUND`.
* Enrutamiento de Express, documentado en el OpenAPI:
    * las rutas no distinguen mayúsculas y admiten una barra final;
    * `HEAD` responde como el `GET` equivalente, sin cuerpo;
    * `OPTIONS` responde `200` con el encabezado `Allow`.

La especificación completa, con parámetros, validaciones, respuestas y los 23 códigos de error, está en `docs/openapi.yaml`. La prueba de contrato `api/tests/integration/openapi.integration.test.ts` contrasta una respuesta exitosa real por operación de negocio, errores representativos y ejemplos del documento. HEAD y OPTIONS se ejercitan en el catálogo. La suite reducida dejó de recorrer cada combinación de ruta y estado. Para validar solo el documento:

```sh
npm run openapi:validate
```

Contratos y decisiones: `docs/modulo2/api-pedidos.md` (diseño de pedidos), `docs/implementacion-pedidos.md` (cambios posteriores), `docs/modulo5/api-productos.md` (catálogo) y `docs/mvp/diseno-autenticacion.md` (autenticación).

### Autenticación

Usuarios de cooperativas con sesión en una cookie. No hay registro público, recuperación de contraseña, administración de usuarios, JWT ni tokens de renovación.

* **Cookie:** `__Host-feria_sesion` con `HttpOnly`, `SameSite=Strict`, `Path=/`, `Secure` y `Max-Age=28800`. El token (32 bytes aleatorios) nunca aparece en el cuerpo; la base guarda solo su SHA-256. La sesión dura 8 horas desde el inicio, sin renovación. Una cookie repetida equivale a no tener sesión.
* **HTTP local:** con `Secure`, curl y Postman la reciben igual, pero un navegador puede no guardarla en `http://`. Para probar con un navegador por HTTP, definir en `api/.env` `NODE_ENV=development` y `SESION_COOKIE_SEGURA=false`: la cookie pasa a llamarse `feria_sesion` y no lleva `Secure`. Con cualquier otro `NODE_ENV`, `false` impide arrancar.
* **Credenciales:** el correo solo se pasa a minúsculas (sin recortar espacios). Un correo inexistente, una contraseña incorrecta y un usuario inactivo responden igual, `401 INVALID_CREDENTIALS`. Una cooperativa inactiva no impide iniciar sesión.
* **Bloqueo por correo:** 5 intentos fallidos bloquean el correo 15 minutos, aunque la contraseña luego sea correcta: `429 TOO_MANY_REQUESTS` con `Retry-After`. Es persistente (PostgreSQL), compartido entre procesos e independiente del límite por conexión. Un inicio de sesión correcto reinicia el contador.
* **Capacidad:** si la verificación de contraseñas está saturada (2 en curso y 8 en espera), responde `503 SERVICE_BUSY` con `Retry-After: 1`, y ese intento no cuenta.
* Todas las respuestas de `/api/auth/sesion` llevan `Cache-Control: no-store`. `DELETE` está protegido contra CSRF por `Origin`, como `POST`.
* **Alcance.** Toda gestión bajo `/api/cooperativa/productos` y las consultas y cambios de pedidos requieren sesión. La API obtiene la cooperativa de la sesión. Sin sesión responde `401`. Un ID de otra cooperativa responde el mismo `404` que uno inexistente. Una cooperativa inactiva puede consultar su inventario y gestionar pedidos existentes, pero no editar productos ni recibir pedidos nuevos (`422`).

Probar con curl, con la API en marcha y los usuarios del seed creados. `-c` guarda la cookie en un archivo y `-b` la envía; borrar el archivo al terminar, porque contiene el token:

```sh
# Iniciar sesión (reemplazar la contraseña por la de SEED_USUARIOS_CLAVE)
curl -s -i -c /tmp/feria-cookies.txt -X POST http://127.0.0.1:3000/api/auth/sesion \
  -H "Content-Type: application/json" \
  -d '{"correo":"altiplano@example.test","clave":"la-contraseña-del-seed"}'

# Consultar la sesión
curl -s -b /tmp/feria-cookies.txt http://127.0.0.1:3000/api/auth/sesion

# Consultar el inventario y los pedidos propios
curl -s -b /tmp/feria-cookies.txt 'http://127.0.0.1:3000/api/cooperativa/productos?limite=20'
curl -s -b /tmp/feria-cookies.txt 'http://127.0.0.1:3000/api/pedidos?estado=pendiente&desplazamiento=0'

# Cerrar la sesión y borrar el archivo
curl -s -i -b /tmp/feria-cookies.txt -X DELETE http://127.0.0.1:3000/api/auth/sesion
rm /tmp/feria-cookies.txt
```

`POST` responde `201` con `{ "data": { "usuario": { "id", "correo" }, "cooperativa": { "id", "nombre" } } }` y el encabezado `Set-Cookie`. Después de `DELETE` (`204`), la misma cookie responde `401 AUTHENTICATION_REQUIRED`.

Con Postman: enviar `POST http://127.0.0.1:3000/api/auth/sesion` con el cuerpo JSON (`raw`, `JSON`); Postman guarda la cookie en su gestor de cookies del dominio `127.0.0.1` y la envía en `GET` y `DELETE` a la misma URL. Postman no envía `Origin` por defecto; si se agrega, tiene que ser un origen de `ORIGENES_PERMITIDOS`. Al terminar, borrar la cookie desde «Cookies» para no conservar el token.

### Ejemplos

Con la API en marcha y los datos del seed recién cargados. Los ejemplos usan `sh` (por ejemplo, Git Bash en Windows). En PowerShell, `curl` puede ser un alias de `Invoke-WebRequest`: usar `curl.exe` y adaptar las comillas.

Consultar los dos primeros productos de la Cooperativa Altiplano:

```sh
curl -s "http://127.0.0.1:3000/api/productos?cooperativaId=6f1c2b8e-4a3d-4e7b-9c1a-2d5e8f0a1b23&limite=2"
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

La página siguiente se pide con `desplazamiento=2`; cuando `siguienteDesplazamiento` es `null`, no hay más productos. El orden alfabético depende de la intercalación de la base de datos.

Crear un pedido con 3 unidades de quinua y 1 de miel:

```sh
curl -s -i -X POST http://127.0.0.1:3000/api/pedidos \
  -H "Content-Type: application/json" \
  -d '{"cooperativaId":"6f1c2b8e-4a3d-4e7b-9c1a-2d5e8f0a1b23","comprador":{"nombre":"Ana Ejemplo","contacto":"ana@example.com"},"lineas":[{"productoId":"0b7e9a4c-1d2f-4a6b-8c3e-5f7a9b1c2d34","cantidad":3},{"productoId":"9d4a1e7b-3c5f-4b2a-a6d8-1e3f5a7b9c45","cantidad":1}]}'
```

Responde `201 Created` con el encabezado `Location: /api/pedidos/{id}` y el pedido. El `id` y las fechas cambian en cada ejecución:

```json
{
  "data": {
    "id": "c2a8f4d1-7e3b-4c9a-b5d2-8f1e3a6c9b07",
    "cooperativaId": "6f1c2b8e-4a3d-4e7b-9c1a-2d5e8f0a1b23",
    "estado": "pendiente",
    "lineas": [
      { "productoId": "0b7e9a4c-1d2f-4a6b-8c3e-5f7a9b1c2d34", "nombreProducto": "Quinua real 1 kg", "precioUnitarioCentavos": 1999, "descuentoPb": 1500, "cantidad": 3 },
      { "productoId": "9d4a1e7b-3c5f-4b2a-a6d8-1e3f5a7b9c45", "nombreProducto": "Miel de altura 500 g", "precioUnitarioCentavos": 550, "descuentoPb": 1000, "cantidad": 1 }
    ],
    "totalCentavos": 5592,
    "moneda": "ARS",
    "creadoEn": "2026-12-09T19:30:00.000Z",
    "actualizadoEn": "2026-12-09T19:30:00.000Z"
  }
}
```

El total lo calcula el servidor: 1999 × 3 × 0,85 + 550 × 1 × 0,90 = 5592,45, que se redondea a 5592 centavos ($ 55,92).

Consultar y confirmar el pedido con la sesión de la cooperativa propietaria (antes del cierre de sesión del ejemplo anterior). Reemplazar `{id}` por el de la respuesta anterior.

```sh
curl -s -b /tmp/feria-cookies.txt http://127.0.0.1:3000/api/pedidos/{id}
curl -s -b /tmp/feria-cookies.txt -X PATCH http://127.0.0.1:3000/api/pedidos/{id}/estado \
  -H "Content-Type: application/json" \
  -d '{"estado":"confirmado"}'
```

Un error de validación, por ejemplo con `limite=0`, responde `400`:

```json
{
  "code": "VALIDATION_ERROR",
  "message": "La petición contiene datos inválidos.",
  "details": [{ "field": "limite", "message": "Debe ser un entero entre 1 y 100." }]
}
```

## Pruebas

Las pruebas de la web están junto al código (`web/src/`, Vitest). Las de la API están en `api/tests/` (`node:test`, ejecutado con `tsx`):

| Carpeta | Contenido | Script | PostgreSQL |
| --- | --- | --- | --- |
| `unit/<módulo>/` | Schemas, cálculo y services, con dobles del repositorio | `test` | No |
| `http/` | Peticiones HTTP a `createApp` con repositorios falsos | `test` | No |
| `security/` | Regresiones de seguridad, como la validación del Host | `test` | No |
| `integration/` | Supertest con los repositorios reales, incluida la prueba de contrato de `docs/openapi.yaml` (`openapi.integration.test.ts`) | `test:integration` | Sí, `feria_andina_test` |
| `support/` | Utilidades, como la conexión verificada a la base de pruebas | — | — |

| Comando, desde la raíz | Resultado |
| --- | --- |
| `npm test` | Pruebas de la web y de `unit/`, `http/` y `security/` de la API |
| `npm run test:watch --workspace web` | Pruebas de la web en modo observación |
| `npm run test:watch --workspace api` | Pruebas de la API sin PostgreSQL, en modo observación |
| `npm run test:integration --workspace api` | Pruebas de `integration/`, en serie, sobre `TEST_DATABASE_URL` |
| `npm run test:coverage --workspace api` | Todas las pruebas de la API con la cobertura experimental de Node, que mide solo `api/src/` |

La suite tiene **200 pruebas**. `npm test` ejecuta 8 de web y 95 de API (47 unitarias, 6 HTTP y 42 de seguridad). Integración suma 97, incluido el contrato OpenAPI. Cobertura vuelve a ejecutar las 192 de API. Los tres recorridos E2E se ejecutan por separado con `npm run test:e2e --workspace web`.

Las pruebas de integración:

* verifican con `current_database()` que la conexión apunta a `feria_andina_test` antes de migrar o borrar datos;
* aplican las migraciones pendientes;
* vacían las tablas antes de cada prueba y cargan sus propios datos ficticios, independientes del seed;
* fallan, sin saltearse, si falta `TEST_DATABASE_URL`.

Los resultados y la cobertura de cada módulo están en `docs/modulo4/` y `docs/modulo5/`. No hay umbrales mínimos de cobertura.

## Verificación y compilación

| Comando, desde la raíz | Resultado |
| --- | --- |
| `npm run lint` | Analiza con ESLint la web, la API, las pruebas y los archivos de configuración (`eslint.config.js`) |
| `npm run typecheck` | Verifica los tipos de la web y de la API, incluidas las pruebas |
| `npm run build` | Compila la web en `web/dist/` y la API en `api/dist/`, sin pruebas |
| `npm run check` | Lint, tipos, pruebas sin PostgreSQL, compilación y validación de `docs/openapi.yaml`, deteniéndose si falla un paso |
| `npm run openapi:validate` | Valida `docs/openapi.yaml` contra el esquema de OpenAPI 3.1 |
| `npm run preview --workspace web` | Sirve la web compilada |
| `npm start --workspace api` | Inicia la API compilada (requiere `npm run build` antes) |

`npm run check` no ejecuta integración ni E2E. Para correr un script de una sola aplicación: `npm run <script> --workspace web` o `--workspace api`.

La web y la API compilan con TypeScript 7. La raíz instala además TypeScript 6.0.3, que usa solo ESLint: typescript-eslint 8 todavía no admite TypeScript 7. `npm run typecheck` y `npm run build` siguen usando TypeScript 7.

### Integración continua

`.github/workflows/ci.yml` (GitHub Actions) se ejecuta en cada Pull Request dirigido a `main` y en cada push a `main`:

* Un job `Verificar` en `ubuntu-24.04` con Node.js 22.x, con permisos de solo lectura del repositorio (`contents: read`).
* Pasos, en orden: `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:integration --workspace api`, instalación del Chromium fijado por Playwright con dependencias del sistema, `npm run test:e2e --workspace web`, `npm run build` y `npm run openapi:validate`.
* Integración y E2E usan en serie un servicio `postgres:18-alpine` con la base `feria_andina_test`. Sus credenciales son valores ficticios del propio workflow, no secretos, y `DATABASE_URL` no se define.
* En un Pull Request, un commit nuevo cancela la ejecución anterior. En `main` no se cancela la ejecución en curso, pero si llegan varios pushes mientras corre, GitHub conserva solo el más reciente como pendiente y cancela los pendientes anteriores: no todos los commits de `main` tienen garantizada su propia ejecución.
* No mide cobertura.

### Automatizaciones

| Tarea | Cómo se automatiza | Criterio de aceptación |
| --- | --- | --- |
| Verificación local | Script `npm run check`: lint, tipos, pruebas sin PostgreSQL, compilación y OpenAPI | Termina sin errores; no requiere interpretación |
| Verificación de cada Pull Request | GitHub Actions (`.github/workflows/ci.yml`), con los mismos scripts más integración y E2E | El estado `Verificar` del Pull Request |
| Descripción del Pull Request | Skill de IA `describir-pr` (`.agents/skills/describir-pr/SKILL.md`); en Claude Code, `/describir-pr [rama-base]` | Una persona revisa y corrige la propuesta antes de publicarla |
| Aprobación y merge | No se automatizan | Revisión humana |

La skill lee la rama, los commits y el diff con comandos de Git de solo lectura, más `git fetch` para actualizar la referencia remota de la rama base, y propone un título en formato Conventional Commits y una descripción con «Qué cambia», «Por qué», «Cómo probarlo», «Riesgos y limitaciones» y «Evidencias de verificación». No inventa resultados ni da por aprobado el CI sin evidencia, señala los cambios que requieren revisión humana y no abre ni publica el Pull Request.

## Estructura

```
.
├── api/
│   ├── migrations/            Migraciones SQL (node-pg-migrate)
│   ├── src/
│   │   ├── app.ts             createApp(dependencias): middlewares, rutas y manejo de errores
│   │   ├── server.ts          Composición: configuración, pool, repositorios y servidor
│   │   ├── modules/           auth/, pedidos/ y productos/ (rutas, controller, schemas, service,
│   │   │                      interfaz del repositorio; auth/ agrega cookie y middleware de sesión)
│   │   │                      y el modelo de cooperativas/
│   │   ├── infrastructure/    config.ts, persistence/postgres/ y seeds/
│   │   └── shared/            errores, middlewares, seguridad, paginación y validación
│   ├── tests/                 unit/, http/, security/, integration/ y support/
│   ├── tsconfig.json          Tipos de src/ y tests/
│   └── tsconfig.build.json    Compilación de src/ solamente
├── web/                       React, Vite y Vitest (index.html, src/)
├── docs/
│   ├── openapi.yaml           Especificación OpenAPI 3.1
│   ├── implementacion-pedidos.md
│   ├── referencias-arquitectura.md
│   ├── comparativa-m1.md
│   ├── modulo2/               Diseño aprobado de la API de pedidos y bitácora
│   ├── modulo4/               Bitácora y evidencias de calidad y seguridad
│   └── modulo5/               Contrato del catálogo y bitácora
├── .agents/skills/            nuevo-endpoint, debug-error, refactor-seguro y describir-pr
├── .claude/skills/            Registro de describir-pr en Claude Code (remite a .agents/skills/)
├── .github/workflows/ci.yml   Integración continua (GitHub Actions)
├── AGENTS.md                  Convenciones, seguridad y alcance (también para CLAUDE.md)
├── CHANGELOG.md               Cambios notables por versión (Keep a Changelog)
├── eslint.config.js           Configuración de ESLint para todo el monorepo
└── package.json               Workspaces y scripts de la raíz
```

## Seguridad y limitaciones

* Mantener el servidor local. La protección por sesión de las operaciones privadas no reemplaza las validaciones de Host y Origin.
* La validación del `Host` mitiga el DNS rebinding, pero no reemplaza la autenticación.
* `POST /api/pedidos` tiene límite de peticiones, pero no idempotencia: un reenvío puede crear pedidos duplicados.
* No hay mediciones que demuestren que los tiempos de respuesta del inicio de sesión no distinguen un correo existente de uno inexistente.
* El carrito guarda precios de referencia. Si se corta la conexión al confirmar, verificar con la cooperativa antes de reenviar.

Consultar `AGENTS.md` para las convenciones, las reglas de seguridad y las autorizaciones necesarias.
