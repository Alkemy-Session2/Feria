import { AppError } from '../../shared/errors/AppError.js';
import type { Producto } from '../productos/producto.model.js';
import { calcularTotalCentavos } from './pedido.calculation.js';
import { puedeTransicionar, type EstadoPedido, type LineaPedido, type Pedido } from './pedido.model.js';
import type {
  CatalogoBloqueado, PedidoDelComprador, PedidosRepository, ResumenPedido, ResumenPedidoComprador,
} from './pedidos.repository.js';
import { paginar, type Pagina } from '../../shared/paginacion.js';
import type { CrearPedidoDto, FiltroPedidos } from './pedidos.schemas.js';

export interface PedidosServiceDependencies {
  readonly pedidosRepository: PedidosRepository;
  /** Reloj inyectado. */
  readonly now: () => Date;
  /** Generador de UUID en minúsculas. */
  readonly generateId: () => string;
}

export interface PedidosService {
  /** Crea el pedido a nombre de `usuarioId`, la cuenta de la sesión. */
  crearPedido(dto: CrearPedidoDto, usuarioId: string): Promise<Pedido>;
  listar(cooperativaId: string, filtro: FiltroPedidos): Promise<Pagina<ResumenPedido>>;
  /** Pedidos creados por `usuarioId`. */
  listarDelComprador(usuarioId: string, filtro: FiltroPedidos): Promise<Pagina<ResumenPedidoComprador>>;
  /** Pedido propio del comprador. Uno ajeno o inexistente lanza `ORDER_NOT_FOUND`. */
  obtenerDelComprador(id: string, usuarioId: string): Promise<PedidoDelComprador>;
  obtenerPedido(id: string, cooperativaId: string): Promise<Pedido>;
  cambiarEstado(id: string, estadoNuevo: EstadoPedido, cooperativaId: string): Promise<Pedido>;
}

function comprobarSinDuplicados(dto: CrearPedidoDto): void {
  const productoIds = new Set(dto.lineas.map((linea) => linea.productoId));

  if (productoIds.size !== dto.lineas.length) {
    throw new AppError('DUPLICATE_PRODUCT');
  }
}

/**
 * Reglas sobre el catálogo bloqueado, en el orden aprobado. Cada regla se evalúa sobre todas
 * las líneas antes de pasar a la siguiente, así que el resultado no depende del orden de las líneas.
 */
function productosDeLasLineas(dto: CrearPedidoDto, catalogo: CatalogoBloqueado): Producto[] {
  if (catalogo.cooperativa === null || !catalogo.cooperativa.activa) {
    throw new AppError('COOPERATIVE_UNAVAILABLE');
  }

  const porId = new Map(catalogo.productos.map((producto) => [producto.id, producto]));
  const disponibles = dto.lineas
    .map((linea) => porId.get(linea.productoId))
    .filter((producto): producto is Producto => producto?.activo === true);

  // Si todos están disponibles, `disponibles[i]` es el producto de `dto.lineas[i]`.
  if (disponibles.length !== dto.lineas.length) {
    throw new AppError('PRODUCT_UNAVAILABLE');
  }

  if (disponibles.some((producto) => producto.cooperativaId !== dto.cooperativaId)) {
    throw new AppError('PRODUCT_COOPERATIVE_MISMATCH');
  }

  return disponibles;
}

/** Crea el service de pedidos con las reglas R1 a R11 y R13. No depende de Express ni de la persistencia. */
export function createPedidosService({ pedidosRepository, now, generateId }: PedidosServiceDependencies): PedidosService {
  async function buscarExistente(id: string, cooperativaId: string): Promise<Pedido> {
    const pedido = await pedidosRepository.buscarPorId(id, cooperativaId);

    if (pedido === null || pedido.cooperativaId !== cooperativaId) {
      throw new AppError('ORDER_NOT_FOUND');
    }

    return pedido;
  }

  return {
    async crearPedido(dto, usuarioId) {
      comprobarSinDuplicados(dto);

      const pedidoId = generateId();
      const lineasSolicitadas = dto.lineas.map((linea) => ({ id: generateId(), cantidad: linea.cantidad }));
      const ahora = now();

      const construir = (catalogo: CatalogoBloqueado): Pedido => {
        const productos = productosDeLasLineas(dto, catalogo);

        // R3: snapshot de los datos vigentes del producto, nunca valores del cliente.
        const lineas = productos.map((producto, indice): LineaPedido => ({
          id: lineasSolicitadas[indice].id,
          productoId: producto.id,
          nombreProducto: producto.nombre,
          precioUnitarioCentavos: producto.precioCentavos,
          descuentoPb: producto.descuentoPb,
          cantidad: lineasSolicitadas[indice].cantidad,
        }));

        return {
          id: pedidoId,
          cooperativaId: dto.cooperativaId,
          usuarioId,
          estado: 'pendiente',
          compradorNombre: dto.comprador.nombre,
          compradorContacto: dto.comprador.contacto,
          lineas,
          totalCentavos: calcularTotalCentavos(lineas),
          creadoEn: ahora,
          actualizadoEn: ahora,
        };
      };

      const resultado = await pedidosRepository.crear(
        { cooperativaId: dto.cooperativaId, productoIds: dto.lineas.map((linea) => linea.productoId) },
        construir,
      );

      if (resultado.tipo === 'stockInsuficiente') {
        throw new AppError('INSUFFICIENT_STOCK');
      }

      return resultado.pedido;
    },

    async listar(cooperativaId, filtro) {
      const filas = await pedidosRepository.listar(cooperativaId, { ...filtro, limite: filtro.limite + 1 });
      return paginar(filas, filtro);
    },

    async listarDelComprador(usuarioId, filtro) {
      const filas = await pedidosRepository.listarDelComprador(usuarioId, { ...filtro, limite: filtro.limite + 1 });
      return paginar(filas, filtro);
    },

    async obtenerDelComprador(id, usuarioId) {
      const resultado = await pedidosRepository.buscarDelComprador(id, usuarioId);

      if (resultado === null || resultado.pedido.usuarioId !== usuarioId) {
        throw new AppError('ORDER_NOT_FOUND');
      }

      return resultado;
    },

    obtenerPedido(id, cooperativaId) {
      return buscarExistente(id, cooperativaId);
    },

    async cambiarEstado(id, estadoNuevo, cooperativaId) {
      const pedido = await buscarExistente(id, cooperativaId);

      if (!puedeTransicionar(pedido.estado, estadoNuevo)) {
        throw new AppError('INVALID_STATE_TRANSITION', {
          message: `No se puede pasar de ${pedido.estado} a ${estadoNuevo}.`,
        });
      }

      // R10: solo cambian el estado y `actualizadoEn`; cancelar además repone el stock.
      const resultado = estadoNuevo === 'cancelado'
        ? await pedidosRepository.cancelar(id, pedido.estado, now(), cooperativaId)
        : await pedidosRepository.actualizarEstado(id, pedido.estado, estadoNuevo, now(), cooperativaId);

      if (resultado.tipo === 'estadoCambiado') {
        throw new AppError('INVALID_STATE_TRANSITION', {
          message: 'El estado del pedido cambió mientras se procesaba la petición.',
        });
      }

      return resultado.pedido;
    },
  };
}
