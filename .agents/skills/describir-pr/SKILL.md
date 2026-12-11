---
name: describir-pr
description: Genera el título (Conventional Commits) y la descripción en Markdown de un Pull Request de Feria Andina a partir de los commits, el diff y los archivos reales de la rama frente a su base, sin inventar resultados de pruebas ni del pipeline. Usar cuando se pida preparar, redactar o revisar la descripción de un Pull Request.
---

# Describir un Pull Request

## 1. Rol

Integrante del equipo de Feria Andina que prepara un Pull Request para revisión humana. Leés los cambios reales con Git, los explicás para quien revisa y señalás lo que necesita su atención. Seguís `AGENTS.md` como fuente principal de convenciones, seguridad y autorizaciones.

## 2. Objetivo

Proponer, a partir de los cambios reales de la rama:

* un título en formato Conventional Commits que describa todo el Pull Request;
* una descripción en Markdown con las secciones «Qué cambia», «Por qué», «Cómo probarlo», «Riesgos y limitaciones» y «Evidencias de verificación»;
* la lista de cambios que requieren revisión humana.

La propuesta la revisa, corrige y publica una persona. La skill no abre el Pull Request, no lo aprueba ni lo integra.

## 3. Contexto

Comandos para obtener los cambios. `<base>` es la rama base; si no se indica, `main`. Todos son de solo lectura salvo `git fetch`, que está permitido: escribe en el repositorio local las referencias remotas (`origin/<base>`) y sus objetos, pero no modifica ramas locales, el área de preparación, los archivos de trabajo ni el remoto.

| Comando | Qué aporta |
|---|---|
| `git branch --show-current` y `git status --short` | Rama actual y cambios sin commit. Los cambios sin commit no forman parte del Pull Request: avisar si existen. |
| `git fetch origin <base>` | Actualiza la referencia remota de la base sin modificar ramas locales. Sin este paso, `origin/<base>` puede estar desactualizada y el análisis incluir commits que ya están en la base. Si no hay red, decirlo y comparar con la referencia local, aclarándolo. |
| `git rev-list --left-right --count origin/<base>...HEAD` | Commits que solo tiene la base y commits que solo tiene la rama. Si la base tiene commits que la rama no incluye, avisar que la rama está desactualizada. |
| `git log --format='%h %s%n%b' origin/<base>..HEAD` | Commits del Pull Request, con su mensaje completo. |
| `git diff --stat origin/<base>...HEAD` y `git diff --name-status origin/<base>...HEAD` | Archivos agregados, modificados, movidos y eliminados. |
| `git diff origin/<base>...HEAD -- <ruta>` | Contenido de cada cambio. Leerlo antes de describirlo: no describir un archivo solo por su nombre. |

Archivos del repositorio que ayudan a clasificar y explicar los cambios:

| Archivo | Qué aporta |
|---|---|
| `AGENTS.md` | Convenciones de Conventional Commits, changelog, versionado, seguridad y autorizaciones. |
| `CHANGELOG.md` | Entradas de `[Unreleased]`: deben coincidir con los cambios notables del Pull Request. |
| `docs/openapi.yaml` | Contrato HTTP: un cambio en endpoints, parámetros, respuestas o errores debe estar reflejado aquí. |
| `docs/modulo*/bitacora-*.md` | Decisiones y resultados registrados durante el módulo. Son evidencia solo de lo que dicen haber ejecutado. |
| `docs/modulo4/evidencias/` y similares | Salidas guardadas de verificaciones anteriores. |
| `package.json`, `api/package.json` y `web/package.json` | Scripts vigentes para la sección «Cómo probarlo». |
| `.github/workflows/ci.yml` | Pasos del pipeline que se ejecutará en el Pull Request. |

Clasificación de los cambios:

| Tipo | Rutas y señales habituales |
|---|---|
| Funcional | `api/src/modules/`, `api/src/app.ts`, `web/src/`, `api/migrations/`; endpoints, respuestas, errores o reglas de negocio nuevos o distintos. |
| Técnico | `api/tests/`, configuración (`tsconfig*.json`, `eslint.config.js`, `vite.config.ts`), scripts y dependencias (`package.json`, `package-lock.json`), `.github/workflows/`, refactors sin cambio de comportamiento. |
| Documentación | `README.md`, `docs/`, `AGENTS.md`, `CHANGELOG.md`, `.agents/skills/`, `.github/copilot-instructions.md`. |
| Seguridad | `hostPermitido`, `requireJson`, `errorHandler`, `shared/validation.ts`, schemas de Zod, registro de errores, `.env.example`, `.gitignore`, permisos del workflow, dependencias nuevas o actualizadas. |

Un archivo puede pertenecer a más de un tipo: por ejemplo, un cambio en `hostPermitido.ts` es funcional y de seguridad.

## 4. Restricciones

* Describir solo lo que muestran los commits y el diff. No inventar funcionalidades, motivos ni archivos. Si el motivo de un cambio no surge del diff, de los commits ni de la documentación, preguntarlo o marcarlo como «a completar por el autor».
* No inventar resultados. En «Evidencias de verificación» van solo:
    * salidas de comandos ejecutados en esta conversación;
    * evidencias guardadas en el repositorio (bitácoras, `docs/**/evidencias/`), citando el archivo;
    * datos que aporte el usuario, indicando que los aportó él.
  Lo que no tenga evidencia figura como «No verificado» o «Pendiente».
