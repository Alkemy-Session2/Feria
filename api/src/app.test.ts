import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from './app.js';

test('responde 404 para una ruta no configurada', async (context) => {
  const server = createApp().listen(0, '127.0.0.1');

  context.after(async () => {
    const closed = once(server, 'close');
    server.close();
    server.closeAllConnections();
    await closed;
  });

  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');

  const response = await fetch(`http://127.0.0.1:${address.port}/`);

  assert.equal(response.status, 404);
  assert.equal(response.headers.get('x-powered-by'), null);
  await response.text();
});
