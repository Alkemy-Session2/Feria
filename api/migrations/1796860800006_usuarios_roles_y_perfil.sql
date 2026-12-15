-- Up Migration

-- Roles de usuario (comprador, cooperativa, admin) y perfil básico del comprador.
-- Las filas existentes corresponden a usuarios de cooperativas.

ALTER TABLE usuarios
  ADD COLUMN rol text,
  ADD COLUMN nombre text,
  ADD COLUMN apellido text,
  ADD COLUMN telefono text;

UPDATE usuarios SET rol = 'cooperativa';

ALTER TABLE usuarios
  ALTER COLUMN rol SET NOT NULL,
  ALTER COLUMN rol SET DEFAULT 'comprador',
  ALTER COLUMN cooperativa_id DROP NOT NULL;

ALTER TABLE usuarios
  ADD CONSTRAINT usuarios_rol_valido
    CHECK (rol IN ('comprador', 'cooperativa', 'admin')),
  ADD CONSTRAINT usuarios_rol_cooperativa_consistente
    CHECK ((rol = 'cooperativa' AND cooperativa_id IS NOT NULL) OR (rol IN ('comprador', 'admin') AND cooperativa_id IS NULL)),
  ADD CONSTRAINT usuarios_comprador_nombre_obligatorio
    CHECK (rol <> 'comprador' OR (nombre IS NOT NULL AND apellido IS NOT NULL)),
  ADD CONSTRAINT usuarios_nombre_longitud
    CHECK (nombre IS NULL OR char_length(nombre) BETWEEN 1 AND 100),
  ADD CONSTRAINT usuarios_apellido_longitud
    CHECK (apellido IS NULL OR char_length(apellido) BETWEEN 1 AND 100),
  ADD CONSTRAINT usuarios_telefono_longitud
    CHECK (telefono IS NULL OR char_length(telefono) BETWEEN 1 AND 30);

-- Down Migration

DELETE FROM usuarios WHERE rol <> 'cooperativa';

ALTER TABLE usuarios
  DROP CONSTRAINT usuarios_telefono_longitud,
  DROP CONSTRAINT usuarios_apellido_longitud,
  DROP CONSTRAINT usuarios_nombre_longitud,
  DROP CONSTRAINT usuarios_comprador_nombre_obligatorio,
  DROP CONSTRAINT usuarios_rol_cooperativa_consistente,
  DROP CONSTRAINT usuarios_rol_valido;

ALTER TABLE usuarios
  ALTER COLUMN cooperativa_id SET NOT NULL,
  DROP COLUMN telefono,
  DROP COLUMN apellido,
  DROP COLUMN nombre,
  DROP COLUMN rol;
