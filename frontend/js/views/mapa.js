// ============================================================================
// M1 (RF-03) — MAPA GRÁFICO INTERACTIVO DE LA FAMILIA ISO/IEC 29110
// ============================================================================

import { state } from '../state.js';
import { escapeHtml, formatAccesoBadge, TIPOS_DOCUMENTO } from '../utils.js';

const LAYER_ORDER = [
  {
    key: 'vision_general',
    num: 'CAPA 01',
    audience: 'PARA TODOS LOS INTERESADOS',
  },
  {
    key: 'perfiles',
    num: 'CAPA 02',
    audience: 'ESPECIFICACIONES NORMATIVAS · «QUÉ HACER»',
  },
  {
    key: 'evaluacion_certificacion',
    num: 'CAPA 03',
    audience: 'EVALUADORES, AUDITORES Y ORGANISMOS CERTIFICADORES',
  },
  {
    key: 'guias',
    num: 'CAPA 04',
    audience: 'GUÍAS DE GESTIÓN E INGENIERÍA · «CÓMO HACERLO»',
  },
];

export function renderMapa(container, handlers) {
  const porTipo = {
    vision_general: [],
    perfiles: [],
    evaluacion_certificacion: [],
    guias: [],
  };

  for (const n of state.normas) {
    if (porTipo[n.tipo]) porTipo[n.tipo].push(n);
    else porTipo.guias.push(n);
  }

  container.innerHTML = `
    <section class="record-bar">
      <div>
        <span class="mono-kicker">FIG. 02 · ARQUITECTURA DOCUMENTAL POR AUDIENCIA (RF-03)</span>
      </div>
      <div style="display:flex; gap:10px; align-items:center;">
        <span class="mono-meta">HAZ CLIC EN CUALQUIER NODO PARA ABRIR SU FICHA (M2)</span>
        <button type="button" class="btn-inline" id="mapa-to-index">VER ÍNDICE LINEAL →</button>
      </div>
    </section>

    <section class="map-canvas" aria-label="Mapa interactivo de la familia ISO/IEC 29110">
      <div class="blueprint-frame">
        <span class="crosshair tl" aria-hidden="true">+</span>
        <span class="crosshair tr" aria-hidden="true">+</span>
        <span class="crosshair bl" aria-hidden="true">+</span>
        <span class="crosshair br" aria-hidden="true">+</span>

        <p class="mono-kicker">ESTRUCTURA DE LA SERIE · ISO/IEC 29110-1-1:2024</p>
        <h1 style="margin:4px 0 0; font-size:clamp(26px, 3.2vw, 44px); letter-spacing:-0.035em; text-transform:uppercase;">
          MAPA INTERACTIVO DE LA FAMILIA ISO/IEC 29110
        </h1>
        <p class="preview-prose">
          A diferencia de normas extensas como ISO/IEC/IEEE 12207, ISO/IEC 29110 organiza sus ${state.normas.length} partes
          en cuatro capas según la audiencia. Selecciona cualquier norma para consultar su ficha técnica, su enlace oficial
          o iniciar su lista de verificación.
        </p>
      </div>

      ${LAYER_ORDER.map((layer) => {
        const info = TIPOS_DOCUMENTO[layer.key];
        const nodes = porTipo[layer.key] || [];
        return `
          <div class="map-layer">
            <div class="map-layer-head">
              <div>
                <span class="mono-kicker">${layer.num} · ${layer.audience}</span>
                <h2 class="map-layer-title">${escapeHtml(info.label)}</h2>
              </div>
              <span class="mono-meta">${nodes.length} PARTE${nodes.length === 1 ? '' : 'S'}</span>
            </div>
            <div class="map-nodes">
              ${nodes
                .map((n) => {
                  const badge = formatAccesoBadge(n);
                  return `
                    <button
                      type="button"
                      class="map-node"
                      data-map-norma="${escapeHtml(n.id)}"
                    >
                      <div style="display:flex; justify-content:space-between; align-items:center; width:100%;">
                        <span class="row-code">${escapeHtml(n.codigo)}</span>
                        <span class="mono-meta">${escapeHtml(n.edicion)} ↗</span>
                      </div>
                      <strong style="font-size:15px; line-height:1.25;">${escapeHtml(n.titulo)}</strong>
                      <span class="mono-meta" style="text-transform:none; letter-spacing:0; line-height:1.4;">
                        ${escapeHtml((n.proposito || n.introduccion || '').slice(0, 110))}${(n.proposito || n.introduccion || '').length > 110 ? '…' : ''}
                      </span>
                      <span class="access-tag ${badge.isFree ? 'is-free' : 'is-paid'}" style="margin-top:auto;">
                        ${badge.isFree ? 'GRATUITO · ISO PAS' : 'CATÁLOGO ISO'}
                      </span>
                    </button>
                  `;
                })
                .join('')}
            </div>
          </div>
        `;
      }).join('')}
    </section>
  `;

  container.querySelector('#mapa-to-index')?.addEventListener('click', () => {
    handlers.navigate('biblioteca');
  });

  container.querySelectorAll('[data-map-norma]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-map-norma');
      if (id) handlers.openFicha(id);
    });
  });
}
