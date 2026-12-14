# Diseño de autenticación, autorización y aislamiento – Feria Andina

Estado: **aprobado** (2026-12-14). Las 17 decisiones están cerradas (sección 8); D-16 conserva su condición de revisión previa a instalar. No hay nada implementado: ninguna migración, endpoint ni prueba de este documento existe todavía. Cada paso de implementación requiere autorización explícita.

Base: rama `feature/mvp-final` en `e1fd3ce`. Alcance funcional: RF1 a RF5 de `docs/plan.md`, acordados por el usuario (no son una transcripción del enunciado oficial, que no está en el repositorio).

Convenciones:

* **D-NN**: decisión de diseño. Su resolución aprobada está en la sección 8.
* **Existente**: comportamiento implementado hoy, con referencia al código.
* **Medido**: dato obtenido con un comando real, con fecha y entorno. Lo que no está medido se marca como estimación o queda pendiente.
* Los nombres de tablas, rutas y códigos son propuestas y pueden cambiar en la revisión.

## 1. Punto de partida

| Tema | Estado actual | Referencia |
|---|---|---|
| Autenticación | No existe. Cualquier cliente que alcance la API puede consultar y modificar pedidos. | `README.md`, «Seguridad y limitaciones» |
| Regla R13 | Conocer el UUID de un pedido no autoriza a consultarlo; el control de acceso quedó pendiente. | `docs/modulo2/api-pedidos.md`, sección 6 |
| Datos del comprador | Se guardan (`comprador_nombre`, `comprador_contacto`), pero ningún endpoint los devuelve ni se registran (R12). | `pedido.mapper.ts`, `errorHandler.ts` |
| `hostPermitido` | Primer middleware; solo `localhost`, `127.0.0.1` o `[::1]` con cualquier puerto. | `shared/middlewares/hostPermitido.ts` |
| Rutas | `GET /api/productos`, `POST /api/pedidos`, `GET /api/pedidos/:id`, `PATCH /api/pedidos/:id/estado`, todas públicas. | `pedidos.routes.ts`, `productos.routes.ts` |
| Repositorios | `PedidosRepository` busca y cambia el estado solo por `id`, sin filtrar por cooperativa. Dos `UPDATE productos` modifican el stock: al crear un pedido y al cancelarlo. | `pedidos.postgres.repository.ts` |
| Límites de peticiones | No existen. | — |
| Composición | `createApp({ pedidosRepository, productosRepository, now, generateId })`. | `app.ts` |

## 2. Actores y permisos

### Actores

| Actor | Descripción | Cómo se identifica |
|---|---|---|
| Comprador anónimo | Consulta el catálogo y crea pedidos sin registrarse. No hace seguimiento posterior del pedido (D-06, aprobada). | No se identifica. |
| Usuario de cooperativa | Administra los productos y pedidos de **su** cooperativa. Puede además comprar como un comprador anónimo (D-07). | Sesión iniciada con correo y contraseña. La cooperativa sale siempre de la sesión, nunca de la petición. |
| Administrador global | No existe en esta versión. | — |

* Las cooperativas y los usuarios iniciales se cargan con el seed. No hay registro público ni alta de cooperativas por la API.
* Un usuario pertenece a una sola cooperativa; una cooperativa puede tener varios usuarios (D-01).

### Cooperativa inactiva (D-02)

| Operación | Cooperativa activa | Cooperativa inactiva |
|---|---|---|
| Iniciar y cerrar sesión, ver la sesión | Sí | Sí |
| Listar y ver sus pedidos, cambiar su estado | Sí | Sí, sobre los pedidos existentes |
| Recibir pedidos nuevos (`POST /api/pedidos`) | Sí | No: `422 COOPERATIVE_UNAVAILABLE` (R2, sin cambios) |
| Aparecer en el catálogo y en `GET /api/cooperativas` | Sí | No |
| Listar sus productos (`GET /api/cooperativa/productos`) | Sí | Sí, solo lectura |
| Crear, editar, desactivar o reactivar productos | Sí | No: `422 COOPERATIVE_UNAVAILABLE`, sin cambios en la base |

La comprobación de que la cooperativa está activa se hace en la misma transacción que la escritura del producto. Se reutiliza el código existente `COOPERATIVE_UNAVAILABLE`; no hace falta uno nuevo.

### Matriz de permisos

| Operación | Endpoint | Comprador anónimo | Usuario de la cooperativa dueña | Usuario de otra cooperativa |
|---|---|---|---|---|
| Ver catálogo público | `GET /api/productos` | Sí | Sí | Sí |
| Ver cooperativas activas | `GET /api/cooperativas` (nuevo) | Sí | Sí | Sí |
| Crear pedido | `POST /api/pedidos` | Sí, con límite por origen de conexión | Sí, como cualquier comprador (D-07) | Sí, como cualquier comprador |
| Iniciar sesión | `POST /api/auth/sesion` | Sí (es como se autentica) | — | — |
| Ver la sesión actual | `GET /api/auth/sesion` | `401` | Sí | Sí, la propia |
| Cerrar sesión | `DELETE /api/auth/sesion` | `401` | Sí | Sí, la propia |
| Listar pedidos | `GET /api/pedidos` | `401` | Solo los propios | Solo los propios |
| Ver detalle de un pedido, con datos del comprador | `GET /api/pedidos/:id` | `401` | Sí | `404` |
| Cambiar estado | `PATCH /api/pedidos/:id/estado` | `401` | Sí | `404` |
| Listar productos propios (incluidos inactivos, stock y versión) | `GET /api/cooperativa/productos` (nuevo) | `401` | Solo los propios | Solo los propios |
| Crear producto | `POST /api/cooperativa/productos` (nuevo) | `401` | Sí, en su cooperativa si está activa (D-02) | Sí, solo en la suya |
| Editar, desactivar o reactivar producto | `PATCH /api/cooperativa/productos/:id` (nuevo) | `401` | Sí, con la versión vigente y la cooperativa activa (D-02) | `404` |
| Borrar producto | — | No existe (R11) | No existe | No existe |

### Comprador anónimo y pedidos ajenos (D-06, aprobada)

1. `GET /api/pedidos/:id` y `PATCH /api/pedidos/:id/estado` pasan a ser **privados**. Sin sesión responden `401`; con la sesión de otra cooperativa, `404 ORDER_NOT_FOUND`, igual que si no existiera, para no confirmar que el pedido existe.
2. El comprador recibe la representación del pedido **una sola vez**, en la respuesta `201` del `POST`, que no incluye sus datos personales. No hay seguimiento posterior: ni consulta por UUID, ni código de seguimiento, ni notificaciones.
3. El `Location` del `201` se mantiene (`/api/pedidos/{id}`) por compatibilidad, aunque el recurso requiera sesión.
4. No se agrega ningún endpoint público que liste o busque pedidos.

### Datos personales del comprador (D-05, aprobada)

* **Solo la cooperativa propietaria** los consulta, y solo en `GET /api/pedidos/:id`, en un objeto `comprador: { nombre, contacto }`.
* No aparecen en el listado (`GET /api/pedidos`), en la respuesta del `POST`, en el cambio de estado, en respuestas a otra cooperativa ni en errores.
* Siguen sin registrarse en logs (R12). El `errorHandler` actual ya registra solo código, método y patrón de ruta.
* Modifica la decisión aprobada en M2 («no se devuelven en ningún endpoint»). Se registra en `docs/implementacion-pedidos.md` en el mismo commit que la implemente; `docs/modulo2/api-pedidos.md` no se modifica.
* Las pruebas usan datos ficticios y verifican que los datos del comprador no aparecen en el listado, en el `POST`, en el `PATCH`, en respuestas de otra cooperativa ni en los registros.

## 3. Diseño de autenticación

### Sesiones persistidas frente a JWT (D-03, aprobada)

| Criterio | Sesión opaca en PostgreSQL | JWT firmado |
|---|---|---|
| Cierre de sesión e invalidación | Inmediatos: se borra la fila. | Requiere una lista de revocación en la base, que reintroduce el estado, o esperar la expiración. |
| Secretos | Ninguno: el token es aleatorio y la base guarda su hash. | Necesita una clave de firma en una variable de entorno, con rotación. |
| Dependencias | Ninguna: `node:crypto`. | Una biblioteca de JWT o una implementación propia de la firma y la validación, propensa a errores (algoritmo `none`, confusión de claves). |
| Costo por petición | Una consulta indexada por hash. | Verificación criptográfica sin consulta, pero sin saber si el usuario o la cooperativa siguen activos. |
| Escala | Un único proceso y una base: suficiente para el MVP. | Pensado para varios servicios que no comparten base; no es el caso. |
| Pruebas | Integración directa con la base de pruebas. | Hay que controlar relojes y claves. |

**Aprobado: sesiones opacas persistidas en PostgreSQL, con expiración absoluta de 8 horas y sin JWT.**

### Contraseñas: scrypt

#### Parámetros evaluados

