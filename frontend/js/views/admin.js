// ============================================================================
// M7 — ADMINISTRACIÓN DE CATÁLOGO, EXTENSIBILIDAD (§ 4.1) Y USUARIOS (RF-15)
// ============================================================================

import { api } from '../api.js';
import { getToken, getUsuario, state } from '../state.js';
import {
  escapeHtml,
  ROLES_VSE,
  showToast,
  TIPOS_DOCUMENTO,
} from '../utils.js';

const adminState = {
  subTab: 'familias', // 'familias' | 'normas' | 'items' | 'usuarios'
  editingFamilia: null,
  filtroNormaFamiliaId: '',
  editingNorma: null,
  selectedNormaForItems: '',
  apartadosActuales: [],
  itemsActuales: [],
  editingApartado: null,
  editingItem: null,
  usuarios: [],
  organizaciones: [],
  editingUsuario: null,
};

export async function renderAdmin(container, handlers) {
  const token = getToken();
  const usuario = getUsuario();

  if (!token || !usuario || usuario.rol !== 'administrador') {
    container.innerHTML = `
      <section class="blueprint-stage" style="flex:1; justify-content:center; align-items:center;">
        <div class="blueprint-frame" style="max-width:580px; width:100%;">
          <span class="crosshair tl" aria-hidden="true">+</span>
          <span class="crosshair tr" aria-hidden="true">+</span>
          <span class="crosshair bl" aria-hidden="true">+</span>
          <span class="crosshair br" aria-hidden="true">+</span>
          <p class="mono-kicker">M7 · ADMINISTRACIÓN Y SEGURIDAD POR ROL (RF-15 / RNF-03)</p>
          <h1 style="margin:4px 0 0; font-size:28px; letter-spacing:-0.03em; text-transform:uppercase;">
            ACCESO EXCLUSIVO PARA ADMINISTRADOR
          </h1>
          <p class="preview-prose">
            Solo las cuentas con rol <strong>ADMINISTRADOR</strong> pueden registrar o editar familias de normas,
            fichas, apartados, listas de verificación y permisos de usuarios.
          </p>
          <div style="display:flex; gap:10px; flex-wrap:wrap;">
            <button type="button" class="btn-primary" id="m7-open-login">CAMBIAR DE CUENTA →</button>
            <button type="button" class="btn-secondary" id="m7-back-bib">← VOLVER A BIBLIOTECA</button>
          </div>
        </div>
      </section>
    `;
    container
      .querySelector('#m7-open-login')
      ?.addEventListener('click', () => handlers.openAuthDrawer());
    container
      .querySelector('#m7-back-bib')
      ?.addEventListener('click', () => handlers.navigate('biblioteca'));
    return;
  }

  if (!adminState.selectedNormaForItems && state.normas.length > 0) {
    adminState.selectedNormaForItems = state.normas[0].id;
  }

  try {
    if (adminState.subTab === 'items' && adminState.selectedNormaForItems) {
      const [apRes, itRes] = await Promise.all([
        api.adminGetApartados(token, adminState.selectedNormaForItems),
        api.getNormaItems(adminState.selectedNormaForItems),
      ]);
      adminState.apartadosActuales = apRes.apartados || [];
      adminState.itemsActuales = itRes.items || [];
    } else if (adminState.subTab === 'usuarios') {
      const [usrRes, orgRes] = await Promise.all([
        api.adminGetUsuarios(token),
        api.getOrganizaciones(token),
      ]);
      adminState.usuarios = usrRes.usuarios || [];
      adminState.organizaciones = orgRes.organizaciones || [];
    } else if (adminState.usuarios.length === 0) {
      try {
        const usrRes = await api.adminGetUsuarios(token);
        adminState.usuarios = usrRes.usuarios || [];
      } catch {
        // continuar con métricas de catálogo
      }
    }
  } catch (err) {
    showToast(err.message, true);
  }

  container.innerHTML = `
    <div class="dashboard-wrap">
      <!-- ENCABEZADO M7 -->
      <section class="workspace-bar">
        <div class="workspace-cell">
          <span class="mono-kicker">MÓDULO M7 · RF-15 · EXTENSIBILIDAD § 4.1</span>
          <strong style="font-size:20px; letter-spacing:-0.03em;">CONSOLA DE ADMINISTRACIÓN</strong>
          <span class="mono-meta">GESTIÓN DE FAMILIAS, NORMAS, CHECKLISTS Y CONTROL DE ACCESO POR ROL</span>
        </div>
        <div class="workspace-cell">
          <span class="mono-kicker">CATÁLOGO ACTIVO</span>
          <strong style="font-size:16px; margin-top:4px;">
            ${state.familias.length} FAMILIAS · ${state.normas.length} NORMAS
          </strong>
          <span class="mono-meta">SIN MODIFICAR CÓDIGO FUENTE</span>
        </div>
        <div class="workspace-cell">
          <span class="mono-kicker">USUARIOS Y SESIÓN</span>
          <strong style="font-size:16px; margin-top:4px;">
            ${adminState.usuarios.length || '—'} CUENTAS REGISTRADAS
          </strong>
          <span class="mono-meta">ADMIN ACTIVO: ${escapeHtml(usuario.correo.toUpperCase())}</span>
        </div>
      </section>

      <!-- SUB-NAVEGACIÓN M7 -->
      <nav class="admin-tabs" aria-label="Secciones de administración M7">
        <button type="button" class="admin-tab-btn ${adminState.subTab === 'familias' ? 'is-active' : ''}" data-admin-tab="familias">
          01 · FAMILIAS (§ 4.1 EXTENSIBILIDAD)
        </button>
        <button type="button" class="admin-tab-btn ${adminState.subTab === 'normas' ? 'is-active' : ''}" data-admin-tab="normas">
          02 · NORMAS Y FICHAS (M2/M3)
        </button>
        <button type="button" class="admin-tab-btn ${adminState.subTab === 'items' ? 'is-active' : ''}" data-admin-tab="items">
          03 · APARTADOS E ÍTEMS (M4)
        </button>
        <button type="button" class="admin-tab-btn ${adminState.subTab === 'usuarios' ? 'is-active' : ''}" data-admin-tab="usuarios">
          04 · USUARIOS Y ROLES (RF-15)
        </button>
      </nav>

      <div id="admin-subview"></div>
    </div>
  `;

  container.querySelectorAll('[data-admin-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      adminState.subTab = btn.getAttribute('data-admin-tab');
      renderAdmin(container, handlers);
    });
  });

  const subview = container.querySelector('#admin-subview');
  if (adminState.subTab === 'familias') {
    renderTabFamilias(subview, container, handlers);
  } else if (adminState.subTab === 'normas') {
    renderTabNormas(subview, container, handlers);
  } else if (adminState.subTab === 'items') {
    renderTabItems(subview, container, handlers);
  } else {
    renderTabUsuarios(subview, container, handlers);
  }
}

