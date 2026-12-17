-- ═══════════════════════════════════════════════════════════════════════════
-- Control de Canastillas TYM — Schema Fase 1 completo
-- TIENDAS Y MARCAS DEL EJE CAFETERO S.A.S. · NIT 900.973.932-9
-- Ejecutar completo en SQL Editor de Supabase
--
-- NOTA: No se usan columnas GENERATED ALWAYS AS (no compatibles en Supabase).
--       Los valores calculados se calculan en la app y se guardan como INTEGER.
-- ═══════════════════════════════════════════════════════════════════════════

-- ─── 0. LIMPIAR TABLAS ANTERIORES (en orden inverso de dependencias) ─────────
-- Necesario porque tablas de scripts previos pueden existir con otra estructura.

DROP TABLE IF EXISTS auditoria            CASCADE;
DROP TABLE IF EXISTS movimientos          CASCADE;
DROP TABLE IF EXISTS actas                CASCADE;
DROP TABLE IF EXISTS mula_alpina          CASCADE;
DROP TABLE IF EXISTS inventario_bodega     CASCADE;
DROP TABLE IF EXISTS kardex_cliente       CASCADE;
DROP TABLE IF EXISTS faltantes            CASCADE;
DROP TABLE IF EXISTS cuadre_detalle       CASCADE;
DROP TABLE IF EXISTS cuadres              CASCADE;
DROP TABLE IF EXISTS comprobantes_calle   CASCADE;
DROP TABLE IF EXISTS despacho_detalle     CASCADE;
DROP TABLE IF EXISTS despachos            CASCADE;
DROP TABLE IF EXISTS verificaciones       CASCADE;
DROP TABLE IF EXISTS programacion_zona    CASCADE;
DROP TABLE IF EXISTS importacion_detalle  CASCADE;
DROP TABLE IF EXISTS importaciones        CASCADE;
DROP TABLE IF EXISTS clientes             CASCADE;
DROP TABLE IF EXISTS vehiculos            CASCADE;
DROP TABLE IF EXISTS zonas                CASCADE;
DROP TABLE IF EXISTS valores_canastilla   CASCADE;
DROP TABLE IF EXISTS tipos_canastilla     CASCADE;
DROP TABLE IF EXISTS parametros           CASCADE;
DROP TABLE IF EXISTS usuarios             CASCADE;

-- Tablas del modelo anterior (por si existen)
DROP TABLE IF EXISTS movimientos_cliente  CASCADE;
DROP TABLE IF EXISTS inventario_general   CASCADE;
DROP TABLE IF EXISTS inventario_inicial   CASCADE;
DROP TABLE IF EXISTS viajes               CASCADE;
DROP TABLE IF EXISTS conductores          CASCADE;
DROP TABLE IF EXISTS auxiliares           CASCADE;
DROP TABLE IF EXISTS estado               CASCADE;
DROP TABLE IF EXISTS config               CASCADE;
DROP TABLE IF EXISTS conteo_arrume        CASCADE;
DROP TABLE IF EXISTS stock_diario         CASCADE;

