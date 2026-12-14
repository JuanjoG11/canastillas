-- Agregar nombre_cliente a programacion_zona
-- Ejecutar en Supabase SQL Editor

ALTER TABLE programacion_zona
  ADD COLUMN IF NOT EXISTS nombre_cliente TEXT;
