# Comparativa M1 · calcularTotal

Comparación de las implementaciones de `calcularTotal(items)` hechas por Claude Code y Codex con el mismo prompt, y de la versión final que se construyó a partir de ellas.

> Este documento fue redactado con Claude Code, que es una de las herramientas evaluadas. Conviene revisarlo de forma independiente.

## Herramientas usadas

| | Claude Code | Codex |
|---|---|---|
| Rama original | `feature/claude-total` (`6e16b6d`) | `feature/codex-total` (`e87f5c6`) |
| Tiempo registrado de la primera versión | 23 s | 30 s |
| Pruebas unitarias creadas | 3 | 4 |
| Verificación que ejecutó la herramienta | Tipos, pruebas y compilación de `web` | `npm run check` (todo el proyecto) |
| Commits automáticos | No | No se puede determinar con Git |

Las dos ramas originales parten de `9041871` (`main`), según `git merge-base`, y cada una tiene un solo commit que modifica únicamente `web/src/carrito/calcularTotal.ts` y `calcularTotal.test.ts`. Se conservan sin cambios como evidencia.

La versión final está en `feature/m1-final`, creada desde `feature/codex-total`. Sus cambios todavía no tienen commit.

## Comparación

### Tabla principal

| Criterio | Claude Code | Codex |
|---|---|---|
| Tiempo hasta una versión aceptable | 23 s. La primera versión ya cumplía el prompt. | 30 s. La primera versión ya cumplía el prompt. |
| Correcciones necesarias para cumplir el prompt | Ninguna. | Ninguna. |
| Mejoras posteriores para la versión final | No aplica: no se usó como base. Para llegar a la versión final le habrían faltado 5 mejoras: validar el descuento y probar el descuento omitido, varios productos, el redondeo hacia arriba y el mensaje de error exacto. | 4, aplicadas en `feature/m1-final`: documentar en español, validar el descuento, probar varios productos y probar el redondeo hacia arriba. |
| Tests | 3 propios. `npm run check`: 4/4 en `web` y 1/1 en `api`. | 4 propios. `npm run check`: 5/5 en `web` y 1/1 en `api`. |
| Fidelidad a AGENTS.md | Cumple todas las reglas aplicables, incluida la documentación en español. Solo verificó `web`. | Cumple el estilo y el alcance, pero no documenta. Verificó todo el proyecto. |

Las dos implementaciones cumplieron el prompt original sin correcciones. Las mejoras posteriores surgieron de la revisión y no eran requisitos del prompt. Los tiempos corresponden solo a la generación; la revisión no se cronometró.

### Resultados originales

**Código** (`git diff feature/claude-total feature/codex-total`):

| Aspecto | Claude Code | Codex |
|---|---|---|
| Lectura del item | Desestructuración: `{ precio, cantidad, descuento = 0 }` | `item.precio`, `item.descuento ?? 0` |
| Documentación | JSDoc en español en el tipo y la función | Ninguna |
| Redondeo | `Math.round((total + Number.EPSILON) * 100) / 100` | Idéntico |
| Validación | `cantidad < 0` → `Error('Cantidad inválida')` | Idéntica |
| Estilo de pruebas | Agrupadas en `describe` | `test` sueltos, como `App.test.tsx` |

