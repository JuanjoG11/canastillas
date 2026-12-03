/**
 * app.js — Controlador principal · Fase 1
 * Control de Canastillas TYM
 *
 * Responsabilidades:
 *  - Login por cédula + PIN
 *  - Renderizar menú según roles del usuario
 *  - Enrutar entre secciones (solo muestra lo que el rol permite)
 *  - Dashboard con KPIs de inventario
 *  - Delegar a UI_CONFIG para la sección de Configuración
 */

const APP = (() => {

  let _seccionActual = 'dashboard';

  // ═══════════════════════════════════════════════════════
  // BOOTSTRAP
  // ═══════════════════════════════════════════════════════

  async function init() {
    UI.setLoading(true);
    try { await DB.init(); } catch (e) { console.warn('DB.init:', e); }

    if (AUTH.isLoggedIn()) {
      await _mostrarApp();
    } else {
      _mostrarLogin();
    }

    _bindLoginForm();
    _bindLogout();
    _bindDrawer();
    _bindModal();
    UI.setLoading(false);
  }

  // ═══════════════════════════════════════════════════════
  // LOGIN / LOGOUT
  // ═══════════════════════════════════════════════════════

  function _mostrarLogin() {
    document.getElementById('login-screen').classList.remove('hidden');
    document.getElementById('app-screen').classList.add('hidden');
    setTimeout(() => document.getElementById('login-cedula')?.focus(), 100);
  }

  async function _mostrarApp() {
    document.getElementById('login-screen').classList.add('hidden');
    document.getElementById('app-screen').classList.remove('hidden');

    const sesion = AUTH.getSession();
    _actualizarTopbar(sesion);
    _construirMenu();
    await navigateTo('dashboard');
  }

  function _bindLoginForm() {
    document.getElementById('login-form').addEventListener('submit', async e => {
      e.preventDefault();
      const cedula = document.getElementById('login-cedula')?.value.trim();
      const pin    = document.getElementById('login-pin')?.value.trim();
      const errEl  = document.getElementById('login-error');
      errEl.classList.add('hidden');
      errEl.textContent = '';

      UI.setLoading(true);
      try {
        await AUTH.login(cedula, pin);
        await _mostrarApp();
      } catch (err) {
        errEl.textContent = err.message;
        errEl.classList.remove('hidden');
        document.getElementById('login-pin')?.select();
      } finally {
        UI.setLoading(false);
      }
    });
  }

  function _bindLogout() {
    document.getElementById('logout-btn')?.addEventListener('click', () => {
      UI.showModal({
        title:        'Cerrar sesión',
        body:         '¿Deseas cerrar tu sesión?',
        confirmLabel: 'Salir',
        onConfirm: () => { AUTH.logout(); _mostrarLogin(); },
      });
    });
  }

  // ═══════════════════════════════════════════════════════
  // TOPBAR
  // ═══════════════════════════════════════════════════════

  function _actualizarTopbar(sesion) {
    const nombre = sesion?.nombre || '';
    const roles  = (sesion?.roles || []);

    const userEl   = document.getElementById('current-user');
    const rolesEl  = document.getElementById('current-roles');
    const avatarEl = document.getElementById('user-avatar-initial');

    if (userEl)   userEl.textContent  = _abrevNombre(nombre);
    if (avatarEl) avatarEl.textContent = nombre ? nombre[0].toUpperCase() : 'U';

    if (rolesEl) {
      const ETIQUETAS = {
        facturador:      'Facturador',
        despachador:     'Despachador',
        aux_despacho:    'Aux. Despacho',
        aux_entrega:     'Aux. Entrega',
        aux_recibo:      'Aux. Recibo',
        lider_descargue: 'Líder Descargue',
        lider_comercial: 'Líder Comercial',
        jefe_logistico:  'Jefe Logístico',
        gestion_humana:  'Gestión Humana',
        administrador:   'Administrador',
        lider_proceso:   'Líder Proceso',
      };
      rolesEl.textContent = roles.map(r => ETIQUETAS[r] || r).join(' · ');
    }
  }

  // ═══════════════════════════════════════════════════════
  // MENÚ DINÁMICO POR ROLES
  // ═══════════════════════════════════════════════════════

  function _construirMenu() {
    const items   = AUTH.menuVisible();
    const sidebar = document.getElementById('sidebar');
    const bottom  = document.getElementById('bottom-nav');
    if (!sidebar) return;

    const btnHtml = items.map(item => `
      <button class="nav-item" data-nav="${item.id}">
        <span class="nav-icon">${item.icon}</span>
        <span class="nav-label">${item.label}</span>
      </button>`).join('');

    sidebar.innerHTML = btnHtml;

    // Bottom nav: máximo 5 items (los primeros + configuración al final)
    if (bottom) {
      const bottomItems = items.slice(0, 4);
      const hasConfig   = items.find(i => i.id === 'configuracion');
      if (hasConfig && !bottomItems.find(i => i.id === 'configuracion')) {
        bottomItems.push(hasConfig);
      }
      bottom.innerHTML = bottomItems.map(item => `
        <button class="nav-item" data-nav="${item.id}">
          <span class="nav-icon">${item.icon}</span>
          <span style="font-size:.65rem">${item.label}</span>
        </button>`).join('');
    }

    // Bindear clicks
    document.querySelectorAll('[data-nav]').forEach(el => {
      el.addEventListener('click', () => navigateTo(el.dataset.nav));
    });
  }

  // ═══════════════════════════════════════════════════════
  // NAVEGACIÓN
  // ═══════════════════════════════════════════════════════

  async function navigateTo(seccion) {
    if (!AUTH.puedeVer(seccion) && seccion !== 'dashboard') {
      UI.toast('No tienes permiso para acceder a esta sección', 'error');
      return;
    }

    _seccionActual = seccion;

    // Ocultar todas las secciones
    document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));

    // Mostrar la elegida
    const el = document.getElementById(`section-${seccion}`);
    if (el) el.classList.add('active');

    // Marcar nav activo
    document.querySelectorAll('[data-nav]').forEach(b => {
      b.classList.toggle('active', b.dataset.nav === seccion);
    });

    // Cargar contenido de la sección
    UI.setLoading(true);
    try {
      if (seccion === 'dashboard')               await _renderDashboard();
      if (seccion === 'configuracion')           await UI_CONFIG.init();
      if (seccion === 'importar-programacion')   await _renderImportarProgramacion();
      if (seccion === 'tablero-zonas')           await UI_TABLERO.render();
      if (seccion === 'cargue')                  await UI_CARGUE.render();
      if (seccion === 'recibo-cuadre')           await UI_CUADRE.render();
      if (seccion === 'faltantes')               await UI_FALTANTES.renderFaltantes();
      if (seccion === 'mula-alpina')             await UI_MULA.render();
      if (seccion === 'clientes')                await UI_CLIENTES.render();
      if (seccion === 'nomina')                  await UI_FALTANTES.renderNomina();
      if (seccion === 'informes')                await UI_INFORMES.render();
      if (seccion === 'mis-actas')               await _renderMisActas();
    } catch (err) {
      console.error('navigateTo error:', err);
      UI.toast('Error al cargar la sección', 'error');
    } finally {
      UI.setLoading(false);
    }

    // Scroll al tope
    document.querySelector('.main-content')?.scrollTo(0, 0);
  }

  // ═══════════════════════════════════════════════════════
  // DASHBOARD
  // ═══════════════════════════════════════════════════════

  async function _renderDashboard() {
    const sesion = AUTH.getSession();
    if (!sesion) return;

    const ETIQ = {
      facturador:'Facturador', despachador:'Despachador', aux_despacho:'Aux. de Despacho',
      aux_entrega:'Aux. de Entrega', aux_recibo:'Aux. de Recibo',
      lider_descargue:'Líder de Descargue', lider_comercial:'Líder Comercial',
      jefe_logistico:'Jefe Logístico', gestion_humana:'Gestión Humana',
      administrador:'Administrador', lider_proceso:'Líder de Proceso',
    };

    const bodyEl = document.getElementById('dashboard-body');
    if (!bodyEl) return;

    const rolesTexto = (sesion.roles || []).map(r => ETIQ[r] || r).join(' · ');

    // Cargar valores vigentes
    let valoresHtml = '';
    try {
      const [valores, tipos] = await Promise.all([DB.getValoresVigentes(), DB.getTipos()]);
      const tipoMap = {};
      tipos.forEach(t => { tipoMap[t.id] = t; });
      valoresHtml = valores.map(v => {
        const t = tipoMap[v.tipo_id] || {};
        return `<div class="kpi-card" style="border-left-color:var(--brand)">
          <div class="kpi-label">${UI.escapeHtml(t.nombre || v.tipo_id)}</div>
          <div class="kpi-value">$${Number(v.valor).toLocaleString('es-CO')}</div>
          <div class="kpi-sub">${UI.escapeHtml(t.dueno || '')} · valor vigente</div>
        </div>`;
      }).join('');
    } catch (e) {
      valoresHtml = `<p class="text-muted text-sm">Sin valores cargados</p>`;
    }

    // Accesos rápidos
    const menuItems = AUTH.menuVisible().filter(i => i.id !== 'dashboard');
    const accesosHtml = menuItems.map(item => `
      <button class="acceso-card" onclick="APP.navigateTo('${item.id}')">
        <span class="acceso-icon">${item.icon}</span>
        <span class="acceso-label">${item.label}</span>
      </button>`).join('');

    bodyEl.innerHTML = `
      <div class="dash-welcome-card">
        <div class="dash-welcome-icon">🧺</div>
        <div class="dash-welcome-text">
          <div class="dash-welcome-title">Bienvenido, ${UI.escapeHtml(_abrevNombre(sesion.nombre))}</div>
          <div class="dash-welcome-sub">${UI.escapeHtml(rolesTexto)}</div>
        </div>
      </div>
      <div class="kpi-row" style="margin-bottom:1.25rem">${valoresHtml}</div>
      <div class="dash-accesos-grid">${accesosHtml}</div>`;
  }

  // ═══════════════════════════════════════════════════════
  // IMPORTAR PROGRAMACIÓN (stub para Fase 2)
  // ═══════════════════════════════════════════════════════

  async function _renderImportarProgramacion() {
    // Poner fecha de operación = mañana por defecto
    const fechaInput = document.getElementById('imp-fecha-operacion');
    if (fechaInput && !fechaInput.value) {
      const manana = new Date();
      manana.setDate(manana.getDate() + 1);
      fechaInput.value = manana.toISOString().split('T')[0];
    }

    // Cargar tabla zona→tipo
    const ztEl = document.getElementById('zona-tipo-tabla');
    if (ztEl) {
      try {
        const [zonas, tipos] = await Promise.all([DB.getZonas(), DB.getTipos()]);
        if (!zonas.length) {
          ztEl.innerHTML = `<p class="text-muted text-sm">Sin zonas todavía. Se crean al importar el primer Excel.</p>`;
        } else {
          const tipoMap = {};
          tipos.forEach(t => { tipoMap[t.id] = t; });
          ztEl.innerHTML = `<div class="table-wrapper"><table class="data-table" style="font-size:.85rem">
            <thead><tr><th>Zona</th><th>Tipo asignado</th></tr></thead>
            <tbody>${zonas.slice(0, 50).map(z => {
              const t = tipoMap[z.tipo_id] || {};
              return `<tr>
                <td style="font-family:monospace;font-weight:700">${UI.escapeHtml(z.codigo)}</td>
                <td>${t.nombre ? `${t.nombre} (${t.dueno})` : '<span class="text-muted">Sin asignar</span>'}</td>
              </tr>`;
            }).join('')}
            ${zonas.length > 50 ? `<tr><td colspan="2" class="text-center text-muted">... y ${zonas.length - 50} más</td></tr>` : ''}
            </tbody>
          </table></div>`;
        }
      } catch (err) {
        ztEl.innerHTML = `<p style="color:var(--danger)">${UI.escapeHtml(err.message)}</p>`;
      }
    }

    // File drop zone
    const fileInput = document.getElementById('imp-file');
    const dropZone  = document.getElementById('imp-drop-zone');
    const btnProc   = document.getElementById('btn-imp-procesar');
    const fileNameEl = document.getElementById('imp-file-name');

    if (fileInput && !fileInput._bound) {
      fileInput._bound = true;
      fileInput.addEventListener('change', () => {
        const f = fileInput.files?.[0];
        if (f) {
          fileNameEl.textContent = f.name;
          if (btnProc) btnProc.disabled = false;
        }
      });

      if (btnProc) {
        btnProc.addEventListener('click', async () => {
          const f = fileInput.files?.[0];
          if (!f) { UI.toast('Selecciona un archivo primero', 'error'); return; }
          await _procesarExcelProgramacion(f);
        });
      }
    }
  }

  async function _procesarExcelProgramacion(archivo) {
    UI.setLoading(true);
    try {
      const buffer = await archivo.arrayBuffer();
      const wb     = XLSX.read(buffer, { type: 'array' });

      // Buscar la hoja INFORMACION
      const hojaNombre = wb.SheetNames.find(n => n.toUpperCase().includes('INFORMACION')) || wb.SheetNames[0];
      const ws   = wb.Sheets[hojaNombre];
      const rows = XLSX.utils.sheet_to_json(ws, { defval: '' });

      if (!rows.length) {
        UI.toast('El archivo está vacío', 'error');
        UI.setLoading(false);
        return;
      }

      // Verificar columnas
      const primera = rows[0];
      const cols    = Object.keys(primera).map(c => c.trim().toUpperCase());
      const necesarias = ['BATCH', 'CAJA_REAL'];
      const faltanCols = necesarias.filter(c => !cols.some(col => col === c));
      if (faltanCols.length) {
        // Intentar con minúsculas
        const colsOrig = Object.keys(primera);
        const mapCols  = {};
        colsOrig.forEach(c => { mapCols[c.toUpperCase()] = c; });
        const faltanReal = necesarias.filter(c => !mapCols[c]);
        if (faltanReal.length) {
          UI.toast(`Columnas no encontradas: ${faltanReal.join(', ')}. Verifica que sea la hoja INFORMACION.`, 'error');
          UI.setLoading(false);
          return;
        }
      }

      // Normalizar keys a mayúsculas
      const normalize = row => {
        const out = {};
        Object.keys(row).forEach(k => { out[k.trim().toUpperCase()] = row[k]; });
        return out;
      };
      const filas = rows.map(normalize);

      // Agrupar por zona (batch)
      const porZona = {};
      const errores = [];
      filas.forEach((f, i) => {
        const zona     = String(f['BATCH'] || '').trim();
        const cajaReal = String(f['CAJA_REAL'] || '').trim();
        if (!zona)     { errores.push(`Fila ${i + 2}: sin zona (batch)`); return; }
        if (!cajaReal) { errores.push(`Fila ${i + 2}: sin CAJA_REAL`);    return; }
        if (!porZona[zona]) porZona[zona] = { cajas: [], filas: [] };
        if (porZona[zona].cajas.includes(cajaReal)) {
          errores.push(`Fila ${i + 2}: CAJA_REAL duplicada ${cajaReal}`);
          return;
        }
        porZona[zona].cajas.push(cajaReal);
        porZona[zona].filas.push(f);
      });

      const zonas    = await DB.getZonas();
      const tipoMap  = {};
      zonas.forEach(z => { tipoMap[z.codigo] = z.tipo_id; });

      const resumen = Object.entries(porZona).map(([zona, data]) => ({
        zona,
        cantidad:  data.cajas.length,
        tipo_id:   tipoMap[zona] || null,
        sinTipo:   !tipoMap[zona],
      }));

      const sinTipo = resumen.filter(r => r.sinTipo);

      // Mostrar preview
      const prevEl   = document.getElementById('imp-preview');
      const btnConf  = document.getElementById('btn-imp-confirmar');
      const btnCanc  = document.getElementById('btn-imp-cancelar');

      if (prevEl) {
        prevEl.classList.remove('hidden');
        prevEl.innerHTML = `
          <div class="card">
            <div class="card-title">Resumen del archivo · ${hojaNombre}</div>
            <div style="display:flex;gap:1rem;flex-wrap:wrap;margin-bottom:1rem">
              <div class="kpi-card" style="border-left-color:var(--brand);flex:1;min-width:120px">
                <div class="kpi-label">Filas</div>
                <div class="kpi-value">${filas.length.toLocaleString()}</div>
              </div>
              <div class="kpi-card" style="border-left-color:var(--success);flex:1;min-width:120px">
                <div class="kpi-label">Zonas</div>
                <div class="kpi-value">${resumen.length}</div>
              </div>
              <div class="kpi-card" style="border-left-color:${sinTipo.length ? 'var(--warning)' : 'var(--success)'};flex:1;min-width:120px">
                <div class="kpi-label">Sin tipo</div>
                <div class="kpi-value">${sinTipo.length}</div>
              </div>
              ${errores.length ? `<div class="kpi-card" style="border-left-color:var(--danger);flex:1;min-width:120px">
                <div class="kpi-label">Errores</div>
                <div class="kpi-value">${errores.length}</div>
              </div>` : ''}
            </div>

            ${sinTipo.length ? `<div class="alert-banner alert-warning" style="margin-bottom:.75rem">
              ⚠️ Zonas sin tipo asignado: ${sinTipo.map(r => r.zona).join(', ')}.
              Asígnalas en <strong>Configuración → Zonas</strong> antes de confirmar,
              o se crearán sin tipo y no se podrán cargar.
            </div>` : ''}

            ${errores.length ? `<div class="alert-banner alert-danger" style="margin-bottom:.75rem">
              <strong>Errores encontrados (${errores.length}):</strong><br>
              ${errores.slice(0, 10).map(e => UI.escapeHtml(e)).join('<br>')}
              ${errores.length > 10 ? `<br>... y ${errores.length - 10} más` : ''}
            </div>` : ''}

            <div class="table-wrapper" style="max-height:280px;overflow-y:auto">
              <table class="data-table" style="font-size:.8rem">
                <thead><tr><th>Zona</th><th>Canastillas</th><th>Tipo</th></tr></thead>
                <tbody>${resumen.map(r => {
                  const tipos = { grande:'Grande (Alpina)', mediana:'Mediana (Alpina)', pequena:'Pequeña (TYM)' };
                  return `<tr>
                    <td style="font-family:monospace;font-weight:700">${UI.escapeHtml(r.zona)}</td>
                    <td style="text-align:right;font-weight:700">${r.cantidad}</td>
                    <td>${r.tipo_id ? tipos[r.tipo_id] || r.tipo_id : '<span style="color:var(--warning)">⚠️ Sin tipo</span>'}</td>
                  </tr>`;
                }).join('')}</tbody>
              </table>
            </div>
          </div>`;

        // Guardar datos procesados en el DOM para confirmar
        prevEl.dataset.resumen  = JSON.stringify(resumen);
        prevEl.dataset.porZona  = JSON.stringify(Object.entries(porZona).map(([z, d]) => ({
          zona: z, filas: d.filas,
        })));
      }

      if (btnConf) {
        btnConf.classList.remove('hidden');
        btnConf.onclick = () => _confirmarImportacion(resumen, Object.entries(porZona));
      }
      if (btnCanc) {
        btnCanc.classList.remove('hidden');
        btnCanc.onclick = () => {
          prevEl?.classList.add('hidden');
          btnConf?.classList.add('hidden');
          btnCanc?.classList.add('hidden');
          document.getElementById('imp-file').value = '';
          document.getElementById('imp-file-name').textContent = 'Ningún archivo seleccionado';
          if (btnProc) document.getElementById('btn-imp-procesar').disabled = true;
        };
      }

    } catch (err) {
      UI.toast('Error al leer el archivo: ' + err.message, 'error');
    } finally {
      UI.setLoading(false);
    }
  }

  async function _confirmarImportacion(resumen, porZonaEntries) {
    const fechaInput = document.getElementById('imp-fecha-operacion');
    const fecha      = fechaInput?.value;
    if (!fecha) { UI.toast('Selecciona la fecha de operación', 'error'); return; }

    UI.setLoading(true);
    try {
      // 1. Crear registro de importación
      const nombreArchivo = document.getElementById('imp-file')?.files?.[0]?.name || 'programacion.xlsx';
      const impData = await DB.api('POST', '/importaciones', {
        fecha_operacion: fecha,
        nombre_archivo:  nombreArchivo,
        usuario_id:      AUTH.getCurrentUserId(),
        total_filas:     resumen.reduce((s, r) => s + r.cantidad, 0),
        total_zonas:     resumen.length,
        estado:          'ok',
      });
      const importacionId = Array.isArray(impData) ? impData[0]?.id : impData?.id;
      if (!importacionId) throw new Error('No se pudo crear el registro de importación');

      // 2. Upsert zonas y crear programacion_zona
      for (const r of resumen) {
        // Asegurar que la zona existe
        await DB.upsertZona(r.zona, r.tipo_id || null);

        // Programacion_zona: upsert por fecha + zona
        await DB.api('POST',
          '/programacion_zona?on_conflict=fecha_operacion,zona',
          {
            importacion_id:      importacionId,
            fecha_operacion:     fecha,
            zona:                r.zona,
            tipo_id:             r.tipo_id || 'pequena',  // fallback
            cantidad_programada: r.cantidad,
            estado:              'programada',
          },
          { Prefer: 'resolution=merge-duplicates,return=representation' }
        );
      }

      // 3. Insertar detalle en lotes de 500
      const todasLasFilas = porZonaEntries.flatMap(([zona, data]) =>
        data.filas.map(f => ({
          importacion_id: importacionId,
          caja_real:      String(f['CAJA_REAL'] || ''),
          zona:           zona,
          pedido:         String(f['NRO_PEDIDO'] || '') || null,
          documento:      String(f['DOCUMENTO']  || '') || null,
          nombre_cliente: String(f['NOMBRE_CLIENTE'] || '') || null,
          fecha_picking:  _parseFecha(f['FECHA_PICKING']),
          estado_caja:    String(f['ESTADO_CAJA'] || '') || null,
        }))
      );

      const LOTE = 500;
      for (let i = 0; i < todasLasFilas.length; i += LOTE) {
        await DB.api('POST', '/importacion_detalle', todasLasFilas.slice(i, i + LOTE));
      }

      UI.toast(`✓ Programación importada: ${resumen.length} zonas, ${todasLasFilas.length} canastillas`, 'success');

      // Limpiar formulario
      document.getElementById('imp-preview')?.classList.add('hidden');
      document.getElementById('btn-imp-confirmar')?.classList.add('hidden');
      document.getElementById('btn-imp-cancelar')?.classList.add('hidden');
      document.getElementById('imp-file').value = '';
      document.getElementById('imp-file-name').textContent = 'Ningún archivo seleccionado';
      const btnP = document.getElementById('btn-imp-procesar');
      if (btnP) btnP.disabled = true;

    } catch (err) {
      UI.toast('Error al guardar: ' + err.message, 'error');
    } finally {
      UI.setLoading(false);
    }
  }

  // ═══════════════════════════════════════════════════════
  // DRAWER
  // ═══════════════════════════════════════════════════════

  function _bindDrawer() {
    document.getElementById('drawer-close')?.addEventListener('click', closeDrawer);
    document.getElementById('drawer-overlay')?.addEventListener('click', e => {
      if (e.target === document.getElementById('drawer-overlay')) closeDrawer();
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeDrawer(); });
  }

  function closeDrawer() {
    document.getElementById('drawer-overlay')?.classList.add('hidden');
  }

  // ═══════════════════════════════════════════════════════
  // MODAL
  // ═══════════════════════════════════════════════════════

  function _bindModal() {
    document.getElementById('modal-overlay')?.addEventListener('click', e => {
      if (e.target === document.getElementById('modal-overlay'))
        document.getElementById('modal-overlay').classList.add('hidden');
    });
  }

  // ═══════════════════════════════════════════════════════
  // HELPERS
  // ═══════════════════════════════════════════════════════

  function _abrevNombre(nombre) {
    if (!nombre) return '';
    const partes = nombre.split(' ');
    if (partes.length <= 2) return nombre;
    return partes[0] + ' ' + partes[1];
  }

  function _parseFecha(val) {
    if (!val) return null;
    // Si es número de serie de Excel
    if (typeof val === 'number') {
      const d = new Date((val - 25569) * 86400000);
      return d.toISOString().split('T')[0];
    }
    const s = String(val).trim();
    if (!s || s === '0') return null;
    // Intentar parsear como fecha
    const d = new Date(s);
    return isNaN(d.getTime()) ? null : d.toISOString().split('T')[0];
  }

  // ═══════════════════════════════════════════════════════
  // MIS ACTAS
  // ═══════════════════════════════════════════════════════

  async function _renderMisActas() {
    const bodyEl = document.getElementById('mis-actas-lista');
    if (!bodyEl) return;
    UI.setLoading(true);
    try {
      const userId    = AUTH.getCurrentUserId();
      const [faltantes, despachos, usuarios] = await Promise.all([
        DB_CARGUE.getFaltantesPorAuxiliar(userId),
        DB_CARGUE.getDespachos(),
        DB.getUsuarios(),
      ]);
      const misDespachos = despachos.filter(d =>
        d.aux_entrega_1_id === userId || d.aux_entrega_2_id === userId
      );

      let html = '';

      if (!misDespachos.length && !faltantes.length) {
        html = `<div class="empty-state">
          <div class="empty-icon">📋</div>
          <div class="empty-title">Sin actas registradas</div>
        </div>`;
      } else {
        if (misDespachos.length) {
          html += `<h3 style="margin-bottom:.75rem;font-size:1rem;font-weight:700">Mis despachos</h3>`;
          html += misDespachos.map(d => {
            const badge = {
              en_ruta:               '<span class="badge badge-orange">En ruta</span>',
              cerrado_sin_novedad:   '<span class="badge badge-green">Sin novedad</span>',
              cerrado_con_faltante:  '<span class="badge badge-red">Con faltante</span>',
              en_disputa:            '<span class="badge badge-orange">En disputa</span>',
            }[d.estado] || d.estado;
            return `<div class="card" style="margin-bottom:.75rem">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:.5rem">
                <div>
                  <div style="font-weight:700">${UI.escapeHtml(d.vehiculo_placa)}</div>
                  <div class="text-muted text-sm">${new Date(d.created_at).toLocaleDateString('es-CO')}</div>
                </div>
                ${badge}
              </div>
            </div>`;
          }).join('');
        }

        if (faltantes.length) {
          const tipos = await DB.getTipos();
          const tipoMap = {};
          tipos.forEach(t => { tipoMap[t.id] = t; });
          html += `<h3 style="margin:1rem 0 .75rem;font-size:1rem;font-weight:700;color:var(--danger)">Mis faltantes</h3>`;
          html += `<div class="table-wrapper"><table class="data-table" style="font-size:.85rem">
            <thead><tr>
              <th>Tipo</th><th style="text-align:right">Cant.</th>
              <th style="text-align:right">Valor</th><th>Estado</th>
            </tr></thead>
            <tbody>${faltantes.map(f => `<tr>
              <td>${UI.escapeHtml(tipoMap[f.tipo_id]?.nombre || f.tipo_id)}</td>
              <td style="text-align:right">${f.cantidad}</td>
              <td style="text-align:right;color:var(--danger);font-weight:700">$${Number(f.valor_total).toLocaleString('es-CO')}</td>
              <td><span class="badge ${f.estado === 'descontado' ? 'badge-gray' : f.estado === 'aprobado' ? 'badge-green' : 'badge-orange'}">${f.estado}</span></td>
            </tr>`).join('')}</tbody>
          </table></div>`;
        }
      }
      bodyEl.innerHTML = html;
    } catch (err) {
      bodyEl.innerHTML = `<div class="empty-state"><div class="empty-icon">⚠️</div><div>${UI.escapeHtml(err.message)}</div></div>`;
    }
    UI.setLoading(false);
  }

  // ═══════════════════════════════════════════════════════
  // ARRANQUE
  // ═══════════════════════════════════════════════════════

  document.addEventListener('DOMContentLoaded', init);

  return { navigateTo, closeDrawer };
})();
