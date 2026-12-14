# Etapa 1: ajustes finales

Fecha: 2026-12-13. Rama: `feature/mvp-final`, sin commits nuevos (las operaciones de Git las hace el usuario).

Ajustes finales de la Etapa 1 (entorno local, CI en `main`, plan e impacto). No se modificó código de negocio, dependencias ni versiones. Después de los cambios, el YAML del workflow se analiza sin errores y `npm run lint` pasa. No se volvieron a ejecutar `check` ni las pruebas de integración, porque solo cambiaron comentarios y documentación.

## Cambios

### 1. `AGENTS.md`

En la lista de documentos, después de `docs/comparativa-m1.md`, se agregó:

> `docs/diagnostico-mvp.md`: evidencia del relevamiento inicial y de la preparación de la entrega final (Etapa 1). `docs/plan.md`: plan del MVP, con etapas, criterios de aceptación y checklist de entrega. `docs/impacto.md`: mediciones reales del impacto de la IA por tarea.

### 2. `docs/diagnostico-mvp.md`

Se conserva como evidencia de la Etapa 1. Contiene este informe; el diagnóstico completo del primer análisis ya no está en el repositorio, porque se reemplazó a pedido del usuario antes de versionarlo.

### 3. `docs/impacto.md`, tarea T-01

| Campo | Valor |
|---|---|
| Herramienta | Claude Code |
| Tiempo de ejecución | 2 min 57 s de ejecución de comandos |
| Calidad | 239 pruebas aprobadas (web 12, API 131 sin PostgreSQL y 96 de integración), lint y build correctos, OpenAPI válido, 0 vulnerabilidades |
| Veredicto | Aceptado a nivel local; verificación remota pendiente |
| Tiempo de revisión, tiempo total y estimación sin IA | No registrados hasta que el usuario proporcione los datos |

También se completaron tres campos con lo observado en la sesión:

- **Correcciones necesarias:** la revisión humana detectó la afirmación incorrecta sobre la concurrencia.
- **Iteraciones:** 1 ronda de ajustes.
- **Retrabajo:** la corrección en 4 archivos más `AGENTS.md`.

### 4. Corrección sobre la concurrencia

Se eliminó la afirmación de que cada push a `main` tiene garantizada su propia ejecución completa. Aunque `cancel-in-progress` sea `false`, GitHub Actions reemplaza las ejecuciones pendientes del mismo grupo de concurrencia por la más reciente.

| Archivo | Texto corregido |
|---|---|
| `.github/workflows/ci.yml` (solo el comentario) | «En main no se cancela la ejecución en curso. Si llegan varios pushes mientras una corre, GitHub mantiene solo la más reciente como pendiente y cancela las pendientes anteriores del mismo grupo.» |
| `README.md` | «…no todos los commits de `main` tienen garantizada su propia ejecución.» |
| `CHANGELOG.md` | «En `main` no se cancela la ejecución en curso; si se acumulan varios pushes, GitHub conserva solo el más reciente como pendiente.» |

La configuración del workflow no cambió en esta ronda:

- grupo de concurrencia `ci-<evento>-<número de PR o ref>`;
- `cancel-in-progress` solo en Pull Requests;
- check `Verificar`.

## Archivos por commit

| # | Commit | Archivos |
|---|---|---|
| 1 | `ci: run quality checks on pushes to main` | `.github/workflows/ci.yml`, `README.md`, `.github/copilot-instructions.md`, `CHANGELOG.md` y la línea 26 de `AGENTS.md` (CI) |
| 2 | `docs: add MVP plan and stage 1 report` | `docs/plan.md`, `docs/diagnostico-mvp.md` y la línea 16 de `AGENTS.md` (documentos) |
| 3 | `docs: add AI impact measurement log` | `docs/impacto.md` |

Las dos líneas de `AGENTS.md` se pueden separar con `git add -p AGENTS.md`, o incluir el archivo entero en el commit 2.

No se ejecutó ninguna operación de Git. Etapa detenida a la espera de aprobación para continuar.
