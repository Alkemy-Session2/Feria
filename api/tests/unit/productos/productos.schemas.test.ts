import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { AppError, type ErrorDetail } from '../../../src/shared/errors/AppError.js';
import { validarFiltroCatalogo } from '../../../src/modules/productos/productos.schemas.js';

const COOPERATIVA_ID = '6f1c2b8e-4a3d-4e7b-9c1a-2d5e8f0a1b23';
const MAXIMO_SEGURO = String(Number.MAX_SAFE_INTEGER);

const LIMITE_INVALIDO = { field: 'limite', message: 'Debe ser un entero entre 1 y 100.' };
const DESPLAZAMIENTO_INVALIDO = { field: 'desplazamiento', message: 'Debe ser un entero entre 0 y 9007199254740991.' };

/** Ejecuta la validación esperando `VALIDATION_ERROR` y devuelve sus `details`. */
function detallesDe(query: unknown): readonly ErrorDetail[] {
  try {
    validarFiltroCatalogo(query);
  } catch (error) {
    assert.ok(error instanceof AppError);
    assert.equal(error.code, 'VALIDATION_ERROR');
    return error.details ?? [];
  }

  assert.fail('Se esperaba VALIDATION_ERROR.');
}

describe('validarFiltroCatalogo: valores válidos', () => {
  test('sin parámetros aplica los valores predeterminados', () => {
    assert.deepEqual(validarFiltroCatalogo({}), { cooperativaId: null, limite: 20, desplazamiento: 0 });
  });

  test('acepta los tres parámetros y los convierte', () => {
    assert.deepEqual(
      validarFiltroCatalogo({ cooperativaId: COOPERATIVA_ID, limite: '5', desplazamiento: '10' }),
      { cooperativaId: COOPERATIVA_ID, limite: 5, desplazamiento: 10 },
    );
  });

  test('normaliza a minúsculas el UUID de la cooperativa', () => {
    assert.equal(validarFiltroCatalogo({ cooperativaId: COOPERATIVA_ID.toUpperCase() }).cooperativaId, COOPERATIVA_ID);
  });

  test('acepta los extremos: limite 1 y 100, desplazamiento 0 y Number.MAX_SAFE_INTEGER', () => {
    assert.equal(validarFiltroCatalogo({ limite: '1' }).limite, 1);
    assert.equal(validarFiltroCatalogo({ limite: '100' }).limite, 100);
    assert.equal(validarFiltroCatalogo({ desplazamiento: '0' }).desplazamiento, 0);
    assert.equal(validarFiltroCatalogo({ desplazamiento: MAXIMO_SEGURO }).desplazamiento, Number.MAX_SAFE_INTEGER);
  });

  test('acepta una query con prototipo nulo, como la que entrega Express', () => {
    const query: Record<string, string> = Object.create(null);
    query.limite = '3';

    assert.equal(validarFiltroCatalogo(query).limite, 3);
  });
});

describe('validarFiltroCatalogo: valores inválidos', () => {
  for (const limite of ['0', '101', '1.5', '1e1', '+5', '-1', ' 5', '5 ', '05', '0x10', '', 'diez', '99999999999999999999']) {
    test(`rechaza limite ${JSON.stringify(limite)}`, () => {
      assert.deepEqual(detallesDe({ limite }), [LIMITE_INVALIDO]);
    });
  }

  for (const desplazamiento of ['-1', '9007199254740992', '1.0', '00', '']) {
    test(`rechaza desplazamiento ${JSON.stringify(desplazamiento)}`, () => {
      assert.deepEqual(detallesDe({ desplazamiento }), [DESPLAZAMIENTO_INVALIDO]);
    });
  }

  for (const cooperativaId of ['no-es-un-uuid', '', `${COOPERATIVA_ID}0`, ` ${COOPERATIVA_ID}`]) {
    test(`rechaza cooperativaId ${JSON.stringify(cooperativaId)}`, () => {
      assert.deepEqual(detallesDe({ cooperativaId }), [{ field: 'cooperativaId', message: 'Debe ser un UUID válido.' }]);
    });
  }

  test('rechaza cada parámetro repetido', () => {
    assert.deepEqual(detallesDe({
      cooperativaId: [COOPERATIVA_ID, COOPERATIVA_ID],
      limite: ['1', '2'],
      desplazamiento: ['0', '0'],
    }), [
      { field: 'cooperativaId', message: 'No puede repetirse.' },
      { field: 'limite', message: 'No puede repetirse.' },
      { field: 'desplazamiento', message: 'No puede repetirse.' },
    ]);
  });

  test('rechaza parámetros desconocidos sin repetir su nombre', () => {
    assert.deepEqual(detallesDe({ cooperativaid: COOPERATIVA_ID, pagina: '2' }), [
      { field: 'query', message: 'Contiene campos no permitidos.' },
    ]);
  });

  test('informa todos los problemas juntos', () => {
    assert.deepEqual(detallesDe({ limite: '0', desplazamiento: '-1', orden: 'nombre' }), [
      LIMITE_INVALIDO,
      DESPLAZAMIENTO_INVALIDO,
      { field: 'query', message: 'Contiene campos no permitidos.' },
    ]);
  });

  test('los mensajes no repiten el valor recibido', () => {
    const detalles = detallesDe({ cooperativaId: 'valor-secreto', limite: 'valor-secreto' });

    assert.ok(detalles.every((detalle) => !detalle.message.includes('valor-secreto')));
  });
});
