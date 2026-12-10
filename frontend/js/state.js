// ============================================================================
// ISO-GUÍA 29110 — CENTRAL APPLICATION STATE
// ============================================================================

const SESSION_KEY = 'iso29110_session_v1';
const THEME_KEY = 'iso29110_theme_v1';
const MOTION_KEY = 'iso29110_motion_v1';

function readJson(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export const state = {
  view: 'biblioteca', // 'biblioteca' | 'ficha' | 'mapa' | 'evaluar' | 'tablero'
  apiOnline: false,
  dataSource: 'supabase',

  // Catalog
  familias: [],
  normas: [],
  filtroFamiliaId: '',
  filtroTipo: '', // '' (ALL) | vision_general | perfiles | evaluacion_certificacion | guias
  busqueda: '',
  selectedNormaId: null, // Previewed in Biblioteca / Opened in Ficha

  // Auth Session
  session: readJson(SESSION_KEY), // { accessToken, usuario }

  // M4 & M5 Workspace
  organizaciones: [],
  selectedOrgId: null,
  selectedEvalNormaId: null,
  selectedEvaluacionId: null,
  activeRoleFilter: null, // null (auto por rol del usuario) | 'TODOS' | GP | LT | AN | DIS | PR | ET | CL

  // UI Preferences
  theme: localStorage.getItem(THEME_KEY) || 'light',
  reducedMotion: localStorage.getItem(MOTION_KEY) === 'reduced',
};

export function saveSession(session) {
  state.session = session;
  if (session) {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } else {
    localStorage.removeItem(SESSION_KEY);
  }
}

export function setTheme(theme) {
  state.theme = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', state.theme);
  localStorage.setItem(THEME_KEY, state.theme);
}

export function setReducedMotion(reduced) {
  state.reducedMotion = Boolean(reduced);
  if (state.reducedMotion) {
    document.documentElement.setAttribute('data-motion', 'reduced');
    localStorage.setItem(MOTION_KEY, 'reduced');
  } else {
    document.documentElement.removeAttribute('data-motion');
    localStorage.removeItem(MOTION_KEY);
  }
}

export function getToken() {
  return state.session?.accessToken || null;
}

export function getUsuario() {
  return state.session?.usuario || null;
}

export function getRolesUsuarioEnOrg(orgId) {
  const user = getUsuario();
  if (!user) return [];
  if (user.rol === 'administrador') {
    return ['GP', 'LT', 'AN', 'DIS', 'PR', 'ET', 'CL'];
  }
  const asig = (user.organizaciones || []).find((o) => o.organizacionId === orgId);
  return asig?.rolesVse || [];
}

export function puedeEditar() {
  const user = getUsuario();
  return Boolean(user && (user.rol === 'administrador' || user.rol === 'evaluador'));
}

export function esCliente() {
  const user = getUsuario();
  return Boolean(user && user.rol === 'consultor');
}

export function puedeConsolidarYPublicar(orgId) {
  const user = getUsuario();
  if (!user) return false;
  if (user.rol === 'administrador') return true;
  if (user.rol !== 'evaluador') return false;
  const roles = getRolesUsuarioEnOrg(orgId);
  return roles.includes('GP') || roles.includes('LT');
}
