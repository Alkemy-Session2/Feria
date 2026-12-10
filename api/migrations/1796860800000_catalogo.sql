-- Up Migration

-- Cooperativas y productos (M2, sección 2), con el stock incorporado para M4.
-- Los importes y el stock son bigint con un máximo de 9007199254740991 (Number.MAX_SAFE_INTEGER),
-- para que cualquier valor leído se convierta a number sin perder precisión.

CREATE TABLE cooperativas (
  id uuid PRIMARY KEY,
  nombre text NOT NULL,
  activa boolean NOT NULL DEFAULT true,
  creada_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT cooperativas_nombre_unico UNIQUE (nombre),
  CONSTRAINT cooperativas_nombre_longitud CHECK (char_length(nombre) BETWEEN 1 AND 100)
);

CREATE TABLE productos (
  id uuid PRIMARY KEY,
  cooperativa_id uuid NOT NULL REFERENCES cooperativas (id) ON DELETE RESTRICT,
  nombre text NOT NULL,
  precio_centavos bigint NOT NULL,
  descuento_pb integer NOT NULL DEFAULT 0,
  stock bigint NOT NULL DEFAULT 0,
  activo boolean NOT NULL DEFAULT true,
  creado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  -- También sirve como índice de cooperativa_id.
  CONSTRAINT productos_nombre_unico_por_cooperativa UNIQUE (cooperativa_id, nombre),
  CONSTRAINT productos_nombre_longitud CHECK (char_length(nombre) BETWEEN 1 AND 100),
  CONSTRAINT productos_precio_rango CHECK (precio_centavos BETWEEN 1 AND 9007199254740991),
  CONSTRAINT productos_descuento_rango CHECK (descuento_pb BETWEEN 0 AND 10000),
  CONSTRAINT productos_stock_rango CHECK (stock BETWEEN 0 AND 9007199254740991)
);

-- Down Migration

DROP TABLE productos;
DROP TABLE cooperativas;