| Parámetro | Valor | Motivo |
|---|---|---|
| `N` | `2^17` (131 072) | Costo de memoria y CPU recomendado para scrypt con `r = 8` y `p = 1`. Reemplaza al `2^15` de la versión anterior del diseño. |
| `r` | `8` | Tamaño de bloque estándar. |
| `p` | `1` | Sin paralelismo interno; la concurrencia se controla fuera (ver más abajo). |
| Sal | 16 bytes de `crypto.randomBytes` | Única por contraseña. |
| Clave derivada | 64 bytes | — |
| `maxmem` | `129 MiB` (135 266 304 bytes) | Ver el cálculo siguiente. |

**Memoria por operación.** OpenSSL exige `maxmem ≥ 128 · r · (N + 2) + 128 · r · p`. Con `N = 2^17`, `r = 8` y `p = 1` son **134 220 800 bytes** (128 MiB y 3 KiB). El límite predeterminado de Node.js es 32 MiB, así que hay que indicar `maxmem`. Se propone 129 MiB: alcanza para estos parámetros con un margen pequeño y rechaza parámetros mayores (por ejemplo, `N = 2^18`) si alguien los introdujera por error.

**Medido** el 2026-12-14 en la máquina de desarrollo (Node.js 22.23.5, 8 CPU, `UV_THREADPOOL_SIZE` predeterminado de 4), con un script descartable fuera del repositorio:

| Prueba | Resultado |
|---|---|
| `maxmem` = 32 MiB (predeterminado) | Error `ERR_CRYPTO_INVALID_SCRYPT_PARAMS` |
| `maxmem` = 134 220 799 bytes | Error `ERR_CRYPTO_INVALID_SCRYPT_PARAMS` |
| `maxmem` = 134 220 800 bytes | Correcto |
| `maxmem` = 129 MiB | Correcto |
| 1 hash | 331 a 335 ms |
| 2 hashes simultáneos | 350 ms en total |
| 4 hashes simultáneos | 397 ms en total |

Los tiempos dependen del equipo; en el runner de CI no se midieron.

**Verificación exigida por D-09.** Los parámetros están aprobados sujetos a verificación:

* Una prueba unitaria con los parámetros reales (`N = 2^17` y `maxmem` de 129 MiB) se ejecuta en `npm test`, en local y en el job `Verificar` del CI, y comprueba que el hash se calcula y se verifica.
* La duración de esa prueba en el CI se registra en `docs/impacto.md` con el enlace a la ejecución.
* Si la prueba falla en el CI por memoria, o el tiempo por hash resulta inadecuado, se detiene la implementación y se vuelve a decidir; no se bajan los parámetros sin aprobación.

#### Límite de operaciones concurrentes

Cada operación reserva unos 128 MiB y ocupa un hilo del pool de libuv (4 hilos por defecto, compartidos con otras operaciones asíncronas de Node). Sin límite, 4 inicios de sesión simultáneos ocupan 512 MiB y todo el pool. Propuesta:

* Un limitador propio en el módulo de contraseñas (un semáforo en memoria, sin dependencias): **como máximo 2 operaciones de scrypt simultáneas** (pico de unos 256 MiB) y **una cola de hasta 8** en espera.
* Si la cola está llena, la petición responde `503 SERVICE_BUSY` con `Retry-After: 1`, sin calcular el hash.
* El límite cubre todas las operaciones: verificación, hash ficticio para correos inexistentes y creación de hashes.
* Capacidad estimada a partir de la medición: unos 6 inicios de sesión por segundo en la máquina de desarrollo, suficiente para el MVP. Es una estimación, no una medición de carga.
* Los límites (2 y 8) se inyectan desde `server.ts`, para poder probarlos con valores pequeños.
* La composición crea **una sola instancia** del limitador y la comparte con todo servicio que calcule hashes (inicio de sesión, hash ficticio y seed), para que el límite sea global y no por servicio.

#### Formato y verificación

* `crypto.scrypt` asíncrono, para no bloquear el event loop.
* Formato almacenado: `scrypt$<N>$<r>$<p>$<sal base64url>$<hash base64url>`.
* Al verificar, se aceptan solo los parámetros de la lista permitida (hoy, exactamente `N = 2^17`, `r = 8`, `p = 1`, sal de 16 bytes y hash de 64 bytes). Un hash almacenado con otros parámetros o mal formado se trata como credencial inválida y se registra solo el código, sin el valor.
* Comparación con `crypto.timingSafeEqual`.
* Si el correo no existe, se calcula igual el hash de una contraseña ficticia, con los mismos parámetros y pasando por el mismo limitador, para que el tiempo de respuesta no revele qué correos existen.
* Longitud aceptada de 12 a 128 caracteres (D-09), contados como puntos de código Unicode (no unidades UTF-16); no se aplica `trim` ni normalización. La validación con Zod del inicio de sesión debe usar el mismo criterio que `claves.ts` (`esClaveAceptable`), porque `.min()` y `.max()` de Zod cuentan unidades UTF-16.
* Pruebas: los parámetros de producción son los predeterminados. Las pruebas pueden pedir los reducidos (`N = 2^10`) solo si `NODE_ENV` es exactamente `test` al crear el servicio; sin `NODE_ENV` o con cualquier otro valor, se rechazan. Las pruebas fijan `NODE_ENV=test` y restauran el valor anterior. Una prueba unitaria usa los parámetros reales y comprueba que `maxmem` alcanza.
* El seed no versiona contraseñas: las toma de `SEED_USUARIOS_CLAVE` (D-10). Sin ella, el seed no crea usuarios y lo informa sin mostrar valores.

### Sesiones

* Token: 32 bytes de `crypto.randomBytes`, codificados en base64url (43 caracteres). Es opaco: no contiene datos.
* La base guarda solo `SHA-256(token)`. Basta un hash rápido porque el token tiene 256 bits de entropía.
* Expiración absoluta de **8 horas** desde el inicio de sesión (D-03, aprobada). Sin renovación deslizante.
* Cierre de sesión: borra la fila y envía la cookie vencida.
* Sesión vencida: se rechaza con `401` y se borra al encontrarla. Las vencidas del mismo usuario se borran también al iniciar sesión, sin tareas programadas.
* Una sesión deja de ser válida si el usuario se desactiva (D-02 define qué pasa si se desactiva la cooperativa).

### Cookie

| Atributo | Valor | Motivo |
|---|---|---|
| Nombre | `__Host-feria_sesion` con `Secure`; `feria_sesion` sin él (solo desarrollo local) | El prefijo `__Host-` exige `Secure`, `Path=/` y sin `Domain`. |
| `HttpOnly` | Siempre | JavaScript no puede leer el token. |
| `SameSite` | `Strict` | El navegador no la envía en peticiones iniciadas desde otros sitios. |
| `Secure` | Obligatorio salvo en desarrollo local (D-04) | Ver las reglas siguientes. |
| `Path` | `/` | — |
| `Max-Age` | 28 800 (8 horas) | La cookie no sobrevive a la sesión. |
| `Domain` | No se envía | Solo el host exacto. |

Reglas de `Secure` (D-04):

* Variable `SESION_COOKIE_SEGURA`, con `true` por defecto. Solo admite `true` o `false`; cualquier otro valor impide arrancar.
* `false` se acepta **solo** si `NODE_ENV=development`. Con cualquier otro valor de `NODE_ENV`, o sin él, `false` impide arrancar el servidor con un mensaje que nombra la variable, sin mostrar valores. Así, en producción `Secure` es obligatorio.
* `api/.env.example` documenta `NODE_ENV=development` y `SESION_COOKIE_SEGURA=false` para el desarrollo local por HTTP.
* Las pruebas reciben la configuración de la cookie inyectada en `createApp`, sin leer variables de entorno, y cubren ambos valores.

La cookie se lee con un parser propio y mínimo en `shared/` (sin `cookie-parser`): busca solo el nombre de la cookie de sesión y acepta únicamente valores base64url de 43 caracteres. Cualquier otro valor equivale a no tener sesión. El parser admite espacios y tabulaciones tras el punto y coma entre cookies. Rechaza esos caracteres antes de `=` o en los extremos del valor recibido, así como nombres de sesión repetidos o sin valor.

### CSRF: reglas exactas de validación de `Origin`

`SameSite=Strict` no alcanza por sí sola: los puertos no cuentan para «mismo sitio», así que otra aplicación servida en `http://localhost:<otro puerto>` es del mismo sitio y el navegador le enviaría la cookie. El middleware **`origenPermitido`** (nuevo, en `shared/middlewares/`) aplica estas reglas, en este orden:

1. **Métodos alcanzados.** Se evalúa toda petición cuyo método **no** sea `GET`, `HEAD` ni `OPTIONS`: `POST`, `PUT`, `PATCH`, `DELETE` y cualquier otro. Incluye las rutas públicas (`POST /api/pedidos`) y el inicio de sesión (`POST /api/auth/sesion`), para impedir también el CSRF de inicio de sesión.
2. **Lectura.** Se cuentan las apariciones de `Origin` en `req.rawHeaders`, sin distinguir mayúsculas en el nombre. **Si aparece más de una vez, se rechaza**, aunque los valores sean iguales. Con una sola aparición, se usa ese valor crudo. No se usan `Referer`, `Host`, `req.hostname`, `X-Forwarded-*` ni ningún valor derivado de configuración de proxy.
3. **Sin `Origin`.** Si el encabezado no está:
   * con `Sec-Fetch-Site` presente y valor distinto de `same-origin` o `none`, se rechaza;
   * en cualquier otro caso, se permite (D-11). Los navegadores actuales siempre envían `Origin` en estos métodos; su ausencia corresponde a clientes como curl o Supertest, que no adjuntan cookies ajenas de forma automática.
