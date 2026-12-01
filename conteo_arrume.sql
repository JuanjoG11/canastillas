-- ═══════════════════════════════════════════════════════════
-- SCRIPT: Tabla conteo_arrume
-- Control de Canastas PWA · Alpina
-- Ejecutar en Supabase SQL Editor
-- ═══════════════════════════════════════════════════════════

-- Guarda el conteo físico del cuarto/arrume por zona y fecha,
-- para comparar contra el stock de facturación del mismo día.

CREATE TABLE IF NOT EXISTS conteo_arrume (
  id              TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  fecha           DATE NOT NULL DEFAULT CURRENT_DATE,
  zona_id         TEXT NOT NULL,
  grandes_fisico  INTEGER NOT NULL DEFAULT 0,
  pequenas_fisico INTEGER NOT NULL DEFAULT 0,
  contado_por     TEXT NOT NULL DEFAULT '',
  notas           TEXT DEFAULT '',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (fecha, zona_id)
);

-- Índices
CREATE INDEX IF NOT EXISTS idx_conteo_arrume_fecha    ON conteo_arrume(fecha DESC);
CREATE INDEX IF NOT EXISTS idx_conteo_arrume_zona     ON conteo_arrume(zona_id);

-- Permisos (misma política que el resto de tablas)
ALTER TABLE conteo_arrume DISABLE ROW LEVEL SECURITY;
GRANT ALL ON conteo_arrume TO anon;

-- Verificación
SELECT * FROM conteo_arrume ORDER BY fecha DESC LIMIT 10;
