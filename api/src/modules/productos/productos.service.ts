import type { ServicioImagenes } from '../../infrastructure/cloudinary/cloudinary.service.js';
import { AppError } from '../../shared/errors/AppError.js';
import { paginar, type Paginacion } from '../../shared/paginacion.js';
import type { TipoImagenAdmitido } from '../../shared/security/validarImagenBinaria.js';
import type { ProductoCatalogo, ProductoDetalle, ProductosRepository, ResultadoProducto } from './productos.repository.js';
import type { AltaProducto, EdicionProducto, FiltroCatalogo } from './productos.schemas.js';

export interface ProductosServiceDependencies {
  readonly now: () => Date;
  readonly generateId: () => string;
  readonly productosRepository: ProductosRepository;
  readonly servicioImagenes: ServicioImagenes;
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

function productoDe(resultado: ResultadoProducto) {
  if ('error' in resultado) {
    throw new AppError(resultado.error);
  }
  return resultado.producto;
}

export type ProductosService = ReturnType<typeof createProductosService>;

export function createProductosService({
  productosRepository,
  servicioImagenes,
  generateId,
  now,
}: ProductosServiceDependencies) {
  return {
    listarCooperativas() {
      return productosRepository.listarCooperativas();
    },

    async actualizarLogo(cooperativaId: string, logoUrl: string | null) {
      const resultado = await productosRepository.actualizarLogo(cooperativaId, logoUrl);

      if ('error' in resultado) {
        throw new AppError(resultado.error);
      }

      return resultado.cooperativa;
    },

    async subirImagen(cooperativaId: string, mimeType: TipoImagenAdmitido, buffer: Buffer): Promise<string> {
      const activa = await productosRepository.verificarCooperativaActiva(cooperativaId);

      if (!activa) {
        throw new AppError('COOPERATIVE_UNAVAILABLE');
      }

      return servicioImagenes.subirImagenCooperativa({ cooperativaId, mimeType, buffer });
    },

    async listarPropios(cooperativaId: string, pagina: Paginacion) {
      const productos = await productosRepository.listarPropios(cooperativaId, { ...pagina, limite: pagina.limite + 1 });
      return paginar(productos, pagina);
    },

    async crear(cooperativaId: string, datos: AltaProducto) {
      return productoDe(await productosRepository.crear(cooperativaId, generateId(), datos, now()));
    },

    async editar(cooperativaId: string, id: string, datos: EdicionProducto) {
      return productoDe(await productosRepository.editar(cooperativaId, id, datos, now()));
    },

    async listarCatalogo(filtro: FiltroCatalogo): Promise<PaginaCatalogo> {
      const productos = await productosRepository.listarCatalogo({ ...filtro, limite: filtro.limite + 1 });
      const { data, paginacion } = paginar(productos, filtro);
      return { productos: data, siguienteDesplazamiento: paginacion.siguienteDesplazamiento };
    },

    async detalleCatalogo(id: string): Promise<ProductoDetalle> {
      const producto = await productosRepository.buscarCatalogoPorId(id);

      if (producto === undefined) {
        throw new AppError('PRODUCT_NOT_FOUND');
      }

      return producto;
    },
  };
}
