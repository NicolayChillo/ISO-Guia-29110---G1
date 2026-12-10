// ============================================================================
// ISO-GUÍA 29110 — MAIN CONTROLLER, ROUTER & AUTH DRAWER (KAN-9)
// ============================================================================

import { api } from './api.js';
import {
  getToken,
  getUsuario,
  saveSession,
  setTheme,
  state,
} from './state.js';
import { escapeHtml, showToast } from './utils.js';
import { renderBiblioteca } from './views/biblioteca.js';
import { renderEvaluacion } from './views/evaluacion.js';
import { renderFicha } from './views/ficha.js';
import { renderMapa } from './views/mapa.js';
import { renderTablero } from './views/tablero.js';
import { renderAdmin } from './views/admin.js';

const mainStage = document.getElementById('main-stage');
const authDrawer = document.getElementById('auth-drawer');
const drawerBackdrop = document.getElementById('drawer-backdrop');
const authDrawerBody = document.getElementById('auth-drawer-body');
const orgModal = document.getElementById('org-modal');
const orgModalBackdrop = document.getElementById('org-modal-backdrop');
let orgCreatedCallback = null;

const handlers = {
  navigate(viewName) {
    const user = getUsuario();
    if (viewName === 'evaluar' && user?.rol === 'consultor') {
      showToast('El Cliente (CL) consulta entregas publicadas directamente en el Tablero.');
      state.view = 'tablero';
      updateNavActive();
      renderCurrentView();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (viewName === 'admin' && user?.rol !== 'administrador') {
      showToast('La consola de administración está reservada para el rol Administrador.', true);
      state.view = 'biblioteca';
      updateNavActive();
      renderCurrentView();
      return;
    }
    state.view = viewName;
    updateNavActive();
    renderCurrentView();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  },

  openFicha(normaId) {
    state.selectedNormaId = normaId;
    state.view = 'ficha';
    updateNavActive();
    renderFicha(mainStage, normaId, handlers);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  },

  openEvaluacionConNorma(normaId) {
    const user = getUsuario();
    if (user?.rol === 'consultor') {
      showToast('Como Cliente (CL) visualizas el estado publicado en el Tablero.');
      handlers.navigate('tablero');
      return;
    }
    state.selectedEvalNormaId = normaId;
    state.selectedEvaluacionId = null;
    state.view = 'evaluar';
    updateNavActive();
    renderEvaluacion(mainStage, handlers);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  },

  openAuthDrawer() {
    renderAuthDrawerContent();
    authDrawer.hidden = false;
    drawerBackdrop.hidden = false;
    authDrawer.querySelector('input, button')?.focus();
  },

  openOrgModal(onCreated) {
    orgCreatedCallback = onCreated || null;
    const errBox = document.getElementById('org-form-error');
    if (errBox) errBox.hidden = true;
    document.getElementById('org-create-form')?.reset();
    orgModal.hidden = false;
    orgModalBackdrop.hidden = false;
    document.getElementById('org-nombre')?.focus();
  },

  async refreshCatalogo() {
    const [famRes, normRes] = await Promise.all([
      api.getFamilias(),
      api.getNormas(),
    ]);
    state.familias = famRes.familias || [];
    state.normas = normRes.normas || [];
    const countText = document.getElementById('catalog-count-text');
    if (countText) {
      const famWord = state.familias.length === 1 ? 'FAMILIA' : 'FAMILIAS';
      countText.textContent = `${state.familias.length} ${famWord} · ${state.normas.length} PARTES VERIFICADAS`;
    }
  },
};

function closeAuthDrawer() {
  authDrawer.hidden = true;
  drawerBackdrop.hidden = true;
}

function closeOrgModal() {
  orgModal.hidden = true;
  orgModalBackdrop.hidden = true;
}

function updateNavActive() {
  const activeKey = state.view === 'ficha' ? 'biblioteca' : state.view;
  document.querySelectorAll('.nav-btn[data-nav]').forEach((btn) => {
    const isAct = btn.getAttribute('data-nav') === activeKey;
    btn.classList.toggle('is-active', isAct);
    if (isAct) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });
}

function updateAuthUI() {
  const user = getUsuario();
  const dot = document.getElementById('auth-status-dot');
  const label = document.getElementById('auth-trigger-label');
  const footerSession = document.getElementById('session-footer-text');
  const navEvalBtn = document.getElementById('nav-btn-evaluar');
  const navTableroBtn = document.getElementById('nav-btn-tablero');
  const navAdminBtn = document.getElementById('nav-btn-admin');

  const esCli = Boolean(user && user.rol === 'consultor');
  const esAdm = Boolean(user && user.rol === 'administrador');

  if (navAdminBtn) {
    navAdminBtn.hidden = !esAdm;
  }

  if (navEvalBtn) {
    navEvalBtn.hidden = esCli;
    if (user && user.rol === 'evaluador') {
      const rolesPrimeraOrg = (user.organizaciones?.[0]?.rolesVse || []).filter((r) => r !== 'CL');
      const etiquetaRoles =
        rolesPrimeraOrg.length > 0 && rolesPrimeraOrg.length <= 2
          ? `PANEL ${rolesPrimeraOrg.join('/')}`
          : 'CHECKLIST';
      navEvalBtn.innerHTML = `<span class="nav-idx">03</span> ${escapeHtml(etiquetaRoles)}`;
    } else {
      navEvalBtn.innerHTML = `<span class="nav-idx">03</span> CHECKLIST`;
    }
  }

  if (navTableroBtn) {
    if (esCli) {
      navTableroBtn.innerHTML = `<span class="nav-idx">03</span> MI TABLERO (CL)`;
    } else {
      navTableroBtn.innerHTML = `<span class="nav-idx">04</span> TABLERO`;
    }
  }

  if (user) {
    dot?.classList.add('is-online');
    const roleTag = esCli
      ? 'CLIENTE · CL'
      : user.rolVsePredeterminado
        ? `${user.rol.toUpperCase()} · ${user.rolVsePredeterminado}`
        : user.rol.toUpperCase();
    if (label) label.textContent = `${roleTag} · ${user.nombre.split(' ')[0].toUpperCase()}`;
    if (footerSession) {
      footerSession.textContent = `SESIÓN: ${user.correo.toUpperCase()} (${roleTag})`;
    }
    if (esCli && (state.view === 'evaluar' || state.view === 'admin')) {
      state.view = 'tablero';
      updateNavActive();
    }
  } else {
    dot?.classList.remove('is-online');
    if (label) label.textContent = 'INICIAR SESIÓN';
    if (footerSession) footerSession.textContent = '';
    if (state.view === 'admin') {
      state.view = 'biblioteca';
      updateNavActive();
    }
  }
}

function renderAuthDrawerContent() {
  const user = getUsuario();
  const title = document.getElementById('auth-drawer-title');

  if (user) {
    if (title) title.textContent = 'PERFIL Y ROLES ACTIVOS';
    const orgList = (user.organizaciones || [])
      .map(
        (o) => `
          <div style="padding:10px 12px; border:1px solid var(--theme-soft); background:var(--theme-raised);">
            <span class="mono-kicker">ORG ID: ${escapeHtml(o.organizacionId.slice(0, 8))}…</span>
            <p style="margin:4px 0 0; font-family:var(--font-mono); font-size:11px;">
              ROLES VSE: <strong>${(o.rolesVse || []).join(', ') || 'Sin rol VSE'}</strong>
            </p>
          </div>
        `,
      )
      .join('');

    authDrawerBody.innerHTML = `
      <div class="meta-kv-grid">
        <div class="meta-kv" style="grid-column:1 / -1;">
          <span class="mono-kicker">USUARIO AUTENTICADO</span>
          <span class="meta-kv-val">${escapeHtml(user.nombre)}</span>
        </div>
        <div class="meta-kv" style="grid-column:1 / -1;">
          <span class="mono-kicker">CORREO ELECTRÓNICO</span>
          <span class="meta-kv-val">${escapeHtml(user.correo)}</span>
        </div>
        <div class="meta-kv">
          <span class="mono-kicker">ROL DE PLATAFORMA</span>
          <span class="meta-kv-val">${escapeHtml(user.rol.toUpperCase())}</span>
        </div>
        <div class="meta-kv">
          <span class="mono-kicker">ROL VSE BASE</span>
          <span class="meta-kv-val">${escapeHtml(user.rolVsePredeterminado || 'Multi-rol')}</span>
        </div>
      </div>

      <div>
        <p class="mono-label">ASIGNACIONES POR ORGANIZACIÓN</p>
        <div style="display:flex; flex-direction:column; gap:8px;">
          ${orgList || '<span class="mono-meta">Sin asignaciones específicas.</span>'}
        </div>
      </div>

      <button type="button" id="btn-logout" class="btn-secondary" style="width:100%;">
        CERRAR SESIÓN
      </button>
    `;

    authDrawerBody.querySelector('#btn-logout')?.addEventListener('click', () => {
      saveSession(null);
      state.organizaciones = [];
      state.selectedOrgId = null;
      state.activeRoleFilter = null;
      updateAuthUI();
      closeAuthDrawer();
      showToast('Sesión cerrada correctamente.');
      renderCurrentView();
    });
    return;
  }

  if (title) title.textContent = 'INICIAR SESIÓN';
  authDrawerBody.innerHTML = `
    <p class="preview-prose">
      Autentícate con tu cuenta asignada para acceder a los paneles de verificación por rol VSE, al tablero de
      cumplimiento y a la exportación de reportes.
    </p>

    <form id="login-form" style="display:flex; flex-direction:column; gap:14px;">
      <div class="field">
        <label class="mono-label" for="login-email">CORREO ELECTRÓNICO</label>
        <input id="login-email" type="email" required autocomplete="username" placeholder="usuario@espe.edu.ec" />
      </div>

      <div class="field">
        <label class="mono-label" for="login-password">CONTRASEÑA</label>
        <input id="login-password" type="password" required autocomplete="current-password" placeholder="••••••••" />
      </div>

      <div id="login-error" class="form-error" role="alert" hidden></div>

      <button type="submit" class="btn-primary" id="login-submit-btn" style="width:100%;">
        INGRESAR AL SISTEMA →
      </button>
    </form>

    <div class="demo-box">
      <span class="mono-kicker">CUENTAS OFICIALES (${state.dataSource.toUpperCase()} · CLAVE: Espe2026!)</span>
      <button type="button" class="demo-account-btn" data-demo-email="docente@espe.edu.ec">
        <span>DOCENTE (EVALUACIÓN COMPLETA · TODOS LOS ROLES)</span>
        <span>docente@espe.edu.ec →</span>
      </button>
      <button type="button" class="demo-account-btn" data-demo-email="admin@espe.edu.ec">
        <span>ADMIN (CATÁLOGO, EXTENSIBILIDAD Y USUARIOS)</span>
        <span>admin@espe.edu.ec →</span>
      </button>
      <button type="button" class="demo-account-btn" data-demo-email="cliente@fincajirah.ec">
        <span>CLIENTE (CL · SOLO ENTREGAS PUBLICADAS)</span>
        <span>cliente@fincajirah.ec →</span>
      </button>
    </div>

    <div class="demo-box">
      <span class="mono-kicker">EQUIPO POR ROL ISO/IEC 29110 (FLUJO COLABORATIVO)</span>
      <button type="button" class="demo-account-btn" data-demo-email="gp@espe.edu.ec">
        <span>NICOLAY · ROL GP / AN (CONSOLIDA Y PUBLICA)</span>
        <span>gp@espe.edu.ec →</span>
      </button>
      <button type="button" class="demo-account-btn" data-demo-email="lt@espe.edu.ec">
        <span>JUSTIN · ROL LT / DIS (LÍDER TÉCNICO Y DISEÑO)</span>
        <span>lt@espe.edu.ec →</span>
      </button>
      <button type="button" class="demo-account-btn" data-demo-email="pr@espe.edu.ec">
        <span>ARIEL · ROL PR / ET (CONSTRUCCIÓN Y PRUEBAS)</span>
        <span>pr@espe.edu.ec →</span>
      </button>
      <button type="button" class="demo-account-btn" data-demo-email="et@espe.edu.ec">
        <span>KENNY · ROL ET / PR (QA E INTEGRACIÓN)</span>
        <span>et@espe.edu.ec →</span>
      </button>
    </div>
  `;

  authDrawerBody.querySelectorAll('[data-demo-email]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const email = btn.getAttribute('data-demo-email');
      const eInput = authDrawerBody.querySelector('#login-email');
      const pInput = authDrawerBody.querySelector('#login-password');
      if (eInput) eInput.value = email;
      if (pInput) pInput.value = 'Espe2026!';
      authDrawerBody.querySelector('#login-form')?.requestSubmit();
    });
  });

  authDrawerBody.querySelector('#login-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const correo = authDrawerBody.querySelector('#login-email')?.value.trim();
    const password = authDrawerBody.querySelector('#login-password')?.value;
    const errEl = authDrawerBody.querySelector('#login-error');
    const submitBtn = authDrawerBody.querySelector('#login-submit-btn');

    if (errEl) errEl.hidden = true;
    if (submitBtn) submitBtn.disabled = true;

    try {
      const sesion = await api.login(correo, password);
      saveSession(sesion);
      state.activeRoleFilter = null;
      state.selectedEvaluacionId = null;
      updateAuthUI();
      closeAuthDrawer();
      showToast(`Bienvenido, ${sesion.usuario.nombre}.`);
      // Si es cliente/consultor, llevar directo al tablero M5; si es evaluador enfocado por rol, abrir M4 o mantener vista
      if (sesion.usuario.rol === 'consultor') {
        handlers.navigate('tablero');
      } else {
        renderCurrentView();
      }
    } catch (err) {
      if (errEl) {
        errEl.textContent = err.message;
        errEl.hidden = false;
      }
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });
}

