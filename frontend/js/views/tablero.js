// ============================================================================
// M5 + M6 — DASHBOARD DEL CLIENTE (CL), BRECHAS, HISTORIAL Y EXPORTACIÓN (KAN-13)
// ============================================================================

import { api } from '../api.js';
import { getToken, getUsuario, state } from '../state.js';
import {
  escapeHtml,
  estadoBadgeClass,
  formatFecha,
  ROLES_VSE,
  safeHref,
  showToast,
} from '../utils.js';

let activeCharts = [];

function destroyCharts() {
  for (const ch of activeCharts) {
    try {
      ch.destroy();
    } catch {
      // ignore
    }
  }
  activeCharts = [];
}

function getChartPalette() {
  const dark = state.theme === 'dark';
  return {
    ink: dark ? '#f4f4ef' : '#0a0a0a',
    muted: dark ? '#a4a49c' : '#65655f',
    grid: dark ? '#27272c' : '#cecec6',
    ok: dark ? '#34d399' : '#1d9b49',
    warn: dark ? '#fbbf24' : '#b87614',
    err: dark ? '#fb7185' : '#d9381e',
    na: dark ? '#71717a' : '#99998f',
  };
}

export async function renderTablero(container, handlers) {
  destroyCharts();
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
          <p class="mono-kicker">TABLERO DE ESTADO DE APLICACIÓN (CL / CONSULTOR)</p>
          <h1 style="margin:4px 0 0; font-size:30px; letter-spacing:-0.03em; text-transform:uppercase;">
            INICIA SESIÓN PARA VER EL TABLERO
          </h1>
          <p class="preview-prose">
            Consulta el porcentaje de cumplimiento, el estado automático de cada norma, los gráficos de avance
            GP/IS, la lista de brechas y la exportación oficial a Excel y CSV.
          </p>
          <div style="display:flex; gap:10px; flex-wrap:wrap;">
            <button type="button" class="btn-primary" id="m5-open-login">INICIAR SESIÓN →</button>
            <button type="button" class="btn-secondary" id="m5-back-bib">← VOLVER A BIBLIOTECA</button>
          </div>
        </div>
      </section>
    `;
    container.querySelector('#m5-open-login')?.addEventListener('click', () => handlers.openAuthDrawer());
    container.querySelector('#m5-back-bib')?.addEventListener('click', () => handlers.navigate('biblioteca'));
    return;
  }

  container.innerHTML = `
    <div class="loading-frame">
      <p class="mono-kicker">CALCULANDO TABLERO DE CUMPLIMIENTO...</p>
    </div>
  `;

  try {
    const orgRes = await api.getOrganizaciones(token);
    state.organizaciones = orgRes.organizaciones || [];

    if (
      state.organizaciones.length > 0 &&
      !state.organizaciones.some((o) => o.id === state.selectedOrgId)
    ) {
      state.selectedOrgId = state.organizaciones[0].id;
    }

    if (!state.selectedOrgId) {
      container.innerHTML = `
        <div class="loading-frame">
          <p class="mono-kicker">SIN ORGANIZACIONES ASIGNADAS</p>
          <p class="preview-prose" style="margin:12px 0;">Registra una organización desde el Checklist para visualizar su tablero.</p>
          <button type="button" class="btn-primary" id="m5-go-m4">IR A CHECKLIST →</button>
        </div>
      `;
      container.querySelector('#m5-go-m4')?.addEventListener('click', () => handlers.navigate('evaluar'));
      return;
    }

    const [tablero, histRes] = await Promise.all([
      api.getTablero(token, state.selectedOrgId),
      api.getEvaluaciones(token, state.selectedOrgId),
    ]);

    const historial = histRes.evaluaciones || [];
    const esCliente = usuario.rol === 'consultor';
    const g = tablero.resumenGlobal;

    container.innerHTML = `
      <div class="dashboard-wrap">
        <!-- HEADER BAR DEL TABLERO -->
        <section class="workspace-bar">
          <div class="workspace-cell">
            <label class="mono-label" for="tab-org-select" style="margin:0;">ORGANIZACIÓN EVALUADA</label>
            <select id="tab-org-select" class="select-control">
              ${state.organizaciones
                .map(
                  (o) =>
                    `<option value="${escapeHtml(o.id)}" ${o.id === state.selectedOrgId ? 'selected' : ''}>${escapeHtml(o.nombre)} · ${o.numeroPersonas} personas</option>`,
                )
                .join('')}
            </select>
          </div>

          <div class="workspace-cell">
            <span class="mono-kicker">PERFIL OBJETIVO VSE</span>
            <strong style="font-size:16px; margin-top:4px;">${escapeHtml(tablero.organizacion.perfilObjetivo)}</strong>
            <span class="mono-meta">
              ${
                esCliente
                  ? 'VISTA CLIENTE (CL) · SOLO CORTES PUBLICADOS (CERRADA)'
                  : `SESIÓN ${escapeHtml(usuario.rol.toUpperCase())} · INCLUYE BORRADORES Y CORTES PUBLICADOS`
              }
            </span>
          </div>

          <div class="workspace-cell" style="justify-content:center;">
            <span class="mono-kicker">EXPORTACIÓN DE REPORTES</span>
            <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:4px;">
              ${
                tablero.porNorma.length > 0
                  ? `
                    <button type="button" class="btn-primary" style="min-height:38px;" data-export-fmt="xlsx" data-eval-id="${escapeHtml(tablero.porNorma[0].evaluacionId)}">
                      EXPORTAR .XLSX ↓
                    </button>
                    <button type="button" class="btn-secondary" style="min-height:38px;" data-export-fmt="csv" data-eval-id="${escapeHtml(tablero.porNorma[0].evaluacionId)}">
                      EXPORTAR .CSV ↓
                    </button>
                  `
                  : `<span class="mono-meta">Evalúa al menos una norma para exportar.</span>`
              }
            </div>
          </div>
        </section>

        <!-- ENUNCIADO DEL TRABAJO (SOW) DEL CLIENTE (CL) -->
        ${renderEnunciadoClienteSection(tablero.organizacion, esCliente || usuario.rol === 'administrador')}

        <!-- 5-BOX SWISS KPI STRIP -->
        <section class="formula-strip" aria-label="Indicadores globales de cumplimiento">
          <div class="kpi-box">
            <span class="mono-kicker">CUMPLIMIENTO GLOBAL</span>
            <span class="kpi-value">${g.porcentaje.toFixed(1)}%</span>
            <span class="mono-meta">CÁLCULO PONDERADO</span>
          </div>
          <div class="kpi-box">
            <span class="mono-kicker">ESTADO AUTOMÁTICO</span>
            <div style="margin-top:4px;">
              <span class="status-badge ${estadoBadgeClass(g.estado)}">${escapeHtml(g.estado)}</span>
            </div>
            <span class="mono-meta">CONVENCIÓN DE AUTOEVALUACIÓN</span>
          </div>
          <div class="kpi-box">
            <span class="mono-kicker">NORMAS EVALUADAS</span>
            <span class="kpi-value">${tablero.porNorma.length}</span>
            <span class="mono-meta">${historial.length} CORTE(S) EN HISTORIAL</span>
          </div>
          <div class="kpi-box">
            <span class="mono-kicker">ÍTEMS VERIFICADOS</span>
            <span class="kpi-value">${g.evaluados}<span style="font-size:16px; color:var(--theme-muted);">/${g.totalItems}</span></span>
            <span class="mono-meta">C:${g.cumple} · P:${g.parcial} · NC:${g.noCumple} · NA:${g.noAplica}</span>
          </div>
          <div class="kpi-box">
            <span class="mono-kicker">BRECHAS PENDIENTES</span>
            <span class="kpi-value" style="color:${tablero.brechas.length > 0 ? 'var(--status-err)' : 'var(--status-ok)'};">${tablero.brechas.length}</span>
            <span class="mono-meta">ÍTEMS NC + P</span>
          </div>
        </section>

        <!-- CHARTS GRID (3 GRÁFICOS CLAROS) -->
        <section class="charts-grid" aria-label="Gráficos de avance">
          <div class="chart-panel">
            <div>
              <span class="mono-kicker">GRÁFICO 01 · POR NORMA</span>
              <h2 style="margin:2px 0 0; font-size:16px;">Cumplimiento por parte (%)</h2>
            </div>
            <div class="chart-canvas-wrap">
              <canvas id="chart-normas" aria-label="Gráfico de cumplimiento por norma"></canvas>
            </div>
          </div>

          <div class="chart-panel">
            <div>
              <span class="mono-kicker">GRÁFICO 02 · POR PROCESO</span>
              <h2 style="margin:2px 0 0; font-size:16px;">Desglose GP / IS / VER (%)</h2>
            </div>
            <div class="chart-canvas-wrap">
              <canvas id="chart-procesos" aria-label="Gráfico de cumplimiento por proceso"></canvas>
            </div>
          </div>

          <div class="chart-panel">
            <div>
              <span class="mono-kicker">GRÁFICO 03 · DISTRIBUCIÓN</span>
              <h2 style="margin:2px 0 0; font-size:16px;">Respuestas C / P / NC / NA</h2>
            </div>
            <div class="chart-canvas-wrap">
              <canvas id="chart-distribucion" aria-label="Distribución de respuestas del checklist"></canvas>
            </div>
          </div>
        </section>

        <!-- GRÁFICO 04 (LÍNEA DE TIEMPO) + GRÁFICO 05 (APORTES POR ROL VSE) -->
        <section class="charts-grid-2" aria-label="Línea de tiempo y aportes por rol VSE">
          <div class="chart-panel">
            <div>
              <span class="mono-kicker">GRÁFICO 04 · LÍNEA DE TIEMPO</span>
              <h2 style="margin:2px 0 0; font-size:16px;">Evolución del cumplimiento entre cortes (%)</h2>
            </div>
            <div class="chart-canvas-wrap">
              <canvas id="chart-timeline" aria-label="Línea de tiempo de evolución entre cortes"></canvas>
            </div>
          </div>

          <div class="chart-panel">
            <div>
              <span class="mono-kicker">GRÁFICO 05 · APORTES DEL EQUIPO POR ROL VSE</span>
              <h2 style="margin:2px 0 0; font-size:16px;">Cumplimiento por rol ISO/IEC 29110 (GP · LT · AN · DIS · PR · ET)</h2>
            </div>
            <div class="chart-canvas-wrap">
              <canvas id="chart-roles-vse" aria-label="Avance y aportes por rol VSE"></canvas>
            </div>
          </div>
        </section>

        <!-- RESUMEN VISUAL DE APORTES POR ROL VSE -->
        ${renderResumenRolesHtml(tablero.porRolVse || [])}

        <!-- AVANCE POR NORMA Y DESCARGA DE REPORTES (M5 + M6) -->
        <section class="section-block">
          <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:10px; margin-bottom:14px;">
            <div>
              <span class="mono-kicker">ESTADO POR NORMA EVALUADA</span>
              <h2 style="margin:2px 0 0; font-size:20px; letter-spacing:-0.02em;">Resumen y Reportes Exportables</h2>
            </div>
            <span class="mono-meta">Nota: Los rangos son una convención de autoevaluación y no sustituyen una certificación acreditada.</span>
          </div>

          ${
            tablero.porNorma.length === 0
              ? `<p class="preview-prose">Aún no existen evaluaciones registradas para esta organización.</p>`
              : `
                <div class="data-table-wrap">
                  <table class="data-table">
                    <thead>
                      <tr>
                        <th>NORMA</th>
                        <th>EDICIÓN</th>
                        <th>FECHA</th>
                        <th>CICLO</th>
                        <th>CUMPLIMIENTO</th>
                        <th>ESTADO</th>
                        <th>PROCESOS</th>
                        <th>ACCIONES</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${tablero.porNorma
                        .map(
                          (n) => `
                            <tr>
                              <td>
                                <strong class="row-code">${escapeHtml(n.normaCodigo)}</strong><br/>
                                <span style="color:var(--theme-body);">${escapeHtml(n.normaTitulo)}</span>
                              </td>
                              <td class="mono-meta">${escapeHtml(n.edicion)}</td>
                              <td class="mono-meta">${formatFecha(n.fecha)}</td>
                              <td class="mono-meta">${escapeHtml(n.estadoCiclo)}</td>
                              <td><strong>${n.metricas.porcentaje.toFixed(1)}%</strong> <span class="mono-meta">(${n.metricas.evaluados}/${n.metricas.totalItems})</span></td>
                              <td><span class="status-badge ${estadoBadgeClass(n.metricas.estado)}">${escapeHtml(n.metricas.estado)}</span></td>
                              <td class="mono-meta">
                                ${n.porProceso.map((p) => `${escapeHtml(p.proceso)}: ${p.porcentaje.toFixed(0)}%`).join(' · ') || '—'}
                              </td>
                              <td>
                                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                                  <button type="button" class="btn-inline" data-inspect-eval="${escapeHtml(n.evaluacionId)}">CHECKLIST</button>
                                  <button type="button" class="btn-inline" data-export-fmt="xlsx" data-eval-id="${escapeHtml(n.evaluacionId)}">XLSX ↓</button>
                                  <button type="button" class="btn-inline" data-export-fmt="csv" data-eval-id="${escapeHtml(n.evaluacionId)}">CSV ↓</button>
                                </div>
                              </td>
                            </tr>
                          `,
                        )
                        .join('')}
                    </tbody>
                  </table>
                </div>
              `
          }
        </section>

        <!-- INSPECTOR DE CHECKLIST PUBLICADO (SOLO LECTURA PARA CLIENTE CL) -->
        <section class="section-block" id="client-checklist-inspector" hidden></section>

        <!-- BRECHAS Y PLAN DE MEJORA (RF-12) -->
        <section class="section-block">
          <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:10px; margin-bottom:14px;">
            <div>
              <span class="mono-kicker">BRECHAS DETECTADAS (NO CUMPLE Y CUMPLE PARCIALMENTE)</span>
              <h2 style="margin:2px 0 0; font-size:20px; letter-spacing:-0.02em;">Plan de Mejora Pendiente (${tablero.brechas.length})</h2>
            </div>
          </div>

          ${
            tablero.brechas.length === 0
              ? `<p class="preview-prose" style="color:var(--status-ok);">No se registran brechas pendientes en las evaluaciones actuales.</p>`
              : `
                <div class="data-table-wrap">
                  <table class="data-table">
                    <thead>
                      <tr>
                        <th>ÍTEM</th>
                        <th>VALOR</th>
                        <th>NORMA / APARTADO</th>
                        <th>ENUNCIADO Y OBSERVACIÓN</th>
                        <th>ACCIÓN DE MEJORA</th>
                        <th>RESPONSABLE / ROL</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${tablero.brechas
                        .map(
                          (b) => `
                            <tr>
                              <td class="row-code">${escapeHtml(b.itemCodigo)}</td>
                              <td>
                                <span class="status-badge ${b.valor === 'NC' ? 'st-inicio' : 'st-progreso'}">
                                  ${b.valor === 'NC' ? 'NO CUMPLE' : 'PARCIAL'}
                                </span>
                              </td>
                              <td class="mono-meta">${escapeHtml(b.normaCodigo)}<br/>${escapeHtml(b.apartadoCodigo)} (${escapeHtml(b.proceso)})</td>
                              <td>
                                <strong>${escapeHtml(b.enunciado)}</strong>
                                ${b.observacion ? `<div style="margin-top:4px; color:var(--theme-body);">${escapeHtml(b.observacion)}</div>` : ''}
                              </td>
                              <td>${escapeHtml(b.accionMejora || 'Definir plan de acción correctiva.')}</td>
                              <td class="mono-meta">${escapeHtml(b.responsable || 'Sin asignar')}<br/>${b.rolAportante ? `ROL ${escapeHtml(b.rolAportante)}` : ''}</td>
                            </tr>
                          `,
                        )
                        .join('')}
                    </tbody>
                  </table>
                </div>
              `
          }
        </section>

        <!-- HISTORIAL / LÍNEA DE TIEMPO DE CORTES (RF-14) -->
        <section class="section-block" style="border-bottom:0;">
          <span class="mono-kicker">EVOLUCIÓN EN EL TIEMPO</span>
          <h2 style="margin:2px 0 14px; font-size:20px; letter-spacing:-0.02em;">Historial de Cortes y Entregas (${historial.length})</h2>

          ${
            historial.length === 0
              ? `<p class="preview-prose">Sin historial registrado aún.</p>`
              : `
                <div class="data-table-wrap">
                  <table class="data-table">
                    <thead>
                      <tr>
                        <th>FECHA</th>
                        <th>NORMA</th>
                        <th>CICLO</th>
                        <th>PORCENTAJE</th>
                        <th>VARIACIÓN</th>
                        <th>ESTADO</th>
                        <th>OBSERVACIÓN GENERAL</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${historial
                        .map((ev, idx) => {
                          const anterior = historial
                            .slice(idx + 1)
                            .find((prev) => prev.normaId === ev.normaId);
                          const delta = anterior
                            ? Math.round((ev.porcentaje - anterior.porcentaje) * 100) / 100
                            : null;
                          return `
                            <tr>
                              <td class="mono-meta">${formatFecha(ev.fecha)}</td>
                              <td class="row-code">${escapeHtml(ev.normaCodigo)}</td>
                              <td class="mono-meta">${escapeHtml(ev.estadoCiclo)}</td>
                              <td><strong>${ev.porcentaje.toFixed(1)}%</strong></td>
                              <td class="mono-meta" style="color:${delta > 0 ? 'var(--status-ok)' : delta < 0 ? 'var(--status-err)' : 'var(--theme-muted)'};">
                                ${delta === null ? 'BASE' : `${delta >= 0 ? '+' : ''}${delta.toFixed(1)} pp`}
                              </td>
                              <td><span class="status-badge ${estadoBadgeClass(ev.estado)}">${escapeHtml(ev.estado)}</span></td>
                              <td>${escapeHtml(ev.observacionGeneral || '—')}</td>
                            </tr>
                          `;
                        })
                        .join('')}
                    </tbody>
                  </table>
                </div>
              `
          }
        </section>
      </div>
    `;

    // Wire events
    container.querySelector('#tab-org-select')?.addEventListener('change', (e) => {
      state.selectedOrgId = e.target.value;
      renderTablero(container, handlers);
    });

    // Wire SOW (Enunciado del Trabajo del Cliente)
    const sowToggleBtn = container.querySelector('#btn-toggle-sow-form');
    const sowFormWrap = container.querySelector('#sow-form-wrap');
    sowToggleBtn?.addEventListener('click', () => {
      if (!sowFormWrap) return;
      sowFormWrap.hidden = !sowFormWrap.hidden;
      if (!sowFormWrap.hidden) {
        sowFormWrap.querySelector('input, textarea')?.focus();
      }
    });
    container.querySelector('#btn-cancel-sow')?.addEventListener('click', () => {
      if (sowFormWrap) sowFormWrap.hidden = true;
    });

    container.querySelector('#sow-client-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const submitBtn = form.querySelector('button[type="submit"]');
      const errBox = form.querySelector('#sow-form-error');
      if (errBox) errBox.hidden = true;

      const titulo = form.titulo.value.trim();
      const descripcion = form.descripcion.value.trim();
      const criterios_aceptacion = form.criterios_aceptacion.value.trim();
      const file = form.archivo_sow?.files?.[0] || null;

      if (file && file.size > 5 * 1024 * 1024) {
        if (errBox) {
          errBox.textContent = 'El archivo adjunto supera el límite de 5 MB.';
          errBox.hidden = false;
        }
        return;
      }

      try {
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = 'ENVIANDO ENUNCIADO...';
        }

        const payload = {
          titulo,
          descripcion,
          criterios_aceptacion: criterios_aceptacion || undefined,
          archivo_ruta: tablero.organizacion.enunciadoTrabajo?.archivoRuta || undefined,
          archivo_nombre: tablero.organizacion.enunciadoTrabajo?.archivoNombre || undefined,
        };

        if (file) {
          payload.archivo_nombre = file.name;
          payload.archivo_mime = file.type || undefined;
          payload.archivo_base64 = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = () => reject(new Error('No se pudo leer el archivo seleccionado.'));
            reader.readAsDataURL(file);
          });
        }

        await api.guardarEnunciadoTrabajo(token, state.selectedOrgId, payload);
        showToast('Enunciado del Trabajo (SOW) enviado al equipo de proyecto (GP).');
        await renderTablero(container, handlers);
      } catch (err) {
        if (errBox) {
          errBox.textContent = err.message;
          errBox.hidden = false;
        }
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'ENVIAR ENUNCIADO AL EQUIPO (GP) →';
        }
      }
    });

    // Export M6 (.xlsx / .csv)
    container.querySelectorAll('[data-export-fmt]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const evalId = btn.getAttribute('data-eval-id');
        const fmt = btn.getAttribute('data-export-fmt') || 'xlsx';
        try {
          btn.disabled = true;
          const file = await api.descargarReporte(token, evalId, fmt);
          showToast(`Reporte descargado: ${file}`);
        } catch (err) {
          showToast(err.message, true);
        } finally {
          btn.disabled = false;
        }
      });
    });

    // Client Read-Only Checklist Inspector
    container.querySelectorAll('[data-inspect-eval]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const evalId = btn.getAttribute('data-inspect-eval');
        const panel = container.querySelector('#client-checklist-inspector');
        if (!panel) return;
        panel.hidden = false;
        panel.innerHTML = `<p class="mono-kicker">CARGANDO CHECKLIST PUBLICADO (SOLO LECTURA)...</p>`;
        try {
          const det = await api.getEvaluacionDetalle(token, evalId);
          const itemsRes = await api.getNormaItems(det.evaluacion.normaId);
          const respByItem = new Map(
            (det.evaluacion.respuestas || []).map((r) => [r.itemId, r]),
          );

          panel.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; gap:10px;">
              <div>
                <span class="mono-kicker">VISTA DE CLIENTE · CHECKLIST DE SOLO LECTURA</span>
                <h3 style="margin:2px 0 0; font-size:18px;">
                  ${escapeHtml(det.evaluacion.normaCodigo)} — ${escapeHtml(det.evaluacion.normaTitulo)} (${det.metricas.porcentaje.toFixed(1)}%)
                </h3>
              </div>
              <button type="button" class="btn-inline" id="close-inspector">CERRAR ×</button>
            </div>
            <div class="data-table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>ÍTEM</th>
                    <th>APARTADO</th>
                    <th>REQUISITO VERIFICADO</th>
                    <th>VALOR</th>
                    <th>OBSERVACIÓN Y EVIDENCIAS</th>
                  </tr>
                </thead>
                <tbody>
                  ${(itemsRes.items || [])
                    .map((it) => {
                      const r = respByItem.get(it.id);
                      const val = r?.valor || 'SIN EVALUAR';
                      const cls =
                        val === 'C'
                          ? 'st-conforme'
                          : val === 'P'
                            ? 'st-progreso'
                            : val === 'NC'
                              ? 'st-inicio'
                              : 'st-neutro';
                      const evLinks = (r?.evidencias || [])
                        .map(
                          (ev) =>
                            `<a href="${safeHref(ev.ruta)}" target="_blank" rel="noopener noreferrer" class="evidencia-chip">${escapeHtml(ev.descripcion || 'Evidencia')} ↗</a>`,
                        )
                        .join(' ');
                      return `
                        <tr>
                          <td class="row-code">${escapeHtml(it.codigo)}</td>
                          <td class="mono-meta">${escapeHtml(it.apartadoCodigo)}</td>
                          <td>${escapeHtml(it.enunciado)}</td>
                          <td><span class="status-badge ${cls}">${escapeHtml(val)}</span></td>
                          <td>
                            ${escapeHtml(r?.observacion || '—')}
                            ${evLinks ? `<div style="margin-top:6px;">${evLinks}</div>` : ''}
                          </td>
                        </tr>
                      `;
                    })
                    .join('')}
                </tbody>
              </table>
            </div>
          `;
          panel.querySelector('#close-inspector')?.addEventListener('click', () => {
            panel.hidden = true;
          });
          panel.scrollIntoView({ behavior: 'smooth' });
        } catch (err) {
          panel.innerHTML = `<p class="form-error">${escapeHtml(err.message)}</p>`;
        }
      });
    });

    // Render Chart.js charts (incluye línea de tiempo y aportes por rol VSE)
    renderDashboardCharts(tablero, historial);
  } catch (err) {
    container.innerHTML = `
      <div class="loading-frame">
        <p class="mono-kicker">ERROR AL CARGAR EL TABLERO</p>
        <p class="preview-prose" style="margin:12px 0;">${escapeHtml(err.message)}</p>
        <button type="button" class="btn-secondary" id="m5-retry">REINTENTAR</button>
      </div>
    `;
    container.querySelector('#m5-retry')?.addEventListener('click', () => renderTablero(container, handlers));
  }
}

