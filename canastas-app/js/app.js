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

    // Si hay sesión activa (recarga de página), entrar directo sin pedir PIN de nuevo.
    // Si no hay sesión (tab nuevo o se cerró sesión), mostrar login.
    if (AUTH.isLoggedIn()) {
      await AUTH.refrescarSesion();
      if (AUTH.isLoggedIn()) await _mostrarApp();
      else _mostrarLogin();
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
    // Siempre mostrar el paso 1 (cédula) al volver al login
    document.getElementById('login-form-cedula')?.classList.remove('hidden');
    document.getElementById('login-form-pin')?.classList.add('hidden');
    const errEl = document.getElementById('login-error');
    if (errEl) { errEl.classList.add('hidden'); errEl.textContent = ''; }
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
    // ── Paso 1: validar cédula y mostrar formulario de PIN ──
    document.getElementById('login-form-cedula')?.addEventListener('submit', async e => {
      e.preventDefault();
      const cedula = document.getElementById('login-cedula')?.value.trim();
      const errEl  = document.getElementById('login-error');
      errEl.classList.add('hidden');
      errEl.textContent = '';

      UI.setLoading(true);
      try {
        const usuario = await AUTH.buscarPorCedula(cedula);
        // Mostrar nombre del usuario y pasar al paso del PIN
        document.getElementById('login-nombre-usuario').textContent = usuario.nombre;
        document.getElementById('login-form-cedula').classList.add('hidden');
        document.getElementById('login-form-pin').classList.remove('hidden');
        setTimeout(() => document.getElementById('login-pin')?.focus(), 100);
      } catch (err) {
        errEl.textContent = err.message;
        errEl.classList.remove('hidden');
        document.getElementById('login-cedula')?.select();
      } finally {
        UI.setLoading(false);
      }
    });

    // ── Paso 2: validar PIN e iniciar sesión ──
    document.getElementById('login-form-pin')?.addEventListener('submit', async e => {
      e.preventDefault();
      const cedula = document.getElementById('login-cedula')?.value.trim();
      const pin    = document.getElementById('login-pin')?.value.trim();
      const errEl  = document.getElementById('login-error');
      errEl.classList.add('hidden');
      errEl.textContent = '';

      UI.setLoading(true);
      try {
        await AUTH.login(cedula, pin);
        // Limpiar PIN del campo antes de continuar
        const pinEl = document.getElementById('login-pin');
        if (pinEl) pinEl.value = '';
        await _mostrarApp();
      } catch (err) {
        errEl.textContent = err.message;
        errEl.classList.remove('hidden');
        document.getElementById('login-pin')?.select();
      } finally {
        UI.setLoading(false);
      }
    });

    // ── Volver al paso de cédula ──
    document.getElementById('btn-login-volver')?.addEventListener('click', () => {
      document.getElementById('login-form-pin').classList.add('hidden');
      document.getElementById('login-form-cedula').classList.remove('hidden');
      const errEl = document.getElementById('login-error');
      if (errEl) { errEl.classList.add('hidden'); errEl.textContent = ''; }
      const pinEl = document.getElementById('login-pin');
      if (pinEl) pinEl.value = '';
      setTimeout(() => document.getElementById('login-cedula')?.focus(), 100);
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
      if (seccion === 'movimientos')             await UI_MOVIMIENTOS.render();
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
      <div class="dash-accesos-grid">${accesosHtml}</div>`;
  }

  // ═══════════════════════════════════════════════════════
  // IMPORTAR PROGRAMACIÓN (stub para Fase 2)
  // ═══════════════════════════════════════════════════════

  let _impCliRows = [];

  function _bindImportarFacturacionClientes() {
    const fileInput = document.getElementById('imp-cli-file');
    const fileName  = document.getElementById('imp-cli-file-name');
    const previewEl = document.getElementById('imp-cli-preview');
    const btnProc   = document.getElementById('btn-imp-cli-procesar');
    const btnConf   = document.getElementById('btn-imp-cli-confirmar');
    const btnCanc   = document.getElementById('btn-imp-cli-cancelar');

    if (!fileInput || fileInput._bound) return;
    fileInput._bound = true;

    const reset = () => {
      _impCliRows = [];
      fileInput.value = '';
      if (fileName) fileName.textContent = 'Ningún archivo seleccionado';
      if (btnProc) btnProc.disabled = true;
      previewEl?.classList.add('hidden');
      if (previewEl) previewEl.innerHTML = '';
      btnConf?.classList.add('hidden');
      btnCanc?.classList.add('hidden');
    };

    fileInput.addEventListener('change', () => {
      const f = fileInput.files?.[0];
      if (f) {
        if (fileName) fileName.textContent = f.name;
        if (btnProc) btnProc.disabled = false;
      }
    });

    btnCanc?.addEventListener('click', reset);

    btnProc?.addEventListener('click', async () => {
      const f = fileInput.files?.[0];
      if (!f) return;
      UI.setLoading(true);
      try {
        const buf = await f.arrayBuffer();
        const wb  = XLSX.read(buf, { type: 'array' });
        const ws  = wb.Sheets[wb.SheetNames[0]];
        const raw = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });

        const normH = s => String(s || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        let hIdx = -1, colBatch = -1, colDoc = -1, colNom = -1, colGra = -1, colPeq = -1, colMed = -1;

        for (let i = 0; i < Math.min(raw.length, 20); i++) {
          const row = raw[i].map(normH);
          const b = row.findIndex(c => c === 'batch' || c === 'zona');
          const d = row.findIndex(c => c.includes('documento') || c === 'codigo');
          if (b >= 0 && d >= 0) {
            hIdx = i; colBatch = b; colDoc = d;
            colNom = row.findIndex(c => c.includes('nombre') || c.includes('cliente'));
            colGra = row.findIndex(c => c.includes('grande'));
            colPeq = row.findIndex(c => c.includes('pequen'));
            colMed = row.findIndex(c => c.includes('median'));
            break;
          }
        }

        if (hIdx < 0) {
          throw new Error('No se encontraron las columnas batch y DOCUMENTO en el Excel');
        }

        const map = new Map();
        for (let i = hIdx + 1; i < raw.length; i++) {
          const r = raw[i];
          const zona = String(r[colBatch] || '').trim();
          const doc  = String(r[colDoc]   || '').trim();
          const nom  = colNom >= 0 ? String(r[colNom] || '').trim() : '';
          if (!zona || !doc || normH(zona).includes('total') || normH(doc).includes('total')) continue;

          const gra = colGra >= 0 ? (parseInt(r[colGra], 10) || 0) : 0;
          const peq = colPeq >= 0 ? (parseInt(r[colPeq], 10) || 0) : 0;
          const med = colMed >= 0 ? (parseInt(r[colMed], 10) || 0) : 0;

          const key = `${zona}|${doc}`;
          const prev = map.get(key);
          if (!prev) {
            map.set(key, { zona, cliente_codigo: doc, cliente_nombre: nom || doc, grandes: gra, pequenas: peq, medianas: med });
          } else {
            prev.grandes  += gra;
            prev.pequenas += peq;
            prev.medianas += med;
          }
        }

        _impCliRows = [...map.values()];
        if (!_impCliRows.length) throw new Error('No se encontraron filas válidas de clientes');

        const porZona = {};
        let totG = 0, totP = 0;
        _impCliRows.forEach(r => {
          if (!porZona[r.zona]) porZona[r.zona] = { clientes: 0, g: 0, p: 0 };
          porZona[r.zona].clientes++;
          porZona[r.zona].g += r.grandes;
          porZona[r.zona].p += r.pequenas;
          totG += r.grandes;
          totP += r.pequenas;
        });

        previewEl.innerHTML = `
          <div style="font-size:.85rem;font-weight:700;margin-bottom:.5rem">
            Resumen: ${_impCliRows.length} clientes · Grandes: ${totG} · Pequeñas: ${totP}
          </div>
          <div class="table-wrapper" style="max-height:220px;overflow-y:auto">
            <table class="data-table" style="font-size:.8rem">
              <thead><tr><th>Batch / Zona</th><th style="text-align:right">Clientes</th><th style="text-align:right">Grandes</th><th style="text-align:right">Pequeñas</th></tr></thead>
              <tbody>${Object.entries(porZona).map(([z, v]) => `<tr>
                <td style="font-family:monospace;font-weight:700">${UI.escapeHtml(z)}</td>
                <td style="text-align:right">${v.clientes}</td>
                <td style="text-align:right">${v.g}</td>
                <td style="text-align:right">${v.p}</td>
              </tr>`).join('')}</tbody>
            </table>
          </div>`;
        previewEl.classList.remove('hidden');
        btnConf?.classList.remove('hidden');
        btnCanc?.classList.remove('hidden');
      } catch (err) {
        UI.toast('Error al procesar Excel: ' + err.message, 'error');
      }
      UI.setLoading(false);
    });

    btnConf?.addEventListener('click', async () => {
      const fecha = document.getElementById('imp-cli-fecha')?.value;
      if (!fecha) { UI.toast('Selecciona la fecha de operación', 'error'); return; }
      if (!_impCliRows.length) return;

      UI.setLoading(true);
      try {
        await DB.api('DELETE', `/facturacion_cliente?fecha_operacion=eq.${encodeURIComponent(fecha)}`);
        const payload = _impCliRows.map(r => ({ fecha_operacion: fecha, ...r }));
        for (let i = 0; i < payload.length; i += 100) {
          await DB.api('POST', '/facturacion_cliente', payload.slice(i, i + 100));
        }
        UI.toast(`✓ ${payload.length} clientes guardados para ${fecha}`, 'success');
        reset();
      } catch (err) {
        UI.toast('Error al guardar: ' + err.message, 'error');
      }
      UI.setLoading(false);
    });
  }

  async function _renderImportarProgramacion() {
    // Poner fecha de operación = mañana por defecto
    const fechaInput = document.getElementById('imp-fecha-operacion');
    if (fechaInput && !fechaInput.value) {
      const manana = new Date();
      manana.setDate(manana.getDate() + 1);
      const m = manana;
      fechaInput.value = `${m.getFullYear()}-${String(m.getMonth()+1).padStart(2,'0')}-${String(m.getDate()).padStart(2,'0')}`;
    }
    const fechaCliInput = document.getElementById('imp-cli-fecha');
    if (fechaCliInput && !fechaCliInput.value) {
      fechaCliInput.value = fechaInput?.value || UI.hoyLocal();
    }
    _bindImportarFacturacionClientes();

    // Cargar historial de importaciones
    await _renderHistorialImportaciones();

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

  function _normHeader(val) {
    return String(val ?? '')
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  function _detectarHojaYFormato(wb) {
    // 1. Intentar detectar formato consolidado (Etiquetas de fila / Zona + Cubeta Grande / Pequeña / Cantidad)
    //    o formato detallado (BATCH + CAJA_REAL) en cualquiera de las hojas.
    const hojasOrdenadas = [
      ...wb.SheetNames.filter(n => n.toUpperCase().includes('INFORMACION')),
      ...wb.SheetNames.filter(n => !n.toUpperCase().includes('INFORMACION')),
    ];

    for (const nombre of hojasOrdenadas) {
      const ws = wb.Sheets[nombre];
      const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
      if (!matrix.length) continue;

      const maxScan = Math.min(matrix.length, 20);
      for (let r = 0; r < maxScan; r++) {
        const headers = matrix[r].map(_normHeader);

        // Formato detallado: BATCH + CAJA_REAL
        const idxBatch = headers.indexOf('batch');
        const idxCaja  = headers.indexOf('caja_real');
        if (idxBatch !== -1 && idxCaja !== -1) {
          return { tipo: 'detallado', hojaNombre: nombre, headerRow: r, headers, matrix };
        }

        // Formato consolidado: columna de zona + al menos una columna de cubeta/cantidad
        const idxZona = headers.findIndex(h =>
          h === 'etiquetas de fila' || h === 'etiqueta de fila' ||
          h === 'zona' || h === 'zonas' || h === 'batch' || h === 'ruta'
        );
        const idxGrande  = headers.findIndex(h => h.includes('grande'));
        const idxMediana = headers.findIndex(h => h.includes('mediana'));
        const idxPequena = headers.findIndex(h => h.includes('pequena'));
        const idxCant    = headers.findIndex(h => h === 'cantidad' || h === 'total' || h === 'cubetas' || h === 'canastillas');

        if (idxZona !== -1 && (idxGrande !== -1 || idxMediana !== -1 || idxPequena !== -1 || idxCant !== -1)) {
          const idxCliente = headers.findIndex(h => h.includes('nombre') || h === 'nombre_cliente' || h === 'cliente');
          return {
            tipo: 'consolidado',
            hojaNombre: nombre,
            headerRow: r,
            matrix,
            cols: { idxZona, idxGrande, idxMediana, idxPequena, idxCant, idxCliente },
          };
        }
      }
    }
    return null;
  }

  async function _procesarExcelProgramacion(archivo) {
    UI.setLoading(true);
    try {
      const buffer = await archivo.arrayBuffer();
      const wb     = XLSX.read(buffer, { type: 'array' });

      const detectado = _detectarHojaYFormato(wb);
      if (!detectado) {
        UI.toast('No se encontraron columnas válidas. Usa el Excel por zona (Etiquetas de fila, Cubeta Grande/Pequeña) o la hoja INFORMACION.', 'error');
        UI.setLoading(false);
        return;
      }

      const { tipo, hojaNombre, headerRow, matrix } = detectado;
      const zonas   = await DB.getZonas();
      const tipoMap = {};
      zonas.forEach(z => { tipoMap[z.codigo] = z.tipo_id; });

      const porZona = {};
      const errores = [];
      let resumen   = [];
      let totalFilasLeidas = 0;

      if (tipo === 'consolidado') {
        const { idxZona, idxGrande, idxMediana, idxPequena, idxCant, idxCliente } = detectado.cols;

        for (let r = headerRow + 1; r < matrix.length; r++) {
          const row = matrix[r];
          if (!row || !row.length) continue;

          const zonaRaw = String(row[idxZona] ?? '').trim();
          if (!zonaRaw) continue;

          const zonaNorm = _normHeader(zonaRaw);
          if (zonaNorm.startsWith('total') || zonaNorm.startsWith('suma') || zonaNorm === '(en blanco)') {
            continue; // Ignorar fila de Total general
          }

          totalFilasLeidas++;
          const qGrande  = idxGrande  !== -1 ? (parseInt(row[idxGrande],  10) || 0) : 0;
          const qMediana = idxMediana !== -1 ? (parseInt(row[idxMediana], 10) || 0) : 0;
          const qPequena = idxPequena !== -1 ? (parseInt(row[idxPequena], 10) || 0) : 0;
          const qCant    = idxCant    !== -1 ? (parseInt(row[idxCant],    10) || 0) : 0;

          let tipoId = tipoMap[zonaRaw] || null;
          let cantidad = 0;

          if (idxGrande !== -1 || idxMediana !== -1 || idxPequena !== -1) {
            cantidad = qGrande + qMediana + qPequena;
            if (qGrande > 0 && qMediana === 0 && qPequena === 0) tipoId = 'grande';
            else if (qPequena > 0 && qGrande === 0 && qMediana === 0) tipoId = 'pequena';
            else if (qMediana > 0 && qGrande === 0 && qPequena === 0) tipoId = 'mediana';
            else if (cantidad > 0 && !tipoId) {
              // Si mezcla tipos en la misma fila, usar el predominante
              if (qPequena >= qGrande && qPequena >= qMediana) tipoId = 'pequena';
              else if (qGrande >= qMediana) tipoId = 'grande';
              else tipoId = 'mediana';
            }
          } else {
            cantidad = qCant;
          }

          if (cantidad <= 0) continue;

          const nombreCliente = (idxCliente !== undefined && idxCliente >= 0)
            ? String(row[idxCliente] ?? '').trim()
            : null;

          if (porZona[zonaRaw]) {
            porZona[zonaRaw].cantidad += cantidad;
            if (nombreCliente) {
              porZona[zonaRaw].clientes.push({ nombre: nombreCliente, grandes: qGrande, pequenas: qPequena, medianas: qMediana, cantidad });
            }
          } else {
            porZona[zonaRaw] = {
              cantidad,
              tipo_id: tipoId,
              filas: [],
              clientes: nombreCliente ? [{ nombre: nombreCliente, grandes: qGrande, pequenas: qPequena, medianas: qMediana, cantidad }] : [],
            };
          }
        }

        resumen = Object.entries(porZona).map(([zona, data]) => ({
          zona,
          cantidad: data.cantidad,
          tipo_id:  data.tipo_id,
          sinTipo:  !data.tipo_id,
        }));
      } else {
        // Formato detallado (hoja INFORMACION con BATCH y CAJA_REAL)
        const origHeaders = matrix[headerRow].map(h => String(h ?? '').trim().toUpperCase());
        const dataRows = matrix.slice(headerRow + 1).filter(r => r.some(cell => String(cell ?? '').trim() !== ''));
        totalFilasLeidas = dataRows.length;

        dataRows.forEach((row, i) => {
          const f = {};
          origHeaders.forEach((h, idx) => { if (h) f[h] = row[idx] ?? ''; });

          const zona     = String(f['BATCH'] || '').trim();
          const cajaReal = String(f['CAJA_REAL'] || '').trim();
          if (!zona)     { errores.push(`Fila ${headerRow + i + 2}: sin zona (batch)`); return; }
          if (!cajaReal) { errores.push(`Fila ${headerRow + i + 2}: sin CAJA_REAL`);    return; }
          if (!porZona[zona]) porZona[zona] = { cajas: [], filas: [] };
          if (porZona[zona].cajas.includes(cajaReal)) {
            errores.push(`Fila ${headerRow + i + 2}: CAJA_REAL duplicada ${cajaReal}`);
            return;
          }
          porZona[zona].cajas.push(cajaReal);
          porZona[zona].filas.push(f);
        });

        resumen = Object.entries(porZona).map(([zona, data]) => ({
          zona,
          cantidad: data.cajas.length,
          tipo_id:  tipoMap[zona] || null,
          sinTipo:  !tipoMap[zona],
        }));
      }

      if (!resumen.length) {
        UI.toast('No se encontraron zonas con canastillas en el archivo', 'error');
        UI.setLoading(false);
        return;
      }

      const sinTipo       = resumen.filter(r => r.sinTipo);
      const totalGrandes  = resumen.filter(r => r.tipo_id === 'grande').reduce((s, r) => s + r.cantidad, 0);
      const totalMedianas = resumen.filter(r => r.tipo_id === 'mediana').reduce((s, r) => s + r.cantidad, 0);
      const totalPequenas = resumen.filter(r => r.tipo_id === 'pequena').reduce((s, r) => s + r.cantidad, 0);
      const totalGeneral  = resumen.reduce((s, r) => s + r.cantidad, 0);

      // Mostrar preview
      const prevEl  = document.getElementById('imp-preview');
      const btnConf = document.getElementById('btn-imp-confirmar');
      const btnCanc = document.getElementById('btn-imp-cancelar');

      if (prevEl) {
        prevEl.classList.remove('hidden');
        prevEl.innerHTML = `
          <div class="card">
            <div class="card-title">Resumen del archivo · ${UI.escapeHtml(hojaNombre)}</div>
            <div style="display:flex;gap:1rem;flex-wrap:wrap;margin-bottom:1rem">
              <div class="kpi-card" style="border-left-color:var(--brand);flex:1;min-width:110px">
                <div class="kpi-label">Zonas</div>
                <div class="kpi-value">${resumen.length}</div>
              </div>
              <div class="kpi-card" style="border-left-color:var(--success);flex:1;min-width:110px">
                <div class="kpi-label">Total canastillas</div>
                <div class="kpi-value">${totalGeneral.toLocaleString()}</div>
              </div>
              ${totalGrandes ? `<div class="kpi-card" style="border-left-color:#2563eb;flex:1;min-width:110px">
                <div class="kpi-label">Grandes</div>
                <div class="kpi-value">${totalGrandes.toLocaleString()}</div>
              </div>` : ''}
              ${totalMedianas ? `<div class="kpi-card" style="border-left-color:#7c3aed;flex:1;min-width:110px">
                <div class="kpi-label">Medianas</div>
                <div class="kpi-value">${totalMedianas.toLocaleString()}</div>
              </div>` : ''}
              ${totalPequenas ? `<div class="kpi-card" style="border-left-color:#059669;flex:1;min-width:110px">
                <div class="kpi-label">Pequeñas</div>
                <div class="kpi-value">${totalPequenas.toLocaleString()}</div>
              </div>` : ''}
              ${sinTipo.length ? `<div class="kpi-card" style="border-left-color:var(--warning);flex:1;min-width:110px">
                <div class="kpi-label">Sin tipo</div>
                <div class="kpi-value">${sinTipo.length}</div>
              </div>` : ''}
              ${errores.length ? `<div class="kpi-card" style="border-left-color:var(--danger);flex:1;min-width:110px">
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

            <div class="table-wrapper" style="max-height:380px;overflow-y:auto">
              <table class="data-table" style="font-size:.8rem">
                <thead><tr>
                  <th>Zona</th>
                  <th>Cliente</th>
                  <th style="text-align:right">Grandes</th>
                  <th style="text-align:right">Pequeñas</th>
                  <th style="text-align:right">Total</th>
                  <th>Tipo</th>
                </tr></thead>
                <tbody>${resumen.map(r => {
                  const tipos = { grande:'Grande (Alpina)', mediana:'Mediana (Alpina)', pequena:'Pequeña (TYM)' };
                  const tipoHtml = r.tipo_id ? tipos[r.tipo_id] || r.tipo_id : '<span style="color:var(--warning)">⚠️ Sin tipo</span>';
                  const clientes = porZona[r.zona]?.clientes || [];
                  if (clientes.length > 0) {
                    // Filas de clientes + fila de total
                    const filasCli = clientes.map((c, i) => `<tr style="background:${i % 2 === 0 ? '#fff' : 'var(--gray-50)'}">
                      <td style="font-family:monospace;font-weight:700;color:var(--gray-500);font-size:.75rem">${i === 0 ? UI.escapeHtml(r.zona) : ''}</td>
                      <td style="font-size:.78rem">${UI.escapeHtml(c.nombre)}</td>
                      <td style="text-align:right">${c.grandes || 0}</td>
                      <td style="text-align:right">${c.pequenas || 0}</td>
                      <td style="text-align:right">${c.cantidad}</td>
                      <td>${i === 0 ? tipoHtml : ''}</td>
                    </tr>`).join('');
                    const filaTot = `<tr style="background:var(--brand-light);font-weight:800;border-top:2px solid var(--border)">
                      <td style="font-family:monospace">${UI.escapeHtml(r.zona)}</td>
                      <td style="font-size:.78rem;color:var(--gray-600)">Total zona (${clientes.length} clientes)</td>
                      <td style="text-align:right">${clientes.reduce((s,c)=>s+(c.grandes||0),0)}</td>
                      <td style="text-align:right">${clientes.reduce((s,c)=>s+(c.pequenas||0),0)}</td>
                      <td style="text-align:right">${r.cantidad}</td>
                      <td>${tipoHtml}</td>
                    </tr>`;
                    return filasCli + filaTot;
                  }
                  // Sin clientes: fila simple
                  return `<tr>
                    <td style="font-family:monospace;font-weight:700">${UI.escapeHtml(r.zona)}</td>
                    <td style="color:var(--gray-400);font-size:.78rem">—</td>
                    <td style="text-align:right"></td>
                    <td style="text-align:right"></td>
                    <td style="text-align:right;font-weight:700">${r.cantidad}</td>
                    <td>${tipoHtml}</td>
                  </tr>`;
                }).join('')}</tbody>
              </table>
            </div>
          </div>`;

        prevEl.dataset.resumen = JSON.stringify(resumen);
        prevEl.dataset.porZona = JSON.stringify(Object.entries(porZona).map(([z, d]) => ({
          zona: z, filas: d.filas || [],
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
        const pzData = porZonaEntries.find(([z]) => z === r.zona);
        const clientesZona = pzData?.[1]?.clientes || [];
        // Concatenar nombres de clientes de la zona para mostrar en el tablero
        const nombresClientes = clientesZona.length
          ? clientesZona.map(c => c.nombre).filter(Boolean).join(' / ')
          : null;

        await DB.api('POST',
          '/programacion_zona?on_conflict=fecha_operacion,zona',
          {
            importacion_id:      importacionId,
            fecha_operacion:     fecha,
            zona:                r.zona,
            tipo_id:             r.tipo_id || 'pequena',  // fallback
            cantidad_programada: r.cantidad,
            estado:              'programada',
            nombre_cliente:      nombresClientes,
          },
          { Prefer: 'resolution=merge-duplicates,return=representation' }
        );
      }

      // 3. Insertar detalle en lotes de 500 (solo si viene formato detallado)
      const todasLasFilas = porZonaEntries.flatMap(([zona, data]) =>
        (data.filas || []).map(f => ({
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

      if (todasLasFilas.length) {
        const LOTE = 500;
        for (let i = 0; i < todasLasFilas.length; i += LOTE) {
          await DB.api('POST', '/importacion_detalle', todasLasFilas.slice(i, i + LOTE));
        }
      }

      const totalCanastillas = resumen.reduce((s, r) => s + r.cantidad, 0);
      UI.toast(`✓ Programación importada: ${resumen.length} zonas, ${totalCanastillas.toLocaleString()} canastillas`, 'success');

      // Limpiar formulario
      document.getElementById('imp-preview')?.classList.add('hidden');
      document.getElementById('btn-imp-confirmar')?.classList.add('hidden');
      document.getElementById('btn-imp-cancelar')?.classList.add('hidden');
      document.getElementById('imp-file').value = '';
      document.getElementById('imp-file-name').textContent = 'Ningún archivo seleccionado';
      const btnP = document.getElementById('btn-imp-procesar');
      if (btnP) btnP.disabled = true;

      await _renderHistorialImportaciones();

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
    // No cerrar al tocar el fondo — el usuario toca por fuera sin querer en tablet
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

  async function _renderHistorialImportaciones() {
    const histEl = document.getElementById('imp-historial');
    if (!histEl) return;

    try {
      const [imps, usuarios] = await Promise.all([
        DB.api('GET', '/importaciones?order=created_at.desc&limit=30'),
        DB.getUsuarios(),
      ]);

      if (!imps || !imps.length) {
        histEl.innerHTML = `<p class="text-muted text-sm">Todavía no hay archivos importados.</p>`;
        return;
      }

      const userMap = {};
      usuarios.forEach(u => { userMap[u.id] = u.nombre; });

      histEl.innerHTML = `
        <div class="table-wrapper">
          <table class="data-table" style="font-size:.82rem">
            <thead>
              <tr>
                <th>Fecha op.</th>
                <th>Archivo</th>
                <th style="text-align:right">Zonas</th>
                <th style="text-align:right">Canastillas</th>
                <th>Cargado por</th>
                <th style="text-align:center">Detalle</th>
              </tr>
            </thead>
            <tbody>
              ${imps.map(imp => {
                const fechaCargue = imp.created_at
                  ? new Date(imp.created_at).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' })
                  : '—';
                const quien = _abrevNombre(userMap[imp.usuario_id] || '—');
                return `<tr>
                  <td style="font-weight:700;white-space:nowrap">${UI.escapeHtml(imp.fecha_operacion || '—')}</td>
                  <td>${UI.escapeHtml(imp.nombre_archivo || '—')}<div class="text-muted" style="font-size:.72rem">${UI.escapeHtml(fechaCargue)}</div></td>
                  <td style="text-align:right;font-weight:700">${imp.total_zonas ?? 0}</td>
                  <td style="text-align:right;font-weight:700">${Number(imp.total_filas || 0).toLocaleString('es-CO')}</td>
                  <td>${UI.escapeHtml(quien)}</td>
                  <td style="text-align:center">
                    <button type="button" class="btn btn-secondary btn-sm" onclick="APP.verDetalleImportacion('${imp.id}')">Ver</button>
                  </td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>`;
    } catch (err) {
      histEl.innerHTML = `<p style="color:var(--danger)">${UI.escapeHtml(err.message)}</p>`;
    }
  }

  async function verDetalleImportacion(importacionId) {
    UI.setLoading(true);
    try {
      const [zonasProg, tipos] = await Promise.all([
        DB.api('GET', `/programacion_zona?importacion_id=eq.${encodeURIComponent(importacionId)}&order=zona.asc`),
        DB.getTipos(),
      ]);
      const tipoMap = {};
      tipos.forEach(t => { tipoMap[t.id] = t; });
      const total = (zonasProg || []).reduce((s, z) => s + (z.cantidad_programada || 0), 0);

      UI.setLoading(false);
      UI.openDrawer('Zonas cargadas', () => `
        ${!(zonasProg && zonasProg.length)
          ? '<p class="text-muted text-sm">No hay zonas asociadas a esta importación (puede haber sido reemplazada por una carga posterior de la misma fecha).</p>'
          : `<div class="table-wrapper">
               <table class="data-table" style="font-size:.82rem">
                 <thead><tr><th>Zona</th><th>Tipo</th><th style="text-align:right">Cant.</th><th>Estado</th></tr></thead>
                 <tbody>
                   ${zonasProg.map(z => `<tr>
                     <td style="font-family:monospace;font-weight:700">${UI.escapeHtml(z.zona)}</td>
                     <td>${UI.escapeHtml(tipoMap[z.tipo_id]?.nombre || z.tipo_id)}</td>
                     <td style="text-align:right;font-weight:700">${z.cantidad_programada}</td>
                     <td>${UI.escapeHtml(z.estado || '')}</td>
                   </tr>`).join('')}
                   <tr style="font-weight:800;background:var(--gray-100)">
                     <td colspan="2">Total (${zonasProg.length} zonas)</td>
                     <td style="text-align:right">${total.toLocaleString('es-CO')}</td>
                     <td></td>
                   </tr>
                 </tbody>
               </table>
             </div>`}
      `, null);
    } catch (err) {
      UI.setLoading(false);
      UI.toast('Error al cargar detalle: ' + err.message, 'error');
    }
  }

  document.addEventListener('DOMContentLoaded', init);

  return { navigateTo, closeDrawer, verDetalleImportacion };
})();