function renderCurrentView() {
  if (state.view === 'biblioteca') {
    renderBiblioteca(mainStage, handlers);
  } else if (state.view === 'ficha' && state.selectedNormaId) {
    renderFicha(mainStage, state.selectedNormaId, handlers);
  } else if (state.view === 'mapa') {
    renderMapa(mainStage, handlers);
  } else if (state.view === 'evaluar') {
    renderEvaluacion(mainStage, handlers);
  } else if (state.view === 'tablero') {
    renderTablero(mainStage, handlers);
  } else if (state.view === 'admin') {
    renderAdmin(mainStage, handlers);
  } else {
    renderBiblioteca(mainStage, handlers);
  }
}

const ARROW_TYPE_MAP = {
  '↗': 'diag',
  '→': 'right',
  '←': 'left',
  '↓': 'down',
  '↑': 'up',
};

function enhanceClickableArrows(root) {
  if (!root || typeof root.querySelectorAll !== 'function') return;
  const clickables = [];
  if (typeof root.matches === 'function' && root.matches('a, button')) {
    clickables.push(root);
  }
  clickables.push(...root.querySelectorAll('a, button'));
  for (const el of clickables) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent) continue;
      if (
        parent.classList.contains('ui-arrow') ||
        parent.classList.contains('row-arrow') ||
        parent.hasAttribute('data-tw')
      ) {
        continue;
      }
      if (/[↗→←↓↑]/.test(node.nodeValue || '')) {
        textNodes.push(node);
      }
    }

    for (const textNode of textNodes) {
      const parts = (textNode.nodeValue || '').split(/([↗→←↓↑])/g);
      if (parts.length <= 1) continue;
      const frag = document.createDocumentFragment();
      for (const part of parts) {
        if (!part) continue;
        const arrowType = ARROW_TYPE_MAP[part];
        if (arrowType) {
          const span = document.createElement('span');
          span.className = 'ui-arrow';
          span.setAttribute('data-arrow', arrowType);
          span.setAttribute('aria-hidden', 'true');
          span.textContent = part;
          frag.appendChild(span);
        } else {
          frag.appendChild(document.createTextNode(part));
        }
      }
      textNode.parentNode?.replaceChild(frag, textNode);
    }
  }
}

