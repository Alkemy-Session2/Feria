import type { Request, Response } from 'express';
import { pedidoARespuesta } from './pedido.mapper.js';
import { obtenerSesion, obtenerSesionCooperativa } from '../auth/sesion.middleware.js';
import {
  validarCambioEstado,
  validarCrearPedido,
  validarFiltroPedidos,
  validarIdPedido,
  validarSincronizarPago,
  validarWebhookMercadoPago,
} from './pedidos.schemas.js';
import type { PedidosService } from './pedidos.service.js';

/** Prefijo del recurso. También forma el encabezado `Location`. */
export const RUTA_PEDIDOS = '/api/pedidos';
export const RUTA_WEBHOOK_PAGOS = '/api/pagos/webhook';

/** Pedidos propios de la cuenta de la sesión (comprador). */
export const RUTA_MIS_PEDIDOS = '/api/mis-pedidos';

export interface PedidosController {
  crear(req: Request, res: Response): Promise<void>;
  listar(req: Request, res: Response): Promise<void>;
  obtener(req: Request, res: Response): Promise<void>;
  obtenerComprobante(req: Request, res: Response): Promise<void>;
  cambiarEstado(req: Request, res: Response): Promise<void>;
  crearPreferencia(req: Request, res: Response): Promise<void>;
  sincronizarPago(req: Request, res: Response): Promise<void>;
  recibirWebhook(req: Request, res: Response): Promise<void>;
  listarMios(req: Request, res: Response): Promise<void>;
  obtenerMio(req: Request, res: Response): Promise<void>;
}

/**
 * Traduce HTTP a llamadas del service: valida con los schemas, invoca el service y mapea la respuesta.
 * Los errores se propagan al `errorHandler` (Express 5 captura los rechazos de handlers `async`).
 */
export function createPedidosController(service: PedidosService): PedidosController {
  return {
    async crear(req, res) {
      const dto = validarCrearPedido(req.body);
      const pedido = await service.crearPedido(dto, obtenerSesion(res).usuarioId);

      res.status(201)
        .location(`${RUTA_PEDIDOS}/${pedido.id}`)
        .json({ data: pedidoARespuesta(pedido) });
    },

    async listar(req, res) {
      const { data, paginacion } = await service.listar(obtenerSesionCooperativa(res).cooperativaId, validarFiltroPedidos(req.query));
      res.json({
        data: data.map(({ id, estado, medioPago, estadoPago, totalCentavos, cantidadLineas, creadoEn, actualizadoEn }) => ({
          id, estado, medioPago, estadoPago, totalCentavos, moneda: 'ARS', cantidadLineas, creadoEn, actualizadoEn,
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

    async obtenerComprobante(req, res) {
      const id = validarIdPedido(req.params);
      const sesion = obtenerSesion(res);
      const pedido = await service.obtenerComprobanteComprador(id, sesion.usuarioId);

      res.setHeader('Cache-Control', 'no-store');
      res.json({ data: pedidoARespuesta(pedido) });
    },

    async cambiarEstado(req, res) {
      const id = validarIdPedido(req.params);
      const { estado } = validarCambioEstado(req.body);
      const pedido = await service.cambiarEstado(id, estado, obtenerSesionCooperativa(res).cooperativaId);

      res.status(200).json({ data: pedidoARespuesta(pedido) });
    },

    async crearPreferencia(req, res) {
      const id = validarIdPedido(req.params);
      const sesion = obtenerSesion(res);
      const preferencia = await service.crearPreferenciaPago(id, sesion.usuarioId);

      res.setHeader('Cache-Control', 'no-store');
      res.status(201).json({ data: preferencia });
    },

    async sincronizarPago(req, res) {
      const id = validarIdPedido(req.params);
      const { paymentId } = validarSincronizarPago(req.body);
      const sesion = obtenerSesion(res);
      const pedido = await service.sincronizarPagoComprador(id, sesion.usuarioId, paymentId);

      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json({ data: pedidoARespuesta(pedido) });
    },

    async recibirWebhook(req, res) {
      const { esPago, dataId } = validarWebhookMercadoPago(req.body, req.query);
      console.info('Webhook Mercado Pago recibido:', { esPago, dataId });

      if (esPago && dataId !== null) {
        await service.procesarWebhookPago({
          signatureHeader: req.header('x-signature'),
          requestIdHeader: req.header('x-request-id'),
          dataId,
        });
      }

      res.status(200).json({ data: { procesado: true } });
    },

    async listarMios(req, res) {
      const { data, paginacion } = await service.listarDelComprador(obtenerSesion(res).usuarioId, validarFiltroPedidos(req.query));
      res.json({
        data: data.map(({ id, cooperativaId, cooperativaNombre, estado, medioPago, estadoPago, totalCentavos, cantidadLineas, creadoEn, actualizadoEn }) => ({
          id, cooperativaId, cooperativaNombre, estado, medioPago, estadoPago, totalCentavos, moneda: 'ARS', cantidadLineas, creadoEn, actualizadoEn,
        })),
        paginacion,
      });
    },

    async obtenerMio(req, res) {
      const id = validarIdPedido(req.params);
      const { pedido, cooperativaNombre } = await service.obtenerDelComprador(id, obtenerSesion(res).usuarioId);

      res.json({
        data: {
          ...pedidoARespuesta(pedido),
          cooperativaNombre,
          comprador: { nombre: pedido.compradorNombre, contacto: pedido.compradorContacto },
        },
      });
    },
  };
}
