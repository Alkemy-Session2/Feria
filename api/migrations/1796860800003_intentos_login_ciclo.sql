-- Up Migration

-- Ciclo de intentos de inicio de sesión (RF1.5, docs/mvp/diseno-autenticacion.md, sección 3).
-- Cada reserva de intento devuelve el ciclo al que pertenece. Un login correcto reinicia el
-- contador solo si el ciclo sigue siendo el de su reserva, y una reserva solo se devuelve (por
-- SERVICE_BUSY) dentro de su ciclo: así una operación tardía nunca modifica un ciclo posterior.
-- La aplicación genera un identificador nuevo al empezar cada ciclo. Las filas existentes reciben
-- uno con gen_random_uuid(), que no requiere extensiones desde PostgreSQL 13.

ALTER TABLE intentos_login ADD COLUMN ciclo uuid;
UPDATE intentos_login SET ciclo = gen_random_uuid();
ALTER TABLE intentos_login ALTER COLUMN ciclo SET NOT NULL;

-- Down Migration

ALTER TABLE intentos_login DROP COLUMN ciclo;
