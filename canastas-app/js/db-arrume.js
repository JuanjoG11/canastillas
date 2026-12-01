/**
 * db-arrume.js — Módulo de conteo físico del arrume
 * Control de Canastas PWA · Alpina
 *
 * Flujo:
 *  1. Facturación carga el Excel → stock_diario (lo que DEBERÍA haber)
 *  2. Al día siguiente, antes de salir, se cuenta físicamente el cuarto
 *  3. Este módulo guarda ese conteo físico en conteo_arrume
 *  4. La UI muestra la diferencia: físico vs facturación
 */

const DB_ARRUME = (() => {

  const BASE = 'https://oghprxgonszqtoslreod.supabase.co/rest/v1';
  const ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9naHByeGdvbnN6cXRvc2xyZW9kIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQ2MzE4NjYsImV4cCI6MjEwMDIwNzg2Nn0.tXmRLkAXjXl2w2mRhm8IYgkmBm5qfoUtijLT6Mjf2j4';
  const H = {
    'apikey':        ANON,
    'Authorization': 'Bearer ' + ANON,
    'Content-Type':  'application/json',
    'Prefer':        'return=representation',
  };

  async function api(method, path, body = null, extra = {}) {
    const opts = { method, headers: { ...H, ...extra } };
    if (body !== null) opts.body = JSON.stringify(body);
    const res  = await fetch(BASE + path, opts);
    const text = await res.text();
    if (!res.ok) {
      let m = text;
      try { m = JSON.parse(text).message || text; } catch {}
      throw new Error(m);
    }
    if (!text) return null;
    try { return JSON.parse(text); } catch { return text; }
  }

  const GET   = p      => api('GET', p);
  const POST  = (p, b) => api('POST',  p, b);
  const PATCH = (p, b) => api('PATCH', p, b, { Prefer: 'return=representation' });

  // ─── Conteo de hoy ─────────────────────────────────────────────────────────
  async function getConteoHoy() {
    const hoy = _fechaHoy();
    const data = await GET(`/conteo_arrume?fecha=eq.${hoy}&order=zona_id.asc`);
    return data || [];
  }

  async function getConteoPorFecha(fecha) {
    const data = await GET(`/conteo_arrume?fecha=eq.${fecha}&order=zona_id.asc`);
    return data || [];
  }

  async function getConteoZonaHoy(zona_id) {
    const hoy = _fechaHoy();
    const data = await GET(`/conteo_arrume?fecha=eq.${hoy}&zona_id=eq.${encodeURIComponent(zona_id)}`);
    return (data && data[0]) || null;
  }

  /**
   * Guarda o actualiza el conteo físico de una zona para hoy.
   * Si ya existe la fila (fecha + zona_id), la actualiza.
   */
  async function guardarConteoZona({ zona_id, grandes_fisico, pequenas_fisico, contado_por, notas = '' }) {
    const hoy = _fechaHoy();
    const payload = {
      fecha:           hoy,
      zona_id:         String(zona_id),
      grandes_fisico:  parseInt(grandes_fisico,  10) || 0,
      pequenas_fisico: parseInt(pequenas_fisico, 10) || 0,
      contado_por:     contado_por || '',
      notas:           notas || '',
      updated_at:      new Date().toISOString(),
    };
    await api('POST', '/conteo_arrume?on_conflict=fecha,zona_id', payload, {
      Prefer: 'resolution=merge-duplicates,return=representation',
    });
    return payload;
  }

  /**
   * Guarda el conteo de todas las zonas de golpe (bulk).
   * conteos: [{ zona_id, grandes_fisico, pequenas_fisico }]
   */
  async function guardarConteoMasivo(conteos, contado_por = '') {
    const hoy  = _fechaHoy();
    const rows = conteos
      .filter(c => c.zona_id)
      .map(c => ({
        fecha:           hoy,
        zona_id:         String(c.zona_id),
        grandes_fisico:  parseInt(c.grandes_fisico,  10) || 0,
        pequenas_fisico: parseInt(c.pequenas_fisico, 10) || 0,
        contado_por:     contado_por || '',
        notas:           c.notas || '',
        updated_at:      new Date().toISOString(),
      }));

    if (rows.length === 0) throw new Error('Sin datos para guardar');

    const CHUNK = 50;
    for (let i = 0; i < rows.length; i += CHUNK) {
      await api('POST', '/conteo_arrume?on_conflict=fecha,zona_id', rows.slice(i, i + CHUNK), {
        Prefer: 'resolution=merge-duplicates,return=minimal',
      });
    }
    return rows.length;
  }

  /**
   * Combina stock_diario (facturación) con conteo_arrume (físico) para una fecha.
   * Devuelve array con diferencias calculadas.
   */
  async function getComparativoFecha(fecha) {
    const [stockRows, conteoRows] = await Promise.all([
      DB_ZONAS.getStockFecha(fecha),
      getConteoPorFecha(fecha),
    ]);

    const conteoMap = {};
    conteoRows.forEach(c => { conteoMap[c.zona_id] = c; });

    return stockRows.map(s => {
      const c = conteoMap[s.zona_id] || null;
      const gFact = s.grandes  || 0;
      const pFact = s.pequenas || 0;
      const gFis  = c ? (c.grandes_fisico  || 0) : null;
      const pFis  = c ? (c.pequenas_fisico || 0) : null;
      return {
        zona_id:       s.zona_id,
        g_facturacion: gFact,
        p_facturacion: pFact,
        g_fisico:      gFis,
        p_fisico:      pFis,
        g_diferencia:  gFis !== null ? gFis - gFact : null,
        p_diferencia:  pFis !== null ? pFis - pFact : null,
        contado:       c !== null,
      };
    });
  }

  async function getComparativoHoy() {
    return getComparativoFecha(_fechaHoy());
  }

  // ─── Historial de fechas con conteo ───────────────────────────────────────
  async function getFechasConConteo(limit = 30) {
    const data = await GET(`/conteo_arrume?select=fecha&order=fecha.desc&limit=${limit}`);
    if (!data) return [];
    // Deduplicar fechas
    const fechas = [...new Set((data).map(r => r.fecha))];
    return fechas;
  }

  // ─── Helpers ───────────────────────────────────────────────────────────────
  function _fechaHoy() {
    return new Date().toISOString().split('T')[0];
  }

  return {
    getConteoHoy, getConteoPorFecha, getConteoZonaHoy,
    guardarConteoZona, guardarConteoMasivo,
    getComparativoHoy, getComparativoFecha,
    getFechasConConteo,
  };
})();
