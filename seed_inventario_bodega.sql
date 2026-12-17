-- Saldo físico inicial bodega — 2025
-- Ejecutar una sola vez en el SQL Editor de Supabase.

INSERT INTO inventario_bodega (id, grandes, medianas, pequenas, estibas, updated_at)
VALUES ('main', 2837, 4750, 675, 66, now())
ON CONFLICT (id) DO UPDATE SET
  grandes    = 2837,
  medianas   = 4750,
  pequenas   = 675,
  estibas    = 66,
  updated_at = now();
