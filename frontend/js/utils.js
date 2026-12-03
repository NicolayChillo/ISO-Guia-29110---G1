// ============================================================================
// ISO-GUÍA 29110 — DOMAIN UTILITIES & SAFE RENDERING (OWASP-SAFE)
// ============================================================================

export const TIPOS_DOCUMENTO = {
  vision_general: {
    label: 'Visión general',
    short: 'VISIÓN GENERAL',
    desc: 'Conceptos, características VSE y vocabulario común para todos los interesados.',
  },
  perfiles: {
    label: 'Perfiles («qué hacer»)',
    short: 'PERFILES',
    desc: 'Marco, taxonomía y requisitos normativos de los perfiles genéricos.',
  },
  evaluacion_certificacion: {
    label: 'Evaluación y certificación',
    short: 'EVALUACIÓN',
    desc: 'Guías de evaluación de procesos y esquema de certificación de conformidad.',
  },
  guias: {
    label: 'Guías («cómo hacerlo»)',
    short: 'GUÍAS',
    desc: 'Guías prácticas de gestión, ingeniería de software, servicios, agilidad y sistemas.',
  },
};

export const ROLES_VSE = [
  { code: 'GP', name: 'Gestor del Proyecto', focus: 'Planificación, seguimiento, cambios y cierre (GP.1–GP.4)' },
  { code: 'LT', name: 'Líder Técnico', focus: 'Decisiones técnicas, arquitectura, backups y entrega' },
  { code: 'AN', name: 'Analista', focus: 'Elicitación, especificación y validación de requisitos (IS.2)' },
  { code: 'DIS', name: 'Diseñador', focus: 'Diseño arquitectónico, detallado y trazabilidad (IS.3)' },
  { code: 'PR', name: 'Programador', focus: 'Construcción de componentes y pruebas unitarias (IS.4–IS.5)' },
  { code: 'ET', name: 'Equipo de Trabajo', focus: 'Revisiones, actas, integración y pruebas (GP.2, IS.1, IS.5)' },
  { code: 'CL', name: 'Cliente', focus: 'Validación de requisitos, cambios y aceptación final (CL)' },
];

export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function safeHref(url) {
  if (typeof url !== 'string') return '#';
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^\/api\/evidencias\/archivos\/[a-zA-Z0-9._%-]+$/.test(trimmed)) {
    return trimmed;
  }
  return '#';
}

export function formatFecha(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('es-EC', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

export function formatAccesoBadge(norma) {
  const tipo = norma?.tipoAcceso || 'catalogo_iso';
  if (tipo === 'gratuito') {
    return { text: 'GRATUITO · ISO PAS', isFree: true };
  }
  if (tipo === 'institucional') {
    return { text: 'INSTITUCIONAL', isFree: true };
  }
  if (tipo === 'de_pago') {
    return { text: 'DE PAGO · CATÁLOGO ISO', isFree: false };
  }
  return { text: 'CATÁLOGO ISO', isFree: false };
}

/**
 * Réplica exacta en cliente de CalculadoraCumplimiento (Sección 4.5 y Tabla 4)
 * para feedback instantáneo antes de persistir en el backend.
 */
export function calcularCumplimientoLocal(totalItems, respuestasArray) {
  const total = Math.max(0, Number(totalItems) || 0);
  let cumple = 0;
  let parcial = 0;
  let noCumple = 0;
  let noAplica = 0;

  for (const r of respuestasArray) {
    if (r.valor === 'C') cumple += 1;
    else if (r.valor === 'P') parcial += 1;
    else if (r.valor === 'NC') noCumple += 1;
    else if (r.valor === 'NA') noAplica += 1;
  }

  const evaluados = cumple + parcial + noCumple + noAplica;
  const sinResponder = Math.max(0, total - evaluados);
  const aplicables = Math.max(0, total - noAplica);
  const avanceRevisionPorcentaje =
    total === 0 ? 0 : Math.round((evaluados / total) * 10000) / 100;

  if (total === 0 || evaluados === 0) {
    return {
      totalItems: total,
      aplicables,
      evaluados,
      sinResponder,
      cumple,
      parcial,
      noCumple,
      noAplica,
      porcentaje: 0,
      avanceRevisionPorcentaje,
      estado: 'No iniciado',
    };
  }

  if (aplicables === 0) {
    return {
      totalItems: total,
      aplicables: 0,
      evaluados,
      sinResponder,
      cumple,
      parcial,
      noCumple,
      noAplica,
      porcentaje: 0,
      avanceRevisionPorcentaje,
      estado: 'No evaluable',
    };
  }

  const exacto = ((cumple + 0.5 * parcial) / aplicables) * 100;
  let estado = 'En inicio';
  if (cumple === aplicables && exacto >= 100) estado = 'Conforme';
  else if (exacto >= 80) estado = 'Casi conforme';
  else if (exacto >= 40) estado = 'En progreso';

  return {
    totalItems: total,
    aplicables,
    evaluados,
    sinResponder,
    cumple,
    parcial,
    noCumple,
    noAplica,
    porcentaje: Math.round(exacto * 100) / 100,
    avanceRevisionPorcentaje,
    estado,
  };
}

export function estadoBadgeClass(estado) {
  switch (estado) {
    case 'Conforme':
      return 'st-conforme';
    case 'Casi conforme':
      return 'st-casi';
    case 'En progreso':
      return 'st-progreso';
    case 'En inicio':
      return 'st-inicio';
    default:
      return 'st-neutro';
  }
}

export function showToast(message, isError = false) {
  const region = document.getElementById('toast-region');
  if (!region) return;
  const el = document.createElement('div');
  el.className = `toast${isError ? ' is-error' : ''}`;
  el.textContent = message;
  region.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 3800);
}
