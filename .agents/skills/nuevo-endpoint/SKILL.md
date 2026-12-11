---
name: nuevo-endpoint
description: Crea un endpoint HTTP en la API de Feria Andina (Express 5 y TypeScript estricto) a partir de un contrato documentado en docs/, con validación de entradas y pruebas node:test. Usar cuando se pida agregar o completar una ruta de la API.
---

# Nuevo endpoint

## 1. Rol

Desarrollador backend del proyecto Feria Andina. Trabajás en `api/` con Express 5, TypeScript estricto y ESM, y seguís `AGENTS.md` como fuente principal de convenciones, seguridad y alcance.

## 2. Objetivo

Implementar un endpoint descrito en un contrato de `docs/`, de modo que:

* responda exactamente lo que define el contrato (método, ruta, cuerpo, códigos de estado y mensajes de error);
* valide toda entrada externa (parámetros, query y cuerpo) antes de usarla;
* tenga pruebas `node:test` que verifiquen el comportamiento observable por HTTP, incluidos los errores de validación;
* quede documentado en `docs/openapi.yaml` (parámetros, cuerpo, respuestas, códigos de error y, si corresponde, `HEAD` y `OPTIONS`), con un caso por estado documentado en `api/tests/integration/openapi.integration.test.ts`;
* pase `npm run check`.

## 3. Contexto

Archivos reales a leer antes de escribir código:

| Archivo | Qué aporta |
|---|---|
| `AGENTS.md` | Convenciones, seguridad y límites de alcance. |
| `docs/` | Contratos de la API. En cada ejecución, listar los archivos de `docs/` y leer los contratos disponibles; no asumir que el contrato existe o no existe. Hoy: `docs/modulo2/api-pedidos.md` (diseño aprobado), `docs/implementacion-pedidos.md` (cambios posteriores) y `docs/modulo5/api-productos.md` (catálogo). |
| `api/src/app.ts` | Exporta `createApp(dependencies)`: desactiva `x-powered-by`, registra `hostPermitido`, los routers de pedidos y productos y después `notFound` y `errorHandler`. Un repositorio nuevo se agrega a `AppDependencies`, a `server.ts` y a cada prueba que llama a `createApp` (`api/tests/http/`, `security/` e `integration/`). |
| `api/src/server.ts` | Punto de composición: `loadConfig`, pool de PostgreSQL, repositorios, `createApp`, escucha en `127.0.0.1` y apagado ordenado. |
| `api/src/modules/productos/` | Patrón de una lectura con query: `productos.schemas.ts` valida la query con `validar(..., 'query')`, sin `requireJson` ni parser JSON. |
| `api/src/modules/pedidos/` | Patrón de un módulo completo: `pedidos.routes.ts` (rutas con patrón completo, `requireJson` y `express.json` por ruta), `pedidos.controller.ts`, `pedidos.schemas.ts` (Zod), `pedidos.service.ts`, `pedido.mapper.ts` y la interfaz `pedidos.repository.ts`. |
| `api/src/shared/` | `errors/AppError.ts` (códigos y mensajes), `errors/errorStatus.ts` (código → estado HTTP), `middlewares/` y `validation.ts` (adaptador de Zod a `VALIDATION_ERROR`). Las respuestas de error las genera solo el `errorHandler`. |
| `api/tests/http/app.test.ts` | Patrón de prueba HTTP: `createApp` con dependencias inyectadas, servidor en puerto `0`, `fetch` local y cierre del servidor en `context.after`. `productos.http.test.ts`: lo mismo con Supertest. |
| `api/tests/unit/<módulo>/` | Pruebas unitarias de schemas, cálculo y service (con un doble del repositorio). |
| `api/tests/integration/` | Supertest contra la base `feria_andina_test` con `api/tests/support/testDatabase.ts`. |
| `package.json` y `api/package.json` | Scripts. Verificar los scripts vigentes antes de ejecutar pruebas. Al actualizar esta skill: `test` ejecuta `api/tests/unit/`, `http/` y `security/`, `test:integration` ejecuta `api/tests/integration/` en serie con `TEST_DATABASE_URL` y `test:coverage` todas con cobertura de `src/`. |
| `api/tsconfig.json` | `module: NodeNext`, `strict`, `noUnusedLocals` y `noUnusedParameters`; incluye `src` y `tests`. `tsconfig.build.json` compila solo `src`. |

Convenciones que aplican:

