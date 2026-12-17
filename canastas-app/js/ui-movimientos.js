/**
 * ui-movimientos.js — Trazabilidad completa de movimientos
 * Control de Canastillas TYM
 *
 * Muestra todo lo que sale y entra: despachos, cuadres, préstamos,
 * recuperaciones, mula Alpina. Filtrable por fecha, auxiliar y tipo.
 */

const UI_MOVIMIENTOS = (() => {

  // ── Estado de filtros ──────────────────────────────────
  let _filtros = {
    fechaDesde: '',
    fechaHasta: '',
    auxiliarId: '',
    tipo:       '',   // 'despacho' | 'prestamo' | 'recuperacion' | 'cuadre' | 'mula' | ''
  };

  // ═══════════════════════════════════════════════════════
  // RENDER PRINCIPAL
  // ═══════════════════════════════════════════════════════

  async function render() {
    const bodyEl = document.getElementById('movimientos-body');
    if (!bodyEl) return;

    // Fechas por defecto: últimos 7 días
    if (!_filtros.fechaDesde) {
      const d = new Date();
      d.setDate(d.getDate() - 6);
      _filtros.fechaDesde = d.toISOString().split('T')[0];
    }
    if (!_filtros.fechaHasta) {
      _filtros.fechaHasta = new Date().toISOString().split('T')[0];
    }

    bodyEl.innerHTML = `
      <!-- FILTROS -->
      <div class="card" style="margin-bottom:1rem;padding:.875rem">
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:.75rem;align-items:end">

          <div class="form-group" style="margin:0">
            <label style="font-size:.8rem">Desde</label>
            <input id="mov-fecha-desde" class="form-control" type="date" value="${_filtros.fechaDesde}" />
          </div>

          <div class="form-group" style="margin:0">
            <label style="font-size:.8rem">Hasta</label>
            <input id="mov-fecha-hasta" class="form-control" type="date" value="${_filtros.fechaHasta}" />
          </div>

          <div class="form-group" style="margin:0">
            <label style="font-size:.8rem">Auxiliar</label>
            <select id="mov-auxiliar" class="form-control">
              <option value="">Todos</option>
            </select>
          </div>

          <div class="form-group" style="margin:0">
            <label style="font-size:.8rem">Tipo de movimiento</label>
            <select id="mov-tipo" class="form-control">
              <option value="">Todos</option>
              <option value="despacho">🚛 Despacho (cargue)</option>
              <option value="prestamo">🤝 Préstamo a cliente</option>
              <option value="recuperacion">↩️ Recuperación</option>
              <option value="cuadre">📥 Cuadre / cierre</option>
              <option value="mula">🏭 Mula Alpina</option>
            </select>
          </div>

          <div style="display:flex;gap:.5rem;align-items:flex-end">
            <button id="btn-mov-buscar" class="btn btn-primary" style="flex:1">🔍 Buscar</button>
            <button id="btn-mov-excel" class="btn btn-secondary" title="Exportar Excel">⬇️</button>
          </div>

        </div>
      </div>

      <!-- RESULTADO -->
      <div id="mov-resultado">
        <div class="text-muted text-sm" style="padding:1rem;text-align:center">
          Ajusta los filtros y toca Buscar.
        </div>
      </div>`;

    // Cargar auxiliares en el select
    try {
      const auxEntrega = await DB_CARGUE.getAuxiliaresEntrega(false);
      const selAux = document.getElementById('mov-auxiliar');
      if (selAux) {
        auxEntrega.forEach(a => {
          const opt = document.createElement('option');
          opt.value = a.id;
          opt.textContent = a.nombre;
          if (a.id === _filtros.auxiliarId) opt.selected = true;
          selAux.appendChild(opt);
        });
      }
    } catch (_) {}

    // Restaurar selects
    const selTipo = document.getElementById('mov-tipo');
    if (selTipo) selTipo.value = _filtros.tipo;

    // Bind botones
    document.getElementById('btn-mov-buscar')?.addEventListener('click', _buscar);
    document.getElementById('btn-mov-excel')?.addEventListener('click', _exportarExcel);

    // Cargar automáticamente al entrar
    await _buscar();
  }

  // ═══════════════════════════════════════════════════════
  // BUSCAR Y RENDERIZAR TABLA
  // ═══════════════════════════════════════════════════════

  async function _buscar() {
    // Leer filtros actuales
    _filtros.fechaDesde = document.getElementById('mov-fecha-desde')?.value || _filtros.fechaDesde;
    _filtros.fechaHasta = document.getElementById('mov-fecha-hasta')?.value || _filtros.fechaHasta;
    _filtros.auxiliarId = document.getElementById('mov-auxiliar')?.value    || '';
    _filtros.tipo       = document.getElementById('mov-tipo')?.value        || '';

    const resEl = document.getElementById('mov-resultado');
    if (!resEl) return;
    resEl.innerHTML = `<div class="text-muted text-sm" style="padding:1rem;text-align:center">⏳ Cargando...</div>`;
    UI.setLoading(true);

    try {
      const filas = await _cargarMovimientos();
      _renderTabla(resEl, filas);
    } catch (err) {
      resEl.innerHTML = `<p style="color:var(--danger);padding:1rem">${UI.escapeHtml(err.message)}</p>`;
    }

    UI.setLoading(false);
  }

  // ═══════════════════════════════════════════════════════
  // CARGAR DATOS DE TODAS LAS FUENTES
  // ═══════════════════════════════════════════════════════

  async function _cargarMovimientos() {
    const { fechaDesde, fechaHasta, auxiliarId, tipo } = _filtros;

    const [auxEntrega, tipos, clientes] = await Promise.all([
      DB_CARGUE.getAuxiliaresEntrega(false),
      DB.getTipos(),
      DB_CARGUE.getClientes(false),
    ]);

    const auxMap     = {};
    auxEntrega.forEach(a => { auxMap[a.id] = a; });
    const tipoMap    = {};
    tipos.forEach(t  => { tipoMap[t.id] = t; });
    const clienteMap = {};
    clientes.forEach(c => { clienteMap[c.id] = c; });

    const filas = [];

    // ── 1. DESPACHOS (cargues) ───────────────────────────
    if (!tipo || tipo === 'despacho') {
      let url = `/despachos?fecha_operacion=gte.${fechaDesde}&fecha_operacion=lte.${fechaHasta}&order=fecha_operacion.desc,created_at.desc&limit=500`;
      const despachos = await DB.api('GET', url) || [];

      // Filtrar por auxiliar si aplica
      const despFiltrados = auxiliarId
        ? despachos.filter(d => d.aux_entrega_1_id === auxiliarId || d.aux_entrega_2_id === auxiliarId)
        : despachos;

      if (despFiltrados.length) {
        const ids = despFiltrados.map(d => encodeURIComponent(d.id)).join(',');
        const detalles = await DB.api('GET', `/despacho_detalle?despacho_id=in.(${ids})&select=despacho_id,tipo_id,cantidad_final`) || [];
        const detMap = {};
        detalles.forEach(d => {
          if (!detMap[d.despacho_id]) detMap[d.despacho_id] = {};
          detMap[d.despacho_id][d.tipo_id] = (detMap[d.despacho_id][d.tipo_id] || 0) + d.cantidad_final;
        });

        despFiltrados.forEach(d => {
          const aux  = auxMap[d.aux_entrega_1_id] || {};
          const det  = detMap[d.id] || {};
          const tots = Object.entries(det).map(([tid, cant]) =>
            `${tipoMap[tid]?.nombre || tid}: ${cant}`
          ).join(' · ');
          const total = Object.values(det).reduce((s, v) => s + v, 0);

          filas.push({
            fecha:      d.fecha_operacion,
            hora:       _fmtHora(d.created_at),
            tipo_mov:   'despacho',
            tipo_label: '🚛 Despacho',
            auxiliar:   aux.nombre || '—',
            cedula:     aux.cedula || '—',
            cliente:    '—',
            detalle:    tots || '—',
            cantidad:   total,
            estado:     _badgeEstado(d.estado),
            ref_id:     d.id,
            _raw:       { ...d, _auxNombre: aux.nombre, _detalle: tots, _total: total },
          });
        });
      }
    }

    // ── 2. PRÉSTAMOS Y RECUPERACIONES ───────────────────
    if (!tipo || tipo === 'prestamo' || tipo === 'recuperacion') {
      let url = `/comprobantes_calle?fecha_hora=gte.${fechaDesde}T00:00:00&fecha_hora=lte.${fechaHasta}T23:59:59&order=fecha_hora.desc&limit=1000`;
      if (tipo === 'prestamo')     url += '&tipo_movimiento=eq.prestamo';
      if (tipo === 'recuperacion') url += '&tipo_movimiento=eq.recuperacion';

      const comps = await DB.api('GET', url) || [];

      // Filtrar por auxiliar: necesitamos cruzar con despacho
      let despAuxMap = {};
      if (auxiliarId && comps.length) {
        const despIds = [...new Set(comps.map(c => c.despacho_id).filter(Boolean))];
        if (despIds.length) {
          const desps = await DB.api('GET', `/despachos?id=in.(${despIds.map(encodeURIComponent).join(',')})&select=id,aux_entrega_1_id,aux_entrega_2_id`) || [];
          desps.forEach(d => { despAuxMap[d.id] = d; });
        }
      }

      comps.forEach(c => {
        // Filtrar por auxiliar si aplica
        if (auxiliarId) {
          const desp = despAuxMap[c.despacho_id];
          if (!desp) return;
          if (desp.aux_entrega_1_id !== auxiliarId && desp.aux_entrega_2_id !== auxiliarId) return;
        }

        const cli  = clienteMap[c.cliente_id] || {};
        const tNom = tipoMap[c.tipo_id]?.nombre || c.tipo_id;
        const esPrestamo = c.tipo_movimiento === 'prestamo';

        filas.push({
          fecha:      c.fecha_hora.split('T')[0],
          hora:       _fmtHora(c.fecha_hora),
          tipo_mov:   c.tipo_movimiento,
          tipo_label: esPrestamo ? '🤝 Préstamo' : '↩️ Recuperación',
          auxiliar:   '—',   // se resuelve abajo si hay despacho
          cedula:     '—',
          cliente:    cli.nombre || 'Sin cliente',
          detalle:    `${tNom}: ${c.cantidad}`,
          cantidad:   c.cantidad,
          estado:     esPrestamo
            ? `<span class="badge badge-orange">préstamo</span>`
            : `<span class="badge badge-green">recuperación</span>`,
          ref_id:     c.id,
          _despacho_id: c.despacho_id,
          _raw:       c,
        });
      });

      // Resolver auxiliar de los comprobantes via despacho
      if (!auxiliarId) {
        const despIds = [...new Set(filas.filter(f => f._despacho_id).map(f => f._despacho_id))];
        if (despIds.length) {
          const desps = await DB.api('GET', `/despachos?id=in.(${despIds.map(encodeURIComponent).join(',')})&select=id,aux_entrega_1_id`) || [];
          const dMap  = {};
          desps.forEach(d => { dMap[d.id] = d.aux_entrega_1_id; });
          filas.forEach(f => {
            if (f._despacho_id) {
              const auxId = dMap[f._despacho_id];
              const aux   = auxId ? auxMap[auxId] : null;
              if (aux) { f.auxiliar = aux.nombre; f.cedula = aux.cedula; }
            }
          });
        }
      }
    }

    // ── 3. CUADRES (cierres de ruta) ────────────────────
    if (!tipo || tipo === 'cuadre') {
      // Buscar cuadres en el rango filtrando por despacho fecha
      const desps = await DB.api('GET', `/despachos?fecha_operacion=gte.${fechaDesde}&fecha_operacion=lte.${fechaHasta}&order=fecha_operacion.desc&limit=500`) || [];
      const despsFiltrados = auxiliarId
        ? desps.filter(d => d.aux_entrega_1_id === auxiliarId)
        : desps;

      if (despsFiltrados.length) {
        const despIds = despsFiltrados.map(d => encodeURIComponent(d.id)).join(',');
        const cuadres = await DB.api('GET', `/cuadres?despacho_id=in.(${despIds})&select=*`) || [];
        const cuadreIds = cuadres.map(c => encodeURIComponent(c.id)).join(',');
        let detalles = [];
        if (cuadreIds) {
          detalles = await DB.api('GET', `/cuadre_detalle?cuadre_id=in.(${cuadreIds})&select=*`) || [];
        }
        const detMap = {};
        detalles.forEach(d => {
          if (!detMap[d.cuadre_id]) detMap[d.cuadre_id] = [];
          detMap[d.cuadre_id].push(d);
        });
        const despMap = {};
        despsFiltrados.forEach(d => { despMap[d.id] = d; });

        cuadres.forEach(c => {
          const desp  = despMap[c.despacho_id] || {};
          const aux   = auxMap[desp.aux_entrega_1_id] || {};
          const dets  = detMap[c.id] || [];
          const hayFaltante = dets.some(d => d.faltante > 0);
          const resumen = dets.map(d => {
            const parts = [];
            if (d.salio)         parts.push(`salió ${d.salio}`);
            if (d.prestamos)     parts.push(`prestó ${d.prestamos}`);
            if (d.regreso_bueno) parts.push(`regresó ${d.regreso_bueno}`);
            if (d.faltante)      parts.push(`⚠️ faltante ${d.faltante}`);
            return `${tipoMap[d.tipo_id]?.nombre || d.tipo_id}: ${parts.join(', ')}`;
          }).join(' | ');

          const totalSalio = dets.reduce((s, d) => s + (d.salio || 0), 0);

          filas.push({
            fecha:      desp.fecha_operacion || c.fecha_hora?.split('T')[0] || '—',
            hora:       _fmtHora(c.fecha_hora),
            tipo_mov:   'cuadre',
            tipo_label: '📥 Cuadre',
            auxiliar:   aux.nombre || '—',
            cedula:     aux.cedula || '—',
            cliente:    '—',
            detalle:    resumen || '—',
            cantidad:   totalSalio,
            estado:     hayFaltante
              ? `<span class="badge badge-red">con faltante</span>`
              : `<span class="badge badge-green">sin novedad</span>`,
            ref_id:     c.id,
            _raw:       c,
          });
        });
      }
    }

    // ── 4. MULA ALPINA ──────────────────────────────────
    if (!tipo || tipo === 'mula') {
      const url = `/mula_alpina?fecha_hora=gte.${fechaDesde}T00:00:00&fecha_hora=lte.${fechaHasta}T23:59:59&order=fecha_hora.desc&limit=200`;
      const mulas = await DB.api('GET', url) || [];

      mulas.forEach(m => {
        const grandes  = m.grandes  ?? m.cantidad ?? 0;
        const medianas = m.medianas || 0;
        const pequenas = m.pequenas || 0;
        const partes   = [];
        if (grandes)  partes.push(`Grande: ${grandes}`);
        if (medianas) partes.push(`Mediana: ${medianas}`);
        if (pequenas) partes.push(`Pequeña: ${pequenas}`);

        filas.push({
          fecha:      m.fecha_hora.split('T')[0],
          hora:       _fmtHora(m.fecha_hora),
          tipo_mov:   'mula',
          tipo_label: '🏭 Mula Alpina',
          auxiliar:   m.conductor_nombre || '—',
          cedula:     m.conductor_cedula || '—',
          cliente:    `Placa: ${m.placa_mula || '—'}`,
          detalle:    partes.join(' · ') || '—',
          cantidad:   grandes + medianas + pequenas,
          estado:     m.sentido === 'recibo'
            ? `<span class="badge badge-green">📥 entrada</span>`
            : `<span class="badge badge-blue">📤 salida</span>`,
          ref_id:     m.id,
          _raw:       m,
        });
      });
    }

    // Ordenar por fecha desc, hora desc
    filas.sort((a, b) => {
      const fd = b.fecha.localeCompare(a.fecha);
      if (fd !== 0) return fd;
      return b.hora.localeCompare(a.hora);
    });

    return filas;
  }

  // ═══════════════════════════════════════════════════════
  // RENDER TABLA
  // ═══════════════════════════════════════════════════════

  function _renderTabla(el, filas) {
    if (!filas.length) {
      el.innerHTML = `<div class="empty-state" style="padding:2rem 0">
        <div class="empty-icon">🔄</div>
        <div class="empty-title">Sin movimientos</div>
        <div class="empty-sub">No hay registros para los filtros seleccionados.</div>
      </div>`;
      return;
    }

    // KPIs rápidos
    const totalDespachos    = filas.filter(f => f.tipo_mov === 'despacho').length;
    const totalPrestamos    = filas.filter(f => f.tipo_mov === 'prestamo').reduce((s, f) => s + f.cantidad, 0);
    const totalRecup        = filas.filter(f => f.tipo_mov === 'recuperacion').reduce((s, f) => s + f.cantidad, 0);
    const totalCuadres      = filas.filter(f => f.tipo_mov === 'cuadre').length;
    const conFaltante       = filas.filter(f => f.tipo_mov === 'cuadre' && f.estado.includes('faltante')).length;

    el.innerHTML = `
      <!-- KPIs -->
      <div class="kpi-row" style="margin-bottom:1rem">
        <div class="kpi-card" style="border-left-color:var(--brand)">
          <div class="kpi-label">Despachos</div>
          <div class="kpi-value">${totalDespachos}</div>
        </div>
        <div class="kpi-card" style="border-left-color:var(--warning)">
          <div class="kpi-label">Prestados</div>
          <div class="kpi-value">${totalPrestamos}</div>
        </div>
        <div class="kpi-card" style="border-left-color:var(--success)">
          <div class="kpi-label">Recuperados</div>
          <div class="kpi-value">${totalRecup}</div>
        </div>
        <div class="kpi-card" style="border-left-color:${conFaltante > 0 ? 'var(--danger)' : 'var(--success)'}">
          <div class="kpi-label">Cuadres c/faltante</div>
          <div class="kpi-value" style="color:${conFaltante > 0 ? 'var(--danger)' : 'inherit'}">${conFaltante} / ${totalCuadres}</div>
        </div>
      </div>

      <!-- TABLA -->
      <div class="card" style="padding:0">
        <div class="table-wrapper">
          <table class="data-table" style="font-size:.82rem">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Hora</th>
                <th>Tipo</th>
                <th>Auxiliar</th>
                <th>Cédula</th>
                <th>Cliente / Info</th>
                <th>Detalle</th>
                <th style="text-align:right">Cant.</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              ${filas.map(f => `
                <tr>
                  <td style="white-space:nowrap">${UI.escapeHtml(_fmtFecha(f.fecha))}</td>
                  <td style="white-space:nowrap;color:var(--gray-500)">${UI.escapeHtml(f.hora)}</td>
                  <td style="white-space:nowrap">${f.tipo_label}</td>
                  <td style="font-weight:600">${UI.escapeHtml(f.auxiliar)}</td>
                  <td style="font-family:monospace;font-size:.78rem">${UI.escapeHtml(f.cedula)}</td>
                  <td>${UI.escapeHtml(f.cliente)}</td>
                  <td style="font-size:.78rem;color:var(--gray-600);max-width:260px">${UI.escapeHtml(f.detalle)}</td>
                  <td style="text-align:right;font-weight:700">${f.cantidad}</td>
                  <td>${f.estado}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
        <div style="padding:.5rem 1rem;font-size:.78rem;color:var(--gray-500);text-align:right">
          ${filas.length} registros
        </div>
      </div>`;
  }

  // ═══════════════════════════════════════════════════════
  // EXPORTAR EXCEL
  // ═══════════════════════════════════════════════════════

  async function _exportarExcel() {
    UI.setLoading(true);
    try {
      const filas = await _cargarMovimientos();
      if (!filas.length) { UI.toast('Sin datos para exportar', 'info'); UI.setLoading(false); return; }

      const rows = filas.map(f => ({
        'Fecha':       _fmtFecha(f.fecha),
        'Hora':        f.hora,
        'Tipo':        f.tipo_label.replace(/[🚛🤝↩️📥🏭]/gu, '').trim(),
        'Auxiliar':    f.auxiliar,
        'Cedula':      f.cedula,
        'Cliente/Info': f.cliente,
        'Detalle':     f.detalle,
        'Cantidad':    f.cantidad,
        'Estado':      f.estado.replace(/<[^>]+>/g, '').trim(),
      }));

      const ws = XLSX.utils.json_to_sheet(rows);
      ws['!cols'] = [
        {wch:12},{wch:8},{wch:16},{wch:28},{wch:14},
        {wch:28},{wch:50},{wch:8},{wch:14},
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Movimientos');
      const fname = `movimientos_${_filtros.fechaDesde}_${_filtros.fechaHasta}.xlsx`;
      XLSX.writeFile(wb, fname);
      UI.toast('Excel descargado', 'success');
    } catch (err) {
      UI.toast('Error al exportar: ' + err.message, 'error');
    }
    UI.setLoading(false);
  }

  // ═══════════════════════════════════════════════════════
  // HELPERS
  // ═══════════════════════════════════════════════════════

  function _fmtHora(ts) {
    if (!ts) return '—';
    const d = new Date(ts);
    if (isNaN(d)) return '—';
    return d.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
  }

  function _fmtFecha(str) {
    if (!str || str === '—') return str;
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
      const [y, m, d] = str.split('-');
      return `${d}/${m}/${y}`;
    }
    return str;
  }

  function _badgeEstado(estado) {
    const map = {
      en_ruta:               `<span class="badge badge-orange">en ruta</span>`,
      cerrado_sin_novedad:   `<span class="badge badge-green">sin novedad</span>`,
      cerrado_con_faltante:  `<span class="badge badge-red">con faltante</span>`,
      en_disputa:            `<span class="badge badge-blue">en disputa</span>`,
    };
    return map[estado] || `<span class="badge badge-gray">${estado || '—'}</span>`;
  }

  return { render };
})();
