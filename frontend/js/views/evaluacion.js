// ============================================================================
// M4 — PANELES Y LISTAS DE VERIFICACIÓN INTERACTIVAS POR ROL VSE (KAN-11)
// ============================================================================

import { api } from '../api.js';
import {
  getRolesUsuarioEnOrg,
  getToken,
  getUsuario,
  puedeEditar,
  state,
} from '../state.js';
import {
  calcularCumplimientoLocal,
  escapeHtml,
  estadoBadgeClass,
  formatFecha,
  ROLES_VSE,
  safeHref,
  showToast,
} from '../utils.js';

let draftState = {
  norma: null,
  apartados: [],
  items: [],
  historial: [],
  evaluacionActualId: null, // null = nueva evaluación
  estadoCiclo: 'borrador',
  observacionGeneral: '',
  respuestasMap: new Map(), // itemId -> { id?, itemId, valor, observacion, accionMejora, responsable, estadoTrabajo, rolAportante, evidencias[] }
  expandedItems: new Set(),
};

export async function renderEvaluacion(container, handlers) {
  const token = getToken();
  const usuario = getUsuario();

  if (!token || !usuario) {
    container.innerHTML = `
      <section class="blueprint-stage" style="flex:1; justify-content:center; align-items:center;">
        <div class="blueprint-frame" style="max-width:560px; width:100%;">
          <span class="crosshair tl" aria-hidden="true">+</span>
          <span class="crosshair tr" aria-hidden="true">+</span>
          <span class="crosshair bl" aria-hidden="true">+</span>
          <span class="crosshair br" aria-hidden="true">+</span>
          <p class="mono-kicker">M4 · ACCESO RESTRINGIDO POR ROL (RNF-03)</p>
          <h1 style="margin:4px 0 0; font-size:30px; letter-spacing:-0.03em; text-transform:uppercase;">
            INICIA SESIÓN PARA EVALUAR
          </h1>
          <p class="preview-prose">
            Las listas de verificación por rol VSE (GP, LT, AN, DIS, PR, ET, CL) requieren autenticación para validar
            permisos por organización, registrar autoría y persistir evidencias.
          </p>
          <div style="display:flex; gap:10px; flex-wrap:wrap;">
            <button type="button" class="btn-primary" id="m4-open-login">INICIAR SESIÓN →</button>
            <button type="button" class="btn-secondary" id="m4-back-bib">← VOLVER A BIBLIOTECA</button>
          </div>
        </div>
      </section>
    `;
    container.querySelector('#m4-open-login')?.addEventListener('click', () => handlers.openAuthDrawer());
    container.querySelector('#m4-back-bib')?.addEventListener('click', () => handlers.navigate('biblioteca'));
    return;
  }

  container.innerHTML = `
    <div class="loading-frame">
      <p class="mono-kicker">CARGANDO ESPACIO DE VERIFICACIÓN M4...</p>
    </div>
  `;

  try {
    // 1. Asegurar organizaciones cargadas
    const orgRes = await api.getOrganizaciones(token);
    state.organizaciones = orgRes.organizaciones || [];

    if (
      state.organizaciones.length > 0 &&
      !state.organizaciones.some((o) => o.id === state.selectedOrgId)
    ) {
      state.selectedOrgId = state.organizaciones[0].id;
    }

    // 2. Asegurar norma seleccionada (priorizar Perfil Básico si no hay selección)
    if (!state.selectedEvalNormaId || !state.normas.some((n) => n.id === state.selectedEvalNormaId)) {
      const basico = state.normas.find((n) => n.codigo.includes('5-1-2'));
      state.selectedEvalNormaId = basico ? basico.id : state.normas[0]?.id || null;
    }

    if (!state.selectedEvalNormaId) {
      container.innerHTML = `<div class="loading-frame"><p class="mono-kicker">NO HAY NORMAS CARGADAS EN EL CATÁLOGO.</p></div>`;
      return;
    }

    // 3. Cargar ítems de la norma + historial de evaluaciones para la org
    const itemsData = await api.getNormaItems(state.selectedEvalNormaId);
    let historial = [];
    if (state.selectedOrgId) {
      const histRes = await api.getEvaluaciones(
        token,
        state.selectedOrgId,
        state.selectedEvalNormaId,
      );
      historial = histRes.evaluaciones || [];
    }

    // Seleccionar evaluación activa (si coincide con historial o la más reciente)
    let evalActiva = historial.find((e) => e.id === state.selectedEvaluacionId) || historial[0] || null;
    if (state.selectedEvaluacionId === '__NEW__') {
      evalActiva = null;
    } else if (evalActiva) {
      state.selectedEvaluacionId = evalActiva.id;
    } else {
      state.selectedEvaluacionId = null;
    }

    const respMap = new Map();
    if (evalActiva) {
      for (const r of evalActiva.respuestas || []) {
        respMap.set(r.itemId, {
          id: r.id,
          itemId: r.itemId,
          valor: r.valor,
          observacion: r.observacion || '',
          accionMejora: r.accionMejora || '',
          responsable: r.responsable || '',
          estadoTrabajo: r.estadoTrabajo || 'en_revision',
          rolAportante: r.rolAportante || '',
          evidencias: r.evidencias || [],
        });
      }
    }

    draftState = {
      norma: itemsData.norma,
      apartados: itemsData.apartados || [],
      items: itemsData.items || [],
      historial,
      evaluacionActualId: evalActiva ? evalActiva.id : null,
      estadoCiclo: evalActiva ? evalActiva.estadoCiclo : 'borrador',
      observacionGeneral: evalActiva?.observacionGeneral || '',
      respuestasMap: respMap,
      expandedItems: new Set(),
    };

    paintEvaluacionWorkspace(container, handlers);
  } catch (err) {
    container.innerHTML = `
      <div class="loading-frame">
        <p class="mono-kicker">NO SE PUDO CARGAR M4</p>
        <p class="preview-prose" style="margin:12px 0;">${escapeHtml(err.message)}</p>
        <button type="button" class="btn-secondary" id="m4-retry">REINTENTAR</button>
      </div>
    `;
    container.querySelector('#m4-retry')?.addEventListener('click', () => renderEvaluacion(container, handlers));
  }
}

