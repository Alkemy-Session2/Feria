---
name: refactor-seguro
description: Mejora la estructura de código existente de Feria Andina sin cambiar su comportamiento observable, conservando las pruebas existentes y las convenciones del repositorio. Usar cuando se pida simplificar, reorganizar, renombrar o extraer código en web/ o api/.
---

# Refactor seguro

## 1. Rol

Desarrollador del proyecto Feria Andina responsable de mejorar la legibilidad y la estructura del código de `web/` y `api/` sin alterar lo que hace, siguiendo `AGENTS.md`.

## 2. Objetivo

Aplicar una mejora estructural acotada (simplificar, renombrar, extraer o reorganizar) de modo que:

* el comportamiento observable sea idéntico: mismos resultados, mismos errores con los mismos mensajes, mismas respuestas HTTP;
* las pruebas existentes pasen sin modificarlas;
* el código resultante respete las convenciones del repositorio.

## 3. Contexto

* Convenciones (`AGENTS.md`):
    * TypeScript estricto y ESM; dos espacios, comillas simples, punto y coma;
    * PascalCase para componentes y tipos, camelCase para funciones y variables;
    * imports relativos de la API con `.js`;
    * sin `any`, sin código muerto y sin abstracciones prematuras;
    * documentación en español.
* Red de seguridad, las pruebas existentes:
    * web: `web/src/App.test.tsx` y `web/src/carrito/calcularTotal.test.ts` (Vitest);
    * API sin PostgreSQL (`npm test`): `api/tests/unit/pedidos/` (schemas, cálculo y service), `api/tests/unit/productos/` (schemas y service), `api/tests/http/` (`app.test.ts` y `productos.http.test.ts`) y `api/tests/security/hostPermitido.test.ts`;
    * API, integración (`npm run test:integration --workspace api`, requiere `TEST_DATABASE_URL`): `api/tests/integration/`: `pedidos.integration.test.ts`, con el control de stock, rollback y concurrencia, y `productos.integration.test.ts`, con el catálogo;
    * al actualizar esta skill, las pruebas cubrían solo los casos aprobados en M4 (`docs/modulo4/bitacora-m4.md`); `GET /api/pedidos/:id`, varios errores 422, middlewares, configuración, pool y seed no tenían pruebas, así que antes de refactorizarlos hay que agregar pruebas que fijen el comportamiento actual.
* Arquitectura de la API (`AGENTS.md` y `docs/implementacion-pedidos.md`):
    * capas en `api/src/modules/<funcionalidad>/`, con los services independientes de Express y de PostgreSQL;
    * `api/src/infrastructure/` para configuración y persistencia, y `api/src/shared/` para errores, middlewares y validación;
    * un refactor no mueve lógica de negocio a la infraestructura ni cambia contratos de repositorio, códigos de error, SQL ni migraciones ya aplicadas.
* Compilación estricta:
    * `web/tsconfig.json` y `api/tsconfig.json` activan `strict`, `noUnusedLocals` y `noUnusedParameters`, así que el compilador detecta variables o parámetros que queden sin uso.
* Verificación:
    * antes de ejecutar pruebas, verificar los scripts vigentes de `package.json`, `web/package.json` y `api/package.json`;
    * al escribir esta skill, `npm run check` ejecutaba tipos, pruebas y compilación de las dos aplicaciones, sin las pruebas de integración; si el refactor toca la API, ejecutar también `npm run test:integration --workspace api`.

## 4. Restricciones

* No cambiar el comportamiento. Esto incluye los mensajes de error, el orden de las validaciones, el redondeo y las respuestas HTTP. Si el refactor obliga a cambiar algún comportamiento, detenerse y consultar.
* No modificar, borrar ni saltear pruebas existentes. Si una prueba falla, el refactor está mal. Solo se pueden agregar pruebas que fijen el comportamiento actual, antes de refactorizar, cuando la cobertura no alcance.
* Ejecutar las pruebas antes y después del cambio; informar las dos ejecuciones.
* Cambios pequeños y de un solo propósito. No mezclar el refactor con correcciones de errores ni con funcionalidades nuevas: reportarlas como pendientes.
* No agregar dependencias, configuraciones ni archivos fuera del alcance pedido.
* No cambiar APIs públicas (nombres exportados, firmas, tipos exportados) salvo que el pedido lo indique.
* No hacer commits ni push sin autorización explícita.

## 5. Formato

1. Alcance:
    * archivos y motivo del refactor (qué se mejora y por qué).
2. Línea base:
    * resultado de las pruebas antes del cambio.
3. Cambios:
    * diff.
4. Equivalencia:
    * por qué el comportamiento es el mismo (casos especiales: valores omitidos, `null`, errores, orden de evaluación).
5. Verificación:
    * resultado de las pruebas existentes sin cambios y de `npm run check`.
6. Pendientes:
    * errores o mejoras detectadas fuera de alcance, sin aplicarlos.

## Ejemplo (few-shot)

Basado en código real del repositorio. Las implementaciones de `calcularTotal` de las ramas `feature/claude-total` y `feature/codex-total` difieren solo en estructura. Pasar de una a otra es un refactor seguro, verificado en `docs/comparativa-m1.md`.

Entrada:

> Reemplazar la desestructuración del callback por acceso explícito a `item`, sin cambiar el comportamiento.
>
> ```ts
> const total = items.reduce((acumulado, { precio, cantidad, descuento = 0 }) => {
>   if (cantidad < 0) {
>     throw new Error('Cantidad inválida');
>   }
>
>   return acumulado + precio * cantidad * (1 - descuento);
> }, 0);
> ```

Salida esperada:

1. Alcance:
    * `calcularTotal.ts`: el acceso explícito a `item` deja claro de dónde sale cada valor.
2. Línea base:
    * pruebas de `calcularTotal.test.ts` en verde.
3. Cambios:

    ```diff
    -  const total = items.reduce((acumulado, { precio, cantidad, descuento = 0 }) => {
    -    if (cantidad < 0) {
    +  const total = items.reduce((acumulado, item) => {
    +    if (item.cantidad < 0) {
           throw new Error('Cantidad inválida');
         }

    -    return acumulado + precio * cantidad * (1 - descuento);
    +    return acumulado + item.precio * item.cantidad * (1 - (item.descuento ?? 0));
       }, 0);
    ```

4. Equivalencia:
    * `descuento = 0` solo reemplaza `undefined`; `?? 0` reemplaza `undefined` y `null`;
    * `ItemCarrito.descuento` es `number | undefined`, así que con entradas tipadas el resultado es el mismo;
    * el mensaje de error y el orden de las operaciones no cambian;
    * `docs/comparativa-m1.md` registra 0 diferencias en 200 000 carritos entre ambas versiones;
    * esa equivalencia se limita al dominio de entradas válidas: carritos tipados como `ItemCarrito[]`, con cantidades no negativas y descuentos entre 0 y 1 u omitidos; fuera de ese dominio no se verificó.
5. Verificación:
    * pruebas existentes sin cambios en verde y `npm run check` correcto;
    * informar los resultados reales de la ejecución.
6. Pendientes:
    * ninguno dentro del alcance;
    * una mejora como validar el descuento cambia el comportamiento, así que no se mezcla con el refactor.