4. **Con `Origin`.** El valor debe ser **idéntico, carácter por carácter**, a uno de la lista de orígenes autorizados (regla 8). Por defecto:
   * `http://localhost:5173`
   * `http://127.0.0.1:5173`
5. **Sin normalización.** No se recortan espacios, no se pasa a minúsculas, no se quita una barra final y no se interpreta como URL. No hay comodines, prefijos, sufijos ni expresiones regulares. En consecuencia se rechazan, entre otros: `null`, cadena vacía, `http://localhost:5174`, `http://localhost`, `https://localhost:5173`, `http://localhost:5173/`, `http://LOCALHOST:5173`, `http://[::1]:5173`, `http://localhost:5173.ejemplo.test` y valores con varias entradas separadas por comas.
6. **Respuesta.** Si se rechaza, `403 ORIGIN_NOT_ALLOWED`, antes de leer el cuerpo y de consultar la sesión. No se registra el valor de `Origin`, solo el código.
7. **Posición.** Inmediatamente después de `hostPermitido`, antes de cualquier limitador, parser o router.
8. **Lista configurable.** La variable `ORIGENES_PERMITIDOS` define una lista explícita, separada por comas, de orígenes autorizados; admite `http` y `https`. Sin la variable, se usan los dos orígenes predeterminados. Al arrancar, cada entrada se valida y el servidor no arranca si alguna no cumple:
   * es exactamente la serialización de un origen: `new URL(entrada).origin === entrada` (esquema, host y puerto opcional; sin ruta, barra final, query, fragmento ni usuario);
   * el esquema es `http:` o `https:`;
   * no es `null`, `*` ni contiene comodines;
   * la lista no está vacía y no tiene repetidos.

   El mensaje de error nombra la variable y la posición de la entrada inválida, sin mostrar valores. `vite preview` (puerto 4173) no está en la lista predeterminada.

   Cambiar la lista predeterminada del código requiere autorización. Un origen configurado solo sirve si el `Host` de la petición también pasa `hostPermitido`, que hoy admite únicamente `localhost`, `127.0.0.1` y `[::1]`; ampliar esa lista sigue requiriendo autorización.

Defensas complementarias:

* `requireJson` en todas las rutas con cuerpo: un formulario HTML no puede enviar `application/json` sin un preflight CORS, y la API no responde a CORS.
* Las operaciones que modifican nunca usan `GET`.
* `DELETE /api/auth/sesion` no tiene cuerpo; depende de `origenPermitido` y de `SameSite`.

### Límites de peticiones por origen de conexión

Complementan el bloqueo por correo y protegen el `POST` público de pedidos.

**Identificación del origen de conexión.** Se usa `req.socket.remoteAddress`, normalizando `::ffff:a.b.c.d` a `a.b.c.d`. Nunca `X-Forwarded-For`, `X-Real-IP` ni `req.ip`, que dependen de `trust proxy`. Si la dirección no está disponible, se usa una clave común `desconocido`.

**Implementación.** Un limitador propio en memoria (`shared/`), sin dependencias:

* Ventana fija por clave: contador y momento de reinicio, con el reloj inyectado (`now`).
* **Tamaño acotado:** como máximo 10 000 claves por limitador (configurable con `LIMITE_*_CAPACIDAD`, de 1 a 10 000). Al llenarse, primero se borran las vencidas; si sigue lleno, se descarta la más antigua (orden de inserción del `Map`). Memoria máxima estimada: unos pocos MiB por limitador.
* **Limpieza de vencidos:** sin temporizadores (no quedan recursos abiertos en las pruebas ni al apagar). Una petición dispara un barrido de las entradas vencidas si pasó al menos un minuto desde el anterior, y siempre que el limitador está lleno. Una entrada vencida encontrada al consultar su clave se reinicia.
* Sin persistencia: se reinicia con el proceso. Es aceptable para un único proceso local.
* Al superar el límite: `429 TOO_MANY_REQUESTS` con `Retry-After` en segundos hasta el fin de la ventana, antes de leer el cuerpo.
* Los límites se inyectan desde `server.ts`, que crea una instancia independiente por ruta: la de pedidos se aplica a `POST /api/pedidos` desde RF1.4 y la de sesión queda creada y sin montar hasta `POST /api/auth/sesion` (RF1.5). `createApp` rechaza recibir la misma instancia para ambas. Las pruebas crean limitadores nuevos por aplicación con los valores predeterminados, o más pequeños con un reloj controlado.
* **Capacidad pequeña:** con menos claves que clientes activos, las claves nuevas expulsan a las más antiguas todavía vigentes, que vuelven a empezar de cero. Eso produce expulsiones frecuentes y reduce la efectividad del límite; por eso el predeterminado es el máximo, 10 000.

**Límites aprobados** (D-08 y D-15), configurables por variables de entorno. Al arrancar, cada variable se valida como entero decimal (sin signo, espacios, decimales, exponentes ni ceros a la izquierda) dentro de su rango; un valor vacío, no numérico o fuera de rango impide iniciar la API, para que una configuración no desactive la protección por accidente. El mensaje nombra la variable y el rango, no el valor.

| Variable | Rango | Predeterminado |
|---|---|---|
| `LIMITE_SESION_MAXIMO`, `LIMITE_PEDIDOS_MAXIMO` | 1 a 100 peticiones | 20 |
| `LIMITE_SESION_VENTANA_MINUTOS`, `LIMITE_PEDIDOS_VENTANA_MINUTOS` | 1 a 60 minutos | 15 |
| `LIMITE_SESION_CAPACIDAD`, `LIMITE_PEDIDOS_CAPACIDAD` | 1 a 10 000 claves | 10 000 |

Ventana fija: una clave vigente cubre `[inicio, inicio + ventana)`; en el instante exacto del fin la ventana ya se renueva. Una petición rechazada no extiende la ventana. `Retry-After` son los segundos hasta el fin, redondeados hacia arriba, con un mínimo de 1.


| Ruta | Límite por origen de conexión | Variables | Qué cuenta |
|---|---|---|---|
| `POST /api/auth/sesion` | 20 peticiones cada 15 minutos | `LIMITE_SESION_MAXIMO`, `LIMITE_SESION_VENTANA_MINUTOS`, `LIMITE_SESION_CAPACIDAD` | Toda petición que pasa `hostPermitido` y `origenPermitido`, con éxito o con error. |
| `POST /api/pedidos` | 20 peticiones cada 15 minutos | `LIMITE_PEDIDOS_MAXIMO`, `LIMITE_PEDIDOS_VENTANA_MINUTOS`, `LIMITE_PEDIDOS_CAPACIDAD` | Ídem. |

**No se confía en cabeceras de IP del cliente.** `X-Forwarded-For`, `X-Real-IP`, `Forwarded`, `CF-Connecting-IP` y similares se ignoran siempre: cualquier cliente puede enviarlas con el valor que quiera y saltear el límite. Express no se configura con `trust proxy`.

**Limitaciones detrás de proxies:**

* En local todas las peticiones llegan desde `127.0.0.1`, también las que pasan por el proxy de Vite: el límite actúa como un límite global y protege la disponibilidad, pero no distingue clientes.
* Detrás de un proxy inverso o un balanceador pasaría lo mismo con la dirección del proxy: un solo cliente abusivo agotaría el límite de todos, y el bloqueo por correo seguiría siendo el único control por cuenta.
* Usar la IP real del cliente exigiría configurar `trust proxy` con la lista exacta de proxies de confianza y leer solo la cabecera que ellos agregan. Eso queda fuera del MVP, que no tiene despliegue, y requiere autorización.
* Con varios procesos o instancias, cada uno tendría su propio contador en memoria; el límite efectivo se multiplicaría por la cantidad de instancias.
* Un atacante con muchas direcciones reparte las peticiones entre ellas; el límite no lo impide (riesgo residual de D-15).

### Fuerza bruta en el inicio de sesión

Tres controles combinados:

| Control | Alcance | Persistencia | Respuesta |
|---|---|---|---|
| Límite por origen de conexión (D-08) | 20 peticiones cada 15 minutos, configurable | Memoria acotada | `429 TOO_MANY_REQUESTS` |
| Bloqueo por correo (D-08, aprobada) | 5 fallos consecutivos bloquean ese correo 15 minutos; un inicio correcto reinicia el contador | Tabla `intentos_login`, también para correos inexistentes | `429 TOO_MANY_REQUESTS` sin evaluar la contraseña |
| Costo de scrypt | Unos 330 ms por intento (medido en local), con como máximo 2 simultáneos | — | `503 SERVICE_BUSY` si la cola está llena |