function getMetricasActuales() {
  const arr = Array.from(draftState.respuestasMap.values()).filter((r) => r.valor);
  return calcularCumplimientoLocal(draftState.items.length, arr);
}

function paintEvaluacionWorkspace(container, handlers) {
  const usuario = getUsuario();
  const canEdit = puedeEditar();
  const misRoles = getRolesUsuarioEnOrg(state.selectedOrgId);
  const metricas = getMetricasActuales();
  const activeRole = state.activeRoleFilter || 'TODOS';

  // Contar ítems por rol VSE
  const countsByRole = { TODOS: draftState.items.length };
  for (const r of ROLES_VSE) {
    countsByRole[r.code] = draftState.items.filter((it) =>
      (it.rolesVse || []).includes(r.code),
    ).length;
  }

  const activeRoleInfo = ROLES_VSE.find((r) => r.code === activeRole);

  container.innerHTML = `
    <!-- TOP WORKSPACE SELECTORS (ORG + NORMA + HISTORIAL) -->
    <section class="workspace-bar" aria-label="Configuración de la evaluación">
      <div class="workspace-cell">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <label class="mono-label" for="eval-org-select" style="margin:0;">ORGANIZACIÓN / PROYECTO (RF-05)</label>
          ${
            canEdit
              ? `<button type="button" id="btn-open-org-modal" class="btn-inline" style="min-height:26px;">+ NUEVA ORG</button>`
              : ''
          }
        </div>
        <select id="eval-org-select" class="select-control">
          ${
            state.organizaciones.length === 0
              ? `<option value="">Sin organizaciones asignadas</option>`
              : state.organizaciones
                  .map(
                    (o) =>
                      `<option value="${escapeHtml(o.id)}" ${o.id === state.selectedOrgId ? 'selected' : ''}>${escapeHtml(o.nombre)} (${o.numeroPersonas} pers. · ${escapeHtml(o.perfilObjetivo)})</option>`,
                  )
                  .join('')
          }
        </select>
      </div>

      <div class="workspace-cell">
        <label class="mono-label" for="eval-norma-select" style="margin:0;">PARTE DE ISO/IEC 29110 A VERIFICAR</label>
        <select id="eval-norma-select" class="select-control">
          ${state.normas
            .map(
              (n) =>
                `<option value="${escapeHtml(n.id)}" ${n.id === state.selectedEvalNormaId ? 'selected' : ''}>${escapeHtml(n.codigo)} — ${escapeHtml(n.titulo)}</option>`,
            )
            .join('')}
        </select>
      </div>

      <div class="workspace-cell">
        <label class="mono-label" for="eval-hist-select" style="margin:0;">CORTE / HISTORIAL (RF-14)</label>
        <div style="display:flex; gap:8px;">
          <select id="eval-hist-select" class="select-control">
            ${
              draftState.historial.length === 0
                ? `<option value="__NEW__">Nueva evaluación (borrador)</option>`
                : `
                  <option value="__NEW__" ${!draftState.evaluacionActualId ? 'selected' : ''}>+ Crear nueva evaluación</option>
                  ${draftState.historial
                    .map(
                      (ev, idx) =>
                        `<option value="${escapeHtml(ev.id)}" ${ev.id === draftState.evaluacionActualId ? 'selected' : ''}>Corte #${draftState.historial.length - idx} · ${formatFecha(ev.fecha)} · ${ev.porcentaje}% (${ev.estadoCiclo.toUpperCase()})</option>`,
                    )
                    .join('')}
                `
            }
          </select>
        </div>
      </div>
    </section>

    <!-- LIVE FORMULA & STATUS STRIP (Sección 4.5 + Tabla 4) -->
    <section class="formula-strip" id="live-formula-strip" aria-label="Indicadores en tiempo real">
      ${renderFormulaStripInner(metricas)}
    </section>

    <!-- VSE ROLE FILTER BAR (KAN-11: Paneles por rol GP, LT, AN, DIS, PR, ET, CL) -->
    <section class="role-bar" aria-label="Paneles por rol ISO/IEC 29110">
      <button
        type="button"
        class="role-pill-btn ${activeRole === 'TODOS' ? 'is-active' : ''}"
        data-role-tab="TODOS"
      >
        TODOS <sup class="filter-count">${countsByRole.TODOS}</sup>
      </button>
      ${ROLES_VSE.map((r) => {
        const isMine = misRoles.includes(r.code);
        return `
          <button
            type="button"
            class="role-pill-btn ${activeRole === r.code ? 'is-active' : ''} ${isMine ? 'is-mine' : ''}"
            data-role-tab="${r.code}"
            title="${escapeHtml(r.name)}: ${escapeHtml(r.focus)}${isMine ? ' (Asignado a tu usuario)' : ''}"
          >
            ${r.code} <sup class="filter-count">${countsByRole[r.code] || 0}</sup>
          </button>
        `;
      }).join('')}
    </section>

    <!-- ROLE CONTEXT BANNER -->
    <div style="padding:10px var(--gutter); border-bottom:1px solid var(--theme-soft); background:var(--theme-raised); display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:8px;">
      <span class="mono-meta">
        ${
          activeRoleInfo
            ? `PANEL ${activeRoleInfo.code} — ${escapeHtml(activeRoleInfo.name.toUpperCase())}: ${escapeHtml(activeRoleInfo.focus)}`
            : `MOSTRANDO TODOS LOS APARTADOS DE ${escapeHtml(draftState.norma?.codigo || '')} · TUS ROLES EN ESTA ORG: ${misRoles.length ? misRoles.join(', ') : 'NINGUNO'}`
        }
      </span>
      <span class="mono-meta">
        ${canEdit ? 'EDICIÓN HABILITADA (1 CLIC PARA MARCAR C / P / NC / NA)' : 'MODO SOLO LECTURA (CONSULTOR / CL)'}
      </span>
    </div>

    <!-- CHECKLIST APARTADOS E ÍTEMS -->
    <section class="checklist-body" id="checklist-items-stage">
      ${renderApartadosHtml(activeRole, canEdit, misRoles)}
    </section>

    <!-- STICKY SAVE BAR -->
    <div class="save-bar">
      <div style="display:flex; flex-wrap:wrap; align-items:center; gap:12px;">
        <span class="mono-meta">
          CICLO ACTUAL: <strong>${draftState.estadoCiclo.toUpperCase()}</strong>
        </span>
        <span class="mono-sep">·</span>
        <span class="mono-meta" id="save-bar-summary">
          ${metricas.evaluados}/${metricas.totalItems} ÍTEMS EVALUADOS · ${metricas.porcentaje}% (${metricas.estado.toUpperCase()})
        </span>
      </div>
      <div style="display:flex; flex-wrap:wrap; gap:10px;">
        <button type="button" class="btn-secondary" id="btn-go-tablero">VER TABLERO M5 →</button>
        ${
          canEdit
            ? `
              <button type="button" class="btn-secondary" id="btn-save-draft">GUARDAR BORRADOR</button>
              <button type="button" class="btn-primary" id="btn-save-close">CERRAR Y PUBLICAR CORTE →</button>
            `
            : ''
        }
      </div>
    </div>
  `;

  wireEvaluacionEvents(container, handlers, canEdit, misRoles);
}

