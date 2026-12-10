-- Up Migration

-- Pedidos y sus líneas (M2, sección 2). Las líneas guardan el snapshot del producto (R3)
-- y su posición, para devolverlas en el orden en que se pidieron.
-- ON DELETE RESTRICT: los datos con pedidos no se borran (R11).

CREATE TABLE pedidos (
  id uuid PRIMARY KEY,
  cooperativa_id uuid NOT NULL REFERENCES cooperativas (id) ON DELETE RESTRICT,
  estado text NOT NULL,
  comprador_nombre text NOT NULL,
  comprador_contacto text NOT NULL,
  total_centavos bigint NOT NULL,
  creado_en timestamptz NOT NULL,
  actualizado_en timestamptz NOT NULL,
  CONSTRAINT pedidos_estado_valido CHECK (estado IN ('pendiente', 'confirmado', 'entregado', 'cancelado')),
  CONSTRAINT pedidos_comprador_nombre_longitud CHECK (char_length(comprador_nombre) BETWEEN 1 AND 100),
  CONSTRAINT pedidos_comprador_contacto_longitud CHECK (char_length(comprador_contacto) BETWEEN 1 AND 100),
  CONSTRAINT pedidos_total_rango CHECK (total_centavos BETWEEN 0 AND 9007199254740991)
);

CREATE INDEX pedidos_cooperativa_id_idx ON pedidos (cooperativa_id);

CREATE TABLE lineas_pedido (
  id uuid PRIMARY KEY,
  pedido_id uuid NOT NULL REFERENCES pedidos (id) ON DELETE RESTRICT,
  producto_id uuid NOT NULL REFERENCES productos (id) ON DELETE RESTRICT,
  posicion integer NOT NULL,
  nombre_producto text NOT NULL,
  precio_unitario_centavos bigint NOT NULL,
  descuento_pb integer NOT NULL,
  cantidad bigint NOT NULL,
  -- También sirve como índice de pedido_id.
  CONSTRAINT lineas_pedido_producto_unico UNIQUE (pedido_id, producto_id),
  CONSTRAINT lineas_pedido_posicion_unica UNIQUE (pedido_id, posicion),
  CONSTRAINT lineas_pedido_posicion_rango CHECK (posicion >= 0),
  CONSTRAINT lineas_pedido_nombre_longitud CHECK (char_length(nombre_producto) BETWEEN 1 AND 100),
  CONSTRAINT lineas_pedido_precio_rango CHECK (precio_unitario_centavos BETWEEN 1 AND 9007199254740991),
  CONSTRAINT lineas_pedido_descuento_rango CHECK (descuento_pb BETWEEN 0 AND 10000),
  CONSTRAINT lineas_pedido_cantidad_rango CHECK (cantidad BETWEEN 1 AND 9007199254740991)
);

CREATE INDEX lineas_pedido_producto_id_idx ON lineas_pedido (producto_id);

-- Down Migration

DROP TABLE lineas_pedido;
DROP TABLE pedidos;
