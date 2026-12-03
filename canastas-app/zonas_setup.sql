-- ═════════════════════════════════════════════════════════════════════════
-- Zonas con tipo de canastilla
-- Códigos = BATCH del WMS (tal como vienen en el archivo de cubetas)
-- 7000-7002 · 7008-7010  → grande  (Alpina)
-- 7004-7007              → pequena (TYM)
-- 9450-9451 · 9550 · 9560 · 9600 → grande
-- 9453-9461 · 9552-9559 · 9601-9606 → pequena (TAT)
-- Ejecutar después de fase1_schema_completo.sql
-- ═════════════════════════════════════════════════════════════════════════

INSERT INTO zonas (codigo, tipo_id) VALUES

  -- ── 70xx ────────────────────────────────────────────────────────────────
  ('7000',  'grande'),
  ('701',   'grande'),
  ('7001',  'grande'),
  ('7002',  'grande'),
  ('7004',  'pequena'),
  ('7005',  'pequena'),
  ('7006',  'pequena'),
  ('7007',  'pequena'),
  ('7008',  'grande'),
  ('7009',  'grande'),
  ('7010',  'grande'),

  -- ── 94xx (Risaralda) ────────────────────────────────────────────────────
  ('9450',  'grande'),
  ('9451',  'grande'),
  ('9453',  'pequena'),
  ('9454',  'pequena'),
  ('9455',  'pequena'),
  ('9456',  'pequena'),
  ('9457',  'pequena'),
  ('9458',  'pequena'),
  ('9459',  'pequena'),
  ('9460',  'pequena'),
  ('9461',  'pequena'),

  -- ── 95xx (Caldas) ───────────────────────────────────────────────────────
  ('9550',  'grande'),
  ('9560',  'grande'),
  ('9552',  'pequena'),
  ('9553',  'pequena'),
  ('9554',  'pequena'),
  ('9555',  'pequena'),
  ('9556',  'pequena'),
  ('9557',  'pequena'),
  ('9558',  'pequena'),
  ('9559',  'pequena'),

  -- ── 96xx (Quindío) ─────────────────────────────────────────────────────
  ('9600',  'grande'),
  ('9601',  'pequena'),
  ('9602',  'pequena'),
  ('9603',  'pequena'),
  ('9604',  'pequena'),
  ('9605',  'pequena'),
  ('9606',  'pequena')

ON CONFLICT (codigo) DO UPDATE SET tipo_id = EXCLUDED.tipo_id;

-- Si existían zonas con prefijo (E7001, M9450, P7004...) se desactivan
-- para que no ensucien los listados:
UPDATE zonas SET activa = false
WHERE codigo ~ '^[EMP][0-9]'
  AND activa = true;