* Ambos `429` usan el mismo código y mensaje, para no revelar cuál de los dos límites se alcanzó.
* Limitación: conociendo un correo, se puede bloquear temporalmente a ese usuario. Aceptable para un MVP local y documentado.

### Reserva de intentos (RF1.5, aprobada)

Para que peticiones simultáneas no superen el máximo, cada intento se **reserva antes de verificar la contraseña**, en una sola sentencia atómica sobre `intentos_login` (`INSERT ... ON CONFLICT DO UPDATE`), sin conexiones ni transacciones abiertas durante scrypt:

* Como máximo 5 reservas por ciclo; con la 5.ª se fija el bloqueo provisional de 15 minutos y las siguientes responden `429` sin ejecutar scrypt.
* Con el bloqueo vencido (`ahora >= bloqueado_hasta`), la reserva empieza un ciclo nuevo: `fallidos = 1`, sin bloqueo y otro `ciclo`.
* Un fallo no escribe nada: ya quedó contado al reservar.
* Si la verificación no se ejecutó por `SERVICE_BUSY`, la reserva se **devuelve** solo dentro de su ciclo, sin dejar el contador negativo; si quedan menos de 5, se levanta el bloqueo provisional. La devolución y el bloqueo se actualizan en la misma sentencia. Un bloqueo respaldado por 5 fallos efectivos no se levanta. El flujo de la aplicación devuelve cada reserva como máximo una vez; no es una idempotencia persistente por reserva.
* Un éxito se completa en una transacción corta con la fila bloqueada (`SELECT ... FOR UPDATE`):
  * mismo ciclo: crea la sesión y reinicia contador y bloqueo con un ciclo nuevo;
  * otro ciclo sin bloqueo vigente: crea la sesión sin tocar el contador ni el ciclo nuevo;
  * otro ciclo con bloqueo vigente: `429`, sin sesión.

  Un error de persistencia revierte todo, sin reinicio parcial.
* Si el proceso se interrumpe entre la reserva y el resultado, la reserva queda contada. Por eso `fallidos` representa fallos efectivos más reservas pendientes o abandonadas, y el bloqueo puede activarse de forma provisional con 5 reservas antes de conocer todos los resultados.
* Correo inexistente, usuario inactivo, contraseña incorrecta y hash almacenado inválido cuentan como fallo y responden `401 INVALID_CREDENTIALS`.
* Al completar un éxito, la transacción vuelve a leer el usuario (`FOR SHARE`): si se eliminó, se desactivó o cambió su correo o contraseña durante scrypt, responde `401 INVALID_CREDENTIALS` sin crear sesión, sin reiniciar el contador, sin descartar la sesión de la cookie previa y sin cookie. La cooperativa inactiva no lo impide (D-02).
* Una devolución con el bloqueo ya vencido (`ahora >= bloqueado_hasta`) no toca la fila: la reserva siguiente empieza el ciclo nuevo.

### Fijación de sesión

* Cada inicio de sesión crea un token nuevo; el servidor nunca acepta un token elegido por el cliente.
* Si la petición de inicio de sesión ya trae una cookie de sesión válida, esa sesión se borra en la misma transacción que crea la nueva, solo si el inicio de sesión es correcto.
* El token no viaja en la URL, el cuerpo ni los registros.

### Middleware y autorización

* `cargarSesion` (por ruta; en RF1.5, solo en `GET`, `HEAD` y `DELETE /api/auth/sesion`, decisión de RF1.5): si hay cookie, busca la sesión por hash y deja `{ usuarioId, cooperativaId }` en `res.locals`. Sin cookie o con una inválida, no hay sesión; no responde.
* `requireSesion` (por ruta privada): sin sesión, `401 AUTHENTICATION_REQUIRED`.
* Una función `obtenerSesion(res)` devuelve la sesión tipada, sin aumentar los tipos de Express.
* Autorización por **propiedad**: los controllers pasan `cooperativaId` de la sesión al service; los repositorios filtran con `AND cooperativa_id = $n` en la misma consulta. Un recurso de otra cooperativa se trata igual que uno inexistente (`404`).
* El `cooperativaId` nunca se acepta en el cuerpo de las rutas privadas: los schemas estrictos rechazan esa clave con `400`.

Orden en `createApp`:

1. `hostPermitido` (sin cambios, sigue primero).
2. `origenPermitido`.
3. Routers públicos y privados. En `POST /api/auth/sesion` y `POST /api/pedidos`, el limitador por origen de conexión va primero en la ruta. `cargarSesion` no es global: va en cada ruta que lo necesita. En cada ruta privada, `requireSesion` va antes de `requireJson` y del parser.
5. `notFound` y `errorHandler`.

Precedencia resultante:

`421` → `403 ORIGIN_NOT_ALLOWED` → `429` por origen de conexión → `401 AUTHENTICATION_REQUIRED` (rutas privadas) → `415` → `413` y `400 INVALID_JSON` → `400 VALIDATION_ERROR` → `429` por correo bloqueado → `503 SERVICE_BUSY` → `401 INVALID_CREDENTIALS` → `404` (inexistente o ajeno) → `409` y `422`.

### Integración con React y Vite

* `vite.config.ts` agrega un proxy de `/api` hacia `http://127.0.0.1:<PORT>` sin `changeOrigin`: el `Host` sigue siendo `localhost:5173`, que `hostPermitido` ya admite, y el navegador ve un único origen.
* El proxy reenvía `Origin` sin cambios, así que `origenPermitido` ve `http://localhost:5173`.
* `fetch` con `credentials: 'same-origin'` (el valor predeterminado). No se guarda ningún token en `localStorage` ni `sessionStorage`.
* Al iniciar, la web consulta `GET /api/auth/sesion` para saber si hay sesión. Un `401` en cualquier llamada privada lleva a la pantalla de inicio de sesión.
* La API no habilita CORS.
* Dependencias de la web (D-16, aprobada con condición): React Router, Testing Library y Playwright se incorporan en la etapa de frontend, cada una en su propio commit `build(web)` y después de una revisión previa (sección 7).

## 4. Modelo de datos propuesto

### Tablas nuevas

**`usuarios`**

| Columna | Tipo | Restricciones |
|---|---|---|
| `id` | `uuid` | Clave primaria; la genera la aplicación |
| `cooperativa_id` | `uuid` | `NOT NULL`, clave foránea a `cooperativas`, `ON DELETE RESTRICT` |
| `correo` | `text` | `NOT NULL`, único, guardado en minúsculas, `CHECK` de 3 a 254 caracteres |
| `clave_hash` | `text` | `NOT NULL` |
| `activo` | `boolean` | `NOT NULL DEFAULT true` |
| `creado_en`, `actualizado_en` | `timestamptz` | `NOT NULL` |

Índice: `usuarios_cooperativa_id_idx`.

**`sesiones`**

| Columna | Tipo | Restricciones |
|---|---|---|
| `id` | `uuid` | Clave primaria |
| `usuario_id` | `uuid` | `NOT NULL`, clave foránea a `usuarios`, `ON DELETE CASCADE` |
| `token_hash` | `bytea` | `NOT NULL`, único, `CHECK (octet_length(token_hash) = 32)` |
| `creada_en` | `timestamptz` | `NOT NULL` |
| `expira_en` | `timestamptz` | `NOT NULL`, `CHECK (expira_en > creada_en)` |

Índice: `sesiones_usuario_id_idx`.

**`intentos_login`**

| Columna | Tipo | Restricciones |
|---|---|---|
| `correo` | `text` | Clave primaria, guardado en minúsculas, `CHECK` de 3 a 254 caracteres |
| `fallidos` | `integer` | `NOT NULL DEFAULT 0`, `CHECK (fallidos >= 0)` |
| `bloqueado_hasta` | `timestamptz` | Nulo si no está bloqueado |
| `ciclo` | `uuid` | `NOT NULL`; identifica el ciclo de intentos (migración `1796860800003`, RF1.5) |
| `actualizado_en` | `timestamptz` | `NOT NULL` |

`fallidos` cuenta los fallos efectivos más las reservas pendientes o abandonadas del ciclo (ver «Reserva de intentos» en la sección 3).

Los límites por origen de conexión no tienen tabla: viven en memoria.

### Relaciones

```mermaid
erDiagram
  COOPERATIVA ||--o{ USUARIO : tiene
  USUARIO ||--o{ SESION : abre
  COOPERATIVA ||--o{ PRODUCTO : ofrece
  COOPERATIVA ||--o{ PEDIDO : recibe
```

`intentos_login` no tiene claves foráneas: registra también correos inexistentes. Su correo cumple las mismas restricciones que en `usuarios` (minúsculas y de 3 a 254 caracteres) como defensa en profundidad: la API valida el correo antes de escribirlo, y la base rechaza igual cualquier valor fuera de rango si esa validación fallara (decisión del 2026-12-14, durante la revisión de RF1.1).

### Tablas existentes

