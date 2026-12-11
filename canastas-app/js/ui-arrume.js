/**
 * ui-arrume.js — Conteo físico del arrume vs facturación
 * Control de Canastas PWA · Alpina
 *
 * Pantalla principal:
 *  - Tabla con todas las zonas del día (de facturación/stock_diario)
 *  - Por cada zona: cantidad facturación | campo conteo físico | diferencia en tiempo real
 *  - Botón "Guardar todo" al final
 *  - Resumen de totales y diferencias
 */

const UI_ARRUME = (() => {

  // Estado local del formulario de conteo
  let _conteos = {};   // { zona_id: { grandes_fisico, pequenas_fisico } }
  let _stockHoy = [];
  let _conteoGuardado = {};

  // ─── Pantalla principal ───────────────────────────────────────────────────
  async function renderConteoArrume() {
    UI.setLoading(true);
    try {
      const hoy = new Date().toISOString().split('T')[0];
      const [comparativo, zonas] = await Promise.all([
        DB_ARRUME.getComparativoHoy(),
        DB_ZONAS.getZonas(),
      ]);

      const zonaMap = {};
      zonas.forEach(z => { zonaMap[z.id] = z; });

      _stockHoy = comparativo;
      _conteos  = {};
      _conteoGuardado = {};

      // Cargar valores ya guardados en el estado local
      comparativo.forEach(row => {
        if (row.contado) {
          _conteos[row.zona_id] = {
            grandes_fisico:  row.g_fisico  ?? 0,
            pequenas_fisico: row.p_fisico  ?? 0,
          };
          _conteoGuardado[row.zona_id] = true;
        }
      });

      const contadas  = comparativo.filter(r => r.contado).length;
      const total     = comparativo.length;
      const progPct   = total > 0 ? Math.round((contadas / total) * 100) : 0;

      const container = document.getElementById('section-arrume');
      if (!container) return;

      if (comparativo.length === 0) {
        container.querySelector('#arrume-body').innerHTML = `
          <div style="text-align:center;padding:3rem 1.5rem;color:var(--gray-500)">
            <div style="font-size:3rem;margin-bottom:1rem">📋</div>
            <div style="font-size:1.1rem;font-weight:700;color:var(--gray-700);margin-bottom:.5rem">Sin stock cargado hoy</div>
            <div style="font-size:.9rem;margin-bottom:1.5rem">Primero carga el archivo de facturación en <strong>Zonas → Cargar Excel</strong></div>
            <button class="btn btn-primary" onclick="APP.navigateTo('zonas')">📂 Ir a Zonas</button>
          </div>`;
        document.getElementById('arrume-progress-bar')?.style && (document.getElementById('arrume-progress-bar').style.width = '0%');
        document.getElementById('arrume-progress-label') && (document.getElementById('arrume-progress-label').textContent = '0 / 0 zonas contadas');
        _renderResumen([]);
        UI.setLoading(false);
        return;
      }

      // Barra de progreso
      const progBar = document.getElementById('arrume-progress-bar');
      const progLabel = document.getElementById('arrume-progress-label');
      if (progBar)   progBar.style.width = progPct + '%';
      if (progLabel) progLabel.textContent = `${contadas} / ${total} zonas contadas`;

      // Tabla
      const tbody = document.getElementById('arrume-tbody');
      if (!tbody) { UI.setLoading(false); return; }

      // Agregar campo descripción si no existe
      let descEl = document.getElementById('arrume-descripcion');
      if (!descEl) {
        const descWrap = document.createElement('div');
        descWrap.style.cssText = 'margin-bottom:1rem';
        descWrap.innerHTML = `
          <label style="font-size:.875rem;font-weight:700;color:var(--gray-700);display:block;margin-bottom:.375rem">
            Descripción del conteo <span style="color:var(--danger)">*</span>
          </label>
          <textarea id="arrume-descripcion" class="form-control" rows="2"
            placeholder="Ej: Conteo realizado por Juan, turno mañana..." 
            style="resize:vertical"></textarea>`;
        tbody.parentElement.parentElement.insertBefore(descWrap, tbody.parentElement);
      }

      tbody.innerHTML = comparativo.map(row => _buildFila(row, zonaMap)).join('');

      // Bindear inputs
      _bindInputs(comparativo);

      // Resumen inicial
      _renderResumen(comparativo);

    } catch (err) {
      UI.toast('Error al cargar conteo: ' + err.message, 'error');
    }
    UI.setLoading(false);
  }

  // ─── Construir fila de la tabla ───────────────────────────────────────────
  function _buildFila(row, zonaMap) {
    const zona   = zonaMap[row.zona_id] || {};
    const gFact  = row.g_facturacion;
    const pFact  = row.p_facturacion;
    const gFis   = row.g_fisico  ?? (_conteos[row.zona_id]?.grandes_fisico  ?? '');
    const pFis   = row.p_fisico  ?? (_conteos[row.zona_id]?.pequenas_fisico ?? '');
    const contado = row.contado || !!_conteos[row.zona_id];

    const gDif = (gFis !== '' && gFis !== null) ? (Number(gFis) - gFact) : null;
    const pDif = (pFis !== '' && pFis !== null) ? (Number(pFis) - pFact) : null;

    const rowClass = contado ? 'arrume-row arrume-row-done' : 'arrume-row';

    return `<tr class="${rowClass}" id="arr-row-${_esc(row.zona_id)}">
      <td>
        <div style="font-weight:800;font-family:monospace;font-size:.95rem;color:var(--gray-900)">${UI.escapeHtml(row.zona_id)}</div>
        ${zona.nombre ? `<div style="font-size:.75rem;color:var(--gray-500)">${UI.escapeHtml(zona.nombre)}</div>` : ''}
      </td>
      <td class="td-num arr-fact">
        <div style="font-size:1rem;font-weight:700;color:var(--brand)">${gFact}</div>
        <div style="font-size:.75rem;color:var(--gray-500)">grandes</div>
      </td>
      <td class="td-num arr-fact">
        <div style="font-size:1rem;font-weight:700;color:var(--success)">${pFact}</div>
        <div style="font-size:.75rem;color:var(--gray-500)">pequeñas</div>
      </td>
      <td class="td-num">
        <div class="arrume-spinbox">
          <button type="button" class="arr-spin-btn arr-minus" data-zona="${_esc(row.zona_id)}" data-tipo="g">−</button>
          <input
            id="arr-g-${_esc(row.zona_id)}"
            class="arr-input"
            type="number" min="0"
            value="${gFis !== '' && gFis !== null ? gFis : ''}"
            placeholder="—"
            data-zona="${_esc(row.zona_id)}"
            data-tipo="g"
          />
          <button type="button" class="arr-spin-btn arr-plus" data-zona="${_esc(row.zona_id)}" data-tipo="g">+</button>
        </div>
      </td>
      <td class="td-num">
        <div class="arrume-spinbox">
          <button type="button" class="arr-spin-btn arr-minus" data-zona="${_esc(row.zona_id)}" data-tipo="p">−</button>
          <input
            id="arr-p-${_esc(row.zona_id)}"
            class="arr-input"
            type="number" min="0"
            value="${pFis !== '' && pFis !== null ? pFis : ''}"
            placeholder="—"
            data-zona="${_esc(row.zona_id)}"
            data-tipo="p"
          />
          <button type="button" class="arr-spin-btn arr-plus" data-zona="${_esc(row.zona_id)}" data-tipo="p">+</button>
        </div>
      </td>
      <td class="td-num" id="arr-dif-g-${_esc(row.zona_id)}">${_difHtml(gDif)}</td>
      <td class="td-num" id="arr-dif-p-${_esc(row.zona_id)}">${_difHtml(pDif)}</td>
      <td style="text-align:center">
        <span id="arr-estado-${_esc(row.zona_id)}" class="${contado ? 'arrume-badge-ok' : 'arrume-badge-pend'}">
          ${contado ? '✓ Contado' : '⏳ Pendiente'}
        </span>
      </td>
    </tr>`;
  }

  // ─── Bindear eventos de la tabla ─────────────────────────────────────────
  function _bindInputs(comparativo) {
    const tbody = document.getElementById('arrume-tbody');
    if (!tbody) return;

    // Spinbox buttons
    tbody.querySelectorAll('.arr-spin-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const zonaId = btn.dataset.zona;
        const tipo   = btn.dataset.tipo;
        const inp    = document.getElementById(`arr-${tipo}-${zonaId}`);
        if (!inp) return;
        const v = parseInt(inp.value || '0', 10) || 0;
        inp.value = btn.classList.contains('arr-plus') ? v + 1 : Math.max(0, v - 1);
        _onInputChange(zonaId, tipo, inp.value);
      });
    });

    // Inputs directos
    tbody.querySelectorAll('.arr-input').forEach(inp => {
      inp.addEventListener('input', () => {
        _onInputChange(inp.dataset.zona, inp.dataset.tipo, inp.value);
      });
    });
  }

  function _onInputChange(zonaId, tipo, value) {
    if (!_conteos[zonaId]) _conteos[zonaId] = { grandes_fisico: '', pequenas_fisico: '' };

    if (tipo === 'g') {
      _conteos[zonaId].grandes_fisico  = value === '' ? '' : parseInt(value, 10) || 0;
    } else {
      _conteos[zonaId].pequenas_fisico = value === '' ? '' : parseInt(value, 10) || 0;
    }

    // Actualizar diferencia en vivo
    const row = _stockHoy.find(r => r.zona_id === zonaId);
    if (!row) return;

    const c  = _conteos[zonaId];
    const gFis = c.grandes_fisico;
    const pFis = c.pequenas_fisico;
    const gDif = (gFis !== '' && gFis !== null) ? gFis - row.g_facturacion : null;
    const pDif = (pFis !== '' && pFis !== null) ? pFis - row.p_facturacion : null;

    const dGEl = document.getElementById(`arr-dif-g-${zonaId}`);
    const dPEl = document.getElementById(`arr-dif-p-${zonaId}`);
    if (dGEl) dGEl.innerHTML = _difHtml(gDif);
    if (dPEl) dPEl.innerHTML = _difHtml(pDif);

    // Actualizar resumen global
    _renderResumenDinamico();
  }

  // ─── Guardar todo ─────────────────────────────────────────────────────────
  async function guardarTodoElConteo() {
    const desc = document.getElementById('arrume-descripcion')?.value.trim();
    if (!desc) {
      UI.toast('La descripción del conteo es obligatoria', 'error');
      return;
    }
    const contadoPor = AUTH.getCurrentUser() || '';
    const filas = Object.entries(_conteos)
      .filter(([, v]) => v.grandes_fisico !== '' || v.pequenas_fisico !== '')
      .map(([zona_id, v]) => ({
        zona_id,
        grandes_fisico:  v.grandes_fisico  === '' ? 0 : Number(v.grandes_fisico),
        pequenas_fisico: v.pequenas_fisico === '' ? 0 : Number(v.pequenas_fisico),
      }));

    if (filas.length === 0) {
      UI.toast('Ingresa al menos un conteo antes de guardar', 'error');
      return;
    }

    UI.setLoading(true);
    try {
      const n = await DB_ARRUME.guardarConteoMasivo(filas, contadoPor, desc);
      UI.toast(`✓ ${n} zona${n !== 1 ? 's' : ''} guardada${n !== 1 ? 's' : ''}`, 'success');
      // Marcar como guardadas en el estado local
      filas.forEach(f => { _conteoGuardado[f.zona_id] = true; });
      // Actualizar badges de estado en la tabla
      filas.forEach(f => {
        const badge = document.getElementById(`arr-estado-${f.zona_id}`);
        if (badge) {
          badge.className  = 'arrume-badge-ok';
          badge.textContent = '✓ Contado';
        }
        const row = document.getElementById(`arr-row-${f.zona_id}`);
        if (row) row.classList.add('arrume-row-done');
      });
      // Actualizar progreso
      _actualizarProgreso();
    } catch (err) {
      UI.toast('Error al guardar: ' + err.message, 'error');
    }
    UI.setLoading(false);
  }

  // ─── Resumen de diferencias ───────────────────────────────────────────────
  function _renderResumen(comparativo) {
    const el = document.getElementById('arrume-resumen');
    if (!el) return;

    if (!comparativo || comparativo.length === 0) {
      el.innerHTML = '';
      return;
    }

    const totGFact = comparativo.reduce((s, r) => s + (r.g_facturacion || 0), 0);
    const totPFact = comparativo.reduce((s, r) => s + (r.p_facturacion || 0), 0);
    const contadas = comparativo.filter(r => r.contado);
    const totGFis  = contadas.reduce((s, r) => s + (r.g_fisico  || 0), 0);
    const totPFis  = contadas.reduce((s, r) => s + (r.p_fisico  || 0), 0);
    const gDif = contadas.length > 0 ? totGFis - totGFact : null;
    const pDif = contadas.length > 0 ? totPFis - totPFact : null;

    el.innerHTML = _htmlResumen(totGFact, totPFact, totGFis, totPFis, gDif, pDif, contadas.length, comparativo.length);
  }

  function _renderResumenDinamico() {
    const el = document.getElementById('arrume-resumen');
    if (!el || _stockHoy.length === 0) return;

    const totGFact = _stockHoy.reduce((s, r) => s + (r.g_facturacion || 0), 0);
    const totPFact = _stockHoy.reduce((s, r) => s + (r.p_facturacion || 0), 0);

    let totGFis = 0, totPFis = 0, nContadas = 0;
    _stockHoy.forEach(r => {
      const c = _conteos[r.zona_id];
      if (c && (c.grandes_fisico !== '' || c.pequenas_fisico !== '')) {
        totGFis += c.grandes_fisico !== '' ? Number(c.grandes_fisico) : 0;
        totPFis += c.pequenas_fisico !== '' ? Number(c.pequenas_fisico) : 0;
        nContadas++;
      }
    });

    const gDif = nContadas > 0 ? totGFis - totGFact : null;
    const pDif = nContadas > 0 ? totPFis - totPFact : null;

    el.innerHTML = _htmlResumen(totGFact, totPFact, totGFis, totPFis, gDif, pDif, nContadas, _stockHoy.length);
  }

  function _htmlResumen(totGFact, totPFact, totGFis, totPFis, gDif, pDif, nContadas, total) {
    const gDifHtml = gDif !== null
      ? `<span class="${gDif < 0 ? 'arr-dif-neg' : gDif > 0 ? 'arr-dif-pos' : 'arr-dif-ok'}" style="font-size:1.5rem;font-weight:900">
           ${gDif > 0 ? '+' : ''}${gDif}
         </span>`
      : '<span style="color:var(--gray-400);font-size:1.1rem">—</span>';
    const pDifHtml = pDif !== null
      ? `<span class="${pDif < 0 ? 'arr-dif-neg' : pDif > 0 ? 'arr-dif-pos' : 'arr-dif-ok'}" style="font-size:1.5rem;font-weight:900">
           ${pDif > 0 ? '+' : ''}${pDif}
         </span>`
      : '<span style="color:var(--gray-400);font-size:1.1rem">—</span>';

    return `
      <div class="arrume-resumen-grid">
        <div class="arrume-kpi-card" style="--akc:var(--brand)">
          <div class="arrume-kpi-label">Facturación<br><small>Grandes</small></div>
          <div class="arrume-kpi-val">${totGFact}</div>
        </div>
        <div class="arrume-kpi-card" style="--akc:var(--success)">
          <div class="arrume-kpi-label">Facturación<br><small>Pequeñas</small></div>
          <div class="arrume-kpi-val">${totPFact}</div>
        </div>
        <div class="arrume-kpi-card" style="--akc:var(--brand)">
          <div class="arrume-kpi-label">Físico<br><small>Grandes</small></div>
          <div class="arrume-kpi-val">${nContadas > 0 ? totGFis : '—'}</div>
        </div>
        <div class="arrume-kpi-card" style="--akc:var(--success)">
          <div class="arrume-kpi-label">Físico<br><small>Pequeñas</small></div>
          <div class="arrume-kpi-val">${nContadas > 0 ? totPFis : '—'}</div>
        </div>
        <div class="arrume-kpi-card arrume-kpi-dif" style="--akc:${gDif !== null && gDif < 0 ? 'var(--danger)' : gDif !== null && gDif > 0 ? 'var(--warning)' : 'var(--success)'}">
          <div class="arrume-kpi-label">Diferencia<br><small>Grandes</small></div>
          <div class="arrume-kpi-val">${gDifHtml}</div>
        </div>
        <div class="arrume-kpi-card arrume-kpi-dif" style="--akc:${pDif !== null && pDif < 0 ? 'var(--danger)' : pDif !== null && pDif > 0 ? 'var(--warning)' : 'var(--success)'}">
          <div class="arrume-kpi-label">Diferencia<br><small>Pequeñas</small></div>
          <div class="arrume-kpi-val">${pDifHtml}</div>
        </div>
      </div>
      <div style="text-align:center;font-size:.8rem;color:var(--gray-500);margin-top:.5rem">
        ${nContadas} de ${total} zonas contadas
        ${nContadas < total ? ` · <span style="color:var(--warning);font-weight:700">${total - nContadas} pendientes</span>` : ' · <span style="color:var(--success);font-weight:700">✓ Completo</span>'}
      </div>`;
  }

  function _actualizarProgreso() {
    const contadas = Object.keys(_conteoGuardado).length;
    const total    = _stockHoy.length;
    const pct      = total > 0 ? Math.round((contadas / total) * 100) : 0;
    const bar      = document.getElementById('arrume-progress-bar');
    const label    = document.getElementById('arrume-progress-label');
    if (bar)   bar.style.width   = pct + '%';
    if (label) label.textContent = `${contadas} / ${total} zonas contadas`;
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────
  function _difHtml(dif) {
    if (dif === null) return '<span style="color:var(--gray-300)">—</span>';
    if (dif === 0)    return '<span class="arr-dif-ok">✓ 0</span>';
    if (dif < 0)      return `<span class="arr-dif-neg">${dif}</span>`;
    return               `<span class="arr-dif-pos">+${dif}</span>`;
  }

  function _esc(s) {
    // Para IDs en el DOM: reemplazar caracteres problemáticos
    return String(s).replace(/[^a-zA-Z0-9_-]/g, '_');
  }

  return { renderConteoArrume, guardarTodoElConteo };
})();
