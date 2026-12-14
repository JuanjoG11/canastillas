-- ═══════════════════════════════════════════════════════════════════════════
-- Control de Canastillas TYM — Agregar tipo Carreta
-- Ejecutar en SQL Editor de Supabase
-- ═══════════════════════════════════════════════════════════════════════════

-- 1. Nuevo tipo
INSERT INTO tipos_canastilla (id, nombre, dueno) VALUES
  ('carreta', 'Carreta', 'TYM')
ON CONFLICT (id) DO NOTHING;

-- 2. Valor de cobro — ajusta el monto si es diferente
INSERT INTO valores_canastilla (tipo_id, valor, vigente_desde) VALUES
  ('carreta', 50000, '2026-01-01')
ON CONFLICT DO NOTHING;

-- ═══════════════════════════════════════════════════════════════════════════
-- FIN
-- ═══════════════════════════════════════════════════════════════════════════