* `productos`: columna nueva **`version integer NOT NULL DEFAULT 1`**, con `CHECK (version >= 1)`, para el control de concurrencia optimista (sección 5). Las filas existentes quedan con versión 1.
* Sin cambios de esquema en `cooperativas`, `pedidos` ni `lineas_pedido`.
* Índice nuevo para el listado: `pedidos (cooperativa_id, estado, creado_en DESC, id)`. Reemplaza a `pedidos_cooperativa_id_idx` o se suma a él (se decide al medir el plan de consulta).

### Migraciones

| Archivo | Contenido | Down | Etapa |
|---|---|---|---|
| `1796860800002_usuarios_sesiones.sql` | `usuarios`, `sesiones` e `intentos_login` | Borra las tres tablas | RF1 |
| `1796860800003_intentos_login_ciclo.sql` | Columna `ciclo` (`uuid NOT NULL`) en `intentos_login`; las filas existentes reciben `gen_random_uuid()` | Borra la columna | RF1 |
| `1796860800004_pedidos_listado.sql` | Índice del listado de pedidos | Borra el índice | RF4 |
| `1796860800005_productos_version.sql` | Columna `version` en `productos` | Borra la columna | RF2 |

`gen_random_uuid()` sin extensiones requiere PostgreSQL 13 o posterior. Se probó en local con PostgreSQL 16.16; el CI usa PostgreSQL 18 y todavía no ejecutó este cambio. No se afirma compatibilidad con otras versiones.

El seed agrega, solo en desarrollo, un usuario por cooperativa con correos ficticios (`altiplano@example.test`, `valleverde@example.test`) y la contraseña de `SEED_USUARIOS_CLAVE` (D-10). Usa `INSERT ... ON CONFLICT (correo) DO NOTHING`: al repetirlo **no sobrescribe** la contraseña ni ningún otro dato de un usuario existente, aunque la variable cambie. Sin la variable, no crea usuarios y lo informa sin mostrar valores. La contraseña de la variable debe cumplir D-09 (12 a 128 caracteres); si no, el seed falla sin mostrarla.

## 5. Contrato de endpoints

Formato sin cambios: éxito `{ data }` y error `{ code, message, details? }`. Todos los endpoints siguen detrás de `hostPermitido`, y los que modifican, detrás de `origenPermitido`.

### Autenticación

| Método y ruta | Acceso | Cuerpo | Éxito | Errores |
|---|---|---|---|---|
| `POST /api/auth/sesion` | Público, con límite por origen de conexión | `{ correo, clave }` | `201` con `{ data: { usuario: { id, correo }, cooperativa: { id, nombre } } }` y `Set-Cookie` | `400`, `401 INVALID_CREDENTIALS`, `403`, `415`, `429 TOO_MANY_REQUESTS`, `503 SERVICE_BUSY` |
| `GET /api/auth/sesion` | Sesión | — | `200` con el mismo `data` | `401 AUTHENTICATION_REQUIRED` |
| `DELETE /api/auth/sesion` | Sesión | — | `204` y cookie vencida | `401`, `403` |

* `INVALID_CREDENTIALS` es igual para un correo inexistente, una contraseña incorrecta y un usuario inactivo.
* El recurso `sesion` evita verbos en la ruta (`login` o `logout`) y sigue el estilo actual (D-12).

### Públicos

| Método y ruta | Cambio | Detalle |
|---|---|---|
| `GET /api/productos` | Sin cambios | Sigue mostrando solo productos activos de cooperativas activas, con `disponible` y sin la cantidad de stock ni la versión. |
| `GET /api/cooperativas` | Nuevo | Cooperativas activas: `id` y `nombre`, ordenadas por nombre. Lo necesita la web para el filtro del catálogo y el carrito. |
| `POST /api/pedidos` | Agrega `403` y `429` | Sigue siendo público, con límite por origen de conexión (`429 TOO_MANY_REQUESTS`) y validación de `Origin` (`403`). El `cooperativaId` del cuerpo es el de la cooperativa a la que se compra, no el del usuario. El cuerpo y la respuesta `201` no cambian. |

### Privados (requieren sesión)

| Método y ruta | Cambio | Detalle | Errores principales |
|---|---|---|---|
| `GET /api/pedidos` | Nuevo | Pedidos de la cooperativa de la sesión. Query: `estado` (opcional, uno de los cuatro), `limite` (1–100, por defecto 20) y `desplazamiento`. Orden: `creadoEn` descendente y `id`. Respuesta: `data` con resúmenes (`id`, `estado`, `totalCentavos`, `moneda`, `cantidadLineas`, `creadoEn`, `actualizadoEn`) y `paginacion` como en el catálogo. Sin datos del comprador. | `400`, `401` |
| `GET /api/pedidos/:id` | Pasa a ser privado | Solo pedidos de la propia cooperativa. Representación actual más `comprador: { nombre, contacto }` (D-05). | `400`, `401`, `404` |
| `PATCH /api/pedidos/:id/estado` | Pasa a ser privado | Mismas transiciones (R9) y reposición de stock al cancelar. Respuesta sin datos del comprador. | `400`, `401`, `403`, `404`, `409`, `415` |
| `GET /api/cooperativa/productos` | Nuevo | Productos propios, incluidos los inactivos, con `stock`, `activo` y `version`. Paginado. Disponible también con la cooperativa inactiva (D-02). | `400`, `401` |
| `POST /api/cooperativa/productos` | Nuevo | `{ nombre, precioCentavos, descuentoPb?, stock, activo? }`. La cooperativa sale de la sesión. Responde con `version: 1`. | `400`, `401`, `403`, `409 PRODUCT_NAME_CONFLICT`, `415`, `422 COOPERATIVE_UNAVAILABLE` |
| `PATCH /api/cooperativa/productos/:id` | Nuevo | `{ version, nombre?, precioCentavos?, descuentoPb?, stock?, activo? }`: `version` obligatoria y al menos otro campo. `activo: false` desactiva sin borrar (R11). Los pedidos existentes no cambian (R3). Responde con la versión nueva. | `400`, `401`, `403`, `404 PRODUCT_NOT_FOUND`, `409 PRODUCT_VERSION_CONFLICT`, `409 PRODUCT_NAME_CONFLICT`, `415`, `422 COOPERATIVE_UNAVAILABLE` |

* Las rutas de gestión van bajo `/api/cooperativa/` para separar el catálogo público de la administración de la cooperativa autenticada (D-12).

### Edición del stock con control de concurrencia optimista (D-13, aprobada)

El stock se edita como **valor absoluto** (máximo 1 000 000 000, para que la reposición al cancelar no pueda superar el `CHECK` de la base; ese caso hoy responde `500`, ver «Limitaciones» en `docs/implementacion-pedidos.md`). Un valor absoluto sin control sobrescribiría cambios ajenos: si la cooperativa ve stock 10, se vende 1 y luego guarda 15 pensando en sumar 5, el stock vendido reaparece. Para evitarlo:

1. **Versión por producto.** `productos.version` se incrementa en **toda** modificación de la fila: la edición por la cooperativa y también el descuento de stock al crear un pedido y la reposición al cancelarlo. Los dos `UPDATE productos` existentes en `pedidos.postgres.repository.ts` agregan `version = producto.version + 1`, sin cambiar ninguna regla de negocio.
2. **Lectura.** `GET`, `POST` y `PATCH` de `/api/cooperativa/productos` devuelven `version`. El catálogo público no la expone.
3. **Escritura condicionada.** `PATCH` exige la `version` que el cliente leyó. En una transacción:
   1. `SELECT version FROM productos WHERE id = $1 AND cooperativa_id = $2 FOR UPDATE`.
   2. Sin fila: `404 PRODUCT_NOT_FOUND` (inexistente o de otra cooperativa).
   3. Versión distinta: `409 PRODUCT_VERSION_CONFLICT`, sin modificar nada.
   4. Versión igual: `UPDATE ... SET ..., version = version + 1, actualizado_en = $n` y devuelve la representación nueva. Un nombre repetido responde `409 PRODUCT_NAME_CONFLICT`.
4. **La versión se exige en todo `PATCH`**, no solo al cambiar el stock: así tampoco se pisan cambios de precio, nombre o estado.
5. **Web.** Ante `409 PRODUCT_VERSION_CONFLICT`, muestra el mensaje, vuelve a cargar el producto y pide confirmar los cambios sobre los valores actuales.
6. **Pedidos concurrentes.** La creación de pedidos sigue descontando con `stock >= cantidad` en la misma sentencia (sin cambios); la versión no interviene en esa condición.

Se descartó usar `actualizado_en` como versión (dos escrituras en el mismo instante tendrían el mismo valor, y el reloj es inyectable) y los encabezados `ETag`/`If-Match` (más complejos para el cliente y sin otro uso en la API).

### Códigos de error nuevos

