-- Up Migration

-- Logo opcional en cooperativas y atributos de detalle e imagen en productos.

ALTER TABLE cooperativas
  ADD COLUMN logo_url text;

ALTER TABLE cooperativas
  ADD CONSTRAINT cooperativas_logo_url_cloudinary
    CHECK (logo_url IS NULL OR (char_length(logo_url) BETWEEN 29 AND 500 AND logo_url LIKE 'https://res.cloudinary.com/%'));

ALTER TABLE productos
  ADD COLUMN descripcion text,
  ADD COLUMN rubro text NOT NULL DEFAULT 'otros',
  ADD COLUMN unidad text NOT NULL DEFAULT 'unidad',
  ADD COLUMN imagen_url text;

ALTER TABLE productos
  ADD CONSTRAINT productos_rubro_valido
    CHECK (rubro IN ('alimentos', 'bebidas', 'artesanias', 'textiles', 'cosmetica_natural', 'otros')),
  ADD CONSTRAINT productos_unidad_longitud
    CHECK (char_length(unidad) BETWEEN 1 AND 40),
  ADD CONSTRAINT productos_descripcion_longitud
    CHECK (descripcion IS NULL OR char_length(descripcion) BETWEEN 1 AND 1000),
  ADD CONSTRAINT productos_imagen_url_cloudinary
    CHECK (imagen_url IS NULL OR (char_length(imagen_url) BETWEEN 29 AND 500 AND imagen_url LIKE 'https://res.cloudinary.com/%'));

CREATE INDEX productos_activos_rubro_nombre_idx
  ON productos (rubro, nombre, id)
  WHERE activo = true;

-- Down Migration

DROP INDEX productos_activos_rubro_nombre_idx;

ALTER TABLE productos
  DROP CONSTRAINT productos_imagen_url_cloudinary,
  DROP CONSTRAINT productos_descripcion_longitud,
  DROP CONSTRAINT productos_unidad_longitud,
  DROP CONSTRAINT productos_rubro_valido,
  DROP COLUMN imagen_url,
  DROP COLUMN unidad,
  DROP COLUMN rubro,
  DROP COLUMN descripcion;

ALTER TABLE cooperativas
  DROP CONSTRAINT cooperativas_logo_url_cloudinary,
  DROP COLUMN logo_url;
