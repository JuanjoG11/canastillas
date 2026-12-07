-- ═══════════════════════════════════════════════════════════════════════════
-- Listado de vehículos y conductores
-- Ejecutar en Supabase SQL Editor
-- ═══════════════════════════════════════════════════════════════════════════

INSERT INTO vehiculos (placa, descripcion, activo) VALUES
  ('CRZ810', 'JOSE DANILO DIAZ ZAPATA', true),
  ('EQY944', 'CRISTANCHO VILLADA GOVER ALBERTO', true),
  ('ERK303', 'JORGE ALARCÓN', true),
  ('EST067', 'JORGE RIVILLAS', true),
  ('ESU446', 'ALEJANDRO PULGARIN RESTREPO', true),
  ('EYX091', 'CARLOS ANDRES GOMEZ', true),
  ('JVM223', 'JOSE ORLANDO VASQUEZ OSORIO', true),
  ('KOL802', 'FREDY GALLEGO', true),
  ('LUM993', 'JUAN CARLOS LASSO', true),
  ('MAT480', 'HELGUIN AGUIRRE', true),
  ('PEK019', 'JOSE MIGUEL TABARES URIBE', true),
  ('SJT873', 'JUAN CARLOS ARANGO QUINTERO', true),
  ('SLI587', 'MIGUEL ANTONIO GONZALEZ', true),
  ('SMH182', 'JUAN DAVID', true),
  ('SMO183', 'GABRIEL EDUARDO PEREZ REDONDO', true),
  ('SNP761', 'JORGE HERNANN SUAREZ ALZATE', true),
  ('SPQ814', 'VELASCO MARIN CARLOS ALBERTO', true),
  ('SPU120', 'OSWALDO', true),
  ('SQB119', 'CARLOS ARTURO CASTAÑO CHALARCA', true),
  ('SXF257', 'ELIO FABIO RUIZ HINCAPIE', true),
  ('SXG018', 'CONTRATISTA SXG018', true),
  ('SYU652', 'MIGUEL TAMAYO', true),
  ('TJQ665', 'GUILLERMO RODRIGUEZ', true),
  ('TJX795', 'MAURICIO GARAVITO', true),
  ('TMZ674', 'RICARDO TORO', true),
  ('TNH494', 'ADALBERTO MEJIA AMARILES', true),
  ('TRL186', 'RUBEN DARIO ESCOBAR DELGADO', true),
  ('TTL256', 'YIMERSON GARCIA', true),
  ('TZM674', 'RICARDO LOPEZ TORO', true),
  ('VZD334', 'JULIAN CUELLAR', true),
  ('WFV015', 'JOHNNY GRAJALES', true),
  ('WGZ876', 'RICARDO PINEDA GIRALDO', true),
  ('WHM317', 'HUMBERTO PARRA VELEZ', true),
  ('WHM896', 'CUELLAR ALEXANDER', true),
  ('WHN436', 'JOHN MAURICIO DIAZ HIDALGO', true),
  ('WLC133', 'JULIAN GIRALDO QUICENO', true),
  ('WLS478', 'HUMBERTO RINCON ARBOLEDA', true),
  ('WTN748', 'DIEGO ALEJANDRO RATIVA RESTREPO', true)
ON CONFLICT (placa) DO UPDATE SET
  descripcion = EXCLUDED.descripcion,
  activo      = true;