| Código | Estado | Mensaje propuesto |
|---|---|---|
| `AUTHENTICATION_REQUIRED` | `401` | «Se requiere iniciar sesión.» |
| `INVALID_CREDENTIALS` | `401` | «El correo o la contraseña no son correctos.» |
| `ORIGIN_NOT_ALLOWED` | `403` | «El origen de la petición no está permitido.» |
| `PRODUCT_NOT_FOUND` | `404` | «No existe un producto con ese identificador.» |
| `PRODUCT_NAME_CONFLICT` | `409` | «La cooperativa ya tiene un producto con ese nombre.» |
| `PRODUCT_VERSION_CONFLICT` | `409` | «El producto cambió desde la última consulta. Volvé a cargarlo.» |
| `TOO_MANY_REQUESTS` | `429` | «Demasiadas solicitudes. Probá de nuevo más tarde.» Con `Retry-After`. Reemplaza al `TOO_MANY_ATTEMPTS` de la versión anterior. |
| `SERVICE_BUSY` | `503` | «El servicio está ocupado. Probá de nuevo en unos segundos.» Con `Retry-After`. |

Se mantienen los 15 códigos existentes. El catálogo pasaría de 15 a 23 códigos.

### Compatibilidad con el contrato actual

* **Cambio incompatible**: `GET /api/pedidos/:id` y `PATCH /api/pedidos/:id/estado` pasan de públicos a privados. `GET /api/pedidos` deja de responder `404 ROUTE_NOT_FOUND`.
    * Commits con `!` y pie `BREAKING CHANGE:` y entradas en `[Unreleased]` de `CHANGELOG.md`.
* **Versión `0.2.0` al finalizar el MVP** (D-14, aprobada): durante el desarrollo los cambios se acumulan en `[Unreleased]`; al cerrar el MVP se prepara un único cambio de versión `0.1.0` → `0.2.0` en la raíz, `web/`, `api/` y `info.version` de `docs/openapi.yaml`, y se pasa `[Unreleased]` a `[0.2.0]` con fecha. Ejecutar `npm version`, crear el tag y publicar siguen requiriendo autorización explícita en ese momento.
* Compatibles: `GET /api/productos` no cambia; los demás endpoints son nuevos. `POST /api/pedidos` agrega las respuestas de error `403` y `429` sin cambiar el cuerpo ni la respuesta `201`: un cliente sin `Origin` o con un origen permitido, dentro del límite, funciona igual que antes.
* `docs/modulo2/api-pedidos.md` no se modifica. Los cambios se registran en `docs/implementacion-pedidos.md`, como los anteriores.
* `docs/openapi.yaml`: `securitySchemes` de tipo `apiKey` en cookie, `security` por operación, las nuevas respuestas y endpoints, `Retry-After` en `429` y `503`, y `info.description` actualizada (ya no «sin autenticación»).
* Las pruebas existentes que llaman a `GET` o `PATCH` de pedidos sin sesión se adaptan para autenticarse. Las reglas que verifican no cambian.

## 6. Estrategia de seguridad

| Riesgo | Control |
|---|---|
| Acceso a recursos de otra cooperativa | Filtro por `cooperativa_id` de la sesión en la misma consulta SQL; `404` igual que inexistente; `cooperativaId` rechazado en los cuerpos privados. |
| Enumeración de usuarios | Mismo `401` y mismo trabajo de hash para un correo inexistente; bloqueo también para correos inexistentes; mismo `429` para ambos límites. |
| Robo de sesión desde JavaScript | Cookie `HttpOnly`; sin tokens en el almacenamiento del navegador. |
| Lectura de la tabla de sesiones | Solo se guardan hashes SHA-256 de tokens de 256 bits. |
| Lectura de la tabla de usuarios | scrypt con `N = 2^17`, `r = 8`, `p = 1` y sal única. |
| CSRF | `origenPermitido` con comparación exacta, `SameSite=Strict`, `requireJson` y sin `GET` que modifique. |
| Fuerza bruta | Límite por origen de conexión, bloqueo por correo (5 fallos, 15 minutos) y costo de scrypt. |
| Agotamiento de memoria por scrypt | Como máximo 2 operaciones simultáneas y cola de 8; `503` al superarla. |
| Fijación de sesión | Token nuevo en cada inicio; se descarta la sesión previa. |
| DNS rebinding | `hostPermitido` sin cambios. |
| Datos personales | Sin logs; solo para la cooperativa dueña en el detalle (D-05). |
| Sobrescritura del stock | Control de concurrencia optimista con `productos.version` (D-13). |
| Abuso del `POST /api/pedidos` público | Límite básico por origen de conexión (D-15). **Riesgo residual aceptado**: en local el límite es global, y un atacante con muchas direcciones podría reservar stock; la cooperativa puede cancelar los pedidos y reponerlo. |
| Secretos | Sin claves de firma; contraseñas del seed por variable de entorno; ninguna credencial versionada. |

Reglas para `AGENTS.md`, a agregar al implementar:

* Toda ruta privada lleva `requireSesion` y obtiene la cooperativa de la sesión, nunca de la petición.
* Toda consulta a recursos de una cooperativa filtra por `cooperativa_id` en SQL.
* Toda ruta que modifica queda detrás de `origenPermitido`; cambiar su lista predeterminada requiere autorización.
* Para identificar el origen de conexión, usar solo `req.socket.remoteAddress`, nunca `X-Forwarded-For`, otras cabeceras de IP ni `req.ip`; no configurar `trust proxy` sin autorización.
* Las estructuras en memoria de los limitadores tienen tamaño máximo y limpian sus entradas vencidas.
* `SESION_COOKIE_SEGURA=false` solo con `NODE_ENV=development`.
* Toda modificación de una fila de `productos` incrementa `version`.
* No registrar tokens, cookies, contraseñas, hashes, correos ni el valor de `Origin`.
* Toda ruta privada nueva agrega casos de acceso cruzado entre dos cooperativas.

## 7. Plan de pruebas

### Unitarias (`tests/unit/`)

* Hash de contraseñas: verifica la correcta, rechaza la incorrecta, rechaza formatos alterados y parámetros fuera de la lista permitida; dos hashes de la misma contraseña difieren; una prueba con los parámetros reales comprueba que `maxmem` alcanza.
* Limitador de scrypt: nunca más de 2 operaciones simultáneas; con la cola llena, rechaza sin calcular.
* Limitador por origen de conexión: cuenta por clave, reinicia al vencer la ventana, calcula `Retry-After`, normaliza `::ffff:`, respeta el máximo de claves (borra vencidas y luego la más antigua) y barre las vencidas como máximo una vez por minuto.
* Tokens: longitud y alfabeto; el hash es de 32 bytes.
* Parser de cookies: cookie ausente, repetida, mal formada, con otro nombre o con un valor de longitud incorrecta.
* Schemas de autenticación, de productos (incluida `version` obligatoria en `PATCH`) y del listado de pedidos: límites, claves desconocidas (incluido `cooperativaId`), tipos y valores repetidos en la query.
* Services: el de pedidos recibe la cooperativa y trata un pedido ajeno como inexistente; el de productos aplica los límites de stock y precio; el bloqueo por intentos usa el reloj inyectado.

### HTTP (`tests/http/`, sin PostgreSQL)

* Cada ruta privada sin cookie responde `401`, con una cookie inválida también `401`.
* Precedencia: `421` antes que `403`, `403` antes que `429`, `429` antes que `401`, `401` antes que `415` y que `400`.
* `Set-Cookie` con `HttpOnly`, `SameSite=Strict`, `Path=/`, `Max-Age=28800` y `Secure` según la configuración.
* `429` y `503` con `Retry-After`.

### Seguridad (`tests/security/`)

* `origenPermitido`: los orígenes permitidos pasan (incluido uno `https` configurado); se rechazan todos los valores de la regla 5 y un `Origin` duplicado, con valores iguales o distintos; sin `Origin` pasa salvo con `Sec-Fetch-Site: cross-site` o `same-site`; `GET`, `HEAD` y `OPTIONS` no se evalúan; un método no estándar sí.
* Configuración: `ORIGENES_PERMITIDOS` con entradas inválidas (ruta, barra final, `*`, `null`, esquema distinto, vacía, repetida) impide arrancar; `SESION_COOKIE_SEGURA=false` sin `NODE_ENV=development` impide arrancar; límites no enteros o no positivos impiden arrancar. Los mensajes no muestran valores.
* `X-Forwarded-For`, `X-Real-IP` y `Forwarded` no cambian la clave del limitador.
* Respuestas y registros sin token, contraseña, hash, `Origin` ni datos del comprador.
* `INVALID_CREDENTIALS` idéntico para un correo inexistente y una contraseña incorrecta; `429` idéntico para ambos límites.

### Integración con dos cooperativas (`tests/integration/`, PostgreSQL)

Datos: cooperativas A y B, un usuario de cada una, productos y pedidos de ambas.

