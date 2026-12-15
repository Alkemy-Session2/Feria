import { describe, expect, it } from 'vitest';
import { esUrlCloudinaryValida, parsearCentesimas, productoFormSchema } from './producto.schema';

describe('esquema de formulario de producto', () => {
  it('acepta un producto válido completo y normaliza espacios y saltos de línea', () => {
    const resultado = productoFormSchema.safeParse({
      nombre: '  Miel pura  ',
      rubro: 'alimentos',
      unidad: ' 500 g ',
      descripcion: '  Cosecha de altura.\r\nSin conservantes.  ',
      precio: '1250,50',
      descuento: '10',
      stock: '15',
      activo: true,
      imagenUrl: 'https://res.cloudinary.com/demo/image/upload/v1/miel.webp',
    });

    expect(resultado.success).toBe(true);
    if (resultado.success) {
      expect(resultado.data.nombre).toBe('Miel pura');
      expect(resultado.data.unidad).toBe('500 g');
      expect(resultado.data.descripcion).toBe('Cosecha de altura.\nSin conservantes.');
      expect(parsearCentesimas(resultado.data.precio)).toBe(125050);
      expect(parsearCentesimas(resultado.data.descuento)).toBe(1000);
    }
  });

  it('informa errores por campo ante entradas inválidas y URLs fuera de Cloudinary', () => {
    const resultado = productoFormSchema.safeParse({
      nombre: ' ',
      rubro: 'otro_rubro',
      unidad: '',
      descripcion: 'a'.repeat(1001),
      precio: '0',
      descuento: '101',
      stock: '-1',
      activo: true,
      imagenUrl: 'https://example.com/foto.jpg',
    });

    expect(resultado.success).toBe(false);
    if (!resultado.success) {
      const campos = new Set(resultado.error.issues.map((i) => i.path[0]));
      expect(campos.has('nombre')).toBe(true);
      expect(campos.has('rubro')).toBe(true);
      expect(campos.has('unidad')).toBe(true);
      expect(campos.has('descripcion')).toBe(true);
      expect(campos.has('precio')).toBe(true);
      expect(campos.has('descuento')).toBe(true);
      expect(campos.has('stock')).toBe(true);
      expect(campos.has('imagenUrl')).toBe(true);
    }

    expect(esUrlCloudinaryValida('https://res.cloudinary.com/demo/image/upload/v1/a.webp')).toBe(true);
    expect(esUrlCloudinaryValida('http://res.cloudinary.com/demo/image/upload/v1/a.webp')).toBe(false);
  });
});
