-- =============================================================================
-- MIGRACIÓN: Ajustes de solicitudes v2
-- Control de Canastillas TYM
-- Ejecutar en Supabase SQL Editor
-- =============================================================================

-- 1. Columna PIN en usuarios (si no existe)
--    Almacena la contraseña numérica de 4 dígitos de cada usuario.
ALTER TABLE usuarios
  ADD COLUMN IF NOT EXISTS pin TEXT;

-- Si algún usuario ya existe sin PIN, el administrador deberá asignárselo
-- en Configuración → Usuarios → Editar.


-- 2. Columna tipo_reemplazo en verificaciones (si no existe)
--    Registra qué tipo de canastilla se usó como reemplazo durante la verificación.
ALTER TABLE verificaciones
  ADD COLUMN IF NOT EXISTS tipo_reemplazo TEXT;


-- 3. Columna es_reemplazo en despacho_detalle (si no existe)
--    Marca las líneas de despacho que corresponden a canastillas de reemplazo.
ALTER TABLE despacho_detalle
  ADD COLUMN IF NOT EXISTS es_reemplazo BOOLEAN DEFAULT FALSE;


-- 4. Verificar que los estados 'con_novedad' existan como valores válidos
--    (si hay CHECK constraint en programacion_zona.estado, agregar el valor)
--    Descomenta la siguiente línea solo si existe un constraint que lo requiera:
-- ALTER TABLE programacion_zona DROP CONSTRAINT IF EXISTS programacion_zona_estado_check;
-- ALTER TABLE programacion_zona ADD CONSTRAINT programacion_zona_estado_check
--   CHECK (estado IN ('programada', 'con_novedad', 'liberada', 'cargada'));


-- =============================================================================
-- Fin de la migración
-- =============================================================================
