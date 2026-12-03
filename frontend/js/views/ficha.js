// ============================================================================
// M2 + M3 — FICHA EDITORIAL DE CADA NORMA Y ACCESO OFICIAL (KAN-10)
// Estética Editorial Case Study con Sticky TOC y paginación tipo libro
// ============================================================================

import { api } from '../api.js';
import { esCliente, state } from '../state.js';
import {
  escapeHtml,
  formatAccesoBadge,
  safeHref,
  TIPOS_DOCUMENTO,
} from '../utils.js';

export async function renderFicha(container, normaId, handlers) {
  container.innerHTML = `
    <div class="loading-frame">
      <p class="mono-kicker">CARGANDO FICHA TÉCNICA DE LA NORMA...</p>
    </div>
  `;

  try {
    const detalle = await api.getNormaDetalle(normaId);
    const { norma, totalItems, apartados } = detalle;
    state.selectedNormaId = norma.id;

    const currentIdx = state.normas.findIndex((n) => n.id === norma.id);
    const prevNorma = currentIdx > 0 ? state.normas[currentIdx - 1] : null;
    const nextNorma =
      currentIdx >= 0 && currentIdx < state.normas.length - 1
        ? state.normas[currentIdx + 1]
        : null;

    const tipoInfo = TIPOS_DOCUMENTO[norma.tipo] || { label: norma.tipo, short: norma.tipo };
    const badge = formatAccesoBadge(norma);

    container.innerHTML = `
      <!-- STICKY RECORD BAR -->
      <div class="record-bar">
        <div style="display:flex; align-items:center; gap:12px;">
          <button type="button" id="ficha-back-btn" class="btn-inline">← VOLVER AL ÍNDICE</button>
          <span class="mono-meta">${escapeHtml(norma.codigo)} · CAPÍTULO ${String(currentIdx + 1).padStart(2, '0')} / ${String(state.normas.length).padStart(2, '0')}</span>
        </div>
        <div style="display:flex; align-items:center; gap:8px;">
          <a
            href="${safeHref(norma.enlaceOficial)}"
            target="_blank"
            rel="noopener noreferrer"
            class="btn-inline"
          >
            CONSULTAR NORMA ↗
          </a>
          <button type="button" id="ficha-eval-top-btn" class="btn-primary" style="min-height:36px;">
            ${esCliente() ? 'VER TABLERO (M5) →' : 'EVALUAR NORMA (M4) →'}
          </button>
        </div>
      </div>

      <!-- EDITORIAL READING GRID (Sticky TOC + Detail Column) -->
      <div class="editorial-grid">
        <aside class="editorial-toc" aria-label="Índice de la ficha">
          <div class="toc-sticky">
            <p class="mono-kicker" style="margin-bottom:6px;">SECCIONES DE LA FICHA</p>
            <a class="toc-link" href="#sec-proposito">01 · PROPÓSITO Y AUDIENCIA</a>
            <a class="toc-link" href="#sec-intro">02 · INTRODUCCIÓN DEL EQUIPO</a>
            <a class="toc-link" href="#sec-contenido">03 · CONTENIDO PRINCIPAL</a>
            <a class="toc-link" href="#sec-vinculos">04 · PERFILES Y NORMAS VINCULADAS</a>
            <a class="toc-link" href="#sec-acceso">05 · ACCESO OFICIAL (M3)</a>
            <a class="toc-link" href="#sec-checklist">06 · LISTA DE VERIFICACIÓN (${totalItems})</a>
          </div>
        </aside>

        <article class="editorial-body">
          <header>
            <div style="display:flex; flex-wrap:wrap; align-items:center; gap:10px;">
              <span class="mono-kicker">${escapeHtml(norma.familiaNombre)} · ${escapeHtml(tipoInfo.short)}</span>
              <span class="access-tag ${badge.isFree ? 'is-free' : 'is-paid'}">${escapeHtml(badge.text)}</span>
            </div>
            <h1 class="editorial-h1">${escapeHtml(norma.codigo)}<br/>${escapeHtml(norma.titulo)}</h1>

            <div class="meta-kv-grid" style="margin-top:24px;">
              <div class="meta-kv">
                <span class="mono-kicker">CÓDIGO OFICIAL</span>
                <span class="meta-kv-val">${escapeHtml(norma.codigo)}</span>
              </div>
              <div class="meta-kv">
                <span class="mono-kicker">EDICIÓN VIGENTE VERIFICADA</span>
                <span class="meta-kv-val">${escapeHtml(norma.edicion)}</span>
              </div>
              <div class="meta-kv">
                <span class="mono-kicker">GRUPO DOCUMENTAL</span>
                <span class="meta-kv-val">${escapeHtml(tipoInfo.label)}</span>
              </div>
              <div class="meta-kv">
                <span class="mono-kicker">ÍTEMS DE VERIFICACIÓN</span>
                <span class="meta-kv-val">${totalItems} ítems en ${apartados.length} apartado(s)</span>
              </div>
            </div>
          </header>

          <section id="sec-proposito" class="editorial-section">
            <h2 class="editorial-h2">01 · PROPÓSITO Y AUDIENCIA</h2>
            <p class="editorial-text">${escapeHtml(norma.proposito || norma.introduccion)}</p>
            <div style="margin-top:14px; padding:12px 16px; border-left:2px solid var(--theme-line); background:var(--theme-raised);">
              <span class="mono-kicker">AUDIENCIA OBJETIVO</span>
              <p class="editorial-text" style="margin-top:4px;">${escapeHtml(norma.audiencia)}</p>
            </div>
          </section>

          <section id="sec-intro" class="editorial-section">
            <h2 class="editorial-h2">02 · INTRODUCCIÓN REDACTADA POR EL EQUIPO (RF-02)</h2>
            <p class="editorial-text">${escapeHtml(norma.introduccion)}</p>
            <p class="mono-meta" style="margin-top:12px;">
              FUENTE CONSULTADA: ${escapeHtml(norma.fuentesConsultadas || 'Catálogo oficial ISO/IEC 29110')}
            </p>
          </section>

          <section id="sec-contenido" class="editorial-section">
            <h2 class="editorial-h2">03 · CONTENIDO PRINCIPAL</h2>
            <p class="editorial-text">${escapeHtml(norma.contenidoPrincipal || norma.proposito || 'Consultar el documento oficial para el desglose completo.')}</p>
          </section>

          <section id="sec-vinculos" class="editorial-section">
            <h2 class="editorial-h2">04 · PERFILES RELACIONADOS Y NORMAS VINCULADAS</h2>
            <div class="meta-kv-grid">
              <div class="meta-kv">
                <span class="mono-kicker">PERFILES RELACIONADOS</span>
                <span class="meta-kv-val">${escapeHtml(norma.perfilesRelacionados || 'Familia ISO/IEC 29110')}</span>
              </div>
              <div class="meta-kv">
                <span class="mono-kicker">NORMAS VINCULADAS</span>
                <span class="meta-kv-val">${escapeHtml(norma.normasVinculadas || 'ISO/IEC 29110-1-1')}</span>
              </div>
            </div>
          </section>

          <!-- M3: ACCESO AL DOCUMENTO OFICIAL -->
          <section id="sec-acceso" class="editorial-section">
            <h2 class="editorial-h2">05 · ACCESO AL DOCUMENTO OFICIAL (M3 · RF-04)</h2>
            <div class="m3-access-panel">
              <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:10px;">
                <div>
                  <span class="mono-kicker">TIPO DE ACCESO VERIFICADO</span>
                  <p style="margin:4px 0 0; font-weight:600; font-size:15px;">
                    ${escapeHtml(norma.accesoDetalle || badge.text)}
                  </p>
                </div>
                <span class="access-tag ${badge.isFree ? 'is-free' : 'is-paid'}">${escapeHtml(badge.text)}</span>
              </div>

              <div class="m3-actions">
                <a
                  href="${safeHref(norma.enlaceOficial)}"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="btn-primary"
                >
                  DESCARGAR O CONSULTAR NORMA ↗
                </a>
                ${
                  norma.enlaceEnmienda
                    ? `<a
                        href="${safeHref(norma.enlaceEnmienda)}"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="btn-secondary"
                      >
                        VER ENMIENDA OFICIAL (AMD) ↗
                      </a>`
                    : ''
                }
              </div>

              <p class="copyright-note">
                DERECHOS DE AUTOR ISO/IEC (§ 4.7): Este sistema no almacena ni redistribuye copias de documentos protegidos por derechos de autor.
                Los documentos gratuitos enlazan directamente a ISO Publicly Available Standards; las normas de pago dirigen a su ficha oficial en el catálogo de ISO.
              </p>
            </div>
          </section>

          <!-- PREVIEW DEL CHECKLIST DE ESTA NORMA -->
          <section id="sec-checklist" class="editorial-section">
            <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:12px; margin-bottom:14px;">
              <h2 class="editorial-h2" style="margin:0;">06 · ESTRUCTURA DE LA LISTA DE VERIFICACIÓN (${totalItems} ÍTEMS)</h2>
              <button type="button" id="ficha-eval-bottom-btn" class="btn-primary">
                ${esCliente() ? 'VER TABLERO PUBLICADO (M5) →' : 'EVALUAR ESTA NORMA AHORA →'}
              </button>
            </div>

            <div class="data-table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>APARTADO</th>
                    <th>PROCESO</th>
                    <th>NOMBRE DEL APARTADO</th>
                    <th>ÍTEMS</th>
                  </tr>
                </thead>
                <tbody>
                  ${apartados
                    .map(
                      (ap) => `
                        <tr>
                          <td class="row-code">${escapeHtml(ap.codigo)}</td>
                          <td class="mono-meta">${escapeHtml(ap.proceso)}</td>
                          <td>${escapeHtml(ap.nombre)}</td>
                          <td class="mono-meta">${ap.items.length}</td>
                        </tr>
                      `,
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          </section>
        </article>
      </div>

      <!-- BOOK-STYLE CHAPTER PAGER (M1) -->
      <nav class="chapter-pager" aria-label="Navegación entre capítulos de la biblioteca">
        <button type="button" class="pager-btn" id="pager-prev" ${prevNorma ? '' : 'disabled'}>
          <span class="mono-kicker">← CAPÍTULO ANTERIOR</span>
          <strong>${prevNorma ? `${escapeHtml(prevNorma.codigo)} · ${escapeHtml(prevNorma.titulo)}` : 'Inicio de la biblioteca'}</strong>
        </button>
        <button type="button" class="pager-btn" id="pager-next" ${nextNorma ? '' : 'disabled'}>
          <span class="mono-kicker">SIGUIENTE CAPÍTULO →</span>
          <strong>${nextNorma ? `${escapeHtml(nextNorma.codigo)} · ${escapeHtml(nextNorma.titulo)}` : 'Fin de la biblioteca'}</strong>
        </button>
      </nav>
    `;

    container.querySelector('#ficha-back-btn')?.addEventListener('click', () => {
      handlers.navigate('biblioteca');
    });
    container.querySelector('#ficha-eval-top-btn')?.addEventListener('click', () => {
      if (esCliente()) handlers.navigate('tablero');
      else handlers.openEvaluacionConNorma(norma.id);
    });
    container.querySelector('#ficha-eval-bottom-btn')?.addEventListener('click', () => {
      if (esCliente()) handlers.navigate('tablero');
      else handlers.openEvaluacionConNorma(norma.id);
    });
    if (prevNorma) {
      container.querySelector('#pager-prev')?.addEventListener('click', () => {
        handlers.openFicha(prevNorma.id);
      });
    }
    if (nextNorma) {
      container.querySelector('#pager-next')?.addEventListener('click', () => {
        handlers.openFicha(nextNorma.id);
      });
    }
  } catch (err) {
    container.innerHTML = `
      <div class="loading-frame">
        <p class="mono-kicker">ERROR AL CARGAR FICHA</p>
        <p class="preview-prose" style="margin:12px 0;">${escapeHtml(err.message)}</p>
        <button type="button" class="btn-secondary" id="ficha-err-back">← VOLVER A LA BIBLIOTECA</button>
      </div>
    `;
    container.querySelector('#ficha-err-back')?.addEventListener('click', () => {
      handlers.navigate('biblioteca');
    });
  }
}
