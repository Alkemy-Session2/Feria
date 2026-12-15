import { afterEach, expect, test, vi } from 'vitest';
import { api, sesionUrl } from './api';

afterEach(() => { vi.unstubAllGlobals(); });

test('conserva cookies del mismo origen y acepta el cierre sin cuerpo', async () => {
  const fetch = vi.fn(async () => new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', fetch);
  await expect(api(sesionUrl, 'DELETE')).resolves.toBeUndefined();
  expect(fetch).toHaveBeenCalledWith('/api/auth/sesion', expect.objectContaining({
    credentials: 'same-origin', cache: 'no-store', method: 'DELETE',
  }));
});

test('muestra la espera indicada por el servidor sin reintentar la compra', async () => {
  const fetch = vi.fn(async () => Response.json({ code: 'TOO_MANY_REQUESTS', message: 'Límite.' },
    { status: 429, headers: { 'Retry-After': '42' } }));
  vi.stubGlobal('fetch', fetch);
  await expect(api('/pedidos', 'POST', {})).rejects.toThrow('Reintentá en 42 s.');
  expect(fetch).toHaveBeenCalledOnce();
});