function renderEnunciadoClienteSection(organizacion, puedeEnviarSow) {
  const sow = organizacion?.enunciadoTrabajo || null;
  if (!sow && !puedeEnviarSow) return '';

  return `
    <section class="section-block sow-section" aria-label="Enunciado del Trabajo del Cliente">
      <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:12px;">
        <div>
          <span class="mono-kicker">ENUNCIADO DEL TRABAJO (SOW) · INICIO DEL PROYECTO</span>
          <h2 style="margin:2px 0 0; font-size:19px; letter-spacing:-0.02em;">
            ${sow ? escapeHtml(sow.titulo) : 'Entrega de Requisitos Iniciales del Cliente (CL)'}
          </h2>
        </div>
        ${
          puedeEnviarSow
            ? `<button type="button" id="btn-toggle-sow-form" class="${sow ? 'btn-secondary' : 'btn-primary'}" style="min-height:38px;">
                 ${sow ? 'ACTUALIZAR ENUNCIADO (SOW)' : 'ENVIAR ENUNCIADO DEL TRABAJO (SOW) →'}
               </button>`
            : ''
        }
      </div>

      ${
        sow
          ? `
            <div class="sow-card">
              <div class="sow-card-body">
                <p style="margin:0; font-size:14.5px; line-height:1.55; color:var(--theme-ink);">${escapeHtml(sow.descripcion)}</p>
                ${
                  sow.criteriosAceptacion
                    ? `<div style="margin-top:10px; padding-top:10px; border-top:1px dashed var(--theme-soft);">
                         <span class="mono-kicker">CRITERIOS DE ACEPTACIÓN DEL CLIENTE</span>
                         <p style="margin:4px 0 0; font-size:13.5px; color:var(--theme-body);">${escapeHtml(sow.criteriosAceptacion)}</p>
                       </div>`
                    : ''
                }
              </div>
              <div class="sow-card-meta">
                <span class="mono-meta">ENTREGADO POR: <strong>${escapeHtml(sow.enviadoPor)}</strong> · ${formatFecha(sow.fechaEnvio)}</span>
                ${
                  sow.archivoRuta
                    ? `<a href="${safeHref(sow.archivoRuta)}" target="_blank" rel="noopener noreferrer" class="evidencia-chip">
                         <span>[SOW ADJUNTO]</span> ${escapeHtml(sow.archivoNombre || 'Documento oficial SOW')} ↗
                       </a>`
                    : `<span class="mono-meta">SIN ARCHIVO ADJUNTO</span>`
                }
              </div>
            </div>
          `
          : `
            <p class="preview-prose" style="margin-top:8px;">
              Como Cliente (CL), registra aquí tu Enunciado del Trabajo (SOW) describiendo el alcance y criterios de
              aceptación de tu proyecto. El Gestor de Proyecto (GP) y el equipo técnico lo verán inmediatamente en su espacio de trabajo para iniciar el ciclo.
            </p>
          `
      }

      ${
        puedeEnviarSow
          ? `
            <div id="sow-form-wrap" class="sow-form-wrap" hidden>
              <form id="sow-client-form" class="admin-form">
                <div class="field">
                  <label class="mono-label" for="sow-titulo">TÍTULO DEL ENUNCIADO DEL TRABAJO (SOW) *</label>
                  <input id="sow-titulo" name="titulo" type="text" required minlength="3"
                    value="${escapeHtml(sow?.titulo || '')}"
                    placeholder="Ej. Sistema Web de Gestión de Cosechas e Inventario — Finca JIRAH" />
                </div>
                <div class="field">
                  <label class="mono-label" for="sow-desc">ALCANCE Y NECESIDADES DEL CLIENTE *</label>
                  <textarea id="sow-desc" name="descripcion" rows="3" required minlength="10"
                    placeholder="Describe qué necesita tu organización, módulos esperados, usuarios y restricciones clave...">${escapeHtml(sow?.descripcion || '')}</textarea>
                </div>
                <div class="field">
                  <label class="mono-label" for="sow-criterios">CRITERIOS DE ACEPTACIÓN Y PLAZOS</label>
                  <textarea id="sow-criterios" name="criterios_aceptacion" rows="2"
                    placeholder="Ej. Entrega con manual de usuario, reportes en Excel/CSV y pruebas verificadas...">${escapeHtml(sow?.criteriosAceptacion || '')}</textarea>
                </div>
                <div class="field">
                  <label class="mono-label" for="sow-archivo">DOCUMENTO DEL ENUNCIADO (PDF, DOCX, PNG — OPCIONAL, MÁX. 5 MB)</label>
                  <input id="sow-archivo" name="archivo_sow" type="file" class="ev-file-input"
                    accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp,.txt" />
                </div>
                <div id="sow-form-error" class="form-error" role="alert" hidden></div>
                <div style="display:flex; gap:10px; flex-wrap:wrap;">
                  <button type="submit" class="btn-primary">ENVIAR ENUNCIADO AL EQUIPO (GP) →</button>
                  <button type="button" id="btn-cancel-sow" class="btn-secondary">CANCELAR</button>
                </div>
              </form>
            </div>
          `
          : ''
      }
    </section>
  `;
}

