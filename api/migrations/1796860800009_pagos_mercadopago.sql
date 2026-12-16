-- Up Migration

ALTER TABLE pedidos
  ADD COLUMN medio_pago text NOT NULL DEFAULT 'efectivo',
  ADD COLUMN estado_pago text NOT NULL DEFAULT 'pendiente';

ALTER TABLE pedidos
  ADD CONSTRAINT pedidos_medio_pago_check CHECK (medio_pago IN ('efectivo', 'mercadopago')),
  ADD CONSTRAINT pedidos_estado_pago_check CHECK (estado_pago IN ('pendiente', 'aprobado', 'rechazado'));

CREATE TABLE pagos_mercadopago (
  id uuid PRIMARY KEY,
  pedido_id uuid NOT NULL REFERENCES pedidos (id) ON DELETE RESTRICT,
  preferencia_id text NOT NULL,
  mp_payment_id text UNIQUE,
  estado text NOT NULL CHECK (estado IN ('preferencia_creada', 'pendiente', 'aprobado', 'rechazado')),
  monto_centavos bigint NOT NULL CHECK (monto_centavos >= 0),
  creado_en timestamptz NOT NULL,
  actualizado_en timestamptz NOT NULL
);

CREATE INDEX pagos_mercadopago_pedido_idx ON pagos_mercadopago (pedido_id, creado_en DESC);

-- Down Migration

DROP TABLE IF EXISTS pagos_mercadopago;

ALTER TABLE pedidos
  DROP CONSTRAINT IF EXISTS pedidos_estado_pago_check,
  DROP CONSTRAINT IF EXISTS pedidos_medio_pago_check,
  DROP COLUMN IF EXISTS estado_pago,
  DROP COLUMN IF EXISTS medio_pago;
