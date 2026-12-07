-- ═══════════════════════════════════════════════════════════════════════════
-- Facturación por cliente (detalle diario por batch/zona y DOCUMENTO)
-- Ejecutar en Supabase SQL Editor
-- ═══════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS facturacion_cliente (
  id              TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  fecha_operacion DATE NOT NULL,
  zona            TEXT NOT NULL,
  cliente_codigo  TEXT NOT NULL,
  cliente_nombre  TEXT NOT NULL,
  grandes         INTEGER NOT NULL DEFAULT 0,
  pequenas        INTEGER NOT NULL DEFAULT 0,
  medianas        INTEGER NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE facturacion_cliente DISABLE ROW LEVEL SECURITY;
GRANT ALL ON facturacion_cliente TO anon;

CREATE INDEX IF NOT EXISTS idx_fact_cli_fecha  ON facturacion_cliente(fecha_operacion);
CREATE INDEX IF NOT EXISTS idx_fact_cli_codigo ON facturacion_cliente(fecha_operacion, cliente_codigo);
