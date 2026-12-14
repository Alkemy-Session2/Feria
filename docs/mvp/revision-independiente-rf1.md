# Revisión independiente de RF1 — RI-01

## Alcance y evidencia

El 14 de diciembre de 2026 Codex revisó en modo estático y de solo lectura el commit `6ed0368`. El alcance comprendió RF1.1–RF1.4 y el diseño de RF1.5. La revisión original no inspeccionó la implementación local de RF1.5. No identificó vulnerabilidades críticas ni altas comprobadas en el código de ese corte. Registró cuatro hallazgos y diez riesgos o mejoras.

El contraste posterior usa el código, las migraciones y las pruebas de `0e378c8`, que ya contiene RF1.5, y la documentación local en revisión. Las líneas siguientes corresponden a ese contraste. El estado del código prevalece sobre las menciones de «pendiente de commit» de la documentación. Las pruebas citadas se leyeron sin ejecutarlas. Los resultados de T-07 pertenecen a otra actividad.

**Dictamen.** Corregir la revalidación de credenciales antes de dar por aprobada RF1.5. La transacción de creación y revocación es coherente. También requieren decisión la devolución tras el vencimiento, la cobertura de caché y la estricta lectura de cookies.

## Hallazgos de RF1.1–RF1.4 y decisiones humanas

| ID y severidad | Estado y evidencia | Decisión y verificación propuesta |
|---|---|---|
| FA-01 · Baja | Confirmado. `api/src/shared/security/cookieSesion.ts:13-18,26-40` recorta el valor y admite un token válido con espacios externos pese al contrato estricto. Sigue siendo necesario poseer el token. | Proponer quitar únicamente el recorte del valor. En `api/tests/unit/security/cookieSesion.test.ts:23-27,48-59` conservar los separadores legítimos y añadir espacios y tabulaciones en ambos extremos del valor. |
| FA-02 · Baja | Confirmado y pospuesto. `api/src/infrastructure/config.ts:170-174` convierte el puerto con `Number` y admite formas no canónicas. | Fuera de RF1.5. Evaluar posteriormente notación exponencial, hexadecimal y espacios. |
| FA-03 · Baja | Confirmado y pospuesto. `api/src/infrastructure/config.ts:72,176-180` solo contrasta el prefijo de la conexión. | Fuera de RF1.5. Evaluar después entradas incompletas y variantes válidas con datos ficticios. |
| FA-04 · Informativa | Parcialmente resuelto. `docs/plan.md:184,270-290,300,381` ya reconoce RF1.4, pero presenta RF1.5 como pendiente de commit, repite el límite de pedidos y remite D-09 a un paso anterior. `.github/copilot-instructions.md:6,13,16` contradice la ubicación y alcance de las pruebas. | Corregir las referencias vigentes previa autorización. Preservar el diagnóstico inicial, las mediciones y la cronología de `docs/impacto.md`. La ficha RI-01 distingue los dos cortes sin reescribir T-07. No inferir aprobación humana ni CI del commit. |

## Contraste de RF1.5

En esta sección, **repositorio** designa `api/src/infrastructure/persistence/postgres/auth.postgres.repository.ts`, **servicio** designa `api/src/modules/auth/auth.service.ts` e **integración** designa `api/tests/integration/autenticacion.integration.test.ts`.

### RF15-01 · Alta · Confirmado y pendiente de corrección

El servicio (73–79, 93–123) verifica el hash y usa el estado, usuario y cooperativa leídos antes de scrypt. `api/src/modules/auth/auth.repository.ts:10-28` no transmite la credencial verificada al cierre. El repositorio (153–189) bloquea la fila de intentos, sin volver a leer al usuario. Una contraseña sustituida durante scrypt puede dar lugar a una sesión utilizable. Una desactivación puede producir 201 y reinicio aunque la consulta siguiente rechace la sesión (192–204). Una eliminación puede terminar en error de clave foránea.