function renderFormulaStripInner(metricas) {
  return `
    <div class="kpi-box">
      <span class="mono-kicker">CUMPLIMIENTO (4.5)</span>
      <span class="kpi-value">${metricas.porcentaje.toFixed(1)}%</span>
      <span class="mono-meta">[(C + 0.5×P)/(T−NA)]×100</span>
    </div>
    <div class="kpi-box">
      <span class="mono-kicker">ESTADO (TABLA 4)</span>
      <div style="margin-top:4px;">
        <span class="status-badge ${estadoBadgeClass(metricas.estado)}">${escapeHtml(metricas.estado)}</span>
      </div>
      <span class="mono-meta">CONVENCIÓN ACADÉMICA</span>
    </div>
    <div class="kpi-box">
      <span class="mono-kicker">AVANCE DE REVISIÓN</span>
      <span class="kpi-value">${metricas.evaluados}<span style="font-size:16px; color:var(--theme-muted);">/${metricas.totalItems}</span></span>
      <span class="mono-meta">${metricas.avanceRevisionPorcentaje.toFixed(0)}% RESPONDIDO</span>
    </div>
    <div class="kpi-box">
      <span class="mono-kicker">CUMPLE / PARCIAL</span>
      <span class="kpi-value" style="color:var(--status-ok);">${metricas.cumple} <span style="color:var(--theme-muted); font-size:18px;">/</span> <span style="color:var(--status-warn);">${metricas.parcial}</span></span>
      <span class="mono-meta">C · P (VALE 0.5)</span>
    </div>
    <div class="kpi-box">
      <span class="mono-kicker">NO CUMPLE / N.A.</span>
      <span class="kpi-value" style="color:var(--status-err);">${metricas.noCumple} <span style="color:var(--theme-muted); font-size:18px;">/</span> <span style="color:var(--theme-muted);">${metricas.noAplica}</span></span>
      <span class="mono-meta">NC (BRECHA) · NA EXCLUIDO</span>
    </div>
  `;
}