// ============================================================================
// SUB-TAB 1: FAMILIAS DE NORMAS (EXTENSIBILIDAD § 4.1)
// ============================================================================
function renderTabFamilias(subview, rootContainer, handlers) {
  const token = getToken();
  const ed = adminState.editingFamilia;

  const rows = state.familias
    .map((f) => {
      const numNormas = state.normas.filter((n) => n.familiaId === f.id).length;
      return `
        <tr>
          <td><strong>${escapeHtml(f.codigo)}</strong></td>
          <td>${escapeHtml(f.nombre)}</td>
          <td>${escapeHtml(f.descripcion || '—')}</td>
          <td style="font-family:var(--font-mono);">${numNormas}</td>
          <td style="white-space:nowrap;">
            <button type="button" class="btn-inline" data-edit-fam="${escapeHtml(f.id)}">EDITAR</button>
            <button type="button" class="btn-inline btn-danger-inline" data-del-fam="${escapeHtml(f.id)}">ELIMINAR</button>
          </td>
        </tr>
      `;
    })
    .join('');

  subview.innerHTML = `
    <section class="admin-split">
      <div class="admin-pane">
        <div>
          <p class="mono-kicker">FAMILIAS REGISTRADAS EN EL SISTEMA</p>
          <h2 style="margin:4px 0 0; font-size:22px; letter-spacing:-0.03em;">CATÁLOGO MULTI-ESTÁNDAR</h2>
          <p class="mono-meta" style="text-transform:none; margin-top:4px;">
            Al registrar una nueva familia (ej. ISO/IEC 25010 o ISO 9001), queda disponible inmediatamente en la Biblioteca M1 sin recompilar el sistema (§ 4.1).
          </p>
        </div>

        <div class="data-table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>CÓDIGO</th>
                <th>NOMBRE</th>
                <th>DESCRIPCIÓN</th>
                <th>NORMAS</th>
                <th>ACCIONES</th>
              </tr>
            </thead>
            <tbody>
              ${rows || '<tr><td colspan="5">Sin familias registradas.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>

      <div class="admin-pane">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
          <div>
            <p class="mono-kicker">${ed ? 'MODO EDICIÓN' : 'ALTA DE NUEVA FAMILIA'}</p>
            <h3 style="margin:4px 0 0; font-size:18px;">
              ${ed ? `EDITAR: ${escapeHtml(ed.codigo)}` : 'REGISTRAR FAMILIA'}
            </h3>
          </div>
          ${
            !ed
              ? `<button type="button" class="btn-inline" id="btn-preset-25010">CARGAR EJEMPLO ISO/IEC 25010</button>`
              : `<button type="button" class="btn-inline" id="btn-cancel-fam">NUEVA FAMILIA</button>`
          }
        </div>

        <form id="admin-fam-form" class="admin-form">
          <div class="field">
            <label class="mono-label" for="fam-codigo">CÓDIGO DE LA FAMILIA *</label>
            <input id="fam-codigo" name="codigo" type="text" required minlength="2" value="${escapeHtml(ed?.codigo || '')}" placeholder="Ej. ISO/IEC 25010 o ISO 9001" />
          </div>
          <div class="field">
            <label class="mono-label" for="fam-nombre">NOMBRE OFICIAL *</label>
            <input id="fam-nombre" name="nombre" type="text" required minlength="3" value="${escapeHtml(ed?.nombre || '')}" placeholder="Ej. SQuaRE — Modelos de calidad de sistemas y software" />
          </div>
          <div class="field">
            <label class="mono-label" for="fam-desc">DESCRIPCIÓN Y ALCANCE</label>
            <textarea id="fam-desc" name="descripcion" rows="3" placeholder="Propósito general de la familia normativa...">${escapeHtml(ed?.descripcion || '')}</textarea>
          </div>
          <button type="submit" class="btn-primary">
            ${ed ? 'GUARDAR CAMBIOS EN FAMILIA →' : 'REGISTRAR FAMILIA →'}
          </button>
        </form>
      </div>
    </section>
  `;

  subview.querySelector('#btn-preset-25010')?.addEventListener('click', () => {
    subview.querySelector('#fam-codigo').value = 'ISO/IEC 25010';
    subview.querySelector('#fam-nombre').value =
      'SQuaRE — Modelos de calidad de sistemas y software';
    subview.querySelector('#fam-desc').value =
      'Familia estándar para evaluar la calidad del producto de software (9 características) y calidad en uso.';
  });

  subview.querySelector('#btn-cancel-fam')?.addEventListener('click', () => {
    adminState.editingFamilia = null;
    renderAdmin(rootContainer, handlers);
  });

  subview.querySelectorAll('[data-edit-fam]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-edit-fam');
      adminState.editingFamilia = state.familias.find((f) => f.id === id) || null;
      renderAdmin(rootContainer, handlers);
    });
  });

  subview.querySelectorAll('[data-del-fam]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-del-fam');
      const fam = state.familias.find((f) => f.id === id);
      if (!window.confirm(`¿Eliminar la familia "${fam?.codigo || id}"?`)) return;
      try {
        await api.adminEliminarFamilia(token, id);
        if (adminState.editingFamilia?.id === id) adminState.editingFamilia = null;
        await handlers.refreshCatalogo();
        showToast('Familia eliminada correctamente.');
        renderAdmin(rootContainer, handlers);
      } catch (err) {
        showToast(err.message, true);
      }
    });
  });

  subview.querySelector('#admin-fam-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const payload = {
      codigo: form.codigo.value.trim(),
      nombre: form.nombre.value.trim(),
      descripcion: form.descripcion.value.trim(),
    };
    try {
      if (ed) {
        await api.adminActualizarFamilia(token, ed.id, payload);
        showToast(`Familia "${payload.codigo}" actualizada.`);
      } else {
        await api.adminCrearFamilia(token, payload);
        showToast(`Familia "${payload.codigo}" creada.`);
      }
      adminState.editingFamilia = null;
      await handlers.refreshCatalogo();
      renderAdmin(rootContainer, handlers);
    } catch (err) {
      showToast(err.message, true);
    }
  });
}