-- ─── 1. USUARIOS Y ROLES ────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS usuarios (
  id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  cedula      TEXT NOT NULL UNIQUE,
  nombre      TEXT NOT NULL,
  cargo       TEXT,
  roles       TEXT[] NOT NULL DEFAULT '{}',
  pin         TEXT NOT NULL,
  activo      BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_usuarios_cedula ON usuarios(cedula);
CREATE INDEX IF NOT EXISTS idx_usuarios_activo ON usuarios(activo);

-- ─── 2. TIPOS DE CANASTILLA ──────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS tipos_canastilla (
  id      TEXT PRIMARY KEY,
  nombre  TEXT NOT NULL,
  dueno   TEXT NOT NULL CHECK (dueno IN ('Alpina', 'TYM')),
  activo  BOOLEAN NOT NULL DEFAULT true
);

INSERT INTO tipos_canastilla (id, nombre, dueno) VALUES
  ('grande',  'Grande',  'Alpina'),
  ('mediana', 'Mediana', 'Alpina'),
  ('pequena', 'Pequeña', 'TYM')
ON CONFLICT (id) DO NOTHING;

-- ─── 3. VALORES DE COBRO ────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS valores_canastilla (
  id              TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  tipo_id         TEXT NOT NULL REFERENCES tipos_canastilla(id),
  valor           INTEGER NOT NULL CHECK (valor > 0),
  vigente_desde   DATE NOT NULL,
  vigente_hasta   DATE,
  creado_por      TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_valores_tipo ON valores_canastilla(tipo_id);

INSERT INTO valores_canastilla (tipo_id, valor, vigente_desde) VALUES
  ('grande',  15000, '2026-01-01'),
  ('mediana', 13000, '2026-01-01'),
  ('pequena', 12000, '2026-01-01')
ON CONFLICT DO NOTHING;

-- ─── 4. ZONAS ───────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS zonas (
  codigo      TEXT PRIMARY KEY,
  tipo_id     TEXT REFERENCES tipos_canastilla(id),
  activa      BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_zonas_tipo   ON zonas(tipo_id);
CREATE INDEX IF NOT EXISTS idx_zonas_activa ON zonas(activa);

-- ─── 5. VEHÍCULOS ───────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS vehiculos (
  placa       TEXT PRIMARY KEY,
  descripcion TEXT,
  activo      BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─── 6. CLIENTES ────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS clientes (
  id                   TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  codigo               TEXT UNIQUE,
  nombre               TEXT NOT NULL,
  zona                 TEXT,
  ciudad               TEXT,
  autorizado_prestamo  BOOLEAN NOT NULL DEFAULT false,
  tope_grandes         INTEGER,
  tope_medianas        INTEGER,
  tope_pequenas        INTEGER,
  plazo_dias           INTEGER,
  activo               BOOLEAN NOT NULL DEFAULT true,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_clientes_codigo ON clientes(codigo);
CREATE INDEX IF NOT EXISTS idx_clientes_zona   ON clientes(zona);
CREATE INDEX IF NOT EXISTS idx_clientes_activo ON clientes(activo);

-- ─── 7. IMPORTACIONES ───────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS importaciones (
  id               TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  fecha_operacion  DATE NOT NULL,
  nombre_archivo   TEXT NOT NULL,
  usuario_id       TEXT REFERENCES usuarios(id) ON DELETE SET NULL,
  total_filas      INTEGER NOT NULL DEFAULT 0,
  total_zonas      INTEGER NOT NULL DEFAULT 0,
  estado           TEXT NOT NULL DEFAULT 'ok' CHECK (estado IN ('ok', 'con_errores')),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS importacion_detalle (
  id               TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  importacion_id   TEXT NOT NULL REFERENCES importaciones(id) ON DELETE CASCADE,
  caja_real        TEXT NOT NULL,
  zona             TEXT NOT NULL,
  pedido           TEXT,
  documento        TEXT,
  nombre_cliente   TEXT,
  fecha_picking    DATE,
  estado_caja      TEXT
);

CREATE INDEX IF NOT EXISTS idx_impdet_importacion ON importacion_detalle(importacion_id);
CREATE INDEX IF NOT EXISTS idx_impdet_zona        ON importacion_detalle(zona);

-- ─── 8. PROGRAMACIÓN DE ZONA ────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS programacion_zona (
  id                   TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  importacion_id       TEXT NOT NULL REFERENCES importaciones(id) ON DELETE CASCADE,
  fecha_operacion      DATE NOT NULL,
  zona                 TEXT NOT NULL REFERENCES zonas(codigo) ON DELETE RESTRICT,
  tipo_id              TEXT NOT NULL REFERENCES tipos_canastilla(id),
  cantidad_programada  INTEGER NOT NULL DEFAULT 0,
  estado               TEXT NOT NULL DEFAULT 'programada'
                        CHECK (estado IN ('programada','con_novedad','liberada','cargada')),
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_progzona_fecha  ON programacion_zona(fecha_operacion);
CREATE INDEX IF NOT EXISTS idx_progzona_zona   ON programacion_zona(zona);
CREATE INDEX IF NOT EXISTS idx_progzona_estado ON programacion_zona(estado);
CREATE UNIQUE INDEX IF NOT EXISTS idx_progzona_fecha_zona
  ON programacion_zona(fecha_operacion, zona);

-- ─── 9. VERIFICACIONES DE ARRUME ────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS verificaciones (
  id                   TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  programacion_id      TEXT NOT NULL REFERENCES programacion_zona(id) ON DELETE CASCADE,
  conteo_grandes       INTEGER NOT NULL DEFAULT 0,
  conteo_medianas      INTEGER NOT NULL DEFAULT 0,
  conteo_pequenas      INTEGER NOT NULL DEFAULT 0,
  tiene_novedad        BOOLEAN NOT NULL DEFAULT false,
  tipo_novedad         TEXT,
  descripcion_novedad  TEXT,
  es_sustitucion       BOOLEAN NOT NULL DEFAULT false,
  cant_sustitucion     INTEGER NOT NULL DEFAULT 0,
  usuario_id           TEXT REFERENCES usuarios(id) ON DELETE SET NULL,
  fecha_hora           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_verif_programacion ON verificaciones(programacion_id);

-- ─── 10. DESPACHOS ───────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS despachos (
  id                  TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  fecha_operacion     DATE NOT NULL,
  vehiculo_placa      TEXT NOT NULL REFERENCES vehiculos(placa),
  aux_despacho_id     TEXT REFERENCES usuarios(id) ON DELETE SET NULL,
  aux_entrega_1_id    TEXT REFERENCES usuarios(id) ON DELETE SET NULL,
  aux_entrega_2_id    TEXT REFERENCES usuarios(id) ON DELETE SET NULL,
  estado              TEXT NOT NULL DEFAULT 'en_ruta'
                       CHECK (estado IN ('en_ruta','cerrado_sin_novedad','cerrado_con_faltante','en_disputa')),
  firma_aux_despacho  TEXT,
  firma_aux_entrega_1 TEXT,
  firma_aux_entrega_2 TEXT,
  acta_pdf_url        TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_despachos_fecha    ON despachos(fecha_operacion);
CREATE INDEX IF NOT EXISTS idx_despachos_estado   ON despachos(estado);
CREATE INDEX IF NOT EXISTS idx_despachos_vehiculo ON despachos(vehiculo_placa);

-- ─── 11. DETALLE DE DESPACHO ─────────────────────────────────────────────────
-- cantidad_final se calcula en la app: liberada - reduccion + bajas + neg_leche

CREATE TABLE IF NOT EXISTS despacho_detalle (
  id                 TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  despacho_id        TEXT NOT NULL REFERENCES despachos(id) ON DELETE CASCADE,
  programacion_id    TEXT REFERENCES programacion_zona(id) ON DELETE SET NULL,
  zona               TEXT NOT NULL,
  tipo_id            TEXT NOT NULL REFERENCES tipos_canastilla(id),
  cantidad_liberada  INTEGER NOT NULL DEFAULT 0,
  cantidad_reduccion INTEGER NOT NULL DEFAULT 0,
  motivo_reduccion   TEXT,
  cantidad_bajas     INTEGER NOT NULL DEFAULT 0,
  doc_bajas          TEXT,
  cantidad_neg_leche INTEGER NOT NULL DEFAULT 0,
  doc_neg_leche      TEXT,
  cantidad_final     INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_despdet_despacho ON despacho_detalle(despacho_id);

-- ─── 12. COMPROBANTES EN CALLE ───────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS comprobantes_calle (
  id              TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  despacho_id     TEXT NOT NULL REFERENCES despachos(id) ON DELETE CASCADE,
  cliente_id      TEXT REFERENCES clientes(id) ON DELETE SET NULL,
  tipo_movimiento TEXT NOT NULL CHECK (tipo_movimiento IN ('prestamo','recuperacion')),
  tipo_id         TEXT NOT NULL REFERENCES tipos_canastilla(id),
  cantidad        INTEGER NOT NULL CHECK (cantidad > 0),
  foto_url        TEXT,
  digitado_por_id TEXT REFERENCES usuarios(id) ON DELETE SET NULL,
  fecha_hora      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_comprobantes_despacho ON comprobantes_calle(despacho_id);
CREATE INDEX IF NOT EXISTS idx_comprobantes_cliente  ON comprobantes_calle(cliente_id);

-- ─── 13. CUADRES ────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS cuadres (
  id                  TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  despacho_id         TEXT NOT NULL UNIQUE REFERENCES despachos(id) ON DELETE CASCADE,
  aux_recibo_id       TEXT REFERENCES usuarios(id) ON DELETE SET NULL,
  firma_aux_recibo    TEXT,
  firma_aux_entrega_1 TEXT,
  firma_aux_entrega_2 TEXT,
  acta_pdf_url        TEXT,
  observacion         TEXT,
  fecha_hora          TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─── 14. DETALLE DE CUADRE ───────────────────────────────────────────────────
-- esperado = salio - prestamos  (calculado en app)
-- faltante = max(0, esperado - regreso_bueno - danadas)  (calculado en app)

CREATE TABLE IF NOT EXISTS cuadre_detalle (
  id            TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  cuadre_id     TEXT NOT NULL REFERENCES cuadres(id) ON DELETE CASCADE,
  tipo_id       TEXT NOT NULL REFERENCES tipos_canastilla(id),
  salio         INTEGER NOT NULL DEFAULT 0,
  prestamos     INTEGER NOT NULL DEFAULT 0,
  esperado      INTEGER NOT NULL DEFAULT 0,
  regreso_bueno INTEGER NOT NULL DEFAULT 0,
  danadas       INTEGER NOT NULL DEFAULT 0,
  recuperadas   INTEGER NOT NULL DEFAULT 0,
  faltante      INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_cuadredet_cuadre ON cuadre_detalle(cuadre_id);

-- ─── 15. FALTANTES ──────────────────────────────────────────────────────────
-- valor_total = cantidad * valor_unitario  (calculado en app)

CREATE TABLE IF NOT EXISTS faltantes (
  id               TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  cuadre_id        TEXT NOT NULL REFERENCES cuadres(id) ON DELETE CASCADE,
  auxiliar_id      TEXT NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
  tipo_id          TEXT NOT NULL REFERENCES tipos_canastilla(id),
  cantidad         INTEGER NOT NULL CHECK (cantidad > 0),
  valor_unitario   INTEGER NOT NULL,
  valor_total      INTEGER NOT NULL DEFAULT 0,
  estado           TEXT NOT NULL DEFAULT 'pendiente'
                    CHECK (estado IN ('pendiente','en_disputa','aprobado','descontado','anulado')),
  quincena         TEXT,
  aprobado_por_id  TEXT REFERENCES usuarios(id) ON DELETE SET NULL,
  fecha_aprobacion TIMESTAMPTZ,
  motivo_ajuste    TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_faltantes_auxiliar ON faltantes(auxiliar_id);
CREATE INDEX IF NOT EXISTS idx_faltantes_estado   ON faltantes(estado);
CREATE INDEX IF NOT EXISTS idx_faltantes_quincena ON faltantes(quincena);

-- ─── 16. KARDEX DE CLIENTES ──────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS kardex_cliente (
  id              TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  cliente_id      TEXT NOT NULL REFERENCES clientes(id) ON DELETE RESTRICT,
  tipo_id         TEXT NOT NULL REFERENCES tipos_canastilla(id),
  tipo_movimiento TEXT NOT NULL
                   CHECK (tipo_movimiento IN ('saldo_inicial','prestamo','recuperacion','ajuste')),
  cantidad        INTEGER NOT NULL,
  comprobante_id  TEXT REFERENCES comprobantes_calle(id) ON DELETE SET NULL,
  despacho_id     TEXT REFERENCES despachos(id) ON DELETE SET NULL,
  usuario_id      TEXT REFERENCES usuarios(id) ON DELETE SET NULL,
  notas           TEXT,
  fecha_hora      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kardex_cliente ON kardex_cliente(cliente_id);
CREATE INDEX IF NOT EXISTS idx_kardex_tipo    ON kardex_cliente(tipo_id);

-- ─── 17. MULA ALPINA ─────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS mula_alpina (
  id                  TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  fecha_hora          TIMESTAMPTZ NOT NULL DEFAULT now(),
  sentido             TEXT NOT NULL CHECK (sentido IN ('recibo','despacho','devolucion')),
  numero_factura      TEXT,
  grandes             INTEGER NOT NULL DEFAULT 0 CHECK (grandes   >= 0),
  medianas            INTEGER NOT NULL DEFAULT 0 CHECK (medianas  >= 0),
  pequenas            INTEGER NOT NULL DEFAULT 0 CHECK (pequenas  >= 0),
  -- compatibilidad con informes antiguos
  tipo_id             TEXT REFERENCES tipos_canastilla(id),
  cantidad            INTEGER NOT NULL DEFAULT 0 CHECK (cantidad >= 0),
  conductor_nombre    TEXT,
  conductor_cedula    TEXT,
  placa_mula          TEXT,
  foto_soporte        TEXT,
  foto_formato_url    TEXT,
  firma_lider_url     TEXT,
  firma_conductor_url TEXT,
  lider_id            TEXT REFERENCES usuarios(id) ON DELETE SET NULL,
  acta_pdf_url        TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mula_fecha   ON mula_alpina(fecha_hora);
CREATE INDEX IF NOT EXISTS idx_mula_sentido ON mula_alpina(sentido);

-- ─── 17b. INVENTARIO DE BODEGA ───────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS inventario_bodega (
  id         TEXT PRIMARY KEY DEFAULT 'main',
  grandes    INTEGER NOT NULL DEFAULT 0 CHECK (grandes   >= 0),
  medianas   INTEGER NOT NULL DEFAULT 0 CHECK (medianas  >= 0),
  pequenas   INTEGER NOT NULL DEFAULT 0 CHECK (pequenas  >= 0),
  estibas    INTEGER NOT NULL DEFAULT 0 CHECK (estibas   >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO inventario_bodega (id) VALUES ('main') ON CONFLICT (id) DO NOTHING;

-- ─── 18. ACTAS ───────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS actas (
  id            TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  consecutivo   TEXT NOT NULL UNIQUE,
  tipo_acta     TEXT NOT NULL,
  referencia_id TEXT NOT NULL,
  texto_firmado TEXT NOT NULL,
  pdf_url       TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_actas_tipo ON actas(tipo_acta);

-- ─── 19. MOVIMIENTOS ─────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS movimientos (
  id            TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  fecha_hora    TIMESTAMPTZ NOT NULL DEFAULT now(),
  tipo_id       TEXT NOT NULL REFERENCES tipos_canastilla(id),
  cantidad      INTEGER NOT NULL,
  origen        TEXT NOT NULL,
  destino       TEXT NOT NULL,
  motivo        TEXT NOT NULL,
  acta_id       TEXT REFERENCES actas(id) ON DELETE SET NULL,
  referencia_id TEXT,
  usuario_id    TEXT REFERENCES usuarios(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_movimientos_fecha   ON movimientos(fecha_hora DESC);
CREATE INDEX IF NOT EXISTS idx_movimientos_tipo    ON movimientos(tipo_id);
CREATE INDEX IF NOT EXISTS idx_movimientos_origen  ON movimientos(origen);
CREATE INDEX IF NOT EXISTS idx_movimientos_destino ON movimientos(destino);

-- ─── 20. PARÁMETROS ──────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS parametros (
  id                      TEXT PRIMARY KEY DEFAULT 'main',
  hora_alerta_importacion TIME NOT NULL DEFAULT '21:00',
  reparto_faltante_2aux   TEXT NOT NULL DEFAULT '50/50',
  texto_acta_cargue       TEXT NOT NULL DEFAULT
    'Yo, [nombre], identificado con C.C. [numero], auxiliar de entrega del vehículo [placa], zonas [zonas], declaro haber recibido en buen estado [X] canastillas grandes Alpina, [X] medianas Alpina y [X] pequeñas propias, el [fecha] a las [hora]. Me comprometo a responder por ellas y a entregarlas completas al cierre de la jornada, o a soportar con comprobante firmado por el cliente las que queden en préstamo a clientes autorizados. Si al cierre hay faltantes sin justificar, autorizo a TIENDAS Y MARCAS DEL EJE CAFETERO S.A.S. a descontar de mi salario el valor correspondiente, según la tabla vigente de valores por canastilla.',
  texto_acta_cuadre       TEXT NOT NULL DEFAULT
    'En el cierre de la ruta del [fecha], vehículo [placa], se registra un faltante, incluidas las canastillas dañadas, de [X] grandes, [X] medianas y [X] pequeñas, por un valor total de $[valor]. Reconozco este faltante y autorizo a TIENDAS Y MARCAS DEL EJE CAFETERO S.A.S. a descontarlo de mi salario en la próxima quincena. [Observaciones del auxiliar, si las hay.]',
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO parametros (id) VALUES ('main') ON CONFLICT (id) DO NOTHING;

-- ─── 21. AUDITORÍA ───────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS auditoria (
  id              TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  usuario_id      TEXT REFERENCES usuarios(id) ON DELETE SET NULL,
  accion          TEXT NOT NULL,
  tabla           TEXT NOT NULL,
  registro_id     TEXT,
  valor_anterior  JSONB,
  valor_nuevo     JSONB,
  fecha_hora      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_auditoria_usuario ON auditoria(usuario_id);
CREATE INDEX IF NOT EXISTS idx_auditoria_tabla   ON auditoria(tabla);
CREATE INDEX IF NOT EXISTS idx_auditoria_fecha   ON auditoria(fecha_hora DESC);

-- ─── 22. RLS DESACTIVADO ─────────────────────────────────────────────────────

ALTER TABLE usuarios             DISABLE ROW LEVEL SECURITY;
ALTER TABLE tipos_canastilla     DISABLE ROW LEVEL SECURITY;
ALTER TABLE valores_canastilla   DISABLE ROW LEVEL SECURITY;
ALTER TABLE zonas                DISABLE ROW LEVEL SECURITY;
ALTER TABLE vehiculos            DISABLE ROW LEVEL SECURITY;
ALTER TABLE clientes             DISABLE ROW LEVEL SECURITY;
ALTER TABLE importaciones        DISABLE ROW LEVEL SECURITY;
ALTER TABLE importacion_detalle  DISABLE ROW LEVEL SECURITY;
ALTER TABLE programacion_zona    DISABLE ROW LEVEL SECURITY;
ALTER TABLE verificaciones       DISABLE ROW LEVEL SECURITY;
ALTER TABLE despachos            DISABLE ROW LEVEL SECURITY;
ALTER TABLE despacho_detalle     DISABLE ROW LEVEL SECURITY;
ALTER TABLE comprobantes_calle   DISABLE ROW LEVEL SECURITY;
ALTER TABLE cuadres              DISABLE ROW LEVEL SECURITY;
ALTER TABLE cuadre_detalle       DISABLE ROW LEVEL SECURITY;
ALTER TABLE faltantes            DISABLE ROW LEVEL SECURITY;
ALTER TABLE kardex_cliente       DISABLE ROW LEVEL SECURITY;
ALTER TABLE mula_alpina          DISABLE ROW LEVEL SECURITY;
ALTER TABLE inventario_bodega     DISABLE ROW LEVEL SECURITY;
ALTER TABLE actas                DISABLE ROW LEVEL SECURITY;
ALTER TABLE movimientos          DISABLE ROW LEVEL SECURITY;
ALTER TABLE parametros           DISABLE ROW LEVEL SECURITY;
ALTER TABLE auditoria            DISABLE ROW LEVEL SECURITY;

-- ─── 23. GRANTS ──────────────────────────────────────────────────────────────

GRANT ALL ON usuarios             TO anon;
GRANT ALL ON tipos_canastilla     TO anon;
GRANT ALL ON valores_canastilla   TO anon;
GRANT ALL ON zonas                TO anon;
GRANT ALL ON vehiculos            TO anon;
GRANT ALL ON clientes             TO anon;
GRANT ALL ON importaciones        TO anon;
GRANT ALL ON importacion_detalle  TO anon;
GRANT ALL ON programacion_zona    TO anon;
GRANT ALL ON verificaciones       TO anon;
GRANT ALL ON despachos            TO anon;
GRANT ALL ON despacho_detalle     TO anon;
GRANT ALL ON comprobantes_calle   TO anon;
GRANT ALL ON cuadres              TO anon;
GRANT ALL ON cuadre_detalle       TO anon;
GRANT ALL ON faltantes            TO anon;
GRANT ALL ON kardex_cliente       TO anon;
GRANT ALL ON mula_alpina          TO anon;
GRANT ALL ON inventario_bodega     TO anon;
GRANT ALL ON actas                TO anon;
GRANT ALL ON movimientos          TO anon;
GRANT ALL ON parametros           TO anon;
GRANT ALL ON auditoria            TO anon;

-- ─── 24. USUARIOS DE PRUEBA (PIN = '1234' para todos) ────────────────────────

INSERT INTO usuarios (cedula, nombre, cargo, roles, pin) VALUES
  ('1000000001', 'ADMIN SISTEMA',           'Administrador',
   ARRAY['administrador'],                                          '1234'),
  ('1000000002', 'JUAN FACTURADOR',         'Facturador',
   ARRAY['facturador'],                                            '1234'),
  ('1000000003', 'PEDRO DESPACHADOR',       'Despachador',
   ARRAY['despachador'],                                           '1234'),
  ('1000000004', 'CARLOS AUX DESPACHO',     'Auxiliar de Despacho',
   ARRAY['aux_despacho'],                                          '1234'),
  ('1000000005', 'LUIS AUX ENTREGA',        'Auxiliar de Entrega',
   ARRAY['aux_entrega'],                                           '1234'),
  ('1000000006', 'MIGUEL AUX RECIBO',       'Auxiliar de Recibo',
   ARRAY['aux_recibo'],                                            '1234'),
  ('1000000007', 'JORGE LIDER DESCARGUE',   'Líder de Descargue',
   ARRAY['lider_descargue'],                                       '1234'),
  ('1000000008', 'ANDREA LIDER COMERCIAL',  'Líder Comercial',
   ARRAY['lider_comercial'],                                       '1234'),
  ('1000000009', 'DIANA JEFE LOGISTICO',    'Jefe Logístico',
   ARRAY['jefe_logistico'],                                        '1234'),
  ('1000000010', 'ROSA GESTION HUMANA',     'Gestión Humana',
   ARRAY['gestion_humana'],                                        '1234'),
  ('1000000011', 'MARIO MULTIROL',          'Despachador / Aux Despacho',
   ARRAY['despachador','aux_despacho'],                            '1234'),
  ('1000000099', 'ERIKA ADMIN',             'Administrador TYM',
   ARRAY['administrador','jefe_logistico','lider_proceso'],        '1234')
ON CONFLICT (cedula) DO NOTHING;

-- ─── 25. VEHÍCULOS DE PRUEBA ─────────────────────────────────────────────────

INSERT INTO vehiculos (placa, descripcion) VALUES
  ('ABC-123', 'Camión ruta norte'),
  ('DEF-456', 'Camión ruta sur'),
  ('GHI-789', 'Camión ruta centro')
ON CONFLICT (placa) DO NOTHING;

-- ═══════════════════════════════════════════════════════════════════════════
-- FIN — 21 tablas, índices, parámetros, 12 usuarios de prueba, 3 vehículos
-- ═══════════════════════════════════════════════════════════════════════════
