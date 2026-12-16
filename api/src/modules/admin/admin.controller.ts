import type { Request, Response } from 'express';
import { pedidoARespuesta } from '../pedidos/pedido.mapper.js';
import { validarCambioEstado } from '../pedidos/pedidos.schemas.js';
import type { PedidosService } from '../pedidos/pedidos.service.js';
import { validarEdicionProducto } from '../productos/productos.schemas.js';
import type { ProductosService } from '../productos/productos.service.js';
import { obtenerSesion } from '../auth/sesion.middleware.js';
import {
  validarConsultaAdmin,
  validarCrearCooperativa,
  validarCrearUsuarioCooperativa,
  validarEditarCooperativa,
  validarFiltroDashboardAdmin,
  validarIdCooperativa,
  validarIdsRecursoCooperativa,
  validarRestablecimiento,
} from './admin.schemas.js';
import type { AdminService } from './admin.service.js';

export interface AdminController {
  listarCooperativas(req: Request, res: Response): Promise<void>;
  obtenerDashboard(req: Request, res: Response): Promise<void>;
  crearCooperativa(req: Request, res: Response): Promise<void>;
  editarCooperativa(req: Request, res: Response): Promise<void>;
  crearUsuario(req: Request, res: Response): Promise<void>;
  editarProductoCooperativa(req: Request, res: Response): Promise<void>;
  cambiarEstadoPedidoCooperativa(req: Request, res: Response): Promise<void>;
  generarRestablecimiento(req: Request, res: Response): Promise<void>;
}

export function createAdminController(
  service: AdminService,
  productosService: ProductosService,
  pedidosService: PedidosService,
): AdminController {
  return {
    async listarCooperativas(req, res) {
      validarConsultaAdmin(req.query);
      res.json({ data: await service.listarCooperativas() });
    },

    async obtenerDashboard(req, res) {
      const cooperativaId = validarFiltroDashboardAdmin(req.query);
      const datos = await service.obtenerDashboard(cooperativaId);
      res.json({
        data: {
          cooperativas: datos.cooperativas,
          productos: datos.productos,
          pedidos: datos.pedidos.map((pedido) => ({
            ...pedidoARespuesta(pedido),
            cooperativaNombre: pedido.cooperativaNombre,
            comprador: { nombre: pedido.compradorNombre, contacto: pedido.compradorContacto },
          })),
        },
      });
    },

    async crearCooperativa(req, res) {
      const cooperativa = await service.crearCooperativa(validarCrearCooperativa(req.body));
      res.status(201).json({ data: cooperativa });
    },

    async editarCooperativa(req, res) {
      const id = validarIdCooperativa(req.params);
      const cooperativa = await service.editarCooperativa(id, validarEditarCooperativa(req.body));
      res.json({ data: cooperativa });
    },

    async crearUsuario(req, res) {
      const usuario = await service.crearUsuarioCooperativa(validarCrearUsuarioCooperativa(req.body));
      res.status(201).json({ data: usuario });
    },

    async editarProductoCooperativa(req, res) {
      const { cooperativaId, id } = validarIdsRecursoCooperativa(req.params);
      const data = await productosService.editar(cooperativaId, id, validarEdicionProducto(req.body));
      res.json({ data });
    },

    async cambiarEstadoPedidoCooperativa(req, res) {
      const { cooperativaId, id } = validarIdsRecursoCooperativa(req.params);
      const { estado } = validarCambioEstado(req.body);
      const pedido = await pedidosService.cambiarEstado(id, estado, cooperativaId);
      res.json({ data: pedidoARespuesta(pedido) });
    },

    async generarRestablecimiento(req, res) {
      const correo = validarRestablecimiento(req.body);
      const { token, expiraEn } = await service.generarRestablecimiento(correo, obtenerSesion(res).usuarioId);
      res.status(201).json({ data: { token, expiraEn: expiraEn.toISOString() } });
    },
  };
}
