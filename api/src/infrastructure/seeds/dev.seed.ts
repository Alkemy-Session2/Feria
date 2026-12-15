import type pg from 'pg';
import { crearServicioClaves, LIMITES_SCRYPT } from '../../shared/security/claves.js';
import { crearLimitadorConcurrencia } from '../../shared/security/limitadorConcurrencia.js';
import { loadConfig } from '../config.js';
import { createPool } from '../persistence/postgres/pool.js';
import { insertarUsuariosSeed, leerClaveSeed, prepararUsuariosSeed, USUARIOS_SEED, type UsuarioSeedConHash } from './usuarios.seed.js';

/*
 * Datos ficticios para probar la API manualmente en desarrollo. Es independiente de las migraciones
 * y se puede ejecutar varias veces: las filas existentes, incluido su stock, no se modifican.
 */

const COOPERATIVAS = [
  { id: '6f1c2b8e-4a3d-4e7b-9c1a-2d5e8f0a1b23', nombre: 'Cooperativa Altiplano', activa: true },
  { id: '7a2d3c9f-5b4e-4f8a-8d2b-3e6f9a1b2c34', nombre: 'Cooperativa Valle Verde', activa: true },
];

const PRODUCTOS = [
  // Cooperativa Altiplano.
  {
    id: '0b7e9a4c-1d2f-4a6b-8c3e-5f7a9b1c2d34', cooperativaId: COOPERATIVAS[0].id, nombre: 'Quinua real 1 kg',
    rubro: 'alimentos', unidad: '1 kg', descripcion: 'Quinua real andina seleccionada, lista para lavar y cocinar.',
    precioCentavos: 1999, descuentoPb: 1500, stock: 50, activo: true,
  },
  {
    id: '9d4a1e7b-3c5f-4b2a-a6d8-1e3f5a7b9c45', cooperativaId: COOPERATIVAS[0].id, nombre: 'Miel de altura 500 g',
    rubro: 'alimentos', unidad: '500 g', descripcion: 'Miel multifloral cosechada en colmenas de altura sin aditivos.',
    precioCentavos: 550, descuentoPb: 1000, stock: 20, activo: true,
  },
  {
    id: 'a1b2c3d4-0001-4000-8000-000000000001', cooperativaId: COOPERATIVAS[0].id, nombre: 'Harina de maca 250 g',
    rubro: 'alimentos', unidad: '250 g', descripcion: 'Raíz de maca deshidratada y molida finamente para licuados y repostería.',
    precioCentavos: 1200, descuentoPb: 0, stock: 0, activo: true,
  },
  {
    id: 'a1b2c3d4-0002-4000-8000-000000000002', cooperativaId: COOPERATIVAS[0].id, nombre: 'Chuño 1 kg',
    rubro: 'alimentos', unidad: '1 kg', descripcion: 'Papa deshidratada tradicional de altura en bolsa de un kilo.',
    precioCentavos: 800, descuentoPb: 0, stock: 10, activo: false,
  },
  // Cooperativa Valle Verde.
  {
    id: 'b2c3d4e5-0001-4000-8000-000000000001', cooperativaId: COOPERATIVAS[1].id, nombre: 'Café de altura 500 g',
    rubro: 'bebidas', unidad: '500 g', descripcion: 'Granos de café arábigo tostado de altura, molido medio.',
    precioCentavos: 2500, descuentoPb: 0, stock: 30, activo: true,
  },
  {
    id: 'b2c3d4e5-0002-4000-8000-000000000002', cooperativaId: COOPERATIVAS[1].id, nombre: 'Tejido de alpaca',
    rubro: 'textiles', unidad: 'Unidad', descripcion: 'Prenda tejida artesanalmente con fibra natural de alpaca.',
    precioCentavos: 15000, descuentoPb: 500, stock: 5, activo: true,
  },
];

async function aplicarSeed(cliente: pg.PoolClient): Promise<void> {
  for (const cooperativa of COOPERATIVAS) {
    await cliente.query(
      'INSERT INTO cooperativas (id, nombre, activa) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING',
      [cooperativa.id, cooperativa.nombre, cooperativa.activa],
    );
  }

  for (const producto of PRODUCTOS) {
    await cliente.query(
      `INSERT INTO productos (id, cooperativa_id, nombre, rubro, unidad, descripcion, precio_centavos, descuento_pb, stock, activo)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (id) DO NOTHING`,
      [producto.id, producto.cooperativaId, producto.nombre, producto.rubro, producto.unidad, producto.descripcion,
        producto.precioCentavos, producto.descuentoPb, producto.stock, producto.activo],
    );
  }
}

const config = loadConfig(process.env);
// Antes de conectar: una SEED_USUARIOS_CLAVE inválida detiene el seed sin mostrar su valor.
const claveUsuarios = leerClaveSeed(process.env);
// Hashes con los parámetros de producción y el limitador de scrypt de la composición, calculados
// antes de abrir la transacción.
const usuarios: UsuarioSeedConHash[] = claveUsuarios === undefined
  ? []
  : await prepararUsuariosSeed(claveUsuarios, crearServicioClaves({ limitador: crearLimitadorConcurrencia(LIMITES_SCRYPT) }));
const pool = createPool(config.databaseUrl);

try {
  let usuariosCreados = 0;
  const cliente = await pool.connect();
  let clienteRoto = false;

  try {
    await cliente.query('BEGIN');
    await aplicarSeed(cliente);
    usuariosCreados = await insertarUsuariosSeed(cliente, usuarios, new Date());
    await cliente.query('COMMIT');
  } catch (error) {
    await cliente.query('ROLLBACK').catch(() => {
      clienteRoto = true;
    });
    throw error;
  } finally {
    cliente.release(clienteRoto);
  }

  console.log(`Seed aplicado: ${COOPERATIVAS.length} cooperativas y ${PRODUCTOS.length} productos (los existentes no se modifican).`);

  if (claveUsuarios === undefined) {
    console.log('Sin SEED_USUARIOS_CLAVE: no se crearon usuarios.');
  } else {
    console.log(`Usuarios del seed: ${usuariosCreados} creados de ${USUARIOS_SEED.length} (los existentes, incluida su contraseña, no se modifican).`);
  }
} catch (error) {
  // Los errores de pg pueden incluir el usuario o el host: solo se informa su código.
  const codigo = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : 'desconocido';
  console.error(`No se pudo aplicar el seed (código ${codigo}). Revisá DATABASE_URL y que las migraciones estén aplicadas.`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