function initArrowMicroInteractions() {
  enhanceClickableArrows(document.body);
  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      for (const added of m.addedNodes) {
        if (added.nodeType === Node.ELEMENT_NODE) {
          enhanceClickableArrows(added);
        }
      }
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
}

async function bootstrap() {
  initArrowMicroInteractions();
  // Preferencias visuales
  setTheme(state.theme);
  const themeLbl = document.getElementById('theme-label');
  const themeIcon = document.getElementById('theme-icon');
  const syncThemeButton = (theme) => {
    const isDark = theme === 'dark';
    if (themeLbl) themeLbl.textContent = isDark ? 'MODO CLARO' : 'MODO OSCURO';
    if (themeIcon) themeIcon.textContent = isDark ? '☀' : '☾';
    document.getElementById('btn-theme-toggle')?.setAttribute('aria-pressed', String(isDark));
  };
  syncThemeButton(state.theme);

  // Global navigation
  document.querySelectorAll('[data-nav]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      handlers.navigate(el.getAttribute('data-nav'));
    });
  });

  // Theme toggle
  document.getElementById('btn-theme-toggle')?.addEventListener('click', () => {
    const next = state.theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    syncThemeButton(next);
    if (state.view === 'tablero') renderTablero(mainStage, handlers);
  });

  // Auth Drawer & Org Modal triggers
  document.getElementById('btn-auth-open')?.addEventListener('click', () => handlers.openAuthDrawer());
  document.getElementById('btn-auth-close')?.addEventListener('click', closeAuthDrawer);
  drawerBackdrop?.addEventListener('click', closeAuthDrawer);

  document.getElementById('btn-org-close')?.addEventListener('click', closeOrgModal);
  document.getElementById('btn-org-cancel')?.addEventListener('click', closeOrgModal);
  orgModalBackdrop?.addEventListener('click', closeOrgModal);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeAuthDrawer();
      closeOrgModal();
    }
  });

  // Org creation submit (RF-05)
  document.getElementById('org-create-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = document.getElementById('org-form-error');
    if (errBox) errBox.hidden = true;

    const form = e.currentTarget;
    const payload = {
      nombre: form.nombre.value.trim(),
      numero_personas: Number(form.numero_personas.value),
      perfil_objetivo: form.perfil_objetivo.value,
      descripcion: form.descripcion.value.trim(),
    };

    try {
      const res = await api.crearOrganizacion(getToken(), payload);
      // Refrescar perfil para incluir la nueva org asignada
      try {
        const me = await api.getMe(getToken());
        if (me?.usuario) {
          saveSession({ ...state.session, usuario: me.usuario });
          updateAuthUI();
        }
      } catch {
        // continuar
      }
      state.selectedOrgId = res.organizacion.id;
      closeOrgModal();
      showToast(`Organización "${res.organizacion.nombre}" registrada.`);
      if (orgCreatedCallback) orgCreatedCallback();
    } catch (err) {
      if (errBox) {
        errBox.textContent = err.message;
        errBox.hidden = false;
      }
    }
  });

  // Validar salud API + cargar catálogo público (familias y normas)
  const sq = document.getElementById('api-live-square');
  const apiText = document.getElementById('api-status-text');
  const countText = document.getElementById('catalog-count-text');

  try {
    const health = await api.getHealth();
    state.apiOnline = true;
    state.dataSource = health.dataSource || 'supabase';
    if (apiText) {
      apiText.textContent = `API ONLINE · ${state.dataSource.toUpperCase()}`;
    }

    // Validar sesión persistida si existe
    if (getToken()) {
      try {
        const me = await api.getMe(getToken());
        if (me?.usuario) {
          saveSession({ ...state.session, usuario: me.usuario });
        }
      } catch {
        saveSession(null);
      }
    }
    updateAuthUI();

    const [famRes, normRes] = await Promise.all([
      api.getFamilias(),
      api.getNormas(),
    ]);
    state.familias = famRes.familias || [];
    state.normas = normRes.normas || [];

    if (countText) {
      countText.textContent = `${state.familias.length} FAMILIA · ${state.normas.length} PARTES VERIFICADAS`;
    }

    renderCurrentView();
  } catch (err) {
    const esErrorBd = state.apiOnline;
    if (!esErrorBd) {
      sq?.classList.add('is-err');
      if (apiText) apiText.textContent = 'API DESCONECTADA';
    } else {
      sq?.classList.add('is-warn');
      if (apiText) apiText.textContent = 'API ONLINE · ERROR EN BD';
    }
    updateAuthUI();

    mainStage.innerHTML = `
      <section class="blueprint-stage" style="flex:1; justify-content:center; align-items:center;">
        <div class="blueprint-frame" style="max-width:620px; width:100%;">
          <span class="crosshair tl" aria-hidden="true">+</span>
          <span class="crosshair tr" aria-hidden="true">+</span>
          <span class="crosshair bl" aria-hidden="true">+</span>
          <span class="crosshair br" aria-hidden="true">+</span>
          <p class="mono-kicker">${esErrorBd ? 'API ACTIVA · ERROR DE PERMISOS EN BASE DE DATOS' : 'SIN CONEXIÓN CON EL BACKEND'}</p>
          <h1 style="margin:6px 0 0; font-size:28px; letter-spacing:-0.03em;">
            ${esErrorBd ? 'ERROR AL CONSULTAR SUPABASE' : 'NO SE PUDO CONECTAR A LA API REST'}
          </h1>
          <p class="preview-prose">${escapeHtml(err.message)}</p>
          <p class="mono-meta" style="text-transform:none; line-height:1.5;">
            ${
              esErrorBd
                ? 'Para usar Supabase: ejecuta <code>supabase/sql/07_grants_y_enlaces_verificados.sql</code> en el SQL Editor. Para pruebas locales inmediatas: coloca <code>DATA_SOURCE=local</code> en <code>backend/.env</code> y reinicia el backend.'
                : 'Inicia el servidor backend en <code>backend/</code> con <code>npm run dev</code> (puerto 4000) y recarga esta página.'
            }
          </p>
          <button type="button" class="btn-primary" id="btn-retry-boot">REINTENTAR CONEXIÓN →</button>
        </div>
      </section>
    `;
    mainStage.querySelector('#btn-retry-boot')?.addEventListener('click', () => bootstrap());
  }
}

bootstrap();
