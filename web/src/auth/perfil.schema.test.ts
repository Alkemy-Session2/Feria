import { describe, expect, it } from 'vitest';
import { cambiarClaveSchema, crearPerfilSchema } from './perfil.schema';

describe('esquemas de perfil de usuario', () => {
  it('exige nombre y apellido para comprador, y los permite vacíos para cooperativa/admin', () => {
    const schemaComprador = crearPerfilSchema('comprador');
    expect(schemaComprador.safeParse({ nombre: '', apellido: '', telefono: '' }).success).toBe(false);
    expect(schemaComprador.safeParse({ nombre: ' Ana ', apellido: ' Pérez ', telefono: '' }).success).toBe(true);

    const schemaCoop = crearPerfilSchema('cooperativa');
    expect(schemaCoop.safeParse({ nombre: '', apellido: '', telefono: '123456' }).success).toBe(true);
  });

  it('valida cambio de contraseña distinto de la actual y coincidente con confirmación', () => {
    const actual = 'clave-actual-segura';
    const nueva = 'clave-nueva-segura-1';

    expect(cambiarClaveSchema.safeParse({
      claveActual: actual,
      claveNueva: nueva,
      confirmarClave: nueva,
    }).success).toBe(true);

    const igual = cambiarClaveSchema.safeParse({
      claveActual: actual,
      claveNueva: actual,
      confirmarClave: actual,
    });
    expect(igual.success).toBe(false);
    if (!igual.success) {
      expect(igual.error.issues.map((i) => i.path[0])).toContain('claveNueva');
    }

    const distinta = cambiarClaveSchema.safeParse({
      claveActual: actual,
      claveNueva: nueva,
      confirmarClave: 'otra-confirmacion',
    });
    expect(distinta.success).toBe(false);
    if (!distinta.success) {
      expect(distinta.error.issues.map((i) => i.path[0])).toContain('confirmarClave');
    }
  });
});
