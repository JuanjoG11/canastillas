-- ═══════════════════════════════════════════════════════════════════════════
-- Eliminar / desactivar vehículos de prueba (conserva solo las 38 placas reales)
-- Ejecutar en Supabase SQL Editor
-- ═══════════════════════════════════════════════════════════════════════════

-- 1. Desactivar cualquier placa de prueba (por si ya tiene despachos de prueba asociados)
UPDATE vehiculos
SET activo = false
WHERE placa NOT IN (
  'CRZ810', 'EQY944', 'ERK303', 'EST067', 'ESU446', 'EYX091',
  'JVM223', 'KOL802', 'LUM993', 'MAT480', 'PEK019', 'SJT873',
  'SLI587', 'SMH182', 'SMO183', 'SNP761', 'SPQ814', 'SPU120',
  'SQB119', 'SXF257', 'SXG018', 'SYU652', 'TJQ665', 'TJX795',
  'TMZ674', 'TNH494', 'TRL186', 'TTL256', 'TZM674', 'VZD334',
  'WFV015', 'WGZ876', 'WHM317', 'WHM896', 'WHN436', 'WLC133',
  'WLS478', 'WTN748'
);

-- 2. Eliminar físicamente las placas de prueba que no tengan despachos asociados
DELETE FROM vehiculos
WHERE placa NOT IN (
  'CRZ810', 'EQY944', 'ERK303', 'EST067', 'ESU446', 'EYX091',
  'JVM223', 'KOL802', 'LUM993', 'MAT480', 'PEK019', 'SJT873',
  'SLI587', 'SMH182', 'SMO183', 'SNP761', 'SPQ814', 'SPU120',
  'SQB119', 'SXF257', 'SXG018', 'SYU652', 'TJQ665', 'TJX795',
  'TMZ674', 'TNH494', 'TRL186', 'TTL256', 'TZM674', 'VZD334',
  'WFV015', 'WGZ876', 'WHM317', 'WHM896', 'WHN436', 'WLC133',
  'WLS478', 'WTN748'
)
AND NOT EXISTS (
  SELECT 1 FROM despachos d WHERE d.vehiculo_placa = vehiculos.placa
);
