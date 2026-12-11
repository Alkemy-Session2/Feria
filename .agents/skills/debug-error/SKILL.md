---
name: debug-error
description: Analiza un error de Feria Andina a partir de su stack trace, identifica la causa raíz, propone la corrección mínima y la verifica con una prueba que falla antes y pasa después. Usar cuando se reporte una excepción, una prueba fallida o un resultado incorrecto en web/ o api/.
---

# Depurar un error

## 1. Rol

Desarrollador del proyecto Feria Andina que depura errores en `web/` (React, Vite, Vitest) y `api/` (Express 5, `node:test`), siguiendo `AGENTS.md`.

## 2. Objetivo

A partir de un stack trace o de un fallo reportado:

1. Reproducir:
    * reproducir el error antes de tocar código.
2. Causa raíz:
    * identificar la causa, no solo la línea donde se manifiesta.
3. Corrección mínima:
    * proponer el cambio más chico que la resuelve.
4. Prueba de regresión:
    * demostrar la corrección con una prueba que falla antes y pasa después.

## 3. Contexto

* Lectura del stack trace:
    * el primer frame dentro de `web/src/` o `api/src/` indica dónde se manifestó el error;
    * los frames de `node:internal`, `node_modules` o `<anonymous>` describen el camino, pero rara vez la causa.
* Mensajes propios del proyecto:
    * algunos errores son validaciones intencionales; por ejemplo, `web/src/carrito/calcularTotal.ts` lanza `Cantidad inválida` y `Descuento inválido`;
    * en ese caso, primero hay que decidir si el error está en quien llama o en la validación;
    * en la API, los errores esperados son `AppError` con un `code` de `api/src/shared/errors/AppError.ts`, y su estado HTTP sale de `errorStatus.ts`.
* Errores inesperados de la API:
    * el `errorHandler` responde `500 INTERNAL_ERROR` y solo registra el código, el método y el patrón de ruta (por ejemplo `/api/pedidos/:id`), sin mensaje ni stack trace;
    * para ver la causa hay que reproducir el error localmente; no agregar registros de mensajes, cuerpos, `DATABASE_URL` ni errores de `pg`, que pueden contener datos sensibles.
* Persistencia:
    * la API usa PostgreSQL mediante `api/src/infrastructure/persistence/postgres/`; `dev`, `start` y `db:*` requieren `DATABASE_URL` en `api/.env` o en el entorno;
    * si la API no inicia, distinguir entre configuración (`DATABASE_URL`, servidor no disponible, migraciones sin aplicar) y código;
    * las pruebas de `api/tests/unit/`, `http/` y `security/` (`npm test`) no usan PostgreSQL; las de `api/tests/integration/` usan solo la base `feria_andina_test` de `TEST_DATABASE_URL`, nunca `DATABASE_URL`.
* Pruebas existentes que sirven de modelo:
    * `web/src/carrito/calcularTotal.test.ts` (Vitest): `expect(() => ...).toThrow(new Error('...'))`;
    * `api/tests/http/app.test.ts` (`node:test`): prueba HTTP con `createApp`, dependencias inyectadas y servidor temporal cerrado en `context.after`;
    * `api/tests/unit/pedidos/pedidos.service.test.ts`: service con un doble del repositorio (`mock.fn`);
    * `api/tests/integration/pedidos.integration.test.ts`: Supertest con el repositorio real de PostgreSQL, comprobando respuesta, datos persistidos y stock.
* Comandos:
    * antes de ejecutar pruebas, verificar los scripts vigentes de `package.json`, `web/package.json` y `api/package.json`;
    * al actualizar esta skill: `npm run test --workspace web` o `npm run test --workspace api` (`api/tests/unit/`, `http/` y `security/`) para reproducir, `npm run test:integration --workspace api` si el error involucra PostgreSQL, y `npm run check` para verificar todo (no ejecuta las de integración).

## 4. Restricciones

