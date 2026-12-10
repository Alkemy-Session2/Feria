# Feria Andina

Configuración inicial con dos aplicaciones y npm workspaces. La web solo muestra el nombre del proyecto; la API define `POST /api/pedidos`, `GET /api/pedidos/:id` y `PATCH /api/pedidos/:id/estado` según `docs/modulo2/api-pedidos.md`, pero todavía no tiene persistencia (ver «Desarrollo local»).

## Requisitos e instalación

Node.js `^22.12.0 || ^24.0.0 || >=26.0.0` y npm >=10. El rango de Node respeta los requisitos de Vitest instalado. Ejecutar desde la raíz:

```sh
npm ci
```

El `package-lock.json` raíz fija las versiones de ambas aplicaciones. Usar `npm install` al modificar dependencias.

## Desarrollo local

Ejecutar en terminales separadas:

```sh
npm run dev:web
npm run dev:api
```

Web: `http://127.0.0.1:5173` (Vite elige otro puerto si está ocupado). API: `http://127.0.0.1:3000`. La API acepta `PORT` entre 1 y 65535 mediante el entorno. Ambos servidores escuchan únicamente en la interfaz local.

Limitación actual: la persistencia en PostgreSQL todavía no está implementada, así que `npm run dev:api` y `npm start --workspace api` terminan con un error explícito en lugar de iniciar una API con datos simulados.

## Verificación y compilación

| Comando desde raíz | Resultado |
| --- | --- |
| `npm run typecheck` | Verifica tipos de web y API, incluidas las pruebas |
| `npm test` | Ejecuta Vitest en web y `node:test` mediante `tsx` en API |
| `npm run build` | Compila web en `web/dist/` y API en `api/dist/`, sin pruebas |
| `npm run check` | Ejecuta tipos, pruebas y compilación, deteniéndose si falla un paso |
| `npm run test:watch --workspace web` | Pruebas web en modo observación |
| `npm run test:watch --workspace api` | Pruebas API en modo observación |
| `npm run preview --workspace web` | Sirve localmente la web compilada |
| `npm start --workspace api` | Inicia localmente la API compilada |

Para ejecutar `dev`, `typecheck`, `test` o `build` de una sola aplicación, usar `npm run <script> --workspace web` o `--workspace api`. Compilar antes de `preview` o `start`.

Las pruebas iniciales verifican el encabezado de la web mediante renderizado estático y el `404` de la API mediante un servidor local temporal que se cierra al terminar. No requieren servicios externos ni datos reales.

## Estructura

- `web/`: React, TypeScript, Vite y Vitest; entrada `index.html`, código y pruebas en `src/`.
- `api/`: Node.js, Express y TypeScript; `src/app.ts` crea la aplicación con `createApp`, `src/server.ts` inicia el servidor, `src/modules/` agrupa cooperativas, productos y pedidos, y `src/shared/` contiene errores y middlewares; pruebas junto al código. Diseño en `docs/modulo2/api-pedidos.md`. Configuración de compilación en `tsconfig.build.json`.
- `docs/comparativa-m1.md`: documento reservado para una futura comparativa.
- `package.json` y `package-lock.json`: workspaces, scripts y dependencias fijadas.
- `AGENTS.md`, `.github/copilot-instructions.md` y `CLAUDE.md`: instrucciones para asistentes.
- `.gitignore`: dependencias, compilados, archivos sensibles y artefactos locales excluidos de Git.

Consultar `AGENTS.md` para convenciones y seguridad. No hay funcionalidades de negocio implementadas.
