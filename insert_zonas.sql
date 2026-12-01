-- ═══════════════════════════════════════════════════════════════════════════
-- Zonas con tipo de canastilla
-- SUPERMERCADOS → grande (Alpina)
-- TAT           → pequena (TYM)
-- Ejecutar después de fase1_schema_completo.sql
-- ═══════════════════════════════════════════════════════════════════════════

INSERT INTO zonas (codigo, tipo_id) VALUES

  -- ── RISARALDA · SUPERMERCADOS ──────────────────────────────────────────
  ('E7001',  'grande'),
  ('M9450',  'grande'),
  ('M9451',  'grande'),

  -- ── RISARALDA · TAT ────────────────────────────────────────────────────
  ('M9453',  'pequena'),
  ('M9454',  'pequena'),
  ('M9455',  'pequena'),
  ('M9456',  'pequena'),
  ('M9457',  'pequena'),
  ('M9458',  'pequena'),
  ('M9459',  'pequena'),
  ('M9460',  'pequena'),
  ('M9461',  'pequena'),
  ('P7004',  'pequena'),
  ('P7005',  'pequena'),
  ('P7006',  'pequena'),
  ('P7007',  'pequena'),

  -- ── QUINDÍO · SUPERMERCADOS ────────────────────────────────────────────
  ('M9600',  'grande'),
  ('P7008',  'grande'),
  ('P7009',  'grande'),
  ('P7010',  'grande'),

  -- ── QUINDÍO · TAT ──────────────────────────────────────────────────────
  ('M9601',  'pequena'),
  ('M9602',  'pequena'),
  ('M9603',  'pequena'),
  ('M9604',  'pequena'),
  ('M9605',  'pequena'),
  ('M9606',  'pequena'),

  -- ── CALDAS · SUPERMERCADOS ─────────────────────────────────────────────
  ('E7000',  'grande'),
  ('M9550',  'grande'),
  ('M9560',  'grande'),
  ('P7000',  'grande'),
  ('P7001',  'grande'),
  ('P7002',  'grande'),

  -- ── CALDAS · TAT ───────────────────────────────────────────────────────
  ('M9552',  'pequena'),
  ('M9553',  'pequena'),
  ('M9554',  'pequena'),
  ('M9555',  'pequena'),
  ('M9556',  'pequena'),
  ('M9557',  'pequena'),
  ('M9558',  'pequena'),
  ('M9559',  'pequena')

ON CONFLICT (codigo) DO UPDATE SET tipo_id = EXCLUDED.tipo_id;
