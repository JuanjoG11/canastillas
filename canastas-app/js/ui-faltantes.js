/**
 * ui-faltantes.js — Fase 5: Faltantes, disputas y nómina
 * Control de Canastillas TYM
 */

const UI_FALTANTES = (() => {

  const FECHA_CORTE_PROD = new Date('2026-12-16T00:00:00-05:00');
  const _desdeCorte = f => !f?.created_at || new Date(f.created_at) >= FECHA_CORTE_PROD;

  // ═══════════════════════════════════════════════════════
  // FALTANTES (jefe logístico)
  // ═══════════════════════════════════════════════════════

  async function renderFaltantes() {
    const bodyEl = document.getElementById('faltantes-lista');
    if (!bodyEl) return;

    UI.setLoading(true);
    try {
      const [faltantesRaw, usuarios, auxEntrega, tipos] = await Promise.all([
        DB_CARGUE.getFaltantes(),
        DB.getUsuarios(),
        DB_CARGUE.getAuxiliaresEntrega(false),
        DB.getTipos(),
      ]);
      const faltantes = faltantesRaw.filter(_desdeCorte);

      const auxMap  = {};
      usuarios.forEach(u => { auxMap[u.id] = u.nombre; });
      auxEntrega.forEach(a => { auxMap[a.id] = a.nombre; });
      const tipoMap = {};
      tipos.forEach(t => { tipoMap[t.id] = t; });

      const pendientes  = faltantes.filter(f => f.estado === 'pendiente');
      const disputas    = faltantes.filter(f => f.estado === 'en_disputa');
      const aprobados   = faltantes.filter(f => f.estado === 'aprobado');
      const descontados = faltantes.filter(f => f.estado === 'descontado');

      const puedeAprobar = AUTH.tieneAlgunRol('jefe_logistico','gestion_humana','administrador');
      const esAdmin      = AUTH.tieneAlgunRol('administrador');

      let html = '';

      // Resumen
      const totalPend = pendientes.reduce((s, f) => s + f.valor_total, 0);
      html += `
        <div class="kpi-row" style="margin-bottom:1.25rem">
          <div class="kpi-card" style="border-left-color:var(--warning)">
            <div class="kpi-label">Pendientes</div>
            <div class="kpi-value">${pendientes.length}</div>
            <div class="kpi-sub">$${totalPend.toLocaleString('es-CO')}</div>
          </div>
          <div class="kpi-card" style="border-left-color:var(--danger)">
            <div class="kpi-label">En disputa</div>
            <div class="kpi-value">${disputas.length}</div>
          </div>
          <div class="kpi-card" style="border-left-color:var(--success)">
            <div class="kpi-label">Aprobados</div>
            <div class="kpi-value">${aprobados.length}</div>
          </div>
          <div class="kpi-card" style="border-left-color:var(--gray-400)">
            <div class="kpi-label">Descontados</div>
            <div class="kpi-value">${descontados.length}</div>
          </div>
        </div>`;

      if (!faltantes.length) {
        html += `<div class="empty-state">
          <div class="empty-icon">✅</div>
          <div class="empty-title">Sin faltantes registrados</div>
        </div>`;
        bodyEl.innerHTML = html;
        UI.setLoading(false);
        return;
      }

      const renderGrupo = (lista, titulo, color) => {
        if (!lista.length) return '';
        return `
          <h3 style="margin:1rem 0 .75rem;font-size:.95rem;font-weight:700;color:${color}">${titulo}</h3>
          <div class="table-wrapper" style="margin-bottom:1rem">
            <table class="data-table" style="font-size:.82rem">
              <thead><tr>
                <th>Auxiliar</th><th>Tipo</th>
                <th style="text-align:right">Cant.</th>
                <th style="text-align:right">Valor unit.</th>
                <th style="text-align:right">Total</th>
                <th>Quincena</th>
                <th style="text-align:center">Acciones</th>
              </tr></thead>
              <tbody>
                ${lista.map(f => `<tr>
                  <td>${UI.escapeHtml(_abrev(auxMap[f.auxiliar_id] || f.auxiliar_id))}</td>
                  <td>${UI.escapeHtml(tipoMap[f.tipo_id]?.nombre || f.tipo_id)}</td>
                  <td style="text-align:right;font-weight:700">${f.cantidad}</td>
                  <td style="text-align:right">$${Number(f.valor_unitario).toLocaleString('es-CO')}</td>
                  <td style="text-align:right;font-weight:800;color:var(--danger)">$${Number(f.valor_total).toLocaleString('es-CO')}</td>
                  <td>${f.quincena || '—'}</td>
                  <td style="text-align:center;white-space:nowrap">
                    ${puedeAprobar && (f.estado === 'pendiente' || f.estado === 'en_disputa') ? `
                      <button class="btn btn-success btn-sm" onclick="UI_FALTANTES.aprobar('${f.id}','faltantes')">Aprobar</button>
                      <button class="btn btn-secondary btn-sm" onclick="UI_FALTANTES.anular('${f.id}','faltantes')">Anular</button>
                    ` : ''}
                    ${esAdmin ? `
                      <button class="btn-icon" onclick="UI_FALTANTES.editar('${f.id}','faltantes')" title="Editar">✏️</button>
                      <button class="btn-icon" onclick="UI_FALTANTES.eliminar('${f.id}','faltantes')" title="Eliminar">🗑️</button>
                    ` : ''}
                  </td>
                </tr>`).join('')}
              </tbody>
            </table>
          </div>`;
      };

      html += renderGrupo(disputas,    'En disputa',  'var(--danger)');
      html += renderGrupo(pendientes,  'Pendientes',  'var(--warning)');
      html += renderGrupo(aprobados,   'Aprobados',   'var(--success)');
      html += renderGrupo(descontados, 'Descontados', 'var(--gray-500)');

      bodyEl.innerHTML = html;
    } catch (err) {
      bodyEl.innerHTML = `<div class="empty-state"><div class="empty-icon">⚠️</div><div>${UI.escapeHtml(err.message)}</div></div>`;
    }
    UI.setLoading(false);
  }

  async function aprobar(id, origen = 'faltantes') {
    UI.showModal({
      title: 'Aprobar faltante',
      body:  'El faltante pasará a estado Aprobado y quedará listo para descontar en nómina.',
      confirmLabel: 'Aprobar',
      onConfirm: async () => {
        UI.setLoading(true);
        try {
          await DB_CARGUE.actualizarFaltante(id, {
            estado:          'aprobado',
            aprobado_por_id: AUTH.getCurrentUserId(),
            fecha_aprobacion: new Date().toISOString(),
          });
          UI.toast('Faltante aprobado', 'success');
          if (origen === 'nomina') await renderNomina();
          else await renderFaltantes();
        } catch (err) { UI.toast('Error: ' + err.message, 'error'); }
        UI.setLoading(false);
      },
    });
  }

  async function anular(id, origen = 'faltantes') {
    UI.openDrawer('Anular faltante', () => `
      <form id="form-anular" novalidate>
        <div class="form-group">
          <label>Motivo de la anulación</label>
          <textarea id="anular-motivo" class="form-control" rows="3"
            placeholder="Ej: La canastilla apareció después del cierre..." required></textarea>
        </div>
        <button type="submit" class="btn btn-danger btn-block">Confirmar anulación</button>
      </form>`,
    async () => {
      const motivo = document.getElementById('anular-motivo')?.value.trim();
      if (!motivo) { UI.toast('Escribe el motivo', 'error'); return; }
      UI.setLoading(true);
      try {
        await DB_CARGUE.actualizarFaltante(id, {
          estado:          'anulado',
          motivo_ajuste:   motivo,
          aprobado_por_id: AUTH.getCurrentUserId(),
          fecha_aprobacion: new Date().toISOString(),
        });
        UI.toast('Faltante anulado', 'success');
        UI.closeDrawer();
        if (origen === 'nomina') await renderNomina();
        else await renderFaltantes();
      } catch (err) { UI.toast('Error: ' + err.message, 'error'); }
      UI.setLoading(false);
    });
  }

  async function editar(id, origen = 'nomina') {
    if (!AUTH.tieneAlgunRol('administrador')) return;
    UI.setLoading(true);
    let f = null;
    try {
      const res = await DB.api('GET', `/faltantes?id=eq.${encodeURIComponent(id)}`);
      f = res && res[0];
    } catch {}
    UI.setLoading(false);
    if (!f) { UI.toast('No se encontró el registro', 'error'); return; }

    UI.openDrawer('Editar descuento / faltante', () => `
      <form id="form-editar-faltante" novalidate>
        <div class="form-group">
          <label>Cantidad</label>
          <input id="ef-cantidad" class="form-control" type="number" min="1" value="${f.cantidad}" required />
        </div>
        <div class="form-group">
          <label>Valor unitario ($)</label>
          <input id="ef-valor-unit" class="form-control" type="number" min="0" value="${f.valor_unitario}" required />
        </div>
        <div class="form-group">
          <label>Quincena</label>
          <input id="ef-quincena" class="form-control" type="text" value="${UI.escapeHtml(f.quincena || '')}" placeholder="ej. 2026-12-2" />
        </div>
        <div class="form-group">
          <label>Estado</label>
          <select id="ef-estado" class="form-control">
            <option value="pendiente"  ${f.estado === 'pendiente'  ? 'selected' : ''}>Pendiente</option>
            <option value="en_disputa" ${f.estado === 'en_disputa' ? 'selected' : ''}>En disputa</option>
            <option value="aprobado"   ${f.estado === 'aprobado'   ? 'selected' : ''}>Aprobado</option>
            <option value="descontado" ${f.estado === 'descontado' ? 'selected' : ''}>Descontado</option>
            <option value="anulado"    ${f.estado === 'anulado'    ? 'selected' : ''}>Anulado</option>
          </select>
        </div>
        <div class="form-group">
          <label>Motivo / Observación</label>
          <textarea id="ef-motivo" class="form-control" rows="2">${UI.escapeHtml(f.motivo_ajuste || '')}</textarea>
        </div>
        <button type="submit" class="btn btn-primary btn-block" style="margin-top:1rem">Guardar cambios</button>
      </form>`,
    async () => {
      const cantidad      = parseInt(document.getElementById('ef-cantidad')?.value || '0', 10);
      const valorUnitario = parseInt(document.getElementById('ef-valor-unit')?.value || '0', 10);
      const quincena      = document.getElementById('ef-quincena')?.value.trim() || null;
      const estado        = document.getElementById('ef-estado')?.value || f.estado;
      const motivo        = document.getElementById('ef-motivo')?.value.trim() || null;

      if (!cantidad || cantidad < 1) { UI.toast('La cantidad debe ser mayor a 0', 'error'); return; }
      if (isNaN(valorUnitario) || valorUnitario < 0) { UI.toast('Valor unitario inválido', 'error'); return; }

      UI.setLoading(true);
      try {
        await DB_CARGUE.actualizarFaltante(id, {
          cantidad,
          valor_unitario: valorUnitario,
          valor_total:    cantidad * valorUnitario,
          quincena,
          estado,
          motivo_ajuste:  motivo,
        });
        UI.toast('Registro actualizado', 'success');
        UI.closeDrawer();
        if (origen === 'nomina') await renderNomina();
        else await renderFaltantes();
      } catch (err) { UI.toast('Error: ' + err.message, 'error'); }
      UI.setLoading(false);
    });
  }

  async function eliminar(id, origen = 'nomina') {
    if (!AUTH.tieneAlgunRol('administrador')) return;
    UI.showModal({
      title: 'Eliminar descuento / faltante',
      body:  '¿Seguro que deseas eliminar permanentemente este registro? Esta acción no se puede deshacer.',
      confirmLabel: 'Eliminar',
      onConfirm: async () => {
        UI.setLoading(true);
        try {
          await DB_CARGUE.eliminarFaltante(id);
          UI.toast('Registro eliminado', 'success');
          if (origen === 'nomina') await renderNomina();
          else await renderFaltantes();
        } catch (err) { UI.toast('Error: ' + err.message, 'error'); }
        UI.setLoading(false);
      },
    });
  }

  // ═══════════════════════════════════════════════════════
  // NÓMINA (gestión humana)
  // ═══════════════════════════════════════════════════════

  let _nominaEstadoFiltro = 'todos';
  let _nominaBusqueda = '';
  let _nominaCache = null;

  const _ESTADO_BADGE = {
    pendiente:  '<span class="badge badge-yellow">Pendiente</span>',
    en_disputa: '<span class="badge badge-red">En disputa</span>',
    aprobado:   '<span class="badge badge-green">Aprobado</span>',
    descontado: '<span class="badge badge-gray">Descontado</span>',
    anulado:    '<span class="badge badge-gray">Anulado</span>',
  };

  async function renderNomina() {
    const bodyEl = document.getElementById('nomina-body');
    if (!bodyEl) return;

    UI.setLoading(true);
    try {
      const [faltantes, usuarios, auxEntrega, tipos, cuadres, despachos, actas] = await Promise.all([
        DB_CARGUE.getFaltantes(),
        DB.getUsuarios(),
        DB_CARGUE.getAuxiliaresEntrega(false),
        DB.getTipos(),
        DB.api('GET', '/cuadres?select=id,despacho_id,fecha_hora,observacion,aux_recibo_id&order=fecha_hora.desc&limit=500').catch(() => []),
        DB.api('GET', '/despachos?select=id,vehiculo_placa,fecha_operacion&order=fecha_operacion.desc&limit=500').catch(() => []),
        DB.api('GET', '/actas?tipo_acta=eq.cuadre&select=id,consecutivo,referencia_id,created_at&order=created_at.desc&limit=500').catch(() => []),
      ]);

      const auxMap = {};
      usuarios.forEach(u => { auxMap[u.id] = u; });
      auxEntrega.forEach(a => { auxMap[a.id] = a; });
      const tipoMap = {};
      tipos.forEach(t => { tipoMap[t.id] = t; });
      const cuadreMap = {};
      (cuadres || []).forEach(c => { cuadreMap[c.id] = c; });
      const despachoMap = {};
      (despachos || []).forEach(d => { despachoMap[d.id] = d; });
      const actaMap = {};
      (actas || []).forEach(a => { if (!actaMap[a.referencia_id]) actaMap[a.referencia_id] = a; });

      const enriquecidos = faltantes.filter(_desdeCorte).map(f => {
        const cuadre   = cuadreMap[f.cuadre_id] || null;
        const despacho = cuadre ? (despachoMap[cuadre.despacho_id] || null) : null;
        const acta     = actaMap[f.cuadre_id] || null;
        const aux      = auxMap[f.auxiliar_id] || null;
        return {
          ...f,
          auxNombre:   aux?.nombre || f.auxiliar_id || 'Desconocido',
          auxCedula:   aux?.cedula || '',
          tipoNombre:  tipoMap[f.tipo_id]?.nombre || f.tipo_id,
          despachoId:  cuadre?.despacho_id || null,
          placa:       despacho?.vehiculo_placa || '',
          fechaOp:     despacho?.fecha_operacion || '',
          consecutivo: acta?.consecutivo || '',
          observacion: cuadre?.observacion || '',
        };
      });

      _nominaCache = enriquecidos;
      _pintarNomina(bodyEl);
    } catch (err) {
      bodyEl.innerHTML = `<div class="empty-state"><div class="empty-icon">⚠️</div><div>${UI.escapeHtml(err.message)}</div></div>`;
    }
    UI.setLoading(false);
  }

  function _filtrarNomina() {
    const lista = _nominaCache || [];
    const q = _nominaBusqueda.trim().toLowerCase();
    return lista.filter(f => {
      if (_nominaEstadoFiltro !== 'todos' && f.estado !== _nominaEstadoFiltro) return false;
      if (!q) return true;
      return (
        f.auxNombre.toLowerCase().includes(q) ||
        f.auxCedula.toLowerCase().includes(q) ||
        f.placa.toLowerCase().includes(q) ||
        f.consecutivo.toLowerCase().includes(q) ||
        (f.quincena || '').toLowerCase().includes(q)
      );
    });
  }

  function _pintarNomina(bodyEl) {
    const todos     = _nominaCache || [];
    const filtrados = _filtrarNomina();

    const totalAprobado   = todos.filter(f => f.estado === 'aprobado').reduce((s, f) => s + (f.valor_total || 0), 0);
    const totalPendiente  = todos.filter(f => f.estado === 'pendiente' || f.estado === 'en_disputa').reduce((s, f) => s + (f.valor_total || 0), 0);
    const totalDescontado = todos.filter(f => f.estado === 'descontado').reduce((s, f) => s + (f.valor_total || 0), 0);

    let html = `
      <div class="kpi-row" style="margin-bottom:1rem">
        <div class="kpi-card" style="border-left-color:var(--warning)">
          <div class="kpi-label">Pendientes / Disputa</div>
          <div class="kpi-value" style="color:var(--warning)">$${totalPendiente.toLocaleString('es-CO')}</div>
          <div class="kpi-sub">${todos.filter(f => f.estado === 'pendiente' || f.estado === 'en_disputa').length} registros</div>
        </div>
        <div class="kpi-card" style="border-left-color:var(--danger)">
          <div class="kpi-label">Aprobados por descontar</div>
          <div class="kpi-value" style="color:var(--danger)">$${totalAprobado.toLocaleString('es-CO')}</div>
          <div class="kpi-sub">${todos.filter(f => f.estado === 'aprobado').length} registros</div>
        </div>
        <div class="kpi-card" style="border-left-color:var(--success)">
          <div class="kpi-label">Ya descontados</div>
          <div class="kpi-value" style="color:var(--success)">$${totalDescontado.toLocaleString('es-CO')}</div>
          <div class="kpi-sub">${todos.filter(f => f.estado === 'descontado').length} registros</div>
        </div>
      </div>

      <div style="display:flex;gap:.5rem;flex-wrap:wrap;align-items:center;margin-bottom:1rem">
        <input id="nomina-search" class="form-control" type="text"
          placeholder="Buscar por auxiliar, cédula, placa, consecutivo o quincena..."
          value="${UI.escapeHtml(_nominaBusqueda)}"
          style="flex:1;min-width:220px" />
        <select id="nomina-estado" class="form-control" style="width:auto;min-width:160px">
          <option value="todos" ${_nominaEstadoFiltro === 'todos' ? 'selected' : ''}>Todos los estados</option>
          <option value="aprobado" ${_nominaEstadoFiltro === 'aprobado' ? 'selected' : ''}>Aprobados</option>
          <option value="pendiente" ${_nominaEstadoFiltro === 'pendiente' ? 'selected' : ''}>Pendientes</option>
          <option value="en_disputa" ${_nominaEstadoFiltro === 'en_disputa' ? 'selected' : ''}>En disputa</option>
          <option value="descontado" ${_nominaEstadoFiltro === 'descontado' ? 'selected' : ''}>Descontados</option>
          <option value="anulado" ${_nominaEstadoFiltro === 'anulado' ? 'selected' : ''}>Anulados</option>
        </select>
        <button class="btn btn-primary" onclick="UI_FALTANTES.exportarNomina()">
          Exportar Excel
        </button>
      </div>`;

    if (!filtrados.length) {
      bodyEl.innerHTML = html + `<div class="empty-state">
        <div class="empty-icon">📋</div>
        <div class="empty-title">Sin vales o descuentos para mostrar</div>
      </div>`;
      _bindNominaFiltros(bodyEl);
      return;
    }

    // Agrupar por auxiliar
    const porAux = {};
    filtrados.forEach(f => {
      if (!porAux[f.auxiliar_id]) {
        porAux[f.auxiliar_id] = { id: f.auxiliar_id, nombre: f.auxNombre, cedula: f.auxCedula, items: [] };
      }
      porAux[f.auxiliar_id].items.push(f);
    });

    const puedeAprobar = AUTH.tieneAlgunRol('gestion_humana','jefe_logistico','administrador');
    const esAdmin      = AUTH.tieneAlgunRol('administrador');

    Object.values(porAux).forEach(({ id, nombre, cedula, items }) => {
      const totalAux = items.filter(f => f.estado !== 'anulado').reduce((s, f) => s + (f.valor_total || 0), 0);
      const tieneAprobados = items.some(f => f.estado === 'aprobado');
      html += `
        <div class="card" style="margin-bottom:1rem">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:.5rem;margin-bottom:.75rem">
            <div>
              <div style="font-weight:800;font-size:1rem">${UI.escapeHtml(nombre)}</div>
              <div class="text-muted text-sm">CC: ${UI.escapeHtml(cedula || '—')} · ${items.length} registro(s)</div>
            </div>
            <div style="text-align:right">
              <div style="font-size:1.1rem;font-weight:800;color:var(--danger)">$${totalAux.toLocaleString('es-CO')}</div>
              ${tieneAprobados ? `
                <button class="btn btn-success btn-sm" style="margin-top:.25rem"
                  onclick="UI_FALTANTES.marcarDescontado('${id}')">
                  Marcar descontado
                </button>` : ''}
            </div>
          </div>
          <div class="table-wrapper" style="overflow-x:auto">
            <table class="data-table" style="font-size:.75rem">
              <thead><tr>
                <th style="padding:.4rem .35rem;width:15%">Fecha</th>
                <th style="padding:.4rem .35rem;width:9%">Placa</th>
                <th style="padding:.4rem .35rem;width:14%">Tipo</th>
                <th style="padding:.4rem .35rem;width:6%;text-align:right">Cant.</th>
                <th style="padding:.4rem .35rem;width:11%;text-align:right">Total</th>
                <th style="padding:.4rem .35rem;width:11%">Quincena</th>
                <th style="padding:.4rem .35rem;width:12%">Estado</th>
                <th style="padding:.4rem .35rem;width:22%;text-align:center">Acciones</th>
              </tr></thead>
              <tbody>
                ${items.map(f => {
                  const fechaTxt = f.created_at ? new Date(f.created_at).toLocaleDateString('es-CO') : (f.fechaOp || '—');
                  return `<tr>
                    <td style="padding:.4rem .35rem">
                      <div>${UI.escapeHtml(fechaTxt)}</div>
                      ${f.consecutivo ? `<div style="font-family:monospace;font-size:.66rem;color:var(--gray-500)">${UI.escapeHtml(f.consecutivo)}</div>` : ''}
                    </td>
                    <td style="padding:.4rem .35rem;font-family:monospace">${UI.escapeHtml(f.placa || '—')}</td>
                    <td style="padding:.4rem .35rem">${UI.escapeHtml(f.tipoNombre)}</td>
                    <td style="padding:.4rem .35rem;text-align:right;font-weight:700">${f.cantidad}</td>
                    <td style="padding:.4rem .35rem;text-align:right;color:var(--danger);font-weight:700">$${Number(f.valor_total || 0).toLocaleString('es-CO')}</td>
                    <td style="padding:.4rem .35rem">${UI.escapeHtml(f.quincena || '—')}</td>
                    <td style="padding:.4rem .35rem">${_ESTADO_BADGE[f.estado] || UI.escapeHtml(f.estado)}</td>
                    <td style="padding:.4rem .35rem;text-align:center;overflow:visible">
                      <div style="display:inline-flex;gap:.2rem;align-items:center">
                        ${f.despachoId
                          ? `<button class="btn btn-secondary btn-sm" style="padding:.18rem .4rem;font-size:.72rem;min-height:auto;line-height:1.2" onclick="UI_CUADRE.verDocumentoDescuento('${f.despachoId}')" title="Ver vale">📄</button>`
                          : ''}
                        ${puedeAprobar && (f.estado === 'pendiente' || f.estado === 'en_disputa') ? `
                          <button class="btn btn-success btn-sm" style="padding:.18rem .4rem;font-size:.72rem;min-height:auto;line-height:1.2" onclick="UI_FALTANTES.aprobar('${f.id}','nomina')" title="Aprobar">✓</button>
                          <button class="btn btn-secondary btn-sm" style="padding:.18rem .4rem;font-size:.72rem;min-height:auto;line-height:1.2" onclick="UI_FALTANTES.anular('${f.id}','nomina')" title="Anular">✕</button>
                        ` : ''}
                        ${esAdmin ? `
                          <button class="btn btn-secondary btn-sm" style="padding:.18rem .4rem;font-size:.72rem;min-height:auto;line-height:1.2" onclick="UI_FALTANTES.editar('${f.id}','nomina')" title="Editar">✏️</button>
                          <button class="btn btn-danger btn-sm" style="padding:.18rem .4rem;font-size:.72rem;min-height:auto;line-height:1.2" onclick="UI_FALTANTES.eliminar('${f.id}','nomina')" title="Eliminar">🗑️</button>
                        ` : ''}
                      </div>
                    </td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>`;
    });

    bodyEl.innerHTML = html;
    _bindNominaFiltros(bodyEl);
  }

  function _bindNominaFiltros(bodyEl) {
    document.getElementById('nomina-search')?.addEventListener('input', e => {
      _nominaBusqueda = e.target.value;
      _pintarNomina(bodyEl);
      const inp = document.getElementById('nomina-search');
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    });
    document.getElementById('nomina-estado')?.addEventListener('change', e => {
      _nominaEstadoFiltro = e.target.value;
      _pintarNomina(bodyEl);
    });
  }

  async function marcarDescontado(auxiliarId) {
    UI.showModal({
      title: 'Marcar como descontado',
      body:  'Todos los faltantes aprobados de este auxiliar pasarán a Descontado.',
      confirmLabel: 'Confirmar',
      onConfirm: async () => {
        UI.setLoading(true);
        try {
          const faltantes = await DB_CARGUE.getFaltantesPorAuxiliar(auxiliarId);
          const aprobados = faltantes.filter(f => f.estado === 'aprobado');
          for (const f of aprobados) {
            await DB_CARGUE.actualizarFaltante(f.id, { estado: 'descontado' });
          }
          UI.toast(`${aprobados.length} faltantes marcados como descontados`, 'success');
          await renderNomina();
        } catch (err) { UI.toast('Error: ' + err.message, 'error'); }
        UI.setLoading(false);
      },
    });
  }

  async function exportarNomina() {
    try {
      const lista = _nominaCache ? _filtrarNomina() : [];
      if (!lista.length) {
        UI.toast('No hay registros para exportar', 'info');
        return;
      }

      const rows = lista.map(f => ({
        'Fecha':          f.created_at ? new Date(f.created_at).toLocaleDateString('es-CO') : (f.fechaOp || ''),
        'Consecutivo':    f.consecutivo || '',
        'Placa':          f.placa || '',
        'Cédula':         f.auxCedula || '',
        'Auxiliar':       f.auxNombre || f.auxiliar_id,
        'Tipo':           f.tipoNombre,
        'Cantidad':       f.cantidad,
        'Valor unitario': f.valor_unitario,
        'Total':          f.valor_total,
        'Quincena':       f.quincena || '',
        'Estado':         f.estado,
        'Observaciones':  f.motivo_ajuste || f.observacion || '',
      }));

      const ws  = XLSX.utils.json_to_sheet(rows);
      const wb  = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Vales_Descuento');
      XLSX.writeFile(wb, `vales_descuento_nomina_${UI.hoyLocal()}.xlsx`);
      UI.toast('Excel descargado', 'success');
    } catch (err) {
      UI.toast('Error al exportar: ' + err.message, 'error');
    }
  }

  function _abrev(nombre) {
    if (!nombre) return '';
    const p = nombre.split(' ');
    return p.length >= 2 ? p[0] + ' ' + p[1] : p[0];
  }

  return { renderFaltantes, renderNomina, aprobar, anular, editar, eliminar, marcarDescontado, exportarNomina };
})();