**Propuesta.** Después de bloquear los intentos y antes de modificar el contador o las sesiones, bloquear y releer el usuario por ID en la misma transacción. Verificar correo, estado activo y coincidencia exacta del hash utilizado. Ante ausencia o discrepancia devolver un resultado tipado que el servicio traduzca al mismo 401 genérico, sin reinicio, revocación ni cookie. Usar los datos vigentes para la respuesta y preservar D-02 sobre cooperativas inactivas. Mantener scrypt fuera de la transacción.

**Prueba faltante.** Retener la verificación y, en otra conexión, cambiar la contraseña, desactivar, cambiar el correo o borrar el usuario. Comprobar el rechazo y los efectos persistidos, teniendo en cuenta la cascada por borrado. Integración 259–290 y 678–687 cubre estados previos o posteriores al login, sin esa intercalación.

### RF15-02 · Alta potencial · Hipótesis de falta de atomicidad descartada

El repositorio (66–84, 153–189) usa un único cliente para bloquear los intentos, reiniciar el ciclo aplicable, borrar las sesiones vencidas y la anterior e insertar la nueva. Espera el COMMIT antes de devolver el resultado y ejecuta ROLLBACK ante error. La reserva inicial queda fuera de esa transacción. Integración 608–628 ya fuerza un fallo de inserción y comprueba que se conservan contador, ciclo y ambas sesiones. No repetir ese caso.

El servicio (99–123) espera la finalización y `api/src/modules/auth/auth.controller.ts:23-34` solo entonces emite la cookie exitosa. Conviene comprobar en HTTP que un rechazo de la finalización no emita Set-Cookie. La prueba de seguridad 433–443 falla antes, al reservar.

**Dos logins correctos.** Para el mismo correo, el bloqueo de intentos serializa los cierres. El primero reinicia el ciclo. El segundo puede crear otra sesión sin tocar el ciclo posterior si no está bloqueado. Con bloqueo vigente recibe 429. Con la misma cookie previa, el segundo borrado puede afectar cero filas y ambas sesiones nuevas pueden quedar válidas. Integración 582–606 y 652–662 cubre cierres tardíos y sesiones independientes. Falta combinar dos éxitos retenidos con la misma cookie y comprobar un solo reinicio.

**Cambio de usuario.** Según `docs/mvp/diseno-autenticacion.md:292-295,558`, se descarta la sesión presentada al iniciar correctamente. El repositorio (178–180) elimina por hash, independientemente del titular. La política no exige revocar las demás sesiones de ese usuario. Integración 697–715 utiliza como cookie previa la del mismo usuario y deja vencer la de otro. Falta presentar una cookie vigente de A al iniciar como B y comprobar que otra sesión independiente de A sobrevive.

### RF15-03 · Media potencial · Política aceptada

El repositorio (22–35,119–146) reserva mediante una sola sentencia por correo. Hay hasta cinco reservas contabilizadas, incluidas las pendientes. La quinta inicia el bloqueo provisional de 15 minutos. Una devolución puede liberar capacidad. El éxito del mismo ciclo reinicia el contador. Se mantiene la decisión humana. Integración 325–375, 411–474 y 526–545 ya cubre los límites, el vencimiento exacto y la quinta reserva.

### RF15-04 · Media · Parcialmente resuelto

Se conserva `api/migrations/1796860800003_intentos_login_ciclo.sql:10-16`. Asigna UUID a filas existentes, exige un valor no nulo y permite retirar la columna. `api/tests/integration/intentosLoginCiclo.migracion.integration.test.ts:38-74` cubre datos preexistentes, UUID distintos, obligatoriedad y reversión. El repositorio (41–46,153–174) protege el ciclo posterior. Integración 475–509 y 556–606 cubre resultados tardíos cuando el ciclo ya cambió.

**Caso confirmado sin ciclo nuevo.** Si la devolución llega al vencer el bloqueo antes de la próxima reserva, todavía coincide el UUID. El contador pasa de cinco a cuatro y se borra la marca de vencimiento. La siguiente reserva vuelve a cinco y bloquea otros 15 minutos. El caso de integración 492–509 crea primero el nuevo ciclo. La situación es improbable porque la saturación se decide al admitir la tarea.