function renderResumenRolesHtml(porRolVse) {
  if (!Array.isArray(porRolVse) || porRolVse.length === 0) return '';
  const nombresRol = new Map(ROLES_VSE.map((r) => [r.code, r.name]));

  return `
    <section class="section-block" aria-label="Resumen de aportes por rol VSE">
      <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:10px; margin-bottom:14px;">
        <div>
          <span class="mono-kicker">TRABAJO COLABORATIVO POR ROL ISO/IEC 29110</span>
          <h2 style="margin:2px 0 0; font-size:20px; letter-spacing:-0.02em;">Aportes del Equipo por Rol VSE</h2>
        </div>
        <span class="mono-meta">CADA INTEGRANTE APORTA SUS EVIDENCIAS EN EL CHECKLIST · GP/LT CONSOLIDA Y PUBLICA AL CLIENTE</span>
      </div>

      <div class="role-contrib-grid">
        ${porRolVse
          .map(
            (r) => `
              <div class="role-contrib-card">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                  <span class="row-code">${escapeHtml(r.rol)}</span>
                  <span class="status-badge ${estadoBadgeClass(r.estado)}">${escapeHtml(r.estado)}</span>
                </div>
                <div class="mono-meta" style="margin-top:2px;">${escapeHtml(nombresRol.get(r.rol) || r.rol)}</div>
                <div style="display:flex; align-items:baseline; justify-content:space-between; margin-top:8px;">
                  <strong style="font-size:22px; letter-spacing:-0.03em;">${r.porcentaje.toFixed(1)}%</strong>
                  <span class="mono-meta">${r.evaluados}/${r.totalItems} ítems</span>
                </div>
                <div class="role-progress-track" aria-hidden="true">
                  <div class="role-progress-fill" style="width:${Math.min(100, Math.max(0, r.porcentaje))}%;"></div>
                </div>
                <div class="mono-meta" style="margin-top:6px;">
                  C:${r.cumple} · P:${r.parcial} · NC:${r.noCumple} · Aportes: <strong>${r.aportesDirectos}</strong>
                </div>
              </div>
            `,
          )
          .join('')}
      </div>
    </section>
  `;
}

