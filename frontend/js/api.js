// ============================================================================
// ISO-GUÍA 29110 — API REST CLIENT (fetch)
// ============================================================================

function resolveApiBase() {
  if (typeof window !== 'undefined' && window.ISO_API_BASE) {
    return window.ISO_API_BASE.replace(/\/+$/, '');
  }
  const saved = localStorage.getItem('iso29110_api_base');
  if (saved) return saved.replace(/\/+$/, '');

  const { protocol, hostname, port } = window.location;
  if (protocol.startsWith('http') && (port === '4000' || (!port && hostname !== 'localhost'))) {
    return `${window.location.origin}/api`;
  }
  return 'http://localhost:4000/api';
}

export const API_BASE = resolveApiBase();

function getAuthHeaders(token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function requestJson(path, { method = 'GET', token = null, body = null } = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: getAuthHeaders(token),
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  let payload = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }

  if (!res.ok) {
    const msg =
      payload?.error?.message ||
      payload?.message ||
      `Error HTTP ${res.status} al consultar ${path}`;
    const err = new Error(msg);
    err.status = res.status;
    err.code = payload?.error?.code;
    throw err;
  }

  return payload;
}

export const api = {
  getHealth() {
    return requestJson('/health');
  },

  getFamilias() {
    return requestJson('/familias');
  },

  getNormas({ familiaId = '', tipo = '', q = '' } = {}) {
    const params = new URLSearchParams();
    if (familiaId) params.set('familia_id', familiaId);
    if (tipo) params.set('tipo', tipo);
    if (q) params.set('q', q);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return requestJson(`/normas${qs}`);
  },

  getNormaDetalle(normaId) {
    return requestJson(`/normas/${encodeURIComponent(normaId)}`);
  },

  getNormaItems(normaId) {
    return requestJson(`/normas/${encodeURIComponent(normaId)}/items`);
  },

  login(correo, password) {
    return requestJson('/login', {
      method: 'POST',
      body: { correo, password },
    });
  },

  getMe(token) {
    return requestJson('/me', { token });
  },

  getOrganizaciones(token) {
    return requestJson('/organizaciones', { token });
  },

  crearOrganizacion(token, data) {
    return requestJson('/organizaciones', {
      method: 'POST',
      token,
      body: data,
    });
  },

  guardarEnunciadoTrabajo(token, organizacionId, payload) {
    return requestJson(
      `/organizaciones/${encodeURIComponent(organizacionId)}/enunciado`,
      {
        method: 'POST',
        token,
        body: payload,
      },
    );
  },

  getEvaluaciones(token, organizacionId, normaId = '') {
    const params = new URLSearchParams({ organizacion_id: organizacionId });
    if (normaId) params.set('norma_id', normaId);
    return requestJson(`/evaluaciones?${params.toString()}`, { token });
  },

  getEvaluacionDetalle(token, evaluacionId) {
    return requestJson(`/evaluaciones/${encodeURIComponent(evaluacionId)}`, { token });
  },

  crearEvaluacion(token, payload) {
    return requestJson('/evaluaciones', {
      method: 'POST',
      token,
      body: payload,
    });
  },

  actualizarEvaluacion(token, evaluacionId, payload) {
    return requestJson(`/evaluaciones/${encodeURIComponent(evaluacionId)}`, {
      method: 'PUT',
      token,
      body: payload,
    });
  },

  adjuntarEvidencia(token, evaluacionId, payload) {
    return requestJson(`/evaluaciones/${encodeURIComponent(evaluacionId)}/evidencias`, {
      method: 'POST',
      token,
      body: payload,
    });
  },

  subirArchivoEvidencia(token, payload) {
    return requestJson('/evidencias/archivo', {
      method: 'POST',
      token,
      body: payload,
    });
  },

  getTablero(token, targetId) {
    return requestJson(`/tablero/${encodeURIComponent(targetId)}`, { token });
  },

  getCumplimiento(token, evaluacionId) {
    return requestJson(`/evaluaciones/${encodeURIComponent(evaluacionId)}/cumplimiento`, {
      token,
    });
  },

  async descargarReporte(token, evaluacionId, formato = 'xlsx') {
    const res = await fetch(
      `${API_BASE}/reportes/${encodeURIComponent(evaluacionId)}/exportar?formato=${encodeURIComponent(formato)}`,
      {
        method: 'GET',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      },
    );

    if (!res.ok) {
      let msg = `No se pudo exportar el reporte (${res.status})`;
      try {
        const errJson = await res.json();
        if (errJson?.error?.message) msg = errJson.error.message;
      } catch {
        // fallback message
      }
      throw new Error(msg);
    }

    const blob = await res.blob();
    const disp = res.headers.get('Content-Disposition') || '';
    const match = /filename="([^"]+)"/i.exec(disp);
    const filename = match ? match[1] : `reporte-iso-29110.${formato}`;

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return filename;
  },

  // --- Módulo M7: Administración (RF-15 · ISO-11) ---
  adminCrearFamilia(token, body) {
    return requestJson('/admin/familias', { method: 'POST', token, body });
  },

  adminActualizarFamilia(token, id, body) {
    return requestJson(`/admin/familias/${encodeURIComponent(id)}`, {
      method: 'PUT',
      token,
      body,
    });
  },

  adminEliminarFamilia(token, id) {
    return requestJson(`/admin/familias/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      token,
    });
  },

  adminCrearNorma(token, body) {
    return requestJson('/admin/normas', { method: 'POST', token, body });
  },

  adminActualizarNorma(token, id, body) {
    return requestJson(`/admin/normas/${encodeURIComponent(id)}`, {
      method: 'PUT',
      token,
      body,
    });
  },

  adminEliminarNorma(token, id) {
    return requestJson(`/admin/normas/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      token,
    });
  },

  adminGetApartados(token, normaId) {
    return requestJson(`/admin/normas/${encodeURIComponent(normaId)}/apartados`, {
      token,
    });
  },

  adminCrearApartado(token, body) {
    return requestJson('/admin/apartados', { method: 'POST', token, body });
  },

  adminActualizarApartado(token, id, body) {
    return requestJson(`/admin/apartados/${encodeURIComponent(id)}`, {
      method: 'PUT',
      token,
      body,
    });
  },

  adminEliminarApartado(token, id) {
    return requestJson(`/admin/apartados/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      token,
    });
  },

  adminCrearItem(token, body) {
    return requestJson('/admin/items', { method: 'POST', token, body });
  },

  adminActualizarItem(token, id, body) {
    return requestJson(`/admin/items/${encodeURIComponent(id)}`, {
      method: 'PUT',
      token,
      body,
    });
  },

  adminEliminarItem(token, id) {
    return requestJson(`/admin/items/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      token,
    });
  },

  adminGetUsuarios(token) {
    return requestJson('/admin/usuarios', { token });
  },

  adminCrearUsuario(token, body) {
    return requestJson('/admin/usuarios', { method: 'POST', token, body });
  },

  adminActualizarUsuario(token, id, body) {
    return requestJson(`/admin/usuarios/${encodeURIComponent(id)}`, {
      method: 'PUT',
      token,
      body,
    });
  },

  adminEliminarUsuario(token, id) {
    return requestJson(`/admin/usuarios/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      token,
    });
  },
};
