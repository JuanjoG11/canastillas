/**
 * ui-tablero.js — Tablero de zonas del día + Verificación de arrumes
 * Control de Canastillas TYM · Fase 2
 *
 * Estados de zona: programada → con_novedad → liberada → cargada
 * Solo el despachador (y admin/jefe) puede liberar zonas.
 */

const UI_TABLERO = (() => {

  const ESTADO_LABEL = {
    programada:   'Programada',
    con_novedad:  'Con novedad',
    liberada:     'Liberada',
    cargada:      'Cargada',
  };
  const ESTADO_CLASS = {
    programada:  'zona-programada',
    con_novedad: 'zona-con-novedad',
    liberada:    'zona-liberada',
    cargada:     'zona-cargada',
  };
  const TIPO_LABEL = {
    grande:          'Grande · Alpina',
    mediana:         'Mediana · Alpina',
    pequena:         'Pequeña · TYM',
    pequena_naranja: 'Pequeña Naranja · TYM',
    pequena_negra:   'Pequeña Negra · TYM',
    carreta:         'Carreta',
  };

  // Tipos disponibles para seleccionar como "reemplazado por"
  const TODOS_LOS_TIPOS = [
    { id: 'grande',          label: 'Grande · Alpina'         },
    { id: 'mediana',         label: 'Mediana · Alpina'        },
    { id: 'pequena',         label: 'Pequeña · TYM'           },
    { id: 'pequena_naranja', label: 'Pequeña Naranja · TYM'   },
    { id: 'pequena_negra',   label: 'Pequeña Negra · TYM'     },
    { id: 'carreta',         label: 'Carreta'                 },
  ];

  let _fecha = null;
  let _programacion = [];
  let _verificaciones = {};
  let _tipos = {};
  let _filtroTexto = '';
  let _filtroEstado = '';
  let _filtroTipo = '';

  // ═══════════════════════════════════════════════════════
  // RENDER PRINCIPAL
  // ═══════════════════════════════════════════════════════

  async function render() {
    const bodyEl = document.getElementById('tablero-body');
    if (!bodyEl) return;

    UI.setLoading(true);
    try {
      // Tipos
      const tipos = await DB.getTipos();
      tipos.forEach(t => { _tipos[t.id] = t; });

      // Buscar fechas disponibles (al despachador solo se le muestran fechas >= hoy)
      const todasFechas = await DB_PROG.getFechasConProgramacion();
      const esAdminOJefe = AUTH.tieneAlgunRol('administrador', 'jefe_logistico');
      const d = new Date();
      const hoyLocal = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const fechas = esAdminOJefe ? todasFechas : todasFechas.filter(f => f >= hoyLocal);

      if (!fechas.length) {
        bodyEl.innerHTML = `
          <div class="empty-state">
            <div class="empty-icon">📋</div>
            <div class="empty-title">${todasFechas.length ? 'Sin programación para hoy' : 'Sin programación cargada'}</div>
            <div class="empty-sub">El facturador debe importar el Excel de Separación Amigable para hoy primero.</div>
            ${AUTH.tieneAlgunRol('facturador','administrador')
              ? `<button class="btn btn-primary" onclick="APP.navigateTo('importar-programacion')">
                   📂 Ir a importar programación
                 </button>`
              : ''}
          </div>`;
        UI.setLoading(false);
        return;
      }

      // Selector de fecha
      if (!_fecha || !fechas.includes(_fecha)) _fecha = fechas[0];

      const fechaSelector = `
        <div style="display:flex;align-items:center;gap:.75rem;flex-wrap:wrap;margin-bottom:1.25rem">
          <label style="font-weight:700;color:var(--gray-700)">Fecha de operación:</label>
          <select id="tablero-fecha-sel" class="form-control" style="max-width:200px">
            ${fechas.map(f => `<option value="${f}" ${f === _fecha ? 'selected' : ''}>${_fmtFecha(f)}</option>`).join('')}
          </select>
        </div>`;

      bodyEl.innerHTML = fechaSelector + `<div id="tablero-zonas-contenido"></div>`;

      document.getElementById('tablero-fecha-sel')?.addEventListener('change', async e => {
        _fecha = e.target.value;
        await _renderZonas();
      });

      await _renderZonas();

    } catch (err) {
      bodyEl.innerHTML = `<div class="empty-state"><div class="empty-icon">⚠️</div><div>${UI.escapeHtml(err.message)}</div></div>`;
    }
    UI.setLoading(false);
  }

  async function _renderZonas() {
    const contenidoEl = document.getElementById('tablero-zonas-contenido');
    if (!contenidoEl) return;
    contenidoEl.innerHTML = `<div class="text-muted text-sm" style="padding:1rem">Cargando zonas...</div>`;

    UI.setLoading(true);
    try {
      _programacion = await DB_PROG.getProgramacionPorFecha(_fecha);

      if (!_programacion.length) {
        contenidoEl.innerHTML = `
          <div class="empty-state">
            <div class="empty-icon">📭</div>
            <div class="empty-title">Sin zonas para esta fecha</div>
          </div>`;
        UI.setLoading(false);
        return;
      }

      // Cargar verificaciones (ordenadas desc: conservar la más reciente por zona)
      const verifs = await DB_PROG.getVerificacionesPorFecha(_fecha);
      _verificaciones = {};
      verifs.forEach(v => {
        if (!_verificaciones[v.programacion_id]) _verificaciones[v.programacion_id] = v;
      });

      // Resumen de estados
      const conteos = { programada: 0, con_novedad: 0, liberada: 0, cargada: 0 };
      _programacion.forEach(z => { conteos[z.estado] = (conteos[z.estado] || 0) + 1; });
      const total = _programacion.length;
      const totalCanastillas = _programacion.reduce((s, z) => s + z.cantidad_programada, 0);

      const resumenHtml = `
        <div class="kpi-row" style="margin-bottom:1.25rem">
          <div class="kpi-card" style="border-left-color:var(--brand)">
            <div class="kpi-label">Total zonas</div>
            <div class="kpi-value">${total}</div>
          </div>
          <div class="kpi-card" style="border-left-color:var(--success)">
            <div class="kpi-label">Liberadas</div>
            <div class="kpi-value">${conteos.liberada}</div>
          </div>
          <div class="kpi-card" style="border-left-color:var(--warning)">
            <div class="kpi-label">Con novedad</div>
            <div class="kpi-value">${conteos.con_novedad}</div>
          </div>
          <div class="kpi-card" style="border-left-color:var(--gray-400)">
            <div class="kpi-label">Programadas</div>
            <div class="kpi-value">${conteos.programada}</div>
          </div>
          <div class="kpi-card" style="border-left-color:var(--brand)">
            <div class="kpi-label">Total canastillas</div>
            <div class="kpi-value">${totalCanastillas.toLocaleString()}</div>
          </div>
        </div>`;

      // Buscador y filtros
      const filtrosHtml = `
        <div class="card" style="padding:.875rem 1rem;margin-bottom:1rem">
          <div style="display:flex;gap:.625rem;flex-wrap:wrap;align-items:center">
            <div style="flex:1 1 220px;min-width:180px">
              <input id="tablero-buscador" type="search" class="form-control"
                placeholder="🔍 Buscar por zona, tipo o estado..."
                value="${UI.escapeHtml(_filtroTexto)}" autocomplete="off" />
            </div>
            <select id="tablero-filtro-estado" class="form-control" style="flex:0 1 170px;min-width:140px">
              <option value="">Todos los estados</option>
              <option value="programada" ${_filtroEstado === 'programada' ? 'selected' : ''}>Programada</option>
              <option value="con_novedad" ${_filtroEstado === 'con_novedad' ? 'selected' : ''}>Con novedad</option>
              <option value="liberada" ${_filtroEstado === 'liberada' ? 'selected' : ''}>Liberada</option>
              <option value="cargada" ${_filtroEstado === 'cargada' ? 'selected' : ''}>Cargada</option>
            </select>
            <select id="tablero-filtro-tipo" class="form-control" style="flex:0 1 170px;min-width:140px">
              <option value="">Todos los tipos</option>
              <option value="grande" ${_filtroTipo === 'grande' ? 'selected' : ''}>Grande · Alpina</option>
              <option value="mediana" ${_filtroTipo === 'mediana' ? 'selected' : ''}>Mediana · Alpina</option>
              <option value="pequena" ${_filtroTipo === 'pequena' ? 'selected' : ''}>Pequeña · TYM</option>
              <option value="pequena_naranja" ${_filtroTipo === 'pequena_naranja' ? 'selected' : ''}>Pequeña Naranja · TYM</option>
              <option value="pequena_negra" ${_filtroTipo === 'pequena_negra' ? 'selected' : ''}>Pequeña Negra · TYM</option>
            </select>
            <button id="tablero-btn-limpiar" type="button" class="btn btn-secondary btn-sm ${(_filtroTexto || _filtroEstado || _filtroTipo) ? '' : 'hidden'}">
              ✕ Limpiar
            </button>
          </div>
          <div id="tablero-filtro-count" class="text-muted text-sm" style="margin-top:.5rem"></div>
        </div>`;

      contenidoEl.innerHTML = resumenHtml + filtrosHtml + `
        <div class="table-wrapper">
          <table class="data-table">
            <thead>
              <tr>
                <th>Zona</th>
                <th>Tipo · Cliente</th>
                <th style="text-align:right">Programado</th>
                <th style="text-align:right">Contado · Dif.</th>
                <th>Estado</th>
                <th style="text-align:center;min-width:110px">Acción</th>
              </tr>
            </thead>
            <tbody id="tablero-tbody"></tbody>
          </table>
        </div>`;

      _bindFiltros();
      _aplicarFiltros();

    } catch (err) {
      contenidoEl.innerHTML = `<p style="color:var(--danger);padding:1rem">${UI.escapeHtml(err.message)}</p>`;
    }
    UI.setLoading(false);
  }

  function _bindFiltros() {
    const buscadorEl = document.getElementById('tablero-buscador');
    const estadoEl   = document.getElementById('tablero-filtro-estado');
    const tipoEl     = document.getElementById('tablero-filtro-tipo');
    const limpiarEl  = document.getElementById('tablero-btn-limpiar');

    buscadorEl?.addEventListener('input', e => {
      _filtroTexto = e.target.value;
      _aplicarFiltros();
    });

    estadoEl?.addEventListener('change', e => {
      _filtroEstado = e.target.value;
      _aplicarFiltros();
    });

    tipoEl?.addEventListener('change', e => {
      _filtroTipo = e.target.value;
      _aplicarFiltros();
    });

    limpiarEl?.addEventListener('click', () => {
      _filtroTexto = '';
      _filtroEstado = '';
      _filtroTipo = '';
      if (buscadorEl) buscadorEl.value = '';
      if (estadoEl) estadoEl.value = '';
      if (tipoEl) tipoEl.value = '';
      _aplicarFiltros();
    });
  }

  function _aplicarFiltros() {
    const tbodyEl   = document.getElementById('tablero-tbody');
    const countEl   = document.getElementById('tablero-filtro-count');
    const limpiarEl = document.getElementById('tablero-btn-limpiar');
    if (!tbodyEl) return;

    const q = _normalizar(_filtroTexto);
    const hayFiltro = !!(q || _filtroEstado || _filtroTipo);

    if (limpiarEl) limpiarEl.classList.toggle('hidden', !hayFiltro);

    const filtradas = _programacion.filter(z => {
      const tipo = _tipos[z.tipo_id] || {};
      const tId  = z.tipo_id || tipo.id || '';
      if (_filtroEstado && z.estado !== _filtroEstado) return false;
      if (_filtroTipo && tId !== _filtroTipo) return false;
      if (q) {
        const estadoLabel = ESTADO_LABEL[z.estado] || z.estado || '';
        const tipoNombre  = tipo.nombre || tId;
        const campos = _normalizar(`${z.zona} ${tipoNombre} ${estadoLabel} ${z.cantidad_programada}`);
        if (!campos.includes(q)) return false;
      }
      return true;
    });

    if (countEl) {
      countEl.textContent = hayFiltro
        ? `Mostrando ${filtradas.length} de ${_programacion.length} zonas`
        : '';
    }

    if (!filtradas.length) {
      tbodyEl.innerHTML = `
        <tr>
          <td colspan="6" style="text-align:center;padding:2rem;color:var(--gray-500)">
            No se encontraron zonas con ese filtro.
          </td>
        </tr>`;
      return;
    }

    const puedeVerificar = AUTH.tieneAlgunRol('despachador','administrador','jefe_logistico');
    tbodyEl.innerHTML = filtradas.map(z => _buildFila(z, puedeVerificar)).join('');
  }

  function _buildFila(z, puedeVerificar) {
    const v = _verificaciones[z.id];
    const tipo = _tipos[z.tipo_id] || {};
    const estadoClass = ESTADO_CLASS[z.estado] || '';
    const estadoLabel = ESTADO_LABEL[z.estado] || z.estado;

    // Conteo verificado
    let conteoHtml = '<span class="text-muted">—</span>';
    if (v) {
      const tId = z.tipo_id || tipo.id;
      const contado = tId === 'grande'  ? v.conteo_grandes
                    : tId === 'mediana' ? v.conteo_medianas
                    : v.conteo_pequenas; // pequena, pequena_naranja, pequena_negra
      const dif = contado - z.cantidad_programada;
      const difHtml = dif === 0
        ? `<span style="color:var(--success);font-weight:700">✓ 0</span>`
        : `<span style="color:var(--danger);font-weight:700">${dif > 0 ? '+' : ''}${dif}</span>`;
      conteoHtml = `${contado} ${difHtml}`;
      if (v.es_sustitucion) conteoHtml += ` <span class="badge badge-blue" style="font-size:.65rem">Sust.</span>`;
    }

    // Botones según estado y rol
    let accionesHtml = '';
    if (puedeVerificar && z.estado !== 'cargada') {
      accionesHtml = `
        <button class="btn btn-secondary btn-sm" onclick="UI_TABLERO.abrirVerificacion('${z.id}')">
          ${z.estado === 'liberada' ? '✓ Ver' : '📋 Verificar'}
        </button>`;
    }

    return `<tr>
      <td style="font-family:monospace;font-weight:800;font-size:1rem">${UI.escapeHtml(z.zona)}</td>
      <td>
        ${UI.escapeHtml(tipo.nombre || z.tipo_id)}
        ${z.nombre_cliente ? `<div style="font-size:.75rem;color:var(--gray-500);margin-top:1px">${UI.escapeHtml(z.nombre_cliente)}</div>` : ''}
      </td>
      <td style="text-align:right;font-weight:700">${z.cantidad_programada}</td>
      <td style="text-align:right">${conteoHtml}</td>
      <td><span class="zona-estado-chip ${estadoClass}">${estadoLabel}</span></td>
      <td style="text-align:center">${accionesHtml}</td>
    </tr>`;
  }

  function _normalizar(str) {
    return String(str || '')
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  // ═══════════════════════════════════════════════════════
  // DRAWER DE VERIFICACIÓN
  // ═══════════════════════════════════════════════════════

  async function abrirVerificacion(programacionId) {
    const prog = _programacion.find(p => p.id === programacionId);
    if (!prog) return;

    const tipo  = _tipos[prog.tipo_id] || {};
    const verif = _verificaciones[programacionId];
    const yaLiberada = prog.estado === 'liberada';

    UI.openDrawer(
      `Verificar zona ${prog.zona}`,
      () => {
        const tId = prog.tipo_id || tipo.id;
        const contadoPrev = verif
          ? (tId === 'grande' ? verif.conteo_grandes : tId === 'mediana' ? verif.conteo_medianas : verif.conteo_pequenas)
          : '';

        return `
          <div style="margin-bottom:1rem">
            <div style="display:flex;gap:.5rem;flex-wrap:wrap;margin-bottom:.75rem">
              <span class="role-chip">${UI.escapeHtml(tipo.nombre || prog.tipo_id)}</span>
              <span class="role-chip">Programado: ${prog.cantidad_programada}</span>
              <span class="zona-estado-chip ${ESTADO_CLASS[prog.estado]||''}">${ESTADO_LABEL[prog.estado]||prog.estado}</span>
            </div>
          </div>

          <form id="form-verificacion" novalidate>

            <div class="form-group">
              <label>Cantidad contada físicamente</label>
              <input id="v-conteo" class="form-control form-control-lg" type="number"
                min="0" value="${contadoPrev}" placeholder="0"
                ${yaLiberada ? 'readonly' : ''} required />
              <small class="text-muted">Programado: <strong>${prog.cantidad_programada}</strong></small>
            </div>

            <div id="v-dif-preview" style="margin-bottom:1rem"></div>

            ${!yaLiberada ? `
            <div class="form-group">
              <label class="checkbox-label" style="font-size:1rem">
                <input type="checkbox" id="v-es-sustitucion" />
                Sustitución: se reemplazaron pequeñas por medianas
              </label>
              <div id="v-sustitucion-detalle" class="hidden" style="margin-top:.5rem">
                <input id="v-cant-sust" class="form-control" type="number" min="1"
                  placeholder="Cantidad sustituida" />
                <small class="text-muted">El total de la zona no cambia.</small>
              </div>
            </div>

            <div class="form-group">
              <label class="checkbox-label" style="font-size:1rem">
                <input type="checkbox" id="v-tiene-novedad" />
                Tiene novedad
              </label>
              <div id="v-novedad-detalle" class="hidden" style="margin-top:.5rem">
                <select id="v-tipo-novedad" class="form-control" style="margin-bottom:.5rem">
                  <option value="">Tipo de novedad...</option>
                  <option value="canastillas_faltantes">Canastillas faltantes</option>
                  <option value="reemplazo">Reemplazo de canastillas</option>
                  <option value="sticker_incorrecto">Sticker de zona incorrecto</option>
                  <option value="tipo_incorrecto">Tipo de canastilla incorrecto</option>
                  <option value="zona_equivocada">Zona equivocada</option>
                  <option value="otra">Otra</option>
                </select>
                <!-- Detalle extra para reemplazo -->
                <div id="v-reemplazo-detalle" class="hidden"
                  style="background:#FFF7ED;border:1px solid #FDBA74;border-radius:var(--radius-sm);padding:.65rem .75rem;margin-bottom:.5rem">
                  <div style="font-size:.78rem;font-weight:800;color:#9A3412;margin-bottom:.4rem">
                    🔄 Tipo de canastilla que reemplazó
                  </div>
                  <select id="v-tipo-reemplazo" class="form-control" style="margin-bottom:.4rem">
                    <option value="">Seleccionar tipo que se usó como reemplazo...</option>
                    ${TODOS_LOS_TIPOS.map(t => `<option value="${t.id}">${t.label}</option>`).join('')}
                  </select>
                  <small class="text-muted">
                    El total de la zona no cambia. Se registra qué tipo se usó para cubrir las canastillas originales.
                  </small>
                </div>
                <textarea id="v-desc-novedad" class="form-control" rows="2"
                  placeholder="Descripción de la novedad..."></textarea>
              </div>
            </div>
            ` : ''}

            ${!yaLiberada ? `
            <div style="display:flex;gap:.75rem;margin-top:1.25rem">
              <button type="button" id="btn-v-liberar"
                class="btn btn-success" style="flex:1" disabled>
                ✓ Liberar zona
              </button>
              <button type="button" id="btn-v-novedad"
                class="btn btn-warning" style="flex:1" disabled>
                ⚠️ Guardar con novedad
              </button>
            </div>
            ` : `<p style="color:var(--success);font-weight:700;text-align:center;padding:1rem">
              ✓ Zona liberada
            </p>`}
          </form>`;
      },
      null  // sin onSubmit automático — manejamos los botones manualmente
    );

    // Bindear después de que el drawer renderice
    setTimeout(() => _bindVerificacionDrawer(prog, verif), 100);
  }

  function _bindVerificacionDrawer(prog, verif) {
    const conteoInput  = document.getElementById('v-conteo');
    const difPreview   = document.getElementById('v-dif-preview');
    const checkSust    = document.getElementById('v-es-sustitucion');
    const sustDetalle  = document.getElementById('v-sustitucion-detalle');
    const checkNov     = document.getElementById('v-tiene-novedad');
    const novDetalle   = document.getElementById('v-novedad-detalle');
    const btnLiberar   = document.getElementById('btn-v-liberar');
    const btnNovedad   = document.getElementById('btn-v-novedad');

    // Preview diferencia en tiempo real y estado de botones
    function actualizarPreview() {
      const tieneNov = !!(checkNov?.checked);
      if (btnNovedad) btnNovedad.disabled = !tieneNov;

      if (!conteoInput || !difPreview) return;
      const v = parseInt(conteoInput.value, 10);
      if (isNaN(v)) {
        difPreview.innerHTML = '';
        if (btnLiberar) btnLiberar.disabled = true;
        return;
      }
      const dif = v - prog.cantidad_programada;
      const ok  = dif === 0;
      difPreview.innerHTML = `
        <div style="padding:.625rem 1rem;border-radius:var(--radius-sm);
          background:${ok ? 'var(--success-light)' : 'var(--danger-light)'};
          border:1px solid ${ok ? '#A7F3D0' : '#FECACA'};
          font-weight:700;font-size:1rem;color:${ok ? 'var(--success)' : 'var(--danger)'}">
          ${ok ? '✓ Cuadra con lo programado' : `Diferencia: ${dif > 0 ? '+' : ''}${dif}`}
        </div>`;
      if (btnLiberar) btnLiberar.disabled = tieneNov || (dif !== 0 && !(checkSust?.checked));
    }

    conteoInput?.addEventListener('input', actualizarPreview);
    actualizarPreview();

    // Sustitución
    checkSust?.addEventListener('change', () => {
      sustDetalle?.classList.toggle('hidden', !checkSust.checked);
      actualizarPreview();
    });

    // Novedad
    checkNov?.addEventListener('change', () => {
      novDetalle?.classList.toggle('hidden', !checkNov.checked);
      actualizarPreview();
    });

    // Tipo de novedad → mostrar/ocultar sección de reemplazo
    document.getElementById('v-tipo-novedad')?.addEventListener('change', e => {
      const reemplazoDet = document.getElementById('v-reemplazo-detalle');
      reemplazoDet?.classList.toggle('hidden', e.target.value !== 'reemplazo');
    });

    // Liberar
    btnLiberar?.addEventListener('click', async () => {
      await _guardarYLiberar(prog, false);
    });

    // Guardar con novedad
    btnNovedad?.addEventListener('click', async () => {
      await _guardarYLiberar(prog, true);
    });
  }

  async function _guardarYLiberar(prog, conNovedad) {
    const conteoInput = document.getElementById('v-conteo');
    const conteo = parseInt(conteoInput?.value, 10);
    if (isNaN(conteo) || conteo < 0) {
      UI.toast('Ingresa la cantidad contada', 'error');
      return;
    }

    const checkSust   = document.getElementById('v-es-sustitucion');
    const cantSust    = parseInt(document.getElementById('v-cant-sust')?.value || '0', 10) || 0;
    const checkNov    = document.getElementById('v-tiene-novedad');
    const tipoNov     = document.getElementById('v-tipo-novedad')?.value || '';
    const tipoReempl  = document.getElementById('v-tipo-reemplazo')?.value || '';
    const descNov     = document.getElementById('v-desc-novedad')?.value.trim() || '';

    if (conNovedad) {
      if (!checkNov?.checked) {
        UI.toast('Marca "Tiene novedad" para guardar con novedad', 'error');
        return;
      }
      if (!tipoNov) {
        UI.toast('Selecciona el tipo de novedad', 'error');
        return;
      }
      if (tipoNov === 'reemplazo' && !tipoReempl) {
        UI.toast('Indica qué tipo de canastilla se usó como reemplazo', 'error');
        return;
      }
    }

    // Construir descripción incluyendo tipo de reemplazo si aplica
    let descFinal = descNov;
    if (tipoNov === 'reemplazo' && tipoReempl) {
      const tipoLabel = TODOS_LOS_TIPOS.find(t => t.id === tipoReempl)?.label || tipoReempl;
      const prefijo   = `Reemplazo con: ${tipoLabel}`;
      descFinal = descNov ? `${prefijo}. ${descNov}` : prefijo;
    }

    const tId = prog.tipo_id || (_tipos[prog.tipo_id] && _tipos[prog.tipo_id].id) || 'pequena';

    UI.setLoading(true);
    try {
      // Guardar verificación
      await DB_PROG.guardarVerificacion({
        programacion_id:     prog.id,
        conteo_grandes:      tId === 'grande'  ? conteo : 0,
        conteo_medianas:     tId === 'mediana' ? conteo : 0,
        conteo_pequenas:     (tId === 'pequena' || tId === 'pequena_naranja' || tId === 'pequena_negra') ? conteo : 0,
        tiene_novedad:       conNovedad && (checkNov?.checked || false),
        tipo_novedad:        tipoNov || null,
        descripcion_novedad: descFinal || null,
        es_sustitucion:      checkSust?.checked || false,
        cant_sustitucion:    cantSust,
        // Guardar el tipo de reemplazo en campo adicional (si existe la columna) o en descripción
        tipo_reemplazo:      tipoReempl || null,
      });

      // Actualizar estado de la zona
      if (conNovedad) {
        await DB_PROG.marcarConNovedad(prog.id);
        UI.toast(`Zona ${prog.zona} guardada con novedad`, 'info');
      } else {
        await DB_PROG.liberarZona(prog.id);
        UI.toast(`✓ Zona ${prog.zona} liberada`, 'success');
      }

      UI.closeDrawer();
      await _renderZonas();

    } catch (err) {
      UI.toast('Error: ' + err.message, 'error');
    }
    UI.setLoading(false);
  }

  // ─── Helpers ───────────────────────────────────────────────────────────────

  function _fmtFecha(d) {
    if (!d) return '—';
    const [y, m, day] = String(d).split('T')[0].split('-');
    return `${day}/${m}/${y}`;
  }

  return { render, abrirVerificacion };
})();
