# Feria Andina · Guía rápida 0.2.0

**Desde la raíz.** Node 22.13+ de la rama 22, 24.x o 26+, npm 10+ y PostgreSQL. Ver [configuración](../README.md#configuración). No copiar secretos en prompts.

| Objetivo | Comando |
|---|---|
| Instalar el lockfile | `npm ci` |
| Preparar desarrollo con autorización | `npm run db:migrate -w api` y `npm run db:seed -w api` |
| Levantar en dos terminales | `npm run dev:api` y `npm run dev:web` |
| Lint, tipos, pruebas sin base, build y OpenAPI | `npm run check` |
| Integración y contrato | `npm run test:integration -w api` |
| Instalar navegador | `npm exec -w web -- playwright install --only-shell chromium` |
| Probar 360, 768 y 1440 px | `npm run test:e2e -w web` |
| Revisar entrega | `npm audit`, `git diff --check`, `git status --short` |

**Datos.** Solo `TEST_DATABASE_URL` hacia `feria_andina_test` para integración y E2E. Vacían tablas. Ejecutar en serie. El panel requiere `SEED_USUARIOS_CLAVE` antes del seed local. Vite usa 5173 y los recorridos usan 15173.

## Prompts reutilizables

| Skill | Pedido de ejemplo |
|---|---|
| [nuevo-endpoint](../.agents/skills/nuevo-endpoint/SKILL.md) | «Contrastá la ruta autorizada con OpenAPI. Probá 401, acceso cruzado y cada estado documentado». |
| [debug-error](../.agents/skills/debug-error/SKILL.md) | «Reproducí la primera aserción fallida en la versión del runner. Mostrá RED y GREEN con la misma prueba». |
| [refactor-seguro](../.agents/skills/refactor-seguro/SKILL.md) | «Medí la línea base y extraé solo la pieza indicada. Conservá contratos, errores y redondeo». |
| [describir-pr](../.agents/skills/describir-pr/SKILL.md) | «Contrastá la rama con main. Separá cambios locales, evidencia del SHA remoto y riesgos. No publiques». |

## Controles contra errores de IA

- [AGENTS.md](../AGENTS.md) exige SQL parametrizado, Zod, transacciones y autorización por sesión. Un ID en el cuerpo nunca autoriza operaciones privadas.
- No registrar cookies, claves, hashes, datos del comprador ni errores crudos de PostgreSQL. Conservar Host y Origin.
- No confundir centavos con pesos ni puntos básicos con porcentajes. Redondear una sola vez al final.
- No ocultar una prueba roja. Verificar la versión del servidor y la restricción exacta. Un check local verde no demuestra CI en main.
- Revisar el diff. Git de escritura, aprobaciones, merge, tags y publicación quedan en manos humanas.
