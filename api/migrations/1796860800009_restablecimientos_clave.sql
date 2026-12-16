-- Up Migration

-- Enlaces de restablecimiento de contraseña generados por un administrador.
-- Solo se guarda el SHA-256 del token (32 bytes), nunca el token. Un solo uso y vencimiento corto.
-- ON DELETE CASCADE: borrar el usuario borra sus enlaces. `creado_por` registra qué administrador lo generó.

CREATE TABLE restablecimientos_clave (
  id uuid PRIMARY KEY,
  usuario_id uuid NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
  creado_por uuid REFERENCES usuarios (id) ON DELETE SET NULL,
  token_hash bytea NOT NULL,
  creado_en timestamptz NOT NULL,
  expira_en timestamptz NOT NULL,
  usado_en timestamptz,
  CONSTRAINT restablecimientos_clave_token_hash_unico UNIQUE (token_hash),
  CONSTRAINT restablecimientos_clave_token_hash_longitud CHECK (octet_length(token_hash) = 32),
  CONSTRAINT restablecimientos_clave_expiracion CHECK (expira_en > creado_en)
);

CREATE INDEX restablecimientos_clave_usuario_id_idx ON restablecimientos_clave (usuario_id);

-- Down Migration

DROP TABLE restablecimientos_clave;
