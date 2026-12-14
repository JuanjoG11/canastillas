/**
 * db.js — Capa de datos principal · Supabase REST
 * Control de Canastillas TYM · Fase 1
 *
 * Cubre: usuarios, tipos_canastilla, valores_canastilla,
 *        zonas, vehiculos, parametros, auditoria
 */

const SUPABASE_URL  = 'https://oghprxgonszqtoslreod.supabase.co';
const SUPABASE_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9naHByeGdvbnN6cXRvc2xyZW9kIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQ2MzE4NjYsImV4cCI6MjEwMDIwNzg2Nn0.tXmRLkAXjXl2w2mRhm8IYgkmBm5qfoUtijLT6Mjf2j4';

const DB = (() => {

  const BASE = SUPABASE_URL + '/rest/v1';
  const H = {
    'apikey':        SUPABASE_ANON,
    'Authorization': 'Bearer ' + SUPABASE_ANON,
    'Content-Type':  'application/json',
    'Prefer':        'return=representation',
  };

  async function api(method, path, body = null, extraH = {}) {
    const opts = { method, headers: { ...H, ...extraH } };
    if (body !== null) opts.body = JSON.stringify(body);
    const res  = await fetch(BASE + path, opts);
    const text = await res.text();
    if (!res.ok) {
      let msg = text;
      try { msg = JSON.parse(text).message || text; } catch {}
      throw new Error(msg);
    }
    if (!text) return null;
    try { return JSON.parse(text); } catch { return text; }
  }

  const GET    = p       => api('GET',    p);
  const POST   = (p, b)  => api('POST',   p, b);
  const PATCH  = (p, b)  => api('PATCH',  p, b, { Prefer: 'return=representation' });
  const DELETE = p       => api('DELETE', p);

  function first(data) { return Array.isArray(data) ? data[0] : data; }

  // ═══════════════════════════════════════════════════════
  // USUARIOS
  // ═══════════════════════════════════════════════════════

  let _usuariosCache = null;

  function _invalidarUsuarios() { _usuariosCache = null; }

  async function getUsuarios(soloActivos = false) {
    if (_usuariosCache) {
      return soloActivos ? _usuariosCache.filter(u => u.activo) : _usuariosCache;
    }
    const data = await GET('/usuarios?order=nombre.asc');
    _usuariosCache = data || [];
    return soloActivos ? _usuariosCache.filter(u => u.activo) : _usuariosCache;
  }

  async function getUsuarioById(id) {
    const list = await getUsuarios();
    return list.find(u => u.id === id) || null;
  }

  async function getUsuariosPorRol(rol) {
    const all = await getUsuarios(true);
    return all.filter(u => Array.isArray(u.roles) && u.roles.includes(rol));
  }

  async function crearUsuario({ cedula, nombre, cargo, roles, pin }) {
    const data = await POST('/usuarios', {
      cedula:  cedula.trim(),
      nombre:  nombre.trim().toUpperCase(),
      cargo:   cargo?.trim() || null,
      roles:   roles || [],
      pin:     pin.trim(),
      activo:  true,
    });
    _invalidarUsuarios();
    return first(data);
  }

  async function actualizarUsuario(id, campos) {
    const data = await PATCH(`/usuarios?id=eq.${encodeURIComponent(id)}`, {
      ...campos,
      updated_at: new Date().toISOString(),
    });
    _invalidarUsuarios();
    return first(data);
  }

  async function cambiarPinUsuario(id, nuevoPIN) {
    return actualizarUsuario(id, { pin: nuevoPIN.trim() });
  }

  async function activarDesactivarUsuario(id, activo) {
    return actualizarUsuario(id, { activo });
  }

  // ═══════════════════════════════════════════════════════
  // TIPOS DE CANASTILLA
  // ═══════════════════════════════════════════════════════

  let _tiposCache = null;

  async function getTipos() {
    if (_tiposCache) return _tiposCache;
    const data = await GET('/tipos_canastilla?order=id.asc');
    _tiposCache = data || [];
    return _tiposCache;
  }

  async function getTipoById(id) {
    const list = await getTipos();
    return list.find(t => t.id === id) || null;
  }

  // ═══════════════════════════════════════════════════════
  // VALORES DE COBRO
  // ═══════════════════════════════════════════════════════

  async function getValoresVigentes() {
    const hoy  = new Date().toISOString().split('T')[0];
    const data = await GET(
      `/valores_canastilla?vigente_desde=lte.${hoy}` +
      `&or=(vigente_hasta.is.null,vigente_hasta.gte.${hoy})` +
      `&order=tipo_id.asc,vigente_desde.desc`
    );
    // Para cada tipo tomar solo el más reciente (primero en el orden)
    const vistos = new Set();
    return (data || []).filter(v => {
      if (vistos.has(v.tipo_id)) return false;
      vistos.add(v.tipo_id);
      return true;
    });
  }

  async function getValorVigente(tipoId) {
    const todos = await getValoresVigentes();
    return todos.find(v => v.tipo_id === tipoId) || null;
  }

  async function getTodosLosValores() {
    return GET('/valores_canastilla?order=tipo_id.asc,vigente_desde.desc');
  }

  async function agregarValor({ tipo_id, valor, vigente_desde }) {
    // Cerrar el valor activo anterior
    const hoy = new Date().toISOString().split('T')[0];
    await PATCH(
      `/valores_canastilla?tipo_id=eq.${tipo_id}&vigente_hasta=is.null`,
      { vigente_hasta: hoy }
    );
    const data = await POST('/valores_canastilla', {
      tipo_id,
      valor:          parseInt(valor, 10),
      vigente_desde:  vigente_desde || hoy,
      creado_por:     AUTH.getCurrentUserId(),
    });
    return first(data);
  }

  // ═══════════════════════════════════════════════════════
  // ZONAS
  // ═══════════════════════════════════════════════════════

  let _zonasCache = null;

  function _invalidarZonas() { _zonasCache = null; }

  async function getZonas(soloActivas = false) {
    if (_zonasCache) {
      return soloActivas ? _zonasCache.filter(z => z.activa) : _zonasCache;
    }
    const data = await GET('/zonas?order=codigo.asc');
    _zonasCache = data || [];
    return soloActivas ? _zonasCache.filter(z => z.activa) : _zonasCache;
  }

  async function getZonaPorCodigo(codigo) {
    const list = await getZonas();
    return list.find(z => z.codigo === String(codigo)) || null;
  }

  /**
   * Crea la zona si no existe, o actualiza tipo_id si ya existe.
   * Usado al importar programación.
   */
  async function upsertZona(codigo, tipo_id) {
    const data = await api('POST',
      '/zonas?on_conflict=codigo',
      { codigo: String(codigo), tipo_id, activa: true },
      { Prefer: 'resolution=merge-duplicates,return=representation' }
    );
    _invalidarZonas();
    return first(data);
  }

  async function actualizarTipoZona(codigo, tipo_id) {
    const data = await PATCH(
      `/zonas?codigo=eq.${encodeURIComponent(codigo)}`,
      { tipo_id }
    );
    _invalidarZonas();
    return first(data);
  }

  // ═══════════════════════════════════════════════════════
  // VEHÍCULOS
  // ═══════════════════════════════════════════════════════

  let _vehiculosCache = null;

  async function getVehiculos(soloActivos = false) {
    if (_vehiculosCache) {
      return soloActivos ? _vehiculosCache.filter(v => v.activo) : _vehiculosCache;
    }
    const data = await GET('/vehiculos?order=placa.asc');
    _vehiculosCache = data || [];
    return soloActivos ? _vehiculosCache.filter(v => v.activo) : _vehiculosCache;
  }

  async function crearVehiculo(placa, descripcion) {
    const data = await POST('/vehiculos', {
      placa:       placa.trim().toUpperCase(),
      descripcion: descripcion?.trim() || null,
      activo:      true,
    });
    _vehiculosCache = null;
    return first(data);
  }

  async function activarDesactivarVehiculo(placa, activo) {
    const data = await PATCH(
      `/vehiculos?placa=eq.${encodeURIComponent(placa)}`,
      { activo }
    );
    _vehiculosCache = null;
    return first(data);
  }

  function invalidarVehiculos() { _vehiculosCache = null; }
  function invalidarUsuarios()  { _usuariosCache  = null; }
  function invalidarZonas()     { _zonasCache     = null; }

  // ═══════════════════════════════════════════════════════
  // PARÁMETROS
  // ═══════════════════════════════════════════════════════

  async function getParametros() {
    const data = await GET('/parametros?id=eq.main');
    return (data && data[0]) || null;
  }

  async function actualizarParametros(campos) {
    const data = await PATCH('/parametros?id=eq.main', {
      ...campos,
      updated_at: new Date().toISOString(),
    });
    return first(data);
  }

  // ═══════════════════════════════════════════════════════
  // AUDITORÍA
  // ═══════════════════════════════════════════════════════

  async function registrarAuditoria({ accion, tabla, registro_id, valor_anterior, valor_nuevo }) {
    try {
      await POST('/auditoria', {
        usuario_id:     AUTH.getCurrentUserId(),
        accion,
        tabla,
        registro_id:    registro_id || null,
        valor_anterior: valor_anterior || null,
        valor_nuevo:    valor_nuevo    || null,
      });
    } catch (e) {
      // La auditoría no debe romper la operación principal
      console.warn('Auditoría fallida:', e);
    }
  }

  // ═══════════════════════════════════════════════════════
  // INIT
  // ═══════════════════════════════════════════════════════

  async function init() {
    try {
      await getTipos();
    } catch (e) {
      console.warn('DB.init:', e);
    }
  }

  // ─── Escapeado para usar en queries ─────────────────────────────────────────
  function escQ(s) { return encodeURIComponent(String(s || '')); }

  return {
    init,
    // usuarios
    getUsuarios, getUsuarioById, getUsuariosPorRol,
    crearUsuario, actualizarUsuario, cambiarPinUsuario, activarDesactivarUsuario,
    // tipos
    getTipos, getTipoById,
    // valores
    getValoresVigentes, getValorVigente, getTodosLosValores, agregarValor,
    // zonas
    getZonas, getZonaPorCodigo, upsertZona, actualizarTipoZona,
    // vehiculos
    getVehiculos, crearVehiculo, activarDesactivarVehiculo,
    // parametros
    getParametros, actualizarParametros,
    // auditoria
    registrarAuditoria,
    // invalidar cachés (para uso simultáneo)
    invalidarVehiculos, invalidarUsuarios, invalidarZonas,
    // helpers
    api, escQ,
  };
})();