function renderApartadosHtml(activeRole, canEdit, misRoles) {
  const blocks = [];

  for (const ap of draftState.apartados) {
    const itemsFiltrados =
      activeRole === 'TODOS'
        ? ap.items
        : ap.items.filter((it) => (it.rolesVse || []).includes(activeRole));

    if (itemsFiltrados.length === 0) continue;

    blocks.push(`
      <div class="apartado-block">
        <div class="apartado-head">
          <div>
            <span class="mono-kicker">PROCESO ${escapeHtml(ap.proceso)} · ${escapeHtml(ap.codigo)}</span>
            <h3 style="margin:2px 0 0; font-size:16px; letter-spacing:-0.02em;">${escapeHtml(ap.nombre)}</h3>
          </div>
          <span class="mono-meta">${itemsFiltrados.length} ÍTEM${itemsFiltrados.length === 1 ? '' : 'S'}</span>
        </div>

        <div>
          ${itemsFiltrados
            .map((item) => renderItemCard(item, canEdit, misRoles))
            .join('')}
        </div>
      </div>
    `);
  }

  if (blocks.length === 0) {
    return `
      <div class="blueprint-frame">
        <p class="mono-kicker">SIN ÍTEMS PARA EL ROL ${escapeHtml(activeRole)}</p>
        <p class="preview-prose">Esta parte de la norma no tiene ítems asignados específicamente al rol ${escapeHtml(activeRole)}. Cambia a la pestaña TODOS para revisar el checklist completo.</p>
      </div>
    `;
  }

  return blocks.join('');
}

