// ============================================================================
// M1 + M2 PREVIEW + M3 QUICK ACCESS — BIBLIOTECA TIPO LIBRO (KAN-10)
// Estética Swiss-Grid Index + Blueprint Live Preview (billcreates.tech)
// ============================================================================

import { esCliente, getUsuario, state } from '../state.js';
import {
  escapeHtml,
  formatAccesoBadge,
  safeHref,
  TIPOS_DOCUMENTO,
} from '../utils.js';

let activeTypewriterRunId = 0;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runPreviewTypewriter(slotEl, norma) {
  if (!slotEl || !norma) return;
  const runId = ++activeTypewriterRunId;

  const tipoInfo = TIPOS_DOCUMENTO[norma.tipo] || { short: norma.tipo };
  const badge = formatAccesoBadge(norma);

  const targets = [
    {
      el: slotEl.querySelector('[data-tw="code"]'),
      text: `${norma.codigo} · ${tipoInfo.short}`,
      step: 1,
      delay: 14,
    },
    {
      el: slotEl.querySelector('[data-tw="title"]'),
      text: norma.titulo || '',
      step: 1,
      delay: 17,
    },
    {
      el: slotEl.querySelector('[data-tw="prose"]'),
      text: norma.introduccion || '',
      step: 2,
      delay: 14,
    },
    {
      el: slotEl.querySelector('[data-tw="edicion"]'),
      text: norma.edicion || '',
      step: 2,
      delay: 15,
    },
    {
      el: slotEl.querySelector('[data-tw="acceso"]'),
      text: norma.accesoDetalle || badge.text || '',
      step: 3,
      delay: 13,
    },
    {
      el: slotEl.querySelector('[data-tw="audiencia"]'),
      text: norma.audiencia || '',
      step: 3,
      delay: 13,
    },
  ];

  const cursor = document.createElement('span');
  cursor.className = 'typewriter-cursor';
  cursor.setAttribute('aria-hidden', 'true');

  for (const item of targets) {
    if (item.el) item.el.textContent = '';
  }

  for (const item of targets) {
    if (runId !== activeTypewriterRunId) return;
    if (!item.el) continue;

    const fullText = String(item.text);
    const textNode = document.createTextNode('');
    item.el.textContent = '';
    item.el.appendChild(textNode);
    item.el.appendChild(cursor);

    for (let i = 0; i < fullText.length; i += item.step) {
      if (runId !== activeTypewriterRunId) return;
      textNode.nodeValue = fullText.slice(0, i + item.step);
      await sleep(item.delay);
    }

    if (runId !== activeTypewriterRunId) return;
    textNode.nodeValue = fullText;
  }

  if (runId === activeTypewriterRunId && cursor.parentNode) {
    cursor.remove();
  }
}

