/**
 * ui-cargue.js — Fase 3: Cargue al vehículo con firma y acta
 * Control de Canastillas TYM
 */

const UI_CARGUE = (() => {

  const TIPOS = { grande: 'Grande', mediana: 'Mediana', pequena: 'Pequeña' };

  // ═══════════════════════════════════════════════════════
  // RENDER PRINCIPAL
  // ═══════════════════════════════════════════════════════

  async function render() {
    const bodyEl = document.getElementById('cargue-lista');
    if (!bodyEl) return;

    UI.setLoading(true);
    try {
      const hoy       = new Date().toISOString().split('T')[0];
      const [despachos, vehiculos, usuarios, auxEntregaAll] = await Promise.all([
        DB_CARGUE.getDespachos(hoy),
        DB.getVehiculos(true),
        DB.getUsuarios(true),
        DB_CARGUE.getAuxiliaresEntrega(false),
      ]);

      const puedeCrear = AUTH.tieneAlgunRol('aux_despacho','administrador','jefe_logistico');

      let html = '';

      if (puedeCrear) {
        html += `
          <div style="margin-bottom:1.25rem">
            <button class="btn btn-primary" id="btn-nuevo-cargue-action">
              + Nuevo cargue
            </button>
          </div>`;
      }

      if (!despachos.length) {
        html += `
          <div class="empty-state">
            <div class="empty-icon">🚛</div>
            <div class="empty-title">Sin cargues hoy</div>
            <div class="empty-sub">Registra el primer cargue del día.</div>
          </div>`;
      } else {
        const auxMap = {};
        usuarios.forEach(u => { auxMap[u.id] = u.nombre; });
        auxEntregaAll.forEach(a => { auxMap[a.id] = a.nombre; });
        const vehMap = {};
        vehiculos.forEach(v => { vehMap[v.placa] = v; });

        html += despachos.map(d => {
          const estadoBadge = {
            en_ruta:               '<span class="badge badge-orange">En ruta</span>',
            cerrado_sin_novedad:   '<span class="badge badge-green">Cerrado sin novedad</span>',
            cerrado_con_faltante:  '<span class="badge badge-red">Cerrado con faltante</span>',
            en_disputa:            '<span class="badge badge-orange">En disputa</span>',
          }[d.estado] || d.estado;

          const aux1 = d.aux_entrega_1_id ? _abrev(auxMap[d.aux_entrega_1_id] || '') : '—';
          const aux2 = d.aux_entrega_2_id ? _abrev(auxMap[d.aux_entrega_2_id] || '') : null;

          return `
            <div class="card" style="margin-bottom:.875rem">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:.5rem">
                <div>
                  <div style="font-size:1.1rem;font-weight:800">${UI.escapeHtml(d.vehiculo_placa)}</div>
                  <div class="text-muted text-sm">
                    Aux. entrega: ${UI.escapeHtml(aux1)}${aux2 ? ' · ' + UI.escapeHtml(aux2) : ''}
                  </div>
                </div>
                <div style="display:flex;align-items:center;gap:.5rem;flex-wrap:wrap">
                  ${estadoBadge}
                  <button class="btn btn-secondary btn-sm"
                    onclick="UI_CARGUE.verDetalle('${d.id}')">Ver detalle</button>
                  ${d.estado === 'en_ruta' && AUTH.puedeVer('recibo-cuadre')
                    ? `<button class="btn btn-primary btn-sm"
                        onclick="APP.navigateTo('recibo-cuadre')">Ir a cuadre</button>`
                    : ''}
                </div>
              </div>
            </div>`;
        }).join('');
      }

      bodyEl.innerHTML = html;

      document.getElementById('btn-nuevo-cargue-action')?.addEventListener('click', () => {
        abrirFormularioCargue();
      });

    } catch (err) {
      bodyEl.innerHTML = `<div class="empty-state"><div class="empty-icon">⚠️</div><div>${UI.escapeHtml(err.message)}</div></div>`;
    }
    UI.setLoading(false);
  }

  // ═══════════════════════════════════════════════════════
  // FORMULARIO NUEVO CARGUE
  // ═══════════════════════════════════════════════════════

  async function abrirFormularioCargue() {
    const [vehiculos, auxiliaresEntrega, zonasLib, tipos] = await Promise.all([
      DB.getVehiculos(true),
      DB_CARGUE.getAuxiliaresEntrega(true),
      DB.api('GET', '/programacion_zona?estado=eq.liberada&order=fecha_operacion.desc,zona.asc'),
      DB.getTipos(),
    ]);

    const tipoMap = {};
    tipos.forEach(t => { tipoMap[t.id] = t; });

    const auxEntrega = auxiliaresEntrega;

    UI.openDrawer('Nuevo cargue', () => `
      <form id="form-cargue" novalidate>
        <div class="form-group">
          <label>Vehículo <span class="text-muted text-sm">(informativo, opcional)</span></label>
          <select id="c-vehiculo" class="form-control">
            <option value="N/A">Sin vehículo / No aplica</option>
            ${vehiculos.map(v => `<option value="${UI.escapeHtml(v.placa)}">${UI.escapeHtml(v.placa)}${v.descripcion ? ' — ' + UI.escapeHtml(v.descripcion) : ''}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label>Auxiliar que recibe las canastillas</label>
          <select id="c-aux-entrega-1" class="form-control" required>
            <option value="">Seleccionar...</option>
            ${auxEntrega.map(u => `<option value="${u.id}">${UI.escapeHtml(u.nombre)}</option>`).join('')}
          </select>
        </div>

        <div class="form-group">
          <label>Zonas a cargar</label>
          ${zonasLib.length === 0
            ? '<p class="text-muted text-sm">No hay zonas liberadas. El despachador debe verificar primero.</p>'
            : `<div style="max-height:260px;overflow-y:auto;border:1px solid var(--border);border-radius:var(--radius-sm);padding:.5rem">
                ${zonasLib.map(z => {
                  const t = tipoMap[z.tipo_id] || {};
                  return `<label class="checkbox-label">
                    <input type="checkbox" name="zonas" value="${z.id}"
                      data-zona="${z.zona}" data-tipo="${z.tipo_id}"
                      data-cantidad="${z.cantidad_programada}" />
                    <strong>${UI.escapeHtml(z.zona)}</strong> — ${UI.escapeHtml(t.nombre || z.tipo_id)} — ${z.cantidad_programada} uds.
                  </label>`;
                }).join('')}
              </div>`}
        </div>

        <div id="c-zonas-detalle"></div>

        <button type="submit" class="btn btn-primary btn-block" style="margin-top:1.25rem">
          Registrar cargue
        </button>
      </form>`,
    async () => {
      const vehiculo     = document.getElementById('c-vehiculo')?.value || 'N/A';
      const auxEnt1      = document.getElementById('c-aux-entrega-1')?.value;
      const zonasChecked = [...document.querySelectorAll('input[name="zonas"]:checked')];

      if (!auxEnt1)             { UI.toast('Selecciona el auxiliar', 'error'); return; }
      if (!zonasChecked.length) { UI.toast('Selecciona al menos una zona', 'error'); return; }

      await _procesarCargue({
        vehiculo,
        auxDesp: AUTH.getCurrentUserId(),
        auxEnt1,
        zonas: zonasChecked.map(cb => ({
          programacionId: cb.value,
          zona:           cb.dataset.zona,
          tipo_id:        cb.dataset.tipo,
          cantidad:       parseInt(cb.dataset.cantidad, 10),
        })),
        tipoMap,
      });
    });
  }

  async function _procesarCargue({ vehiculo, auxDesp, auxEnt1, zonas, tipoMap }) {
    UI.setLoading(true);
    try {
      const hoy = new Date().toISOString().split('T')[0];

      // Crear despacho
      const despacho = await DB_CARGUE.crearDespacho({
        fecha_operacion:  hoy,
        vehiculo_placa:   vehiculo || 'N/A',
        aux_despacho_id:  auxDesp  || null,
        aux_entrega_1_id: auxEnt1,
        aux_entrega_2_id: null,
      });

      // Crear detalle por zona
      for (const z of zonas) {
        await DB_CARGUE.agregarDetalleDespacho({
          despacho_id:        despacho.id,
          programacion_id:    z.programacionId,
          zona:               z.zona,
          tipo_id:            z.tipo_id,
          cantidad_liberada:  z.cantidad,
          cantidad_reduccion: 0,
          cantidad_bajas:     0,
          cantidad_neg_leche: 0,
          cantidad_final:     z.cantidad,
        });
        await DB_PROG.actualizarEstadoZona(z.programacionId, 'cargada');
      }

      // Solicitar firma del auxiliar
      const auxData = await DB_CARGUE.getAuxiliarEntregaById(auxEnt1);
      const nombreAux = auxData?.nombre || 'Auxiliar';

      UI.setLoading(false);
      UI.closeDrawer();

      await _solicitarFirmasCargue(despacho, { nombreAux, auxEnt1, zonas, tipoMap });

    } catch (err) {
      UI.toast('Error al crear cargue: ' + err.message, 'error');
      UI.setLoading(false);
    }
  }

  async function _solicitarFirmasCargue(despacho, { nombreAux, auxEnt1, zonas, tipoMap }) {
    const totales = {};
    zonas.forEach(z => {
      totales[z.tipo_id] = (totales[z.tipo_id] || 0) + z.cantidad;
    });

    const zonasCodigos = zonas.map(z => z.zona).join(', ');
    const fecha = new Date().toLocaleDateString('es-CO');
    const hora  = new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });

    const firmaAux = await FIRMA.solicitarFirma(nombreAux, 'salida',
      `Cargue · ${zonasCodigos} · ${fecha} ${hora}`);

    UI.setLoading(true);
    try {
      await DB_CARGUE.actualizarDespacho(despacho.id, {
        firma_aux_entrega_1: firmaAux || null,
      });
      UI.toast('Cargue registrado correctamente', 'success');
      await render();
    } catch (err) {
      UI.toast('Error al guardar firma: ' + err.message, 'error');
    }
    UI.setLoading(false);
  }

  // ═══════════════════════════════════════════════════════
  // VER DETALLE
  // ═══════════════════════════════════════════════════════

  async function verDetalle(despachoId) {
    UI.setLoading(true);
    try {
      const [despacho, detalle, usuarios, auxEntregaAll, tipos] = await Promise.all([
        DB_CARGUE.getDespachoById(despachoId),
        DB_CARGUE.getDespachoDetalle(despachoId),
        DB.getUsuarios(),
        DB_CARGUE.getAuxiliaresEntrega(false),
        DB.getTipos(),
      ]);

      const auxMap  = {};
      usuarios.forEach(u => { auxMap[u.id] = u.nombre; });
      auxEntregaAll.forEach(a => { auxMap[a.id] = a.nombre; });
      const tipoMap = {};
      tipos.forEach(t => { tipoMap[t.id] = t; });

      const totalFinal = detalle.reduce((s, d) => s + d.cantidad_final, 0);

      UI.openDrawer(`Despacho · ${despacho.vehiculo_placa}`, () => `
        <div style="display:flex;flex-wrap:wrap;gap:.5rem;margin-bottom:1rem">
          <span class="role-chip">${UI.escapeHtml(despacho.vehiculo_placa)}</span>
          <span class="role-chip">${new Date(despacho.created_at).toLocaleDateString('es-CO')}</span>
          <span class="role-chip">Aux: ${UI.escapeHtml(_abrev(auxMap[despacho.aux_entrega_1_id] || ''))}</span>
          ${despacho.aux_entrega_2_id ? `<span class="role-chip">${UI.escapeHtml(_abrev(auxMap[despacho.aux_entrega_2_id] || ''))}</span>` : ''}
        </div>
        <div class="table-wrapper">
          <table class="data-table" style="font-size:.85rem">
            <thead><tr>
              <th>Zona</th><th>Tipo</th><th style="text-align:right">Liberado</th>
              <th style="text-align:right">Final</th>
            </tr></thead>
            <tbody>
              ${detalle.map(d => `<tr>
                <td style="font-family:monospace;font-weight:700">${UI.escapeHtml(d.zona)}</td>
                <td>${UI.escapeHtml(tipoMap[d.tipo_id]?.nombre || d.tipo_id)}</td>
                <td style="text-align:right">${d.cantidad_liberada}</td>
                <td style="text-align:right;font-weight:700">${d.cantidad_final}</td>
              </tr>`).join('')}
              <tr style="background:var(--gray-100);font-weight:800">
                <td colspan="3">Total</td>
                <td style="text-align:right">${totalFinal}</td>
              </tr>
            </tbody>
          </table>
        </div>
        ${despacho.firma_aux_entrega_1
          ? `<div style="margin-top:1rem">
               <div class="text-muted text-sm" style="margin-bottom:.25rem">Firma aux. entrega</div>
               <img src="${despacho.firma_aux_entrega_1}" style="max-width:100%;border:1px solid var(--border);border-radius:var(--radius-sm)" />
             </div>`
          : '<p class="text-muted text-sm" style="margin-top:1rem">Sin firma registrada</p>'}
      `);
    } catch (err) {
      UI.toast('Error: ' + err.message, 'error');
    }
    UI.setLoading(false);
  }

  function _abrev(nombre) {
    if (!nombre) return '';
    const p = nombre.split(' ');
    return p.length >= 2 ? p[0] + ' ' + p[1] : p[0];
  }

  return { render, verDetalle, abrirFormularioCargue };
})();