// ============================================================================
// SUB-TAB 2: NORMAS Y FICHAS (M2 / M3)
// ============================================================================
function renderTabNormas(subview, rootContainer, handlers) {
  const token = getToken();
  const ed = adminState.editingNorma;

  const normasFiltradas = state.normas.filter((n) =>
    adminState.filtroNormaFamiliaId
      ? n.familiaId === adminState.filtroNormaFamiliaId
      : true,
  );

  const rows = normasFiltradas
    .map(
      (n) => `
        <tr>
          <td style="font-family:var(--font-mono); white-space:nowrap;"><strong>${escapeHtml(n.codigo)}</strong></td>
          <td>${escapeHtml(n.titulo)}</td>
          <td style="font-family:var(--font-mono);">${escapeHtml(n.edicion)}</td>
          <td>${escapeHtml(TIPOS_DOCUMENTO[n.tipo]?.short || n.tipo)}</td>
          <td style="white-space:nowrap;">
            <button type="button" class="btn-inline" data-open-norma="${escapeHtml(n.id)}">FICHA</button>
            <button type="button" class="btn-inline" data-edit-norma="${escapeHtml(n.id)}">EDITAR</button>
            <button type="button" class="btn-inline btn-danger-inline" data-del-norma="${escapeHtml(n.id)}">ELIMINAR</button>
          </td>
        </tr>
      `,
    )
    .join('');

  subview.innerHTML = `
    <section class="admin-split">
      <div class="admin-pane">
        <div style="display:flex; justify-content:space-between; align-items:flex-end; gap:12px; flex-wrap:wrap;">
          <div>
            <p class="mono-kicker">PARTES Y FICHAS NORMATIVAS</p>
            <h2 style="margin:4px 0 0; font-size:22px;">NORMAS REGISTRADAS (${normasFiltradas.length})</h2>
          </div>
          <div class="field" style="min-width:220px;">
            <label class="mono-label" for="adm-norma-fam-filter">FILTRAR POR FAMILIA</label>
            <select id="adm-norma-fam-filter">
              <option value="">Todas las familias</option>
              ${state.familias
                .map(
                  (f) =>
                    `<option value="${escapeHtml(f.id)}" ${f.id === adminState.filtroNormaFamiliaId ? 'selected' : ''}>${escapeHtml(f.codigo)}</option>`,
                )
                .join('')}
            </select>
          </div>
        </div>

        <div class="data-table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>CÓDIGO</th>
                <th>TÍTULO</th>
                <th>EDICIÓN</th>
                <th>GRUPO</th>
                <th>ACCIONES</th>
              </tr>
            </thead>
            <tbody>
              ${rows || '<tr><td colspan="5">No hay normas para la familia seleccionada.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>

      <div class="admin-pane">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <div>
            <p class="mono-kicker">${ed ? 'EDICIÓN DE FICHA M2/M3' : 'NUEVA NORMA'}</p>
            <h3 style="margin:4px 0 0; font-size:18px;">
              ${ed ? `EDITAR ${escapeHtml(ed.codigo)}` : 'REGISTRAR NORMA / PARTE'}
            </h3>
          </div>
          ${ed ? '<button type="button" class="btn-inline" id="btn-cancel-norma">LIMPIAR</button>' : ''}
        </div>

        <form id="admin-norma-form" class="admin-form">
          <div class="field-row">
            <div class="field">
              <label class="mono-label" for="n-familia">FAMILIA *</label>
              <select id="n-familia" name="familia_id" required>
                ${state.familias
                  .map(
                    (f) =>
                      `<option value="${escapeHtml(f.id)}" ${(ed?.familiaId || adminState.filtroNormaFamiliaId) === f.id ? 'selected' : ''}>${escapeHtml(f.codigo)}</option>`,
                  )
                  .join('')}
              </select>
            </div>
            <div class="field">
              <label class="mono-label" for="n-codigo">CÓDIGO *</label>
              <input id="n-codigo" name="codigo" type="text" required value="${escapeHtml(ed?.codigo || '')}" placeholder="Ej. ISO/IEC 25010:2023" />
            </div>
          </div>

          <div class="field">
            <label class="mono-label" for="n-titulo">TÍTULO *</label>
            <input id="n-titulo" name="titulo" type="text" required value="${escapeHtml(ed?.titulo || '')}" placeholder="Título oficial resumido" />
          </div>

          <div class="field-row">
            <div class="field">
              <label class="mono-label" for="n-edicion">EDICIÓN VIGENTE *</label>
              <input id="n-edicion" name="edicion" type="text" required value="${escapeHtml(ed?.edicion || '2024')}" />
            </div>
            <div class="field">
              <label class="mono-label" for="n-orden">ORDEN *</label>
              <input id="n-orden" name="orden" type="number" min="1" required value="${escapeHtml(ed?.orden ?? state.normas.length + 1)}" />
            </div>
          </div>

          <div class="field-row">
            <div class="field">
              <label class="mono-label" for="n-tipo">TIPO DE DOCUMENTO (RF-01) *</label>
              <select id="n-tipo" name="tipo" required>
                <option value="vision_general" ${ed?.tipo === 'vision_general' ? 'selected' : ''}>Visión general</option>
                <option value="perfiles" ${ed?.tipo === 'perfiles' ? 'selected' : ''}>Perfiles («qué hacer»)</option>
                <option value="evaluacion_certificacion" ${ed?.tipo === 'evaluacion_certificacion' ? 'selected' : ''}>Evaluación y certificación</option>
                <option value="guias" ${!ed || ed?.tipo === 'guias' ? 'selected' : ''}>Guías («cómo hacerlo»)</option>
              </select>
            </div>
            <div class="field">
              <label class="mono-label" for="n-acceso">TIPO DE ACCESO (§ 4.7) *</label>
              <select id="n-acceso" name="tipo_acceso" required>
                <option value="gratuito" ${ed?.tipoAcceso === 'gratuito' ? 'selected' : ''}>Gratuito (ISO PAS)</option>
                <option value="catalogo_iso" ${!ed || ed?.tipoAcceso === 'catalogo_iso' ? 'selected' : ''}>Catálogo ISO</option>
                <option value="de_pago" ${ed?.tipoAcceso === 'de_pago' ? 'selected' : ''}>De pago · Catálogo ISO</option>
                <option value="institucional" ${ed?.tipoAcceso === 'institucional' ? 'selected' : ''}>Institucional</option>
              </select>
            </div>
          </div>

          <div class="field">
            <label class="mono-label" for="n-enlace">ENLACE OFICIAL VERIFICADO (URL) *</label>
            <input id="n-enlace" name="enlace_oficial" type="url" required value="${escapeHtml(ed?.enlaceOficial || '')}" placeholder="https://www.iso.org/standard/..." />
          </div>

          <div class="field">
            <label class="mono-label" for="n-audiencia">AUDIENCIA *</label>
            <input id="n-audiencia" name="audiencia" type="text" required value="${escapeHtml(ed?.audiencia || '')}" placeholder="Ej. VSE, evaluadores, equipos de ingeniería..." />
          </div>

          <div class="field">
            <label class="mono-label" for="n-proposito">PROPÓSITO</label>
            <textarea id="n-proposito" name="proposito" rows="2">${escapeHtml(ed?.proposito || '')}</textarea>
          </div>

          <div class="field">
            <label class="mono-label" for="n-intro">INTRODUCCIÓN CON PARÁFRASIS PROPIA (RF-02) *</label>
            <textarea id="n-intro" name="introduccion" rows="3" required>${escapeHtml(ed?.introduccion || '')}</textarea>
          </div>

          <div class="field">
            <label class="mono-label" for="n-fuentes">FUENTES CONSULTADAS (APA 7)</label>
            <input id="n-fuentes" name="fuentes_consultadas" type="text" value="${escapeHtml(ed?.fuentesConsultadas || '')}" placeholder="ISO/IEC (2024) — Catálogo oficial ISO." />
          </div>

          <button type="submit" class="btn-primary">
            ${ed ? 'ACTUALIZAR NORMA →' : 'CREAR NORMA →'}
          </button>
        </form>
      </div>
    </section>
  `;

  subview.querySelector('#adm-norma-fam-filter')?.addEventListener('change', (e) => {
    adminState.filtroNormaFamiliaId = e.target.value;
    renderAdmin(rootContainer, handlers);
  });

  subview.querySelector('#btn-cancel-norma')?.addEventListener('click', () => {
    adminState.editingNorma = null;
    renderAdmin(rootContainer, handlers);
  });

  subview.querySelectorAll('[data-open-norma]').forEach((btn) => {
    btn.addEventListener('click', () =>
      handlers.openFicha(btn.getAttribute('data-open-norma')),
    );
  });

  subview.querySelectorAll('[data-edit-norma]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-edit-norma');
      adminState.editingNorma = state.normas.find((n) => n.id === id) || null;
      renderAdmin(rootContainer, handlers);
    });
  });

  subview.querySelectorAll('[data-del-norma]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-del-norma');
      const norma = state.normas.find((n) => n.id === id);
      if (!window.confirm(`¿Eliminar la norma "${norma?.codigo || id}"?`)) return;
      try {
        await api.adminEliminarNorma(token, id);
        if (adminState.editingNorma?.id === id) adminState.editingNorma = null;
        await handlers.refreshCatalogo();
        showToast('Norma eliminada.');
        renderAdmin(rootContainer, handlers);
      } catch (err) {
        showToast(err.message, true);
      }
    });
  });

  subview.querySelector('#admin-norma-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.currentTarget;
    const payload = {
      familia_id: f.familia_id.value,
      codigo: f.codigo.value.trim(),
      titulo: f.titulo.value.trim(),
      edicion: f.edicion.value.trim(),
      orden: Number(f.orden.value),
      tipo: f.tipo.value,
      tipo_acceso: f.tipo_acceso.value,
      enlace_oficial: f.enlace_oficial.value.trim(),
      audiencia: f.audiencia.value.trim(),
      proposito: f.proposito.value.trim(),
      introduccion: f.introduccion.value.trim(),
      fuentes_consultadas: f.fuentes_consultadas.value.trim(),
    };
    try {
      if (ed) {
        await api.adminActualizarNorma(token, ed.id, payload);
        showToast(`Norma "${payload.codigo}" actualizada.`);
      } else {
        const res = await api.adminCrearNorma(token, payload);
        adminState.selectedNormaForItems = res.norma.id;
        showToast(`Norma "${payload.codigo}" registrada.`);
      }
      adminState.editingNorma = null;
      await handlers.refreshCatalogo();
      renderAdmin(rootContainer, handlers);
    } catch (err) {
      showToast(err.message, true);
    }
  });
}

