/**
 * db-cargue.js — Datos de despachos, cuadres, faltantes y comprobantes
 * Control de Canastillas TYM · Fases 3-4-5
 */

const DB_CARGUE = (() => {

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
  const first = d      => Array.isArray(d) ? d[0] : d;

  // ═══════════════════════════════════════════════════════
  // AUXILIARES DE ENTREGA (sin login, solo firman)
  // ═══════════════════════════════════════════════════════

  async function getAuxiliaresEntrega(soloActivos = true) {
    const url = soloActivos
      ? '/auxiliares_entrega?activo=eq.true&order=nombre.asc'
      : '/auxiliares_entrega?order=nombre.asc';
    return (await GET(url)) || [];
  }

  async function getAuxiliarEntregaById(id) {
    const data = await GET(`/auxiliares_entrega?id=eq.${encodeURIComponent(id)}`);
    return data && data[0] ? data[0] : null;
  }

  async function crearAuxiliarEntrega(cedula, nombre) {
    const data = await POST('/auxiliares_entrega', {
      cedula: cedula.trim(),
      nombre: nombre.trim().toUpperCase(),
      activo: true,
    });
    return first(data);
  }

  async function toggleAuxiliarEntrega(id, activo) {
    const data = await PATCH(`/auxiliares_entrega?id=eq.${encodeURIComponent(id)}`, { activo });
    return first(data);
  }

  // ═══════════════════════════════════════════════════════
  // DESPACHOS
  // ═══════════════════════════════════════════════════════

  async function getDespachos(fecha) {
    const url = fecha
      ? `/despachos?fecha_operacion=eq.${fecha}&order=created_at.desc`
      : `/despachos?order=created_at.desc&limit=50`;
    return (await GET(url)) || [];
  }

  async function getDespachoById(id) {
    const data = await GET(`/despachos?id=eq.${encodeURIComponent(id)}`);
    return data && data[0] ? data[0] : null;
  }

  async function getDespachoDetalle(despachoId) {
    return (await GET(`/despacho_detalle?despacho_id=eq.${encodeURIComponent(despachoId)}&order=zona.asc`)) || [];
  }

  async function crearDespacho({ fecha_operacion, vehiculo_placa, aux_despacho_id, aux_entrega_1_id, aux_entrega_2_id }) {
    const data = await POST('/despachos', {
      fecha_operacion,
      vehiculo_placa,
      aux_despacho_id:  aux_despacho_id  || null,
      aux_entrega_1_id: aux_entrega_1_id || null,
      aux_entrega_2_id: aux_entrega_2_id || null,
      estado: 'en_ruta',
    });
    return first(data);
  }

  async function agregarDetalleDespacho(detalle) {
    const data = await POST('/despacho_detalle', detalle);
    return first(data);
  }

  async function actualizarDespacho(id, campos) {
    const data = await PATCH(`/despachos?id=eq.${encodeURIComponent(id)}`, {
      ...campos,
      updated_at: new Date().toISOString(),
    });
    return first(data);
  }

  // ═══════════════════════════════════════════════════════
  // COMPROBANTES EN CALLE
  // ═══════════════════════════════════════════════════════

  async function getComprobantes(despachoId) {
    return (await GET(`/comprobantes_calle?despacho_id=eq.${encodeURIComponent(despachoId)}&order=fecha_hora.asc`)) || [];
  }

  async function agregarComprobante({ despacho_id, cliente_id, tipo_movimiento, tipo_id, cantidad, foto_url }) {
    const data = await POST('/comprobantes_calle', {
      despacho_id,
      cliente_id:     cliente_id     || null,
      tipo_movimiento,
      tipo_id,
      cantidad:       parseInt(cantidad, 10),
      foto_url:       foto_url       || null,
      digitado_por_id: AUTH.getCurrentUserId(),
    });
    return first(data);
  }

  // ═══════════════════════════════════════════════════════
  // CUADRES
  // ═══════════════════════════════════════════════════════

  async function getCuadreByDespacho(despachoId) {
    const data = await GET(`/cuadres?despacho_id=eq.${encodeURIComponent(despachoId)}`);
    return data && data[0] ? data[0] : null;
  }

  async function getCuadreDetalle(cuadreId) {
    return (await GET(`/cuadre_detalle?cuadre_id=eq.${encodeURIComponent(cuadreId)}&order=tipo_id.asc`)) || [];
  }

  async function crearCuadre({ despacho_id, aux_recibo_id, observacion, firma_aux_recibo, firma_aux_entrega_1, firma_aux_entrega_2 }) {
    const data = await POST('/cuadres', {
      despacho_id,
      aux_recibo_id:      aux_recibo_id      || null,
      observacion:        observacion        || null,
      firma_aux_recibo:   firma_aux_recibo   || null,
      firma_aux_entrega_1: firma_aux_entrega_1 || null,
      firma_aux_entrega_2: firma_aux_entrega_2 || null,
    });
    return first(data);
  }

  async function agregarCuadreDetalle(detalle) {
    const data = await POST('/cuadre_detalle', detalle);
    return first(data);
  }

  // ═══════════════════════════════════════════════════════
  // FALTANTES
  // ═══════════════════════════════════════════════════════

  async function getFaltantes(estado) {
    const url = estado
      ? `/faltantes?estado=eq.${estado}&order=created_at.desc`
      : `/faltantes?order=created_at.desc&limit=500`;
    return (await GET(url)) || [];
  }

  async function getFaltantesPorAuxiliar(auxiliarId, quincena) {
    let url = `/faltantes?auxiliar_id=eq.${encodeURIComponent(auxiliarId)}&order=created_at.desc`;
    if (quincena) url += `&quincena=eq.${encodeURIComponent(quincena)}`;
    return (await GET(url)) || [];
  }

  async function crearFaltante({ cuadre_id, auxiliar_id, tipo_id, cantidad, valor_unitario, quincena }) {
    const valor_total = cantidad * valor_unitario;
    const data = await POST('/faltantes', {
      cuadre_id,
      auxiliar_id,
      tipo_id,
      cantidad:       parseInt(cantidad, 10),
      valor_unitario: parseInt(valor_unitario, 10),
      valor_total,
      estado:         'pendiente',
      quincena:       quincena || null,
    });
    return first(data);
  }

  async function actualizarFaltante(id, campos) {
    const data = await PATCH(`/faltantes?id=eq.${encodeURIComponent(id)}`, {
      ...campos,
      updated_at: new Date().toISOString(),
    });
    return first(data);
  }

  async function eliminarFaltante(id) {
    await api('DELETE', `/faltantes?id=eq.${encodeURIComponent(id)}`);
    return true;
  }

  // ═══════════════════════════════════════════════════════
  // CLIENTES
  // ═══════════════════════════════════════════════════════

  async function getClientes(soloActivos = false) {
    const base = soloActivos
      ? '/clientes?activo=eq.true&order=nombre.asc'
      : '/clientes?order=nombre.asc';
    const todos = [];
    const pageSize = 1000;
    for (let offset = 0; ; offset += pageSize) {
      const page = (await GET(`${base}&limit=${pageSize}&offset=${offset}`)) || [];
      todos.push(...page);
      if (page.length < pageSize) break;
    }
    return todos;
  }

  async function crearClientesLote(lista) {
    if (!lista.length) return [];
    const creados = [];
    const chunkSize = 200;
    for (let i = 0; i < lista.length; i += chunkSize) {
      const chunk = lista.slice(i, i + chunkSize).map(c => ({
        nombre:              c.nombre.trim().toUpperCase(),
        codigo:              c.codigo?.trim() || null,
        zona:                c.zona?.trim()   || null,
        ciudad:              c.ciudad?.trim() || null,
        autorizado_prestamo: c.autorizado_prestamo || false,
        activo:              c.activo !== false,
      }));
      const res = await api('POST', '/clientes', chunk, { Prefer: 'return=representation' });
      if (Array.isArray(res)) creados.push(...res);
    }
    return creados;
  }

  async function getClienteById(id) {
    const data = await GET(`/clientes?id=eq.${encodeURIComponent(id)}`);
    return data && data[0] ? data[0] : null;
  }

  async function crearCliente(campos) {
    const data = await api('POST', '/clientes', {
      nombre:              campos.nombre.trim().toUpperCase(),
      codigo:              campos.codigo?.trim() || null,
      zona:                campos.zona?.trim()   || null,
      ciudad:              campos.ciudad?.trim() || null,
      autorizado_prestamo: campos.autorizado_prestamo || false,
      activo:              true,
    });
    return first(data);
  }

  async function actualizarCliente(id, campos) {
    const data = await PATCH(`/clientes?id=eq.${encodeURIComponent(id)}`, campos);
    return first(data);
  }

  async function getKardexCliente(clienteId) {
    return (await GET(`/kardex_cliente?cliente_id=eq.${encodeURIComponent(clienteId)}&order=fecha_hora.desc&limit=100`)) || [];
  }

  async function agregarKardex({ cliente_id, tipo_id, tipo_movimiento, cantidad, notas, comprobante_id, despacho_id }) {
    const data = await POST('/kardex_cliente', {
      cliente_id,
      tipo_id,
      tipo_movimiento,
      cantidad: parseInt(cantidad, 10),
      notas:    notas || null,
      comprobante_id: comprobante_id || null,
      despacho_id:    despacho_id    || null,
      usuario_id:     AUTH.getCurrentUserId(),
    });
    return first(data);
  }

  // ═══════════════════════════════════════════════════════
  // MULA ALPINA
  // ═══════════════════════════════════════════════════════

  async function getMulaRegistros() {
    return (await GET('/mula_alpina?order=fecha_hora.desc&limit=200')) || [];
  }

  async function registrarMula({ sentido, numero_factura, grandes, medianas, pequenas, estibas, conductor_nombre, conductor_cedula, placa_mula, foto_soporte, foto_formato_url, firma_lider_url, firma_conductor_url }) {
    const g = parseInt(grandes  || 0, 10);
    const m = parseInt(medianas || 0, 10);
    const p = parseInt(pequenas || 0, 10);
    const e = parseInt(estibas  || 0, 10);

    // Validar contra inventario disponible antes de registrar una salida
    if (sentido !== 'recibo') {
      const inv = await getInventarioBodega();
      if (g > (inv.grandes || 0) || m > (inv.medianas || 0) || p > (inv.pequenas || 0) || e > (inv.estibas || 0)) {
        throw new Error(`Inventario insuficiente en bodega: hay ${inv.grandes || 0} grandes, ${inv.medianas || 0} medianas, ${inv.pequenas || 0} pequeñas y ${inv.estibas || 0} estibas`);
      }
    }

    const data = await POST('/mula_alpina', {
      sentido,
      numero_factura:      numero_factura     || null,
      grandes:             g,
      medianas:            m,
      pequenas:            p,
      estibas:             e,
      // compatibilidad con informes antiguos
      tipo_id:             'grande',
      cantidad:            g,
      conductor_nombre:    conductor_nombre   || null,
      conductor_cedula:    conductor_cedula   || null,
      placa_mula:          placa_mula         || null,
      foto_soporte:        foto_soporte        || null,
      foto_formato_url:    foto_formato_url   || null,
      firma_lider_url:     firma_lider_url    || null,
      firma_conductor_url: firma_conductor_url || null,
      lider_id:            AUTH.getCurrentUserId(),
    });
    // Actualizar inventario bodega
    const factor = sentido === 'recibo' ? 1 : -1;
    await _actualizarInventario(
      factor * g,
      factor * m,
      factor * p,
      factor * e
    );
    return first(data);
  }

  async function _actualizarInventario(deltaGrandes, deltaMedianas, deltaPequenas, deltaEstibas = 0) {
    // Leer inventario actual
    const inv  = await GET('/inventario_bodega?id=eq.main');
    const actual = (inv && inv[0]) ? inv[0] : { grandes: 0, medianas: 0, pequenas: 0, estibas: 0 };
    const nGrandes  = (actual.grandes  || 0) + deltaGrandes;
    const nMedianas = (actual.medianas || 0) + deltaMedianas;
    const nPequenas = (actual.pequenas || 0) + deltaPequenas;
    const nEstibas  = (actual.estibas  || 0) + deltaEstibas;
    if (nGrandes < 0 || nMedianas < 0 || nPequenas < 0 || nEstibas < 0) {
      throw new Error('El inventario de bodega no puede quedar en negativo');
    }
    const cambios = {
      grandes:    nGrandes,
      medianas:   nMedianas,
      pequenas:   nPequenas,
      estibas:    nEstibas,
      updated_at: new Date().toISOString(),
    };
    if (inv && inv[0]) {
      await api('PATCH', '/inventario_bodega?id=eq.main', cambios, { Prefer: 'return=representation' });
    } else {
      await api('POST', '/inventario_bodega?on_conflict=id', {
        id: 'main',
        ...cambios,
      }, { Prefer: 'resolution=merge-duplicates,return=representation' });
    }
  }

  async function getInventarioBodega() {
    const data = await GET('/inventario_bodega?id=eq.main');
    return (data && data[0]) ? data[0] : { grandes: 0, medianas: 0, pequenas: 0, estibas: 0 };
  }

  // ═══════════════════════════════════════════════════════
  // ACTAS (consecutivo)
  // ═══════════════════════════════════════════════════════

  async function generarConsecutivo(tipo) {
    const hoy  = new Date();
    const yyyy = hoy.getFullYear();
    const mm   = String(hoy.getMonth() + 1).padStart(2, '0');
    const dd   = String(hoy.getDate()).padStart(2, '0');
    const ts   = Date.now().toString().slice(-4);
    return `${tipo.toUpperCase()}-${yyyy}${mm}${dd}-${ts}`;
  }

  async function crearActa({ tipo_acta, referencia_id, texto_firmado, pdf_url }) {
    const consecutivo = await generarConsecutivo(tipo_acta);
    const data = await POST('/actas', {
      consecutivo,
      tipo_acta,
      referencia_id,
      texto_firmado,
      pdf_url: pdf_url || null,
    });
    return first(data);
  }

  return {
    // auxiliares entrega
    getAuxiliaresEntrega, getAuxiliarEntregaById,
    crearAuxiliarEntrega, toggleAuxiliarEntrega,
    // despachos
    getDespachos, getDespachoById, getDespachoDetalle,
    crearDespacho, agregarDetalleDespacho, actualizarDespacho,
    // comprobantes
    getComprobantes, agregarComprobante,
    // cuadres
    getCuadreByDespacho, getCuadreDetalle,
    crearCuadre, agregarCuadreDetalle,
    // faltantes
    getFaltantes, getFaltantesPorAuxiliar,
    crearFaltante, actualizarFaltante, eliminarFaltante,
    // clientes
    getClientes, getClienteById, crearCliente, crearClientesLote, actualizarCliente,
    getKardexCliente, agregarKardex,
    // mula
    getMulaRegistros, registrarMula, getInventarioBodega,
    // actas
    crearActa, generarConsecutivo,
  };
})();
