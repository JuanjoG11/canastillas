/**
 * ui-cuadre.js — Fase 4: Recibo y cuadre con firma
 * Control de Canastillas TYM
 */

const UI_CUADRE = (() => {

  // ═══════════════════════════════════════════════════════
  // RENDER PRINCIPAL
  // ═══════════════════════════════════════════════════════

  async function render() {
    const bodyEl = document.getElementById('recibo-cuadre-lista');
    if (!bodyEl) return;

    UI.setLoading(true);
    try {
      const hoy = UI.hoyLocal();
      // Traer despachos de hoy + cualquier despacho en_ruta de días anteriores (rutas viajeras)
      const [despachosHoy, despachosEnRutaAnt, usuarios, auxEntregaAll] = await Promise.all([
        DB_CARGUE.getDespachos(hoy),
        DB.api('GET', `/despachos?estado=eq.en_ruta&fecha_operacion=lt.${hoy}&order=created_at.desc`),
        DB.getUsuarios(),
        DB_CARGUE.getAuxiliaresEntrega(false),
      ]);

      // Unir: primero los de hoy, luego los viajeros de días anteriores
      const despachos = [
        ...despachosHoy,
        ...(despachosEnRutaAnt || []).filter(d => !despachosHoy.find(h => h.id === d.id)),
      ];

      const enRuta   = despachos.filter(d => d.estado === 'en_ruta');
      const cerrados = despachos.filter(d => d.estado !== 'en_ruta');
      const auxMap    = {};
      usuarios.forEach(u => { auxMap[u.id] = u.nombre; });
      auxEntregaAll.forEach(a => { auxMap[a.id] = a.nombre; });

      let html = '';

      if (enRuta.length) {
        html += `<h3 style="margin-bottom:.75rem;font-size:1rem;color:var(--gray-700)">En ruta — pendientes de cuadre</h3>`;
        html += enRuta.map(d => {
          const nombreAux = auxMap[d.aux_entrega_1_id] || 'Sin auxiliar';
          const placaInfo = (d.vehiculo_placa && d.vehiculo_placa !== 'N/A') ? ` · ${d.vehiculo_placa}` : '';
          const esViajera = d.fecha_operacion < hoy;
          const fechaLabel = esViajera
            ? ` · <span style="color:var(--warning);font-weight:700">🌙 Viajera — salió ${d.fecha_operacion.split('-').reverse().join('/')}</span>`
            : '';
          return `
          <div class="card" style="margin-bottom:.875rem;border-left:4px solid ${esViajera ? '#F59E0B' : 'var(--warning)'}">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:.5rem">
              <div>
                <div style="font-size:1.05rem;font-weight:800">${UI.escapeHtml(nombreAux)}</div>
                <div class="text-muted text-sm">En ruta${UI.escapeHtml(placaInfo)}${fechaLabel}</div>
              </div>
              <button class="btn btn-primary btn-sm" onclick="UI_CUADRE.abrirCuadre('${d.id}')">
                Registrar cuadre
              </button>
            </div>
          </div>`;
        }).join('');
      }

      if (cerrados.length) {
        html += `<h3 style="margin:1rem 0 .75rem;font-size:1rem;color:var(--gray-700)">Cerrados hoy</h3>`;
        html += cerrados.map(d => {
          const nombreAux = auxMap[d.aux_entrega_1_id] || 'Sin auxiliar';
          const placaInfo = (d.vehiculo_placa && d.vehiculo_placa !== 'N/A') ? ` · ${d.vehiculo_placa}` : '';
          const badge = {
            cerrado_sin_novedad:  '<span class="badge badge-green">Sin novedad</span>',
            cerrado_con_faltante: '<span class="badge badge-red">Con faltante</span>',
            en_disputa:           '<span class="badge badge-orange">En disputa</span>',
          }[d.estado] || '';
          return `
            <div class="card" style="margin-bottom:.75rem">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:.5rem">
                <div>
                  <div style="font-weight:700">${UI.escapeHtml(nombreAux)}</div>
                  <div class="text-muted text-sm">${new Date(d.created_at).toLocaleDateString('es-CO')}${UI.escapeHtml(placaInfo)}</div>
                </div>
                <div style="display:flex;align-items:center;gap:.5rem;flex-wrap:wrap">
                  ${badge}
                  <button class="btn btn-secondary btn-sm" onclick="UI_CUADRE.verDocumentoDescuento('${d.id}')">📄 Constancia</button>
                  <button class="btn btn-secondary btn-sm" onclick="UI_CUADRE.verRelacionPrestamos('${d.id}')">📋 Préstamos</button>
                </div>
              </div>
            </div>`;
        }).join('');
      }

      if (!enRuta.length && !cerrados.length) {
        html = `<div class="empty-state">
          <div class="empty-icon">📥</div>
          <div class="empty-title">Sin despachos hoy</div>
          <div class="empty-sub">Cuando haya vehículos en ruta aparecerán aquí.</div>
        </div>`;
      }

      bodyEl.innerHTML = html;
    } catch (err) {
      bodyEl.innerHTML = `<div class="empty-state"><div class="empty-icon">⚠️</div><div>${UI.escapeHtml(err.message)}</div></div>`;
    }
    UI.setLoading(false);
  }

  // ═══════════════════════════════════════════════════════
  // CUADRE
  // ═══════════════════════════════════════════════════════

  async function abrirCuadre(despachoId) {
    UI.setLoading(true);
    const [despacho, detalle, comprobantes, tipos, usuarios, auxEntregaAll, clientes, valores] = await Promise.all([
      DB_CARGUE.getDespachoById(despachoId),
      DB_CARGUE.getDespachoDetalle(despachoId),
      DB_CARGUE.getComprobantes(despachoId),
      DB.getTipos(),
      DB.getUsuarios(true),
      DB_CARGUE.getAuxiliaresEntrega(false),
      DB_CARGUE.getClientes(true),
      DB.getValoresVigentes(),
    ]);
    UI.setLoading(false);

    const tipoMap   = {};
    tipos.forEach(t => { tipoMap[t.id] = t; });
    const valorMap  = {};
    valores.forEach(v => { valorMap[v.tipo_id] = v.valor; });
    const auxMap    = {};
    const auxObjMap = {};
    usuarios.forEach(u => { auxMap[u.id] = u.nombre; auxObjMap[u.id] = u; });
    auxEntregaAll.forEach(a => { auxMap[a.id] = a.nombre; auxObjMap[a.id] = a; });
    const clienteMap = {};
    clientes.forEach(c => { clienteMap[c.id] = c.nombre; });

    // Filtrar clientes a solo los de las zonas del despacho
    const zonasDespacho = new Set(detalle.map(d => String(d.zona || '').trim()));
    const clientesEnRuta = clientes.filter(c => {
      if (!c.zona) return false;
      return zonasDespacho.has(String(c.zona).trim());
    });

    // Calcular salió por tipo desde detalle
    const salio = {};
    detalle.forEach(d => {
      salio[d.tipo_id] = (salio[d.tipo_id] || 0) + d.cantidad_final;
    });

    // Préstamos y recuperaciones del día por tipo
    const prestamos     = {};
    const recuperaciones = {};
    comprobantes.filter(c => c.tipo_movimiento === 'prestamo').forEach(c => {
      prestamos[c.tipo_id] = (prestamos[c.tipo_id] || 0) + c.cantidad;
    });
    comprobantes.filter(c => c.tipo_movimiento === 'recuperacion').forEach(c => {
      recuperaciones[c.tipo_id] = (recuperaciones[c.tipo_id] || 0) + c.cantidad;
    });

    const nombreAuxEntrega = auxMap[despacho.aux_entrega_1_id] || 'Auxiliar';
    const placaTxt = (despacho.vehiculo_placa && despacho.vehiculo_placa !== 'N/A') ? ` · ${despacho.vehiculo_placa}` : '';
    const esConteoCiego = !AUTH.tieneAlgunRol('administrador', 'jefe_logistico');

    // Filtrar tipos: los que salieron o tuvieron movimientos en ruta,
    // ocultando 'pequena' genérica si ya salieron por color.
    const tiposActivos = new Set([
      ...Object.keys(salio).filter(tid => salio[tid] > 0),
      ...Object.keys(prestamos).filter(tid => prestamos[tid] > 0),
      ...Object.keys(recuperaciones).filter(tid => recuperaciones[tid] > 0),
    ]);
    const hayColorPequena = tiposActivos.has('pequena_naranja') || tiposActivos.has('pequena_negra');
    const tiposCuadre = tipos.filter(t => {
      if (!tiposActivos.has(t.id)) return false;
      if (t.id === 'pequena' && hayColorPequena) return false;
      return true;
    });
    const tiposDisponiblesExtra = tipos.filter(t => {
      if (tiposActivos.has(t.id)) return false;
      if (t.id === 'pequena' && hayColorPequena) return false;
      return true;
    });

    const _renderTipoCard = (t) => {
      const s   = salio[t.id]          || 0;
      const p   = prestamos[t.id]      || 0;
      const rec = recuperaciones[t.id] || 0;
      const esp = s - p + rec;
      const maxAttr = (!esConteoCiego && esp > 0) ? `max="${esp}"` : '';
      return `
        <div class="card" id="cuadre-row-${t.id}" style="margin-bottom:.75rem;padding:.875rem">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:.65rem;flex-wrap:wrap;gap:.25rem">
            <strong style="font-size:1rem">${UI.escapeHtml(t.nombre)}</strong>
            ${esConteoCiego
              ? `<span class="badge badge-blue" style="font-size:.7rem">Conteo ciego</span>`
              : `<span class="text-muted text-sm">Salió: <strong>${s}</strong> · Préstamos: <strong>${p}</strong>${rec > 0 ? ` · Recuperó: <strong>+${rec}</strong>` : ''} · Esperado: <strong>${esp}</strong></span>`}
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:.75rem;margin-bottom:.5rem">
            <div>
              <label style="font-size:.8rem;font-weight:600;display:block;margin-bottom:.25rem">Regresó (buen estado)</label>
              <input class="form-control cuadre-regreso" type="number" inputmode="numeric"
                min="0" ${maxAttr} ${esConteoCiego ? '' : `data-esperado="${esp}" data-valor="${valorMap[t.id] || 0}"`} value="0"
                style="font-size:1.15rem;font-weight:700;text-align:center;padding:.5rem"
                data-tipo="${t.id}" />
            </div>
            <div>
              <label style="font-size:.8rem;font-weight:600;display:block;margin-bottom:.25rem">Dañadas</label>
              <input class="form-control cuadre-danadas" type="number" inputmode="numeric"
                min="0" value="0"
                style="font-size:1.15rem;font-weight:700;text-align:center;padding:.5rem"
                data-tipo="${t.id}" />
            </div>
          </div>
          ${esConteoCiego ? '' : `
          <div style="display:flex;justify-content:space-between;font-size:.85rem;padding-top:.35rem;border-top:1px solid var(--border)">
            <span>Faltante: <strong class="cuadre-faltante-cell" id="falt-${t.id}" style="color:var(--danger)">0</strong></span>
            <span class="cuadre-valor-cell" id="valf-${t.id}" style="font-weight:700;color:var(--danger)">$0</span>
          </div>`}
        </div>`;
    };

    UI.openDrawer(`Cuadre · ${_abrev(nombreAuxEntrega)}`, () => {
      const cardsHtml = tiposCuadre.map(_renderTipoCard).join('');

      // Separar comprobantes: los del auxiliar (digitado_por_id = null) vs los del cuadre
      const compAux    = comprobantes.filter(c => c.digitado_por_id === null);
      const compCuadre = comprobantes.filter(c => c.digitado_por_id !== null);

      const totalPrestamosAux    = compAux.filter(c => c.tipo_movimiento === 'prestamo').reduce((s,c) => s + c.cantidad, 0);
      const totalRecupAux        = compAux.filter(c => c.tipo_movimiento === 'recuperacion').reduce((s,c) => s + c.cantidad, 0);
      const totalPrestadosCuadre = compCuadre.filter(c => c.tipo_movimiento === 'prestamo').reduce((s,c) => s + c.cantidad, 0);
      const totalRecupCuadre     = compCuadre.filter(c => c.tipo_movimiento === 'recuperacion').reduce((s,c) => s + c.cantidad, 0);

      const _filaComp = (c) => {
        const cli      = clienteMap[c.cliente_id] || 'Cliente';
        const mov      = c.tipo_movimiento === 'prestamo' ? 'Préstamo' : 'Recuperación';
        const badgeCls = c.tipo_movimiento === 'prestamo' ? 'badge-orange' : 'badge-green';
        const tNom     = tipoMap[c.tipo_id]?.nombre || c.tipo_id;
        return `<div style="display:flex;justify-content:space-between;align-items:center;font-size:.82rem;padding:.35rem .5rem;background:var(--gray-50);border-radius:var(--radius-sm)">
          <span><strong>${UI.escapeHtml(cli)}</strong> · ${UI.escapeHtml(tNom)} (${c.cantidad})</span>
          <span class="badge ${badgeCls}">${mov}</span>
        </div>`;
      };

      const compHtml = `
        ${compAux.length ? `
          <div style="font-size:.78rem;font-weight:800;color:var(--brand);margin-bottom:.3rem;margin-top:.25rem">
            📱 Registrados por el auxiliar en ruta
            ${totalPrestamosAux > 0 ? `<span style="color:var(--warning);margin-left:.5rem">— ${totalPrestamosAux} en préstamo (no generan faltante)</span>` : ''}
            ${totalRecupAux > 0     ? `<span style="color:var(--success);margin-left:.5rem">— ${totalRecupAux} recuperadas</span>` : ''}
          </div>
          <div style="display:flex;flex-direction:column;gap:.35rem;margin-bottom:.65rem">
            ${compAux.map(_filaComp).join('')}
          </div>` : `<p class="text-muted text-sm" style="margin-bottom:.5rem">El auxiliar no registró movimientos en ruta.</p>`}

        ${compCuadre.length ? `
          <div style="font-size:.78rem;font-weight:800;color:var(--gray-600);margin-bottom:.3rem">
            🖥️ Registrados en bodega
          </div>
          <div style="display:flex;flex-direction:column;gap:.35rem;margin-bottom:.65rem">
            ${compCuadre.map(_filaComp).join('')}
          </div>` : ''}

        <div style="padding:.5rem .75rem;background:var(--brand-light);border-radius:var(--radius-sm);font-size:.82rem;font-weight:700;color:var(--brand-dark)">
          En préstamo (descuenta del esperado): <strong>${totalPrestamosAux + totalPrestadosCuadre}</strong> ·
          Recuperadas: <strong>${totalRecupAux + totalRecupCuadre}</strong>
        </div>`;

      return `
        <div style="margin-bottom:1rem">
          <strong>${UI.escapeHtml(nombreAuxEntrega)}</strong>
          <span class="text-muted text-sm">${UI.escapeHtml(placaTxt)} · ${new Date(despacho.created_at).toLocaleDateString('es-CO')}</span>
          <div class="text-muted text-sm" style="margin-top:.2rem">Recibe: <strong>${UI.escapeHtml(AUTH.getCurrentUser() || '')}</strong></div>
        </div>

        ${esConteoCiego ? '' : `
        <div class="card" style="margin-bottom:1rem;padding:.875rem;border-left:4px solid var(--brand)">
          <div style="font-weight:700;font-size:.9rem;margin-bottom:.5rem">Préstamos registrados por el auxiliar en ruta</div>
          ${compHtml}
        </div>`}

        ${cardsHtml}
        <div id="cuadre-extra-cards"></div>

        ${tiposDisponiblesExtra.length ? `
        <div id="cuadre-add-tipo-wrap" style="display:flex;gap:.5rem;align-items:center;margin-bottom:.85rem">
          <select id="cuadre-add-tipo" class="form-control" style="flex:1">
            <option value="">+ Añadir otro tipo recibido (ej. Mediana)...</option>
            ${tiposDisponiblesExtra.map(t => `<option value="${t.id}">${UI.escapeHtml(t.nombre)}</option>`).join('')}
          </select>
          <button type="button" id="btn-cuadre-add-tipo" class="btn btn-secondary btn-sm">Añadir</button>
        </div>` : ''}

        ${esConteoCiego
          ? `<div style="margin-bottom:1rem;padding:.75rem 1rem;background:var(--brand-light);border-radius:var(--radius-sm);font-size:.84rem;color:var(--brand-dark);font-weight:600">
               🔒 Conteo ciego activo: ingresa exactamente lo que llegó en físico. El sistema calculará si hay faltantes al cerrar.
             </div>`
          : `<div id="cuadre-total-preview" style="margin-bottom:1rem;padding:.75rem 1rem;background:var(--gray-50);border-radius:var(--radius-sm);font-weight:700;text-align:right"></div>`}

        <div class="form-group">
          <label>Observaciones del auxiliar (opcional)</label>
          <textarea id="cuadre-observacion" class="form-control" rows="2"
            placeholder="Si hay desacuerdo, escríbelo aquí..."></textarea>
        </div>

        <div style="display:flex;gap:.75rem;margin-top:1rem">
          <button id="btn-cuadre-confirmar" class="btn btn-primary" style="flex:1">
            Firmar y cerrar
          </button>
        </div>`;
    }, null);

    // Bindear cálculo en tiempo real
    setTimeout(() => {
      if (!esConteoCiego) _bindCuadreCalculo(tiposCuadre, valorMap);

      const addBtn = document.getElementById('btn-cuadre-add-tipo');
      const addSel = document.getElementById('cuadre-add-tipo');
      const extraCont = document.getElementById('cuadre-extra-cards');
      addBtn?.addEventListener('click', () => {
        const tid = addSel?.value;
        if (!tid) return;
        const tipoObj = tipos.find(t => t.id === tid);
        if (!tipoObj || tiposCuadre.some(t => t.id === tid)) return;
        tiposCuadre.push(tipoObj);
        extraCont?.insertAdjacentHTML('beforeend', _renderTipoCard(tipoObj));
        addSel.querySelector(`option[value="${CSS.escape(tid)}"]`)?.remove();
        addSel.value = '';
        if (addSel.options.length <= 1) {
          document.getElementById('cuadre-add-tipo-wrap')?.classList.add('hidden');
        }
        if (!esConteoCiego) _bindCuadreCalculo(tiposCuadre, valorMap);
      });

      document.getElementById('btn-cuadre-confirmar')?.addEventListener('click', async () => {
        await _confirmarCuadre(despacho, tiposCuadre, salio, prestamos, recuperaciones, valorMap, auxMap, auxObjMap);
      });
    }, 150);
  }

  function _bindCuadreCalculo(tipos, valorMap) {
    const actualizarTotal = () => {
      let totalFaltante = 0;
      let totalValor    = 0;
      tipos.forEach(t => {
        const regEl  = document.querySelector(`.cuadre-regreso[data-tipo="${t.id}"]`);
        const danEl  = document.querySelector(`.cuadre-danadas[data-tipo="${t.id}"]`);
        const faltEl = document.getElementById(`falt-${t.id}`);
        const valEl  = document.getElementById(`valf-${t.id}`);
        if (!regEl) return;

        const esperado = parseInt(regEl.dataset.esperado, 10) || 0;
        const regreso  = parseInt(regEl.value, 10) || 0;
        const danadas  = parseInt(danEl?.value || '0', 10) || 0;
        const faltante = Math.max(0, esperado - regreso - danadas);
        const valor    = faltante * (parseInt(regEl.dataset.valor, 10) || 0);

        if (faltEl) faltEl.textContent = faltante;
        if (valEl)  valEl.textContent  = faltante > 0 ? `$${valor.toLocaleString('es-CO')}` : '$0';

        totalFaltante += faltante;
        totalValor    += valor;
      });

      const prevEl = document.getElementById('cuadre-total-preview');
      if (prevEl) {
        prevEl.innerHTML = totalFaltante > 0
          ? `<span style="color:var(--danger)">Faltante total: ${totalFaltante} canastillas · $${totalValor.toLocaleString('es-CO')}</span>`
          : `<span style="color:var(--success)">Sin faltantes</span>`;
      }
    };

    document.querySelectorAll('.cuadre-regreso, .cuadre-danadas').forEach(el => {
      el.addEventListener('input', actualizarTotal);
    });
    actualizarTotal();
  }

  async function _confirmarCuadre(despacho, tipos, salio, prestamos, recuperaciones, valorMap, auxMap, auxObjMap = {}) {
    const auxReciboId = AUTH.getCurrentUserId();
    const observacion = document.getElementById('cuadre-observacion')?.value.trim();

    if (!auxReciboId) { UI.toast('Sesión de recibo no válida', 'error'); return; }

    // Recopilar datos por tipo
    const filas = tipos.map(t => {
      const regEl = document.querySelector(`.cuadre-regreso[data-tipo="${t.id}"]`);
      const danEl = document.querySelector(`.cuadre-danadas[data-tipo="${t.id}"]`);
      const s       = salio[t.id]          || 0;
      const p       = prestamos[t.id]      || 0;
      const rec     = recuperaciones[t.id] || 0;
      const esp     = s - p + rec;
      const regreso = parseInt(regEl?.value || '0', 10);
      const danadas = parseInt(danEl?.value || '0', 10);
      const faltante = Math.max(0, esp - regreso - danadas);
      return { tipo_id: t.id, salio: s, prestamos: p, recuperadas: rec, esperado: esp, regreso_bueno: regreso, danadas, faltante };
    });

    const hayFaltante = filas.some(f => f.faltante > 0);

    // Solicitar firma del auxiliar de entrega (quien recibe queda trazado en aux_recibo_id por sesión)
    UI.closeDrawer();

    let firmaAux1 = null;
    if (despacho.aux_entrega_1_id) {
      const nombre1 = auxMap[despacho.aux_entrega_1_id] || 'Aux. Entrega';
      const placaCtx = (despacho.vehiculo_placa && despacho.vehiculo_placa !== 'N/A') ? ` · ${despacho.vehiculo_placa}` : '';
      firmaAux1 = await FIRMA.solicitarFirma(nombre1, 'entrada', `Cuadre${placaCtx}`);
    }

    UI.setLoading(true);
    try {
      // Crear cuadre
      const cuadre = await DB_CARGUE.crearCuadre({
        despacho_id:         despacho.id,
        aux_recibo_id:       auxReciboId,
        observacion:         observacion || null,
        firma_aux_recibo:    null,
        firma_aux_entrega_1: firmaAux1 || null,
      });

      // Crear detalle
      for (const f of filas) {
        await DB_CARGUE.agregarCuadreDetalle({ cuadre_id: cuadre.id, ...f });
      }

      // Crear faltantes
      const quincena = _quincenaActual();
      for (const f of filas.filter(r => r.faltante > 0)) {
        const valorUnit = valorMap[f.tipo_id] || 0;

        // Si hay 2 auxiliares, dividir por 2
        const aux2Id = despacho.aux_entrega_2_id;
        if (aux2Id) {
          const mitad = Math.ceil(f.faltante / 2);
          const otra  = f.faltante - mitad;
          await DB_CARGUE.crearFaltante({ cuadre_id: cuadre.id, auxiliar_id: despacho.aux_entrega_1_id, tipo_id: f.tipo_id, cantidad: mitad,  valor_unitario: valorUnit, quincena });
          if (otra > 0) await DB_CARGUE.crearFaltante({ cuadre_id: cuadre.id, auxiliar_id: aux2Id, tipo_id: f.tipo_id, cantidad: otra, valor_unitario: valorUnit, quincena });
        } else {
          await DB_CARGUE.crearFaltante({ cuadre_id: cuadre.id, auxiliar_id: despacho.aux_entrega_1_id, tipo_id: f.tipo_id, cantidad: f.faltante, valor_unitario: valorUnit, quincena });
        }
      }

      // Actualizar estado despacho
      const estadoFinal = observacion
        ? 'en_disputa'
        : hayFaltante ? 'cerrado_con_faltante' : 'cerrado_sin_novedad';
      await DB_CARGUE.actualizarDespacho(despacho.id, { estado: estadoFinal });

      // Si hay faltante, generar Acta / Documento de descuento
      let actaGenerada = null;
      if (hayFaltante) {
        const auxObj     = auxObjMap[despacho.aux_entrega_1_id] || {};
        const fechaHoy   = new Date().toLocaleDateString('es-CO');
        const totalValor = filas.reduce((s, f) => s + f.faltante * (valorMap[f.tipo_id] || 0), 0);

        const detalleFalt = _formatearDetalleFaltante(filas, tipos);
        const placaInfo   = (despacho.vehiculo_placa && despacho.vehiculo_placa !== 'N/A')
          ? ` (vehículo ${despacho.vehiculo_placa})`
          : '';
        const obsInfo     = observacion ? ` Observaciones: ${observacion}.` : '';

        const textoFirmado =
          `AUTORIZACIÓN DE DESCUENTO POR NÓMINA\n\n` +
          `Ciudad y fecha: Dosquebradas, ${fechaHoy}\n` +
          `Señores: TIENDAS Y MARCAS DEL EJE CAFETERO S.A.S. · NIT 900.973.932-9 · Gestión Humana\n\n` +
          `Yo, ${auxObj.nombre || '—'}, mayor de edad, identificado(a) con cédula de ciudadanía N.° ${auxObj.cedula || '—'}, ` +
          `vinculado(a) a la empresa en el cargo de ${auxObj.cargo || 'Auxiliar de Entrega'}, autorizo de manera libre, voluntaria, expresa e irrevocable a ` +
          `TIENDAS Y MARCAS DEL EJE CAFETERO S.A.S. para descontar de mi salario la suma indicada abajo, conforme al artículo 149 del Código Sustantivo del Trabajo, ` +
          `modificado por el artículo 18 de la Ley 1429 de 2010.\n\n` +
          `Concepto del descuento: Faltante de canastillas${placaInfo}: ${detalleFalt}.${obsInfo}\n` +
          `Valor total: $${totalValor.toLocaleString('es-CO')} (${_numeroALetras(totalValor)} pesos m/cte.)\n` +
          `Periodicidad: Quincenal\n\n` +
          `Declaro que conozco y acepto el valor y el origen de la obligación. Entiendo que el descuento no podrá afectar el salario mínimo legal ni la parte de mi salario que la ley declara inembargable.\n` +
          `Terminación del contrato: si mi contrato de trabajo termina por cualquier causa antes de que la obligación esté pagada, autorizo a la empresa a descontar el saldo pendiente de mi liquidación final de salarios, prestaciones sociales, vacaciones e indemnizaciones, dentro de los límites que permite la ley.\n` +
          `Firmo esta autorización para este caso específico, en constancia de que la he leído y entendido.`;

        actaGenerada = await DB_CARGUE.crearActa({
          tipo_acta:     'cuadre',
          referencia_id: cuadre.id,
          texto_firmado: textoFirmado,
        });
      }

      UI.toast(`Cuadre registrado: ${estadoFinal.replace(/_/g, ' ')}`, hayFaltante ? 'info' : 'success');
      await render();
      if (actaGenerada) {
        await verDocumentoDescuento(despacho.id);
      }
    } catch (err) {
      UI.toast('Error: ' + err.message, 'error');
    }
    UI.setLoading(false);
  }

  async function verDocumentoDescuento(despachoId) {
    UI.setLoading(true);
    try {
      const [despacho, cuadre, tipos, usuarios, auxEntregaAll, valores] = await Promise.all([
        DB_CARGUE.getDespachoById(despachoId),
        DB_CARGUE.getCuadreByDespacho(despachoId),
        DB.getTipos(),
        DB.getUsuarios(),
        DB_CARGUE.getAuxiliaresEntrega(false),
        DB.getValoresVigentes(),
      ]);
      if (!cuadre) { UI.toast('Sin cuadre registrado', 'info'); UI.setLoading(false); return; }

      const [detalle, actas] = await Promise.all([
        DB_CARGUE.getCuadreDetalle(cuadre.id),
        DB.api('GET', `/actas?referencia_id=eq.${encodeURIComponent(cuadre.id)}&order=created_at.desc&limit=1`),
      ]);
      const acta = actas && actas[0] ? actas[0] : null;

      const auxObjMap = {};
      usuarios.forEach(u => { auxObjMap[u.id] = u; });
      auxEntregaAll.forEach(a => { auxObjMap[a.id] = a; });
      const tipoMap = {};
      tipos.forEach(t => { tipoMap[t.id] = t; });
      const valorMap = {};
      valores.forEach(v => { valorMap[v.tipo_id] = v.valor; });

      const auxEntrega = auxObjMap[despacho.aux_entrega_1_id] || {};
      const auxRecibo  = auxObjMap[cuadre.aux_recibo_id] || {};
      const faltRows   = detalle.filter(d => d.faltante > 0);
      const totalVal   = faltRows.reduce((s, d) => s + d.faltante * (valorMap[d.tipo_id] || 0), 0);

      UI.setLoading(false);
      const rawFecha = cuadre.created_at || cuadre.fecha_hora || acta?.created_at || despacho.created_at || despacho.fecha_operacion;
      let fechaTxt = '—';
      if (rawFecha) {
        const dt = new Date(rawFecha);
        if (!isNaN(dt.getTime())) {
          fechaTxt = /^\d{4}-\d{2}-\d{2}$/.test(String(rawFecha))
            ? String(rawFecha).split('-').reverse().join('/')
            : dt.toLocaleString('es-CO');
        }
      }

      const detalleFaltTxt = _formatearDetalleFaltante(faltRows, tipos);
      const placaTxt       = (despacho.vehiculo_placa && despacho.vehiculo_placa !== 'N/A')
        ? ` (vehículo ${despacho.vehiculo_placa})`
        : '';
      const obsTxt         = cuadre.observacion ? ` · Observaciones: ${cuadre.observacion}` : '';

      const valorLetras  = _numeroALetras(totalVal);

      UI.openDrawer('Autorización de descuento', () => `
        <div id="doc-descuento-print" style="background:#fff;padding:.5rem">
          <div style="text-align:center;border-bottom:2px solid var(--border);padding-bottom:.75rem;margin-bottom:1rem">
            <div style="font-weight:800;font-size:1rem">AUTORIZACIÓN DE DESCUENTO POR NÓMINA</div>
            <div class="text-muted text-sm">TIENDAS Y MARCAS DEL EJE CAFETERO S.A.S. · NIT 900.973.932-9</div>
            ${acta ? `<div style="font-family:monospace;font-weight:700;margin-top:.25rem">Consecutivo: ${UI.escapeHtml(acta.consecutivo)}</div>` : ''}
          </div>

          <div style="font-size:.82rem;margin-bottom:.875rem;line-height:1.5">
            <div><strong>Ciudad y fecha:</strong> Dosquebradas, ${UI.escapeHtml(fechaTxt)}</div>
            <div><strong>Señores:</strong> TIENDAS Y MARCAS DEL EJE CAFETERO S.A.S. · NIT 900.973.932-9 · Gestión Humana</div>
            <div><strong>Recibió en bodega:</strong> ${UI.escapeHtml(auxRecibo.nombre || '—')}</div>
          </div>

          <div style="font-size:.8rem;line-height:1.55;margin-bottom:.875rem;text-align:justify">
            Yo, <strong>${UI.escapeHtml(auxEntrega.nombre || '—')}</strong>, mayor de edad,
            identificado(a) con cédula de ciudadanía N.° <strong>${UI.escapeHtml(auxEntrega.cedula || '—')}</strong>,
            y vinculado(a) a la empresa en el cargo de
            <strong>${UI.escapeHtml(auxEntrega.cargo || 'Auxiliar de Entrega')}</strong>,
            autorizo de manera libre, voluntaria, expresa e irrevocable a <strong>TIENDAS Y MARCAS DEL EJE CAFETERO S.A.S.</strong>
            para descontar de mi salario la suma que se indica abajo. Esta autorización se da conforme al artículo 149 del
            Código Sustantivo del Trabajo, modificado por el artículo 18 de la Ley 1429 de 2010.
          </div>

          <div style="padding:.625rem .75rem;background:var(--gray-50);border:1px solid var(--border);border-radius:var(--radius-sm);font-size:.8rem;line-height:1.55;margin-bottom:.875rem">
            <div><strong>Concepto del descuento:</strong> ${UI.escapeHtml(detalleFaltTxt ? `Faltante / daño de canastillas${placaTxt}: ${detalleFaltTxt}${obsTxt}` : `Cierre de ruta${placaTxt}${obsTxt}`)}</div>
            <div><strong>Valor total:</strong> <strong style="color:var(--danger)">$${totalVal.toLocaleString('es-CO')}</strong> (en letras: ${UI.escapeHtml(valorLetras)} pesos m/cte.)</div>
            <div><strong>Periodicidad:</strong> Quincenal</div>
          </div>

          <div class="table-wrapper" style="margin-bottom:.875rem">
            <table class="data-table" style="font-size:.82rem">
              <thead><tr><th>Tipo</th><th style="text-align:right">Faltante / Dañadas</th><th style="text-align:right">Valor</th></tr></thead>
              <tbody>
                ${faltRows.map(r => {
                  const val = r.faltante * (valorMap[r.tipo_id] || 0);
                  return `<tr>
                    <td>${UI.escapeHtml(tipoMap[r.tipo_id]?.nombre || r.tipo_id)}</td>
                    <td style="text-align:right;font-weight:700">${r.faltante}</td>
                    <td style="text-align:right">$${val.toLocaleString('es-CO')}</td>
                  </tr>`;
                }).join('')}
                <tr style="font-weight:800;background:var(--gray-100)">
                  <td colspan="2">Total a descontar</td>
                  <td style="text-align:right;color:var(--danger)">$${totalVal.toLocaleString('es-CO')}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div style="font-size:.78rem;line-height:1.5;color:var(--gray-700);margin-bottom:1rem;text-align:justify">
            <p style="margin:0 0 .4rem">
              Declaro que conozco y acepto el valor y el origen de la obligación. Entiendo que el descuento no podrá afectar el salario mínimo legal ni la parte de mi salario que la ley declara inembargable.
            </p>
            <p style="margin:0 0 .4rem">
              <strong>Terminación del contrato:</strong> si mi contrato de trabajo termina por cualquier causa antes de que la obligación esté pagada, autorizo a la empresa a descontar el saldo pendiente de mi liquidación final de salarios, prestaciones sociales, vacaciones e indemnizaciones, dentro de los límites que permite la ley.
            </p>
            <p style="margin:0">
              Firmo esta autorización para este caso específico, en constancia de que la he leído y entendido.
            </p>
          </div>

          ${cuadre.firma_aux_entrega_1
            ? `<div class="no-print" style="margin-bottom:1rem">
                 <div class="text-muted text-sm" style="margin-bottom:.25rem">Firma digital del auxiliar</div>
                 <img src="${cuadre.firma_aux_entrega_1}" style="max-width:100%;max-height:140px;border:1px solid var(--border);border-radius:var(--radius-sm)" />
               </div>`
            : ''}

          <div style="margin-top:2rem;padding-top:.5rem;max-width:320px">
            <div style="border-bottom:1px solid #1e293b;height:2.75rem;margin-bottom:.35rem"></div>
            <div style="font-size:.78rem;font-weight:700">Firma auxiliar responsable</div>
            <div style="font-size:.75rem;color:var(--gray-600)">${UI.escapeHtml(auxEntrega.nombre || '—')}</div>
            <div style="font-size:.75rem;color:var(--gray-600)">C.C.: ${UI.escapeHtml(auxEntrega.cedula || '—')}</div>
          </div>
        </div>
        <button type="button" class="btn btn-primary btn-block no-print" onclick="window.print()">
          🖨️ Imprimir / Guardar PDF
        </button>
      `, null);
    } catch (err) {
      UI.setLoading(false);
      UI.toast('Error al cargar documento: ' + err.message, 'error');
    }
  }

  function _quincenaActual() {
    const hoy = new Date();
    const q   = hoy.getDate() <= 15 ? '1' : '2';
    return `${hoy.getFullYear()}-${String(hoy.getMonth()+1).padStart(2,'0')}-${q}`;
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

  function _formatearDetalleFaltante(filas, tipos) {
    const tipoMap = {};
    (tipos || []).forEach(t => { tipoMap[t.id] = t; });

    const partes = (filas || [])
      .filter(f => (f.faltante || 0) > 0)
      .map(f => {
        const cant = f.faltante;
        const base = f.tipo_id === 'grande'          ? 'grande'
                   : f.tipo_id === 'mediana'         ? 'mediana'
                   : f.tipo_id === 'pequena'         ? 'pequeña'
                   : f.tipo_id === 'pequena_naranja' ? 'pequeña naranja'
                   : f.tipo_id === 'pequena_negra'   ? 'pequeña negra'
                   : (tipoMap[f.tipo_id]?.nombre || f.tipo_id);
        const label = cant === 1 ? base : (base.endsWith('s') ? base : base + 's');
        const danadas = f.danadas > 0 ? ` (${f.danadas} dañada${f.danadas === 1 ? '' : 's'})` : '';
        return `${cant} ${label}${danadas}`;
      });

    if (!partes.length) return '';
    if (partes.length === 1) return partes[0];
    return partes.slice(0, -1).join(', ') + ' y ' + partes[partes.length - 1];
  }

  function _numeroALetras(num) {
    const n = Math.round(Number(num) || 0);
    if (n === 0) return 'cero';

    const UNIDADES = ['', 'un', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve',
      'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve',
      'veinte', 'veintiún', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'];
    const DECENAS  = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
    const CENTENAS = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];

    function menor1000(v) {
      if (v === 0) return '';
      if (v === 100) return 'cien';
      const c = Math.floor(v / 100);
      const r = v % 100;
      let txt = c > 0 ? CENTENAS[c] : '';
      if (r > 0) {
        if (txt) txt += ' ';
        if (r < 30) {
          txt += UNIDADES[r];
        } else {
          const d = Math.floor(r / 10);
          const u = r % 10;
          txt += DECENAS[d] + (u > 0 ? ' y ' + UNIDADES[u] : '');
        }
      }
      return txt;
    }

    const millones = Math.floor(n / 1000000);
    const miles    = Math.floor((n % 1000000) / 1000);
    const resto    = n % 1000;
    const partes   = [];

    if (millones > 0) {
      partes.push(millones === 1 ? 'un millón' : `${menor1000(millones)} millones`);
    }
    if (miles > 0) {
      partes.push(miles === 1 ? 'mil' : `${menor1000(miles)} mil`);
    }
    if (resto > 0) {
      partes.push(resto === 1 ? 'uno' : menor1000(resto));
    }
    return partes.join(' ');
  }

  function _abrev(nombre) {
    if (!nombre) return '';
    const p = nombre.split(' ');
    return p.length >= 2 ? p[0] + ' ' + p[1] : p[0];
  }

  // ═══════════════════════════════════════════════════════
  // RELACIÓN DE PRÉSTAMOS
  // ═══════════════════════════════════════════════════════

  async function verRelacionPrestamos(despachoId) {
    UI.setLoading(true);
    try {
      const [despacho, comprobantes, tipos, usuarios, auxEntregaAll, clientes] = await Promise.all([
        DB_CARGUE.getDespachoById(despachoId),
        DB_CARGUE.getComprobantes(despachoId),
        DB.getTipos(),
        DB.getUsuarios(false),
        DB_CARGUE.getAuxiliaresEntrega(false),
        DB_CARGUE.getClientes(false),
      ]);

      const auxObjMap  = {};
      usuarios.forEach(u    => { auxObjMap[u.id] = u; });
      auxEntregaAll.forEach(a => { auxObjMap[a.id] = a; });
      const tipoMap    = {};
      tipos.forEach(t  => { tipoMap[t.id] = t; });
      const clienteMap = {};
      clientes.forEach(c => { clienteMap[c.id] = c; });

      const prestamos = comprobantes.filter(c => c.tipo_movimiento === 'prestamo');
      const auxObj    = auxObjMap[despacho.aux_entrega_1_id] || {};

      const rawFecha  = despacho.created_at || despacho.fecha_operacion;
      let fechaTxt    = '—';
      if (rawFecha) {
        const dt = new Date(rawFecha);
        if (!isNaN(dt.getTime())) {
          fechaTxt = /^\d{4}-\d{2}-\d{2}$/.test(String(rawFecha))
            ? String(rawFecha).split('-').reverse().join('/')
            : dt.toLocaleDateString('es-CO');
        }
      }
      const placaTxt = (despacho.vehiculo_placa && despacho.vehiculo_placa !== 'N/A')
        ? despacho.vehiculo_placa : 'No asignado';

      // Totales por tipo
      const totales = {};
      prestamos.forEach(p => {
        totales[p.tipo_id] = (totales[p.tipo_id] || 0) + p.cantidad;
      });
      const totalGeneral = prestamos.reduce((s, p) => s + p.cantidad, 0);

      UI.setLoading(false);
      UI.openDrawer('Relación de préstamos en ruta', () => `
        <div id="doc-prestamos-print" style="background:#fff;padding:.5rem">
          <div style="text-align:center;border-bottom:2px solid var(--border);padding-bottom:.75rem;margin-bottom:1rem">
            <div style="font-weight:800;font-size:1rem">RELACIÓN DE CANASTILLAS EN PRÉSTAMO</div>
            <div class="text-muted text-sm">TIENDAS Y MARCAS DEL EJE CAFETERO S.A.S. · NIT 900.973.932-9</div>
          </div>

          <div style="font-size:.82rem;margin-bottom:.875rem;line-height:1.6">
            <div><strong>Fecha:</strong> ${UI.escapeHtml(fechaTxt)}</div>
            <div><strong>Auxiliar:</strong> ${UI.escapeHtml(auxObj.nombre || '—')} · CC ${UI.escapeHtml(auxObj.cedula || '—')}</div>
            <div><strong>Vehículo:</strong> ${UI.escapeHtml(placaTxt)}</div>
            <div><strong>Total en préstamo:</strong> <strong style="color:var(--warning)">${totalGeneral} canastillas</strong></div>
          </div>

          ${prestamos.length === 0
            ? `<div class="empty-state" style="padding:1.5rem 0">
                 <div class="empty-icon">✅</div>
                 <div>No hay préstamos registrados en esta ruta.</div>
               </div>`
            : `<div class="table-wrapper" style="margin-bottom:.875rem">
                <table class="data-table" style="font-size:.82rem">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Cliente</th>
                      <th>Zona</th>
                      <th style="text-align:center">Tipo</th>
                      <th style="text-align:right">Cant.</th>
                      <th>Hora</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${prestamos.map((p, i) => {
                      const cli  = clienteMap[p.cliente_id];
                      const hora = new Date(p.fecha_hora).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
                      return `<tr>
                        <td>${i + 1}</td>
                        <td><strong>${UI.escapeHtml(cli?.nombre || 'Sin cliente')}</strong></td>
                        <td>${UI.escapeHtml(cli?.zona || '—')}</td>
                        <td style="text-align:center">${UI.escapeHtml(tipoMap[p.tipo_id]?.nombre || p.tipo_id)}</td>
                        <td style="text-align:right;font-weight:700">${p.cantidad}</td>
                        <td>${hora}</td>
                      </tr>`;
                    }).join('')}
                  </tbody>
                  <tfoot>
                    ${Object.entries(totales).map(([tid, cant]) =>
                      `<tr style="background:var(--gray-100);font-weight:700">
                        <td colspan="4">Subtotal ${UI.escapeHtml(tipoMap[tid]?.nombre || tid)}</td>
                        <td style="text-align:right">${cant}</td>
                        <td></td>
                      </tr>`
                    ).join('')}
                    <tr style="background:var(--brand-light);font-weight:800">
                      <td colspan="4">TOTAL EN PRÉSTAMO</td>
                      <td style="text-align:right;color:var(--brand-dark)">${totalGeneral}</td>
                      <td></td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              <div style="font-size:.78rem;color:var(--gray-600);margin-bottom:1rem;text-align:justify">
                Las canastillas indicadas en esta relación fueron entregadas temporalmente a los clientes
                relacionados durante la ruta del ${UI.escapeHtml(fechaTxt)}. El auxiliar <strong>${UI.escapeHtml(auxObj.nombre || '—')}</strong>
                es responsable de su recuperación en rutas posteriores o de reportar su estado.
              </div>`}

          <div style="margin-top:1.5rem;display:grid;grid-template-columns:1fr 1fr;gap:2rem">
            <div style="text-align:center">
              <div style="border-top:1px solid #1e293b;padding-top:.35rem;font-size:.75rem;font-weight:700">
                ${UI.escapeHtml(auxObj.nombre || '—')}<br>
                <span style="font-weight:400;color:var(--gray-600)">C.C. ${UI.escapeHtml(auxObj.cedula || '—')}</span>
              </div>
            </div>
            <div style="text-align:center">
              <div style="border-top:1px solid #1e293b;padding-top:.35rem;font-size:.75rem;font-weight:700">
                Recibido en bodega<br>
                <span style="font-weight:400;color:var(--gray-600)">Firma y nombre</span>
              </div>
            </div>
          </div>
        </div>

        <button type="button" class="btn btn-primary btn-block no-print" style="margin-top:1rem" onclick="window.print()">
          🖨️ Imprimir / Guardar PDF
        </button>
      `, null);
    } catch (err) {
      UI.setLoading(false);
      UI.toast('Error al cargar préstamos: ' + err.message, 'error');
    }
  }

  return { render, abrirCuadre, verDocumentoDescuento, verRelacionPrestamos };
})();