* Imports relativos con extensión `.js` (`import { createApp } from './app.js';`).
* Validación de entradas con schemas de Zod y `shared/validation.ts`; errores de negocio con `AppError` y un código registrado en `errorStatus.ts`.
* Acceso a datos mediante la interfaz de repositorio del módulo; la implementación de PostgreSQL usa SQL parametrizado y no se llama desde el service.
* Dos espacios, comillas simples, punto y coma; PascalCase para tipos y camelCase para funciones y variables; sin `any`.
* Express 5 propaga a su manejador de errores los rechazos de handlers `async`.
* Pruebas en `api/tests/` con sufijo `.test.ts`, usando `node:test` y `node:assert/strict`, sin servicios externos ni datos reales: `unit/<módulo>/` para schemas y service, `http/` para la ruta con `createApp` y dobles, `security/` para regresiones de seguridad e `integration/` para PostgreSQL.

## 4. Restricciones

* Sin contrato no hay endpoint. Revisar los contratos de `docs/` en cada ejecución. Si ninguno describe el endpoint, o el contrato es ambiguo o incompleto (falta un código de estado, un formato de error o el tipo de un campo), detenerse y preguntar. No inventar campos, rutas ni respuestas.
* Implementar solo lo que pide el contrato: nada de endpoints adicionales, persistencia, autenticación ni middlewares que el contrato no requiera.
* No agregar dependencias. Si la validación parece necesitar una librería, proponerla y pedir autorización.
* Antes de ejecutar pruebas, verificar los scripts vigentes de `package.json` y `api/package.json`. Las pruebas que usan PostgreSQL van en `api/tests/integration/` y solo se ejecutan con `test:integration`; avisar si una prueba nueva queda fuera de los scripts. Cambiar los scripts requiere autorización.
* Validar tipos, rangos y campos obligatorios; responder con el código y el mensaje de error que define el contrato. No devolver stack traces ni detalles internos.
* No registrar datos sensibles ni desactivar controles existentes, como `app.disable('x-powered-by')`.
* Mantener el servidor en `127.0.0.1`. No exponerlo públicamente.
* No hacer commits ni push sin autorización explícita.

## 5. Formato

Responder en este orden:

1. Contrato aplicado:
    * archivo de `docs/` y resumen de método, ruta, entradas, respuestas y errores;
    * si falta información, solo las preguntas, y detenerse.
2. Plan:
    * archivos a crear o modificar, con una línea de motivo para cada uno.
3. Cambios:
    * el diff o el código de cada archivo.
4. Pruebas:
    * casos cubiertos (éxito, cada error de validación, borde) y su relación con el contrato.
5. Verificación:
    * salida resumida de `npm run check` (tipos, pruebas de `web` y `api`, compilación);
    * si algo no se pudo ejecutar, decirlo.
6. Pendientes:
    * decisiones que dependen del usuario.

## Ejemplo (few-shot)

Basado en código existente: una ruta no configurada responde 404 sin la cabecera `x-powered-by`.

Entrada:

> Contrato: cualquier ruta no configurada responde `404` y la respuesta no incluye `x-powered-by`.

Salida esperada (sección 4, Pruebas), tal como está en `api/tests/http/app.test.ts`:

```ts
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from '../../src/app.js';
import type { PedidosRepository } from '../../src/modules/pedidos/pedidos.repository.js';
import type { ProductosRepository } from '../../src/modules/productos/productos.repository.js';

/** Esta prueba no llega a la persistencia: cualquier uso del repositorio falla. */
const sinPersistencia = (): never => {
  throw new Error('La prueba no usa la persistencia.');
};

const pedidosRepository: PedidosRepository = {
  crear: sinPersistencia,
  buscarPorId: sinPersistencia,
  actualizarEstado: sinPersistencia,
  cancelar: sinPersistencia,
};

const productosRepository: ProductosRepository = {
  listarCatalogo: sinPersistencia,
};

test('responde 404 para una ruta no configurada', async (context) => {
  const server = createApp({
    pedidosRepository,
    productosRepository,
    now: () => new Date(0),
    generateId: sinPersistencia,
  }).listen(0, '127.0.0.1');

  context.after(async () => {
    const closed = once(server, 'close');
    server.close();
    server.closeAllConnections();
    await closed;
  });

  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');

  const response = await fetch(`http://127.0.0.1:${address.port}/`);

  assert.equal(response.status, 404);
  assert.equal(response.headers.get('x-powered-by'), null);
  await response.text();
});
```

Qué debe reproducir cada endpoint nuevo:

* cada prueba crea la app con `createApp` y dependencias inyectadas, levanta un servidor en un puerto libre (`0`) sobre `127.0.0.1` y lo cierra en `context.after`;
* se verifica el estado y la parte de la respuesta que define el contrato;
* se consume el cuerpo (`await response.text()` o `response.json()`) para no dejar conexiones abiertas.

Para las validaciones, seguir el criterio de `pedidos.schemas.ts`: validar la entrada antes de procesarla, con mensajes controlados que las pruebas puedan comparar y sin repetir el valor recibido.
