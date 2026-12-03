/**
 * ui-informes.js — Fase 7: Informes
 * Control de Canastillas TYM
 */

const UI_INFORMES = (() => {

  let _bound = false;

  async function render() {
    if (_bound) return;
    _bound = true;
    document.querySelectorAll('.report-card').forEach(btn => {
      btn.addEventListener('click', () => _cargarInforme(btn.dataset.report));
    });
  }

  async function _cargarInforme(tipo) {
    const bodyEl = document.getElementById('informe-resultado');
    if (!bodyEl) return;
    bodyEl.classList.remove('hidden');
    bodyEl.innerHTML = `<div class="text-muted text-sm" style="padding:1rem">Cargando...</div>`;
    UI.setLoading(true);
    try {
      if (tipo === 'inventario-total')   await _informeInventario(bodyEl);
      if (tipo === 'saldo-alpina')       await _informeSaldoAlpina(bodyEl);
      if (tipo === 'faltantes-auxiliar') await _informeFaltantes(bodyEl);
      if (tipo === 'kardex-cliente')     await _informeKardex(bodyEl);
      if (tipo === 'cumplimiento-dia')   await _informeCumplimiento(bodyEl);
    } catch (err) {
      bodyEl.innerHTML = `<p style="color:var(--danger);padding:1rem">${UI.escapeHtml(err.message)}</p>`;
    }
    UI.setLoading(false);
  }

  async function _informeInventario(el) {
    const [tipos, faltantes] = await Promise.all([DB.getTipos(), DB_CARGUE.getFaltantes()]);
    const tipoMap = {};
    tipos.forEach(t => { tipoMap[t.id] = t; });
    const cobrados = {};
    faltantes.filter(f => f.estado === 'descontado').forEach(f => {
      cobrados[f.tipo_id] = (cobrados[f.tipo_id] || 0) + f.cantidad;
    });
    const pendFalt = {};
    faltantes.filter(f => ['pendiente','aprobado'].includes(f.estado)).forEach(f => {
      pendFalt[f.tipo_id] = (pendFalt[f.tipo_id] || 0) + f.cantidad;
    });

    el.innerHTML = `<div class="card">
      <div class="card-title">Inventario total por tipo</div>
      <div class="table-wrapper"><table class="data-table">
        <thead><tr>
          <th>Tipo</th><th>Dueno</th>
          <th style="text-align:right">Faltantes pendientes</th>
          <th style="text-align:right">Cobrados (descontados)</th>
        </tr></thead>
        <tbody>${tipos.map(t => `<tr>
          <td><strong>${UI.escapeHtml(t.nombre)}</strong></td>
          <td>${UI.escapeHtml(t.dueno)}</td>
          <td style="text-align:right;color:var(--warning)">${pendFalt[t.id] || 0}</td>
          <td style="text-align:right;color:var(--danger)">${cobrados[t.id] || 0}</td>
        </tr>`).join('')}</tbody>
      </table></div>
    </div>`;
  }

  async function _informeSaldoAlpina(el) {
    const [registros, tipos] = await Promise.all([DB_CARGUE.getMulaRegistros(), DB.getTipos()]);
    const tipoMap = {};
    tipos.forEach(t => { tipoMap[t.id] = t; });
    const alpina = tipos.filter(t => t.dueno === 'Alpina');
    const saldo = {}, recibidas = {}, devueltas = {};
    alpina.forEach(t => { saldo[t.id] = 0; recibidas[t.id] = 0; devueltas[t.id] = 0; });
    registros.forEach(r => {
      if (!saldo.hasOwnProperty(r.tipo_id)) return;
      if (r.sentido === 'recibo') { saldo[r.tipo_id] += r.cantidad; recibidas[r.tipo_id] += r.cantidad; }
      else                        { saldo[r.tipo_id] -= r.cantidad; devueltas[r.tipo_id] += r.cantidad; }
    });

    el.innerHTML = `<div class="card">
      <div class="card-title">Saldo con Alpina</div>
      <div class="table-wrapper" style="margin-bottom:1rem">
        <table class="data-table"><thead><tr>
          <th>Tipo</th>
          <th style="text-align:right">Recibidas</th>
          <th style="text-align:right">Devueltas</th>
          <th style="text-align:right">Saldo pendiente</th>
        </tr></thead>
        <tbody>${alpina.map(t => `<tr>
          <td><strong>${UI.escapeHtml(t.nombre)}</strong></td>
          <td style="text-align:right">${recibidas[t.id]}</td>
          <td style="text-align:right">${devueltas[t.id]}</td>
          <td style="text-align:right;font-weight:800;color:${saldo[t.id] > 0 ? 'var(--warning)' : 'var(--success)'}">
            ${saldo[t.id]}
          </td>
        </tr>`).join('')}</tbody></table>
      </div>
      <div class="card-title">Historial</div>
      <div class="table-wrapper" style="max-height:280px;overflow-y:auto">
        <table class="data-table" style="font-size:.8rem"><thead><tr>
          <th>Fecha</th><th>Sentido</th><th>Tipo</th>
          <th style="text-align:right">Cantidad</th><th>Conductor</th><th>Placa</th>
        </tr></thead>
        <tbody>${registros.map(r => `<tr>
          <td>${new Date(r.fecha_hora).toLocaleDateString('es-CO')}</td>
          <td><span class="badge ${r.sentido === 'recibo' ? 'badge-green' : 'badge-blue'}">${r.sentido}</span></td>
          <td>${UI.escapeHtml(tipoMap[r.tipo_id]?.nombre || r.tipo_id)}</td>
          <td style="text-align:right">${r.cantidad}</td>
          <td>${UI.escapeHtml(r.conductor_nombre)}</td>
          <td>${UI.escapeHtml(r.placa_mula)}</td>
        </tr>`).join('')}</tbody></table>
      </div>
    </div>`;
  }

  async function _informeFaltantes(el) {
    const [faltantes, usuarios, auxEntrega, tipos] = await Promise.all([
      DB_CARGUE.getFaltantes(), DB.getUsuarios(), DB_CARGUE.getAuxiliaresEntrega(false), DB.getTipos(),
    ]);
    const auxMap = {};
    usuarios.forEach(u => { auxMap[u.id] = u; });
    auxEntrega.forEach(a => { auxMap[a.id] = a; });
    const tipoMap = {}; tipos.forEach(t => { tipoMap[t.id] = t; });

    const porAux = {};
    faltantes.forEach(f => {
      if (!porAux[f.auxiliar_id]) porAux[f.auxiliar_id] = { aux: auxMap[f.auxiliar_id], items: [] };
      porAux[f.auxiliar_id].items.push(f);
    });

    const rows = Object.values(porAux).map(({ aux, items }) => ({
      nombre:     aux?.nombre || '—',
      cedula:     aux?.cedula || '—',
      cantidad:   items.reduce((s, f) => s + f.cantidad, 0),
      total:      items.reduce((s, f) => s + f.valor_total, 0),
      pendiente:  items.filter(f => f.estado === 'pendiente').reduce((s, f) => s + f.valor_total, 0),
      descontado: items.filter(f => f.estado === 'descontado').reduce((s, f) => s + f.valor_total, 0),
    })).sort((a, b) => b.total - a.total);

    el.innerHTML = `<div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:.75rem;flex-wrap:wrap;gap:.5rem">
        <div class="card-title" style="margin-bottom:0">Faltantes por auxiliar</div>
        <button class="btn btn-secondary btn-sm" onclick="UI_INFORMES.exportarFaltantes()">Exportar Excel</button>
      </div>
      <div class="table-wrapper"><table class="data-table"><thead><tr>
        <th>Auxiliar</th><th>Cedula</th>
        <th style="text-align:right">Cant.</th>
        <th style="text-align:right">Total</th>
        <th style="text-align:right">Pendiente</th>
        <th style="text-align:right">Descontado</th>
      </tr></thead>
      <tbody>${rows.map(r => `<tr>
        <td><strong>${UI.escapeHtml(r.nombre)}</strong></td>
        <td style="font-family:monospace">${UI.escapeHtml(r.cedula)}</td>
        <td style="text-align:right">${r.cantidad}</td>
        <td style="text-align:right;font-weight:800;color:var(--danger)">$${r.total.toLocaleString('es-CO')}</td>
        <td style="text-align:right;color:var(--warning)">$${r.pendiente.toLocaleString('es-CO')}</td>
        <td style="text-align:right;color:var(--success)">$${r.descontado.toLocaleString('es-CO')}</td>
      </tr>`).join('')}</tbody></table>
    </div></div>`;
  }

  async function _informeKardex(el) {
    const clientes = await DB_CARGUE.getClientes();
    el.innerHTML = `<div class="card">
      <div class="card-title">Kardex por cliente</div>
      <p class="text-muted text-sm mb-2">Toca el icono para ver movimientos.</p>
      <div class="table-wrapper"><table class="data-table"><thead><tr>
        <th>Cliente</th><th>Zona</th><th style="text-align:center">Autorizado</th><th style="text-align:center">Kardex</th>
      </tr></thead>
      <tbody>${clientes.filter(c => c.activo).map(c => `<tr>
        <td><strong>${UI.escapeHtml(c.nombre)}</strong></td>
        <td>${UI.escapeHtml(c.zona || '—')}</td>
        <td style="text-align:center">${c.autorizado_prestamo ? '<span class="badge badge-green">Si</span>' : '<span class="badge badge-gray">No</span>'}</td>
        <td style="text-align:center"><button class="btn-icon" onclick="UI_CLIENTES.verKardex('${c.id}')">📋</button></td>
      </tr>`).join('')}</tbody></table>
    </div></div>`;
  }

  async function _informeCumplimiento(el) {
    const hoy = new Date().toISOString().split('T')[0];
    const [prog, despachos] = await Promise.all([
      DB_PROG.getProgramacionPorFecha(hoy),
      DB_CARGUE.getDespachos(hoy),
    ]);
    const ez = { programada:0, con_novedad:0, liberada:0, cargada:0 };
    prog.forEach(z => { ez[z.estado] = (ez[z.estado] || 0) + 1; });
    const ed = { en_ruta:0, cerrado_sin_novedad:0, cerrado_con_faltante:0, en_disputa:0 };
    despachos.forEach(d => { ed[d.estado] = (ed[d.estado] || 0) + 1; });

    el.innerHTML = `<div class="card">
      <div class="card-title">Cumplimiento del dia · ${new Date().toLocaleDateString('es-CO')}</div>
      <div class="kpi-row" style="margin-bottom:1rem">
        <div class="kpi-card" style="border-left-color:var(--brand)"><div class="kpi-label">Programadas</div><div class="kpi-value">${ez.programada}</div></div>
        <div class="kpi-card" style="border-left-color:var(--warning)"><div class="kpi-label">Con novedad</div><div class="kpi-value">${ez.con_novedad}</div></div>
        <div class="kpi-card" style="border-left-color:var(--success)"><div class="kpi-label">Liberadas</div><div class="kpi-value">${ez.liberada}</div></div>
        <div class="kpi-card" style="border-left-color:var(--gray-400)"><div class="kpi-label">Cargadas</div><div class="kpi-value">${ez.cargada}</div></div>
      </div>
      <div class="kpi-row">
        <div class="kpi-card" style="border-left-color:var(--warning)"><div class="kpi-label">En ruta</div><div class="kpi-value">${ed.en_ruta}</div></div>
        <div class="kpi-card" style="border-left-color:var(--success)"><div class="kpi-label">Sin novedad</div><div class="kpi-value">${ed.cerrado_sin_novedad}</div></div>
        <div class="kpi-card" style="border-left-color:var(--danger)"><div class="kpi-label">Con faltante</div><div class="kpi-value">${ed.cerrado_con_faltante}</div></div>
        <div class="kpi-card" style="border-left-color:var(--warning)"><div class="kpi-label">En disputa</div><div class="kpi-value">${ed.en_disputa}</div></div>
      </div>
    </div>`;
  }

  async function exportarFaltantes() {
    try {
      const [faltantes, usuarios, auxEntrega, tipos] = await Promise.all([
        DB_CARGUE.getFaltantes(), DB.getUsuarios(), DB_CARGUE.getAuxiliaresEntrega(false), DB.getTipos(),
      ]);
      const auxMap  = {};
      usuarios.forEach(u => { auxMap[u.id] = u; });
      auxEntrega.forEach(a => { auxMap[a.id] = a; });
      const tipoMap = {}; tipos.forEach(t => { tipoMap[t.id] = t; });

      const rows = faltantes.map(f => ({
        'Cedula':           auxMap[f.auxiliar_id]?.cedula || '',
        'Auxiliar':         auxMap[f.auxiliar_id]?.nombre || f.auxiliar_id,
        'Tipo':             tipoMap[f.tipo_id]?.nombre    || f.tipo_id,
        'Cantidad':         f.cantidad,
        'Valor unitario':   f.valor_unitario,
        'Total':            f.valor_total,
        'Estado':           f.estado,
        'Quincena':         f.quincena || '',
      }));

      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Faltantes');
      XLSX.writeFile(wb, `faltantes_${new Date().toISOString().split('T')[0]}.xlsx`);
      UI.toast('Excel descargado', 'success');
    } catch (err) {
      UI.toast('Error al exportar: ' + err.message, 'error');
    }
  }

  return { render, exportarFaltantes };
})();
