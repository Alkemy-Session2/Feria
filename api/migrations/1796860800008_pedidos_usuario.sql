-- Up Migration

-- Cuenta que creó el pedido. Nula en los pedidos anteriores a que la compra exigiera sesión.
-- ON DELETE SET NULL: borrar un usuario conserva el historial de pedidos de la cooperativa.

ALTER TABLE pedidos
  ADD COLUMN usuario_id uuid REFERENCES usuarios (id) ON DELETE SET NULL;

CREATE INDEX pedidos_usuario_listado_idx
  ON pedidos (usuario_id, creado_en DESC, id)
  WHERE usuario_id IS NOT NULL;

-- Down Migration

DROP INDEX pedidos_usuario_listado_idx;

ALTER TABLE pedidos
  DROP COLUMN usuario_id;
