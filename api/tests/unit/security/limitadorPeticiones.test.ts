import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  crearLimitadorPeticiones,
  INTERVALO_BARRIDO_MS,
  type OpcionesLimitadorPeticiones,
  type ResultadoLimite,
} from '../../../src/shared/security/limitadorPeticiones.js';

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

function rechazada(segundos: number): ResultadoLimite {
  return { permitida: false, reintentarEnSegundos: segundos };
}

describe('Limitador de peticiones: ventana fija por clave', () => {
  test('la primera petición se permite', () => {
    const { limitador } = crear();

    assert.deepEqual(limitador.consumir('a'), PERMITIDA);
    assert.equal(limitador.tamano, 1);
  });

  test('permite hasta el máximo y rechaza la siguiente', () => {
    const { limitador } = crear({ maximo: 20 });

    for (let indice = 0; indice < 20; indice += 1) {
      assert.deepEqual(limitador.consumir('a'), PERMITIDA, `petición ${indice + 1}`);
    }

    assert.deepEqual(limitador.consumir('a'), rechazada(900));
    assert.deepEqual(limitador.consumir('a'), rechazada(900), 'sigue rechazando dentro de la ventana');
  });

  test('con máximo 1, solo la primera pasa', () => {
    const { limitador } = crear({ maximo: 1 });

    assert.deepEqual(limitador.consumir('a'), PERMITIDA);
    assert.equal(limitador.consumir('a').permitida, false);
  });

  test('la ventana se renueva al vencer, y el borde exacto ya pertenece a la ventana nueva', () => {
    const { limitador, reloj } = crear();

    for (let indice = 0; indice < 3; indice += 1) {
      limitador.consumir('a');
    }

    reloj.avanzar(VENTANA - 1);
    assert.deepEqual(limitador.consumir('a'), rechazada(1), '1 ms antes del fin todavía rechaza');

    reloj.avanzar(1);
    assert.deepEqual(limitador.consumir('a'), PERMITIDA, 'en el instante exacto del fin se renueva');
    assert.deepEqual(limitador.consumir('a'), PERMITIDA);
    assert.deepEqual(limitador.consumir('a'), PERMITIDA);
    assert.deepEqual(limitador.consumir('a'), rechazada(900), 'la ventana nueva empieza en el renuevo');
  });

  test('Retry-After: segundos enteros hasta el fin de la ventana, redondeando hacia arriba', () => {
    const { limitador, reloj } = crear({ maximo: 1 });

    limitador.consumir('a');
    assert.deepEqual(limitador.consumir('a'), rechazada(900));

    reloj.avanzar(1);
    assert.deepEqual(limitador.consumir('a'), rechazada(900), '899,999 s se redondea a 900');

    reloj.avanzar(999);
    assert.deepEqual(limitador.consumir('a'), rechazada(899), '899 s exactos');

    reloj.avanzar(VENTANA - 1000 - 1);
    assert.deepEqual(limitador.consumir('a'), rechazada(1), 'nunca menos de 1 segundo');
  });

  test('una petición rechazada no extiende la ventana', () => {
    const { limitador, reloj } = crear({ maximo: 1 });

    limitador.consumir('a');

    for (let minuto = 0; minuto < 14; minuto += 1) {
      reloj.avanzar(MINUTO);
      assert.equal(limitador.consumir('a').permitida, false);
    }

    reloj.avanzar(MINUTO);
    assert.deepEqual(limitador.consumir('a'), PERMITIDA);
  });

  test('cada clave tiene su propio contador', () => {
    const { limitador } = crear({ maximo: 1 });

    assert.deepEqual(limitador.consumir('127.0.0.1'), PERMITIDA);
    assert.equal(limitador.consumir('127.0.0.1').permitida, false);
    assert.deepEqual(limitador.consumir('::1'), PERMITIDA);
    assert.deepEqual(limitador.consumir('desconocido'), PERMITIDA);
  });

  test('dos instancias no comparten estado', () => {
    const reloj = crearReloj();
    const sesion = crear({ maximo: 1 }, reloj).limitador;
    const pedidos = crear({ maximo: 1 }, reloj).limitador;

    assert.deepEqual(pedidos.consumir('a'), PERMITIDA);
    assert.equal(pedidos.consumir('a').permitida, false);
    assert.deepEqual(sesion.consumir('a'), PERMITIDA);
    assert.equal(sesion.tamano, 1);
  });
});