function renderItemCard(item, canEdit, misRoles) {
  const resp = draftState.respuestasMap.get(item.id) || {
    itemId: item.id,
    valor: null,
    observacion: '',
    accionMejora: '',
    responsable: '',
    estadoTrabajo: 'pendiente',
    rolAportante: '',
    evidencias: [],
  };

  const rolesPermitidosItem = item.rolesVse || [];
  const rolesElegiblesUsuario = rolesPermitidosItem.filter((r) => misRoles.includes(r));
  const itemEditable = canEdit && (getUsuario()?.rol === 'administrador' || rolesElegiblesUsuario.length > 0);
  const isExpanded =
    draftState.expandedItems.has(item.id) ||
    resp.valor === 'P' ||
    resp.valor === 'NC';

  const rolSugerido =
    resp.rolAportante ||
    (state.activeRoleFilter !== 'TODOS' && rolesElegiblesUsuario.includes(state.activeRoleFilter)
      ? state.activeRoleFilter
      : rolesElegiblesUsuario[0] || rolesPermitidosItem[0] || '');

  return `
    <div class="item-card" data-item-card="${escapeHtml(item.id)}">
      <div class="item-top">
        <div>
          <span class="row-code">${escapeHtml(item.codigo)}</span>
          <div class="mono-meta" style="margin-top:4px;">${escapeHtml(item.rolResponsable)}</div>
        </div>

        <div>
          <p class="item-enunciado">${escapeHtml(item.enunciado)}</p>
          <div class="item-submeta">
            <span>EVIDENCIA ESPERADA: <strong>${escapeHtml(item.productoEsperado || 'Registro documental')}</strong></span>
            ${
              resp.evidencias && resp.evidencias.length > 0
                ? `<span style="color:var(--status-ok);">· ${resp.evidencias.length} EVIDENCIA(S) ADJUNTA(S)</span>`
                : ''
            }
          </div>
        </div>

        <div style="display:flex; flex-direction:column; align-items:flex-end; gap:8px;">
          <div class="valor-group" role="group" aria-label="Evaluación para ${escapeHtml(item.codigo)}">
            ${['C', 'P', 'NC', 'NA']
              .map(
                (v) => `
                  <button
                    type="button"
                    class="valor-btn ${resp.valor === v ? 'is-active' : ''}"
                    data-item-id="${escapeHtml(item.id)}"
                    data-val="${v}"
                    title="${v === 'C' ? 'Cumple' : v === 'P' ? 'Cumple parcialmente (0.5)' : v === 'NC' ? 'No cumple' : 'No aplica'}"
                    ${itemEditable ? '' : 'disabled'}
                  >
                    ${v}
                  </button>
                `,
              )
              .join('')}
          </div>
          <button
            type="button"
            class="btn-inline"
            style="min-height:26px;"
            data-toggle-detail="${escapeHtml(item.id)}"
          >
            ${isExpanded ? 'OCULTAR DETALLE ▲' : 'EVIDENCIA / DETALLE ▼'}
          </button>
        </div>
      </div>

      ${
        isExpanded
          ? `
            <div class="item-details">
              <div class="field">
                <label class="mono-label">ROL VSE APORTANTE</label>
                <select data-field="rolAportante" data-item-id="${escapeHtml(item.id)}" ${itemEditable ? '' : 'disabled'}>
                  ${rolesPermitidosItem
                    .map(
                      (r) =>
                        `<option value="${r}" ${rolSugerido === r ? 'selected' : ''}>${r}</option>`,
                    )
                    .join('')}
                </select>
              </div>

              <div class="field">
                <label class="mono-label">RESPONSABLE</label>
                <input
                  type="text"
                  data-field="responsable"
                  data-item-id="${escapeHtml(item.id)}"
                  value="${escapeHtml(resp.responsable || getUsuario()?.nombre || '')}"
                  placeholder="Nombre del responsable"
                  ${itemEditable ? '' : 'disabled'}
                />
              </div>

              <div class="field">
                <label class="mono-label">ESTADO DEL TRABAJO</label>
                <select data-field="estadoTrabajo" data-item-id="${escapeHtml(item.id)}" ${itemEditable ? '' : 'disabled'}>
                  ${[
                    ['pendiente', 'Pendiente'],
                    ['en_revision', 'En revisión'],
                    ['validacion_pendiente', 'Validación pendiente (CL)'],
                    ['observado', 'Observado / con brecha'],
                    ['aprobado', 'Aprobado'],
                  ]
                    .map(
                      ([val, lbl]) =>
                        `<option value="${val}" ${resp.estadoTrabajo === val ? 'selected' : ''}>${lbl}</option>`,
                    )
                    .join('')}
                </select>
              </div>

              <div class="field field-full">
                <label class="mono-label">OBSERVACIÓN / HALLAZGO</label>
                <input
                  type="text"
                  data-field="observacion"
                  data-item-id="${escapeHtml(item.id)}"
                  value="${escapeHtml(resp.observacion)}"
                  placeholder="Describe el estado verificado de la práctica o el motivo de la calificación..."
                  ${itemEditable ? '' : 'disabled'}
                />
              </div>

              ${
                resp.valor === 'P' || resp.valor === 'NC'
                  ? `
                    <div class="field field-full">
                      <label class="mono-label" style="color:var(--status-err);">ACCIÓN DE MEJORA PARA CERRAR BRECHA (RF-12)</label>
                      <input
                        type="text"
                        data-field="accionMejora"
                        data-item-id="${escapeHtml(item.id)}"
                        value="${escapeHtml(resp.accionMejora)}"
                        placeholder="Ej. Completar firma del acta de aprobación con el cliente antes del cierre."
                        ${itemEditable ? '' : 'disabled'}
                      />
                    </div>
                  `
                  : ''
              }

              <div class="field field-full">
                <label class="mono-label">EVIDENCIAS ADJUNTAS (RF-08 · ENLACE O ARCHIVO)</label>
                <div class="evidencia-list">
                  ${
                    (resp.evidencias || []).length === 0
                      ? `<span class="mono-meta">Sin evidencias registradas aún.</span>`
                      : (resp.evidencias || [])
                          .map(
                            (ev) => `
                              <span class="evidencia-chip">
                                <span>[${escapeHtml((ev.tipo || 'enlace').toUpperCase())}]</span>
                                <a href="${safeHref(ev.ruta)}" target="_blank" rel="noopener noreferrer">
                                  ${escapeHtml(ev.descripcion || ev.nombreArchivo || ev.ruta)} ↗
                                </a>
                              </span>
                            `,
                          )
                          .join('')
                  }
                </div>
                ${
                  itemEditable
                    ? `
                      <div style="display:grid; grid-template-columns: 1.4fr 1fr auto; gap:8px; margin-top:8px;">
                        <input
                          type="url"
                          placeholder="https://github.com/... o enlace a documento"
                          data-ev-url="${escapeHtml(item.id)}"
                        />
                        <input
                          type="text"
                          placeholder="Descripción (ej. Plan aprobado v1.0)"
                          data-ev-desc="${escapeHtml(item.id)}"
                        />
                        <button type="button" class="btn-inline" data-add-ev="${escapeHtml(item.id)}">
                          + ADJUNTAR
                        </button>
                      </div>
                    `
                    : ''
                }
              </div>
            </div>
          `
          : ''
      }
    </div>
  `;
}