function filtrarNormas() {
  return state.normas.filter((n) => {
    if (state.filtroFamiliaId && n.familiaId !== state.filtroFamiliaId) return false;
    if (state.filtroTipo && n.tipo !== state.filtroTipo) return false;
    if (state.busqueda.trim()) {
      const q = state.busqueda.trim().toLowerCase();
      const hay =
        `${n.codigo} ${n.titulo} ${n.edicion} ${n.proposito || ''} ${n.introduccion || ''} ${n.audiencia || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function contarPorTipo(normasBase) {
  const counts = {
    all: normasBase.length,
    vision_general: 0,
    perfiles: 0,
    evaluacion_certificacion: 0,
    guias: 0,
  };
  for (const n of normasBase) {
    if (counts[n.tipo] !== undefined) counts[n.tipo] += 1;
  }
  return counts;
}

export function renderBiblioteca(container, handlers) {
  const normasFamilia = state.filtroFamiliaId
    ? state.normas.filter((n) => n.familiaId === state.filtroFamiliaId)
    : state.normas;
  const counts = contarPorTipo(normasFamilia);
  const visibles = filtrarNormas();

  let previewNorma =
    visibles.find((n) => n.id === state.selectedNormaId) || visibles[0] || null;
  if (previewNorma) {
    state.selectedNormaId = previewNorma.id;
  }

  const usuario = getUsuario();
  const gratisCount = state.normas.filter((n) => n.tipoAcceso === 'gratuito').length;

  container.innerHTML = `
    <!-- ASYMMETRIC SWISS HERO -->
    <section class="hero-grid" aria-label="Encabezado de la biblioteca">
      <div class="hero-cell">
        <p class="mono-kicker">SISTEMA DE REFERENCIA Y VERIFICACIÓN · FAMILIA ISO/IEC 29110</p>
        <h1 class="hero-display">ISO-GUÍA 29110</h1>
        <div class="hero-subline">
          <span class="mono-meta">INGENIERÍA DE SOFTWARE Y SISTEMAS</span>
          <span class="mono-sep">·</span>
          <span class="mono-meta">ENTIDADES MUY PEQUEÑAS (VSE)</span>
        </div>
      </div>

      <div class="hero-cell">
        <p class="hero-lead">
          Biblioteca digital navegable, listas de verificación interactivas por rol VSE
          y tablero automatizado de cumplimiento normativo para entidades muy pequeñas.
        </p>
        <div class="hero-meta-strip">
          <span class="mono-meta">${state.familias.length || 1} FAMILIA${state.familias.length === 1 ? '' : 'S'}</span>
          <span class="mono-sep">·</span>
          <span class="mono-meta">${state.normas.length} PARTES OFICIALES</span>
          <span class="mono-sep">·</span>
          <span class="mono-meta">${gratisCount} DE ACCESO GRATUITO</span>
        </div>
      </div>

      <div class="hero-cell hero-role-box">
        <div>
          <p class="mono-kicker">SESIÓN ACTIVA</p>
          <p style="margin:6px 0 0; font-weight:600; font-size:15px;">
            ${usuario ? escapeHtml(usuario.nombre) : 'Visitante (Biblioteca pública)'}
          </p>
          <p class="mono-meta" style="margin:4px 0 0;">
            ${
              usuario
                ? `ROL: ${escapeHtml(usuario.rol.toUpperCase())}${usuario.rolVsePredeterminado ? ` · VSE ${escapeHtml(usuario.rolVsePredeterminado)}` : ''}`
                : 'Inicia sesión para evaluar normas o consultar el tablero.'
            }
          </p>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          ${
            usuario
              ? esCliente()
                ? `<button type="button" class="btn-primary" data-quick-nav="tablero">IR A MI TABLERO (CL) →</button>`
                : `<button type="button" class="btn-primary" data-quick-nav="evaluar">IR A CHECKLIST →</button>`
              : `<button type="button" class="btn-primary" id="hero-login-btn">INICIAR SESIÓN →</button>`
          }
          <button type="button" class="btn-secondary" data-quick-nav="mapa">MAPA FAMILIA</button>
        </div>
      </div>
    </section>

    <!-- FILTER BAR (50px — ALL + 4 DOCUMENT GROUPS + FAMILY + SEARCH) -->
    <section class="filter-bar" aria-label="Filtros y buscador de normas">
      <div class="filter-tabs" role="tablist" aria-label="Agrupación por tipo de documento">
        <button type="button" class="filter-btn ${state.filtroTipo === '' ? 'is-active' : ''}" data-filter-tipo="">
          ALL <sup class="filter-count">${counts.all}</sup>
        </button>
        <button type="button" class="filter-btn ${state.filtroTipo === 'vision_general' ? 'is-active' : ''}" data-filter-tipo="vision_general">
          VISIÓN GENERAL <sup class="filter-count">${counts.vision_general}</sup>
        </button>
        <button type="button" class="filter-btn ${state.filtroTipo === 'perfiles' ? 'is-active' : ''}" data-filter-tipo="perfiles">
          PERFILES <sup class="filter-count">${counts.perfiles}</sup>
        </button>
        <button type="button" class="filter-btn ${state.filtroTipo === 'evaluacion_certificacion' ? 'is-active' : ''}" data-filter-tipo="evaluacion_certificacion">
          EVALUACIÓN <sup class="filter-count">${counts.evaluacion_certificacion}</sup>
        </button>
        <button type="button" class="filter-btn ${state.filtroTipo === 'guias' ? 'is-active' : ''}" data-filter-tipo="guias">
          GUÍAS <sup class="filter-count">${counts.guias}</sup>
        </button>
      </div>

      <div class="filter-tools">
        <select id="select-familia" class="filter-select" aria-label="Filtrar por familia de normas">
          <option value="">TODAS LAS FAMILIAS (${state.familias.length || 1})</option>
          ${state.familias
            .map(
              (f) =>
                `<option value="${escapeHtml(f.id)}" ${state.filtroFamiliaId === f.id ? 'selected' : ''}>${escapeHtml(f.codigo)}</option>`,
            )
            .join('')}
        </select>

        <div class="search-box">
          <input
            id="biblioteca-search"
            type="search"
            class="search-input"
            placeholder="BUSCAR CÓDIGO, TÍTULO O PALABRA CLAVE..."
            value="${escapeHtml(state.busqueda)}"
            aria-label="Buscar normas por palabra clave"
          />
        </div>
      </div>
    </section>

    <!-- SPLIT INDEX TABLE + BLUEPRINT LIVE PREVIEW STAGE -->
    <section class="index-split" aria-label="Índice general de normas y vista previa">
      <div class="index-table-wrap">
        <div class="index-head" aria-hidden="true">
          <span>N.º</span>
          <span>CÓDIGO</span>
          <span>TÍTULO DE LA PARTE</span>
          <span class="hide-sm">EDICIÓN</span>
          <span class="hide-sm">ACCESO</span>
          <span></span>
        </div>

        <div id="index-rows-list" role="list">
          ${
            visibles.length === 0
              ? `<div style="padding:36px var(--gutter);">
                   <p class="mono-kicker">SIN RESULTADOS</p>
                   <p class="preview-prose" style="margin-top:8px;">No se encontraron normas que coincidan con "${escapeHtml(state.busqueda)}".</p>
                 </div>`
              : visibles
                  .map((n, idx) => {
                    const num = String(idx + 1).padStart(2, '0');
                    const badge = formatAccesoBadge(n);
                    const selected = previewNorma && n.id === previewNorma.id;
                    return `
                      <button
                        type="button"
                        class="index-row ${selected ? 'is-selected' : ''}"
                        data-norma-id="${escapeHtml(n.id)}"
                        role="listitem"
                      >
                        <span class="mono-meta">${num}</span>
                        <span class="row-code">${escapeHtml(n.codigo)}</span>
                        <span class="row-title">${escapeHtml(n.titulo)}</span>
                        <span class="mono-meta hide-sm">${escapeHtml(n.edicion)}</span>
                        <span class="hide-sm">
                          <span class="access-tag ${badge.isFree ? 'is-free' : 'is-paid'}">
                            ${badge.isFree ? 'GRATUITO' : 'CATÁLOGO ISO'}
                          </span>
                        </span>
                        <span class="row-arrow" aria-hidden="true">↗</span>
                      </button>
                    `;
                  })
                  .join('')
          }
        </div>
      </div>

      <!-- RIGHT BLUEPRINT LIVE PREVIEW -->
      <aside class="blueprint-stage" aria-label="Vista previa de la norma seleccionada">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <span class="mono-kicker">VISTA PREVIA DE LA NORMA</span>
          <span class="mono-meta">${visibles.length} / ${state.normas.length} VISIBLES</span>
        </div>

        <div id="blueprint-preview-slot">
          ${renderPreviewCard(previewNorma)}
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; border-top:1px solid var(--theme-soft); padding-top:12px;">
          <span class="mono-meta">CLIC EN UNA FILA PARA ABRIR FICHA COMPLETA</span>
          <span class="mono-meta">ACCESO DIRECTO AL CHECKLIST</span>
        </div>
      </aside>
    </section>
  `;

  // Wire filters
  container.querySelectorAll('[data-filter-tipo]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.filtroTipo = btn.getAttribute('data-filter-tipo') || '';
      renderBiblioteca(container, handlers);
    });
  });

  const famSelect = container.querySelector('#select-familia');
  if (famSelect) {
    famSelect.addEventListener('change', (e) => {
      state.filtroFamiliaId = e.target.value;
      renderBiblioteca(container, handlers);
    });
  }

  const searchInput = container.querySelector('#biblioteca-search');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      state.busqueda = e.target.value;
      const pos = e.target.selectionStart;
      renderBiblioteca(container, handlers);
      const re = container.querySelector('#biblioteca-search');
      if (re) {
        re.focus();
        if (typeof pos === 'number') re.setSelectionRange(pos, pos);
      }
    });
  }

  // Hero quick buttons
  const heroLogin = container.querySelector('#hero-login-btn');
  if (heroLogin) heroLogin.addEventListener('click', () => handlers.openAuthDrawer());
  container.querySelectorAll('[data-quick-nav]').forEach((b) => {
    b.addEventListener('click', () => handlers.navigate(b.getAttribute('data-quick-nav')));
  });

  // Row hover updates live preview smoothly; click opens full Ficha M2
  const previewSlot = container.querySelector('#blueprint-preview-slot');
  const wirePreviewButtons = () => {
    const openBtn = container.querySelector('#preview-open-ficha');
    if (openBtn) {
      openBtn.addEventListener('click', () => {
        if (state.selectedNormaId) handlers.openFicha(state.selectedNormaId);
      });
    }
    const evalBtn = container.querySelector('#preview-eval-norma');
    if (evalBtn) {
      evalBtn.addEventListener('click', () => {
        if (esCliente()) {
          handlers.navigate('tablero');
          return;
        }
        if (state.selectedNormaId) handlers.openEvaluacionConNorma(state.selectedNormaId);
      });
    }
  };
  wirePreviewButtons();
  if (previewNorma && previewSlot) {
    runPreviewTypewriter(previewSlot, previewNorma);
  }

  const activarPreviewNorma = (row, id, norma) => {
    if (!norma || state.selectedNormaId === id) return;
    state.selectedNormaId = id;
    container.querySelectorAll('.index-row.is-selected').forEach((r) => r.classList.remove('is-selected'));
    row.classList.add('is-selected');
    if (previewSlot) {
      previewSlot.innerHTML = renderPreviewCard(norma);
      wirePreviewButtons();
      runPreviewTypewriter(previewSlot, norma);
    }
  };

  container.querySelectorAll('.index-row').forEach((row) => {
    const id = row.getAttribute('data-norma-id');
    const norma = visibles.find((n) => n.id === id);

    row.addEventListener('mouseenter', () => activarPreviewNorma(row, id, norma));
    row.addEventListener('focus', () => activarPreviewNorma(row, id, norma));

    row.addEventListener('click', () => {
      if (id) handlers.openFicha(id);
    });
  });
}

function renderPreviewCard(norma) {
  if (!norma) {
    return `
      <div class="blueprint-frame">
        <span class="crosshair tl" aria-hidden="true">+</span>
        <span class="crosshair tr" aria-hidden="true">+</span>
        <span class="crosshair bl" aria-hidden="true">+</span>
        <span class="crosshair br" aria-hidden="true">+</span>
        <p class="mono-kicker">SELECCIONA UNA PARTE DEL ÍNDICE</p>
        <p class="preview-prose">Usa los filtros superiores o el buscador para explorar las 14 partes de ISO/IEC 29110.</p>
      </div>
    `;
  }

  const tipoInfo = TIPOS_DOCUMENTO[norma.tipo] || { short: norma.tipo };
  const badge = formatAccesoBadge(norma);

  return `
    <div class="blueprint-frame">
      <span class="crosshair tl" aria-hidden="true">+</span>
      <span class="crosshair tr" aria-hidden="true">+</span>
      <span class="crosshair bl" aria-hidden="true">+</span>
      <span class="crosshair br" aria-hidden="true">+</span>

      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
        <span class="preview-code" data-tw="code">${escapeHtml(norma.codigo)} · ${escapeHtml(tipoInfo.short)}</span>
        <span class="access-tag ${badge.isFree ? 'is-free' : 'is-paid'}">${escapeHtml(badge.text)}</span>
      </div>

      <h2 class="preview-title" data-tw="title">${escapeHtml(norma.titulo)}</h2>
      <p class="preview-prose" data-tw="prose">${escapeHtml(norma.introduccion)}</p>

      <div class="meta-kv-grid">
        <div class="meta-kv">
          <span class="mono-kicker">EDICIÓN VIGENTE</span>
          <span class="meta-kv-val" data-tw="edicion">${escapeHtml(norma.edicion)}</span>
        </div>
        <div class="meta-kv">
          <span class="mono-kicker">ACCESO DOCUMENTAL</span>
          <span class="meta-kv-val" data-tw="acceso">${escapeHtml(norma.accesoDetalle || badge.text)}</span>
        </div>
        <div class="meta-kv" style="grid-column:1 / -1;">
          <span class="mono-kicker">AUDIENCIA PRINCIPAL</span>
          <span class="meta-kv-val" data-tw="audiencia">${escapeHtml(norma.audiencia)}</span>
        </div>
      </div>

      <div class="preview-actions">
        <button type="button" id="preview-open-ficha" class="btn-primary">
          ABRIR FICHA →
        </button>
        <button type="button" id="preview-eval-norma" class="btn-secondary">
          ${esCliente() ? 'VER TABLERO →' : 'EVALUAR ↗'}
        </button>
      </div>

      <a
        href="${safeHref(norma.enlaceOficial)}"
        target="_blank"
        rel="noopener noreferrer"
        class="btn-inline"
        style="width:100%;"
      >
        DESCARGAR O CONSULTAR NORMA EN ISO.ORG ↗
      </a>
    </div>
  `;
}
