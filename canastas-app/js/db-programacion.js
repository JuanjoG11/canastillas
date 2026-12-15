/**
 * db-programacion.js — Datos de programación, zonas y verificaciones
 * Control de Canastillas TYM · Fase 2
 */

const DB_PROG = (() => {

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

  const GET   = p      => api('GET',   p);
  const POST  = (p, b) => api('POST',  p, b);
  const PATCH = (p, b) => api('PATCH', p, b, { Prefer: 'return=representation' });

  // ─── Programación ──────────────────────────────────────────────────────────

  async function getProgramacionPorFecha(fecha) {
    const data = await GET(
      `/programacion_zona?fecha_operacion=eq.${fecha}&order=zona.asc`
    );
    return data || [];
  }

  async function getUltimaImportacion() {
    const data = await GET(
      `/importaciones?order=created_at.desc&limit=1`
    );
    return (data && data[0]) || null;
  }

  async function getFechasConProgramacion() {
    const data = await GET(
      `/programacion_zona?select=fecha_operacion&order=fecha_operacion.desc&limit=30`
    );
    if (!data) return [];
    const unicas = [...new Set(data.map(r => r.fecha_operacion))];
    return unicas;
  }

  async function actualizarEstadoZona(programacionId, estado) {
    const data = await PATCH(
      `/programacion_zona?id=eq.${encodeURIComponent(programacionId)}`,
      { estado }
    );
    return Array.isArray(data) ? data[0] : data;
  }

  // ─── Verificaciones ────────────────────────────────────────────────────────

  async function getVerificacionesPorFecha(fecha) {
    // Trae verificaciones con join a programacion_zona
    const prog = await getProgramacionPorFecha(fecha);
    if (!prog.length) return [];
    const ids = prog.map(p => p.id);
    // Supabase: in filter
    const data = await GET(
      `/verificaciones?programacion_id=in.(${ids.map(i => encodeURIComponent(i)).join(',')})&order=fecha_hora.desc`
    );
    return data || [];
  }

  async function getVerificacionPorProgramacion(programacionId) {
    const data = await GET(
      `/verificaciones?programacion_id=eq.${encodeURIComponent(programacionId)}&order=fecha_hora.desc&limit=1`
    );
    return (data && data[0]) || null;
  }

  async function guardarVerificacion({
    programacion_id,
    conteo_grandes, conteo_medianas, conteo_pequenas,
    tiene_novedad, tipo_novedad, descripcion_novedad,
    es_sustitucion, cant_sustitucion,
    tipo_reemplazo,
  }) {
    const payload = {
      programacion_id,
      conteo_grandes:      conteo_grandes  || 0,
      conteo_medianas:     conteo_medianas || 0,
      conteo_pequenas:     conteo_pequenas || 0,
      tiene_novedad:       tiene_novedad   || false,
      tipo_novedad:        tipo_novedad    || null,
      descripcion_novedad: descripcion_novedad || null,
      es_sustitucion:      es_sustitucion  || false,
      cant_sustitucion:    cant_sustitucion || 0,
      usuario_id:          AUTH.getCurrentUserId(),
    };
    // Solo enviar tipo_reemplazo si tiene valor (evita error si la columna no existe aún)
    if (tipo_reemplazo) payload.tipo_reemplazo = tipo_reemplazo;
    const data = await POST('/verificaciones', payload);
    return Array.isArray(data) ? data[0] : data;
  }

  async function liberarZona(programacionId) {
    return actualizarEstadoZona(programacionId, 'liberada');
  }

  async function marcarConNovedad(programacionId) {
    return actualizarEstadoZona(programacionId, 'con_novedad');
  }

  return {
    getProgramacionPorFecha,
    getUltimaImportacion,
    getFechasConProgramacion,
    actualizarEstadoZona,
    getVerificacionesPorFecha,
    getVerificacionPorProgramacion,
    guardarVerificacion,
    liberarZona,
    marcarConNovedad,
  };
})();