function wireEvaluacionEvents(container, handlers, canEdit, misRoles) {
  const orgSelect = container.querySelector('#eval-org-select');
  orgSelect?.addEventListener('change', (e) => {
    state.selectedOrgId = e.target.value;
    state.selectedEvaluacionId = null;
    renderEvaluacion(container, handlers);
  });

  const normaSelect = container.querySelector('#eval-norma-select');
  normaSelect?.addEventListener('change', (e) => {
    state.selectedEvalNormaId = e.target.value;
    state.selectedEvaluacionId = null;
    renderEvaluacion(container, handlers);
  });

  const histSelect = container.querySelector('#eval-hist-select');
  histSelect?.addEventListener('change', (e) => {
    state.selectedEvaluacionId = e.target.value;
    renderEvaluacion(container, handlers);
  });

  container.querySelector('#btn-open-org-modal')?.addEventListener('click', () => {
    handlers.openOrgModal(() => renderEvaluacion(container, handlers));
  });

  container.querySelectorAll('[data-role-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeRoleFilter = btn.getAttribute('data-role-tab') || 'TODOS';
      paintEvaluacionWorkspace(container, handlers);
    });
  });

  container.querySelector('#btn-go-tablero')?.addEventListener('click', () => {
    handlers.navigate('tablero');
  });

  // 1-click C / P / NC / NA selection (RNF-01)
  container.querySelectorAll('.valor-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!canEdit) return;
      const itemId = btn.getAttribute('data-item-id');
      const val = btn.getAttribute('data-val');
      const item = draftState.items.find((i) => i.id === itemId);
      if (!item) return;

      const current = draftState.respuestasMap.get(itemId) || {
        itemId,
        valor: null,
        observacion: '',
        accionMejora: '',
        responsable: getUsuario()?.nombre || '',
        estadoTrabajo: 'en_revision',
        rolAportante: '',
        evidencias: [],
      };

      const elegibles = (item.rolesVse || []).filter((r) => misRoles.includes(r));
      const rolAuto =
        current.rolAportante ||
        (state.activeRoleFilter !== 'TODOS' && elegibles.includes(state.activeRoleFilter)
          ? state.activeRoleFilter
          : elegibles[0] || (item.rolesVse || [])[0] || '');

      current.valor = val;
      current.rolAportante = rolAuto;
      current.estadoTrabajo = val === 'C' || val === 'NA' ? 'aprobado' : 'observado';
      draftState.respuestasMap.set(itemId, current);

      if (val === 'P' || val === 'NC') {
        draftState.expandedItems.add(itemId);
      }

      paintEvaluacionWorkspace(container, handlers);
    });
  });

  // Toggle detail panel
  container.querySelectorAll('[data-toggle-detail]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-toggle-detail');
      if (draftState.expandedItems.has(id)) draftState.expandedItems.delete(id);
      else draftState.expandedItems.add(id);
      paintEvaluacionWorkspace(container, handlers);
    });
  });

  // Inline detail field edits
  container.querySelectorAll('[data-field]').forEach((el) => {
    el.addEventListener('change', () => {
      const itemId = el.getAttribute('data-item-id');
      const field = el.getAttribute('data-field');
      const cur = draftState.respuestasMap.get(itemId) || {
        itemId,
        valor: null,
        observacion: '',
        accionMejora: '',
        responsable: getUsuario()?.nombre || '',
        estadoTrabajo: 'en_revision',
        rolAportante: '',
        evidencias: [],
      };
      cur[field] = el.value;
      draftState.respuestasMap.set(itemId, cur);
    });
  });

  // Add evidence (link)
  container.querySelectorAll('[data-add-ev]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const itemId = btn.getAttribute('data-add-ev');
      const urlInput = container.querySelector(`[data-ev-url="${itemId}"]`);
      const descInput = container.querySelector(`[data-ev-desc="${itemId}"]`);
      const ruta = (urlInput?.value || '').trim();
      const descripcion = (descInput?.value || '').trim();

      if (!/^https?:\/\//i.test(ruta)) {
        showToast('Ingresa un enlace válido que comience con http:// o https://', true);
        return;
      }

      const cur = draftState.respuestasMap.get(itemId) || {
        itemId,
        valor: 'P',
        observacion: '',
        accionMejora: '',
        responsable: getUsuario()?.nombre || '',
        estadoTrabajo: 'en_revision',
        rolAportante: '',
        evidencias: [],
      };

      const nuevaEv = {
        tipo: 'enlace',
        ruta,
        descripcion: descripcion || 'Evidencia de respaldo',
        version: 'v1.0',
        rolAutor: cur.rolAportante || undefined,
      };

      // Si ya existe respuesta persistida en una evaluación guardada, guardar directo en backend
      if (draftState.evaluacionActualId && cur.id) {
        try {
          const res = await api.adjuntarEvidencia(
            getToken(),
            draftState.evaluacionActualId,
            {
              respuesta_id: cur.id,
              tipo: 'enlace',
              ruta,
              descripcion: nuevaEv.descripcion,
              rol_autor: nuevaEv.rolAutor,
            },
          );
          cur.evidencias = [...(cur.evidencias || []), res.evidencia];
          draftState.respuestasMap.set(itemId, cur);
          showToast('Evidencia guardada en el servidor.');
          paintEvaluacionWorkspace(container, handlers);
          return;
        } catch (err) {
          showToast(err.message, true);
          return;
        }
      }

      cur.evidencias = [...(cur.evidencias || []), nuevaEv];
      draftState.respuestasMap.set(itemId, cur);
      showToast('Evidencia agregada al borrador (recuerda Guardar).');
      paintEvaluacionWorkspace(container, handlers);
    });
  });

  // Save draft or close & publish
  const handlePersist = async (estadoCiclo) => {
    if (!state.selectedOrgId) {
      showToast('Primero selecciona o registra una organización.', true);
      return;
    }

    const respuestasPayload = Array.from(draftState.respuestasMap.values())
      .filter((r) => r.valor)
      .map((r) => ({
        item_id: r.itemId,
        valor: r.valor,
        estado_trabajo: r.estadoTrabajo || (r.valor === 'C' ? 'aprobado' : 'en_revision'),
        observacion: r.observacion || undefined,
        accion_mejora: r.accionMejora || undefined,
        responsable: r.responsable || getUsuario()?.nombre || undefined,
        rol_aportante: r.rolAportante || undefined,
        evidencias: (r.evidencias || []).filter((e) => !e.id),
      }));

    if (respuestasPayload.length === 0) {
      showToast('Marca al menos un ítem (C, P, NC o NA) antes de guardar.', true);
      return;
    }

    try {
      let result;
      if (draftState.evaluacionActualId) {
        result = await api.actualizarEvaluacion(
          getToken(),
          draftState.evaluacionActualId,
          {
            estado_ciclo: estadoCiclo,
            respuestas: respuestasPayload,
          },
        );
      } else {
        result = await api.crearEvaluacion(getToken(), {
          organizacion_id: state.selectedOrgId,
          norma_id: state.selectedEvalNormaId,
          estado_ciclo: estadoCiclo,
          respuestas: respuestasPayload,
        });
      }

      state.selectedEvaluacionId = result.evaluacion.id;
      showToast(
        estadoCiclo === 'cerrada'
          ? `Corte cerrado y publicado (${result.metricas.porcentaje}% — ${result.metricas.estado}).`
          : `Borrador guardado (${result.metricas.porcentaje}% — ${result.metricas.estado}).`,
      );
      await renderEvaluacion(container, handlers);
    } catch (err) {
      showToast(err.message, true);
    }
  };

  container.querySelector('#btn-save-draft')?.addEventListener('click', () => handlePersist('borrador'));
  container.querySelector('#btn-save-close')?.addEventListener('click', () => handlePersist('cerrada'));
}
