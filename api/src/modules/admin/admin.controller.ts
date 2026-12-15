import type { Request, Response } from 'express';
import {
  validarConsultaAdmin,
  validarCrearCooperativa,
  validarCrearUsuarioCooperativa,
  validarEditarCooperativa,
  validarIdCooperativa,
} from './admin.schemas.js';
import type { AdminService } from './admin.service.js';

export interface AdminController {
  listarCooperativas(req: Request, res: Response): Promise<void>;
  crearCooperativa(req: Request, res: Response): Promise<void>;
  editarCooperativa(req: Request, res: Response): Promise<void>;
  crearUsuario(req: Request, res: Response): Promise<void>;
}

export function createAdminController(service: AdminService): AdminController {
  return {
    async listarCooperativas(req, res) {
      validarConsultaAdmin(req.query);
      res.json({ data: await service.listarCooperativas() });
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
  };
}