| Caso | Esperado |
|---|---|
| A lista sus pedidos | Solo los de A, con filtro por estado y paginación, sin datos del comprador |
| A consulta un pedido propio | Incluye `comprador` |
| A consulta un pedido de B | `404 ORDER_NOT_FOUND`, sin datos del comprador |
| A cambia el estado de un pedido de B | `404`, y el pedido y el stock de B no cambian |
| A edita o desactiva un producto de B | `404 PRODUCT_NOT_FOUND`, y el producto de B no cambia |
| A crea un producto con `cooperativaId` de B en el cuerpo | `400` por clave desconocida |
| A lista sus productos | Solo los de A, incluidos los inactivos, con `version` |
| Producto desactivado por A | Desaparece del catálogo público; los pedidos que lo contienen no cambian |
| A con la cooperativa inactiva | Inicia sesión, lista y gestiona sus pedidos y lista sus productos; crear o editar un producto responde `422 COOPERATIVE_UNAVAILABLE` sin cambios |
| Seed repetido con otra `SEED_USUARIOS_CLAVE` | La contraseña existente no cambia |
| A edita el stock con la versión vigente | `200`, stock nuevo y versión incrementada |
| Se crea un pedido entre la lectura y la edición | `409 PRODUCT_VERSION_CONFLICT`; el stock queda el que dejó el pedido |
| Dos ediciones simultáneas con la misma versión | Una `200` y otra `409` |
| Cancelación de un pedido | Repone el stock e incrementa la versión del producto |
| Edición de stock concurrente con la creación de un pedido | El stock nunca es negativo |
| Sesión cerrada, vencida o de un usuario desactivado | `401` |
| Inicio de sesión con una cookie previa válida | La sesión anterior deja de servir |
| 5 fallos y un sexto intento | `429` con `Retry-After`; después del bloqueo vuelve a evaluar |
| Límite por origen de conexión en el inicio de sesión y en `POST /api/pedidos` (con límites pequeños inyectados) | `429` al superarlo; no se crea el pedido ni se descuenta stock |

### Contrato

`openapi.integration.test.ts` agrega un caso por cada estado documentado de los endpoints nuevos y modificados.

### Recorridos funcionales

* API (Supertest): anónimo consulta el catálogo y crea un pedido → la cooperativa inicia sesión, lo lista, ve los datos del comprador, lo confirma y lo entrega; otro recorrido cancela y verifica la reposición del stock.
* Web (D-16, aprobada con condición):
    * Vitest para la lógica pura (carrito, una cooperativa por carrito, vista previa del total, cliente HTTP con `fetch` simulado).
    * Testing Library con un entorno DOM para los componentes (formularios, validaciones, mensajes de error, conflicto de versión).
    * Playwright para los recorridos de extremo a extremo en el navegador, en 360 px y en escritorio, con la API y la base de pruebas.
    * React Router para la navegación entre catálogo, carrito, inicio de sesión, pedidos y productos.
    * **Revisión previa a instalar cada una**: versión estable compatible con React 19, Vite 8 y TypeScript 7; licencia; mantenimiento; `npm audit` sin vulnerabilidades; tamaño de la instalación; y, para Playwright, la descarga de navegadores y el impacto en el tiempo del CI. Se instalan en commits `build(web)` separados, con autorización.
* Verificación manual registrada, en 360 px y en escritorio, de cada RF.

## 8. Decisiones

Todas cerradas el 2026-12-14 por el usuario. Las aprobadas en la ronda anterior se mantienen.

| Id | Decisión | Estado | Resolución | Justificación |
|---|---|---|---|---|
| D-01 | Usuarios por cooperativa | **Aprobada** | Varios usuarios por cooperativa; cada usuario pertenece a una sola. | No cuesta más que uno solo y evita compartir contraseñas dentro de una cooperativa. |
| D-02 | Cooperativa inactiva | **Aprobada** | Sus usuarios inician sesión y gestionan pedidos existentes; no recibe pedidos nuevos ni modifica su catálogo mientras esté inactiva (`422 COOPERATIVE_UNAVAILABLE`); puede leer sus productos. | Dejar de vender no debe impedir entregar o cancelar lo ya vendido, pero tampoco preparar ventas mientras está inactiva. |
| D-03 | Sesiones | **Aprobada** | Opacas, persistidas en PostgreSQL, 8 horas absolutas, sin renovación deslizante y sin JWT. | Cierre de sesión inmediato, sin secretos de firma ni dependencias. |
| D-04 | Atributo `Secure` | **Aprobada** | Obligatorio; `SESION_COOKIE_SEGURA=false` solo con `NODE_ENV=development`, si no el servidor no arranca. | El desarrollo local usa HTTP; cualquier otro entorno no puede desactivarlo por error. |
| D-05 | Datos del comprador | **Aprobada** | Solo la cooperativa propietaria, solo en `GET /api/pedidos/:id`. | La cooperativa necesita contactar al comprador; el resto de los endpoints y los registros siguen sin datos personales. |
| D-06 | Seguimiento por el comprador | **Aprobada** | Sin seguimiento posterior; se mantiene el `Location`. | Sin cuenta de comprador, cualquier seguimiento sería un secreto adicional que proteger. |
| D-07 | Usuario de cooperativa que compra | **Aprobada** | Puede comprar como comprador anónimo; la sesión no se asocia al pedido. | No mezcla los roles de vendedor y comprador. |
| D-08 | Fuerza bruta en el inicio de sesión | **Aprobada** | Bloqueo por correo (5 fallos, 15 minutos) más 20 peticiones de inicio de sesión cada 15 minutos por IP, configurable. | Uno frena el ataque a una cuenta; el otro, el recorrido de muchas cuentas desde un cliente. |
| D-09 | Contraseñas y scrypt | **Aprobada, con verificación** | 12 a 128 caracteres; scrypt `N = 2^17`, `r = 8`, `p = 1`, `maxmem` de 129 MiB, 2 operaciones simultáneas y cola de 8. Se verifica con una prueba en local y en el CI. | Parámetros medidos en local (unos 330 ms y 128 MiB por hash); falta la evidencia del CI. |
| D-10 | Contraseñas del seed | **Aprobada** | `SEED_USUARIOS_CLAVE`, solo en desarrollo; el seed no sobrescribe contraseñas existentes. | Ninguna credencial en el repositorio; repetir el seed no altera cuentas. |
| D-11 | Validación de `Origin` | **Aprobada** | Reglas de la sección 3: comparación exacta, rechazo de `Origin` duplicado y lista explícita configurable con `ORIGENES_PERMITIDOS` (`http` y `https`), validada al arrancar. | `SameSite` no distingue puertos; la comparación exacta y la validación de la lista evitan coincidencias parciales y errores de configuración. |
| D-12 | Nombres de rutas | **Aprobada** | `/api/auth/sesion` y `/api/cooperativa/...`. | Recursos en lugar de verbos; separa lo público de lo privado. |
| D-13 | Edición del stock | **Aprobada** | Valor absoluto (máximo 1 000 000 000) con `productos.version` obligatoria en todo `PATCH`. | Impide sobrescribir ventas o ediciones ocurridas entre la lectura y la escritura. |
| D-14 | Versión | **Aprobada** | Preparar `0.2.0` al finalizar el MVP; el comando, el tag y la publicación requieren autorización en ese momento. | Hay cambios incompatibles del contrato y el proyecto está en `0.x`. |
| D-15 | Abuso del `POST` público | **Aprobada** | 20 creaciones de pedidos cada 15 minutos por IP, configurable; riesgo residual aceptado. | Reduce el agotamiento de stock sin exigir registro al comprador. |
| D-16 | Dependencias de la web | **Aprobada con condición** | React Router, Testing Library y Playwright en la etapa de frontend; la revisión previa sigue siendo condición para instalar cada una. | Controla versiones, licencias, vulnerabilidades y el costo en el CI antes de agregarlas. |
| D-17 | Listado de pedidos | **Aprobada** | Resúmenes sin líneas ni datos personales del comprador. | Respuestas livianas y datos personales solo en el detalle. |

Condiciones abiertas, que no reabren decisiones: la evidencia de D-09 en el CI y la revisión previa de D-16.

## 9. Orden de implementación de RF1

Cada paso es un commit pequeño, con sus pruebas, y se detiene para revisión. Las decisiones que necesita están aprobadas; cada paso requiere autorización explícita para implementarse.

| Paso | Commit propuesto | Contenido | Pruebas |
|---|---|---|---|
| 1 | `feat(api): add users, sessions and login attempts tables` | Solo la migración `1796860800002` y la limpieza de las tablas nuevas en `testDatabase.ts`. | Integración: restricciones de las tres tablas y reversión de la migración. |
| 2 | `feat(security): add password hashing and session tokens` | scrypt con los parámetros de D-09, limitador de concurrencia, tokens, hash SHA-256 y parser de cookies. | Unitarias, incluida la de parámetros reales. |
| 3 | `feat(security): reject requests from unknown origins` | `origenPermitido` con las reglas de D-11, `ORIGENES_PERMITIDOS` validada al arrancar, registrado después de `hostPermitido`. | Seguridad y HTTP: todas las reglas y la precedencia `421` → `403`. |
| 4 | `feat(security): add per-connection rate limiter` | Limitador en memoria acotado y con limpieza de vencidos, por `req.socket.remoteAddress`, `TOO_MANY_REQUESTS` y `Retry-After`. Todavía sin rutas que lo usen. | Unitarias y de seguridad. |
| 5 | `feat(auth): implement cooperative user authentication` | Migración `1796860800003` (ciclo de intentos), `POST`, `GET` y `DELETE /api/auth/sesion`, `cargarSesion`, `requireSesion`, cookie según D-04, bloqueo por correo, límite por origen configurable, `SERVICE_BUSY` con `Retry-After: 1`, usuarios del seed con `SEED_USUARIOS_CLAVE`, una única instancia del limitador de scrypt, OpenAPI, `.env.example`, README y `CHANGELOG.md`. | Unitarias, HTTP, seguridad, integración (incluido el seed sin variable y repetido sin sobrescribir) y contrato. |