// ============================================================================
// SUB-TAB 3: APARTADOS E ÍTEMS DE VERIFICACIÓN (M4)
// ============================================================================
function renderTabItems(subview, rootContainer, handlers) {
  const token = getToken();
  const edAp = adminState.editingApartado;
  const edIt = adminState.editingItem;

  const apartadosRows = adminState.apartadosActuales
    .map(
      (ap) => `
        <tr>
          <td style="font-family:var(--font-mono);"><strong>${escapeHtml(ap.codigo)}</strong></td>
          <td style="font-family:var(--font-mono);">${escapeHtml(ap.proceso)}</td>
          <td>${escapeHtml(ap.nombre)}</td>
          <td style="white-space:nowrap;">
            <button type="button" class="btn-inline" data-edit-ap="${escapeHtml(ap.id)}">EDITAR</button>
            <button type="button" class="btn-inline btn-danger-inline" data-del-ap="${escapeHtml(ap.id)}">ELIMINAR</button>
          </td>
        </tr>
      `,
    )
    .join('');

  const itemsRows = adminState.itemsActuales
    .map(
      (it) => `
        <tr>
          <td style="font-family:var(--font-mono); white-space:nowrap;"><strong>${escapeHtml(it.codigo)}</strong></td>
          <td>${escapeHtml(it.enunciado)}</td>
          <td>${escapeHtml(it.productoEsperado || '—')}</td>
          <td style="font-family:var(--font-mono);">${escapeHtml((it.rolesVse || []).join(', ') || it.rolResponsable)}</td>
          <td style="white-space:nowrap;">
            <button type="button" class="btn-inline" data-edit-item="${escapeHtml(it.id)}">EDITAR</button>
            <button type="button" class="btn-inline btn-danger-inline" data-del-item="${escapeHtml(it.id)}">ELIMINAR</button>
          </td>
        </tr>
      `,
    )
    .join('');

  const selectedRoles = new Set(edIt?.rolesVse || ['GP']);

  subview.innerHTML = `
    <section class="section-block" style="background:var(--theme-raised);">
      <div class="field" style="max-width:620px;">
        <label class="mono-label" for="adm-items-norma-sel">SELECCIONAR NORMA A CONFIGURAR</label>
        <select id="adm-items-norma-sel">
          ${state.normas
            .map(
              (n) =>
                `<option value="${escapeHtml(n.id)}" ${n.id === adminState.selectedNormaForItems ? 'selected' : ''}>${escapeHtml(n.codigo)} — ${escapeHtml(n.titulo)}</option>`,
            )
            .join('')}
        </select>
      </div>
    </section>

    <!-- BLOQUE APARTADOS -->
    <section class="admin-split">
      <div class="admin-pane">
        <div>
          <p class="mono-kicker">PROCESOS Y ACTIVIDADES DE LA NORMA</p>
          <h2 style="margin:4px 0 0; font-size:20px;">APARTADOS (${adminState.apartadosActuales.length})</h2>
        </div>
        <div class="data-table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>CÓDIGO</th>
                <th>PROCESO</th>
                <th>NOMBRE DEL APARTADO</th>
                <th>ACCIONES</th>
              </tr>
            </thead>
            <tbody>
              ${apartadosRows || '<tr><td colspan="4">Esta norma aún no tiene apartados. Crea uno a la derecha.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>

      <div class="admin-pane">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <h3 style="margin:0; font-size:17px;">
            ${edAp ? `EDITAR APARTADO ${escapeHtml(edAp.codigo)}` : 'NUEVO APARTADO'}
          </h3>
          ${edAp ? '<button type="button" class="btn-inline" id="btn-cancel-ap">LIMPIAR</button>' : ''}
        </div>
        <form id="admin-ap-form" class="admin-form">
          <div class="field-row">
            <div class="field">
              <label class="mono-label" for="ap-codigo">CÓDIGO (EJ. GP.1, IS.2) *</label>
              <input id="ap-codigo" name="codigo" type="text" required value="${escapeHtml(edAp?.codigo || '')}" placeholder="GP.1" />
            </div>
            <div class="field">
              <label class="mono-label" for="ap-proceso">PROCESO (EJ. GP, IS) *</label>
              <input id="ap-proceso" name="proceso" type="text" required value="${escapeHtml(edAp?.proceso || 'GP')}" placeholder="GP" />
            </div>
          </div>
          <div class="field-row">
            <div class="field">
              <label class="mono-label" for="ap-nombre">NOMBRE *</label>
              <input id="ap-nombre" name="nombre" type="text" required value="${escapeHtml(edAp?.nombre || '')}" placeholder="Planificación del proyecto" />
            </div>
            <div class="field">
              <label class="mono-label" for="ap-orden">ORDEN *</label>
              <input id="ap-orden" name="orden" type="number" min="1" required value="${escapeHtml(edAp?.orden ?? adminState.apartadosActuales.length + 1)}" />
            </div>
          </div>
          <button type="submit" class="btn-secondary">
            ${edAp ? 'GUARDAR APARTADO →' : 'CREAR APARTADO →'}
          </button>
        </form>
      </div>
    </section>

    <!-- BLOQUE ÍTEMS -->
    <section class="admin-split">
      <div class="admin-pane">
        <div>
          <p class="mono-kicker">LISTA DE COMPROBACIÓN (M4)</p>
          <h2 style="margin:4px 0 0; font-size:20px;">ÍTEMS DE VERIFICACIÓN (${adminState.itemsActuales.length})</h2>
        </div>
        <div class="data-table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>CÓDIGO</th>
                <th>ÍTEM A VERIFICAR</th>
                <th>EVIDENCIA ESPERADA</th>
                <th>ROLES VSE</th>
                <th>ACCIONES</th>
              </tr>
            </thead>
            <tbody>
              ${itemsRows || '<tr><td colspan="5">Sin ítems registrados en esta norma.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>

      <div class="admin-pane">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <h3 style="margin:0; font-size:17px;">
            ${edIt ? `EDITAR ÍTEM ${escapeHtml(edIt.codigo)}` : 'NUEVO ÍTEM DE VERIFICACIÓN'}
          </h3>
          ${edIt ? '<button type="button" class="btn-inline" id="btn-cancel-item">LIMPIAR</button>' : ''}
        </div>

        ${
          adminState.apartadosActuales.length === 0
            ? '<p class="mono-meta" style="text-transform:none;">Primero crea al menos un apartado arriba para poder asociar ítems.</p>'
            : `
              <form id="admin-item-form" class="admin-form">
                <div class="field-row">
                  <div class="field">
                    <label class="mono-label" for="it-apartado">APARTADO *</label>
                    <select id="it-apartado" name="apartado_id" required>
                      ${adminState.apartadosActuales
                        .map(
                          (ap) =>
                            `<option value="${escapeHtml(ap.id)}" ${edIt?.apartadoId === ap.id ? 'selected' : ''}>${escapeHtml(ap.codigo)} — ${escapeHtml(ap.nombre)}</option>`,
                        )
                        .join('')}
                    </select>
                  </div>
                  <div class="field">
                    <label class="mono-label" for="it-codigo">CÓDIGO DEL ÍTEM *</label>
                    <input id="it-codigo" name="codigo" type="text" required value="${escapeHtml(edIt?.codigo || '')}" placeholder="Ej. GP.1.1" />
                  </div>
                </div>

                <div class="field">
                  <label class="mono-label" for="it-enunciado">ENUNCIADO VERIFICABLE *</label>
                  <textarea id="it-enunciado" name="enunciado" rows="3" required placeholder="Pregunta o requisito verificable...">${escapeHtml(edIt?.enunciado || '')}</textarea>
                </div>

                <div class="field-row">
                  <div class="field">
                    <label class="mono-label" for="it-producto">PRODUCTO / EVIDENCIA ESPERADA</label>
                    <input id="it-producto" name="producto_esperado" type="text" value="${escapeHtml(edIt?.productoEsperado || '')}" placeholder="Ej. Plan del proyecto aprobado" />
                  </div>
                  <div class="field">
                    <label class="mono-label" for="it-orden">ORDEN *</label>
                    <input id="it-orden" name="orden" type="number" min="1" required value="${escapeHtml(edIt?.orden ?? adminState.itemsActuales.length + 1)}" />
                  </div>
                </div>

                <div class="field">
                  <span class="mono-label">ROLES VSE RESPONSABLES *</span>
                  <div class="role-checks">
                    ${ROLES_VSE.map(
                      (r) => `
                        <label class="role-check-lbl">
                          <input type="checkbox" name="roles_vse" value="${r.code}" ${selectedRoles.has(r.code) ? 'checked' : ''} />
                          <span>${r.code}</span>
                        </label>
                      `,
                    ).join('')}
                  </div>
                </div>

                <button type="submit" class="btn-primary">
                  ${edIt ? 'GUARDAR CAMBIOS EN ÍTEM →' : 'AGREGAR ÍTEM AL CHECKLIST →'}
                </button>
              </form>
            `
        }
      </div>
    </section>
  `;

  subview.querySelector('#adm-items-norma-sel')?.addEventListener('change', (e) => {
    adminState.selectedNormaForItems = e.target.value;
    adminState.editingApartado = null;
    adminState.editingItem = null;
    renderAdmin(rootContainer, handlers);
  });

  subview.querySelector('#btn-cancel-ap')?.addEventListener('click', () => {
    adminState.editingApartado = null;
    renderAdmin(rootContainer, handlers);
  });

  subview.querySelector('#btn-cancel-item')?.addEventListener('click', () => {
    adminState.editingItem = null;
    renderAdmin(rootContainer, handlers);
  });

  subview.querySelectorAll('[data-edit-ap]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-edit-ap');
      adminState.editingApartado =
        adminState.apartadosActuales.find((a) => a.id === id) || null;
      renderAdmin(rootContainer, handlers);
    });
  });

  subview.querySelectorAll('[data-del-ap]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-del-ap');
      if (!window.confirm('¿Eliminar este apartado y sus ítems asociados?')) return;
      try {
        await api.adminEliminarApartado(token, id);
        adminState.editingApartado = null;
        showToast('Apartado eliminado.');
        renderAdmin(rootContainer, handlers);
      } catch (err) {
        showToast(err.message, true);
      }
    });
  });

  subview.querySelector('#admin-ap-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.currentTarget;
    const payload = {
      norma_id: adminState.selectedNormaForItems,
      codigo: f.codigo.value.trim(),
      proceso: f.proceso.value.trim(),
      nombre: f.nombre.value.trim(),
      orden: Number(f.orden.value),
    };
    try {
      if (edAp) {
        await api.adminActualizarApartado(token, edAp.id, payload);
        showToast('Apartado actualizado.');
      } else {
        await api.adminCrearApartado(token, payload);
        showToast('Apartado creado.');
      }
      adminState.editingApartado = null;
      renderAdmin(rootContainer, handlers);
    } catch (err) {
      showToast(err.message, true);
    }
  });

  subview.querySelectorAll('[data-edit-item]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-edit-item');
      adminState.editingItem =
        adminState.itemsActuales.find((i) => i.id === id) || null;
      renderAdmin(rootContainer, handlers);
    });
  });

  subview.querySelectorAll('[data-del-item]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-del-item');
      if (!window.confirm('¿Eliminar este ítem de verificación?')) return;
      try {
        await api.adminEliminarItem(token, id);
        adminState.editingItem = null;
        showToast('Ítem eliminado.');
        renderAdmin(rootContainer, handlers);
      } catch (err) {
        showToast(err.message, true);
      }
    });
  });

  subview.querySelector('#admin-item-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.currentTarget;
    const roles = Array.from(
      f.querySelectorAll('input[name="roles_vse"]:checked'),
    ).map((chk) => chk.value);

    if (roles.length === 0) {
      showToast('Selecciona al menos un rol VSE para el ítem.', true);
      return;
    }

    const payload = {
      apartado_id: f.apartado_id.value,
      codigo: f.codigo.value.trim(),
      enunciado: f.enunciado.value.trim(),
      producto_esperado: f.producto_esperado.value.trim(),
      roles_vse: roles,
      rol_responsable: roles.join(', '),
      orden: Number(f.orden.value),
    };
    try {
      if (edIt) {
        await api.adminActualizarItem(token, edIt.id, payload);
        showToast(`Ítem "${payload.codigo}" actualizado.`);
      } else {
        await api.adminCrearItem(token, payload);
        showToast(`Ítem "${payload.codigo}" creado.`);
      }
      adminState.editingItem = null;
      renderAdmin(rootContainer, handlers);
    } catch (err) {
      showToast(err.message, true);
    }
  });
}

