import assert from 'node:assert/strict';
import { describe, mock, test } from 'node:test';
import type { ProductoCatalogo, ProductosRepository } from '../../../src/modules/productos/productos.repository.js';
import { createProductosService } from '../../../src/modules/productos/productos.service.js';
import { gestionSinUso } from '../../support/repositorios.js';

const COOPERATIVA_ID = '6f1c2b8e-4a3d-4e7b-9c1a-2d5e8f0a1b23';

function producto(indice: number): ProductoCatalogo {
  return {
    id: `00000000-0000-4000-8000-${String(indice).padStart(12, '0')}`,
    cooperativaId: COOPERATIVA_ID,
    nombre: `Producto ${indice}`,
    precioCentavos: 1000 + indice,
    descuentoPb: 0,
    disponible: true,
  };
}

/** Repositorio falso que devuelve `cantidad` productos y registra la consulta recibida. */
function crearEscenario(cantidad: number) {
  const productos = Array.from({ length: cantidad }, (_, indice) => producto(indice));
  const repositorio = {
    ...gestionSinUso,
    listarCatalogo: mock.fn<ProductosRepository['listarCatalogo']>(async () => productos),
  };

  return { productos, repositorio, service: createProductosService({ now: () => new Date(0), generateId: () => COOPERATIVA_ID, productosRepository: repositorio }) };
}

describe('ProductosService.listarCatalogo', () => {
  test('pide al repositorio un producto más que el límite, con el mismo filtro', async () => {
    const { repositorio, service } = crearEscenario(0);

    await service.listarCatalogo({ cooperativaId: COOPERATIVA_ID, limite: 20, desplazamiento: 40 });

    assert.deepEqual(repositorio.listarCatalogo.mock.calls.map((llamada) => llamada.arguments), [
      [{ cooperativaId: COOPERATIVA_ID, limite: 21, desplazamiento: 40 }],
    ]);
  });

  test('sin el producto extra no hay página siguiente', async () => {
    const { productos, service } = crearEscenario(3);

    const pagina = await service.listarCatalogo({ cooperativaId: null, limite: 3, desplazamiento: 0 });

    assert.deepEqual(pagina, { productos, siguienteDesplazamiento: null });
  });

  test('con el producto extra lo quita y calcula el siguiente desplazamiento', async () => {
    const { productos, service } = crearEscenario(4);

    const pagina = await service.listarCatalogo({ cooperativaId: null, limite: 3, desplazamiento: 6 });

    assert.deepEqual(pagina, { productos: productos.slice(0, 3), siguienteDesplazamiento: 9 });
  });

  test('una página vacía no tiene siguiente', async () => {
    const { service } = crearEscenario(0);

    assert.deepEqual(
      await service.listarCatalogo({ cooperativaId: null, limite: 20, desplazamiento: 1000 }),
      { productos: [], siguienteDesplazamiento: null },
    );
  });

  test('el siguiente desplazamiento puede ser exactamente Number.MAX_SAFE_INTEGER', async () => {
    const { service } = crearEscenario(2);

    const pagina = await service.listarCatalogo({ cooperativaId: null, limite: 1, desplazamiento: Number.MAX_SAFE_INTEGER - 1 });

    assert.equal(pagina.siguienteDesplazamiento, Number.MAX_SAFE_INTEGER);
  });

  test('si el siguiente desplazamiento superaría Number.MAX_SAFE_INTEGER, devuelve null', async () => {
    for (const [limite, desplazamiento] of [[1, Number.MAX_SAFE_INTEGER], [100, Number.MAX_SAFE_INTEGER - 50]] as const) {
      const { service } = crearEscenario(limite + 1);

      const pagina = await service.listarCatalogo({ cooperativaId: null, limite, desplazamiento });

      assert.equal(pagina.productos.length, limite);
      assert.equal(pagina.siguienteDesplazamiento, null);
    }
  });
});
