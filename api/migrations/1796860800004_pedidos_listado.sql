-- Up Migration

CREATE INDEX pedidos_listado_idx ON pedidos (cooperativa_id, estado, creado_en DESC, id);

-- Down Migration

DROP INDEX pedidos_listado_idx;
