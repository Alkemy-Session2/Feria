import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  crearCooperativaSchema,
  crearUsuarioCooperativaSchema,
  editarCooperativaSchema,
} from './admin.schema';

describe('esquemas de administración', () => {
  it('acepta datos válidos para crear y editar cooperativa y recorta espacios', () => {
    const creada = crearCooperativaSchema.safeParse({
      nombre: '  Cooperativa Sur  ',
      activa: true,
    });
    expect(creada.success).toBe(true);
    if (creada.success) {
      expect(creada.data).toEqual({ nombre: 'Cooperativa Sur', activa: true });
    }

    const editada = editarCooperativaSchema.safeParse({ nombre: '  Nuevo Nombre  ' });
    expect(editada.success).toBe(true);
    if (editada.success) {
      expect(editada.data.nombre).toBe('Nuevo Nombre');
    }
  });

  it('rechaza nombre vacío o demasiado largo en cooperativa', () => {
    const vacia = crearCooperativaSchema.safeParse({ nombre: '   ', activa: true });
    expect(vacia.success).toBe(false);
    if (!vacia.success) {
      expect(vacia.error.issues.map((i) => i.path[0])).toContain('nombre');
    }

    const larga = editarCooperativaSchema.safeParse({ nombre: 'a'.repeat(101) });
    expect(larga.success).toBe(false);
  });

  it('acepta usuario de cooperativa válido con campos opcionales vacíos', () => {
    const id = randomUUID();
    const resultado = crearUsuarioCooperativaSchema.safeParse({
      cooperativaId: id,
      correo: 'coop@example.test',
      clave: 'clave-larga-segura',
      nombre: '',
      apellido: '',
      telefono: '',
    });
    expect(resultado.success).toBe(true);
  });

  it('informa errores por campo en usuario de cooperativa inválido', () => {
    const resultado = crearUsuarioCooperativaSchema.safeParse({
      cooperativaId: '',
      correo: 'correo-invalido',
      clave: 'corta',
      nombre: 'x'.repeat(101),
      apellido: 'ok',
      telefono: '1'.repeat(31),
    });
    expect(resultado.success).toBe(false);
    if (!resultado.success) {
      const campos = new Set(resultado.error.issues.map((i) => i.path[0]));
      expect(campos.has('cooperativaId')).toBe(true);
      expect(campos.has('correo')).toBe(true);
      expect(campos.has('clave')).toBe(true);
      expect(campos.has('nombre')).toBe(true);
      expect(campos.has('telefono')).toBe(true);
    }
  });
});