**Propuesta.** Ignorar la devolución si el bloqueo ya venció al momento de devolver. Probar la igualdad y un instante posterior sin reservar entre ambos eventos. La próxima reserva debe iniciar otro UUID con contador uno y sin bloqueo. No hace falta modificar la migración.

### RF15-05 · Media potencial · Resuelto al nivel aprobado

El servicio (64–70,76–85) marca la devolución antes de esperar la escritura. El repositorio (41–46) decrementa por correo y ciclo con contador positivo. El UUID no distingue reservas individuales del mismo ciclo. Dos llamadas directas repetidas podrían restar dos oportunidades si hay saldo. Se acepta la garantía por flujo, sin tabla adicional ni reintentos ciegos. `api/tests/unit/auth/auth.service.test.ts:147-164` e integración 510–555 verifican una devolución por flujo, concurrencia y límite inferior. No acreditan idempotencia persistente.

### RF15-06 · Media potencial · Comportamiento documentado

- Si scrypt rechaza por saturación, el servicio (76–85) intenta devolver la reserva una vez. Si se confirma la devolución, propaga 503. Si la compensación falla, el error de persistencia se propaga como 500 genérico y no se reintenta automáticamente.
- Un error criptográfico inesperado conserva la reserva y no crea sesión. Ya lo cubre `api/tests/unit/auth/auth.service.test.ts:165-171`.
- Un fallo de lectura posterior a la reserva la conserva. Un fallo de escritura en el cierre que termina en rollback conserva el estado anterior al cierre, incluida la reserva. Si se pierde la confirmación del COMMIT, el cliente no puede deducir con certeza el estado persistido.
- Si el proceso se interrumpe tras confirmar la reserva y antes de completar el flujo, esa oportunidad permanece contabilizada. Con menos de cinco no hay caducidad individual. Al llegar a cinco rige el bloqueo provisional. No se promete recuperación automática.

### RF15-07 · Media potencial · Mejora futura

`api/migrations/1796860800002_usuarios_sesiones.sql:40-52` admite correos inexistentes. El repositorio conserva filas incluso al reiniciar el contador. Evaluar una política de retención que preserve bloqueos, ciclos pendientes y la semántica de fallos consecutivos. Queda fuera de RF1.5.

### RF15-08 · Baja potencial · Resuelto en código

`api/src/app.ts:60-68` y `api/src/modules/auth/auth.routes.ts:29-32` aplican la carga a GET, HEAD implícito y DELETE. POST procesa la cookie previa dentro del cierre. No hay consulta global. Alinear `docs/mvp/diseno-autenticacion.md:299,309` con la decisión vigente de la línea 687.

### RF15-09 · Baja potencial · Resuelto por proceso

`api/src/server.ts:35-49` crea e inyecta un único servicio con un semáforo. El servicio (76–79) usa esa instancia para las verificaciones real y ficticia. `api/tests/unit/security/claves.test.ts:219-259` cubre saturación y uso compartido. El servidor y un seed ejecutado aparte tienen procesos independientes.

### RF15-10 · Informativa · Limitaciones aceptadas

`api/src/shared/security/limitadorPeticiones.ts:5-13,69-95` documenta estado por proceso, reinicios, direcciones compartidas y expulsión por capacidad. Mantener el diseño del MVP local.

## Caché y confidencialidad

**Caché.** `api/src/modules/auth/auth.routes.ts:9-13,29-32` establece `Cache-Control: no-store` para respuestas que alcanzan el router. Los 421 y 403 de `api/src/app.ts:60-62` lo preceden. `docs/openapi.yaml:415-416` explicita la excepción. Para cubrir todas las respuestas de autenticación, proponer el encabezado también en esos rechazos sin alterar la prioridad de Host y Origin. Actualizar el contrato y extender las pruebas existentes de `api/tests/security/autenticacion.test.ts:300-318`. Las líneas 159–164, 211, 225, 262 y 295 ya comprueban otros resultados.

