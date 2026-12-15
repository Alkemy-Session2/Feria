import type { Request, Response } from 'express';
import { pedidoARespuesta } from './pedido.mapper.js';
import { obtenerSesionCooperativa } from '../auth/sesion.middleware.js';
import { validarFiltroPedidos, validarCambioEstado, validarCrearPedido, validarIdPedido } from './pedidos.schemas.js';
import type { PedidosService } from './pedidos.service.js';

/** Prefijo del recurso. También forma el encabezado `Location`. */
export const RUTA_PEDIDOS = '/api/pedidos';

export interface PedidosController {
  crear(req: Request, res: Response): Promise<void>;
  listar(req: Request, res: Response): Promise<void>;
  obtener(req: Request, res: Response): Promise<void>;
  cambiarEstado(req: Request, res: Response): Promise<void>;
}

/**
 * Traduce HTTP a llamadas del service: valida con los schemas, invoca el service y mapea la respuesta.
 * Los errores se propagan al `errorHandler` (Express 5 captura los rechazos de handlers `async`).
 */
export function createPedidosController(service: PedidosService): PedidosController {
  return {
    async crear(req, res) {
      const dto = validarCrearPedido(req.body);
      const pedido = await service.crearPedido(dto);

      res.status(201)
        .location(`${RUTA_PEDIDOS}/${pedido.id}`)
        .json({ data: pedidoARespuesta(pedido) });
    },

    async listar(req, res) {
      const { data, paginacion } = await service.listar(obtenerSesionCooperativa(res).cooperativaId, validarFiltroPedidos(req.query));
      res.json({
        data: data.map(({ id, estado, totalCentavos, cantidadLineas, creadoEn, actualizadoEn }) => ({
          id, estado, totalCentavos, moneda: 'ARS', cantidadLineas, creadoEn, actualizadoEn,
        })),
        paginacion,
      });
    },

    async obtener(req, res) {
      const id = validarIdPedido(req.params);
      const pedido = await service.obtenerPedido(id, obtenerSesionCooperativa(res).cooperativaId);

      res.json({
        data: {
          ...pedidoARespuesta(pedido),
          comprador: { nombre: pedido.compradorNombre, contacto: pedido.compradorContacto },
        },
      });
    },

    async cambiarEstado(req, res) {
      const id = validarIdPedido(req.params);
      const { estado } = validarCambioEstado(req.body);
      const pedido = await service.cambiarEstado(id, estado, obtenerSesionCooperativa(res).cooperativaId);

      res.status(200).json({ data: pedidoARespuesta(pedido) });
    },
  };
}
