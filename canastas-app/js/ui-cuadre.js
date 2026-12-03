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
      const hoy       = new Date().toISOString().split('T')[0];
      const [despachos, usuarios, auxEntregaAll] = await Promise.all([
        DB_CARGUE.getDespachos(hoy),
        DB.getUsuarios(),
        DB_CARGUE.getAuxiliaresEntrega(false),
      ]);
      const enRuta    = despachos.filter(d => d.estado === 'en_ruta');
      const cerrados  = despachos.filter(d => d.estado !== 'en_ruta');
      const auxMap    = {};
      usuarios.forEach(u => { auxMap[u.id] = u.nombre; });
      auxEntregaAll.forEach(a => { auxMap[a.id] = a.nombre; });

      let html = '';

      if (enRuta.length) {
        html += `<h3 style="margin-bottom:.75rem;font-size:1rem;color:var(--gray-700)">En ruta — pendientes de cuadre</h3>`;
        html += enRuta.map(d => {
          const nombreAux = auxMap[d.aux_entrega_1_id] || 'Sin auxiliar';
          const placaInfo = (d.vehiculo_placa && d.vehiculo_placa !== 'N/A') ? ` · ${d.vehiculo_placa}` : '';
          return `
          <div class="card" style="margin-bottom:.875rem;border-left:4px solid var(--warning)">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:.5rem">
              <div>
                <div style="font-size:1.05rem;font-weight:800">${UI.escapeHtml(nombreAux)}</div>
                <div class="text-muted text-sm">En ruta${UI.escapeHtml(placaInfo)}</div>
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
                ${badge}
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
    usuarios.forEach(u => { auxMap[u.id] = u.nombre; });
    auxEntregaAll.forEach(a => { auxMap[a.id] = a.nombre; });
    const clienteMap = {};
    clientes.forEach(c => { clienteMap[c.id] = c.nombre; });

    // Calcular salió por tipo desde detalle
    const salio = {};
    detalle.forEach(d => {
      salio[d.tipo_id] = (salio[d.tipo_id] || 0) + d.cantidad_final;
    });

    // Préstamos del día por tipo
    const prestamos = {};
    comprobantes.filter(c => c.tipo_movimiento === 'prestamo').forEach(c => {
      prestamos[c.tipo_id] = (prestamos[c.tipo_id] || 0) + c.cantidad;
    });

    const nombreAuxEntrega = auxMap[despacho.aux_entrega_1_id] || 'Auxiliar';
    const placaTxt = (despacho.vehiculo_placa && despacho.vehiculo_placa !== 'N/A') ? ` · ${despacho.vehiculo_placa}` : '';

    UI.openDrawer(`Cuadre · ${_abrev(nombreAuxEntrega)}`, () => {
      const cardsHtml = tipos.map(t => {
        const s = salio[t.id] || 0;
        const p = prestamos[t.id] || 0;
        const esp = s - p;
        return `
          <div class="card" id="cuadre-row-${t.id}" style="margin-bottom:.75rem;padding:.875rem">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:.65rem;flex-wrap:wrap;gap:.25rem">
              <strong style="font-size:1rem">${UI.escapeHtml(t.nombre)}</strong>
              <span class="text-muted text-sm">
                Salió: <strong>${s}</strong> · Préstamos: <strong>${p}</strong> · Esperado: <strong>${esp}</strong>
              </span>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:.75rem;margin-bottom:.5rem">
              <div>
                <label style="font-size:.8rem;font-weight:600;display:block;margin-bottom:.25rem">Regresó (buen estado)</label>
                <input class="form-control cuadre-regreso" type="number" inputmode="numeric"
                  min="0" max="${esp}" value="0"
                  style="font-size:1.15rem;font-weight:700;text-align:center;padding:.5rem"
                  data-tipo="${t.id}" data-esperado="${esp}" data-valor="${valorMap[t.id] || 0}" />
              </div>
              <div>
                <label style="font-size:.8rem;font-weight:600;display:block;margin-bottom:.25rem">Dañadas</label>
                <input class="form-control cuadre-danadas" type="number" inputmode="numeric"
                  min="0" value="0"
                  style="font-size:1.15rem;font-weight:700;text-align:center;padding:.5rem"
                  data-tipo="${t.id}" />
              </div>
            </div>
            <div style="display:flex;justify-content:space-between;font-size:.85rem;padding-top:.35rem;border-top:1px solid var(--border)">
              <span>Faltante: <strong class="cuadre-faltante-cell" id="falt-${t.id}" style="color:var(--danger)">0</strong></span>
              <span class="cuadre-valor-cell" id="valf-${t.id}" style="font-weight:700;color:var(--danger)">$0</span>
            </div>
          </div>`;
      }).join('');

      return `
        <div style="margin-bottom:1rem">
          <strong>${UI.escapeHtml(nombreAuxEntrega)}</strong>
          <span class="text-muted text-sm">${UI.escapeHtml(placaTxt)} · ${new Date(despacho.created_at).toLocaleDateString('es-CO')}</span>
          <div class="text-muted text-sm" style="margin-top:.2rem">Recibe: <strong>${UI.escapeHtml(AUTH.getCurrentUser() || '')}</strong></div>
        </div>

        ${cardsHtml}

        <div id="cuadre-total-preview" style="margin-bottom:1rem;padding:.75rem 1rem;background:var(--gray-50);border-radius:var(--radius-sm);font-weight:700;text-align:right"></div>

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
      _bindCuadreCalculo(tipos, valorMap);
      document.getElementById('btn-cuadre-confirmar')?.addEventListener('click', async () => {
        await _confirmarCuadre(despacho, tipos, salio, prestamos, valorMap, auxMap);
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

  async function _confirmarCuadre(despacho, tipos, salio, prestamos, valorMap, auxMap) {
    const auxReciboId = AUTH.getCurrentUserId();
    const observacion = document.getElementById('cuadre-observacion')?.value.trim();

    if (!auxReciboId) { UI.toast('Sesión de recibo no válida', 'error'); return; }

    // Recopilar datos por tipo
    const filas = tipos.map(t => {
      const regEl = document.querySelector(`.cuadre-regreso[data-tipo="${t.id}"]`);
      const danEl = document.querySelector(`.cuadre-danadas[data-tipo="${t.id}"]`);
      const s       = salio[t.id] || 0;
      const p       = prestamos[t.id] || 0;
      const esp     = s - p;
      const regreso = parseInt(regEl?.value || '0', 10);
      const danadas = parseInt(danEl?.value || '0', 10);
      const faltante = Math.max(0, esp - regreso - danadas);
      return { tipo_id: t.id, salio: s, prestamos: p, esperado: esp, regreso_bueno: regreso, danadas, recuperadas: 0, faltante };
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

      UI.toast(`Cuadre registrado: ${estadoFinal.replace(/_/g, ' ')}`, hayFaltante ? 'info' : 'success');
      await render();
    } catch (err) {
      UI.toast('Error: ' + err.message, 'error');
    }
    UI.setLoading(false);
  }

  function _quincenaActual() {
    const hoy = new Date();
    const q   = hoy.getDate() <= 15 ? '1' : '2';
    return `${hoy.getFullYear()}-${String(hoy.getMonth()+1).padStart(2,'0')}-${q}`;
  }

  function _abrev(nombre) {
    if (!nombre) return '';
    const p = nombre.split(' ');
    return p.length >= 2 ? p[0] + ' ' + p[1] : p[0];
  }

  return { render, abrirCuadre };
})();
