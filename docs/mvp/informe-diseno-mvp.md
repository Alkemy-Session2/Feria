# Informe: cierre de las decisiones del diseño

Fecha: 2026-12-14. Rama: `feature/mvp-final` (base `e1fd3ce`), sin commits nuevos.

Las 17 decisiones (D-01 a D-17) quedaron cerradas en la documentación y el diseño figura como aprobado. Las decisiones anteriores se mantienen y la revisión de dependencias del frontend (D-16) sigue siendo condición para instalarlas. No se implementó código, no se tocaron bases de datos y no se hicieron operaciones de Git. El detalle completo está en `docs/mvp/diseno-autenticacion.md`.

## Archivos modificados

| Archivo | Cambio |
|---|---|
| `docs/mvp/diseno-autenticacion.md` (sin versionar) | Estado «aprobado». Se agregaron las reglas de cooperativa inactiva y de `Secure` y la verificación de scrypt en el CI. En `Origin`: rechazo de duplicados y lista configurable con `ORIGENES_PERMITIDOS`. Los límites por IP son ahora configurables, con tamaño máximo, limpieza de vencidos y las limitaciones detrás de proxies. También se actualizaron el seed, el contrato, las pruebas y la tabla de decisiones cerrada, y se agregó una entrada al historial. |
| `docs/plan.md` | Etapa 0 completada; detalle de los pasos 2.1–2.5 y 3.4; criterio de RF2 para cooperativas inactivas; bloqueos y decisiones pendientes reemplazados por las condiciones abiertas; riesgo de proxies; checklist del diseño marcado. |
| `docs/impacto.md` | T-02: segunda revisión humana con cada resolución y sus precisiones, 2 rondas de revisión y veredicto «diseño aprobado». No se registraron tiempos: los de revisión humana, el total y la estimación sin IA quedan pendientes hasta que el usuario los proporcione. |
| `docs/mvp/informe-diseno-mvp.md` (sin versionar) | Este informe, que reemplaza al anterior. |

`AGENTS.md` ya tenía en este ciclo los cambios de la ronda anterior; en esta no se modificó.

## Decisiones cerradas

- **D-01, D-07, D-12, D-17:** aprobadas tal como estaban recomendadas.
- **D-02:** una cooperativa inactiva inicia sesión, gestiona sus pedidos existentes y puede leer sus productos. No recibe pedidos nuevos y, al crear o editar productos, recibe `422 COOPERATIVE_UNAVAILABLE`, un código que ya existe.
- **D-04:** `Secure` es obligatorio. `SESION_COOKIE_SEGURA=false` se acepta solo con `NODE_ENV=development`; en cualquier otro caso el servidor no arranca.
- **D-08 y D-15:** 20 peticiones cada 15 minutos por IP, configurables con `LIMITE_SESION_*` y `LIMITE_PEDIDOS_*`.
- **D-09:** aprobada, sujeta a una prueba con los parámetros reales en local y en el job `Verificar` del CI. Si falla, se vuelve a decidir; no se bajan los parámetros sin aprobación.
- **D-10:** el seed usa `ON CONFLICT (correo) DO NOTHING`, así que al repetirlo no sobrescribe contraseñas existentes.
- **D-11:**
  - Un `Origin` duplicado se rechaza; se detecta contando sus apariciones en `req.rawHeaders`.
  - `ORIGENES_PERMITIDOS` admite `http` y `https`. Cada entrada se valida al arrancar: debe cumplir `new URL(x).origin === x` y no puede ser `*`, `null`, una entrada vacía ni un repetido.
  - Un origen configurado solo funciona si el `Host` también pasa `hostPermitido`.
- **Limitadores:** máximo 10 000 claves por limitador; al llenarse se descartan primero las vencidas y después la más antigua. No usan temporizadores: el barrido de vencidos lo disparan las propias peticiones, como mucho una vez por minuto. Nunca leen `X-Forwarded-For`, `X-Real-IP` ni `Forwarded`, y no se configura `trust proxy`.

Quedan dos condiciones que no reabren ninguna decisión: la evidencia de scrypt en el CI (D-09) y la revisión previa de las dependencias de la web (D-16).

## Alcance exacto del paso RF1.1

Commit: `feat(api): add users, sessions and login attempts tables`

| Incluye | Detalle |
|---|---|
| `api/migrations/1796860800002_usuarios_sesiones.sql` | **Up:** `usuarios`, `sesiones` e `intentos_login`, con las columnas, restricciones, claves foráneas e índices de la sección 4 del diseño. **Down:** borra las tres tablas en orden inverso. |
| `api/tests/support/testDatabase.ts` | Agrega `sesiones`, `usuarios` e `intentos_login` al `TRUNCATE`. Hoy trunca `cooperativas`, y la clave foránea de `usuarios` haría fallar las pruebas existentes. |
| `api/tests/integration/` (prueba nueva) | Restricciones contra `feria_andina_test`: correo único, en minúsculas y de 3 a 254 caracteres; `token_hash` de 32 bytes y único; `expira_en > creada_en`; `fallidos >= 0`; `ON DELETE RESTRICT` desde `cooperativas` y `ON DELETE CASCADE` de usuario a sesiones. También comprueba que la migración se puede revertir. |
| `CHANGELOG.md` | Entrada en `[Unreleased]` → `Added`: la migración nueva, que requiere `db:migrate`. |

Lo que queda fuera del paso:

- Repositorios, hash, seed de usuarios, endpoints, middlewares, OpenAPI, variables de entorno y cambios en `productos`.
- Cualquier migración sobre la base de desarrollo: aplicar `db:migrate` ahí queda a cargo del usuario.

Verificación prevista: `npm run check` y `npm run test:integration --workspace api`, este último solo sobre `TEST_DATABASE_URL`.

Implementación detenida hasta que el usuario versione la documentación y autorice de forma explícita el paso RF1.1.
