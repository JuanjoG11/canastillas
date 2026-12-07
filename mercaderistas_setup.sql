-- ═══════════════════════════════════════════════════════════════════════════
-- Módulo de Mercaderistas — Catálogo y verificación en punto vs auxiliar
-- Ejecutar en Supabase SQL Editor
-- ═══════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS mercaderistas (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  cedula     TEXT NOT NULL UNIQUE,
  nombre     TEXT NOT NULL,
  zona       TEXT,
  activo     BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE mercaderistas DISABLE ROW LEVEL SECURITY;
GRANT ALL ON mercaderistas TO anon;

CREATE INDEX IF NOT EXISTS idx_mercaderistas_cedula ON mercaderistas(cedula);
CREATE INDEX IF NOT EXISTS idx_mercaderistas_activo ON mercaderistas(activo);

INSERT INTO mercaderistas (cedula, nombre, zona, activo) VALUES
  ('1088253404', 'CAMILO',          'M9450', true),
  ('24397385',   'NINI FORONDA',    'M9451', true),
  ('24646047',   'JENY CARDENAS',   'M9550', true),
  ('1093212000', 'ANYI Y ELIANA',   'M9560', true),
  ('1059698128', 'ANYI Y ELIANA',   'M9560', true),
  ('41941302',   'AIDA',            'M9600', true),
  ('1112400353', 'KAREN',           'P7000', true),
  ('1053810420', 'JENY MARCELA',    'P7001', true),
  ('1054995550', 'LUISA CARDENAS',  'P7002', true),
  ('41951273',   'SANDRA CUBILLOS', 'P7008', true),
  ('26163487',   'YERINA GUEVARA',  'P7009', true),
  ('41961191',   'ANGELA',          'P7010', true)
ON CONFLICT (cedula) DO UPDATE SET
  nombre = EXCLUDED.nombre,
  zona   = EXCLUDED.zona,
  activo = true;

CREATE TABLE IF NOT EXISTS verificaciones_mercaderista (
  id                   TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  fecha_operacion      DATE NOT NULL DEFAULT CURRENT_DATE,
  mercaderista_nombre  TEXT NOT NULL,
  mercaderista_cedula  TEXT,
  cliente_id           TEXT NOT NULL REFERENCES clientes(id),
  tipo_id              TEXT NOT NULL,
  cantidad_punto       INTEGER NOT NULL DEFAULT 0,
  cantidad_aux         INTEGER NOT NULL DEFAULT 0,
  diferencia           INTEGER NOT NULL DEFAULT 0,
  observacion          TEXT,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE verificaciones_mercaderista DISABLE ROW LEVEL SECURITY;
GRANT ALL ON verificaciones_mercaderista TO anon;

CREATE INDEX IF NOT EXISTS idx_verif_merc_fecha   ON verificaciones_mercaderista(fecha_operacion);
CREATE INDEX IF NOT EXISTS idx_verif_merc_cliente ON verificaciones_mercaderista(cliente_id);
