import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { AppError } from '../../../src/shared/errors/AppError.js';
import { crearLimitadorConcurrencia } from '../../../src/shared/security/limitadorConcurrencia.js';

/*
 * Limitador de concurrencia: las tareas son promesas controladas desde la prueba, así que el orden
 * de inicio y de fin es determinista. `asentar` solo deja correr las continuaciones pendientes.
 */

interface Diferido<T> {
  readonly promesa: Promise<T>;
  resolver(valor: T): void;
  rechazar(error: unknown): void;
}

function diferido<T>(): Diferido<T> {
  let resolver!: (valor: T) => void;
  let rechazar!: (error: unknown) => void;
  const promesa = new Promise<T>((resolve, reject) => {
    resolver = resolve;
    rechazar = reject;
  });
  return { promesa, resolver, rechazar };
}

function asentar(): Promise<void> {
  return new Promise((resolve) => {
    setImmediate(resolve);
  });
}

/** Encola `cantidad` tareas controladas y registra en qué orden empiezan. */
function encolar(limitador: ReturnType<typeof crearLimitadorConcurrencia>, cantidad: number) {
  const iniciadas: number[] = [];
  const tareas = Array.from({ length: cantidad }, () => diferido<number>());
  const resultados = tareas.map((tarea, indice) => limitador.ejecutar(() => {
    iniciadas.push(indice);
    return tarea.promesa;
  }));

  return { iniciadas, tareas, resultados };
}

function esServicioOcupado(error: unknown): boolean {
  return error instanceof AppError && error.code === 'SERVICE_BUSY';
}

describe('crearLimitadorConcurrencia', () => {
  test('nunca ejecuta más de dos operaciones a la vez', async () => {
    const limitador = crearLimitadorConcurrencia({ maximoActivas: 2, maximoEnCola: 8 });
    const { iniciadas, tareas, resultados } = encolar(limitador, 5);
    await asentar();

    assert.deepEqual(iniciadas, [0, 1]);
    assert.equal(limitador.activas, 2);
    assert.equal(limitador.enCola, 3);

    tareas[0]?.resolver(0);
    await asentar();
    assert.deepEqual(iniciadas, [0, 1, 2]);
    assert.equal(limitador.activas, 2);
    assert.equal(limitador.enCola, 2);
    assert.equal(await resultados[0], 0);

    tareas.forEach((tarea, indice) => {
      tarea.resolver(indice);
    });
    assert.deepEqual(await Promise.all(resultados), [0, 1, 2, 3, 4]);
    assert.equal(limitador.activas, 0);
    assert.equal(limitador.enCola, 0);
  });

  test('rechaza con SERVICE_BUSY cuando la cola está llena, sin ejecutar la tarea', async () => {
    const limitador = crearLimitadorConcurrencia({ maximoActivas: 2, maximoEnCola: 8 });
    const { tareas, resultados } = encolar(limitador, 10);
    await asentar();
    assert.equal(limitador.activas, 2);
    assert.equal(limitador.enCola, 8);

    let ejecutada = false;
    await assert.rejects(limitador.ejecutar(async () => {
      ejecutada = true;
    }), esServicioOcupado);
    assert.equal(ejecutada, false);
    assert.equal(limitador.enCola, 8);

    tareas.forEach((tarea, indice) => {
      tarea.resolver(indice);
    });
    assert.equal((await Promise.all(resultados)).length, 10);
    assert.equal(limitador.activas, 0);
  });

  test('libera el lugar si la tarea falla y propaga su error', async () => {
    const limitador = crearLimitadorConcurrencia({ maximoActivas: 1, maximoEnCola: 1 });
    const { iniciadas, tareas, resultados } = encolar(limitador, 2);
    await asentar();
    const fallo = new Error('fallo controlado');

    tareas[0]?.rechazar(fallo);
    await assert.rejects(resultados[0] as Promise<number>, fallo);
    await asentar();

    assert.deepEqual(iniciadas, [0, 1]);
    tareas[1]?.resolver(1);
    assert.equal(await resultados[1], 1);
    assert.equal(limitador.activas, 0);
  });
});