**Secretos.** No se observó exposición de contraseñas, hashes ni tokens en cuerpos o registros del flujo inspeccionado. El token viaja en Set-Cookie y el correo forma parte del éxito autorizado. El servicio (88–94) registra solo el código del hash inválido. `api/src/shared/middlewares/errorHandler.ts:90-99` evita mensajes de persistencia. `api/tests/security/autenticacion.test.ts:407-443` inspecciona cuerpos y registros. La revisión estática no garantiza la ausencia de filtraciones en ejecución o infraestructura externa.

## Cambios propuestos, pendientes de autorización

- FA-01 en `api/src/shared/security/cookieSesion.ts` y `api/tests/unit/security/cookieSesion.test.ts`.
- RF15-01 y RF15-04 en `api/src/modules/auth/auth.repository.ts`, `api/src/modules/auth/auth.service.ts` y `api/src/infrastructure/persistence/postgres/auth.postgres.repository.ts`. Ajustar los dobles y casos de `api/tests/unit/auth/auth.service.test.ts`, `api/tests/integration/autenticacion.integration.test.ts` y `api/tests/security/autenticacion.test.ts`.
- Caché en `api/src/shared/middlewares/errorHandler.ts` con alcance de sesión, `api/tests/security/autenticacion.test.ts`, `docs/openapi.yaml` y `api/tests/integration/openapi.integration.test.ts`. Revisar `CHANGELOG.md` para los cambios visibles de seguridad.
- Coherencia documental en `docs/plan.md`, `.github/copilot-instructions.md` y `docs/mvp/diseno-autenticacion.md`. Conservar las entradas históricas de impacto.

## Medición y limitaciones

La inspección original comenzó el 2026-12-14 a las 22:29:55 UTC y la última consulta fue a las 22:30:35 UTC. Se midieron **40 segundos de inspección**. Redacción sin medir, tiempo humano sin registrar y duración total desconocida. Codex no ejecutó pruebas ni modificó archivos en esa revisión. El contraste posterior y el registro documental son actividades separadas. No se ejecutaron pruebas, migraciones ni consultas a bases de datos durante este contraste. No se verificó el CI.

