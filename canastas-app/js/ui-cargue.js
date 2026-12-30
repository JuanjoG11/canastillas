/**
 * ui-cargue.js — Fase 3: Cargue al vehículo con firma y acta
 * Control de Canastillas TYM
 */

const UI_CARGUE = (() => {

  const TIPOS = {
    grande:          'Grande',
    mediana:         'Mediana',
    pequena:         'Pequeña',
    pequena_naranja: 'Pequeña Naranja',
    pequena_negra:   'Pequeña Negra',
    carreta:         'Carreta',
  };

  /** Devuelve true si el tipo_id corresponde a canastillas pequeñas
   *  que se deben dividir en naranja / negro al despachar. */
  function _esPequena(tipoId) {
    return tipoId === 'pequena' || tipoId === 'pequena_naranja' || tipoId === 'pequena_negra';
  }

  // ═══════════════════════════════════════════════════════
  // RENDER PRINCIPAL
  // ═══════════════════════════════════════════════════════

  async function render() {
    const bodyEl = document.getElementById('cargue-lista');
    if (!bodyEl) return;

    const puedeCrear = AUTH.tieneAlgunRol('aux_despacho','administrador','jefe_logistico');

    // Botón del header: un solo listener, nunca duplicado
    const btnHeader = document.getElementById('btn-nuevo-cargue');
    if (btnHeader) {
      btnHeader.classList.toggle('hidden', !puedeCrear);
      if (!btnHeader._bound) {
        btnHeader._bound = true;
        btnHeader.addEventListener('click', () => abrirFormularioCargue());
      }
    }

    UI.setLoading(true);
    try {
      const hoy       = UI.hoyLocal();
      const [despachos, vehiculos, usuarios, auxEntregaAll, zonasBodegaPrev] = await Promise.all([
        DB_CARGUE.getDespachos(hoy),
        DB.getVehiculos(true),
        DB.getUsuarios(true),
        DB_CARGUE.getAuxiliaresEntrega(false),
        DB.api('GET', `/programacion_zona?estado=in.(liberada,con_novedad)&fecha_operacion=lt.${hoy}&order=fecha_operacion.desc,zona.asc`).catch(() => []),
      ]);

      let html = '';

      if (zonasBodegaPrev && zonasBodegaPrev.length) {
        const [tipos, verifsPrev] = await Promise.all([
          DB.getTipos(),
          DB.api('GET', `/verificaciones?programacion_id=in.(${zonasBodegaPrev.map(z => encodeURIComponent(z.id)).join(',')})&order=fecha_hora.desc`).catch(() => []),
        ]);
        const tipoMapPrev = {};
        tipos.forEach(t => { tipoMapPrev[t.id] = t; });
        const verifMapPrev = {};
        (verifsPrev || []).forEach(v => {
          if (!verifMapPrev[v.programacion_id]) verifMapPrev[v.programacion_id] = v;
        });

        const itemsBodega = zonasBodegaPrev.map(z => {
          const v = verifMapPrev[z.id];
          const cantSust = (v?.es_sustitucion && (v?.cant_sustitucion || 0) > 0) ? v.cant_sustitucion : 0;
          const cantDisp = Math.max(0, z.cantidad_programada - cantSust);
          return { ...z, cantDisp };
        }).filter(z => z.cantDisp > 0);

        if (itemsBodega.length) {
          const totalBodega = itemsBodega.reduce((s, z) => s + z.cantDisp, 0);
          html += `
            <div class="card" style="margin-bottom:1rem;border:1px solid #F59E0B;background:#FFFBEB">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:.5rem;margin-bottom:.6rem">
                <div>
                  <div style="font-weight:800;font-size:.95rem;color:#92400E">
                    📦 En bodega (días anteriores) — ${itemsBodega.length} zona(s) · ${totalBodega} uds.
                  </div>
                  <div style="font-size:.78rem;color:#B45309">
                    Zonas liberadas que no salieron en su día y siguen disponibles para despachar.
                  </div>
                </div>
                ${puedeCrear
                  ? `<button type="button" class="btn btn-primary btn-sm" onclick="UI_CARGUE.abrirFormularioCargue()">Despachar</button>`
                  : ''}
              </div>
              <div style="display:flex;flex-direction:column;gap:.35rem;max-height:180px;overflow-y:auto">
                ${itemsBodega.map(z => {
                  const t = tipoMapPrev[z.tipo_id] || {};
                  const fechaFmt = String(z.fecha_operacion || '').split('-').reverse().join('/');
                  return `
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:.5rem;padding:.35rem .55rem;background:#fff;border:1px solid #FDE68A;border-radius:var(--radius-sm);font-size:.82rem">
                      <div>
                        <span style="font-size:.72rem;background:#FEF3C7;color:#92400E;padding:.1rem .35rem;border-radius:4px;font-weight:700;margin-right:.35rem">${UI.escapeHtml(fechaFmt)}</span>
                        <strong>${UI.escapeHtml(z.zona)}</strong> — ${UI.escapeHtml(t.nombre || z.tipo_id)}
                      </div>
                      <strong style="color:#92400E">${z.cantDisp} uds.</strong>
                    </div>`;
                }).join('')}
              </div>
            </div>`;
        }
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
                  ${d.estado === 'en_ruta' && AUTH.tieneAlgunRol('aux_despacho','administrador','jefe_logistico')
                    ? `<button class="btn btn-secondary btn-sm"
                        onclick="UI_CARGUE.anularDespacho('${d.id}')">Anular</button>`
                    : ''}
                </div>
              </div>
            </div>`;
        }).join('');
      }

      bodyEl.innerHTML = html;

    } catch (err) {
      bodyEl.innerHTML = `<div class="empty-state"><div class="empty-icon">⚠️</div><div>${UI.escapeHtml(err.message)}</div></div>`;
    }
    UI.setLoading(false);
  }

  // ═══════════════════════════════════════════════════════
  // FORMULARIO NUEVO CARGUE
  // ═══════════════════════════════════════════════════════

  let _abriendo = false; // evita doble toque

  async function abrirFormularioCargue() {
    if (_abriendo) return;
    _abriendo = true;
    UI.setLoading(true);
    // Forzar datos frescos al abrir — evita ver vehículos/auxiliares desactualizados en uso simultáneo
    DB.invalidarVehiculos();
    const hoy = UI.hoyLocal();
    let vehiculos, auxiliaresEntrega, zonasLib, tipos, despachosHoyActivos;
    try {
      [vehiculos, auxiliaresEntrega, zonasLib, tipos, despachosHoyActivos] = await Promise.all([
        DB.getVehiculos(true),
        DB_CARGUE.getAuxiliaresEntrega(true),
        DB.api('GET', '/programacion_zona?estado=in.(liberada,con_novedad)&order=fecha_operacion.desc,zona.asc'),
        DB.getTipos(),
        DB_CARGUE.getDespachos(hoy),
      ]);
    } catch (err) {
      UI.setLoading(false);
      _abriendo = false;
      UI.toast('Error al abrir cargue: ' + err.message, 'error');
      return;
    }

    // Filtrar auxiliares y vehículos ya ocupados en despachos activos del día
    const despActivos = despachosHoyActivos.filter(d => d.estado === 'en_ruta');
    const auxOcupados = new Set(despActivos.map(d => d.aux_entrega_1_id).filter(Boolean));
    const vehOcupados = new Set(despActivos.map(d => d.vehiculo_placa).filter(v => v && v !== 'N/A'));

    const auxDisponibles = auxiliaresEntrega.filter(a => !auxOcupados.has(a.id));
    const vehDisponibles = vehiculos.filter(v => !vehOcupados.has(v.placa));

    const tipoMap = {};
    tipos.forEach(t => { tipoMap[t.id] = t; });

    const auxEntrega = [{ id: 'NO_APLICA', nombre: 'NO APLICA' }, ...auxDisponibles];
    const ajustes = {}; // { programacionId: { reduccion, bajas, neg_leche, transitorios } }

    // Calcular restantes considerando despachos previos (de hoy o días anteriores)
    const yaDesp = {};
    if (zonasLib.length) {
      const ids = zonasLib.map(z => z.id);
      const despachosNoAnulados = new Set(
        despachosHoyActivos.filter(d => d.estado !== 'anulado').map(d => d.id)
      );
      const despachosAnulados = new Set(
        despachosHoyActivos.filter(d => d.estado === 'anulado').map(d => d.id)
      );
      try {
        const todosLosDetalles = await DB.api('GET',
          `/despacho_detalle?programacion_id=in.(${ids.map(i => encodeURIComponent(i)).join(',')})&select=programacion_id,cantidad_final,despacho_id`
        );
        const idsDesconocidos = [...new Set(
          (todosLosDetalles || [])
            .map(d => d.despacho_id)
            .filter(did => did && !despachosNoAnulados.has(did) && !despachosAnulados.has(did))
        )];
        if (idsDesconocidos.length) {
          const despPrev = await DB.api('GET',
            `/despachos?id=in.(${idsDesconocidos.map(i => encodeURIComponent(i)).join(',')})&select=id,estado`
          );
          (despPrev || []).forEach(d => {
            if (d.estado === 'anulado') despachosAnulados.add(d.id);
            else despachosNoAnulados.add(d.id);
          });
        }
        (todosLosDetalles || []).forEach(d => {
          if (!despachosAnulados.has(d.despacho_id)) {
            yaDesp[d.programacion_id] = (yaDesp[d.programacion_id] || 0) + (d.cantidad_final || 0);
          }
        });
      } catch (e) { /* si falla, no bloquea el flujo */ }
    }

    // Cargar verificaciones de las zonas para descontar sustituciones y mostrar novedades de reemplazo
    const verifMap = {}; // { programacion_id: verificacion }
    if (zonasLib.length) {
      try {
        const ids = zonasLib.map(z => z.id);
        const verifs = await DB.api('GET',
          `/verificaciones?programacion_id=in.(${ids.map(i => encodeURIComponent(i)).join(',')})&order=fecha_hora.desc`
        );
        (verifs || []).forEach(v => {
          if (!verifMap[v.programacion_id]) verifMap[v.programacion_id] = v;
        });
      } catch (e) { /* no bloquea el flujo */ }
    }

    zonasLib = zonasLib.map(z => {
      const verif = verifMap[z.id];
      const cantSust = (verif?.es_sustitucion && (verif?.cant_sustitucion || 0) > 0)
        ? verif.cant_sustitucion
        : 0;
      return {
        ...z,
        cantidad_programada: Math.max(0, z.cantidad_programada - cantSust - (yaDesp[z.id] || 0)),
      };
    }).filter(z => z.cantidad_programada > 0);

    const zonasHoy    = zonasLib.filter(z => !z.fecha_operacion || z.fecha_operacion >= hoy);
    const zonasBodega = zonasLib.filter(z => z.fecha_operacion && z.fecha_operacion < hoy);

    function _renderZonaCheckbox(z, mostrarFecha) {
      const t = tipoMap[z.tipo_id] || {};
      const verif = verifMap[z.id];
      const tieneNovedad = z.estado === 'con_novedad';
      const esReemplazo  = verif?.tipo_novedad === 'reemplazo';
      const tipoReemplLabel = esReemplazo && verif?.descripcion_novedad
        ? verif.descripcion_novedad.match(/Reemplazo con:\s*([^.]+)/)?.[1]?.trim() || ''
        : '';
      const badgeFecha = mostrarFecha && z.fecha_operacion
        ? `<span style="font-size:.7rem;background:#FEF3C7;color:#92400E;padding:.1rem .35rem;border-radius:4px;font-weight:700;margin-right:.3rem">${UI.escapeHtml(String(z.fecha_operacion).split('-').reverse().slice(0,2).join('/'))}</span>`
        : '';
      const badgeEstado = tieneNovedad
        ? `<span style="font-size:.7rem;background:#FEF3C7;color:#92400E;padding:.1rem .4rem;border-radius:4px;font-weight:700;margin-left:.35rem">⚠️ Con novedad</span>`
        : '';
      const cantSust = (verif?.es_sustitucion && (verif?.cant_sustitucion || 0) > 0)
        ? verif.cant_sustitucion
        : 0;
      const badgeSust = cantSust > 0
        ? `<span style="font-size:.7rem;background:#DBEAFE;color:#1D4ED8;padding:.1rem .4rem;border-radius:4px;font-weight:600;margin-left:.35rem">🔄 Sust. −${cantSust}</span>`
        : '';
      const infoReemplazo = esReemplazo && tipoReemplLabel
        ? `<span style="font-size:.7rem;background:#DBEAFE;color:#1D4ED8;padding:.1rem .4rem;border-radius:4px;font-weight:600;margin-left:.35rem">🔄 ${UI.escapeHtml(tipoReemplLabel)}</span>`
        : '';
      const otrasNovedades = tieneNovedad && verif?.descripcion_novedad && !esReemplazo
        ? `<div style="font-size:.72rem;color:#92400E;margin-top:.15rem;padding-left:1.4rem">${UI.escapeHtml(verif.descripcion_novedad)}</div>`
        : '';
      return `<label class="checkbox-label" style="flex-direction:column;align-items:flex-start">
        <div>
          <input type="checkbox" name="zonas" value="${z.id}"
            data-zona="${UI.escapeHtml(z.zona)}" data-tipo="${UI.escapeHtml(z.tipo_id)}"
            data-cantidad="${z.cantidad_programada}"
            data-novedad="${tieneNovedad ? '1' : '0'}"
            data-tipo-reemplazo="${UI.escapeHtml(esReemplazo && verif?.descripcion_novedad ? (verif.descripcion_novedad.match(/Reemplazo con:\s*([^\s.]+(?:\s+[^\s.]+)*)/)?.[1]?.trim().toLowerCase().replace(/ /g,'_').replace(/·.*/,'').trim() || '') : '')}" />
          ${badgeFecha}<strong>${UI.escapeHtml(z.zona)}</strong> — ${UI.escapeHtml(t.nombre || z.tipo_id)} — ${z.cantidad_programada} uds.${badgeEstado}${badgeSust}${infoReemplazo}
        </div>
        ${otrasNovedades}
      </label>`;
    }

    // Todo cargado — quitar spinner y abrir drawer
    UI.setLoading(false);
    _abriendo = false;

    await UI.openDrawer('Nuevo cargue', () => `
      <form id="form-cargue" novalidate>
        <div class="form-group">
          <label>Vehículo <span class="text-muted text-sm">(informativo, opcional)</span></label>
          <input type="text" id="c-veh-buscar" class="form-control" placeholder="🔍 Buscar vehículo..." autocomplete="off" />
          <div id="c-veh-lista" style="max-height:180px;overflow-y:auto;border:1px solid var(--border);border-radius:var(--radius-sm);display:none"></div>
          <select id="c-vehiculo" class="form-control" style="display:none">
            <option value="N/A">Sin vehículo / No aplica</option>
            ${vehDisponibles.map(v => `<option value="${UI.escapeHtml(v.placa)}">${UI.escapeHtml(v.placa)}${v.descripcion ? ' — ' + UI.escapeHtml(v.descripcion) : ''}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label>Auxiliar que recibe las canastillas</label>
          <input type="text" id="c-aux-buscar" class="form-control" placeholder="🔍 Buscar auxiliar..." autocomplete="off" />
          <div id="c-aux-lista" style="max-height:180px;overflow-y:auto;border:1px solid var(--border);border-radius:var(--radius-sm);display:none"></div>
          <select id="c-aux-entrega-1" class="form-control" style="display:none" required>
            <option value="">Seleccionar...</option>
            ${auxEntrega.map(u => `<option value="${u.id}">${UI.escapeHtml(u.nombre)}</option>`).join('')}
          </select>
        </div>

        <div class="form-group">
          <label>Zonas de hoy</label>
          ${zonasHoy.length === 0
            ? '<p class="text-muted text-sm">No hay zonas de hoy liberadas ni con novedad.</p>'
            : `<div style="max-height:200px;overflow-y:auto;border:1px solid var(--border);border-radius:var(--radius-sm);padding:.5rem">
                ${zonasHoy.map(z => _renderZonaCheckbox(z, false)).join('')}
              </div>`}
        </div>

        ${zonasBodega.length > 0 ? `
        <div class="form-group" style="background:#FFFBEB;border:1px solid #F59E0B;border-radius:var(--radius-sm);padding:.65rem .75rem">
          <label style="color:#92400E;margin-bottom:.2rem">📦 En bodega (días anteriores)</label>
          <div style="font-size:.75rem;color:#B45309;margin-bottom:.45rem">
            Zonas que no salieron en su día y quedaron en bodega:
          </div>
          <div style="max-height:170px;overflow-y:auto;background:#fff;border:1px solid #FDE68A;border-radius:var(--radius-sm);padding:.5rem">
            ${zonasBodega.map(z => _renderZonaCheckbox(z, true)).join('')}
          </div>
        </div>` : ''}

        <div id="c-zonas-detalle"></div>

        <button type="submit" class="btn btn-primary btn-block" style="margin-top:1.25rem">
          Registrar cargue
        </button>
      </form>`,
    async () => {
      const vehiculo     = document.getElementById('c-vehiculo')?.value || 'N/A';
      const auxEnt1Raw   = document.getElementById('c-aux-entrega-1')?.value;
      const zonasChecked = [...document.querySelectorAll('input[name="zonas"]:checked')];

      if (!auxEnt1Raw)          { UI.toast('Selecciona el auxiliar', 'error'); return; }
      if (!zonasChecked.length) { UI.toast('Selecciona al menos una zona', 'error'); return; }
      const auxEnt1      = auxEnt1Raw === 'NO_APLICA' ? null : auxEnt1Raw;

      const zonas = [];
      for (const cb of zonasChecked) {
        const id       = cb.value;
        const tipoId   = cb.dataset.tipo;
        const cantLib  = parseInt(cb.dataset.cantidad, 10) || 0;
        const tieneNov = cb.dataset.novedad === '1';
        const aj       = ajustes[id] || {};
        const red     = Math.max(0, parseInt(aj.reduccion    || '0', 10) || 0);
        const trans   = Math.max(0, parseInt(aj.transitorios || '0', 10) || 0);
        // reduccion y transitorios restan
        const cantFin = cantLib - red - trans;

        if (cantFin < 0) {
          UI.toast(`Los ajustes en la zona ${cb.dataset.zona} superan lo liberado (${cantLib})`, 'error');
          return;
        }

        // ── Entrada principal de la zona ──
        // Si es pequeña y llenaron colores: separar en naranja+negra, si no: guardar como el tipo original
        if (_esPequena(tipoId) && ((aj.pequena_naranja || 0) + (aj.pequena_negra || 0)) > 0) {
          const totalColor = (aj.pequena_naranja || 0) + (aj.pequena_negra || 0);
          // Solo bloquea si el total de color SUPERA el final (no si es menor — lo restante queda como genérico)
          // Excepción: cuando hay novedad de reemplazo el total puede superar lo liberado
          if (totalColor > cantFin && !tieneNov) {
            UI.toast(`En la zona ${cb.dataset.zona} naranja+negra (${totalColor}) supera el total final (${cantFin})`, 'error');
            return;
          }
          if ((aj.pequena_naranja || 0) > 0) {
            zonas.push({
              programacionId:        id,
              zona:                  cb.dataset.zona,
              tipo_id:               'pequena_naranja',
              cantidad:              aj.pequena_naranja,
              cantidad_liberada:     aj.pequena_naranja,
              cantidad_reduccion:    0,
              cantidad_bajas:        0,
              cantidad_neg_leche:    0,
              cantidad_transitorios: 0,
              cantidad_final:        aj.pequena_naranja,
            });
          }
          if ((aj.pequena_negra || 0) > 0) {
            zonas.push({
              programacionId:        id,
              zona:                  cb.dataset.zona,
              tipo_id:               'pequena_negra',
              cantidad:              aj.pequena_negra,
              cantidad_liberada:     aj.pequena_negra,
              cantidad_reduccion:    0,
              cantidad_bajas:        0,
              cantidad_neg_leche:    0,
              cantidad_transitorios: 0,
              cantidad_final:        aj.pequena_negra,
            });
          }
          // Si naranja + negra no suma el total, el restante NO se despacha.
          // El despachador debe asignar explícitamente cada color.
        } else {
          zonas.push({
            programacionId:        id,
            zona:                  cb.dataset.zona,
            tipo_id:               tipoId,
            cantidad:              cantFin,
            cantidad_liberada:     cantLib,
            cantidad_reduccion:    red,
            cantidad_bajas:        0,
            cantidad_neg_leche:    0,
            cantidad_transitorios: trans,
            cantidad_final:        cantFin,
          });
        }

        // ── Novedades: grandes, medianas, carretas y pequeñas extra para esta zona ──
        const grandExtra      = Math.max(0, parseInt(aj.grandes_extra          || '0', 10) || 0);
        const medExtra        = Math.max(0, parseInt(aj.medianas_extra         || '0', 10) || 0);
        const carretaExtra    = Math.max(0, parseInt(aj.carretas_extra         || '0', 10) || 0);
        const peqNaranjaExtra = Math.max(0, parseInt(aj.pequenas_naranja_extra || '0', 10) || 0);
        const peqNegraExtra   = Math.max(0, parseInt(aj.pequenas_negra_extra   || '0', 10) || 0);

        const _agregarExtra = (extraTipo, extraCant) => {
          if (extraCant <= 0) return;
          if (extraTipo === tipoId) {
            const idx = zonas.map((z, i) => z.programacionId === id && z.tipo_id === tipoId ? i : -1).filter(i => i >= 0).pop();
            if (idx !== undefined) {
              zonas[idx] = {
                ...zonas[idx],
                cantidad:       zonas[idx].cantidad + extraCant,
                cantidad_final: zonas[idx].cantidad_final + extraCant,
              };
              return;
            }
          }
          zonas.push({
            programacionId:        id,
            zona:                  cb.dataset.zona,
            tipo_id:               extraTipo,
            cantidad:              extraCant,
            cantidad_liberada:     extraCant,
            cantidad_reduccion:    0,
            cantidad_bajas:        0,
            cantidad_neg_leche:    0,
            cantidad_transitorios: 0,
            cantidad_final:        extraCant,
          });
        };

        _agregarExtra('grande',          grandExtra);
        _agregarExtra('mediana',         medExtra);
        _agregarExtra('carreta',         carretaExtra);
        _agregarExtra('pequena_naranja', peqNaranjaExtra);
        _agregarExtra('pequena_negra',   peqNegraExtra);

        // ── Reemplazo: descuenta del tipo original, agrega del tipo de reemplazo (total sin cambio) ──
        const reemplCant = Math.max(0, parseInt(aj.reemplazo_cantidad || '0', 10) || 0);
        const reemplTipo = aj.reemplazo_tipo || '';
        if (reemplCant > 0 && reemplTipo) {
          if (reemplTipo === tipoId) {
            UI.toast(`En la zona ${cb.dataset.zona}: el tipo de reemplazo no puede ser el mismo tipo original`, 'error');
            return;
          }
          // Verificar que no supere el total disponible
          const totalConExtra = cantFin + grandExtra + medExtra + carretaExtra + peqNaranjaExtra + peqNegraExtra;
          if (reemplCant > totalConExtra) {
            UI.toast(`En la zona ${cb.dataset.zona}: la cantidad de reemplazo (${reemplCant}) supera el total (${totalConExtra})`, 'error');
            return;
          }
          // Ajustar el último registro del tipo original que fue creado para esta zona,
          // descontando la cantidad de reemplazo del tipo original.
          // Buscamos la última entrada con el mismo programacionId y tipoId original.
          const idxOriginal = zonas.map((z, i) => z.programacionId === id && z.tipo_id === tipoId ? i : -1).filter(i => i >= 0).pop();
          if (idxOriginal !== undefined) {
            const original = zonas[idxOriginal];
            const nuevoFinal = original.cantidad_final - reemplCant;
            if (nuevoFinal < 0) {
              UI.toast(`En la zona ${cb.dataset.zona}: el reemplazo (${reemplCant}) supera las canastillas originales (${original.cantidad_final})`, 'error');
              return;
            }
            if (nuevoFinal === 0) {
              // Si quedan 0 del tipo original, eliminar esa entrada
              zonas.splice(idxOriginal, 1);
            } else {
              zonas[idxOriginal] = { ...original, cantidad: nuevoFinal, cantidad_final: nuevoFinal };
            }
          }
          // Crear entrada del tipo de reemplazo
          zonas.push({
            programacionId:        id,
            zona:                  cb.dataset.zona,
            tipo_id:               reemplTipo,
            cantidad:              reemplCant,
            cantidad_liberada:     reemplCant,
            cantidad_reduccion:    0,
            cantidad_bajas:        0,
            cantidad_neg_leche:    0,
            cantidad_transitorios: 0,
            cantidad_final:        reemplCant,
            es_reemplazo:          true,
          });
        }
      }

      await _procesarCargue({
        vehiculo,
        auxDesp: AUTH.getCurrentUserId(),
        auxEnt1,
        zonas,
        tipoMap,
      });
    });

    function _calcFin(cantLib, aj) {
      // reduccion y transitorios restan
      return cantLib
        - (aj.reduccion    || 0)
        - (aj.transitorios || 0);
    }

    function _renderAjustesZonas() {
      const cont = document.getElementById('c-zonas-detalle');
      if (!cont) return;
      const checked = [...document.querySelectorAll('input[name="zonas"]:checked')];
      if (!checked.length) { cont.innerHTML = ''; return; }

      cont.innerHTML = `
        <div style="margin-top:.75rem">
          <div style="font-weight:700;font-size:.85rem;color:var(--gray-700);margin-bottom:.5rem">
            Ajustes antes de despachar <span style="font-weight:400;color:var(--gray-500)">(opcional)</span>
          </div>
          ${checked.map(cb => {
            const id          = cb.value;
            const zona        = cb.dataset.zona;
            const tipoId      = cb.dataset.tipo;
            const cantLib     = parseInt(cb.dataset.cantidad, 10) || 0;
            const tieneNov    = cb.dataset.novedad === '1';
            const tipoReempl  = cb.dataset.tipoReemplazo || '';
            const aj      = ajustes[id] || { reduccion: 0, transitorios: 0,
                                              pequena_naranja: 0, pequena_negra: 0,
                                              grandes_extra: 0, medianas_extra: 0,
                                              carretas_extra: 0 };
            const cantFin    = _calcFin(cantLib, aj);
            const tNombre    = tipoMap[tipoId]?.nombre || tipoId;
            const esPeq      = _esPequena(tipoId);
            const totalColor = (aj.pequena_naranja || 0) + (aj.pequena_negra || 0);
            const totalExtra = (aj.grandes_extra || 0) + (aj.medianas_extra || 0) + (aj.carretas_extra || 0)
                             + (aj.pequenas_naranja_extra || 0) + (aj.pequenas_negra_extra || 0);

            // Banner de novedad de reemplazo
            const bannerNovedad = tieneNov
              ? `<div style="background:#FEF3C7;border:1px solid #F59E0B;border-radius:var(--radius-sm);padding:.45rem .65rem;margin-bottom:.6rem;font-size:.78rem;font-weight:700;color:#92400E">
                  ⚠️ Esta zona tiene novedad registrada.
                  ${tipoReempl
                    ? `Reemplazo con: <strong>${tipoMap[tipoReempl]?.nombre || tipoReempl}</strong>. Registra la cantidad en el campo correspondiente.`
                    : 'Revisa la descripción en el tablero antes de despachar.'}
                 </div>`
              : '';

            return `
              <div style="border:1px solid var(--border);border-radius:var(--radius-sm);padding:.75rem;margin-bottom:.625rem;background:var(--gray-50,#f8fafc)">

                <!-- Cabecera zona -->
                <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:.25rem;margin-bottom:.65rem">
                  <span style="font-weight:800;font-family:monospace">
                    ${UI.escapeHtml(zona)}
                    <small style="font-family:inherit;font-weight:500;color:var(--gray-500)">· ${UI.escapeHtml(tNombre)}</small>
                    ${tieneNov ? `<span style="font-size:.7rem;background:#FEF3C7;color:#92400E;padding:.1rem .4rem;border-radius:4px;margin-left:.4rem">⚠️ Novedad</span>` : ''}
                  </span>
                  <span style="font-size:.82rem">
                    Liberado: <strong>${cantLib}</strong> · Final:
                    <strong id="c-final-${UI.escapeHtml(id)}"
                      style="color:${cantFin < 0 ? 'var(--danger)' : 'var(--brand)'}">
                      ${cantFin}
                    </strong>
                  </span>
                </div>

                ${bannerNovedad}

                ${esPeq ? `
                <!-- 1. Separación naranja / negra -->
                <div style="background:#FFF7ED;border:1px solid #FDBA74;border-radius:var(--radius-sm);padding:.6rem .75rem;margin-bottom:.6rem">
                  <div style="font-size:.72rem;font-weight:800;color:#9A3412;margin-bottom:.4rem">
                    🟠 Naranja y negra <span style="font-weight:500;color:#B45309">— solo se despacha lo que indiques aquí</span>
                  </div>
                  <div style="display:grid;grid-template-columns:1fr 1fr;gap:.5rem;margin-bottom:.35rem">
                    <div>
                      <label style="font-size:.75rem;color:#C2410C;display:block;font-weight:700;margin-bottom:.2rem">🟠 Naranja</label>
                      <input type="number" min="0" class="form-control c-color-num"
                        data-id="${UI.escapeHtml(id)}" data-color="pequena_naranja"
                        value="${aj.pequena_naranja || ''}" placeholder="0"
                        style="padding:.4rem .5rem;font-size:1rem;border-color:#FDBA74" />
                    </div>
                    <div>
                      <label style="font-size:.75rem;color:#1C1917;display:block;font-weight:700;margin-bottom:.2rem">⚫ Negra</label>
                      <input type="number" min="0" class="form-control c-color-num"
                        data-id="${UI.escapeHtml(id)}" data-color="pequena_negra"
                        value="${aj.pequena_negra || ''}" placeholder="0"
                        style="padding:.4rem .5rem;font-size:1rem;border-color:#A8A29E" />
                    </div>
                  </div>
                  <div style="font-size:.78rem;color:var(--gray-600)">
                    Total: <strong id="c-total-color-${UI.escapeHtml(id)}"
                      style="color:${totalColor > cantFin && !tieneNov ? 'var(--danger)' : totalColor > 0 && totalColor === cantFin ? 'var(--success)' : 'var(--gray-500)'}">
                      ${totalColor}
                    </strong> / ${cantFin}
                    <span id="c-color-info-${UI.escapeHtml(id)}" style="margin-left:.4rem;font-weight:600;
                      color:${totalColor > cantFin && !tieneNov ? 'var(--danger)' : totalColor > cantFin && tieneNov ? 'var(--warning)' : totalColor > 0 && totalColor < cantFin ? 'var(--warning)' : 'transparent'}">
                      ${totalColor > cantFin && !tieneNov ? '⚠️ supera el total' : totalColor > cantFin && tieneNov ? '⚠️ supera liberado (novedad)' : totalColor > 0 && totalColor < cantFin ? `faltan ${cantFin - totalColor}` : '—'}
                    </span>
                  </div>
                </div>
                ` : ''}

                <!-- 2. Grande, Mediana y Carreta extra -->
                <div style="background:var(--brand-light,#E8F1FB);border:1px solid #BFDBFE;border-radius:var(--radius-sm);padding:.6rem .75rem;margin-bottom:.6rem">
                  <div style="font-size:.72rem;font-weight:800;color:var(--brand);margin-bottom:.4rem">
                    📦 Novedades de tipo (Extra)
                    ${totalExtra > 0 ? `<span style="font-weight:600;color:var(--success);margin-left:.5rem">+${totalExtra} al total</span>` : ''}
                    <span style="font-weight:400;font-size:.7rem;color:var(--gray-500)"> · Suma al total original</span>
                  </div>
                  <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:.5rem">
                    <div>
                      <label style="font-size:.75rem;color:var(--gray-700);display:block;font-weight:700;margin-bottom:.2rem">Grande (+)</label>
                      <input type="number" min="0" class="form-control c-extra-num"
                        data-id="${UI.escapeHtml(id)}" data-field="grandes_extra"
                        value="${aj.grandes_extra || ''}" placeholder="0"
                        style="padding:.4rem .5rem;font-size:1rem" />
                    </div>
                    <div>
                      <label style="font-size:.75rem;color:var(--gray-700);display:block;font-weight:700;margin-bottom:.2rem">Mediana (+)</label>
                      <input type="number" min="0" class="form-control c-extra-num"
                        data-id="${UI.escapeHtml(id)}" data-field="medianas_extra"
                        value="${aj.medianas_extra || ''}" placeholder="0"
                        style="padding:.4rem .5rem;font-size:1rem" />
                    </div>
                    <div>
                      <label style="font-size:.75rem;color:#7C3AED;display:block;font-weight:700;margin-bottom:.2rem">🛒 Carreta (+)</label>
                      <input type="number" min="0" class="form-control c-extra-num"
                        data-id="${UI.escapeHtml(id)}" data-field="carretas_extra"
                        value="${aj.carretas_extra || ''}" placeholder="0"
                        style="padding:.4rem .5rem;font-size:1rem;border-color:#C4B5FD" />
                    </div>
                  </div>
                  ${!esPeq ? `
                  <div style="display:grid;grid-template-columns:1fr 1fr;gap:.5rem;margin-top:.5rem">
                    <div>
                      <label style="font-size:.75rem;color:#C2410C;display:block;font-weight:700;margin-bottom:.2rem">🟠 Peq. Naranja (+)</label>
                      <input type="number" min="0" class="form-control c-extra-num"
                        data-id="${UI.escapeHtml(id)}" data-field="pequenas_naranja_extra"
                        value="${aj.pequenas_naranja_extra || ''}" placeholder="0"
                        style="padding:.4rem .5rem;font-size:1rem;border-color:#FDBA74" />
                    </div>
                    <div>
                      <label style="font-size:.75rem;color:#1C1917;display:block;font-weight:700;margin-bottom:.2rem">⚫ Peq. Negra (+)</label>
                      <input type="number" min="0" class="form-control c-extra-num"
                        data-id="${UI.escapeHtml(id)}" data-field="pequenas_negra_extra"
                        value="${aj.pequenas_negra_extra || ''}" placeholder="0"
                        style="padding:.4rem .5rem;font-size:1rem;border-color:#A8A29E" />
                    </div>
                  </div>` : ''}
                </div>

                <!-- 3. Reducción y Transitorios -->
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:.5rem">
                  <div>
                    <label style="font-size:.75rem;color:var(--danger);display:block;font-weight:700;margin-bottom:.2rem">Reducción (−)</label>
                    <input type="number" min="0" class="form-control c-ajuste-num"
                      data-id="${UI.escapeHtml(id)}" data-lib="${cantLib}" data-field="reduccion"
                      value="${aj.reduccion || ''}" placeholder="0"
                      style="padding:.4rem .5rem;font-size:1rem;border-color:#FCA5A5" />
                  </div>
                  <div>
                    <label style="font-size:.75rem;color:var(--danger);display:block;font-weight:700;margin-bottom:.2rem">Transitorios (−)</label>
                    <input type="number" min="0" class="form-control c-ajuste-num"
                      data-id="${UI.escapeHtml(id)}" data-lib="${cantLib}" data-field="transitorios"
                      value="${aj.transitorios || ''}" placeholder="0"
                      style="padding:.4rem .5rem;font-size:1rem;border-color:#FCA5A5" />
                  </div>
                </div>

                <!-- 4. Reemplazo (sin cambio de total) -->
                <div style="background:#F0FDF4;border:1px solid #A7F3D0;border-radius:var(--radius-sm);padding:.6rem .75rem;margin-top:.5rem">
                  <div style="font-size:.72rem;font-weight:800;color:#065F46;margin-bottom:.4rem">
                    🔄 Reemplazo <span style="font-weight:400;color:var(--gray-500)">— el total NO cambia</span>
                  </div>
                  <div style="font-size:.73rem;color:#047857;margin-bottom:.45rem">
                    Indica cuántas canastillas se reemplazaron y por qué tipo. Se descuentan del tipo original y se suman al tipo de reemplazo.
                  </div>
                  <div style="display:grid;grid-template-columns:1fr 1fr;gap:.5rem">
                    <div>
                      <label style="font-size:.75rem;color:#065F46;display:block;font-weight:700;margin-bottom:.2rem">Cantidad reemplazada</label>
                      <input type="number" min="0" class="form-control c-reemplazo-cant"
                        data-id="${UI.escapeHtml(id)}" data-lib="${cantLib}"
                        value="${aj.reemplazo_cantidad || ''}" placeholder="0"
                        style="padding:.4rem .5rem;font-size:1rem;border-color:#A7F3D0" />
                    </div>
                    <div>
                      <label style="font-size:.75rem;color:#065F46;display:block;font-weight:700;margin-bottom:.2rem">Tipo que reemplazó</label>
                      <select class="form-control c-reemplazo-tipo"
                        data-id="${UI.escapeHtml(id)}"
                        style="padding:.4rem .5rem;font-size:.88rem;border-color:#A7F3D0">
                        <option value="">Ninguno</option>
                        <option value="grande"          ${aj.reemplazo_tipo === 'grande'          ? 'selected' : ''}>Grande · Alpina</option>
                        <option value="mediana"         ${aj.reemplazo_tipo === 'mediana'         ? 'selected' : ''}>Mediana · Alpina</option>
                        <option value="pequena"         ${aj.reemplazo_tipo === 'pequena'         ? 'selected' : ''}>Pequeña · TYM</option>
                        <option value="pequena_naranja" ${aj.reemplazo_tipo === 'pequena_naranja' ? 'selected' : ''}>Pequeña Naranja · TYM</option>
                        <option value="pequena_negra"   ${aj.reemplazo_tipo === 'pequena_negra'   ? 'selected' : ''}>Pequeña Negra · TYM</option>
                        <option value="carreta"         ${aj.reemplazo_tipo === 'carreta'         ? 'selected' : ''}>Carreta</option>
                      </select>
                    </div>
                  </div>
                </div>

              </div>`;
          }).join('')}
        </div>`;

      // ── Listeners reducción / transitorios ──
      cont.querySelectorAll('.c-ajuste-num').forEach(inp => {
        inp.addEventListener('input', () => {
          const id      = inp.dataset.id;
          const cantLib = parseInt(inp.dataset.lib, 10) || 0;
          const field   = inp.dataset.field;
          if (!ajustes[id]) ajustes[id] = { reduccion: 0, transitorios: 0,
                                             pequena_naranja: 0, pequena_negra: 0,
                                             grandes_extra: 0, medianas_extra: 0,
                                             carretas_extra: 0 };
          ajustes[id][field] = Math.max(0, parseInt(inp.value || '0', 10) || 0);
          const fin   = _calcFin(cantLib, ajustes[id]);
          const finEl = document.getElementById(`c-final-${id}`);
          if (finEl) {
            finEl.textContent = fin;
            finEl.style.color = fin < 0 ? 'var(--danger)' : 'var(--brand)';
          }
          const cbNov   = document.querySelector(`input[name="zonas"][value="${CSS.escape(id)}"]`);
          const novAjus = cbNov ? cbNov.dataset.novedad === '1' : false;
          _actualizarIndicadorColor(id, fin, novAjus);
        });
      });

      // ── Listeners grande / mediana / carreta extra ──
      cont.querySelectorAll('.c-extra-num').forEach(inp => {
        inp.addEventListener('input', () => {
          const id    = inp.dataset.id;
          const field = inp.dataset.field;
          if (!ajustes[id]) ajustes[id] = { reduccion: 0, transitorios: 0,
                                             pequena_naranja: 0, pequena_negra: 0,
                                             grandes_extra: 0, medianas_extra: 0,
                                             carretas_extra: 0 };
          ajustes[id][field] = Math.max(0, parseInt(inp.value || '0', 10) || 0);
          // Actualizar label del total extra
          const totalExtra = (ajustes[id].grandes_extra || 0) + (ajustes[id].medianas_extra || 0) + (ajustes[id].carretas_extra || 0)
                           + (ajustes[id].pequenas_naranja_extra || 0) + (ajustes[id].pequenas_negra_extra || 0);
          const lbl = inp.closest('div[style*="brand-light"]')?.querySelector('.extra-total-lbl');
          if (lbl) lbl.textContent = totalExtra > 0 ? `+${totalExtra} en total` : '';
        });
      });

      // ── Listeners naranja / negra ──
      cont.querySelectorAll('.c-color-num').forEach(inp => {
        inp.addEventListener('input', () => {
          const id    = inp.dataset.id;
          const color = inp.dataset.color;
          if (!ajustes[id]) ajustes[id] = { reduccion: 0, transitorios: 0,
                                             pequena_naranja: 0, pequena_negra: 0,
                                             grandes_extra: 0, medianas_extra: 0,
                                             carretas_extra: 0 };
          ajustes[id][color] = Math.max(0, parseInt(inp.value || '0', 10) || 0);
          const cb      = document.querySelector(`input[name="zonas"][value="${CSS.escape(id)}"]`);
          const cantLib = cb ? (parseInt(cb.dataset.cantidad, 10) || 0) : 0;
          const tieneNovColor = cb ? cb.dataset.novedad === '1' : false;
          const fin     = _calcFin(cantLib, ajustes[id]);
          _actualizarIndicadorColor(id, fin, tieneNovColor);
        });
      });

      // ── Listeners reemplazo ──
      cont.querySelectorAll('.c-reemplazo-cant').forEach(inp => {
        inp.addEventListener('input', () => {
          const id = inp.dataset.id;
          if (!ajustes[id]) ajustes[id] = { reduccion: 0, transitorios: 0,
                                             pequena_naranja: 0, pequena_negra: 0,
                                             grandes_extra: 0, medianas_extra: 0,
                                             carretas_extra: 0 };
          ajustes[id].reemplazo_cantidad = Math.max(0, parseInt(inp.value || '0', 10) || 0);
        });
      });
      cont.querySelectorAll('.c-reemplazo-tipo').forEach(sel => {
        sel.addEventListener('change', () => {
          const id = sel.dataset.id;
          if (!ajustes[id]) ajustes[id] = { reduccion: 0, transitorios: 0,
                                             pequena_naranja: 0, pequena_negra: 0,
                                             grandes_extra: 0, medianas_extra: 0,
                                             carretas_extra: 0 };
          ajustes[id].reemplazo_tipo = sel.value || null;
        });
      });
    }

    function _actualizarIndicadorColor(id, cantFin, tieneNov) {
      const totalEl = document.getElementById(`c-total-color-${id}`);
      const infoEl  = document.getElementById(`c-color-info-${id}`);
      if (!totalEl) return;
      const aj    = ajustes[id] || {};
      const total = (aj.pequena_naranja || 0) + (aj.pequena_negra || 0);
      totalEl.textContent = total;
      totalEl.style.color = total > cantFin && !tieneNov ? 'var(--danger)'
                          : total > 0 && total === cantFin ? 'var(--success)'
                          : 'var(--gray-500)';
      if (infoEl) {
        if (total > cantFin && !tieneNov) {
          infoEl.textContent = '⚠️ supera el total';
          infoEl.style.color = 'var(--danger)';
          infoEl.style.visibility = 'visible';
        } else if (total > cantFin && tieneNov) {
          infoEl.textContent = '⚠️ supera liberado (novedad)';
          infoEl.style.color = 'var(--warning)';
          infoEl.style.visibility = 'visible';
        } else if (total > 0 && total < cantFin) {
          infoEl.textContent = `faltan ${cantFin - total}`;
          infoEl.style.color = 'var(--warning)';
          infoEl.style.visibility = 'visible';
        } else {
          infoEl.style.visibility = 'hidden';
        }
      }
    }

    document.querySelectorAll('input[name="zonas"]').forEach(cb => {
      cb.addEventListener('change', _renderAjustesZonas);
    });

    // Bindear búsqueda de auxiliar
    setTimeout(() => {
      // ── Búsqueda vehículo ──
      const vehBuscar = document.getElementById('c-veh-buscar');
      const vehLista  = document.getElementById('c-veh-lista');
      const vehSelect = document.getElementById('c-vehiculo');
      if (vehBuscar && vehLista && vehSelect) {
        const vehItems = [
          { placa: 'N/A', label: 'Sin vehículo / No aplica' },
          ...vehDisponibles.map(v => ({ placa: v.placa, label: v.placa + (v.descripcion ? ' — ' + v.descripcion : '') })),
        ];

        function _renderVehLista(filtro) {
          const q = (filtro || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
          const items = q
            ? vehItems.filter(v => v.label.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q))
            : vehItems;
          if (!items.length) {
            vehLista.innerHTML = `<div style="padding:.5rem .75rem;font-size:.85rem;color:var(--gray-500)">Sin resultados</div>`;
          } else {
            vehLista.innerHTML = items.map(v =>
              `<div class="cli-item-veh" data-placa="${UI.escapeHtml(v.placa)}" data-label="${UI.escapeHtml(v.label)}"
                style="padding:.5rem .75rem;cursor:pointer;border-bottom:1px solid var(--gray-100);font-size:.88rem;font-weight:600">
                ${UI.escapeHtml(v.label)}
              </div>`
            ).join('');
            vehLista.querySelectorAll('.cli-item-veh').forEach(item => {
              item.addEventListener('click', () => {
                vehSelect.value  = item.dataset.placa;
                vehBuscar.value  = item.dataset.label;
                vehLista.style.display = 'none';
              });
            });
          }
          vehLista.style.display = items.length || q ? 'block' : 'none';
        }

        vehBuscar.addEventListener('focus', () => _renderVehLista(vehBuscar.value));
        vehBuscar.addEventListener('input', () => _renderVehLista(vehBuscar.value));
        document.addEventListener('click', e => {
          if (!vehBuscar.contains(e.target) && !vehLista.contains(e.target))
            vehLista.style.display = 'none';
        });
      }

      // ── Búsqueda auxiliar ──
      const auxBuscar = document.getElementById('c-aux-buscar');
      const auxLista  = document.getElementById('c-aux-lista');
      const auxSelect = document.getElementById('c-aux-entrega-1');
      if (!auxBuscar || !auxLista || !auxSelect) return;

      function _renderAuxLista(filtro) {
        const q = (filtro || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        const items = q
          ? auxEntrega.filter(u => u.nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q))
          : auxEntrega;
        if (!items.length) {
          auxLista.innerHTML = `<div style="padding:.5rem .75rem;font-size:.85rem;color:var(--gray-500)">Sin resultados</div>`;
        } else {
          auxLista.innerHTML = items.map(u =>
            `<div class="cli-item-aux" data-id="${UI.escapeHtml(u.id)}" data-nombre="${UI.escapeHtml(u.nombre)}"
              style="padding:.5rem .75rem;cursor:pointer;border-bottom:1px solid var(--gray-100);font-size:.88rem;font-weight:600">
              ${UI.escapeHtml(u.nombre)}
            </div>`
          ).join('');
          auxLista.querySelectorAll('.cli-item-aux').forEach(item => {
            item.addEventListener('click', () => {
              auxSelect.value = item.dataset.id;
              auxBuscar.value = item.dataset.nombre;
              auxLista.style.display = 'none';
            });
          });
        }
        auxLista.style.display = items.length || q ? 'block' : 'none';
      }

      auxBuscar.addEventListener('focus', () => _renderAuxLista(auxBuscar.value));
      auxBuscar.addEventListener('input', () => _renderAuxLista(auxBuscar.value));
      document.addEventListener('click', e => {
        if (!auxBuscar.contains(e.target) && !auxLista.contains(e.target)) {
          auxLista.style.display = 'none';
        }
      }, { once: false });
    }, 150);
  }

  async function _procesarCargue({ vehiculo, auxDesp, auxEnt1, zonas, tipoMap }) {
    UI.setLoading(true);
    try {
      const hoy = UI.hoyLocal();

      // Crear despacho
      const despacho = await DB_CARGUE.crearDespacho({
        fecha_operacion:  hoy,
        vehiculo_placa:   vehiculo || 'N/A',
        aux_despacho_id:  auxDesp  || null,
        aux_entrega_1_id: auxEnt1,
        aux_entrega_2_id: null,
      });

      // Crear detalle por zona
      const progIdsActualizados = new Set();
      for (const z of zonas) {
        await DB_CARGUE.agregarDetalleDespacho({
          despacho_id:        despacho.id,
          programacion_id:    z.programacionId,
          zona:               z.zona,
          tipo_id:            z.tipo_id,
          cantidad_liberada:  z.cantidad_liberada  ?? z.cantidad,
          cantidad_reduccion: z.cantidad_reduccion ?? 0,
          cantidad_bajas:     z.cantidad_bajas     ?? 0,
          cantidad_neg_leche: z.cantidad_neg_leche ?? 0,
          cantidad_final:     z.cantidad_final     ?? z.cantidad,
          // es_reemplazo solo se envía si la DB soporta esa columna
          ...(z.es_reemplazo ? { es_reemplazo: true } : {}),
        });
        // Solo actualizar el estado una vez por programacion_id
        // (una zona pequeña genera 2 entradas cuando se separa por color)
        if (!progIdsActualizados.has(z.programacionId)) {
          await DB_PROG.actualizarEstadoZona(z.programacionId, 'cargada');
          progIdsActualizados.add(z.programacionId);
        }
      }

      // Solicitar firma del auxiliar
      const auxData = auxEnt1 ? await DB_CARGUE.getAuxiliarEntregaById(auxEnt1) : null;
      const nombreAux = auxData?.nombre || 'NO APLICA';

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

    // Resumen legible para el contexto de la firma
    const partesTotales = Object.entries(totales).map(([tid, cant]) => {
      const nombre = tipoMap[tid]?.nombre || TIPOS[tid] || tid;
      return `${cant} ${nombre}`;
    });

    const zonasCodigos = [...new Set(zonas.map(z => z.zona))].join(', ');
    const fecha = new Date().toLocaleDateString('es-CO');
    const hora  = new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
    const resumenFirma = partesTotales.length
      ? `Cargue · ${zonasCodigos} · ${partesTotales.join(', ')} · ${fecha} ${hora}`
      : `Cargue · ${zonasCodigos} · ${fecha} ${hora}`;

    const firmaAux = await FIRMA.solicitarFirma(nombreAux, 'salida', resumenFirma);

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

      const auxMap    = {};
      const auxObjMap = {};
      usuarios.forEach(u => { auxMap[u.id] = u.nombre; auxObjMap[u.id] = u; });
      auxEntregaAll.forEach(a => { auxMap[a.id] = a.nombre; auxObjMap[a.id] = a; });
      const tipoMap = {};
      tipos.forEach(t => { tipoMap[t.id] = t; });

      const totalFinal = detalle.reduce((s, d) => s + d.cantidad_final, 0);
      const hayAjustes = detalle.some(d => (d.cantidad_reduccion || 0) > 0 || (d.cantidad_bajas || 0) > 0 || (d.cantidad_neg_leche || 0) > 0 || d.es_reemplazo);
      const auxEnt1Obj = auxObjMap[despacho.aux_entrega_1_id] || {};
      const auxDespObj = auxObjMap[despacho.aux_despacho_id] || {};
      const placaTxt   = (despacho.vehiculo_placa && despacho.vehiculo_placa !== 'N/A') ? despacho.vehiculo_placa : 'No asignado';

      UI.openDrawer(`Constancia de cargue`, () => `
        <div style="background:#fff;padding:.25rem">
          <div style="text-align:center;border-bottom:2px solid var(--border);padding-bottom:.75rem;margin-bottom:1rem">
            <div style="font-weight:800;font-size:1rem">TIENDAS Y MARCAS DEL EJE CAFETERO S.A.S.</div>
            <div class="text-muted text-sm">NIT 900.973.932-9 · Constancia de entrega de canastillas</div>
          </div>
          <div style="font-size:.85rem;margin-bottom:1rem;line-height:1.5">
            <div><strong>Fecha:</strong> ${new Date(despacho.created_at).toLocaleString('es-CO')}</div>
            <div><strong>Auxiliar responsable:</strong> ${UI.escapeHtml(auxEnt1Obj.nombre || '—')} · CC ${UI.escapeHtml(auxEnt1Obj.cedula || '—')}</div>
            <div><strong>Despachó:</strong> ${UI.escapeHtml(auxDespObj.nombre || '—')}</div>
            <div><strong>Vehículo:</strong> ${UI.escapeHtml(placaTxt)}</div>
          </div>
          <div class="table-wrapper">
            <table class="data-table" style="font-size:.85rem">
              <thead><tr>
                <th>Zona</th><th>Tipo</th><th style="text-align:right">Liberado</th>
                ${hayAjustes ? '<th>Ajustes</th>' : ''}
                <th style="text-align:right">Final</th>
              </tr></thead>
              <tbody>
                ${detalle.map(d => {
                  const partes = [];
                  if (d.cantidad_reduccion) partes.push(`Red: -${d.cantidad_reduccion}`);
                  if (d.cantidad_bajas)     partes.push(`Bajas: +${d.cantidad_bajas}`);
                  if (d.cantidad_neg_leche) partes.push(`Neg.leche: +${d.cantidad_neg_leche}`);
                  if (d.es_reemplazo)       partes.push(`🔄 Reemplazo`);
                  return `<tr>
                    <td style="font-family:monospace;font-weight:700">${UI.escapeHtml(d.zona)}</td>
                    <td>${UI.escapeHtml(tipoMap[d.tipo_id]?.nombre || d.tipo_id)}${d.es_reemplazo ? ' <span style="font-size:.7rem;background:#DBEAFE;color:#1D4ED8;padding:.1rem .4rem;border-radius:4px">🔄 Reem.</span>' : ''}</td>
                    <td style="text-align:right">${d.cantidad_liberada}</td>
                    ${hayAjustes ? `<td style="font-size:.75rem;color:var(--gray-600)">${partes.length ? partes.join(' · ') : '—'}</td>` : ''}
                    <td style="text-align:right;font-weight:700">${d.cantidad_final}</td>
                  </tr>`;
                }).join('')}
                <tr style="background:var(--gray-100);font-weight:800">
                  <td colspan="${hayAjustes ? 4 : 3}">Total canastillas entregadas</td>
                  <td style="text-align:right">${totalFinal}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div style="margin-top:1rem;padding:.75rem;background:var(--gray-50);border:1px solid var(--border);border-radius:var(--radius-sm);font-size:.8rem;line-height:1.55;text-align:justify;color:var(--gray-700)">
            Yo, <strong>${UI.escapeHtml(auxEnt1Obj.nombre || '—')}</strong>, identificado(a) con cédula de ciudadanía N.°
            <strong>${UI.escapeHtml(auxEnt1Obj.cedula || '—')}</strong>, declaro haber recibido a satisfacción la cantidad total de
            <strong>${totalFinal} canastilla${totalFinal === 1 ? '' : 's'}</strong> descritas en esta constancia${placaTxt !== 'No asignado' ? ` (vehículo <strong>${UI.escapeHtml(placaTxt)}</strong>)` : ''},
            quedando bajo mi custodia y responsabilidad durante la ruta asignada. Me comprometo a reintegrarlas en su totalidad al finalizar el recorrido
            o a responder por cualquier faltante o daño no justificado conforme a las políticas de <strong>TIENDAS Y MARCAS DEL EJE CAFETERO S.A.S.</strong>
          </div>
          ${despacho.firma_aux_entrega_1
            ? `<div style="margin-top:1rem">
                 <div class="text-muted text-sm" style="margin-bottom:.25rem">Firma auxiliar de entrega</div>
                 <img src="${despacho.firma_aux_entrega_1}" style="max-width:100%;max-height:140px;border:1px solid var(--border);border-radius:var(--radius-sm)" />
               </div>`
            : '<p class="text-muted text-sm" style="margin-top:1rem">Sin firma registrada</p>'}
        </div>
        <button type="button" class="btn btn-primary btn-block no-print" style="margin-top:1rem" onclick="window.print()">
          🖨️ Imprimir / Guardar PDF
        </button>
      `);
    } catch (err) {
      UI.toast('Error: ' + err.message, 'error');
    }
    UI.setLoading(false);
  }

  async function anularDespacho(despachoId) {
    const ok = await UI.confirmModal({
      title:        'Anular despacho',
      body:         '¿Seguro que deseas anular este despacho? Las zonas volverán a estado liberada.',
      confirmLabel: 'Anular',
      confirmClass: 'btn btn-danger',
    });
    if (!ok) return;
    UI.setLoading(true);
    try {
      const detalle = await DB_CARGUE.getDespachoDetalle(despachoId);
      const progIdsRevertidos = new Set();
      for (const d of detalle) {
        if (d.programacion_id && !progIdsRevertidos.has(d.programacion_id)) {
          await DB_PROG.actualizarEstadoZona(d.programacion_id, 'liberada');
          progIdsRevertidos.add(d.programacion_id);
        }
      }
      await DB_CARGUE.actualizarDespacho(despachoId, { estado: 'anulado' });
      UI.toast('Despacho anulado. Zonas devueltas a liberada.', 'success');
      await render();
    } catch (err) {
      UI.toast('Error al anular: ' + err.message, 'error');
    }
    UI.setLoading(false);
  }

  function _abrev(nombre) {
    if (!nombre) return '';
    const p = nombre.split(' ');
    return p.length >= 2 ? p[0] + ' ' + p[1] : p[0];
  }

  return { render, verDetalle, abrirFormularioCargue, anularDespacho };
})();