Después de RF1, la etapa de RF4 y RF5 protege los endpoints de pedidos (cambio incompatible), agrega los datos del comprador al detalle y aplica el límite por origen a `POST /api/pedidos`.

## 10. Historial de cambios del diseño

### 2026-12-14: ajustes solicitados por el usuario

| Tema | Antes | Ahora |
|---|---|---|
| scrypt | `N = 2^15`, `maxmem` de 64 MiB sin verificar, sin límite de concurrencia | `N = 2^17`, `maxmem` de 129 MiB verificado con un script, como máximo 2 operaciones simultáneas y cola de 8 con `503 SERVICE_BUSY` |
| Fuerza bruta | Solo bloqueo por correo; se descartaba limitar por IP | Bloqueo por correo más límite por origen de conexión en memoria |
| CSRF | Lista de orígenes y permitir peticiones sin `Origin` | Reglas exactas: métodos, lectura, ausencia, comparación exacta, rechazos, respuesta, posición y lista |
| Stock | Valor absoluto, con control optimista como alternativa | Valor absoluto con `productos.version` obligatoria en todo `PATCH` y `409 PRODUCT_VERSION_CONFLICT` |
| `POST /api/pedidos` | Riesgo de abuso aceptado sin mitigación | Límite básico por origen de conexión; riesgo residual aceptado |
| Datos del comprador | Propuesta (D-05) | Aprobado: solo la cooperativa propietaria, en el detalle |
| Seguimiento del comprador | Propuesta (D-06) | Aprobado: sin seguimiento |
| Sesiones | Propuesta (D-03) | Aprobado: PostgreSQL, 8 horas, sin JWT |
| Dependencias web | Sin dependencias nuevas | React Router, Testing Library y Playwright, previa revisión |
| Versión | `0.2.0` al publicar el cambio incompatible | `0.2.0` al finalizar el MVP |
| Códigos de error | 21 (con `TOO_MANY_ATTEMPTS`) | 23: `TOO_MANY_REQUESTS` reemplaza a `TOO_MANY_ATTEMPTS`; nuevos `SERVICE_BUSY` y `PRODUCT_VERSION_CONFLICT` |
| Migraciones | 2 | 3: se agrega `1796860800004_productos_version.sql` |

### 2026-12-14: cierre de decisiones

| Tema | Cambio |
|---|---|
| D-01, D-07, D-12, D-17 | Aprobadas como estaban recomendadas. |
| D-02 | Aprobada y precisada: la cooperativa inactiva tampoco modifica su catálogo (`422 COOPERATIVE_UNAVAILABLE`). |
| D-04 | `Secure` obligatorio; desactivable solo con `NODE_ENV=development`. |
| D-08 y D-15 | 20 peticiones cada 15 minutos por IP, configurables por variables de entorno. |
| D-09 | Aprobada sujeta a verificación en la implementación y en el CI. |
| D-10 | El seed no sobrescribe contraseñas existentes. |
| D-11 | Rechazo de `Origin` duplicado y lista configurable con `ORIGENES_PERMITIDOS`, incluido `https`, validada al arrancar. |
| Limitadores | Tamaño máximo, limpieza de vencidos sin temporizadores, sin confiar en cabeceras de IP y limitaciones detrás de proxies documentadas. |
| Orden de RF1 | Los usuarios del seed pasan del paso 1 al 2, porque necesitan el hash de contraseñas. El paso 1 agrega la limpieza de las tablas nuevas en `testDatabase.ts`. |

### 2026-12-14: revisión de RF1.1

| Tema | Cambio |
|---|---|
| `intentos_login.correo` | Se agrega `CHECK` de 3 a 254 caracteres, igual que en `usuarios`, como defensa en profundidad. Se aplicó en la migración `1796860800002` antes de versionarla. |

### 2026-12-14: revisión de RF1.2

| Tema | Cambio |
|---|---|
| Parámetros reducidos de scrypt | Solo con `NODE_ENV` exactamente `test`; sin `NODE_ENV` también se rechazan. El valor se lee del proceso, no de una opción. |
| Limitador de scrypt | Una única instancia compartida por todas las operaciones de la composición. |
| Seed de usuarios y `Retry-After: 1` | Pasan del paso 2 al paso 5 del orden de RF1. |
| Longitud de contraseñas en Zod | Mismo criterio que `claves.ts`: puntos de código Unicode. |
| Confirmados sin cambios | scrypt `N = 2^17`, `r = 8`, `p = 1`, `maxmem` de 129 MiB; 2 operaciones simultáneas y 8 en cola; tokens y su validación; política de contraseñas. |

### 2026-12-14: decisiones de RF1.4

Confirmadas por el usuario antes de implementar, porque el diseño no las definía:

| Tema | Decisión |
|---|---|
| Topes de los límites | `LIMITE_*_MAXIMO` de 1 a 100 (predeterminado 20) y `LIMITE_*_VENTANA_MINUTOS` de 1 a 60 (predeterminado 15). Fuera de rango, la API no arranca. |
| Capacidad | Variables nuevas `LIMITE_SESION_CAPACIDAD` y `LIMITE_PEDIDOS_CAPACIDAD`, de 1 a 10 000, predeterminado 10 000. Una capacidad pequeña provoca expulsiones frecuentes y reduce la efectividad del límite. |
| Limitador de sesión | La instancia se crea en RF1.4, independiente de la de pedidos, y se monta en `POST /api/auth/sesion` en RF1.5. |

### 2026-12-14: decisiones de RF1.5

Confirmadas por el usuario antes de implementar, porque el diseño no las definía o el esquema no las podía garantizar:

| Tema | Decisión |
|---|---|
| Concurrencia del bloqueo | Reserva atómica antes de scrypt, como máximo 5 por ciclo, sin conexiones abiertas durante scrypt; devolución ante `SERVICE_BUSY` (sección 3, «Reserva de intentos»). |
| Éxito tardío | Mismo ciclo: sesión y reinicio atómicos. Otro ciclo sin bloqueo: sesión sin tocar el contador. Otro ciclo con bloqueo vigente: `429`. En una transacción corta con `SELECT ... FOR UPDATE`. |
| Ciclo de intentos | El esquema de `1796860800002` no distinguía ciclos, así que una devolución tardía podía alterar un ciclo posterior. Se autorizó la migración `1796860800003_intentos_login_ciclo.sql` (`ciclo uuid NOT NULL`, reversible); la aplicación genera los ciclos nuevos. Las migraciones previstas pasan a `1796860800004` (índice de pedidos, RF4) y `1796860800005` (`productos.version`, RF2). |
| Interrupción del proceso | La reserva queda contada: el contador incluye reservas pendientes o abandonadas y el bloqueo puede ser provisional. |
| Normalización del correo | Solo minúsculas, sin recortar; un espacio responde `400 VALIDATION_ERROR`. Se mantienen la longitud de 3 a 254 y el formato. |
| Carga de la sesión | `cargarSesion` solo en `GET` y `DELETE /api/auth/sesion`; el `POST` no consulta sesiones aparte (descarta la de la cookie previa dentro de la transacción de creación). |
| Respuestas | Usuario inexistente, inactivo o con hash inválido: `401 INVALID_CREDENTIALS`, y cuenta como fallo. Cooperativa inactiva: puede iniciar sesión (D-02). `Cache-Control: no-store` en todas las respuestas de la ruta. `DELETE` sin sesión válida: `401` sin `Set-Cookie`. Las sesiones vencidas o de usuarios inactivos se borran al encontrarlas. |
| Tiempos | La derivación ficticia de scrypt para correos inexistentes se mantiene, pero no se afirma que los tiempos sean indistinguibles: no hay mediciones. |

### 2026-12-14: revisión final de RF1.5

Autorizadas por el usuario después de la revisión final (detalle en `docs/mvp/revision-independiente-rf1.md`):

| Tema | Decisión |
|---|---|
| Usuario al crear la sesión | Se revalida dentro de la transacción: existencia, `activo` y el mismo `clave_hash` usado en scrypt. Si cambió, `401 INVALID_CREDENTIALS` sin efectos y con el intento contado. |
| `Cache-Control` | `no-store` en todas las respuestas que la API genera en el segmento `/api/auth`, incluidos `421` y `403`, sin cambiar el orden de los middlewares. |
| Devoluciones tardías | No actúan con el bloqueo vencido. |
| FA-01 (espacios en el valor de la cookie) | Vigente; la corrección queda propuesta y requiere otra autorización, porque modifica una utilidad de RF1.2. |