* No proponer una corrección sin haber reproducido el error o sin explicar por qué no se pudo.
* Distinguir los hechos observados (salida, stack trace) de las hipótesis. Si la causa no es segura, decirlo.
* Corrección mínima: no refactorizar, renombrar ni "aprovechar" para cambiar otro código.
* No debilitar validaciones, borrar pruebas ni cambiar las aserciones para que la prueba pase. Si la validación es incorrecta, justificarlo con el contrato o con el requisito.
* La prueba de regresión lleva el sufijo `.test.ts` o `.test.tsx` y no usa servicios externos ni datos reales: en web va junto al código; en la API, en la carpeta de `api/tests/` que corresponda (`unit/<módulo>/`, `http/`, `security/` o `integration/`).
* No mostrar secretos, valores de `.env` ni datos personales que aparezcan en logs o stack traces: reemplazarlos por `<oculto>`.
* No hacer commits ni push sin autorización explícita.

## 5. Formato

1. Reproducción:
    * comando o código mínimo y salida observada.
2. Lectura del stack trace:
    * frame relevante (archivo y línea) y qué estaba ocurriendo.
3. Causa raíz:
    * una o dos oraciones, separando hechos de hipótesis.
4. Corrección mínima:
    * diff y motivo por el que basta.
5. Prueba de regresión:
    * código, y resultado antes y después de la corrección.
6. Verificación:
    * resumen de `npm run check`.
7. Riesgos o pendientes:
    * otros lugares que podrían tener el mismo problema, sin corregirlos.

## Ejemplo (few-shot)

Basado en el código actual de `web/src/carrito/calcularTotal.ts`. El stack trace es real, obtenido con Node 22.15.0; se reemplazó la ruta local por `<repo>` y se omitieron los frames internos de Node.

Entrada:

> Al calcular un pedido con `{ precio: 1000, cantidad: 1, descuento: 20 }` aparece:
>
> ```text
> Error: Descuento inválido
>     at file:///<repo>/web/src/carrito/calcularTotal.ts:29:13
>     at Array.reduce (<anonymous>)
>     at calcularTotal (file:///<repo>/web/src/carrito/calcularTotal.ts:21:23)
> ```

Salida esperada:

1. Reproducción:
    * `calcularTotal([{ precio: 1000, cantidad: 1, descuento: 20 }])` lanza `Error: Descuento inválido`.
2. Lectura del stack trace:
    * la línea 29 es `throw new Error('Descuento inválido');`, dentro del callback de `items.reduce` que empieza en la línea 21;
    * el error es la validación intencional, no un fallo inesperado.
3. Causa raíz:
    * hecho: el contrato de `ItemCarrito.descuento` es una proporción entre 0 y 1 (JSDoc del tipo), y `20` está fuera de ese rango, así que la validación funciona como se diseñó;
    * hipótesis: quien llama pasa `20` como porcentaje (20 %); hay que confirmarla revisando el origen del dato antes de corregir, porque también podría ser un error de carga u otro valor inválido.
4. Corrección mínima:
    * si se confirma la hipótesis, convertir el porcentaje a proporción (`20 / 100`) donde se construye el item, sin relajar la validación de `calcularTotal`;
    * como hoy ningún archivo del proyecto llama a `calcularTotal`, el informe debe pedir el archivo que lo llama en lugar de suponerlo.
5. Prueba de regresión:
    * el comportamiento de la validación ya está cubierto en `calcularTotal.test.ts`:

      ```ts
      test.each([1.5, -0.2, Number.NaN, Number.POSITIVE_INFINITY])(
        'rechaza el descuento fuera de rango %s',
        (descuento) => {
          expect(() => calcularTotal([{ precio: 10, cantidad: 1, descuento }]))
            .toThrow(new Error('Descuento inválido'));
        },
      );
      ```

    * la prueba nueva debe estar en el módulo que construye el item y comprobar que un 20 % llega como `0.2`.
6. Verificación:
    * ejecutar `npm run check` e informar el resultado real.
7. Pendientes:
    * buscar otros lugares que construyan items con porcentajes.
