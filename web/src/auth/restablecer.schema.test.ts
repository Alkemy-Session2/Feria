import { describe, expect, it } from 'vitest';
import { restablecerClaveSchema, tokenDeRuta } from './restablecer.schema';

describe('restablecimiento de contraseña', () => {
  it('exige una clave de 12 a 128 caracteres y que la confirmación coincida', () => {
    const nueva = 'clave-nueva-segura-1';
    expect(restablecerClaveSchema.safeParse({ claveNueva: nueva, confirmarClave: nueva }).success).toBe(true);
    expect(restablecerClaveSchema.safeParse({ claveNueva: 'corta', confirmarClave: 'corta' }).success).toBe(false);
    const distinta = restablecerClaveSchema.safeParse({ claveNueva: nueva, confirmarClave: 'otra-clave-segura-2' });
    expect(distinta.success).toBe(false);
    if (!distinta.success) expect(distinta.error.issues[0]?.path).toEqual(['confirmarClave']);
  });

  it('lee el token del fragmento solo si tiene el formato esperado', () => {
    const token = 'A'.repeat(43);
    expect(tokenDeRuta(`/restablecer?token=${token}`)).toBe(token);
    expect(tokenDeRuta('/restablecer')).toBeNull();
    expect(tokenDeRuta('/restablecer?token=corto')).toBeNull();
    expect(tokenDeRuta(`/restablecer?token=${token}x`)).toBeNull();
  });
});
