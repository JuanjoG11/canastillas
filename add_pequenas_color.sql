-- ═══════════════════════════════════════════════════════════════════════════
-- Control de Canastillas TYM — Agregar pequeñas naranja y negra
-- Ejecutar en SQL Editor de Supabase
-- No elimina el tipo 'pequena' existente (historial intacto).
-- ═══════════════════════════════════════════════════════════════════════════

-- 1. Nuevos tipos de canastilla
INSERT INTO tipos_canastilla (id, nombre, dueno) VALUES
  ('pequena_naranja', 'Pequeña Naranja', 'TYM'),
  ('pequena_negra',   'Pequeña Negra',   'TYM')
ON CONFLICT (id) DO NOTHING;

-- 2. Valores de cobro para los nuevos tipos
--    Ajusta los montos si difieren del valor actual de 'pequena'
INSERT INTO valores_canastilla (tipo_id, valor, vigente_desde)
SELECT 'pequena_naranja', valor, vigente_desde
FROM   valores_canastilla
WHERE  tipo_id = 'pequena'
  AND  vigente_hasta IS NULL
LIMIT  1
ON CONFLICT DO NOTHING;

INSERT INTO valores_canastilla (tipo_id, valor, vigente_desde)
SELECT 'pequena_negra', valor, vigente_desde
FROM   valores_canastilla
WHERE  tipo_id = 'pequena'
  AND  vigente_hasta IS NULL
LIMIT  1
ON CONFLICT DO NOTHING;

-- ═══════════════════════════════════════════════════════════════════════════
-- FIN — Ejecuta este script y luego despliega el JS actualizado.
-- ═══════════════════════════════════════════════════════════════════════════
