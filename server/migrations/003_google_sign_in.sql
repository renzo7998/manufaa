-- Additive support for linking MANUFA accounts to verified Google identities.
ALTER TABLE users ADD COLUMN IF NOT EXISTS google_sub TEXT UNIQUE;
