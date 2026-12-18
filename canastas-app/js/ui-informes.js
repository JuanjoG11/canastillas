/**
 * ui-informes.js — Fase 7: Informes
 * Control de Canastillas TYM
 */

const UI_INFORMES = (() => {

  async function render() {
    // Re-bindear siempre al entrar a la sección
    document.querySelectorAll('.report-card').forEach(btn => {
      btn.replaceWith(btn.cloneNode(true)); // quita listeners viejos
    });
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
      if (tipo === 'kardex-bodega')      await _informeKardexBodega(bodyEl);
      if (tipo === 'inventario-total')   await _informeInventario(bodyEl);
      if (tipo === 'saldo-alpina')       await _informeSaldoAlpina(bodyEl);
      if (tipo === 'faltantes-auxiliar') await _informeFaltantes(bodyEl);
      if (tipo === 'kardex-cliente')     await _informeKardex(bodyEl);
      if (tipo === 'cumplimiento-dia')   await _informeCumplimiento(bodyEl);
      if (tipo === 'novedades-arrume')          await _informeNovedadesArrume(bodyEl);
      if (tipo === 'diferencias-cargue')        await _informeDiferenciasCargue(bodyEl);
      if (tipo === 'diferencias-mercaderista')  await _informeDiferenciasMercaderista(bodyEl);
    } catch (err) {
      bodyEl.innerHTML = `<p style="color:var(--danger);padding:1rem">${UI.escapeHtml(err.message)}</p>`;
    }
    UI.setLoading(false);
  }

  async function _informeInventario(el) {
    const [tipos, faltantes, despachosRuta, kardexAll, mulaAll] = await Promise.all([
      DB.getTipos(),
      DB_CARGUE.getFaltantes(),
      DB.api('GET', '/despachos?estado=eq.en_ruta&select=id'),
      DB.api('GET', '/kardex_cliente?select=tipo_id,cantidad'),
      DB_CARGUE.getMulaRegistros(),
    ]);

    const enRuta = {};
    if (despachosRuta && despachosRuta.length) {
      const ids = despachosRuta.map(d => encodeURIComponent(d.id)).join(',');
      const detRuta = await DB.api('GET', `/despacho_detalle?despacho_id=in.(${ids})&select=tipo_id,cantidad_final`);
      (detRuta || []).forEach(d => {
        enRuta[d.tipo_id] = (enRuta[d.tipo_id] || 0) + (d.cantidad_final || 0);
      });
    }

    const enClientes = {};
    (kardexAll || []).forEach(k => {
      enClientes[k.tipo_id] = (enClientes[k.tipo_id] || 0) + (k.cantidad || 0);
    });

    const saldoMula = {};
    (mulaAll || []).forEach(m => {
      const s = m.sentido === 'recibo' ? 1 : -1;
      saldoMula['grande']  = (saldoMula['grande']  || 0) + s * (m.grandes  || m.cantidad || 0);
      saldoMula['mediana'] = (saldoMula['mediana'] || 0) + s * (m.medianas || 0);
      saldoMula['pequena'] = (saldoMula['pequena'] || 0) + s * (m.pequenas || 0);
    });

    const cobrados = {};
    faltantes.filter(f => f.estado === 'descontado').forEach(f => {
      cobrados[f.tipo_id] = (cobrados[f.tipo_id] || 0) + f.cantidad;
    });
    const pendFalt = {};
    faltantes.filter(f => ['pendiente','aprobado','en_disputa'].includes(f.estado)).forEach(f => {
      pendFalt[f.tipo_id] = (pendFalt[f.tipo_id] || 0) + f.cantidad;
    });

    el.innerHTML = `<div class="card">
      <div class="card-title">Inventario total por tipo</div>
      <div class="table-wrapper"><table class="data-table">
        <thead><tr>
          <th>Tipo</th><th>Dueño</th>
          <th style="text-align:right">En ruta</th>
          <th style="text-align:right">En clientes</th>
          <th style="text-align:right">Saldo Alpina</th>
          <th style="text-align:right">Falt. pend.</th>
          <th style="text-align:right">Cobrados</th>
        </tr></thead>
        <tbody>${tipos.map(t => `<tr>
          <td><strong>${UI.escapeHtml(t.nombre)}</strong></td>
          <td>${UI.escapeHtml(t.dueno)}</td>
          <td style="text-align:right;font-weight:700">${enRuta[t.id] || 0}</td>
          <td style="text-align:right;font-weight:700">${enClientes[t.id] || 0}</td>
          <td style="text-align:right">${t.dueno === 'Alpina' ? (saldoMula[t.id] || 0) : '—'}</td>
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
      const parTipo = [
        ['grande',  r.grandes  || r.cantidad || 0],
        ['mediana', r.medianas || 0],
        ['pequena', r.pequenas || 0],
      ];
      parTipo.forEach(([tipoId, cant]) => {
        if (!saldo.hasOwnProperty(tipoId)) return;
        if (r.sentido === 'recibo') { saldo[tipoId] += cant; recibidas[tipoId] += cant; }
        else                        { saldo[tipoId] -= cant; devueltas[tipoId] += cant; }
      });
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
          <th>Fecha</th><th>Sentido</th><th>Factura</th>
          <th style="text-align:right">G / M / P</th><th>Conductor</th><th>Placa</th>
        </tr></thead>
        <tbody>${registros.map(r => `<tr>
          <td>${new Date(r.fecha_hora).toLocaleDateString('es-CO')}</td>
          <td><span class="badge ${r.sentido === 'recibo' ? 'badge-green' : 'badge-blue'}">${r.sentido === 'recibo' ? 'entrada' : 'salida'}</span></td>
          <td style="font-family:monospace;font-weight:700">${UI.escapeHtml(r.numero_factura || '—')}</td>
          <td style="text-align:right;font-weight:700">${r.grandes ?? (r.cantidad || 0)} / ${r.medianas || 0} / ${r.pequenas || 0}</td>
          <td>${UI.escapeHtml(r.conductor_nombre || '—')}</td>
          <td>${UI.escapeHtml(r.placa_mula || '—')}</td>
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

  async function _informeNovedadesArrume(el) {
    const [verifs, progs] = await Promise.all([
      DB.api('GET', '/verificaciones?tiene_novedad=eq.true&order=fecha_hora.desc&limit=100'),
      DB.api('GET', '/programacion_zona?select=id,zona,fecha_operacion&limit=500'),
    ]);
    const progMap = {};
    (progs || []).forEach(p => { progMap[p.id] = p; });

    el.innerHTML = `<div class="card">
      <div class="card-title">Novedades de arrume</div>
      ${!(verifs && verifs.length)
        ? '<p class="text-muted text-sm">Sin novedades registradas.</p>'
        : `<div class="table-wrapper"><table class="data-table" style="font-size:.82rem">
            <thead><tr><th>Fecha</th><th>Zona</th><th>Tipo novedad</th><th>Descripción</th></tr></thead>
            <tbody>${verifs.map(v => {
              const p = progMap[v.programacion_id] || {};
              return `<tr>
                <td>${new Date(v.fecha_hora).toLocaleDateString('es-CO')}</td>
                <td style="font-family:monospace;font-weight:700">${UI.escapeHtml(p.zona || '—')}</td>
                <td>${UI.escapeHtml(v.tipo_novedad || '—')}</td>
                <td>${UI.escapeHtml(v.descripcion_novedad || '—')}</td>
              </tr>`;
            }).join('')}</tbody>
          </table></div>`}
    </div>`;
  }

  async function _informeDiferenciasCargue(el) {
    const [detalles, tipos] = await Promise.all([
      DB.api('GET', '/despacho_detalle?order=id.desc&limit=200'),
      DB.getTipos(),
    ]);
    const tipoMap = {};
    tipos.forEach(t => { tipoMap[t.id] = t; });

    const conDif = (detalles || []).filter(d =>
      (d.cantidad_reduccion || 0) > 0 || (d.cantidad_bajas || 0) > 0 || (d.cantidad_neg_leche || 0) > 0
    );

    el.innerHTML = `<div class="card">
      <div class="card-title">Diferencias de cargue</div>
      ${!conDif.length
        ? '<p class="text-muted text-sm">Sin reducciones, bajas o negociaciones registradas.</p>'
        : `<div class="table-wrapper"><table class="data-table" style="font-size:.82rem">
            <thead><tr>
              <th>Zona</th><th>Tipo</th>
              <th style="text-align:right">Reducción</th>
              <th style="text-align:right">Bajas</th>
              <th style="text-align:right">Neg. leche</th>
              <th>Documento</th>
            </tr></thead>
            <tbody>${conDif.map(d => `<tr>
              <td style="font-family:monospace;font-weight:700">${UI.escapeHtml(d.zona)}</td>
              <td>${UI.escapeHtml(tipoMap[d.tipo_id]?.nombre || d.tipo_id)}</td>
              <td style="text-align:right">${d.cantidad_reduccion || 0}</td>
              <td style="text-align:right">${d.cantidad_bajas || 0}</td>
              <td style="text-align:right">${d.cantidad_neg_leche || 0}</td>
              <td>${UI.escapeHtml(d.documento_soporte || '—')}</td>
            </tr>`).join('')}</tbody>
          </table></div>`}
    </div>`;
  }

  async function _informeDiferenciasMercaderista(el) {
    const [verifs, comps, despachos, auxEntrega, clientes, tipos, valores] = await Promise.all([
      DB.api('GET', '/verificaciones_mercaderista?diferencia=neq.0&order=fecha_operacion.desc,created_at.desc&limit=200'),
      DB.api('GET', '/comprobantes_calle?tipo_movimiento=eq.prestamo&order=fecha_hora.desc&limit=500'),
      DB.api('GET', '/despachos?order=created_at.desc&limit=200'),
      DB_CARGUE.getAuxiliaresEntrega(false),
      DB_CARGUE.getClientes(false),
      DB.getTipos(),
      DB.getValoresVigentes(),
    ]);

    const auxMap     = {}; (auxEntrega || []).forEach(a => { auxMap[a.id] = a.nombre; });
    const cliMap     = {}; (clientes || []).forEach(c => { cliMap[c.id] = c.nombre; });
    const tipoMap    = {}; (tipos || []).forEach(t => { tipoMap[t.id] = t.nombre; });
    const valorMap   = {}; (valores || []).forEach(v => { valorMap[v.tipo_id] = v.valor; });
    const despAuxMap = {}; (despachos || []).forEach(d => { despAuxMap[d.id] = auxMap[d.aux_entrega_1_id] || '—'; });

    // Cruzar (fecha + cliente + tipo) -> auxiliar responsable en comprobantes_calle
    const compAuxMap = {};
    (comps || []).forEach(c => {
      const f = String(c.fecha_hora || '').split('T')[0];
      const key = `${f}|${c.cliente_id}|${c.tipo_id}`;
      if (!compAuxMap[key] && c.despacho_id) {
        compAuxMap[key] = despAuxMap[c.despacho_id] || '—';
      }
    });

    el.innerHTML = `<div class="card">
      <div class="card-title">Diferencias Mercaderista vs. Auxiliar</div>
      ${!(verifs || []).length
        ? '<p class="text-muted text-sm">Sin diferencias reportadas por mercaderistas.</p>'
        : `<div class="table-wrapper"><table class="data-table" style="font-size:.82rem">
            <thead><tr>
              <th>Fecha</th><th>Cliente</th><th>Auxiliar responsable</th><th>Tipo</th>
              <th style="text-align:right">Aux.</th><th style="text-align:right">Punto</th>
              <th style="text-align:right">Dif.</th><th style="text-align:right">Valor</th>
              <th>Mercaderista</th><th>Observación</th>
            </tr></thead>
            <tbody>${verifs.map(v => {
              const key = `${v.fecha_operacion}|${v.cliente_id}|${v.tipo_id}`;
              const auxNombre = compAuxMap[key] || 'Sin cruce';
              const dif = v.diferencia || 0;
              const falt = dif < 0 ? Math.abs(dif) : 0;
              const val = falt * (valorMap[v.tipo_id] || 0);
              return `<tr>
                <td>${UI.escapeHtml(v.fecha_operacion)}</td>
                <td style="font-weight:700">${UI.escapeHtml(cliMap[v.cliente_id] || '—')}</td>
                <td style="font-weight:700;color:var(--danger)">${UI.escapeHtml(auxNombre)}</td>
                <td>${UI.escapeHtml(tipoMap[v.tipo_id] || v.tipo_id)}</td>
                <td style="text-align:right">${v.cantidad_aux}</td>
                <td style="text-align:right">${v.cantidad_punto}</td>
                <td style="text-align:right;font-weight:800;color:${dif < 0 ? 'var(--danger)' : 'var(--warning)'}">${dif > 0 ? '+' : ''}${dif}</td>
                <td style="text-align:right;font-weight:700">${val > 0 ? '$' + val.toLocaleString('es-CO') : '—'}</td>
                <td>${UI.escapeHtml(v.mercaderista_nombre || '—')}</td>
                <td>${UI.escapeHtml(v.observacion || '—')}</td>
              </tr>`;
            }).join('')}</tbody>
          </table></div>`}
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

  let _kbDesde = '2026-12-16';
  let _kbHasta = null;
  let _kbExportData = null;

  async function _informeKardexBodega(el, desdeArg, hastaArg) {
    const hoy = UI.hoyLocal();
    if (desdeArg) _kbDesde = desdeArg;
    if (hastaArg) _kbHasta = hastaArg;
    if (!_kbHasta) _kbHasta = hoy;

    const desde = _kbDesde;
    const hasta = _kbHasta;
    const corteFalt = new Date('2026-12-16T00:00:00-05:00');

    const [invBodega, tipos, despachos, cuadresAll, kardexAll, clientes, faltantesRaw, usuarios, auxEntrega, mulaAll] = await Promise.all([
      DB_CARGUE.getInventarioBodega(),
      DB.getTipos(),
      DB.api('GET', `/despachos?select=id,fecha_operacion,vehiculo_placa,estado,aux_entrega_1_id&fecha_operacion=gte.${desde}&fecha_operacion=lte.${hasta}&order=fecha_operacion.desc&limit=500`).catch(() => []),
      DB.api('GET', '/cuadres?select=id,despacho_id,fecha_hora&order=fecha_hora.desc&limit=500').catch(() => []),
      DB.api('GET', '/kardex_cliente?select=cliente_id,tipo_id,tipo_movimiento,cantidad,fecha_hora').catch(() => []),
      DB_CARGUE.getClientes(false),
      DB_CARGUE.getFaltantes(),
      DB.getUsuarios(),
      DB_CARGUE.getAuxiliaresEntrega(false),
      DB_CARGUE.getMulaRegistros(),
    ]);

    const despList = (despachos || []).filter(d => d.estado !== 'anulado');
    const despIds  = despList.map(d => d.id);
    const cuadresDeDesp = (cuadresAll || []).filter(c => despIds.includes(c.despacho_id));
    const cuadreIds = cuadresDeDesp.map(c => c.id);

    const [despDet, cuadreDet] = await Promise.all([
      despIds.length
        ? DB.api('GET', `/despacho_detalle?despacho_id=in.(${despIds.map(encodeURIComponent).join(',')})&select=despacho_id,tipo_id,cantidad_final`).catch(() => [])
        : Promise.resolve([]),
      cuadreIds.length
        ? DB.api('GET', `/cuadre_detalle?cuadre_id=in.(${cuadreIds.map(encodeURIComponent).join(',')})&select=cuadre_id,tipo_id,regreso_bueno,danadas,recuperadas,faltante`).catch(() => [])
        : Promise.resolve([]),
    ]);

    const despEstadoMap = {};
    despList.forEach(d => { despEstadoMap[d.id] = d.estado; });

    const salioRuta = {}, enRuta = {}, retornoBueno = {}, retornoDanado = {}, recupCalle = {};
    (despDet || []).forEach(d => {
      salioRuta[d.tipo_id] = (salioRuta[d.tipo_id] || 0) + (d.cantidad_final || 0);
      if (despEstadoMap[d.despacho_id] === 'en_ruta') {
        enRuta[d.tipo_id] = (enRuta[d.tipo_id] || 0) + (d.cantidad_final || 0);
      }
    });
    (cuadreDet || []).forEach(c => {
      retornoBueno[c.tipo_id]  = (retornoBueno[c.tipo_id]  || 0) + (c.regreso_bueno || 0);
      retornoDanado[c.tipo_id] = (retornoDanado[c.tipo_id] || 0) + (c.danadas || 0);
      recupCalle[c.tipo_id]    = (recupCalle[c.tipo_id]    || 0) + (c.recuperadas || 0);
    });

    // Mula en rango
    const mulaEnt = {}, mulaSal = {};
    (mulaAll || []).forEach(m => {
      const f = m.fecha_hora ? m.fecha_hora.slice(0, 10) : '';
      if (f && (f < desde || f > hasta)) return;
      const tgt = m.sentido === 'recibo' ? mulaEnt : mulaSal;
      tgt['grande']  = (tgt['grande']  || 0) + (m.grandes  || 0);
      tgt['mediana'] = (tgt['mediana'] || 0) + (m.medianas || 0);
      tgt['pequena'] = (tgt['pequena'] || 0) + (m.pequenas || 0);
    });

    // En préstamo (kardex_cliente)
    const cliMap = {};
    clientes.forEach(c => { cliMap[c.id] = c; });
    const prestamoPorTipo = {};
    const prestamoPorCliTipo = {};
    (kardexAll || []).forEach(k => {
      const delta = k.cantidad || 0;
      prestamoPorTipo[k.tipo_id] = (prestamoPorTipo[k.tipo_id] || 0) + delta;
      const key = `${k.cliente_id}|${k.tipo_id}`;
      if (!prestamoPorCliTipo[key]) {
        prestamoPorCliTipo[key] = { cliente_id: k.cliente_id, tipo_id: k.tipo_id, saldo: 0 };
      }
      prestamoPorCliTipo[key].saldo += delta;
    });
    const prestamosActivos = Object.values(prestamoPorCliTipo)
      .filter(p => p.saldo > 0)
      .sort((a, b) => b.saldo - a.saldo);

    // Faltantes desde corte
    const auxMap = {};
    usuarios.forEach(u => { auxMap[u.id] = u; });
    auxEntrega.forEach(a => { auxMap[a.id] = a; });
    const tipoMap = {};
    tipos.forEach(t => { tipoMap[t.id] = t; });

    const faltantes = (faltantesRaw || []).filter(f => !f.created_at || new Date(f.created_at) >= corteFalt);
    const pendPorTipo = {}, cobrPorTipo = {};
    const pendientesLista = [];
    faltantes.forEach(f => {
      if (['pendiente', 'en_disputa', 'aprobado'].includes(f.estado)) {
        pendPorTipo[f.tipo_id] = (pendPorTipo[f.tipo_id] || 0) + (f.cantidad || 0);
        pendientesLista.push(f);
      } else if (f.estado === 'descontado') {
        cobrPorTipo[f.tipo_id] = (cobrPorTipo[f.tipo_id] || 0) + (f.cantidad || 0);
      }
    });

    const resumenRows = tipos.map(t => ({
      Tipo: t.nombre,
      'Mula Entradas': mulaEnt[t.id] || 0,
      'Mula Salidas':  mulaSal[t.id] || 0,
      'Salio a Ruta':  salioRuta[t.id] || 0,
      'Retorno Bueno': retornoBueno[t.id] || 0,
      'Retorno Danado': retornoDanado[t.id] || 0,
      'En Ruta':       enRuta[t.id] || 0,
      'En Prestamo':   prestamoPorTipo[t.id] || 0,
      'Pend. Cobrar':  pendPorTipo[t.id] || 0,
      'Ya Cobrado':    cobrPorTipo[t.id] || 0,
    }));

    _kbExportData = {
      resumen: resumenRows,
      prestamos: prestamosActivos.map(p => ({
        Codigo: cliMap[p.cliente_id]?.codigo || '',
        Cliente: cliMap[p.cliente_id]?.nombre || p.cliente_id,
        Zona: cliMap[p.cliente_id]?.zona || '',
        Tipo: tipoMap[p.tipo_id]?.nombre || p.tipo_id,
        Saldo: p.saldo,
      })),
      porCobrar: pendientesLista.map(f => ({
        Fecha: f.created_at ? new Date(f.created_at).toLocaleDateString('es-CO') : '',
        Cedula: auxMap[f.auxiliar_id]?.cedula || '',
        Auxiliar: auxMap[f.auxiliar_id]?.nombre || f.auxiliar_id,
        Tipo: tipoMap[f.tipo_id]?.nombre || f.tipo_id,
        Cantidad: f.cantidad,
        Valor: f.valor_total,
        Estado: f.estado,
        Quincena: f.quincena || '',
      })),
    };

    const totalPrestamo = Object.values(prestamoPorTipo).reduce((s, v) => s + Math.max(0, v), 0);
    const totalPorCobrar = pendientesLista.reduce((s, f) => s + (f.valor_total || 0), 0);
    const cantPorCobrar  = pendientesLista.reduce((s, f) => s + (f.cantidad || 0), 0);

    el.innerHTML = `
      <div class="card" style="margin-bottom:1rem">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:.5rem;margin-bottom:1rem">
          <div class="card-title" style="margin:0">📊 Kardex de Bodega — Gestión Humana</div>
          <div style="display:flex;gap:.5rem;flex-wrap:wrap;align-items:center">
            <input id="kb-desde" type="date" class="form-control" value="${desde}" style="width:auto" />
            <span class="text-muted text-sm">a</span>
            <input id="kb-hasta" type="date" class="form-control" value="${hasta}" style="width:auto" />
            <button id="kb-filtrar" class="btn btn-secondary btn-sm">Filtrar</button>
            <button class="btn btn-primary btn-sm" onclick="UI_INFORMES.exportarKardexBodega()">Exportar Excel</button>
          </div>
        </div>

        <div style="font-weight:800;font-size:.85rem;color:var(--gray-700);margin-bottom:.5rem">📦 Inventario actual en bodega</div>
        <div class="kpi-row" style="margin-bottom:1rem">
          <div class="kpi-card" style="border-left-color:#2563eb">
            <div class="kpi-label">Grandes</div>
            <div class="kpi-value">${(invBodega.grandes || 0).toLocaleString()}</div>
          </div>
          <div class="kpi-card" style="border-left-color:#7c3aed">
            <div class="kpi-label">Medianas</div>
            <div class="kpi-value">${(invBodega.medianas || 0).toLocaleString()}</div>
          </div>
          <div class="kpi-card" style="border-left-color:#059669">
            <div class="kpi-label">Pequeñas</div>
            <div class="kpi-value">${(invBodega.pequenas || 0).toLocaleString()}</div>
          </div>
          <div class="kpi-card" style="border-left-color:#D97706">
            <div class="kpi-label">Estibas</div>
            <div class="kpi-value">${(invBodega.estibas || 0).toLocaleString()}</div>
          </div>
        </div>

        <div class="kpi-row" style="margin-bottom:1rem">
          <div class="kpi-card" style="border-left-color:var(--info)">
            <div class="kpi-label">En préstamo (clientes)</div>
            <div class="kpi-value">${totalPrestamo.toLocaleString()}</div>
            <div class="kpi-sub">${prestamosActivos.length} saldo(s) activos</div>
          </div>
          <div class="kpi-card" style="border-left-color:var(--warning)">
            <div class="kpi-label">Pendientes por cobrar</div>
            <div class="kpi-value" style="color:var(--danger)">$${totalPorCobrar.toLocaleString('es-CO')}</div>
            <div class="kpi-sub">${cantPorCobrar} canastilla(s)</div>
          </div>
        </div>

        <div style="font-weight:800;font-size:.85rem;color:var(--gray-700);margin-bottom:.5rem">🔄 Movimientos y ubicación por tipo (${desde} a ${hasta})</div>
        <div class="table-wrapper" style="margin-bottom:1.25rem">
          <table class="data-table" style="font-size:.78rem;table-layout:auto">
            <thead><tr>
              <th>Tipo</th>
              <th style="text-align:right">Mula Ent.</th>
              <th style="text-align:right">Mula Sal.</th>
              <th style="text-align:right">Salió ruta</th>
              <th style="text-align:right">Retornó bueno</th>
              <th style="text-align:right">Dañadas</th>
              <th style="text-align:right">En ruta</th>
              <th style="text-align:right">Préstamo</th>
              <th style="text-align:right">Por cobrar</th>
              <th style="text-align:right">Cobradas</th>
            </tr></thead>
            <tbody>
              ${tipos.map(t => `<tr>
                <td><strong>${UI.escapeHtml(t.nombre)}</strong></td>
                <td style="text-align:right">${mulaEnt[t.id] || 0}</td>
                <td style="text-align:right">${mulaSal[t.id] || 0}</td>
                <td style="text-align:right;font-weight:700">${salioRuta[t.id] || 0}</td>
                <td style="text-align:right;color:var(--success);font-weight:700">${retornoBueno[t.id] || 0}</td>
                <td style="text-align:right">${retornoDanado[t.id] || 0}</td>
                <td style="text-align:right;color:var(--info);font-weight:700">${enRuta[t.id] || 0}</td>
                <td style="text-align:right;font-weight:700">${prestamoPorTipo[t.id] || 0}</td>
                <td style="text-align:right;color:var(--warning);font-weight:700">${pendPorTipo[t.id] || 0}</td>
                <td style="text-align:right;color:var(--danger)">${cobrPorTipo[t.id] || 0}</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>

        <div style="font-weight:800;font-size:.85rem;color:var(--gray-700);margin-bottom:.5rem">🏢 En préstamo a clientes (${prestamosActivos.length})</div>
        ${!prestamosActivos.length
          ? `<p class="text-muted text-sm" style="margin-bottom:1.25rem">Sin canastillas en préstamo en clientes.</p>`
          : `<div class="table-wrapper" style="max-height:260px;overflow-y:auto;margin-bottom:1.25rem">
              <table class="data-table" style="font-size:.78rem;table-layout:auto">
                <thead><tr>
                  <th>Código</th><th>Cliente</th><th>Zona</th><th>Tipo</th><th style="text-align:right">En préstamo</th>
                </tr></thead>
                <tbody>
                  ${prestamosActivos.slice(0, 100).map(p => `<tr>
                    <td style="font-family:monospace">${UI.escapeHtml(cliMap[p.cliente_id]?.codigo || '—')}</td>
                    <td><strong>${UI.escapeHtml(cliMap[p.cliente_id]?.nombre || p.cliente_id)}</strong></td>
                    <td>${UI.escapeHtml(cliMap[p.cliente_id]?.zona || '—')}</td>
                    <td>${UI.escapeHtml(tipoMap[p.tipo_id]?.nombre || p.tipo_id)}</td>
                    <td style="text-align:right;font-weight:800;color:var(--warning)">${p.saldo}</td>
                  </tr>`).join('')}
                </tbody>
              </table>
            </div>`}

        <div style="font-weight:800;font-size:.85rem;color:var(--gray-700);margin-bottom:.5rem">💰 Pendientes por cobrar a auxiliares (${pendientesLista.length})</div>
        ${!pendientesLista.length
          ? `<p class="text-muted text-sm">Sin faltantes pendientes por cobrar.</p>`
          : `<div class="table-wrapper" style="max-height:260px;overflow-y:auto">
              <table class="data-table" style="font-size:.78rem;table-layout:auto">
                <thead><tr>
                  <th>Fecha</th><th>Auxiliar</th><th>Tipo</th><th style="text-align:right">Cant.</th><th style="text-align:right">Valor</th><th>Estado</th>
                </tr></thead>
                <tbody>
                  ${pendientesLista.map(f => `<tr>
                    <td>${f.created_at ? new Date(f.created_at).toLocaleDateString('es-CO') : '—'}</td>
                    <td><strong>${UI.escapeHtml(auxMap[f.auxiliar_id]?.nombre || f.auxiliar_id)}</strong></td>
                    <td>${UI.escapeHtml(tipoMap[f.tipo_id]?.nombre || f.tipo_id)}</td>
                    <td style="text-align:right;font-weight:700">${f.cantidad}</td>
                    <td style="text-align:right;color:var(--danger);font-weight:700">$${Number(f.valor_total || 0).toLocaleString('es-CO')}</td>
                    <td>${UI.escapeHtml(f.estado)}</td>
                  </tr>`).join('')}
                </tbody>
              </table>
            </div>`}
      </div>`;

    document.getElementById('kb-filtrar')?.addEventListener('click', async () => {
      const d = document.getElementById('kb-desde')?.value || _kbDesde;
      const h = document.getElementById('kb-hasta')?.value || _kbHasta;
      UI.setLoading(true);
      try { await _informeKardexBodega(el, d, h); } catch (err) { UI.toast(err.message, 'error'); }
      UI.setLoading(false);
    });
  }

  function exportarKardexBodega() {
    if (!_kbExportData) { UI.toast('Genera primero el Kardex de bodega', 'info'); return; }
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(_kbExportData.resumen), 'Resumen_Kardex');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(_kbExportData.prestamos), 'En_Prestamo_Clientes');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(_kbExportData.porCobrar), 'Pendientes_Cobrar');
    XLSX.writeFile(wb, `kardex_bodega_${UI.hoyLocal()}.xlsx`);
    UI.toast('Excel descargado', 'success');
  }

  return { render, exportarFaltantes, exportarKardexBodega };
})();
