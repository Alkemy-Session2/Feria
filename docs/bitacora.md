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

## 2026-12-14 · WEB-01 · RF1–RF5 sobre eb5c075

- RF3. Catálogo, filtro y paginación, ilustraciones SVG locales, carrito de una cooperativa con reemplazo confirmado, compra y comprobante temporal. Se conservan el cálculo y las pruebas de M1. La estimación nueva evita el error de medio centavo mediante BigInt y redondeo único.
- RF1. Fragmentos nativos y proxy sin reescritura de Host u Origin. Sesión en memoria restaurada por cookie, limpieza ante 401 y aviso entre pestañas. Nunca se persisten datos del comprador.
- RF2. La sesión no indica actividad. Se contrasta la cooperativa con la lista pública para habilitar el editor y el servidor valida la escritura. El listado privado solo admite límite y desplazamiento. El filtro local indica su alcance. Un conflicto obliga a recuperar los datos antes de editar.
- RF4 y RF5. Resúmenes filtrados, detalle autorizado y acciones por estado. Se vuelve a consultar el detalle después del PATCH porque su respuesta omite comprador. La cancelación requiere confirmación y la API repone el stock.
- D-16. Se consultó npm antes de instalar. Playwright 1.66.0, Apache-2.0, Node ≥20, paquete principal de 5 110 162 bytes descomprimido, registro actualizado el 14/12, con playwright-core. Solo desarrollo, Chrome del sistema sin descarga ni cambio del CI. React Router 8.5.4 requiere Node ≥22.22 frente al mínimo 22.13 del proyecto. Bastaron enlaces y hashchange. Se probó la interfaz directamente con Playwright, sin agregar Testing Library.
- Verificación local. Vitest pasó de 12 a 18 casos. Check completó lint, tipos, pruebas, build y OpenAPI. API 377 sin base y 270 de integración sin omisiones. Auditoría sin vulnerabilidades. Chrome recorrió compra, error de stock, login inválido y válido, restauración, conflicto y edición, alta, filtro y detalle. A 360 y 1440 px se probó cancelar y cerrar sesión. A 768 px se probó entregar y perder la sesión. Se comprobó el ancho del documento en catálogo, carrito, productos y detalle. No equivale a validación manual en dispositivos físicos.
- Ejecución según README. Usar la base de prueba en exclusiva. La integración y los recorridos limpian sus tablas. Quedan pendientes la revisión humana y el CI remoto. Versión conservada en 0.1.0.

## 2026-12-15 UTC · WEB-02 · Presentación de Feria Andina

Se compararon en lectura las dos interfaces Qatu. DS4/new/frontend incluyó login, paginación e historial ausentes de DS4/QAtu/frontend y una hoja de estilos más reciente. Se conservó el sistema tipográfico nativo y se aplicaron sus colores terracota, crema, arena y verde mediante CSS. Se adaptaron navegación y pie, filtro lateral, tarjetas con miniatura cuadrada, carrito, formularios centrados, ficha de cooperativa y tabla de inventario que pasa a tarjetas en pantallas estrechas. Se conservaron las acciones y rutas de Feria Andina. Los iconos SVG son propios y sustituyen las fotografías que la API no provee. El paisaje dejó de mostrarse.

El recorrido estándar y el de capturas utilizaron Chrome y exclusivamente feria_andina_test. El puerto 3000 estaba ocupado, por lo que Express de prueba usa un puerto dinámico en loopback y Vite conserva el origen 5173. El cambio es exclusivo de la prueba. Para regenerar los PNG usar `npm run test:e2e --workspace web -- --capturas`. Se capturaron formularios antes de escribir y el listado de pedidos sin detalles personales. El catálogo refleja el único producto inicial de la prueba. Se revisaron los anchos del documento y las imágenes, sin verificación física de dispositivos.

| Vista | 360 px | 768 px | 1440 px |
|---|---|---|---|
| Catalogo | [360](mvp/capturas/360/catalogo.png) | [768](mvp/capturas/768/catalogo.png) | [1440](mvp/capturas/1440/catalogo.png) |
| Carrito | [360](mvp/capturas/360/carrito.png) | [768](mvp/capturas/768/carrito.png) | [1440](mvp/capturas/1440/carrito.png) |
| Login | [360](mvp/capturas/360/login.png) | [768](mvp/capturas/768/login.png) | [1440](mvp/capturas/1440/login.png) |
| Panel | [360](mvp/capturas/360/panel.png) | [768](mvp/capturas/768/panel.png) | [1440](mvp/capturas/1440/panel.png) |
| Productos | [360](mvp/capturas/360/productos.png) | [768](mvp/capturas/768/productos.png) | [1440](mvp/capturas/1440/productos.png) |
| Pedidos | [360](mvp/capturas/360/pedidos.png) | [768](mvp/capturas/768/pedidos.png) | [1440](mvp/capturas/1440/pedidos.png) |

