import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer as createHttpServer } from 'node:http';
import { chromium, type Page } from 'playwright';
import { createServer } from 'vite';
import { BaseDePruebas } from '../api/tests/support/testDatabase.js';
import { crearLimitadoresDePrueba } from '../api/tests/support/limitadores.js';
import { createApp } from '../api/src/app.js';
import { crearServicioClaves } from '../api/src/shared/security/claves.js';
import { createAdminPostgresRepository } from '../api/src/infrastructure/persistence/postgres/admin.postgres.repository.js';
import { createAuthPostgresRepository } from '../api/src/infrastructure/persistence/postgres/auth.postgres.repository.js';
import { createProductosPostgresRepository } from '../api/src/infrastructure/persistence/postgres/productos.postgres.repository.js';
import { createPedidosPostgresRepository } from '../api/src/infrastructure/persistence/postgres/pedidos.postgres.repository.js';

// Origen exclusivo de la aplicación de prueba, separado de Vite en desarrollo.
const puertoWeb = 15173;
const origen = `http://127.0.0.1:${puertoWeb}`;
const clave = randomUUID();
const correo = 'feria@example.test';
const claves = crearServicioClaves();
const WEBP_1X1 = Buffer.from('UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA=', 'base64');

async function recorrido(page: Page, base: BaseDePruebas) {
  const id = randomUUID();
  const producto = randomUUID();
  const correoAdmin = 'admin@example.test';
  await base.limpiar();
  await base.crearCooperativa({ id, nombre: 'Altiplano' });
  await base.crearProducto({ id: producto, nombre: 'Miel', cooperativaId: id, precioCentavos: 375, stock: 1 });
  const claveHash = await claves.hashear(clave);
  await base.pool.query(
    'INSERT INTO usuarios (id, rol, cooperativa_id, correo, clave_hash, creado_en, actualizado_en) VALUES ($1,$2,$3,$4,$5,now(),now())',
    [randomUUID(), 'cooperativa', id, correo, claveHash],
  );
  await base.pool.query(
    'INSERT INTO usuarios (id, rol, cooperativa_id, correo, clave_hash, creado_en, actualizado_en) VALUES ($1,$2,$3,$4,$5,now(),now())',
    [randomUUID(), 'admin', null, correoAdmin, claveHash],
  );
  await page.route('https://res.cloudinary.com/**', (ruta) =>
    ruta.fulfill({ status: 200, contentType: 'image/webp', body: WEBP_1X1 }),
  );
  page.setDefaultTimeout(6000);
  const ver = (s: string) => page.getByText(s, { exact: true }).first().waitFor();
  const pulsar = (s: string) => page.getByText(s, { exact: true }).first().click();
  const escribir = (s: string, valor: string) => page.getByLabel(s, { exact: true }).fill(valor);
  const ancho = async () => assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  async function capturar(vista: string) {
    await ancho();
    if (!process.argv.includes('--capturas')) return;
    const px = page.viewportSize()?.width;
    await page.screenshot({ path: '../docs/mvp/capturas/' + px + '/' + vista + '.png', fullPage: true });
  }
  await page.goto(origen + '/#/panel');
  await ver('Iniciar sesión');
  await capturar('login');
  await pulsar('Catálogo');
  await ver('Miel');
  await capturar('catalogo');
  await ancho();
  await page.getByLabel('Cooperativa', { exact: true }).selectOption(id);
  await page.waitForURL('**/catalogo/' + id);
  await pulsar('＋ Agregar al carrito');
  await pulsar('Ver carrito');
  await page.reload();
  await ver('Iniciá sesión o creá tu cuenta para confirmar el pedido.');
  await capturar('carrito');
  await page.locator('.avisoAcceso').getByText('Registrarse', { exact: true }).click();
  await ver('Crear cuenta');
  // Validación react-hook-form + zod al pulsar Registrarse con datos inválidos: muestra errores bajo los inputs.
  await page.getByRole('button', { name: 'Registrarse' }).click();
  await ver('El nombre es obligatorio.');
  await ver('El apellido es obligatorio.');
  await ver('Ingresá un correo electrónico válido.');
  await ver('La contraseña debe tener entre 12 y 128 caracteres.');
  await escribir('Nombre', 'Cliente');
  await escribir('Apellido', 'Ficticio');
  await escribir('Teléfono (opcional)', '+54 9 11 5555-0000');
  await escribir('Correo electrónico', 'comprador@example.test');
  await escribir('Contraseña', clave);
  await escribir('Confirmar contraseña', clave);
  await page.getByRole('button', { name: 'Registrarse' }).click();
  await ver('Confirmar pedido');
  await page.getByLabel('Aumentar Miel').click();
  await pulsar('Confirmar pedido');
  await ver('No hay stock suficiente para uno o más productos.');
  await page.getByLabel('Disminuir Miel').click();
  await ancho();
  await pulsar('Confirmar pedido');
  await ver('¡Pedido recibido!');
  await ver('Carrito · 0');
  assert.ok(await page.evaluate(() => !JSON.stringify(localStorage).includes('example.test')));
  // El pedido queda en la cuenta: el comprador lo consulta en Mis pedidos, también tras recargar.
  await pulsar('Ver en Mis pedidos');
  await ver('Detalle del pedido');
  await ver('Altiplano');
  await ver('Datos de contacto');
  await page.reload();
  await ver('Detalle del pedido');
  await pulsar('← Mis pedidos');
  await page.locator('a.caja').filter({ hasText: 'Altiplano' }).filter({ hasText: 'pendiente' }).waitFor();
  await capturar('mis-pedidos');
  // Comprador edita su perfil y cambia su contraseña con verificación de clave actual.
  await pulsar('Mi perfil');
  await ver('Datos personales');
  assert.equal(await page.getByLabel('Correo electrónico', { exact: true }).isDisabled(), true);
  await escribir('Nombre', 'Cliente Editado');
  await escribir('Teléfono (opcional)', '+54 9 11 4444-1111');
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await ver('Perfil actualizado.');
  const nuevaClave = `${clave}-2`;
  await escribir('Contraseña actual', 'clave-incorrecta-123');
  await escribir('Nueva contraseña', nuevaClave);
  await escribir('Confirmar nueva contraseña', nuevaClave);
  await page.getByRole('button', { name: 'Cambiar contraseña' }).click();
  await ver('La contraseña actual no es correcta.');
  await escribir('Contraseña actual', clave);
  await page.getByRole('button', { name: 'Cambiar contraseña' }).click();
  await ver('Contraseña actualizada.');
  await page.reload();
  assert.equal(await page.getByLabel('Nombre', { exact: true }).inputValue(), 'Cliente Editado');
  await ancho();
  // Comprador no accede al panel de cooperativa.
  await page.goto(origen + '/#/panel');
  assert.equal(await page.locator('.panel').count(), 0);
  await pulsar('Cerrar sesión');
  await ver('Ingresar');
  await pulsar('Ingresar');
  await escribir('Correo electrónico', correo);
  await escribir('Contraseña', randomUUID());
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await ver('El correo o la contraseña no son correctos.');
  await escribir('Contraseña', clave);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await ver('Panel de la cooperativa');
  await capturar('panel');
  await page.locator('#coop-logo-archivo').setInputFiles({ name: 'logo.webp', mimeType: 'image/webp', buffer: WEBP_1X1 });
  await ver('Logo actualizado.');
  await page.locator('.panel img').waitFor();
  await ancho();
  await page.reload();
  await pulsar('Productos');
  await pulsar('Editar');
  await base.pool.query('UPDATE productos SET version=version+1 WHERE id=$1', [producto]);
  await pulsar('Guardar producto');
  await pulsar('Actualizar productos');
  await pulsar('Editar');
  await escribir('Precio en pesos', '10,25');
  await pulsar('Guardar producto');
  await ver('Cambios guardados.');
  await pulsar('Nuevo producto');
  await pulsar('Guardar producto');
  await ver('El nombre es obligatorio.');
  await ver('Ingresá un precio mayor a cero (hasta dos decimales).');
  await escribir('Nombre', 'Quinua');
  await page.getByLabel('Rubro', { exact: true }).selectOption('alimentos');
  await escribir('Unidad / presentación', '1 kg');
  await escribir('Descripción (opcional)', 'Quinua real de altura.');
  await escribir('Precio en pesos', '24.50');
  await escribir('Stock', '5');
  await page.locator('#prod-imagen-archivo').setInputFiles({ name: 'quinua.webp', mimeType: 'image/webp', buffer: WEBP_1X1 });
  await page.locator('.editorImagen img').waitFor();
  await pulsar('Guardar producto');
  await ver('Quinua');
  await capturar('productos');
  await ancho();
  await pulsar('Pedidos');
  await page.getByLabel('Estado').selectOption('pendiente');
  await page.locator('a.caja').waitFor();
  await capturar('pedidos');
  await page.locator('a.caja').click();
  await ver('Cliente Ficticio · +54 9 11 5555-0000');
  await ancho();
  await pulsar('Confirmar pedido');
  await ver('Pedido confirmado.');
  await ver('Marcar entregado');
  if (page.viewportSize()?.width === 768) {
    await pulsar('Marcar entregado');
    await ver('Pedido entregado.');
    assert.equal(await base.stockDe(producto), 0);
    await page.context().clearCookies();
    await pulsar('Pedidos');
    await ver('Tu sesión venció. Volvé a ingresar.');
    await ver('Iniciar sesión');
    return;
  }
  page.once('dialog', d => d.dismiss());
  await pulsar('Cancelar pedido');
  await ver('Marcar entregado');
  page.once('dialog', d => d.accept());
  await pulsar('Cancelar pedido');
  await ver('Pedido cancelado.');
  assert.equal(await base.stockDe(producto), 1);
  await pulsar('Cerrar sesión');
  await ver('Iniciar sesión');
  await page.reload();
  await ver('Iniciar sesión');
  assert.equal(await page.locator('.panel').count(), 0);

  // Acceso como administrador, validación y gestión de cooperativas y usuarios.
  await escribir('Correo electrónico', correoAdmin);
  await escribir('Contraseña', clave);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await ver('Panel de administración');
  await ver('Altiplano');
  await ancho();

  await page.goto(origen + '/#/panel');
  await ver('Panel de administración');
  assert.equal(await page.locator('.panel a', { hasText: 'Productos' }).count(), 0);

  await page.getByRole('button', { name: 'Crear cooperativa' }).click();
  await ver('El nombre de la cooperativa es obligatorio.');
  await page.getByRole('button', { name: 'Crear usuario' }).click();
  await ver('Seleccioná una cooperativa.');
  await ver('Ingresá un correo electrónico válido.');
  await ver('La contraseña debe tener entre 12 y 128 caracteres.');

  await escribir('Nombre de la cooperativa', 'Valle Verde');
  await page.getByRole('button', { name: 'Crear cooperativa' }).click();
  await ver('Cooperativa Valle Verde creada.');
  await ver('Valle Verde');

  await page.getByLabel('Cooperativa', { exact: true }).selectOption({ label: 'Valle Verde' });
  await escribir('Correo electrónico', 'valleverde@example.test');
  await escribir('Contraseña', clave);
  await page.getByRole('button', { name: 'Crear usuario' }).click();
  await ver('Usuario valleverde@example.test creado.');

  await page.locator('tr', { hasText: 'Valle Verde' }).getByRole('button', { name: 'Renombrar' }).click();
  await escribir('Nombre', 'Valle Sur');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await ver('Cooperativa renombrada a Valle Sur.');

  await page.locator('tr', { hasText: 'Valle Sur' }).getByRole('button', { name: 'Desactivar' }).click();
  await ver('Cooperativa Valle Sur desactivada.');
  await page.locator('tr', { hasText: 'Valle Sur' }).getByRole('button', { name: 'Activar' }).click();
  await ver('Cooperativa Valle Sur activada.');
  await ancho();

  // Restablecimiento asistido: el admin genera un enlace de un solo uso para el comprador.
  await escribir('Correo de la cuenta', 'comprador@example.test');
  await page.getByRole('button', { name: 'Generar enlace' }).click();
  await ver('Enlace de restablecimiento');
  const enlace = await page.getByLabel('Enlace de restablecimiento', { exact: true }).inputValue();
  assert.match(enlace, /#\/restablecer\?token=[A-Za-z0-9_-]{43}$/);
  await capturar('admin-restablecer');

  await pulsar('Cerrar sesión');
  await ver('Iniciar sesión');

  // El nuevo usuario de cooperativa solo ve su propia cooperativa.
  await escribir('Correo electrónico', 'valleverde@example.test');
  await escribir('Contraseña', clave);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await ver('Valle Sur');
  await ver('Panel de la cooperativa');
  await pulsar('Productos');
  await page.waitForLoadState('networkidle');
  assert.equal(await page.getByText('Miel', { exact: true }).count(), 0);
  await ancho();

  await pulsar('Cerrar sesión');
  await ver('Iniciar sesión');

  // El comprador usa el enlace, elige una contraseña nueva e ingresa con ella; el enlace no se reutiliza.
  await pulsar('¿Olvidaste tu contraseña?');
  await ver('Contactá al administrador de la feria. Te va a enviar un enlace para elegir una contraseña nueva, válido por 30 minutos y de un solo uso.');
  await page.goto(enlace);
  await ver('Elegí una contraseña nueva');
  const claveRestablecida = `${clave}-restablecida`;
  await escribir('Nueva contraseña', claveRestablecida);
  await escribir('Confirmar nueva contraseña', `${claveRestablecida}-distinta`);
  await page.getByRole('button', { name: 'Restablecer contraseña' }).click();
  await ver('Las contraseñas no coinciden.');
  await escribir('Confirmar nueva contraseña', claveRestablecida);
  await page.getByRole('button', { name: 'Restablecer contraseña' }).click();
  await ver('Contraseña restablecida');
  await ancho();
  await page.reload();
  await escribir('Nueva contraseña', `${claveRestablecida}-2`);
  await escribir('Confirmar nueva contraseña', `${claveRestablecida}-2`);
  await page.getByRole('button', { name: 'Restablecer contraseña' }).click();
  await ver('El enlace no es válido, ya se usó o venció. Pedile uno nuevo al administrador.');
  await page.goto(origen + '/#/ingresar');
  await escribir('Correo electrónico', 'comprador@example.test');
  await escribir('Contraseña', claveRestablecida);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await ver('Mis pedidos');
  await pulsar('Cerrar sesión');

  // Catálogo por rubro, ficha de detalle (#/producto/:id) y productos relacionados.
  await pulsar('Catálogo');
  await page.getByLabel('Rubro', { exact: true }).selectOption('bebidas');
  await ver('No hay productos en esta selección.');
  await page.getByLabel('Rubro', { exact: true }).selectOption('alimentos');
  await ver('Quinua');
  await pulsar('Quinua');
  await ver('Quinua real de altura.');
  await ver('Presentación: 1 kg');
  await ver('Más productos de Altiplano');
  await page.locator('.detalleMedia img').waitFor();
  await page.locator('.coopChip img').waitFor();
  await page.getByLabel('Aumentar cantidad', { exact: true }).click();
  await pulsar('Agregar al carrito');
  await ver('2 × Quinua en el carrito');
  await ancho();

  // Compra con Mercado Pago (redirección simulada -> sincronización automática -> pedido confirmado).
  await page.locator('a[href="#/carrito"]').first().click();
  await page.locator('.avisoAcceso').getByText('Ingresar', { exact: true }).click();
  await escribir('Correo electrónico', 'comprador@example.test');
  await escribir('Contraseña', claveRestablecida);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await ver('Ir a pagar con Mercado Pago').catch(() => {});
  await page.getByLabel(/Mercado Pago/i).check();
  await page.getByRole('button', { name: 'Ir a pagar con Mercado Pago' }).click();
  await ver('¡Pago aprobado y pedido confirmado!');
  await ver('Mercado Pago · aprobado');
  await ver('confirmado');
  await ancho();
}

async function ejecutar() {
  const base = await BaseDePruebas.abrir();
  const pedidosCreados = new Map<string, number>();
  // Una aplicación por recorrido: cada ancho empieza con limitadores nuevos (la política real, sin relajarla).
  const crearAplicacion = () => createApp({
    pedidosRepository: createPedidosPostgresRepository(base.pool),
    productosRepository: createProductosPostgresRepository(base.pool),
    adminRepository: createAdminPostgresRepository(base.pool),
    authRepository: createAuthPostgresRepository(base.pool),
    now: () => new Date(), generateId: randomUUID, servicioClaves: claves,
    servicioImagenes: {
      subirImagenCooperativa: async ({ buffer }) => {
        assert.ok(buffer.length > 0);
        return `https://res.cloudinary.com/feria-e2e/image/upload/v1/${randomUUID()}.webp`;
      },
    },
    pasarelaPagos: {
      crearPreferencia: async ({ pedidoId, montoCentavos }) => {
        pedidosCreados.set(pedidoId, montoCentavos);
        return {
          preferenciaId: 'pref-e2e-' + pedidoId.slice(0, 8),
          urlPago: `${origen}/#/confirmacion/${pedidoId}?payment_id=888000111`,
        };
      },
      consultarPago: async (mpPaymentId) => {
        const entrada = [...pedidosCreados.entries()].at(-1);
        return {
          mpPaymentId,
          estado: 'approved',
          externalReference: entrada?.[0] ?? null,
          moneda: 'ARS',
          montoCentavos: entrada?.[1] ?? null,
        };
      },
      verificarFirmaWebhook: () => {},
    },
    origenesPermitidos: [origen],
    sesionCookieSegura: true, limitadores: crearLimitadoresDePrueba(),
  });
  let app = crearAplicacion();
  const server = createHttpServer((req, res) => app(req, res)).listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const direccion = server.address();
    assert.ok(direccion && typeof direccion !== 'string');
    const vite = await createServer({
      server: { host: '127.0.0.1', port: puertoWeb, strictPort: true, proxy: { '/api': 'http://127.0.0.1:' + direccion.port } },
    });
    try {
      await vite.listen();
      const browser = await chromium.launch();
      try {
        for (const width of [360, 768, 1440]) {
          app = crearAplicacion();
          const page = await browser.newPage({ viewport: { width, height: 900 } });
          await recorrido(page, base);
          await page.close();
          console.log('RF1–RF5 OK', width);
        }
      } finally { await browser.close(); }
    } finally { await vite.close(); }
  } finally {
    server.close();
    await base.cerrar();
  }
}

ejecutar().catch(e => {
  const frames = e.stack?.split('\n').filter((l: string) => l.includes('e2e.ts:')).join(' | ');
  console.error('Error E2E', e.name, e.code, frames);
  process.exitCode = 1;
});
