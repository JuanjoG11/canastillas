-- =============================================================================
-- MIGRACIÓN: Mula Alpina v2 + Inventario de bodega
-- Control de Canastillas TYM
-- Ejecutar completo en el SQL Editor de Supabase.
-- Es idempotente: se puede correr más de una vez sin romper nada.
-- =============================================================================

BEGIN;

-- ─── 1. MULA ALPINA: relajar columnas que ya no son obligatorias ────────────
-- El formulario de salida no siempre tiene cédula del conductor ni placa.
ALTER TABLE mula_alpina ALTER COLUMN conductor_nombre DROP NOT NULL;
ALTER TABLE mula_alpina ALTER COLUMN conductor_cedula DROP NOT NULL;
ALTER TABLE mula_alpina ALTER COLUMN placa_mula          DROP NOT NULL;

-- ─── 2. MULA ALPINA: columnas nuevas del formulario v2 ─────────────────────
ALTER TABLE mula_alpina ADD COLUMN IF NOT EXISTS numero_factura TEXT;
ALTER TABLE mula_alpina ADD COLUMN IF NOT EXISTS grandes       INTEGER NOT NULL DEFAULT 0;
ALTER TABLE mula_alpina ADD COLUMN IF NOT EXISTS medianas      INTEGER NOT NULL DEFAULT 0;
ALTER TABLE mula_alpina ADD COLUMN IF NOT EXISTS pequenas      INTEGER NOT NULL DEFAULT 0;
ALTER TABLE mula_alpina ADD COLUMN IF NOT EXISTS foto_soporte TEXT;

-- ─── 3. CHECK de sentido: permitir 'despacho' (salida) ──────────────────────
-- Elimina cualquier CHECK previo que solo permita ('recibo','devolucion').
DO $$
DECLARE c RECORD;
BEGIN
  FOR c IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'mula_alpina'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%sentido%'
  LOOP
    EXECUTE format('ALTER TABLE mula_alpina DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;

ALTER TABLE mula_alpina
  ADD CONSTRAINT mula_alpina_sentido_check
  CHECK (sentido IN ('recibo', 'despacho', 'devolucion'));

-- ─── 4. CHECK de cantidad: permitir 0 ───────────────────────────────────────
-- La app envía cantidad = grandes por compatibilidad; si el registro solo
-- trae medianas o pequeñas, cantidad llega en 0 y el CHECK (> 0) reventaba.
DO $$
DECLARE c RECORD;
BEGIN
  FOR c IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'mula_alpina'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%cantidad%'
  LOOP
    EXECUTE format('ALTER TABLE mula_alpina DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;

ALTER TABLE mula_alpina
  ADD CONSTRAINT mula_alpina_cantidad_check CHECK (cantidad >= 0);

-- ─── 5. Backfill de registros viejos a las columnas nuevas ──────────────────
UPDATE mula_alpina SET grandes = cantidad WHERE cantidad > 0 AND grandes = 0;

-- ─── 6. INVENTARIO DE BODEGA ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS inventario_bodega (
  id         TEXT PRIMARY KEY DEFAULT 'main',
  grandes    INTEGER NOT NULL DEFAULT 0 CHECK (grandes   >= 0),
  medianas   INTEGER NOT NULL DEFAULT 0 CHECK (medianas  >= 0),
  pequenas   INTEGER NOT NULL DEFAULT 0 CHECK (pequenas  >= 0),
  estibas    INTEGER NOT NULL DEFAULT 0 CHECK (estibas   >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Sembrar la fila 'main'. Si existe inventario_inicial (viajes), tomar sus
-- valores como punto de partida; si no, iniciar en ceros.
DO $$
BEGIN
  BEGIN
    INSERT INTO inventario_bodega (id, grandes, medianas, pequenas, estibas)
    SELECT 'main', grandes, medianas, pequenas, estibas
    FROM inventario_inicial
    ORDER BY updated_at DESC
    LIMIT 1;
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
END $$;

INSERT INTO inventario_bodega (id) VALUES ('main') ON CONFLICT (id) DO NOTHING;

ALTER TABLE inventario_bodega DISABLE ROW LEVEL SECURITY;
GRANT ALL ON inventario_bodega TO anon;

-- ─── 7. Asegurar permisos sobre mula_alpina por si la tabla es nueva ─────────
GRANT ALL ON mula_alpina TO anon;

COMMIT;

-- =============================================================================
-- Fin de la migración
-- =============================================================================