function renderDashboardCharts(tablero, historial = []) {
  if (typeof window.Chart === 'undefined') return;
  const pal = getChartPalette();
  const monoFont = { family: '"IBM Plex Mono", monospace', size: 10 };

  // 1. Por Norma
  const ctxNormas = document.getElementById('chart-normas');
  if (ctxNormas) {
    const labels = tablero.porNorma.map((n) => n.normaCodigo.replace('ISO/IEC ', ''));
    const values = tablero.porNorma.map((n) => n.metricas.porcentaje);
    activeCharts.push(
      new window.Chart(ctxNormas, {
        type: 'bar',
        data: {
          labels: labels.length ? labels : ['Sin datos'],
          datasets: [
            {
              label: 'Cumplimiento (%)',
              data: values.length ? values : [0],
              backgroundColor: values.map((v) =>
                v >= 80 ? pal.ok : v >= 40 ? pal.warn : pal.err,
              ),
              borderWidth: 0,
            },
          ],
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: {
              min: 0,
              max: 100,
              ticks: { color: pal.muted, font: monoFont },
              grid: { color: pal.grid },
            },
            y: {
              ticks: { color: pal.ink, font: monoFont },
              grid: { display: false },
            },
          },
        },
      }),
    );
  }

  // 2. Por Proceso (GP, IS, VER)
  const ctxProc = document.getElementById('chart-procesos');
  if (ctxProc) {
    const procMap = new Map();
    for (const n of tablero.porNorma) {
      for (const p of n.porProceso || []) {
        const prev = procMap.get(p.proceso) || { sum: 0, count: 0 };
        prev.sum += p.porcentaje;
        prev.count += 1;
        procMap.set(p.proceso, prev);
      }
    }
    const labels = Array.from(procMap.keys());
    const values = labels.map((k) => {
      const info = procMap.get(k);
      return Math.round((info.sum / info.count) * 10) / 10;
    });

    activeCharts.push(
      new window.Chart(ctxProc, {
        type: 'bar',
        data: {
          labels: labels.length ? labels : ['GP', 'IS'],
          datasets: [
            {
              label: 'Avance (%)',
              data: values.length ? values : [0, 0],
              backgroundColor: pal.ink,
              borderWidth: 0,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            y: {
              min: 0,
              max: 100,
              ticks: { color: pal.muted, font: monoFont },
              grid: { color: pal.grid },
            },
            x: {
              ticks: { color: pal.ink, font: monoFont },
              grid: { display: false },
            },
          },
        },
      }),
    );
  }

  // 3. Distribución C / P / NC / NA
  const ctxDist = document.getElementById('chart-distribucion');
  if (ctxDist) {
    const g = tablero.resumenGlobal;
    activeCharts.push(
      new window.Chart(ctxDist, {
        type: 'doughnut',
        data: {
          labels: ['Cumple (C)', 'Parcial (P)', 'No cumple (NC)', 'No aplica (NA)'],
          datasets: [
            {
              data: [g.cumple, g.parcial, g.noCumple, g.noAplica],
              backgroundColor: [pal.ok, pal.warn, pal.err, pal.na],
              borderWidth: 1,
              borderColor: state.theme === 'dark' ? '#000000' : '#f5f5f0',
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '62%',
          plugins: {
            legend: {
              position: 'bottom',
              labels: { color: pal.ink, font: monoFont, boxWidth: 10 },
            },
          },
        },
      }),
    );
  }

  // 4. Línea de Tiempo de evolución entre cortes (RF-14)
  const ctxTimeline = document.getElementById('chart-timeline');
  if (ctxTimeline) {
    const cronologico = [...historial].sort(
      (a, b) => new Date(a.fecha).getTime() - new Date(b.fecha).getTime(),
    );
    const labels = cronologico.map(
      (ev, idx) =>
        `Corte #${idx + 1} · ${formatFecha(ev.fecha)} (${ev.normaCodigo.replace('ISO/IEC ', '')})`,
    );
    const values = cronologico.map((ev) => ev.porcentaje);

    activeCharts.push(
      new window.Chart(ctxTimeline, {
        type: 'line',
        data: {
          labels: labels.length ? labels : ['Sin cortes'],
          datasets: [
            {
              label: 'Cumplimiento (%)',
              data: values.length ? values : [0],
              borderColor: pal.ok,
              backgroundColor:
                state.theme === 'dark'
                  ? 'rgba(52, 211, 153, 0.16)'
                  : 'rgba(29, 155, 73, 0.14)',
              borderWidth: 2,
              pointRadius: 4,
              pointBackgroundColor: pal.ink,
              pointBorderColor: pal.ok,
              fill: true,
              tension: 0.2,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
          },
          scales: {
            y: {
              min: 0,
              max: 100,
              ticks: { color: pal.muted, font: monoFont },
              grid: { color: pal.grid },
            },
            x: {
              ticks: { color: pal.ink, font: monoFont, maxRotation: 25 },
              grid: { display: false },
            },
          },
        },
      }),
    );
  }

  // 5. Cumplimiento y aportes por rol VSE (GP, LT, AN, DIS, PR, ET)
  const ctxRoles = document.getElementById('chart-roles-vse');
  if (ctxRoles) {
    const rolesData = Array.isArray(tablero.porRolVse) ? tablero.porRolVse : [];
    const labels = rolesData.map((r) => `${r.rol} (${r.aportesDirectos} ap.)`);
    const values = rolesData.map((r) => r.porcentaje);

    activeCharts.push(
      new window.Chart(ctxRoles, {
        type: 'bar',
        data: {
          labels: labels.length ? labels : ['GP', 'LT', 'AN', 'DIS', 'PR', 'ET'],
          datasets: [
            {
              label: 'Cumplimiento por rol (%)',
              data: values.length ? values : [0, 0, 0, 0, 0, 0],
              backgroundColor: values.map((v) =>
                v >= 80 ? pal.ok : v >= 40 ? pal.warn : pal.err,
              ),
              borderWidth: 0,
            },
          ],
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: {
              min: 0,
              max: 100,
              ticks: { color: pal.muted, font: monoFont },
              grid: { color: pal.grid },
            },
            y: {
              ticks: { color: pal.ink, font: monoFont },
              grid: { display: false },
            },
          },
        },
      }),
    );
  }
}
