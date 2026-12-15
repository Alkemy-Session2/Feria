import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { crearLimitadorPeticiones, type OpcionesLimitadorPeticiones, type ResultadoLimite } from '../../../src/shared/security/limitadorPeticiones.js';

/*
 * Limitador de peticiones por clave (D-08 y D-15): ventana fija, capacidad acotada, barrido de
 * vencidas como máximo una vez por minuto (y siempre que está lleno) y expulsión de la clave más
 * antigua. Usa un reloj controlado: ninguna prueba espera tiempo real.
 */

const MINUTO = 60_000;
const VENTANA = 15 * MINUTO;

/** Reloj manual, en milisegundos. */
function crearReloj(inicio = 1_000_000) {
  let momento = inicio;
  return {
    ahora: (): number => momento,
    avanzar(ms: number): void {
      momento += ms;
    },
  };
}

function crear(opciones: Partial<OpcionesLimitadorPeticiones> = {}, reloj = crearReloj()) {
  const limitador = crearLimitadorPeticiones({ maximo: 3, ventanaMs: VENTANA, capacidad: 100, ahora: reloj.ahora, ...opciones });
  return { limitador, reloj };
}

const PERMITIDA: ResultadoLimite = { permitida: true };

describe('Limitador de peticiones: ventana fija por clave', () => {
  test('cada clave tiene su propio contador', () => {
    const { limitador } = crear({ maximo: 1 });

    assert.deepEqual(limitador.consumir('127.0.0.1'), PERMITIDA);
    assert.equal(limitador.consumir('127.0.0.1').permitida, false);
    assert.deepEqual(limitador.consumir('::1'), PERMITIDA);
    assert.deepEqual(limitador.consumir('desconocido'), PERMITIDA);
  });
});

describe('Limitador de peticiones: limpieza y memoria', () => {
  test('lleno y sin vencidas: expulsa la clave más antigua por orden de inserción', () => {
    const { limitador, reloj } = crear({ maximo: 1, capacidad: 3 });

    limitador.consumir('primera');
    reloj.avanzar(1);
    limitador.consumir('segunda');
    reloj.avanzar(1);
    limitador.consumir('tercera');
    // Una petición rechazada de la primera no cambia su lugar en el orden.
    assert.equal(limitador.consumir('primera').permitida, false);

    limitador.consumir('cuarta');

    assert.equal(limitador.tamano, 3);
    assert.deepEqual(limitador.consumir('primera'), PERMITIDA, 'la más antigua fue expulsada');
    assert.equal(limitador.consumir('tercera').permitida, false, 'las demás conservan su contador');
  });
});
