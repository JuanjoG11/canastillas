/**
 * ui-mula-clientes.js — Fase 6: Mula Alpina + Clientes + Kardex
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
      if (puedeRegistrar && !btnMula._bound) {
        btnMula._bound = true;
        btnMula.addEventListener('click', () => abrirFormulario('recibo'));
      }
    }

    UI.setLoading(true);
    try {
      const [registros, tipos] = await Promise.all([
        DB_CARGUE.getMulaRegistros(),
        DB.getTipos(),
      ]);
      const tipoMap = {};
      tipos.forEach(t => { tipoMap[t.id] = t; });

      let saldoGrandes = 0, saldoMedianas = 0;
      registros.forEach(r => {
        const s = r.sentido === 'recibo' ? 1 : -1;
        if (r.tipo_id === 'grande')  saldoGrandes  += s * r.cantidad;
        if (r.tipo_id === 'mediana') saldoMedianas += s * r.cantidad;
      });

      let html = '';
      if (puedeRegistrar) {
        html += `
          <div style="display:flex;gap:.75rem;margin-bottom:1.25rem;flex-wrap:wrap">
            <button class="btn btn-primary"   onclick="UI_MULA.abrirFormulario('recibo')">+ Recibo de mula</button>
            <button class="btn btn-secondary" onclick="UI_MULA.abrirFormulario('devolucion')">Devolucion a mula</button>
          </div>`;
      }

      html += `
        <div class="kpi-row" style="margin-bottom:1.25rem">
          <div class="kpi-card" style="border-left-color:var(--brand)">
            <div class="kpi-label">Saldo Alpina Grandes</div>
            <div class="kpi-value">${saldoGrandes}</div>
            <div class="kpi-sub">pendientes devolucion</div>
          </div>
          <div class="kpi-card" style="border-left-color:var(--warning)">
            <div class="kpi-label">Saldo Alpina Medianas</div>
            <div class="kpi-value">${saldoMedianas}</div>
            <div class="kpi-sub">pendientes devolucion</div>
          </div>
        </div>`;

      if (!registros.length) {
        html += `<div class="empty-state"><div class="empty-icon">🏭</div><div class="empty-title">Sin registros de mula</div></div>`;
      } else {
        html += `<div class="table-wrapper"><table class="data-table" style="font-size:.85rem">
          <thead><tr><th>Fecha</th><th>Sentido</th><th>Tipo</th><th style="text-align:right">Cantidad</th><th>Conductor</th><th>Placa mula</th></tr></thead>
          <tbody>${registros.map(r => `<tr>
            <td>${new Date(r.fecha_hora).toLocaleDateString('es-CO')}</td>
            <td><span class="badge ${r.sentido === 'recibo' ? 'badge-green' : 'badge-blue'}">${r.sentido}</span></td>
            <td>${UI.escapeHtml(tipoMap[r.tipo_id]?.nombre || r.tipo_id)}</td>
            <td style="text-align:right;font-weight:700">${r.cantidad}</td>
            <td>${UI.escapeHtml(r.conductor_nombre)}</td>
            <td style="font-family:monospace">${UI.escapeHtml(r.placa_mula)}</td>
          </tr>`).join('')}</tbody>
        </table></div>`;
      }
      bodyEl.innerHTML = html;
    } catch (err) {
      bodyEl.innerHTML = `<div class="empty-state"><div class="empty-icon">⚠️</div><div>${UI.escapeHtml(err.message)}</div></div>`;
    }
    UI.setLoading(false);
  }

  async function abrirFormulario(sentido) {
    const tipos = (await DB.getTipos()).filter(t => t.dueno === 'Alpina');
    const label = sentido === 'recibo' ? 'Recibo de mula Alpina' : 'Devolucion a mula Alpina';

    UI.openDrawer(label, () => `
      <form id="form-mula" novalidate>
        <div class="form-group">
          <label>Tipo de canastilla</label>
          <select id="m-tipo" class="form-control" required>
            <option value="">Seleccionar...</option>
            ${tipos.map(t => `<option value="${t.id}">${UI.escapeHtml(t.nombre)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label>Cantidad</label>
          <input id="m-cantidad" class="form-control form-control-lg" type="number" min="1" required />
        </div>
        <div class="form-group">
          <label>Nombre del conductor</label>
          <input id="m-conductor" class="form-control" type="text" autocapitalize="words" required />
        </div>
        <div class="form-group">
          <label>Cedula del conductor</label>
          <input id="m-cedula" class="form-control" type="text" inputmode="numeric" required />
        </div>
        <div class="form-group">
          <label>Placa de la mula</label>
          <input id="m-placa" class="form-control" type="text" autocapitalize="characters" required />
        </div>
        <div class="form-group">
          <label>Foto del formato Alpina (opcional)</label>
          <input id="m-foto" class="form-control" type="file" accept="image/*" capture="environment" />
        </div>
        <button type="submit" class="btn btn-primary btn-block" style="margin-top:1rem">Continuar a firma</button>
      </form>`,
    async () => {
      const tipo      = document.getElementById('m-tipo')?.value;
      const cantidad  = parseInt(document.getElementById('m-cantidad')?.value || '0', 10);
      const conductor = document.getElementById('m-conductor')?.value.trim();
      const cedula    = document.getElementById('m-cedula')?.value.trim();
      const placa     = document.getElementById('m-placa')?.value.trim().toUpperCase();
      const fotoFile  = document.getElementById('m-foto')?.files?.[0] || null;

      if (!tipo || !cantidad || !conductor || !cedula || !placa) {
        UI.toast('Completa todos los campos', 'error'); return;
      }

      const fotoFormato = fotoFile ? await _comprimirImagen(fotoFile) : null;
      UI.closeDrawer();

      const firmaLider     = await FIRMA.solicitarFirma(AUTH.getCurrentUser() || 'Lider', 'salida', label);
      const firmaConductor = await FIRMA.solicitarFirma(conductor, 'entrada', label);

      UI.setLoading(true);
      try {
        await DB_CARGUE.registrarMula({
          sentido, tipo_id: tipo, cantidad,
          conductor_nombre:    conductor.toUpperCase(),
          conductor_cedula:    cedula,
          placa_mula:          placa,
          foto_formato_url:    fotoFormato,
          firma_lider_url:     firmaLider     || null,
          firma_conductor_url: firmaConductor || null,
        });
        UI.toast(`${sentido === 'recibo' ? 'Recibo' : 'Devolucion'} registrado`, 'success');
        await render();
      } catch (err) {
        UI.toast('Error: ' + err.message, 'error');
      }
      UI.setLoading(false);
    });
  }

  function _comprimirImagen(file, maxWidth = 900) {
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
          resolve(canvas.toDataURL('image/jpeg', 0.72));
        };
        img.onerror = () => resolve(null);
        img.src = ev.target.result;
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    });
  }

  return { render, abrirFormulario };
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

      bodyEl.innerHTML = `<div class="table-wrapper"><table class="data-table">
        <thead><tr>
          <th>Nombre</th><th>Codigo</th><th>Zona</th><th>Ciudad</th>
          <th style="text-align:center">Autorizado</th>
          <th style="text-align:center">Estado</th>
          <th style="text-align:center">Acciones</th>
        </tr></thead>
        <tbody>${filtrados.map(c => `<tr class="${c.activo ? '' : 'row-inactive'}">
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
            const codigo = String(m['codigo'] || m['cod_clte'] || m['codigo de cliente'] || '').trim();
            const nombre = String(m['nombre'] || m['nombre del punto de venta'] || m['punto de venta'] || m['cliente'] || '').trim().toUpperCase();
            const zona   = String(m['zona'] || m['ruta'] || m['zona o ruta'] || '').trim();
            const ciudad = String(m['ciudad'] || '').trim();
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
            Listos para importar: <strong>${parsedRows.length}</strong> clientes.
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
          const porCodigo  = {};
          existentes.forEach(c => { if (c.codigo) porCodigo[c.codigo] = c; });

          let creados = 0, actualizados = 0;
          for (const r of parsedRows) {
            let cliId = null;
            if (r.codigo && porCodigo[r.codigo]) {
              const upd = await DB_CARGUE.actualizarCliente(porCodigo[r.codigo].id, {
                nombre: r.nombre, zona: r.zona || null, ciudad: r.ciudad || null,
                activo: r.activo, autorizado_prestamo: r.autorizado,
              });
              cliId = upd?.id || porCodigo[r.codigo].id;
              actualizados++;
            } else {
              const nuevo = await DB_CARGUE.crearCliente({
                codigo: r.codigo || null, nombre: r.nombre,
                zona: r.zona || null, ciudad: r.ciudad || null,
                autorizado_prestamo: r.autorizado,
              });
              cliId = nuevo?.id;
              if (cliId && !r.activo) await DB_CARGUE.actualizarCliente(cliId, { activo: false });
              creados++;
            }

            if (cliId) {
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
          }
          UI.toast(`Importación lista: ${creados} creados, ${actualizados} actualizados`, 'success');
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
