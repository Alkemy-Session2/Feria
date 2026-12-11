# Feria Andina

Configuración inicial con dos aplicaciones y npm workspaces. La web solo muestra el nombre del proyecto; la API define `POST /api/pedidos`, `GET /api/pedidos/:id` y `PATCH /api/pedidos/:id/estado` según `docs/modulo2/api-pedidos.md`, y `GET /api/productos` según `docs/modulo5/api-productos.md`, con persistencia en PostgreSQL. Las decisiones que amplían el diseño de pedidos están en `docs/implementacion-pedidos.md`.

## Requisitos e instalación

Node.js `^22.12.0 || ^24.0.0 || >=26.0.0` y npm >=10. El rango de Node respeta los requisitos de Vitest instalado. Ejecutar desde la raíz:

```sh
npm ci
```

El `package-lock.json` raíz fija las versiones de ambas aplicaciones. Usar `npm install` al modificar dependencias.

## Base de datos

La API usa PostgreSQL; la instalación y el servicio se administran por separado. Las migraciones no requieren extensiones. El equipo verificó manualmente contra PostgreSQL 18.4 las migraciones, el seed, el inicio del servidor, los tres endpoints y el descuento y la reposición de stock (detalle y alcance en `docs/implementacion-pedidos.md`). Con un usuario administrador, crear un rol y una base para el proyecto; el nombre y la clave son ejemplos a reemplazar:

```sql
CREATE ROLE feria_andina LOGIN PASSWORD 'elegir-una-clave';
CREATE DATABASE feria_andina OWNER feria_andina;
```

Por ejemplo: `psql -h 127.0.0.1 -p 5432 -U postgres`, y ejecutar las dos sentencias. Si hay varias versiones instaladas, cada una escucha en su propio puerto.

Copiar `api/.env.example` como `api/.env` (ignorado por Git) y completar `DATABASE_URL` con el usuario, la clave, el puerto y la base reales. Los scripts de la API leen ese archivo si existe; también se pueden definir las variables en el entorno.

Desde la raíz:

| Comando | Resultado |
| --- | --- |
| `npm run db:migrate --workspace api` | Aplica las migraciones pendientes de `api/migrations/` |
| `npm run db:migrate:down --workspace api` | Revierte la última migración aplicada |
| `npm run db:seed --workspace api` | Carga cooperativas y productos ficticios; si ya existen, no los modifica (tampoco su stock) |

El seed (`api/src/infrastructure/seeds/dev.seed.ts`) crea dos cooperativas y seis productos con identificadores fijos para probar la API manualmente, entre ellos uno sin stock y uno inactivo.

## Desarrollo local

Con la base migrada, ejecutar en terminales separadas:

```sh
npm run dev:web
npm run dev:api
```

Web: `http://127.0.0.1:5173` (Vite elige otro puerto si está ocupado). API: `http://127.0.0.1:3000`. La API acepta `PORT` entre 1 y 65535 mediante el entorno. Ambos servidores escuchan únicamente en la interfaz local.

La API valida `PORT` y `DATABASE_URL` y comprueba la conexión al iniciar; si falla, termina con un mensaje que no incluye la cadena de conexión. Al recibir `Ctrl+C` (`SIGINT`) o `SIGTERM`, deja de aceptar conexiones y cierra el pool.

## Verificación y compilación

| Comando desde raíz | Resultado |
| --- | --- |
| `npm run typecheck` | Verifica tipos de web y API, incluidas las pruebas |
| `npm test` | Ejecuta Vitest en web y `node:test` mediante `tsx` en API |
| `npm run build` | Compila web en `web/dist/` y API en `api/dist/`, sin pruebas |
| `npm run check` | Ejecuta tipos, pruebas y compilación, deteniéndose si falla un paso |
| `npm run test:watch --workspace web` | Pruebas web en modo observación |
| `npm run test:watch --workspace api` | Pruebas de la API sin PostgreSQL en modo observación |
| `npm run test:integration --workspace api` | Pruebas de integración de la API contra la base de pruebas (requiere `TEST_DATABASE_URL`) |
| `npm run test:coverage --workspace api` | Todas las pruebas de la API con reporte de cobertura (requiere `TEST_DATABASE_URL`) |
| `npm run preview --workspace web` | Sirve localmente la web compilada |
| `npm start --workspace api` | Inicia localmente la API compilada |

Para ejecutar `dev`, `typecheck`, `test` o `build` de una sola aplicación, usar `npm run <script> --workspace web` o `--workspace api`. Compilar antes de `preview` o `start`.

Las pruebas de la API están en `api/tests/`, separadas del código:

| Carpeta | Contenido | Script |
| --- | --- | --- |
| `unit/<módulo>/` | Schemas, cálculo y services, con dobles del repositorio | `test` |
| `http/` | Peticiones HTTP a `createApp` con repositorios falsos | `test` |
| `security/` | Regresiones de seguridad, como la validación del Host | `test` |
| `integration/` | Supertest con los repositorios reales de PostgreSQL | `test:integration` |
| `support/` | Utilidades de prueba, como la conexión a la base de pruebas | — |

`npm test` ejecuta las pruebas de la web y las de `unit/`, `http/` y `security/` de la API; no requieren servicios externos, PostgreSQL ni datos reales. La compilación (`tsconfig.build.json`) incluye solo `api/src/`.

Las pruebas de integración (`api/tests/integration/`) usan Supertest y una base PostgreSQL exclusiva llamada `feria_andina_test`, creada por separado igual que la de desarrollo (`CREATE DATABASE feria_andina_test OWNER feria_andina;`) y configurada en `TEST_DATABASE_URL` de `api/.env`. Antes de migrar o borrar datos verifican con `current_database()` que la conexión apunta a esa base, aplican las migraciones, limpian las tablas antes de cada prueba con datos ficticios propios y se ejecutan en serie. Nunca usan `DATABASE_URL`. El alcance y los resultados están en `docs/modulo4/bitacora-m4.md`.

## Estructura

- `web/`: React, TypeScript, Vite y Vitest; entrada `index.html`, código y pruebas en `src/`.
- `api/`: Node.js, Express, TypeScript y PostgreSQL (`pg`); `src/app.ts` crea la aplicación con `createApp`, `src/server.ts` compone el pool, el repositorio y la aplicación, `src/modules/` contiene pedidos, el catálogo de productos y el modelo de cooperativas, `src/infrastructure/` contiene la configuración, los repositorios de PostgreSQL y el seed, y `src/shared/` contiene errores, middlewares y validación; migraciones SQL en `migrations/` (`node-pg-migrate`); pruebas en `tests/`. Diseño en `docs/modulo2/api-pedidos.md`. Configuración de compilación en `tsconfig.build.json`.
- `docs/comparativa-m1.md`: comparativa de M1. `docs/modulo2/`: diseño aprobado de la API de pedidos. `docs/implementacion-pedidos.md`: decisiones y verificación de la implementación.
- `.agents/skills/`: skills reutilizables (`nuevo-endpoint`, `debug-error`, `refactor-seguro`).
- `package.json` y `package-lock.json`: workspaces, scripts y dependencias fijadas.
- `AGENTS.md`, `.github/copilot-instructions.md` y `CLAUDE.md`: instrucciones para asistentes.
- `.gitignore`: dependencias, compilados, archivos sensibles y artefactos locales excluidos de Git.

Consultar `AGENTS.md` para convenciones y seguridad. La única funcionalidad de negocio implementada es la API de pedidos; la web todavía no la consume.