**Comportamiento:** las dos implementaciones son equivalentes. Dan el mismo resultado en 200 000 carritos generados con semilla fija y en todos los casos límite probados (ver el [anexo](#anexo-reproducción-de-los-experimentos)). `descuento = 0` y `?? 0` solo difieren ante `null`, que el tipo no admite.

| Entrada | Resultado (ambas) |
|---|---|
| `{ precio: 100, cantidad: 1, descuento: 1.5 }` | `-50` |
| `{ precio: 100, cantidad: 1, descuento: -0.2 }` | `120` |
| `{ precio: 100, cantidad: NaN }` | `NaN` |
| `{ precio: -10, cantidad: 1 }` | `-10` |
| `{ precio: 2.135, cantidad: 1 }` | `2.13` (se esperaba `2.14`) |
| `{ precio: 1.255, cantidad: 3 }` | `3.76` (se esperaba `3.77`) |

**Pruebas:**

| Caso | Claude Code | Codex |
|---|---|---|
| Carrito vacío | Sí | Sí |
| Un producto con descuento | `10.99 × 3`, 15 % → `28.02` | `19.99 × 3`, 15 % → `50.97` |
| Descuento omitido | No | Sí |
| Cantidad negativa | Un item | Dos items, el inválido en segundo lugar |
| Mensaje de error | `toThrow('...')`: basta con que lo contenga | `toThrow(new Error('...'))`: debe ser exacto |
| Varios productos válidos | No | No |
| Redondeo hacia arriba | No (`28.0245` baja) | No (`50.9745` baja) |

**`npm run check`:** se ejecutó en una copia limpia de cada rama (`git archive` + `npm ci`, con Node 22.15.0 y npm 10.9.2).

| Rama | Tipos | Pruebas `web` | Pruebas `api` | Compilación |
|---|---|---|---|---|
| `feature/claude-total` | OK | 4/4 | 1/1 | OK |
| `feature/codex-total` | OK | 5/5 | 1/1 | OK |

### Precisión del redondeo

Las dos implementaciones, y también la versión final, calculan con `number` (coma flotante binaria). Por eso un valor como `2.135` se almacena apenas por debajo del decimal escrito y se redondea hacia abajo.

- **`Number.EPSILON` corrige muy pocos casos.** De los 1 000 000 de valores con medio centavo entre `0.005` y `9999.995`, fallan 65 613 con `EPSILON` y 65 628 sin él. Los 15 corregidos están entre `0.145` y `2.445`. Desde 4 en adelante, sumar `EPSILON` no altera el número.
- **El error también se acumula antes de redondear.** `1.255 × 3` da `3.7649999999999997`, por lo que el total es `3.76` en lugar de `3.77`.

Esta limitación se mantiene a propósito: se pidió no cambiar el mecanismo de redondeo. Quedó documentada en el JSDoc de la función. Para un redondeo monetario exacto habría que calcular en centavos enteros.

### Mejoras posteriores (`feature/m1-final`)

| Cambio | Archivo |
|---|---|
| JSDoc en español para `ItemCarrito`, sus campos y `calcularTotal`, incluidos los errores y la limitación de redondeo | `calcularTotal.ts` |
| Validación: si `descuento` está presente y no es un número finito entre 0 y 1, se lanza `Error('Descuento inválido')` | `calcularTotal.ts` |
| Prueba con varios productos: `[{ 10 × 2 }, { 5.5 × 1, 10 % }]` → `24.95` | `calcularTotal.test.ts` |
| Prueba de redondeo hacia arriba: `10 × 1` con `descuento: 0.0333` da `9.667` → `9.67` | `calcularTotal.test.ts` |
| Prueba de que se aceptan los límites `0` y `1` | `calcularTotal.test.ts` |
| Pruebas de descuentos fuera de rango: `1.5`, `-0.2`, `NaN`, `Infinity` | `calcularTotal.test.ts` |

El redondeo, la validación de cantidad y las pruebas originales de Codex no cambiaron. Con entradas válidas, la versión final da los mismos resultados que la de Codex en los 200 000 carritos del anexo.

**`npm run check` en `feature/m1-final`:** tipos OK; 12/12 pruebas en `web` (11 de `calcularTotal` y 1 de `App`); 1/1 en `api`; compilación de las dos aplicaciones OK.

### Seguridad del repositorio

- `.gitignore` excluye `.env`, `.env.*` (salvo `.env.example`), `node_modules/`, claves (`*.pem`, `*.key`, `*.p12`, `*.pfx`), `.aws/` y `.ssh/`. Se confirmó con `git check-ignore`.
- En `main` y en las ramas originales no hay archivos sensibles versionados. La búsqueda de patrones de credenciales solo encontró las reglas de seguridad de `AGENTS.md` y `.github/copilot-instructions.md`.

## Qué acepté, qué corregí y por qué

### Decisiones

| Decisión | Motivo |
|---|---|
| Tomar Codex como base | El comportamiento es idéntico en las dos, así que decidieron las pruebas: Codex prueba el descuento omitido y el error en un item que no es el primero, y comprueba el mensaje exacto. Además, verificó todo el proyecto. |
| Incorporar la documentación al estilo de Claude Code | Es la única versión que cumplía la regla de documentar en español de AGENTS.md. |
| Mantener el redondeo y documentar su limitación | Cambiarlo excede el alcance de la actividad. La limitación afecta a las dos versiones y no la detectaba ninguna prueba original. |

### Mejoras realizadas

Ninguna era necesaria para cumplir el prompt: surgieron de la revisión.

| Mejora | Justificación |
|---|---|
| JSDoc en español en el tipo y la función | Lo exige AGENTS.md y la base de Codex no lo tenía. También deja la limitación de redondeo visible en el código. |
| Validar el descuento | El prompt define el rango 0–1, pero sin validarlo un descuento de `1.5` da un total de `-50`. `Number.isFinite` rechaza además `NaN`, que no cumple ni `< 0` ni `> 1`. |
| Pruebas de descuento fuera de rango y de los límites | Comprueban que se rechaza lo inválido y que `0` y `1` se siguen aceptando. |
| Prueba con varios productos | Ninguna versión original probaba la suma de más de un item válido. |
| Prueba de redondeo hacia arriba | Los dos casos originales con descuento redondean hacia abajo. Se eligió `9.667` porque no depende de la limitación de coma flotante. |
| Correcciones de este documento | Se corrigió la afirmación de que `Number.EPSILON` "solo corrige valores menores que 2" (llega hasta `2.445`) y la conclusión sobre el descuento (ver la sección siguiente). Además, la comparación aleatoria pasó a usar semilla fija. |

### Mejoras no realizadas

- Calcular en centavos enteros: se pidió conservar el mecanismo de redondeo.
- Validar precios negativos y cantidades `NaN`: no se pidió y quedan fuera del alcance.

## Un caso borde que el prompt no contemplaba

**Descuento fuera del rango 0–1.** El prompt dice que el descuento va de 0 a 1, pero no indica qué hacer si no cumple. Ninguna implementación original lo validaba: `descuento: 1.5` daba `-50` y `descuento: -0.2` daba `120`.

- **Claude Code** lo señaló en su respuesta original: indicó que la función no comprueba que el descuento esté entre 0 y 1 y ofreció agregarlo, sin implementarlo por estar fuera de lo pedido.
- **Codex:** los registros no indican que lo haya señalado.

En `feature/m1-final` se resolvió lanzando `Error('Descuento inválido')`, con el mismo criterio que la cantidad.

## Para qué tarea usaría cada herramienta

La comparación se basa en una sola tarea pequeña, así que estas conclusiones son preliminares.

- **Claude Code:** cambios acotados en los que importan la rapidez, la documentación en español y que se señalen los casos que quedaron fuera del alcance.
- **Codex:** cambios en los que importan las pruebas exhaustivas y verificar el proyecto completo antes de entregar.

En ambos casos conviene revisar la precisión numérica: ninguna de las dos herramientas detectó la limitación del redondeo con coma flotante.

## Anexo: reproducción de los experimentos

Guardar el script fuera del repositorio y ejecutarlo desde la raíz del repositorio, con `feature/m1-final` activa:

```sh
node --experimental-strip-types --no-warnings /ruta/a/experimentos.mjs
```

El script lee las implementaciones originales con `git show` y la final desde el working tree. No modifica archivos del repositorio. Como la semilla es fija, la salida es idéntica en cada ejecución.

<details>
<summary><code>experimentos.mjs</code></summary>

```js
import { execSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = mkdtempSync(join(tmpdir(), 'm1-'));
const cargar = async (rama) => {
  const archivo = join(dir, `${rama.replace('/', '-')}.ts`);
  writeFileSync(archivo, execSync(`git show ${rama}:web/src/carrito/calcularTotal.ts`));
  return (await import(pathToFileURL(archivo).href)).calcularTotal;
};
const claude = await cargar('feature/claude-total');
const codex = await cargar('feature/codex-total');
const final = (await import(pathToFileURL(resolve('web/src/carrito/calcularTotal.ts')).href)).calcularTotal;

// Generador determinista (mulberry32, semilla 2026).
let s = 2026;
const azar = () => {
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// 1. Equivalencia entre las tres versiones con carritos válidos.
let difOriginales = 0;
let difFinal = 0;
for (let i = 0; i < 200000; i++) {
  const items = Array.from({ length: 1 + Math.floor(azar() * 5) }, () => ({
    precio: Math.round(azar() * 100000) / 1000,
    cantidad: Math.floor(azar() * 10),
    ...(azar() < 0.5 ? {} : { descuento: Math.round(azar() * 100) / 100 }),
  }));
  const r = codex(items);
  if (!Object.is(claude(items), r)) difOriginales++;
  if (!Object.is(final(items), r)) difFinal++;
}
console.log('Carritos aleatorios: 200000 | Claude vs Codex:', difOriginales, '| final vs Codex:', difFinal);

// 2. Casos límite.
const casos = [
  [{ precio: 100, cantidad: 1, descuento: 1.5 }],
  [{ precio: 100, cantidad: 1, descuento: -0.2 }],
  [{ precio: 100, cantidad: -0.5 }],
  [{ precio: 100, cantidad: Number.NaN }],
  [{ precio: -10, cantidad: 1 }],
  [{ precio: 2.135, cantidad: 1 }],
  [{ precio: 1.005, cantidad: 1 }],
  [{ precio: 1.255, cantidad: 3 }],
];
for (const items of casos) {
  const r = (f) => { try { return f(items); } catch (e) { return `Error: ${e.message}`; } };
  console.log(JSON.stringify(items), '-> Claude:', r(claude), '| Codex:', r(codex), '| final:', r(final));
}

// 3. Redondeo de valores con medio centavo: 0.005, 0.015, ..., 9999.995.
const conEpsilon = (t) => Math.round((t + Number.EPSILON) * 100) / 100;
const sinEpsilon = (t) => Math.round(t * 100) / 100;
let fallanCon = 0;
let fallanSin = 0;
const corregidos = [];
const primeros = [];
for (let c = 0; c < 1000000; c++) {
  const texto = `${Math.floor(c / 100)}.${String(c % 100).padStart(2, '0')}5`;
  const valor = Number(texto);
  const esperado = (c + 1) / 100;
  const okCon = conEpsilon(valor) === esperado;
  const okSin = sinEpsilon(valor) === esperado;
  if (!okCon) {
    fallanCon++;
    if (primeros.length < 3) primeros.push(`${texto} -> ${conEpsilon(valor)}`);
  }
  if (!okSin) fallanSin++;
  if (okCon && !okSin) corregidos.push(texto);
}
console.log('Valores .xx5 probados: 1000000 | fallan con EPSILON:', fallanCon, '| sin EPSILON:', fallanSin);
console.log('Corregidos por EPSILON:', corregidos.length, '->', corregidos.join(', '));
console.log('Primeros fallos con EPSILON:', primeros.join('; '));
```

</details>

Salida esperada (`JSON.stringify` muestra `NaN` como `null`):

```text
Carritos aleatorios: 200000 | Claude vs Codex: 0 | final vs Codex: 0
[{"precio":100,"cantidad":1,"descuento":1.5}] -> Claude: -50 | Codex: -50 | final: Error: Descuento inválido
[{"precio":100,"cantidad":1,"descuento":-0.2}] -> Claude: 120 | Codex: 120 | final: Error: Descuento inválido
[{"precio":100,"cantidad":-0.5}] -> Claude: Error: Cantidad inválida | Codex: Error: Cantidad inválida | final: Error: Cantidad inválida
[{"precio":100,"cantidad":null}] -> Claude: NaN | Codex: NaN | final: NaN
[{"precio":-10,"cantidad":1}] -> Claude: -10 | Codex: -10 | final: -10
[{"precio":2.135,"cantidad":1}] -> Claude: 2.13 | Codex: 2.13 | final: 2.13
[{"precio":1.005,"cantidad":1}] -> Claude: 1.01 | Codex: 1.01 | final: 1.01
[{"precio":1.255,"cantidad":3}] -> Claude: 3.76 | Codex: 3.76 | final: 3.76
Valores .xx5 probados: 1000000 | fallan con EPSILON: 65613 | sin EPSILON: 65628
Corregidos por EPSILON: 15 -> 0.145, 0.285, 0.565, 0.575, 1.005, 1.015, 1.025, 1.035, 1.255, 1.265, 1.275, 2.155, 2.195, 2.405, 2.445
Primeros fallos con EPSILON: 2.135 -> 2.13; 2.175 -> 2.17; 2.385 -> 2.38
```