[Registro de impacto RI-01](../impacto.md#ri-01)

## Contraste de Claude Code y correcciones aplicadas

Contraste y correcciones hechos con Claude Code el 2026-12-14, después de la revisión final de RF1.5 y con autorización del usuario. Las secciones anteriores (de Codex) se conservan sin cambios. Cada veredicto se comprobó contra el código del árbol de trabajo y, cuando aplica, con scripts o pruebas ejecutadas.

**Nota sobre el corte.** `0e378c8` solo contiene los archivos de RF1.5 que ya estaban versionados: `api/src/app.ts` importa `./modules/auth/…`, pero ese directorio, la migración `1796860800003`, el repositorio, el seed de usuarios, las pruebas nuevas y la documentación siguen sin versionar en el árbol de trabajo. Las referencias de línea de las secciones anteriores corresponden a esos archivos locales.

### Problemas comprobados

| ID | Veredicto | Comprobación |
|---|---|---|
| FA-01 | Vigente, sin corregir (requiere otra autorización) | Script local: `nombre= token`, `nombre=token `, `nombre=\ttoken` y `nombre=token\t` devuelven el token |
| FA-02 | Vigente, pospuesto | `PORT`: `1e3` → 1000, `0x50` → 80, `" 80 "` → 80, `080` → 80 |
| FA-03 | Vigente, pospuesto | `postgres://` y `postgresql://%%%` pasan la validación inicial |
| FA-04 | Parcialmente corregido | `docs/plan.md`: matriz 5.2, ficha de RF1 y paso 3.4 actualizados. `.github/copilot-instructions.md`, pospuesto |
| RF15-01 | Confirmado y **corregido** | Pruebas de integración con verificación retenida (RED: `201`, `500`, `201`) |
| RF15-04 (caso sin ciclo nuevo) | Confirmado y **corregido** | Pruebas con reloj controlado (RED: 3 de 5) |
| Caché (`421` y `403`) | Confirmado y **corregido** | Pruebas HTTP y peticiones crudas (RED: 4 HTTP y 1 unitaria) |

### Riesgos de diseño

| ID | Veredicto |
|---|---|
| RF15-02 | Coincide: la transacción es atómica (prueba de rollback existente). Las pruebas de dos éxitos retenidos con la misma cookie previa y de la cookie de A al iniciar como B quedan propuestas, sin agregar |
| RF15-03 | Coincide: política aceptada, sin cambios |
| RF15-05 | Coincide: protección por flujo, sin idempotencia persistente; documentado |
| RF15-06 | Coincide: comportamiento documentado (una devolución fallida responde `500` y conserva la reserva) |
| RF15-07 | Coincide: retención de `intentos_login`, mejora futura |
| RF15-08 | Coincide: se alineó `docs/mvp/diseno-autenticacion.md` (`cargarSesion` por ruta, no global) |
| RF15-09 y RF15-10 | Coinciden, sin cambios |

### Correcciones realizadas (RED/GREEN)

Cada una: prueba de regresión primero, fallo por el comportamiento identificado, corrección mínima, prueba en verde y suites completas.

* **RF15-01.** `completarInicioSesion` recibe el hash verificado y, dentro de la transacción (después de bloquear la fila de intentos y de comprobar el bloqueo de otro ciclo), ejecuta `SELECT activo, clave_hash FROM usuarios WHERE id = $1 FOR SHARE`. Si el usuario no existe, está inactivo o tiene otro hash, devuelve `usuario_no_vigente` sin escribir nada y el servicio responde el mismo `401 INVALID_CREDENTIALS`: sin sesión, sin reinicio (el intento queda contado), sin revocar la sesión de la cookie previa y sin cookie. D-02 se mantiene (prueba de la cooperativa desactivada durante la verificación: `201`). scrypt sigue fuera de la transacción.
  * RED: 3 de integración (`201`, `500` y `201` en lugar de `401`) y 2 unitarias. GREEN: 35/35 en tres ejecuciones seguidas y 14/14 unitarias.
  * No se revalida el correo: un cambio de correo durante la verificación (sin interfaz para hacerlo) deja la respuesta con el correo anterior. Pendiente si se decide.
  * Durante GREEN se corrigió una prueba anterior no determinista que resolvía las verificaciones retenidas por orden de llegada.
* **RF15-04.** La devolución agrega `AND (bloqueado_hasta IS NULL OR bloqueado_hasta > ahora)`. RED: 3 de 5 (exactamente al vencer, después del vencimiento y primera reserva posterior). GREEN: 40/40. La política de reservas no cambió.
* **Caché.** `errorHandler` agrega `no-store` cuando `req.originalUrl` pertenece al segmento `/api/auth` (`esRutaDeAutenticacion`): sin distinguir mayúsculas, con query, barra final o forma absoluta, sin afectar `/api/authentication`. El orden de Host, Origin, límite y validaciones no cambió. OpenAPI usa variantes `…Sesion` con `Cache-Control` en todas las respuestas de la ruta, y la prueba de contrato lo exige en cada caso, incluido `HEAD`. GREEN: 29/29 y 107/107.

### Mejoras pospuestas

* **FA-01.** Propuesta: en `leerTokenDeSesion`, leer el valor sin `trim()` (`par.slice(separador + 1)`) y recortar solo el inicio del nombre, que es el separador legítimo después de `;`. Pruebas: espacio y tabulación al inicio y al final del valor (rechazados), espacio después de `;` (aceptado) y espacio antes de `=` (hoy aceptado; a decidir). Modifica una utilidad de RF1.2: requiere autorización.
* FA-02, FA-03, el resto de FA-04 (`.github/copilot-instructions.md`), las pruebas adicionales de RF15-02 y la revalidación del correo.
