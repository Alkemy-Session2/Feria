-- Up Migration

-- Autenticación de cooperativas (RF1, docs/mvp/diseno-autenticacion.md, sección 4).
-- usuarios: cada usuario pertenece a una sola cooperativa y una cooperativa puede tener varios (D-01).
-- ON DELETE RESTRICT: una cooperativa con usuarios no se borra.
-- El correo se guarda normalizado en minúsculas; la aplicación normaliza antes de escribir y el
-- CHECK rechaza cualquier valor que no lo esté.

CREATE TABLE usuarios (
  id uuid PRIMARY KEY,
  cooperativa_id uuid NOT NULL REFERENCES cooperativas (id) ON DELETE RESTRICT,
  correo text NOT NULL,
  clave_hash text NOT NULL,
  activo boolean NOT NULL DEFAULT true,
  creado_en timestamptz NOT NULL,
  actualizado_en timestamptz NOT NULL,
  CONSTRAINT usuarios_correo_unico UNIQUE (correo),
  CONSTRAINT usuarios_correo_minusculas CHECK (correo = lower(correo)),
  CONSTRAINT usuarios_correo_longitud CHECK (char_length(correo) BETWEEN 3 AND 254)
);

CREATE INDEX usuarios_cooperativa_id_idx ON usuarios (cooperativa_id);

-- sesiones: solo el SHA-256 del token (32 bytes), nunca el token. Expiración absoluta (D-03).
-- ON DELETE CASCADE: borrar un usuario borra sus sesiones.

CREATE TABLE sesiones (
  id uuid PRIMARY KEY,
  usuario_id uuid NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
  token_hash bytea NOT NULL,
  creada_en timestamptz NOT NULL,
  expira_en timestamptz NOT NULL,
  CONSTRAINT sesiones_token_hash_unico UNIQUE (token_hash),
  CONSTRAINT sesiones_token_hash_longitud CHECK (octet_length(token_hash) = 32),
  CONSTRAINT sesiones_expiracion_posterior CHECK (expira_en > creada_en)
);

CREATE INDEX sesiones_usuario_id_idx ON sesiones (usuario_id);

-- intentos_login: bloqueo por correo (D-08). Sin clave foránea: registra también correos
-- inexistentes, para no revelar cuáles existen. El correo sigue las mismas reglas que en usuarios
-- (minúsculas y de 3 a 254 caracteres), como defensa en profundidad frente a la validación de la API.

CREATE TABLE intentos_login (
  correo text PRIMARY KEY,
  fallidos integer NOT NULL DEFAULT 0,
  bloqueado_hasta timestamptz,
  actualizado_en timestamptz NOT NULL,
  CONSTRAINT intentos_login_correo_minusculas CHECK (correo = lower(correo)),
  CONSTRAINT intentos_login_correo_longitud CHECK (char_length(correo) BETWEEN 3 AND 254),
  CONSTRAINT intentos_login_fallidos_no_negativos CHECK (fallidos >= 0)
);

-- Down Migration

DROP TABLE intentos_login;
DROP TABLE sesiones;
DROP TABLE usuarios;
