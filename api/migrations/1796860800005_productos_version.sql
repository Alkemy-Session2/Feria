-- Up Migration

ALTER TABLE productos ADD COLUMN version integer NOT NULL DEFAULT 1 CHECK (version >= 1);

-- Down Migration

ALTER TABLE productos DROP COLUMN version;