## 2026-12-15 UTC · CI-01 · Diagnóstico del PR #2

La API pública de GitHub identifica [Verificar, job 152254213658](https://github.com/Alkemy-Session2/Feria/actions/runs/49459939101/job/152254213658?pr=2) con `f694015`. Instalación, lint, tipos y pruebas sin base pasaron. Falló **Pruebas de integración y de contrato**. Build y validación OpenAPI quedaron sin ejecutar en ese job. No hay gh instalado y la descarga del log devolvió 403. La anotación pública no identifica la prueba. Falta el primer bloque de fallo para confirmar la causa. No se cambió la API ni el workflow por conjetura.

Se aplicó `debug-error`. Con Node 22.23.5 y npm 10.9.9, npm ci instaló el lockfile. Pasaron lint, tipos, 18 pruebas web, 377 de API y 270 de integración con CI=true y TZ=UTC sobre feria_andina_test. Build y OpenAPI pasaron localmente. El workflow usa PostgreSQL 18 Alpine y la instalación local dispone de PostgreSQL 16. La diferencia no demuestra la causa.

Fallo independiente reproducido en E2E al iniciar Vite en web/e2e.ts. El puerto 5173 estaba ocupado. Se reservó el origen exacto http://127.0.0.1:15173 solo para la aplicación de pruebas, sin ampliar orígenes en desarrollo ni detener servicios. El mismo comando pasó a 360, 768 y 1440 px. Pasó npm run check tras el ajuste. npm audit informó cero vulnerabilidades.

E2E no forma parte de Verificar. Para incorporarlo en un cambio separado se recomienda ejecutar después de integración, con la misma TEST_DATABASE_URL, instalar Chromium explícitamente mediante `npx playwright install --with-deps --only-shell chromium` y usar `chromium.launch()` en el runner en lugar del canal local de Chrome. Se comprobó el comando con --dry-run. La consulta de main devolvió protected=false, exigencia de checks desactivada y ninguna regla efectiva de checks obligatorios. La consulta administrativa específica devolvió 401. No se cambiaron reglas remotas.

## 2026-12-15 UTC · CI-02 · SQLSTATE de ON DELETE RESTRICT en PostgreSQL 18

El log del [job 152275536452 del PR #2](https://github.com/Alkemy-Session2/Feria/actions/runs/49466320897/job/152275536452?pr=2) permitió resolver la hipótesis de CI-01 para esta ejecución. Pasaron 269 de 270 pruebas de integración. Falló «no se puede borrar una cooperativa con usuarios (ON DELETE RESTRICT)» en `api/tests/integration/autenticacion.migracion.integration.test.ts:251`. La aserción de la línea 41 recibió `23001` y esperaba `23503`. La marca de fallo de la suite contenedora corresponde al mismo caso.

Con la skill `debug-error` se reprodujo la misma diferencia antes del cambio en PostgreSQL 18.7 Alpine aislado, sin red y mediante socket privado. Las [notas de PostgreSQL 18](https://www.postgresql.org/docs/18/release-18.html) documentan el cambio de `foreign_key_violation` a `restrict_violation` para RESTRICT. El servidor rechazó correctamente el borrado. Solo la expectativa de esta prueba necesitaba adaptación.

La prueba consulta `SHOW server_version_num` y exige exactamente `23001` desde la versión 18 y `23503` en versiones anteriores. Conserva la comprobación de `usuarios_cooperativa_id_fkey`, ambas filas protegidas y el borrado de la cooperativa sin usuarios. Las inserciones con clave foránea inexistente siguen exigiendo `23503`.

El caso aislado pasó tras la corrección. La suite completa pasó 270/270 en cada servidor, PostgreSQL 16.16 y 18.7 Alpine, exclusivamente sobre `feria_andina_test`. Se retiró el contenedor temporal. Pasaron `npm run check` (18 web, 377 API, lint, tipos, build y OpenAPI), `npm audit` (0 vulnerabilidades) y `git diff --check`. Falta una ejecución remota del cambio.

## 2026-12-15 UTC · MVP-01 · Candidata 0.2.0

### Auditoría y alcance

El usuario aprobó las decisiones de diseño D-01 a D-17 y las observaciones de la [revisión independiente de RF1](mvp/revision-independiente-rf1.md). El [plan](plan.md) recoge el alcance acordado, sin enunciado oficial disponible para cotejo. La revisión técnica de esta etapa no sustituye una aprobación del PR por otro integrante.

| RF | Comprobación y decisión |
|---|---|
| RF1 | Host y Origin preceden a los parsers. El login usa scrypt, límites y revalidación de usuario, correo y hash. La sesión viaja por cookie HttpOnly y su token no se almacena en claro. Se mantuvieron las sesiones de servidor y se descartó sumar un proveedor externo. |
| RF2 | La cooperativa se obtiene de la sesión. Listado, bloqueo de fila y UPDATE filtran por propietario. Se conservaron versiones para detectar ediciones contra stock obsoleto y baja lógica para proteger el historial. |
| RF3 | Catálogo activo y pedido público. El servidor valida una cooperativa, calcula importes y reserva stock. La web persiste el carrito sin datos del comprador. Se descartaron pagos y carrito en base por alcance. |
| RF4 | Los resúmenes excluyen al comprador. El detalle requiere sesión y filtra por cooperativa en SQL. Las pruebas cruzadas comprueban 404 sin revelar pedidos ajenos. |
| RF5 | Cambios condicionados por propietario y estado. Cancelar repone una sola vez en la misma transacción. Las pruebas cubren carreras, rollback y conservación del historial. |

Se revisaron rutas, controladores, filtros de persistencia, almacenamiento del navegador y manejo centralizado de errores. La suite de contrato coteja 12 operaciones en 8 rutas, estados, ejemplos y enrutamiento de Express. No se identificaron defectos que exigieran cambios funcionales. Se mantienen las limitaciones de tasa por proceso y falta de idempotencia del POST público. Los controles de inventario y patrones comunes de claves y tokens no detectaron secretos reales en el árbol versionado. El único archivo de nombre .env encontrado por patrón fue la plantilla api/.env.example. No equivale a una auditoría de todo el historial.

### Decisiones y evidencias

- El [job fallido](https://github.com/Alkemy-Session2/Feria/actions/runs/49466320897/job/152275536452?pr=2) registró 269/270. La corrección de CI-02 en `9262754` exige el SQLSTATE exacto según PostgreSQL. El [job posterior](https://github.com/Alkemy-Session2/Feria/actions/runs/49472244913/job/152295202162) terminó con éxito, incluida integración con PostgreSQL 18. El evento fue pull_request.
- GitHub CLI en modo lectura confirmó el [PR #2](https://github.com/Alkemy-Session2/Feria/pull/2) abierto y sin conflictos en `9262754f62b226bf1654ba462c24caf2edf4e088`. No se obtuvo una decisión de aprobación. La rama main devolvió protected=false, sin checks efectivos requeridos y con respuesta 404 Branch not protected en la consulta específica. La consulta del workflow CI en main no devolvió ejecuciones. Ver pasos manuales en el plan.
- Se decidió incorporar E2E al mismo job después de integración porque las suites comparten y limpian tablas. Se descartó depender de Chrome global. La versión de Playwright del lockfile selecciona Chromium headless shell. El workflow instala también las bibliotecas del runner y conserva contents: read, acciones fijadas por SHA y checkout sin persistir credenciales. Este cambio requiere una ejecución remota nueva.
- Se preparó 0.2.0 por el cambio incompatible en la lectura y edición de pedidos durante desarrollo inicial 0.x. No se creó tag ni publicación. Se mantienen las notas de 0.1.0.
- Se usó un clon local inicialmente limpio de `9262754` con los cambios de la candidata superpuestos antes de instalar. Sin .env, Node 22.23.5 y npm 10.9.9 pasaron npm ci, build y OpenAPI. En PostgreSQL 18.7 aislado sin red se comprobó la identidad feria_andina_test antes de inyectar esa conexión en los scripts de migración y seed. Se aplicaron seis migraciones y se crearon dos cooperativas, seis productos y dos usuarios con una clave temporal. La API compilada respondió 200 en GET /api/cooperativas. No se usó desarrollo. Se retiró el contenedor temporal.
- En ese clon se probaron los recorridos y se repitieron tras integración 270/270 con CI=true y UTC. En el árbol de trabajo pasaron npm ci, check (18 web y 377 API, lint, tipos, build y OpenAPI), integración 270/270 y los tres recorridos a 360, 768 y 1440 px. Total de 665 pruebas distintas más tres recorridos. npm audit informó cero vulnerabilidades. Los PNG de WEB-02 son históricos. La verificación nueva fue automatizada, sin afirmar revisión física.

### Skills y revisión humana pendiente

Se comprobaron nombre, descripción e instrucciones de las cuatro skills. Hay evidencia de `nuevo-endpoint` y `describir-pr` en [M5, pasos 3 y 11](modulo5/bitacora-m5.md), de `refactor-seguro` en WEB-01 y WEB-02 y de `debug-error` en CI-02. En este cierre se contrastaron los 15 commits frente a main y el diff con `describir-pr`, y se revisó la evidencia RED/GREEN de CI-02 con `debug-error`. El commit histórico 3707afd tiene una llave sobrante en el asunto. Se conserva el historial.

Antes de aprobar revisar el cambio incompatible de autorización, las migraciones, el aislamiento cruzado, la ejecución del navegador en CI y la guía de actualización. Guardar la revisión humana, las reglas efectivas, el enlace del último SHA del PR y el del push aprobado en main. La publicación sigue en manos del responsable del repositorio.