// ============================================================================
// SUB-TAB 4: USUARIOS Y CONTROL DE ACCESO POR ROL (RF-15 / RNF-03)
// ============================================================================
function renderTabUsuarios(subview, rootContainer, handlers) {
  const token = getToken();
  const currentUser = getUsuario();
  const ed = adminState.editingUsuario;

  const orgMap = new Map(adminState.organizaciones.map((o) => [o.id, o.nombre]));

  const rows = adminState.usuarios
    .map((u) => {
      const orgBadges = (u.organizaciones || [])
        .map((o) => {
          const nom = orgMap.get(o.organizacionId) || o.organizacionId.slice(0, 8);
          return `${escapeHtml(nom)}: [${escapeHtml((o.rolesVse || []).join(', '))}]`;
        })
        .join(' · ');

      return `
        <tr>
          <td><strong>${escapeHtml(u.nombre)}</strong></td>
          <td style="font-family:var(--font-mono);">${escapeHtml(u.correo)}</td>
          <td style="font-family:var(--font-mono); text-transform:uppercase;">${escapeHtml(u.rol)}</td>
          <td style="font-family:var(--font-mono);">${escapeHtml(u.rolVsePredeterminado || '—')}</td>
          <td style="font-family:var(--font-mono);">${u.activo ? 'ACTIVO' : 'INACTIVO'}</td>
          <td style="font-size:12px;">${orgBadges || 'Sin asignar'}</td>
          <td style="white-space:nowrap;">
            <button type="button" class="btn-inline" data-edit-usr="${escapeHtml(u.id)}">EDITAR</button>
            ${
              u.id !== currentUser?.id
                ? `<button type="button" class="btn-inline btn-danger-inline" data-del-usr="${escapeHtml(u.id)}">ELIMINAR</button>`
                : ''
            }
          </td>
        </tr>
      `;
    })
    .join('');

  const edOrgRoles = new Map(
    (ed?.organizaciones || []).map((o) => [o.organizacionId, new Set(o.rolesVse || [])]),
  );

  const orgCardsHtml = adminState.organizaciones
    .map((org) => {
      const activeSet = edOrgRoles.get(org.id) || new Set();
      return `
        <div class="org-role-card" data-org-card="${escapeHtml(org.id)}">
          <span class="mono-kicker">${escapeHtml(org.nombre)} (${org.numeroPersonas} PERSONAS)</span>
          <div class="role-checks">
            ${ROLES_VSE.map(
              (r) => `
                <label class="role-check-lbl">
                  <input type="checkbox" data-org-role="${r.code}" ${activeSet.has(r.code) ? 'checked' : ''} />
                  <span>${r.code}</span>
                </label>
              `,
            ).join('')}
          </div>
        </div>
      `;
    })
    .join('');

  subview.innerHTML = `
    <section class="admin-split">
      <div class="admin-pane">
        <div>
          <p class="mono-kicker">SEGURIDAD Y PERMISOS · RNF-03 / RF-15</p>
          <h2 style="margin:4px 0 0; font-size:22px;">USUARIOS DE LA PLATAFORMA (${adminState.usuarios.length})</h2>
        </div>

        <div class="data-table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>NOMBRE</th>
                <th>CORREO</th>
                <th>ROL</th>
                <th>VSE</th>
                <th>ESTADO</th>
                <th>ASIGNACIONES VSE</th>
                <th>ACCIONES</th>
              </tr>
            </thead>
            <tbody>
              ${rows || '<tr><td colspan="7">Sin usuarios registrados.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>

      <div class="admin-pane">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <div>
            <p class="mono-kicker">${ed ? 'MODIFICAR PERMISOS Y ROLES' : 'CREAR CUENTA CON CONTRASEÑA CIFRADA'}</p>
            <h3 style="margin:4px 0 0; font-size:18px;">
              ${ed ? `EDITAR: ${escapeHtml(ed.correo)}` : 'NUEVO USUARIO'}
            </h3>
          </div>
          ${ed ? '<button type="button" class="btn-inline" id="btn-cancel-usr">NUEVO USUARIO</button>' : ''}
        </div>

        <form id="admin-usr-form" class="admin-form">
          <div class="field">
            <label class="mono-label" for="u-nombre">NOMBRE COMPLETO *</label>
            <input id="u-nombre" name="nombre" type="text" required minlength="2" value="${escapeHtml(ed?.nombre || '')}" placeholder="Ej. Ing. Diego Gamboa Mgtr." />
          </div>

          <div class="field-row">
            <div class="field">
              <label class="mono-label" for="u-correo">CORREO ELECTRÓNICO *</label>
              <input id="u-correo" name="correo" type="email" required value="${escapeHtml(ed?.correo || '')}" ${ed ? 'disabled' : ''} placeholder="docente@espe.edu.ec" />
            </div>
            <div class="field">
              <label class="mono-label" for="u-pwd">${ed ? 'NUEVA CONTRASEÑA (OPCIONAL)' : 'CONTRASEÑA (MÍN. 6) *'}</label>
              <input id="u-pwd" name="password" type="password" ${ed ? '' : 'required'} minlength="6" placeholder="${ed ? 'Dejar vacío para conservar' : '••••••••'}" />
            </div>
          </div>

          <div class="field-row">
            <div class="field">
              <label class="mono-label" for="u-rol">ROL DE PLATAFORMA (M7) *</label>
              <select id="u-rol" name="rol" required>
                <option value="administrador" ${ed?.rol === 'administrador' ? 'selected' : ''}>Administrador (Catálogo y usuarios)</option>
                <option value="evaluador" ${!ed || ed?.rol === 'evaluador' ? 'selected' : ''}>Evaluador (Checklists y evidencias)</option>
                <option value="consultor" ${ed?.rol === 'consultor' ? 'selected' : ''}>Consultor / Cliente (Solo lectura)</option>
              </select>
            </div>
            <div class="field">
              <label class="mono-label" for="u-rol-vse">ROL VSE PREDETERMINADO</label>
              <select id="u-rol-vse" name="rol_vse_predeterminado">
                <option value="">Multi-rol / Sin predeterminado</option>
                ${ROLES_VSE.map(
                  (r) =>
                    `<option value="${r.code}" ${ed?.rolVsePredeterminado === r.code ? 'selected' : ''}>${r.code} — ${escapeHtml(r.name)}</option>`,
                ).join('')}
              </select>
            </div>
          </div>

          ${
            ed
              ? `
                <label class="role-check-lbl" style="align-self:flex-start;">
                  <input type="checkbox" id="u-activo" name="activo" ${ed.activo ? 'checked' : ''} />
                  <span>CUENTA ACTIVA PARA INICIAR SESIÓN</span>
                </label>
              `
              : ''
          }

          <div class="field">
            <span class="mono-label">ROLES VSE POR ORGANIZACIÓN (MARCA LOS QUE PARTICIPAN)</span>
            <div style="display:flex; flex-direction:column; gap:8px;">
              ${orgCardsHtml || '<span class="mono-meta">No hay organizaciones registradas aún.</span>'}
            </div>
          </div>

          <button type="submit" class="btn-primary">
            ${ed ? 'GUARDAR CAMBIOS DE USUARIO →' : 'CREAR USUARIO →'}
          </button>
        </form>
      </div>
    </section>
  `;

  subview.querySelector('#btn-cancel-usr')?.addEventListener('click', () => {
    adminState.editingUsuario = null;
    renderAdmin(rootContainer, handlers);
  });

  subview.querySelectorAll('[data-edit-usr]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-edit-usr');
      adminState.editingUsuario =
        adminState.usuarios.find((u) => u.id === id) || null;
      renderAdmin(rootContainer, handlers);
    });
  });

  subview.querySelectorAll('[data-del-usr]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-del-usr');
      const usr = adminState.usuarios.find((u) => u.id === id);
      if (!window.confirm(`¿Eliminar definitivamente al usuario "${usr?.correo || id}"?`)) {
        return;
      }
      try {
        await api.adminEliminarUsuario(token, id);
        if (adminState.editingUsuario?.id === id) adminState.editingUsuario = null;
        showToast('Usuario eliminado.');
        renderAdmin(rootContainer, handlers);
      } catch (err) {
        showToast(err.message, true);
      }
    });
  });

  subview.querySelector('#admin-usr-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.currentTarget;

    const organizaciones = [];
    f.querySelectorAll('[data-org-card]').forEach((card) => {
      const orgId = card.getAttribute('data-org-card');
      const rolesVse = Array.from(
        card.querySelectorAll('input[data-org-role]:checked'),
      ).map((chk) => chk.getAttribute('data-org-role'));
      if (rolesVse.length > 0) {
        organizaciones.push({ organizacionId: orgId, rolesVse });
      }
    });

    try {
      if (ed) {
        const payload = {
          nombre: f.nombre.value.trim(),
          rol: f.rol.value,
          rol_vse_predeterminado: f.rol_vse_predeterminado.value || null,
          activo: f.querySelector('#u-activo')
            ? f.querySelector('#u-activo').checked
            : true,
          organizaciones,
        };
        if (f.password.value) {
          payload.password = f.password.value;
        }
        await api.adminActualizarUsuario(token, ed.id, payload);
        showToast(`Permisos de "${ed.correo}" actualizados.`);
      } else {
        const payload = {
          nombre: f.nombre.value.trim(),
          correo: f.correo.value.trim(),
          password: f.password.value,
          rol: f.rol.value,
          rol_vse_predeterminado: f.rol_vse_predeterminado.value || null,
          organizaciones,
        };
        await api.adminCrearUsuario(token, payload);
        showToast(`Usuario "${payload.correo}" creado.`);
      }
      adminState.editingUsuario = null;
      renderAdmin(rootContainer, handlers);
    } catch (err) {
      showToast(err.message, true);
    }
  });
}