describe('Limitador de peticiones: limpieza y memoria', () => {
  test('el barrido periódico borra las vencidas como máximo una vez por minuto', () => {
    const { limitador, reloj } = crear({ ventanaMs: 10_000 });

    limitador.consumir('a');
    limitador.consumir('b');
    reloj.avanzar(30_000);
    limitador.consumir('c');
    assert.equal(limitador.tamano, 3, 'a y b vencieron, pero no pasó un minuto desde el último barrido');

    reloj.avanzar(INTERVALO_BARRIDO_MS - 30_000 - 1);
    limitador.consumir('e');
    assert.equal(limitador.tamano, 4, '1 ms antes del minuto todavía no barre: a, b y c vencidas siguen guardadas');

    reloj.avanzar(1);
    limitador.consumir('d');
    assert.equal(limitador.tamano, 2, 'al cumplirse el minuto borra a, b y c; quedan e (vigente) y d');
  });

  test('una clave vencida se reinicia al consultarla, aunque no haya barrido', () => {
    const { limitador, reloj } = crear({ maximo: 1, ventanaMs: 10_000 });

    limitador.consumir('a');
    reloj.avanzar(10_000);

    assert.deepEqual(limitador.consumir('a'), PERMITIDA);
    assert.equal(limitador.tamano, 1);
  });

  test('nunca guarda más claves que la capacidad', () => {
    const { limitador } = crear({ capacidad: 50 });

    for (let indice = 0; indice < 10_000; indice += 1) {
      limitador.consumir(`clave-${indice}`);
      assert.ok(limitador.tamano <= 50);
    }

    assert.equal(limitador.tamano, 50);
  });

  test('capacidad 1: cada clave nueva reemplaza a la anterior', () => {
    const { limitador } = crear({ maximo: 1, capacidad: 1 });

    limitador.consumir('a');
    assert.equal(limitador.consumir('a').permitida, false);
    limitador.consumir('b');
    assert.equal(limitador.tamano, 1);
    assert.deepEqual(limitador.consumir('a'), PERMITIDA, 'a fue expulsada y empieza de cero');
  });

  test('lleno: primero borra las vencidas, aunque no haya pasado un minuto', () => {
    const { limitador, reloj } = crear({ maximo: 1, capacidad: 3, ventanaMs: 10_000 });

    limitador.consumir('vencida-1');
    limitador.consumir('vencida-2');
    reloj.avanzar(5_000);
    limitador.consumir('vigente');
    reloj.avanzar(5_000);

    limitador.consumir('nueva');

    assert.equal(limitador.tamano, 2, 'quedan vigente y nueva');
    assert.equal(limitador.consumir('vigente').permitida, false, 'la vigente conserva su contador');
  });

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

  test('una clave renovada pasa al final del orden de expulsión', () => {
    const { limitador, reloj } = crear({ maximo: 1, capacidad: 2, ventanaMs: 10_000 });

    limitador.consumir('a');
    reloj.avanzar(5_000);
    limitador.consumir('b');
    reloj.avanzar(5_000);
    limitador.consumir('a');

    limitador.consumir('c');

    assert.equal(limitador.consumir('a').permitida, false, 'a, renovada, sigue guardada');
    assert.deepEqual(limitador.consumir('b'), PERMITIDA, 'b era la más antigua y fue expulsada');
  });

  test('no crece sin límite con claves que vencen, aun con capacidad alta', () => {
    const { limitador, reloj } = crear({ capacidad: 10_000, ventanaMs: MINUTO });

    for (let ronda = 0; ronda < 20; ronda += 1) {
      for (let indice = 0; indice < 100; indice += 1) {
        limitador.consumir(`ronda-${ronda}-${indice}`);
      }

      reloj.avanzar(MINUTO);
    }

    assert.ok(limitador.tamano <= 100, `quedan ${limitador.tamano} claves`);
  });
});

describe('Limitador de peticiones: opciones inválidas', () => {
  const invalidos = [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53];

  for (const campo of ['maximo', 'ventanaMs', 'capacidad'] as const) {
    test(`${campo} debe ser un entero positivo`, () => {
      for (const valor of invalidos) {
        assert.throws(() => crear({ [campo]: valor }), RangeError, `${campo}=${valor}`);
      }
    });
  }

  test('usa Date.now si no se inyecta un reloj', () => {
    const limitador = crearLimitadorPeticiones({ maximo: 1, ventanaMs: VENTANA, capacidad: 1 });

    assert.deepEqual(limitador.consumir('a'), PERMITIDA);
    assert.deepEqual(limitador.consumir('a'), rechazada(900));
  });
});
