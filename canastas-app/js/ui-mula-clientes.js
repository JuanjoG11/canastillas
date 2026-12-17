/**
 * ui-mula-clientes.js — Mula Alpina (Caliche) + Clientes + Kardex
 * Control de Canastillas TYM
 */

const UI_MULA = (() => {

  async function render() {
    const bodyEl = document.getElementById('mula-lista');
    if (!bodyEl) return;

    const puedeRegistrar = AUTH.tieneAlgunRol('lider_descargue','administrador','jefe_logistico');
    const btnMula = document.getElementById('btn-nueva-mula');
    if (btnMula) {
      btnMula.classList.toggle('hidden', !puedeRegistrar);
      if (!btnMula._bound) {
        btnMula._bound = true;
        btnMula.addEventListener('click', () => abrirFormulario('recibo'));
      }
    }

    UI.setLoading(true);
    try {
      const [registros, inv] = await Promise.all([
        DB_CARGUE.getMulaRegistros(),
        DB_CARGUE.getInventarioBodega(),
      ]);

      // Totales por sentido
      let tGrandesEnt = 0, tMedianasEnt = 0, tPequenasEnt = 0, tEstibasEnt = 0;
      let tGrandesSal = 0, tMedianasSal = 0, tPequenasSal = 0, tEstibasSal = 0;
      registros.forEach(r => {
        if (r.sentido === 'recibo') {
          tGrandesEnt += r.grandes || 0;
          tMedianasEnt += r.medianas || 0;
          tPequenasEnt += r.pequenas || 0;
          tEstibasEnt += r.estibas || 0;
        } else {
          tGrandesSal += r.grandes || 0;
          tMedianasSal += r.medianas || 0;
          tPequenasSal += r.pequenas || 0;
          tEstibasSal += r.estibas || 0;
        }
      });

      let html = '';

      if (puedeRegistrar) {
        html += `
          <div style="display:flex;gap:.75rem;margin-bottom:1.25rem;flex-wrap:wrap">
            <button class="btn btn-primary"   onclick="UI_MULA.abrirFormulario('recibo')">📥 Entrada de mula</button>
            <button class="btn btn-secondary" onclick="UI_MULA.abrirFormulario('despacho')">📤 Salida por mula</button>
          </div>`;
      }

      // KPIs inventario bodega
      html += `
        <div style="margin-bottom:1.25rem">
          <div style="font-weight:800;font-size:.9rem;color:var(--gray-700);margin-bottom:.6rem">📦 Inventario actual en bodega</div>
          <div class="kpi-row">
            <div class="kpi-card" style="border-left-color:#2563eb">
              <div class="kpi-label">Grandes</div>
              <div class="kpi-value">${(inv.grandes||0).toLocaleString()}</div>
            </div>
            <div class="kpi-card" style="border-left-color:#7c3aed">
              <div class="kpi-label">Medianas</div>
              <div class="kpi-value">${(inv.medianas||0).toLocaleString()}</div>
            </div>
            <div class="kpi-card" style="border-left-color:#059669">
              <div class="kpi-label">Pequeñas</div>
              <div class="kpi-value">${(inv.pequenas||0).toLocaleString()}</div>
            </div>
            <div class="kpi-card" style="border-left-color:#D97706">
              <div class="kpi-label">Estibas</div>
              <div class="kpi-value">${(inv.estibas||0).toLocaleString()}</div>
            </div>
          </div>
        </div>

        <div style="margin-bottom:1.25rem">
          <div style="font-weight:800;font-size:.9rem;color:var(--gray-700);margin-bottom:.6rem">🏭 Movimientos mula (acumulado)</div>
          <div class="kpi-row">
            <div class="kpi-card" style="border-left-color:var(--success)">
              <div class="kpi-label">Entradas grandes</div>
              <div class="kpi-value">${tGrandesEnt.toLocaleString()}</div>
            </div>
            <div class="kpi-card" style="border-left-color:var(--success)">
              <div class="kpi-label">Entradas medianas</div>
              <div class="kpi-value">${tMedianasEnt.toLocaleString()}</div>
            </div>
            <div class="kpi-card" style="border-left-color:var(--success)">
              <div class="kpi-label">Entradas pequeñas</div>
              <div class="kpi-value">${tPequenasEnt.toLocaleString()}</div>
            </div>
            <div class="kpi-card" style="border-left-color:var(--success)">
              <div class="kpi-label">Entradas estibas</div>
              <div class="kpi-value">${tEstibasEnt.toLocaleString()}</div>
            </div>
          </div>
          <div class="kpi-row" style="margin-top:.5rem">
            <div class="kpi-card" style="border-left-color:var(--danger)">
              <div class="kpi-label">Salidas grandes</div>
              <div class="kpi-value">${tGrandesSal.toLocaleString()}</div>
            </div>
            <div class="kpi-card" style="border-left-color:var(--danger)">
              <div class="kpi-label">Salidas medianas</div>
              <div class="kpi-value">${tMedianasSal.toLocaleString()}</div>
            </div>
            <div class="kpi-card" style="border-left-color:var(--danger)">
              <div class="kpi-label">Salidas pequeñas</div>
              <div class="kpi-value">${tPequenasSal.toLocaleString()}</div>
            </div>
            <div class="kpi-card" style="border-left-color:var(--danger)">
              <div class="kpi-label">Salidas estibas</div>
              <div class="kpi-value">${tEstibasSal.toLocaleString()}</div>
            </div>
          </div>
        </div>`;

      if (!registros.length) {
        html += `<div class="empty-state"><div class="empty-icon">🏭</div><div class="empty-title">Sin registros de mula</div></div>`;
      } else {
        html += `
          <div style="font-weight:800;font-size:.9rem;color:var(--gray-700);margin-bottom:.6rem">📋 Historial de movimientos</div>
          <div class="table-wrapper">
            <table class="data-table" style="font-size:.82rem">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Tipo</th>
                  <th>Factura</th>
                  <th style="text-align:right">Grandes</th>
                  <th style="text-align:right">Medianas</th>
                  <th style="text-align:right">Pequeñas</th>
                  <th style="text-align:right">Estibas</th>
                  <th>Placa</th>
                  <th>Soporte</th>
                </tr>
              </thead>
              <tbody>
                ${registros.map(r => `
                  <tr>
                    <td>${new Date(r.fecha_hora).toLocaleDateString('es-CO')}</td>
                    <td><span class="badge ${r.sentido === 'recibo' ? 'badge-green' : 'badge-red'}">${r.sentido === 'recibo' ? '📥 Entrada' : '📤 Salida'}</span></td>
                    <td style="font-family:monospace;font-weight:700">${UI.escapeHtml(r.numero_factura || '—')}</td>
                    <td style="text-align:right;font-weight:700">${r.grandes || 0}</td>
                    <td style="text-align:right;font-weight:700">${r.medianas || 0}</td>
                    <td style="text-align:right;font-weight:700">${r.pequenas || 0}</td>
                    <td style="text-align:right;font-weight:700">${r.estibas || 0}</td>
                    <td style="font-family:monospace">${UI.escapeHtml(r.placa_mula || '—')}</td>
                    <td style="text-align:center">
                      <button class="btn-icon" onclick="UI_MULA.verSoporte('${r.id}')" title="Ver soporte">🖼️</button>
                    </td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>`;
      }

      bodyEl.innerHTML = html;
    } catch (err) {
      bodyEl.innerHTML = `<div class="empty-state"><div class="empty-icon">⚠️</div><div>${UI.escapeHtml(err.message)}</div></div>`;
    }
    UI.setLoading(false);
  }

  async function abrirFormulario(sentido) {
    const esEntrada = sentido === 'recibo';
    const titulo    = esEntrada ? '📥 Entrada de canastillas — Mula' : '📤 Salida de canastillas — Mula';
    let inv = null;
    if (!esEntrada) { try { inv = await DB_CARGUE.getInventarioBodega(); } catch {} }

    UI.openDrawer(titulo, () => `
      <form id="form-mula" novalidate>

        ${!esEntrada && inv ? `
        <div class="alert-banner alert-info" style="margin-bottom:1rem">
          Disponible en bodega:
          <strong>${inv.grandes || 0}</strong> grandes ·
          <strong>${inv.medianas || 0}</strong> medianas ·
          <strong>${inv.pequenas || 0}</strong> pequeñas ·
          <strong>${inv.estibas || 0}</strong> estibas
        </div>` : ''}

        <div class="form-group">
          <label>Número de factura <span style="color:var(--danger)">*</span></label>
          <input id="m-factura" class="form-control form-control-lg" type="text"
            placeholder="ej. FV-001234" autocapitalize="characters" required />
        </div>

        <div style="background:var(--gray-50);border:1px solid var(--border);border-radius:var(--radius-sm);padding:.75rem;margin-bottom:1rem">
          <div style="font-size:.8rem;font-weight:800;color:var(--gray-700);margin-bottom:.6rem">
            Cantidad por tipo de canastilla y estibas
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:.5rem">
            <div>
              <label style="font-size:.75rem;font-weight:700;display:block;margin-bottom:.2rem">Grandes</label>
              <input id="m-grandes" class="form-control" type="number" min="0" value="0"
                style="text-align:center;font-size:1.1rem;font-weight:700" />
            </div>
            <div>
              <label style="font-size:.75rem;font-weight:700;display:block;margin-bottom:.2rem">Medianas</label>
              <input id="m-medianas" class="form-control" type="number" min="0" value="0"
                style="text-align:center;font-size:1.1rem;font-weight:700" />
            </div>
            <div>
              <label style="font-size:.75rem;font-weight:700;display:block;margin-bottom:.2rem">Pequeñas</label>
              <input id="m-pequenas" class="form-control" type="number" min="0" value="0"
                style="text-align:center;font-size:1.1rem;font-weight:700" />
            </div>
            <div>
              <label style="font-size:.75rem;font-weight:700;display:block;margin-bottom:.2rem">Estibas</label>
              <input id="m-estibas" class="form-control" type="number" min="0" value="0"
                style="text-align:center;font-size:1.1rem;font-weight:700" />
            </div>
          </div>
          <div style="margin-top:.5rem;font-size:.8rem;color:var(--gray-500)">
            Total: <strong id="m-total-label">0</strong> canastillas · <strong id="m-estibas-label">0</strong> estibas
          </div>
        </div>

        <div class="form-group">
          <label>Placa de la mula</label>
          <input id="m-placa" class="form-control" type="text"
            placeholder="ej. SXF257" autocapitalize="characters" />
        </div>

        <div class="form-group">
          <label>Conductor</label>
          <input id="m-conductor" class="form-control" type="text"
            placeholder="Nombre del conductor" autocapitalize="words" />
        </div>

        <div class="form-group">
          <label>Foto del soporte / manifiesto <span style="color:var(--danger)">*</span></label>
          <input id="m-soporte" class="form-control" type="file"
            accept="image/*" capture="environment" required />
          <small class="text-muted">${esEntrada ? 'Fotografía del manifiesto que entrega el mulero' : 'Fotografía del manifiesto de salida'}</small>
        </div>

        <button type="submit" class="btn btn-primary btn-block" style="margin-top:1.25rem">
          ${esEntrada ? '✅ Registrar entrada' : '✅ Registrar salida'}
        </button>
      </form>`,
    async () => {
      const factura   = document.getElementById('m-factura')?.value.trim().toUpperCase();
      const grandes   = parseInt(document.getElementById('m-grandes')?.value  || '0', 10) || 0;
      const medianas  = parseInt(document.getElementById('m-medianas')?.value || '0', 10) || 0;
      const pequenas  = parseInt(document.getElementById('m-pequenas')?.value || '0', 10) || 0;
      const estibas   = parseInt(document.getElementById('m-estibas')?.value  || '0', 10) || 0;
      const placa     = document.getElementById('m-placa')?.value.trim().toUpperCase() || null;
      const conductor = document.getElementById('m-conductor')?.value.trim().toUpperCase() || null;
      const soporteFile = document.getElementById('m-soporte')?.files?.[0] || null;

      if (!factura) { UI.toast('El número de factura es obligatorio', 'error'); return; }
      if (grandes + medianas + pequenas + estibas === 0) { UI.toast('Ingresa al menos una canastilla o estiba', 'error'); return; }
      if (!soporteFile) { UI.toast('La foto del soporte es obligatoria', 'error'); return; }

      const fotoSoporte = soporteFile ? await _comprimirImagen(soporteFile) : null;

      UI.setLoading(true);
      try {
        await DB_CARGUE.registrarMula({
          sentido,
          numero_factura:  factura,
          grandes,
          medianas,
          pequenas,
          estibas,
          conductor_nombre:    conductor,
          conductor_cedula:    null,
          placa_mula:          placa,
          foto_soporte:        fotoSoporte,
          foto_formato_url:    fotoSoporte,
          firma_lider_url:     null,
          firma_conductor_url: null,
        });
        UI.toast(`${esEntrada ? 'Entrada' : 'Salida'} registrada — Factura ${factura}`, 'success');
        UI.closeDrawer();
        await render();
      } catch (err) {
        UI.toast('Error: ' + err.message, 'error');
      }
      UI.setLoading(false);
    });

    // Listener total en tiempo real
    setTimeout(() => {
      ['m-grandes','m-medianas','m-pequenas','m-estibas'].forEach(id => {
        document.getElementById(id)?.addEventListener('input', () => {
          const g = parseInt(document.getElementById('m-grandes')?.value  || '0', 10) || 0;
          const m = parseInt(document.getElementById('m-medianas')?.value || '0', 10) || 0;
          const p = parseInt(document.getElementById('m-pequenas')?.value || '0', 10) || 0;
          const e = parseInt(document.getElementById('m-estibas')?.value  || '0', 10) || 0;
          const lbl = document.getElementById('m-total-label');
          const lblE = document.getElementById('m-estibas-label');
          if (lbl)  lbl.textContent  = (g + m + p).toLocaleString();
          if (lblE) lblE.textContent = e.toLocaleString();
        });
      });
    }, 100);
  }

  async function verSoporte(registroId) {
    UI.setLoading(true);
    try {
      const data = await DB.api('GET', `/mula_alpina?id=eq.${encodeURIComponent(registroId)}`);
      const r = data && data[0];
      if (!r?.foto_soporte) { UI.toast('Sin soporte fotográfico', 'info'); UI.setLoading(false); return; }
      UI.openDrawer('Soporte / Manifiesto', () => `
        <div style="text-align:center">
          <div style="font-size:.85rem;color:var(--gray-600);margin-bottom:.75rem">
            Factura: <strong>${UI.escapeHtml(r.numero_factura || '—')}</strong> ·
            ${new Date(r.fecha_hora).toLocaleDateString('es-CO')}
          </div>
          <img src="${r.foto_soporte}" style="max-width:100%;border-radius:var(--radius-sm);border:1px solid var(--border)" />
        </div>`);
    } catch (err) {
      UI.toast('Error: ' + err.message, 'error');
    }
    UI.setLoading(false);
  }

  function _comprimirImagen(file, maxWidth = 1200) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = ev => {
        const img = new Image();
        img.onload = () => {
          const scale = Math.min(1, maxWidth / img.width);
          const canvas = document.createElement('canvas');
          canvas.width  = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.75));
        };
        img.onerror = () => resolve(null);
        img.src = ev.target.result;
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    });
  }

  return { render, abrirFormulario, verSoporte };
})();

// ═══════════════════════════════════════════════════════════════════════════
// CLIENTES Y KARDEX
// ═══════════════════════════════════════════════════════════════════════════

const UI_CLIENTES = (() => {

  function _bindToolbar() {
    const searchEl = document.getElementById('search-clientes-input');
    if (searchEl && !searchEl._bound) {
      searchEl._bound = true;
      searchEl.addEventListener('input', () => render());
    }
    const btnNuevo = document.getElementById('btn-nuevo-cliente');
    if (btnNuevo && !btnNuevo._bound) {
      btnNuevo._bound = true;
      btnNuevo.addEventListener('click', () => editarCliente(null));
    }
    const btnImp = document.getElementById('btn-importar-clientes');
    if (btnImp && !btnImp._bound) {
      btnImp._bound = true;
      btnImp.addEventListener('click', () => abrirImportarClientes());
    }
  }

  async function render() {
    const bodyEl = document.getElementById('clientes-lista');
    if (!bodyEl) return;

    _bindToolbar();

    UI.setLoading(true);
    try {
      const clientes = await DB_CARGUE.getClientes();
      const puedeEditar = AUTH.tieneAlgunRol('lider_comercial','administrador','jefe_logistico');
      const busq = document.getElementById('search-clientes-input')?.value.toLowerCase().trim() || '';
      const filtrados = busq
        ? clientes.filter(c => c.nombre.toLowerCase().includes(busq) || (c.codigo||'').toLowerCase().includes(busq))
        : clientes;

      if (!filtrados.length) {
        bodyEl.innerHTML = `<div class="empty-state"><div class="empty-icon">🏢</div><div class="empty-title">${busq ? 'Sin resultados' : 'Sin clientes registrados'}</div></div>`;
        UI.setLoading(false);
        return;
      }

      const visibles = filtrados.slice(0, 200);
      const avisoLimite = filtrados.length > 200
        ? `<div class="alert-banner alert-info" style="margin-bottom:.75rem">Mostrando 200 de <strong>${filtrados.length.toLocaleString()}</strong> clientes. Usa el buscador para filtrar por nombre o código.</div>`
        : '';

      bodyEl.innerHTML = `${avisoLimite}<div class="table-wrapper"><table class="data-table">
        <thead><tr>
          <th>Nombre</th><th>Codigo</th><th>Zona</th><th>Ciudad</th>
          <th style="text-align:center">Autorizado</th>
          <th style="text-align:center">Estado</th>
          <th style="text-align:center">Acciones</th>
        </tr></thead>
        <tbody>${visibles.map(c => `<tr class="${c.activo ? '' : 'row-inactive'}">
          <td style="font-weight:700">${UI.escapeHtml(c.nombre)}</td>
          <td style="font-family:monospace">${UI.escapeHtml(c.codigo || '—')}</td>
          <td>${UI.escapeHtml(c.zona || '—')}</td>
          <td>${UI.escapeHtml(c.ciudad || '—')}</td>
          <td style="text-align:center">${c.autorizado_prestamo ? '<span class="badge badge-green">Si</span>' : '<span class="badge badge-gray">No</span>'}</td>
          <td style="text-align:center">${c.activo ? '<span class="badge badge-green">Activo</span>' : '<span class="badge badge-gray">Inactivo</span>'}</td>
          <td style="text-align:center;white-space:nowrap">
            <button class="btn-icon" onclick="UI_CLIENTES.verKardex('${c.id}')" title="Kardex">📋</button>
            ${puedeEditar ? `<button class="btn-icon" onclick="UI_CLIENTES.editarCliente('${c.id}')" title="Editar">✏️</button>` : ''}
          </td>
        </tr>`).join('')}</tbody>
      </table></div>`;
    } catch (err) {
      bodyEl.innerHTML = `<div class="empty-state"><div class="empty-icon">⚠️</div><div>${UI.escapeHtml(err.message)}</div></div>`;
    }
    UI.setLoading(false);
  }

  async function editarCliente(clienteId) {
    const esNuevo = !clienteId;
    let cliente = null;
    if (!esNuevo) cliente = await DB_CARGUE.getClienteById(clienteId);

    UI.openDrawer(esNuevo ? 'Nuevo cliente' : 'Editar cliente', () => `
      <form id="form-cliente" novalidate>
        <div class="form-group">
          <label>Nombre del punto de venta</label>
          <input id="cl-nombre" class="form-control" type="text" autocapitalize="words"
            value="${UI.escapeHtml(cliente?.nombre || '')}" required />
        </div>
        <div class="form-group">
          <label>Codigo (del sistema)</label>
          <input id="cl-codigo" class="form-control" type="text" value="${UI.escapeHtml(cliente?.codigo || '')}" />
        </div>
        <div class="form-group">
          <label>Zona / Ruta</label>
          <input id="cl-zona" class="form-control" type="text" value="${UI.escapeHtml(cliente?.zona || '')}" />
        </div>
        <div class="form-group">
          <label>Ciudad</label>
          <input id="cl-ciudad" class="form-control" type="text" value="${UI.escapeHtml(cliente?.ciudad || '')}" />
        </div>
        <div class="form-group">
          <label class="checkbox-label" style="font-size:1rem">
            <input type="checkbox" id="cl-autorizado" ${cliente?.autorizado_prestamo ? 'checked' : ''} />
            Autorizado para prestamo de canastillas
          </label>
        </div>
        <button type="submit" class="btn btn-primary btn-block" style="margin-top:1rem">
          ${esNuevo ? 'Crear cliente' : 'Guardar cambios'}
        </button>
      </form>`,
    async () => {
      const nombre     = document.getElementById('cl-nombre')?.value.trim().toUpperCase();
      const codigo     = document.getElementById('cl-codigo')?.value.trim();
      const zona       = document.getElementById('cl-zona')?.value.trim();
      const ciudad     = document.getElementById('cl-ciudad')?.value.trim();
      const autorizado = document.getElementById('cl-autorizado')?.checked || false;
      if (!nombre) { UI.toast('El nombre es obligatorio', 'error'); return; }
      UI.setLoading(true);
      try {
        if (esNuevo) {
          await DB_CARGUE.crearCliente({ nombre, codigo, zona, ciudad, autorizado_prestamo: autorizado });
          UI.toast('Cliente creado', 'success');
        } else {
          await DB_CARGUE.actualizarCliente(clienteId, { nombre, codigo, zona, ciudad, autorizado_prestamo: autorizado });
          UI.toast('Cliente actualizado', 'success');
        }
        UI.closeDrawer();
        await render();
      } catch (err) { UI.toast('Error: ' + err.message, 'error'); }
      UI.setLoading(false);
    });
  }

  async function verKardex(clienteId) {
    UI.setLoading(true);
    try {
      const [cliente, kardex, tipos] = await Promise.all([
        DB_CARGUE.getClienteById(clienteId),
        DB_CARGUE.getKardexCliente(clienteId),
        DB.getTipos(),
      ]);
      const tipoMap = {};
      tipos.forEach(t => { tipoMap[t.id] = t; });
      const saldo = {};
      kardex.forEach(k => { saldo[k.tipo_id] = (saldo[k.tipo_id] || 0) + k.cantidad; });

      UI.openDrawer(`Kardex · ${cliente?.nombre || ''}`, () => `
        <div style="display:flex;flex-wrap:wrap;gap:.5rem;margin-bottom:1rem">
          ${tipos.map(t => `
            <div class="kpi-card" style="border-left-color:var(--brand);flex:1;min-width:110px">
              <div class="kpi-label">${UI.escapeHtml(t.nombre)}</div>
              <div class="kpi-value">${saldo[t.id] || 0}</div>
              <div class="kpi-sub">en prestamo</div>
            </div>`).join('')}
        </div>
        ${kardex.length ? `
          <div class="table-wrapper" style="max-height:350px;overflow-y:auto">
            <table class="data-table" style="font-size:.8rem">
              <thead><tr><th>Fecha</th><th>Movimiento</th><th>Tipo</th><th style="text-align:right">Cant.</th></tr></thead>
              <tbody>${kardex.map(k => `<tr>
                <td>${new Date(k.fecha_hora).toLocaleDateString('es-CO')}</td>
                <td><span class="badge ${k.tipo_movimiento === 'prestamo' ? 'badge-orange' : k.tipo_movimiento === 'recuperacion' ? 'badge-green' : 'badge-gray'}">${k.tipo_movimiento}</span></td>
                <td>${UI.escapeHtml(tipoMap[k.tipo_id]?.nombre || k.tipo_id)}</td>
                <td style="text-align:right;font-weight:700">${k.cantidad > 0 ? '+' : ''}${k.cantidad}</td>
              </tr>`).join('')}</tbody>
            </table>
          </div>` : '<p class="text-muted text-sm">Sin movimientos registrados</p>'}
      `);
    } catch (err) { UI.toast('Error: ' + err.message, 'error'); }
    UI.setLoading(false);
  }

  async function abrirImportarClientes() {
    UI.openDrawer('Importar clientes (Excel)', () => `
      <p class="text-muted text-sm" style="margin-bottom:.75rem">
        Sube un archivo <strong>.xlsx</strong> con columnas:
        <code>Codigo</code> (o <code>Cod_Clte</code>), <code>Nombre</code>, <code>Zona</code>, <code>Ciudad</code>,
        <code>Estado</code> (activo/inactivo) y opcionalmente saldos iniciales (<code>Grande</code>, <code>Mediana</code>, <code>Pequena</code>).
      </p>
      <div class="form-group">
        <input id="cl-excel-file" class="form-control" type="file" accept=".xlsx,.xls" />
      </div>
      <div id="cl-excel-preview" class="hidden" style="margin-bottom:1rem"></div>
      <button type="button" id="btn-cl-importar-confirm" class="btn btn-primary btn-block" disabled>
        Importar clientes
      </button>
    `, null);

    setTimeout(() => {
      const fileEl = document.getElementById('cl-excel-file');
      const prevEl = document.getElementById('cl-excel-preview');
      const btnEl  = document.getElementById('btn-cl-importar-confirm');
      let parsedRows = [];

      const norm = v => String(v ?? '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

      fileEl?.addEventListener('change', async () => {
        const f = fileEl.files?.[0];
        if (!f) return;
        try {
          const buf = await f.arrayBuffer();
          const wb  = XLSX.read(buf, { type: 'array' });
          const ws  = wb.Sheets[wb.SheetNames[0]];
          const raw = XLSX.utils.sheet_to_json(ws, { defval: '' });
          if (!raw.length) { UI.toast('Archivo vacío', 'error'); return; }

          parsedRows = raw.map(row => {
            const m = {};
            Object.keys(row).forEach(k => { m[norm(k)] = row[k]; });
            const codigo = String(m['codigo'] || m['cod_clte'] || m['codigo de cliente'] || m['cod. cliente'] || m['cod cliente'] || m['id'] || '').trim();
            const nombre = String(m['nombre'] || m['nombre del punto de venta'] || m['punto de venta'] || m['cliente'] || m['razon social'] || m['nombre cliente'] || m['nom_clte'] || '').trim().toUpperCase();
            const zona   = String(m['zona'] || m['ruta'] || m['zona o ruta'] || '').trim();
            const ciudad = String(m['ciudad'] || m['municipio'] || '').trim();
            const estRaw = norm(m['estado'] ?? 'activo');
            const activo = estRaw !== 'inactivo' && estRaw !== 'false' && estRaw !== '0' && estRaw !== 'no';
            const autRaw = norm(m['autorizado'] ?? 'si');
            const autorizado = autRaw !== 'no' && autRaw !== 'false' && autRaw !== '0';
            const sGrande  = parseInt(m['grande'] || m['grandes'] || '0', 10) || 0;
            const sMediana = parseInt(m['mediana'] || m['medianas'] || '0', 10) || 0;
            const sPequena = parseInt(m['pequena'] || m['pequenas'] || '0', 10) || 0;
            return { codigo, nombre, zona, ciudad, activo, autorizado, sGrande, sMediana, sPequena };
          }).filter(r => r.nombre);

          if (!parsedRows.length) {
            UI.toast('No se encontraron filas con columna Nombre', 'error');
            return;
          }

          prevEl.classList.remove('hidden');
          prevEl.innerHTML = `<div class="alert-banner alert-info">
            Listos para revisar: <strong>${parsedRows.length}</strong> filas en el Excel. Se crearán solo los nuevos y se mantendrán los existentes.
          </div>`;
          btnEl.disabled = false;
        } catch (err) {
          UI.toast('Error leyendo Excel: ' + err.message, 'error');
        }
      });

      btnEl?.addEventListener('click', async () => {
        if (!parsedRows.length) return;
        UI.setLoading(true);
        try {
          const existentes = await DB_CARGUE.getClientes(false);
          const codigosExistentes = new Set();
          const nombresExistentes = new Set();
          existentes.forEach(c => {
            if (c.codigo) codigosExistentes.add(String(c.codigo).trim().toUpperCase());
            if (c.nombre) nombresExistentes.add(String(c.nombre).trim().toUpperCase());
          });

          const porInsertar = [];
          const vistos = new Set();
          let mantenidos = 0;

          for (const r of parsedRows) {
            const codKey = r.codigo ? r.codigo.toUpperCase() : '';
            const nomKey = r.nombre.toUpperCase();
            const yaExiste = codKey
              ? codigosExistentes.has(codKey)
              : nombresExistentes.has(nomKey);

            if (yaExiste) {
              mantenidos++;
              continue;
            }

            const dedupKey = codKey ? `C:${codKey}` : `N:${nomKey}`;
            if (vistos.has(dedupKey)) continue;
            vistos.add(dedupKey);

            porInsertar.push({
              codigo: r.codigo || null,
              nombre: r.nombre,
              zona:   r.zona || null,
              ciudad: r.ciudad || null,
              autorizado_prestamo: r.autorizado,
              activo: r.activo,
              sGrande: r.sGrande,
              sMediana: r.sMediana,
              sPequena: r.sPequena,
            });
          }

          const creadosList = await DB_CARGUE.crearClientesLote(porInsertar);

          // Registrar saldos iniciales solo para los recién creados que traigan saldo > 0
          const porClave = new Map();
          creadosList.forEach(c => {
            const k = c.codigo ? `C:${String(c.codigo).trim().toUpperCase()}` : `N:${String(c.nombre).trim().toUpperCase()}`;
            porClave.set(k, c.id);
          });

          for (const r of porInsertar) {
            const k = r.codigo ? `C:${r.codigo.toUpperCase()}` : `N:${r.nombre.toUpperCase()}`;
            const cliId = porClave.get(k);
            if (!cliId) continue;
            const saldos = [
              ['grande', r.sGrande],
              ['mediana', r.sMediana],
              ['pequena', r.sPequena],
            ];
            for (const [tipoId, cant] of saldos) {
              if (cant > 0) {
                await DB_CARGUE.agregarKardex({
                  cliente_id: cliId, tipo_id: tipoId, tipo_movimiento: 'saldo_inicial',
                  cantidad: cant, notas: 'Importación inicial Excel',
                });
              }
            }
          }

          UI.toast(`Importación lista: ${creadosList.length} creados, ${mantenidos} mantenidos`, 'success');
          UI.closeDrawer();
          await render();
        } catch (err) {
          UI.toast('Error importando clientes: ' + err.message, 'error');
        }
        UI.setLoading(false);
      });
    }, 100);
  }

  return { render, editarCliente, verKardex, abrirImportarClientes };
})();
