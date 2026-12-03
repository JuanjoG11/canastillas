-- ═══════════════════════════════════════════════════════════════════════════
-- Auxiliares de entrega — sin login, solo firman en tablet
-- Ejecutar en Supabase SQL Editor
-- ═══════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS auxiliares_entrega (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  cedula     TEXT NOT NULL UNIQUE,
  nombre     TEXT NOT NULL,
  activo     BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE auxiliares_entrega DISABLE ROW LEVEL SECURITY;
GRANT ALL ON auxiliares_entrega TO anon;

CREATE INDEX IF NOT EXISTS idx_aux_entrega_cedula ON auxiliares_entrega(cedula);
CREATE INDEX IF NOT EXISTS idx_aux_entrega_activo ON auxiliares_entrega(activo);

INSERT INTO auxiliares_entrega (cedula, nombre) VALUES
  ('1002730727', 'JHON WILSON GIRALDO CARVAJAL'),
  ('1053849016', 'YHONY ALEXANDER LOPEZ LOPEZ'),
  ('1088825425', 'JUAN DAVID RICO SANCHEZ'),
  ('10138323',   'ROVINSON TORRES RIVERA'),
  ('1088352440', 'JUAN ESTEBAN GALLEGO DIEZ'),
  ('1094956074', 'YERFREY FLOREZ ARROYAVE'),
  ('1099204769', 'MILTON GILMER OSORIO CALLE'),
  ('9910933',    'ARBEY DE JESUS LARGO LARGO'),
  ('10033035',   'CESAR AUGUSTO CASTILLO LONDOÑO'),
  ('1112227774', 'CHRISTIAN DAVID CAICEDO MONTAÑO'),
  ('1112226698', 'JOSE ALEXANDER CONSTAIN PERLAZA'),
  ('1087559558', 'JUAN ALEJANDRO FRANCO MARIN'),
  ('1112778308', 'LUIS CARLOS CADAVID RESTREPO'),
  ('1089933391', 'BRAHIAN STIVEN VALENCIA IGLESIAS'),
  ('1088249115', 'JOHN EDWAR ZAPATA ACEVEDO'),
  ('1088361047', 'MARLON MOISES MURILLO RAMIREZ'),
  ('1089382721', 'SEBASTIAN MONTES RENDON'),
  ('1004671619', 'BRANDON STEVEN GIL BAEZ'),
  ('1004778577', 'JUAN MANUEL DELGADO NARVAEZ'),
  ('1007783801', 'YEISON DAVID RENDON SOTO'),
  ('1088308341', 'JUAN DAVID QUINTERO GRAJALES'),
  ('10005257',   'OSCAR MAURICIO GUARUMO CLAVIJO'),
  ('1038768016', 'ANDRES FELIPE RIOS CAICEDO'),
  ('1004669724', 'QUEBIN ANDRES LOTERO ZAPATA'),
  ('1004737907', 'SANTIAGO HENAO MORALES'),
  ('1004671599', 'YESID PATIÑO LASSO'),
  ('10027683',   'GERMAN GALVEZ CORTES'),
  ('1077087340', 'PABLO ELIECER RAMIREZ VARGAS'),
  ('18517128',   'JHON FREDY MORENO'),
  ('9726421',    'ELKIN GARCIA OCAMPO'),
  ('1087490083', 'JOHN EDWAR GIL GOMEZ'),
  ('1064723579', 'CARLOS ALBERTO JIMENEZ JACOME'),
  ('1088362860', 'ABRAHAN ALBERTO RIOS RAMIREZ'),
  ('1140064142', 'JHON STIVEN UTIMA GRAJALES'),
  ('1079099144', 'JAIDER ANTONIO MARTINEZ PALACIOS'),
  ('1064310724', 'JUAN JOSE CONTRERAS HERNANDEZ'),
  ('1089097145', 'MANUEL ALEJANDRO RAMIREZ OVALLE'),
  ('1055831421', 'SAMUEL ANDRES ARIAS ARCILA'),
  ('1004669887', 'CRISTIAN MAURICIO GIRALDO RAMIREZ'),
  ('18519474',   'OSCAR MAURICIO RESTREPO MORENO'),
  ('1088331177', 'MICHAEL STEVEN HENAO RODRIGUEZ')
ON CONFLICT (cedula) DO UPDATE SET nombre = EXCLUDED.nombre, activo = true;

-- Ajustar FK de despachos para apuntar a auxiliares_entrega en lugar de usuarios
-- (los campos aux_entrega_1_id y aux_entrega_2_id ahora referencian esta tabla)
-- Si la tabla despachos ya existe, actualizar las columnas:

ALTER TABLE despachos
  DROP COLUMN IF EXISTS aux_entrega_1_id,
  DROP COLUMN IF EXISTS aux_entrega_2_id;

ALTER TABLE despachos
  ADD COLUMN aux_entrega_1_id TEXT REFERENCES auxiliares_entrega(id) ON DELETE SET NULL,
  ADD COLUMN aux_entrega_2_id TEXT REFERENCES auxiliares_entrega(id) ON DELETE SET NULL;

-- Igual para cuadres
ALTER TABLE cuadres
  DROP COLUMN IF EXISTS firma_aux_entrega_1,
  DROP COLUMN IF EXISTS firma_aux_entrega_2;

ALTER TABLE cuadres
  ADD COLUMN aux_entrega_1_id  TEXT REFERENCES auxiliares_entrega(id) ON DELETE SET NULL,
  ADD COLUMN aux_entrega_2_id  TEXT REFERENCES auxiliares_entrega(id) ON DELETE SET NULL,
  ADD COLUMN firma_aux_entrega_1 TEXT,
  ADD COLUMN firma_aux_entrega_2 TEXT;

-- Igual para faltantes
ALTER TABLE faltantes
  DROP CONSTRAINT IF EXISTS faltantes_auxiliar_id_fkey;

ALTER TABLE faltantes
  ADD CONSTRAINT faltantes_auxiliar_id_fkey
  FOREIGN KEY (auxiliar_id) REFERENCES auxiliares_entrega(id) ON DELETE RESTRICT;

NOTIFY pgrst, 'reload schema';