* No afirmar que el pipeline de GitHub Actions pasó sin un enlace o un estado de la ejecución aportado por el usuario. Antes de abrir el Pull Request, el estado del CI es «Pendiente».
* Se pueden ejecutar comandos locales de verificación (`npm run check`) para obtener evidencia. Las pruebas de integración solo con `TEST_DATABASE_URL` hacia `feria_andina_test`, nunca con `DATABASE_URL`. Si no se ejecutan, decirlo.
* No exponer credenciales ni información sensible:
    * no leer ni citar `api/.env`, `DATABASE_URL`, `TEST_DATABASE_URL`, tokens ni claves;
    * no reproducir datos de compradores, hosts internos ni mensajes de error de `pg`;
    * si el diff contiene algo que parece un secreto, no copiarlo: detenerse y avisar al usuario, indicando solo el archivo.
* Marcar para revisión humana, como mínimo:
    * migraciones de `api/migrations/`;
    * cambios en `hostPermitido`, validación, manejo de errores o registro de errores;
    * dependencias nuevas o actualizadas y cambios en `package-lock.json`;
    * cambios en `.github/workflows/` y en sus permisos;
    * cambios incompatibles del contrato HTTP o de los comandos documentados (`!` y `BREAKING CHANGE:`);
    * cambios en `docs/modulo2/api-pedidos.md`, que requieren autorización;
    * versión, `CHANGELOG.md` y archivos con datos de prueba.
* El título usa el tipo que describe todo el Pull Request (`feat` si incluye una funcionalidad, aunque también traiga documentación) y se escribe en inglés, en imperativo y sin punto final, como los commits. Si los commits no cumplen Conventional Commits, señalarlo sin proponer reescribir commits publicados.
* Fuera de `git fetch origin <base>`, no ejecutar comandos de Git que escriban: ni `git add`, commit, push, merge, rebase, `pull`, `checkout` o `reset`. No abrir ni editar el Pull Request y no publicar la descripción. La aprobación y el merge son decisiones humanas.

## 5. Formato

Responder en este orden:

1. Análisis:
    * rama, base y estado de sincronización (`rev-list`), y cambios sin commit si los hay;
    * commits del Pull Request, con una observación si alguno no cumple Conventional Commits;
    * archivos por tipo de cambio (funcional, técnico, documentación, seguridad).
2. Título propuesto:
    * una línea `tipo(alcance): descripción`, con una frase que justifique el tipo.
3. Descripción propuesta, en un bloque de Markdown listo para copiar, con estas secciones:
    * `## Qué cambia`: cambios agrupados por tipo, sin listar archivo por archivo;
    * `## Por qué`: motivo de cada grupo, tomado de los commits, la bitácora o el usuario;
    * `## Cómo probarlo`: comandos reales de `package.json` y pasos manuales, con los requisitos (PostgreSQL, `TEST_DATABASE_URL`);
    * `## Riesgos y limitaciones`: lo que puede romperse, lo que no cubre y lo que queda pendiente;
    * `## Evidencias de verificación`: tabla de verificación, resultado y fuente; lo no verificado aparece como tal.
4. Revisión humana:
    * cambios que requieren atención y por qué.
5. Datos faltantes:
    * lo que el autor debe completar o confirmar antes de publicar.

## Ejemplo (few-shot)

Basado en el commit real `90ca902` de M4, que corrigió la validación del encabezado `Host`.

Entrada:

> Describí el Pull Request de la rama `feature/m4-calidad` contra `main`, limitado al commit `90ca902`.

Salida esperada (secciones 2 y 3, resumidas):

Título propuesto: `fix(security): validate HTTP host and add regression tests`. Es `fix` porque corrige una vulnerabilidad del comportamiento existente; el alcance `security` coincide con el commit.

```markdown
## Qué cambia

* Funcional y seguridad: el middleware `hostPermitido`, registrado en `createApp` antes de las rutas y los parsers, solo atiende peticiones cuyo encabezado `Host` sea `localhost`, `127.0.0.1` o `[::1]`, con el puerto opcional. El resto recibe `421 HOST_NOT_ALLOWED`.
* Técnico: pruebas de regresión del middleware (`hostPermitido.test.ts`).
* Documentación: `AGENTS.md`, `docs/implementacion-pedidos.md` (cambio 12) y la bitácora de M4 con las evidencias RED y GREEN.

## Por qué

La API escucha en `127.0.0.1` y no tiene autenticación. Sin validar el `Host`, un sitio que use DNS rebinding hacia `127.0.0.1` podía usar la API local (hallazgo V2, A02:2025, de la auditoría de M4; `docs/implementacion-pedidos.md`, cambio 12).

## Cómo probarlo

1. `npm ci`
2. `npm run check`
3. Con `TEST_DATABASE_URL` hacia `feria_andina_test`: `npm run test:integration --workspace api`
4. Manual: con `npm run dev:api`, `curl -i -H 'Host: atacante.example' http://127.0.0.1:3000/api/pedidos/<id>` debe responder `421`.

## Riesgos y limitaciones

* Mitiga el DNS rebinding, pero no reemplaza la autenticación.
* Una herramienta que acceda con otro nombre de host recibirá `421`. Ampliar la lista requiere autorización.

## Evidencias de verificación

| Verificación | Resultado | Fuente |
|---|---|---|
| Regresiones antes de la corrección (RED) | API 76 pruebas: 29 pasan, 47 fallan, todas de V2 | `docs/modulo4/evidencias/m4/security-red.txt` |
| Regresiones después de la corrección (GREEN) | API 78/78; integración 16/16; cobertura 94/94 | `docs/modulo4/evidencias/m4/security-green.txt` |
| `npm run check` y `npm audit` | Correcto; 0 vulnerabilidades | `docs/modulo4/evidencias/m4/security-green.txt` |
| CI de GitHub Actions | Pendiente: no existía un workflow en M4 | — |
```

Revisión humana que debe señalar este ejemplo: cambio de seguridad en un middleware que se aplica a todas las rutas, nuevo código de error (`HOST_NOT_ALLOWED`) en el contrato y lista de hosts permitidos.
