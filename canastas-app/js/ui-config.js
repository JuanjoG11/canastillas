/**
 * ui-config.js — Pantalla de Configuración
 * Control de Canastillas TYM · Fase 1
 *
 * Cubre: usuarios, valores de cobro, tabla zona→tipo,
 *        vehículos, textos de actas, parámetros
 */

const UI_CONFIG = (() => {

  const ROLES_ETIQUETAS = {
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

  const TODOS_LOS_ROLES = Object.keys(ROLES_ETIQUETAS);

  // ═══════════════════════════════════════════════════════
  // INIT — cargar la sección y bindear tabs
  // ═══════════════════════════════════════════════════════

  let _inicializado = false;

  async function init() {
    if (!_inicializado) {
      _bindTabs();
      _bindFormValores();
      _bindFormTextos();
      _bindFormParametros();
      _bindFormVehiculos();
      _inicializado = true;
    }
    await _renderTabUsuarios();
  }

  function _bindTabs() {
    document.querySelectorAll('#config-tabs .config-tab').forEach(btn => {
      btn.addEventListener('click', async () => {
        document.querySelectorAll('#config-tabs .config-tab').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const tab = btn.dataset.tab;
        document.querySelectorAll('.config-panel').forEach(p => p.classList.add('hidden'));
        document.getElementById(`config-tab-${tab}`)?.classList.remove('hidden');

        if (tab === 'usuarios')   await _renderTabUsuarios();
        if (tab === 'auxiliares') await _renderTabAuxiliares();
        if (tab === 'valores')    await _renderTabValores();
        if (tab === 'zonas')      await _renderTabZonas();
        if (tab === 'vehiculos')  await _renderTabVehiculos();
        if (tab === 'textos')     await _renderTabTextos();
        if (tab === 'parametros') await _renderTabParametros();
      });
    });
  }

  // ═══════════════════════════════════════════════════════
  // TAB: AUXILIARES DE ENTREGA
  // ═══════════════════════════════════════════════════════

  async function _renderTabAuxiliares() {
    const el = document.getElementById('auxiliares-entrega-lista');
    if (!el) return;
    el.innerHTML = `<div class="text-muted text-sm" style="padding:.5rem">Cargando...</div>`;
    try {
      const auxiliares = await DB_CARGUE.getAuxiliaresEntrega(false);
      if (!auxiliares.length) {
        el.innerHTML = `<p class="text-muted text-sm">Sin auxiliares. Ejecuta el SQL de insercion o agrega uno manualmente.</p>`;
        return;
      }
      el.innerHTML = `<div class="table-wrapper"><table class="data-table" style="font-size:.85rem">
        <thead><tr>
          <th>Nombre</th>
          <th>Cedula</th>
          <th style="text-align:center">Estado</th>
          <th style="text-align:center">Accion</th>
        </tr></thead>
        <tbody>${auxiliares.map(a => `<tr class="${a.activo ? '' : 'row-inactive'}">
          <td style="font-weight:600">${UI.escapeHtml(a.nombre)}</td>
          <td style="font-family:monospace">${UI.escapeHtml(a.cedula)}</td>
          <td style="text-align:center">${a.activo ? '<span class="badge badge-green">Activo</span>' : '<span class="badge badge-gray">Inactivo</span>'}</td>
          <td style="text-align:center">
            ${a.activo
              ? `<button class="btn-icon" onclick="UI_CONFIG.toggleAuxiliar('${a.id}', false)" title="Desactivar">🔒</button>`
              : `<button class="btn-icon" onclick="UI_CONFIG.toggleAuxiliar('${a.id}', true)"  title="Activar">🔓</button>`}
          </td>
        </tr>`).join('')}</tbody>
      </table></div>`;
    } catch (err) {
      el.innerHTML = `<p style="color:var(--danger)">${UI.escapeHtml(err.message)}</p>`;
    }

    const btnNuevo = document.getElementById('btn-nuevo-auxiliar');
    if (btnNuevo && !btnNuevo._bound) {
      btnNuevo._bound = true;
      btnNuevo.addEventListener('click', () => _abrirFormAuxiliar());
    }
  }

  function _abrirFormAuxiliar() {
    UI.openDrawer('Nuevo auxiliar de entrega', () => `
      <form id="form-auxiliar" novalidate>
        <div class="form-group">
          <label>Nombre completo</label>
          <input id="ax-nombre" class="form-control" type="text"
            autocapitalize="words" placeholder="NOMBRE APELLIDO" required />
        </div>
        <div class="form-group">
          <label>Cedula</label>
          <input id="ax-cedula" class="form-control" type="text"
            inputmode="numeric" placeholder="Sin puntos" required />
        </div>
        <button type="submit" class="btn btn-primary btn-block" style="margin-top:1rem">Crear auxiliar</button>
      </form>`,
    async () => {
      const nombre = document.getElementById('ax-nombre')?.value.trim().toUpperCase();
      const cedula = document.getElementById('ax-cedula')?.value.trim();
      if (!nombre || !cedula) { UI.toast('Nombre y cedula son obligatorios', 'error'); return; }
      UI.setLoading(true);
      try {
        await DB_CARGUE.crearAuxiliarEntrega(cedula, nombre);
        UI.toast('Auxiliar creado', 'success');
        UI.closeDrawer();
        await _renderTabAuxiliares();
      } catch (err) {
        UI.toast('Error: ' + err.message, 'error');
      }
      UI.setLoading(false);
    });
  }

  async function toggleAuxiliar(id, activo) {
    UI.setLoading(true);
    try {
      await DB_CARGUE.toggleAuxiliarEntrega(id, activo);
      UI.toast(`Auxiliar ${activo ? 'activado' : 'desactivado'}`, 'success');
      await _renderTabAuxiliares();
    } catch (err) {
      UI.toast('Error: ' + err.message, 'error');
    }
    UI.setLoading(false);
  }

  // ═══════════════════════════════════════════════════════
  // TAB: USUARIOS
  // ═══════════════════════════════════════════════════════

  async function _renderTabUsuarios() {
    const tbody = document.getElementById('usuarios-tbody');
    if (!tbody) return;
    tbody.innerHTML = `<tr><td colspan="6" class="text-center text-muted" style="padding:1.5rem">Cargando...</td></tr>`;
    try {
      const usuarios = await DB.getUsuarios();
      if (!usuarios.length) {
        tbody.innerHTML = `<tr><td colspan="6" class="text-center text-muted" style="padding:1.5rem">Sin usuarios registrados</td></tr>`;
        return;
      }
      tbody.innerHTML = usuarios.map(u => {
        const roles = (u.roles || []).map(r => `<span class="role-chip">${ROLES_ETIQUETAS[r] || r}</span>`).join(' ');
        const estadoBadge = u.activo
          ? `<span class="badge badge-green">Activo</span>`
          : `<span class="badge badge-gray">Inactivo</span>`;
        const esSesiónActual = u.id === AUTH.getCurrentUserId();
        return `<tr class="${u.activo ? '' : 'row-inactive'}">
          <td>
            <strong>${UI.escapeHtml(u.nombre)}</strong>
            ${esSesiónActual ? ' <span class="badge badge-blue" style="font-size:.65rem">Tú</span>' : ''}
          </td>
          <td style="font-family:monospace">${UI.escapeHtml(u.cedula)}</td>
          <td>${UI.escapeHtml(u.cargo || '—')}</td>
          <td style="max-width:260px">${roles || '<span class="text-muted">Sin roles</span>'}</td>
          <td style="text-align:center">${estadoBadge}</td>
          <td style="text-align:center;white-space:nowrap">
            <button class="btn-icon" title="Editar" onclick="UI_CONFIG.abrirFormUsuario('${u.id}')">✏️</button>
            ${!esSesiónActual
              ? u.activo
                ? `<button class="btn-icon" title="Desactivar" onclick="UI_CONFIG.toggleUsuario('${u.id}', false)">🔒</button>`
                : `<button class="btn-icon" title="Activar"    onclick="UI_CONFIG.toggleUsuario('${u.id}', true)">🔓</button>`
              : ''}
          </td>
        </tr>`;
      }).join('');
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="6" class="text-center" style="color:var(--danger);padding:1.5rem">${UI.escapeHtml(err.message)}</td></tr>`;
    }

    // Botón nuevo usuario
    const btnNuevo = document.getElementById('btn-nuevo-usuario');
    if (btnNuevo) {
      btnNuevo.onclick = () => abrirFormUsuario(null);
    }
  }

  function abrirFormUsuario(usuarioId) {
    const esNuevo = !usuarioId;
    UI.openDrawer(esNuevo ? 'Nuevo usuario' : 'Editar usuario', async () => {
      let usuario = null;
      if (!esNuevo) {
        usuario = await DB.getUsuarioById(usuarioId);
      }

      const checkboxes = TODOS_LOS_ROLES.map(r => `
        <label class="checkbox-label">
          <input type="checkbox" name="roles" value="${r}"
            ${usuario && usuario.roles?.includes(r) ? 'checked' : ''} />
          ${ROLES_ETIQUETAS[r]}
        </label>`).join('');

      return `
        <form id="form-usuario" novalidate>
          <div class="form-group">
            <label>Nombre completo</label>
            <input id="u-nombre" class="form-control" type="text"
              value="${UI.escapeHtml(usuario?.nombre || '')}"
              placeholder="NOMBRE APELLIDO" autocapitalize="words" required />
          </div>
          <div class="form-group">
            <label>Cédula</label>
            <input id="u-cedula" class="form-control" type="text"
              value="${UI.escapeHtml(usuario?.cedula || '')}"
              placeholder="Número sin puntos" inputmode="numeric"
              ${!esNuevo ? 'readonly' : ''} required />
          </div>
          <div class="form-group">
            <label>Cargo (opcional)</label>
            <input id="u-cargo" class="form-control" type="text"
              value="${UI.escapeHtml(usuario?.cargo || '')}"
              placeholder="ej. Auxiliar de Entrega" />
          </div>
          <div class="form-group">
            <label>Roles</label>
            <div class="checkboxes-grid" style="display:grid;grid-template-columns:1fr 1fr;gap:.375rem .75rem;margin-top:.25rem">
              ${checkboxes}
            </div>
          </div>
          <div class="form-group">
            <label>${esNuevo ? 'PIN de acceso' : 'Nuevo PIN (dejar vacío para no cambiar)'}</label>
            <input id="u-pin" class="form-control" type="text"
              inputmode="numeric" maxlength="8"
              placeholder="4–8 dígitos" ${esNuevo ? 'required' : ''} />
            <small class="text-muted">Solo números. El usuario lo puede cambiar desde su sesión.</small>
          </div>
          <div style="display:flex;gap:.75rem;margin-top:1.25rem">
            <button type="submit" class="btn btn-primary" style="flex:1">
              ${esNuevo ? 'Crear usuario' : 'Guardar cambios'}
            </button>
          </div>
        </form>`;
    }, async () => {
      const form   = document.getElementById('form-usuario');
      const nombre = document.getElementById('u-nombre')?.value.trim().toUpperCase();
      const cedula = document.getElementById('u-cedula')?.value.trim();
      const cargo  = document.getElementById('u-cargo')?.value.trim();
      const pin    = document.getElementById('u-pin')?.value.trim();
      const roles  = [...form.querySelectorAll('input[name="roles"]:checked')].map(cb => cb.value);

      if (!nombre) { UI.toast('El nombre es obligatorio', 'error'); return; }
      if (esNuevo && !cedula) { UI.toast('La cédula es obligatoria', 'error'); return; }
      if (esNuevo && !pin)    { UI.toast('El PIN es obligatorio para usuarios nuevos', 'error'); return; }
      if (pin && !/^\d{4,8}$/.test(pin)) { UI.toast('El PIN debe tener 4–8 dígitos', 'error'); return; }
      if (!roles.length) { UI.toast('Asigna al menos un rol', 'error'); return; }

      try {
        UI.setLoading(true);
        if (esNuevo) {
          await DB.crearUsuario({ cedula, nombre, cargo, roles, pin });
          UI.toast('✓ Usuario creado', 'success');
        } else {
          const campos = { nombre, cargo, roles };
          if (pin) campos.pin = pin;
          await DB.actualizarUsuario(usuarioId, campos);
          UI.toast('✓ Usuario actualizado', 'success');
        }
        UI.closeDrawer();
        await _renderTabUsuarios();
      } catch (err) {
        UI.toast('Error: ' + err.message, 'error');
      } finally {
        UI.setLoading(false);
      }
    });
  }

  async function toggleUsuario(id, activo) {
    const accion = activo ? 'activar' : 'desactivar';
    UI.showModal({
      title:        `¿${activo ? 'Activar' : 'Desactivar'} usuario?`,
      body:         `Esta acción ${activo ? 'permite' : 'impide'} que el usuario inicie sesión.`,
      confirmLabel: activo ? 'Activar' : 'Desactivar',
      danger:       !activo,
      onConfirm: async () => {
        try {
          UI.setLoading(true);
          await DB.activarDesactivarUsuario(id, activo);
          UI.toast(`✓ Usuario ${activo ? 'activado' : 'desactivado'}`, 'success');
          await _renderTabUsuarios();
        } catch (err) {
          UI.toast('Error: ' + err.message, 'error');
        } finally {
          UI.setLoading(false);
        }
      },
    });
  }

  // ═══════════════════════════════════════════════════════
  // TAB: VALORES
  // ═══════════════════════════════════════════════════════

  async function _renderTabValores() {
    const listEl  = document.getElementById('valores-lista');
    const histEl  = document.getElementById('valores-historial');
    if (!listEl) return;

    try {
      const [vigentes, todos, tipos] = await Promise.all([
        DB.getValoresVigentes(),
        DB.getTodosLosValores(),
        DB.getTipos(),
      ]);

      const tipoMap = {};
      tipos.forEach(t => { tipoMap[t.id] = t; });

      listEl.innerHTML = vigentes.map(v => {
        const t = tipoMap[v.tipo_id] || {};
        return `<div class="valor-card">
          <div class="valor-tipo">${UI.escapeHtml(t.nombre || v.tipo_id)}</div>
          <div class="valor-dueno">${UI.escapeHtml(t.dueno || '')}</div>
          <div class="valor-precio">$${Number(v.valor).toLocaleString('es-CO')}</div>
          <div class="valor-desde">desde ${_fmtFecha(v.vigente_desde)}</div>
        </div>`;
      }).join('');

      // Historial
      if (histEl) {
        histEl.innerHTML = `<table class="data-table" style="font-size:.8rem">
          <thead><tr>
            <th>Tipo</th><th>Valor</th><th>Desde</th><th>Hasta</th>
          </tr></thead>
          <tbody>${todos.map(v => {
            const t = tipoMap[v.tipo_id] || {};
            return `<tr>
              <td>${UI.escapeHtml(t.nombre || v.tipo_id)}</td>
              <td>$${Number(v.valor).toLocaleString('es-CO')}</td>
              <td>${_fmtFecha(v.vigente_desde)}</td>
              <td>${v.vigente_hasta ? _fmtFecha(v.vigente_hasta) : '<span class="badge badge-green" style="font-size:.65rem">Vigente</span>'}</td>
            </tr>`;
          }).join('')}</tbody>
        </table>`;
      }
    } catch (err) {
      listEl.innerHTML = `<p style="color:var(--danger)">${UI.escapeHtml(err.message)}</p>`;
    }
  }

  function _bindFormValores() {
    const form = document.getElementById('form-nuevo-valor');
    if (!form) return;
    // Poner fecha de hoy por defecto
    const desdeInput = document.getElementById('val-desde');
    if (desdeInput) desdeInput.value = _hoy();

    form.addEventListener('submit', async e => {
      e.preventDefault();
      const tipo  = document.getElementById('val-tipo')?.value;
      const valor = parseInt(document.getElementById('val-valor')?.value || '0', 10);
      const desde = document.getElementById('val-desde')?.value;
      if (!tipo || !valor || !desde) { UI.toast('Completa todos los campos', 'error'); return; }
      if (valor < 100) { UI.toast('El valor parece muy bajo', 'error'); return; }
      try {
        UI.setLoading(true);
        await DB.agregarValor({ tipo_id: tipo, valor, vigente_desde: desde });
        UI.toast('✓ Valor actualizado', 'success');
        await _renderTabValores();
        form.reset();
        document.getElementById('val-desde').value = _hoy();
      } catch (err) {
        UI.toast('Error: ' + err.message, 'error');
      } finally {
        UI.setLoading(false);
      }
    });
  }

  // ═══════════════════════════════════════════════════════
  // TAB: ZONAS
  // ═══════════════════════════════════════════════════════

  async function _renderTabZonas() {
    const el = document.getElementById('zonas-config-lista');
    if (!el) return;
    try {
      const [zonas, tipos] = await Promise.all([DB.getZonas(), DB.getTipos()]);

      const tipoOpts = tipos.map(t =>
        `<option value="${t.id}">${t.nombre} (${t.dueno})</option>`
      ).join('');

      if (!zonas.length) {
        el.innerHTML = `<p class="text-muted text-sm">Sin zonas registradas. Se crean automáticamente al importar programación.</p>`;
        return;
      }

      el.innerHTML = `<div class="table-wrapper"><table class="data-table">
        <thead><tr><th>Código</th><th>Tipo asignado</th><th style="text-align:center">Acciones</th></tr></thead>
        <tbody>${zonas.map(z => `
          <tr>
            <td style="font-family:monospace;font-weight:700">${UI.escapeHtml(z.codigo)}</td>
            <td>
              <select class="form-control form-control-sm zona-tipo-sel" data-codigo="${UI.escapeHtml(z.codigo)}"
                style="max-width:220px">
                <option value="">— Sin asignar —</option>
                ${tipos.map(t => `<option value="${t.id}" ${z.tipo_id === t.id ? 'selected' : ''}>${t.nombre}</option>`).join('')}
              </select>
            </td>
            <td style="text-align:center">
              <button class="btn btn-secondary btn-sm zona-tipo-guardar" data-codigo="${UI.escapeHtml(z.codigo)}">
                Guardar
              </button>
            </td>
          </tr>`).join('')}
        </tbody>
      </table></div>`;

      el.querySelectorAll('.zona-tipo-guardar').forEach(btn => {
        btn.addEventListener('click', async () => {
          const codigo = btn.dataset.codigo;
          const sel    = el.querySelector(`.zona-tipo-sel[data-codigo="${codigo}"]`);
          const tipo   = sel?.value || null;
          try {
            await DB.actualizarTipoZona(codigo, tipo || null);
            UI.toast(`✓ Zona ${codigo} actualizada`, 'success');
          } catch (err) {
            UI.toast('Error: ' + err.message, 'error');
          }
        });
      });
    } catch (err) {
      el.innerHTML = `<p style="color:var(--danger)">${UI.escapeHtml(err.message)}</p>`;
    }
  }

  // ═══════════════════════════════════════════════════════
  // TAB: VEHÍCULOS
  // ═══════════════════════════════════════════════════════

  async function _renderTabVehiculos() {
    const el = document.getElementById('vehiculos-lista');
    if (!el) return;
    try {
      const vehiculos = await DB.getVehiculos();
      if (!vehiculos.length) {
        el.innerHTML = `<p class="text-muted text-sm">Sin vehículos registrados.</p>`;
        return;
      }
      el.innerHTML = `<div class="table-wrapper"><table class="data-table">
        <thead><tr><th>Placa</th><th>Descripción</th><th style="text-align:center">Estado</th><th style="text-align:center">Acciones</th></tr></thead>
        <tbody>${vehiculos.map(v => `
          <tr class="${v.activo ? '' : 'row-inactive'}">
            <td style="font-family:monospace;font-weight:700">${UI.escapeHtml(v.placa)}</td>
            <td>${UI.escapeHtml(v.descripcion || '—')}</td>
            <td style="text-align:center">${v.activo ? '<span class="badge badge-green">Activo</span>' : '<span class="badge badge-gray">Inactivo</span>'}</td>
            <td style="text-align:center">
              ${v.activo
                ? `<button class="btn-icon" onclick="UI_CONFIG.toggleVehiculo('${v.placa}', false)" title="Desactivar">🔒</button>`
                : `<button class="btn-icon" onclick="UI_CONFIG.toggleVehiculo('${v.placa}', true)"  title="Activar">🔓</button>`}
            </td>
          </tr>`).join('')}
        </tbody>
      </table></div>`;
    } catch (err) {
      el.innerHTML = `<p style="color:var(--danger)">${UI.escapeHtml(err.message)}</p>`;
    }
  }

  function _bindFormVehiculos() {
    const btn = document.getElementById('btn-nuevo-vehiculo');
    if (!btn) return;
    btn.onclick = () => {
      UI.openDrawer('Nuevo vehículo', () => `
        <form id="form-vehiculo" novalidate>
          <div class="form-group">
            <label>Placa</label>
            <input id="veh-placa" class="form-control" type="text"
              placeholder="ej. ABC-123" autocapitalize="characters" required />
          </div>
          <div class="form-group">
            <label>Descripción (opcional)</label>
            <input id="veh-desc" class="form-control" type="text"
              placeholder="ej. Camión ruta norte" />
          </div>
          <button type="submit" class="btn btn-primary btn-block" style="margin-top:1rem">Crear vehículo</button>
        </form>`,
      async () => {
        const placa = document.getElementById('veh-placa')?.value.trim().toUpperCase();
        const desc  = document.getElementById('veh-desc')?.value.trim();
        if (!placa) { UI.toast('La placa es obligatoria', 'error'); return; }
        try {
          UI.setLoading(true);
          await DB.crearVehiculo(placa, desc);
          UI.toast('✓ Vehículo creado', 'success');
          UI.closeDrawer();
          await _renderTabVehiculos();
        } catch (err) {
          UI.toast('Error: ' + err.message, 'error');
        } finally {
          UI.setLoading(false);
        }
      });
    };
  }

  async function toggleVehiculo(placa, activo) {
    try {
      UI.setLoading(true);
      await DB.activarDesactivarVehiculo(placa, activo);
      UI.toast(`✓ Vehículo ${activo ? 'activado' : 'desactivado'}`, 'success');
      await _renderTabVehiculos();
    } catch (err) {
      UI.toast('Error: ' + err.message, 'error');
    } finally {
      UI.setLoading(false);
    }
  }

  // ═══════════════════════════════════════════════════════
  // TAB: TEXTOS DE ACTAS
  // ═══════════════════════════════════════════════════════

  async function _renderTabTextos() {
    try {
      const p = await DB.getParametros();
      if (p) {
        const tc = document.getElementById('texto-acta-cargue');
        const tq = document.getElementById('texto-acta-cuadre');
        if (tc) tc.value = p.texto_acta_cargue || '';
        if (tq) tq.value = p.texto_acta_cuadre || '';
      }
    } catch (err) {
      UI.toast('Error al cargar textos: ' + err.message, 'error');
    }
  }

  function _bindFormTextos() {
    const form = document.getElementById('form-textos-actas');
    if (!form) return;
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const cargue = document.getElementById('texto-acta-cargue')?.value.trim();
      const cuadre = document.getElementById('texto-acta-cuadre')?.value.trim();
      if (!cargue || !cuadre) { UI.toast('Ambos textos son obligatorios', 'error'); return; }
      try {
        UI.setLoading(true);
        await DB.actualizarParametros({ texto_acta_cargue: cargue, texto_acta_cuadre: cuadre });
        UI.toast('✓ Textos guardados', 'success');
      } catch (err) {
        UI.toast('Error: ' + err.message, 'error');
      } finally {
        UI.setLoading(false);
      }
    });
  }

  // ═══════════════════════════════════════════════════════
  // TAB: PARÁMETROS
  // ═══════════════════════════════════════════════════════

  async function _renderTabParametros() {
    try {
      const p = await DB.getParametros();
      if (p) {
        const ha = document.getElementById('param-hora-alerta');
        const rp = document.getElementById('param-reparto');
        if (ha) ha.value = p.hora_alerta_importacion || '21:00';
        if (rp) rp.value = p.reparto_faltante_2aux   || '50/50';
      }
    } catch (err) {
      UI.toast('Error al cargar parámetros: ' + err.message, 'error');
    }
  }

  function _bindFormParametros() {
    const form = document.getElementById('form-parametros');
    if (!form) return;
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const hora    = document.getElementById('param-hora-alerta')?.value;
      const reparto = document.getElementById('param-reparto')?.value;
      try {
        UI.setLoading(true);
        await DB.actualizarParametros({
          hora_alerta_importacion: hora    || '21:00',
          reparto_faltante_2aux:   reparto || '50/50',
        });
        UI.toast('✓ Parámetros guardados', 'success');
      } catch (err) {
        UI.toast('Error: ' + err.message, 'error');
      } finally {
        UI.setLoading(false);
      }
    });
  }

  // ═══════════════════════════════════════════════════════
  // HELPERS
  // ═══════════════════════════════════════════════════════

  function _hoy() { return new Date().toISOString().split('T')[0]; }

  function _fmtFecha(d) {
    if (!d) return '—';
    const [y, m, day] = String(d).split('T')[0].split('-');
    return `${day}/${m}/${y}`;
  }

  return {
    init,
    abrirFormUsuario,
    toggleUsuario,
    toggleVehiculo,
    toggleAuxiliar,
    renderTabUsuarios: _renderTabUsuarios,
  };
})();
