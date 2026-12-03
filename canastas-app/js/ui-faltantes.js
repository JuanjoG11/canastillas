/**
 * ui-faltantes.js — Fase 5: Faltantes, disputas y nómina
 * Control de Canastillas TYM
 */

const UI_FALTANTES = (() => {

  // ═══════════════════════════════════════════════════════
  // FALTANTES (jefe logístico)
  // ═══════════════════════════════════════════════════════

  async function renderFaltantes() {
    const bodyEl = document.getElementById('faltantes-lista');
    if (!bodyEl) return;

    UI.setLoading(true);
    try {
      const [faltantes, usuarios, auxEntrega, tipos] = await Promise.all([
        DB_CARGUE.getFaltantes(),
        DB.getUsuarios(),
        DB_CARGUE.getAuxiliaresEntrega(false),
        DB.getTipos(),
      ]);

      const auxMap  = {};
      usuarios.forEach(u => { auxMap[u.id] = u.nombre; });
      auxEntrega.forEach(a => { auxMap[a.id] = a.nombre; });
      const tipoMap = {};
      tipos.forEach(t => { tipoMap[t.id] = t; });

      const pendientes  = faltantes.filter(f => f.estado === 'pendiente');
      const disputas    = faltantes.filter(f => f.estado === 'en_disputa');
      const aprobados   = faltantes.filter(f => f.estado === 'aprobado');
      const descontados = faltantes.filter(f => f.estado === 'descontado');

      const puedeAprobar = AUTH.tieneAlgunRol('jefe_logistico','administrador');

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
                      <button class="btn btn-success btn-sm" onclick="UI_FALTANTES.aprobar('${f.id}')">Aprobar</button>
                      <button class="btn btn-secondary btn-sm" onclick="UI_FALTANTES.anular('${f.id}')">Anular</button>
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

  async function aprobar(id) {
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
          await renderFaltantes();
        } catch (err) { UI.toast('Error: ' + err.message, 'error'); }
        UI.setLoading(false);
      },
    });
  }

  async function anular(id) {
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
        await renderFaltantes();
      } catch (err) { UI.toast('Error: ' + err.message, 'error'); }
      UI.setLoading(false);
    });
  }

  // ═══════════════════════════════════════════════════════
  // NÓMINA (gestión humana)
  // ═══════════════════════════════════════════════════════

  async function renderNomina() {
    const bodyEl = document.getElementById('nomina-body');
    if (!bodyEl) return;

    UI.setLoading(true);
    try {
      const [faltantes, usuarios, auxEntrega, tipos] = await Promise.all([
        DB_CARGUE.getFaltantes('aprobado'),
        DB.getUsuarios(),
        DB_CARGUE.getAuxiliaresEntrega(false),
        DB.getTipos(),
      ]);

      const auxMap  = {};
      usuarios.forEach(u => { auxMap[u.id] = u; });
      auxEntrega.forEach(a => { auxMap[a.id] = a; });
      const tipoMap = {};
      tipos.forEach(t => { tipoMap[t.id] = t; });

      // Agrupar por auxiliar
      const porAux = {};
      faltantes.forEach(f => {
        if (!porAux[f.auxiliar_id]) porAux[f.auxiliar_id] = { aux: auxMap[f.auxiliar_id], items: [] };
        porAux[f.auxiliar_id].items.push(f);
      });

      if (!Object.keys(porAux).length) {
        bodyEl.innerHTML = `<div class="empty-state">
          <div class="empty-icon">✅</div>
          <div class="empty-title">Sin faltantes aprobados pendientes de descontar</div>
        </div>`;
        UI.setLoading(false);
        return;
      }

      const totalGeneral = faltantes.reduce((s, f) => s + f.valor_total, 0);

      let html = `
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:.75rem;margin-bottom:1.25rem">
          <div class="kpi-card" style="border-left-color:var(--danger);flex:1;min-width:200px">
            <div class="kpi-label">Total a descontar</div>
            <div class="kpi-value" style="color:var(--danger)">$${totalGeneral.toLocaleString('es-CO')}</div>
            <div class="kpi-sub">${faltantes.length} faltantes aprobados</div>
          </div>
          <button class="btn btn-primary" onclick="UI_FALTANTES.exportarNomina()">
            Exportar Excel
          </button>
        </div>`;

      Object.values(porAux).forEach(({ aux, items }) => {
        const totalAux = items.reduce((s, f) => s + f.valor_total, 0);
        const nombre   = aux?.nombre || 'Desconocido';
        const cedula   = aux?.cedula || '';
        html += `
          <div class="card" style="margin-bottom:1rem">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:.5rem;margin-bottom:.75rem">
              <div>
                <div style="font-weight:800;font-size:1rem">${UI.escapeHtml(nombre)}</div>
                <div class="text-muted text-sm">CC: ${UI.escapeHtml(cedula)}</div>
              </div>
              <div style="text-align:right">
                <div style="font-size:1.1rem;font-weight:800;color:var(--danger)">$${totalAux.toLocaleString('es-CO')}</div>
                <button class="btn btn-success btn-sm" style="margin-top:.25rem"
                  onclick="UI_FALTANTES.marcarDescontado('${aux?.id}')">
                  Marcar descontado
                </button>
              </div>
            </div>
            <div class="table-wrapper">
              <table class="data-table" style="font-size:.8rem">
                <thead><tr>
                  <th>Tipo</th><th style="text-align:right">Cant.</th>
                  <th style="text-align:right">Total</th><th>Quincena</th>
                </tr></thead>
                <tbody>
                  ${items.map(f => `<tr>
                    <td>${UI.escapeHtml(tipoMap[f.tipo_id]?.nombre || f.tipo_id)}</td>
                    <td style="text-align:right">${f.cantidad}</td>
                    <td style="text-align:right;color:var(--danger);font-weight:700">$${Number(f.valor_total).toLocaleString('es-CO')}</td>
                    <td>${f.quincena || '—'}</td>
                  </tr>`).join('')}
                </tbody>
              </table>
            </div>
          </div>`;
      });

      bodyEl.innerHTML = html;
    } catch (err) {
      bodyEl.innerHTML = `<div class="empty-state"><div class="empty-icon">⚠️</div><div>${UI.escapeHtml(err.message)}</div></div>`;
    }
    UI.setLoading(false);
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
      const [faltantes, usuarios, auxEntrega, tipos] = await Promise.all([
        DB_CARGUE.getFaltantes('aprobado'),
        DB.getUsuarios(),
        DB_CARGUE.getAuxiliaresEntrega(false),
        DB.getTipos(),
      ]);
      const auxMap  = {};
      usuarios.forEach(u => { auxMap[u.id] = u; });
      auxEntrega.forEach(a => { auxMap[a.id] = a; });
      const tipoMap = {}; tipos.forEach(t => { tipoMap[t.id] = t; });

      const rows = faltantes.map(f => ({
        'Cédula':       auxMap[f.auxiliar_id]?.cedula || '',
        'Auxiliar':     auxMap[f.auxiliar_id]?.nombre || f.auxiliar_id,
        'Tipo':         tipoMap[f.tipo_id]?.nombre    || f.tipo_id,
        'Cantidad':     f.cantidad,
        'Valor unitario': f.valor_unitario,
        'Total':        f.valor_total,
        'Quincena':     f.quincena || '',
        'Estado':       f.estado,
      }));

      const ws  = XLSX.utils.json_to_sheet(rows);
      const wb  = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Faltantes');
      XLSX.writeFile(wb, `faltantes_nomina_${new Date().toISOString().split('T')[0]}.xlsx`);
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

  return { renderFaltantes, renderNomina, aprobar, anular, marcarDescontado, exportarNomina };
})();
