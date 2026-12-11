import type { ProductoCatalogo, ProductosRepository } from './productos.repository.js';
import type { FiltroCatalogo } from './productos.schemas.js';

export interface ProductosServiceDependencies {
  readonly productosRepository: ProductosRepository;
}

/** Una página del catálogo. */
export interface PaginaCatalogo {
  readonly productos: readonly ProductoCatalogo[];
  /**
   * Desplazamiento de la página siguiente, o `null` si no hay más productos. También es `null`
   * si superaría `Number.MAX_SAFE_INTEGER`, porque esa página no se podría pedir.
   */
  readonly siguienteDesplazamiento: number | null;
}

export interface ProductosService {
  listarCatalogo(filtro: FiltroCatalogo): Promise<PaginaCatalogo>;
}

/** Crea el service del catálogo. No depende de Express ni de la persistencia. */
export function createProductosService({ productosRepository }: ProductosServiceDependencies): ProductosService {
  return {
    async listarCatalogo({ cooperativaId, limite, desplazamiento }) {
      // Un producto de más indica si existe una página siguiente, sin contar el catálogo.
      const productos = await productosRepository.listarCatalogo({
        cooperativaId,
        limite: limite + 1,
        desplazamiento,
      });
      const siguiente = desplazamiento + limite;
      const hayMas = productos.length > limite && Number.isSafeInteger(siguiente);

      return {
        productos: productos.slice(0, limite),
        siguienteDesplazamiento: hayMas ? siguiente : null,
      };
    },
  };
}
