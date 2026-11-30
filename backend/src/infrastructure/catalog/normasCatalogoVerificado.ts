import fs from 'node:fs';
import path from 'node:path';
import {
  NormaCatalogo,
  TipoAccesoNorma,
  TipoDocumentoNorma,
} from '../../domain/models/types';

export interface NormaJsonEntrada {
  codigo: string;
  titulo: string;
  edicion: string;
  grupo: string;
  audiencia: string;
  proposito: string;
  introduccion_equipo: string;
  enlace_oficial: string;
  enlace_enmienda?: string;
  tipo_acceso: string;
  fuente_citada: string;
}

interface ArchivoNormasJson {
  familia: string;
  descripcion: string;
  fecha_verificacion_enlaces?: string;
  normas: NormaJsonEntrada[];
}

let cachePorCodigo: Map<string, NormaJsonEntrada> | null = null;
let cacheArchivo: ArchivoNormasJson | null = null;

function localizarArchivoJson(): string | null {
  const candidatos = [
    path.resolve(__dirname, '../../../../supabase/seed/normas_29110.json'),
    path.resolve(process.cwd(), '../supabase/seed/normas_29110.json'),
    path.resolve(process.cwd(), 'supabase/seed/normas_29110.json'),
  ];

  for (const ruta of candidatos) {
    if (fs.existsSync(ruta)) {
      return ruta;
    }
  }
  return null;
}

export function cargarCatalogoVerificadoJson(): ArchivoNormasJson | null {
  if (cacheArchivo) return cacheArchivo;

  const ruta = localizarArchivoJson();
  if (!ruta) return null;

  try {
    const raw = fs.readFileSync(ruta, 'utf-8');
    cacheArchivo = JSON.parse(raw) as ArchivoNormasJson;
    cachePorCodigo = new Map(
      (cacheArchivo.normas ?? []).map((n) => [normalizarCodigo(n.codigo), n]),
    );
    return cacheArchivo;
  } catch {
    return null;
  }
}

export function normalizarCodigo(codigo: string): string {
  return codigo.trim().toUpperCase().replace(/^ISO\/IEC\s+/i, '');
}

export function mapearGrupoATipo(grupo: string): TipoDocumentoNorma {
  const g = grupo.toLowerCase();
  if (g.includes('visión') || g.includes('vision') || g.includes('vocabulario')) {
    return 'vision_general';
  }
  if (g.includes('perfil')) return 'perfiles';
  if (g.includes('evaluaci') || g.includes('certificaci')) {
    return 'evaluacion_certificacion';
  }
  return 'guias';
}

export function mapearTipoAccesoTexto(texto: string): TipoAccesoNorma {
  const t = texto.toLowerCase();
  if (t.includes('gratuito')) return 'gratuito';
  if (t.includes('institucional')) return 'institucional';
  if (t.includes('pago') || t.includes('chf')) return 'de_pago';
  return 'catalogo_iso';
}

export function enriquecerNormaConVerificado(norma: NormaCatalogo): NormaCatalogo {
  cargarCatalogoVerificadoJson();
  if (!cachePorCodigo) return norma;

  const ver = cachePorCodigo.get(normalizarCodigo(norma.codigo));
  if (!ver) return norma;

  const esEnlaceGenerico =
    !norma.enlaceOficial || norma.enlaceOficial.includes('iso.org/search.html');
  const esEdicionGenerica =
    !norma.edicion || norma.edicion.toLowerCase().includes('edición vigente');

  return {
    ...norma,
    titulo: esEdicionGenerica ? ver.titulo : norma.titulo,
    edicion: esEdicionGenerica ? ver.edicion : norma.edicion,
    tipo: esEdicionGenerica ? mapearGrupoATipo(ver.grupo) : norma.tipo,
    proposito: norma.proposito || ver.proposito,
    audiencia: norma.audiencia || ver.audiencia,
    introduccion: norma.introduccion || ver.introduccion_equipo,
    fuentesConsultadas:
      norma.fuentesConsultadas &&
      !norma.fuentesConsultadas.toLowerCase().includes('edición vigente')
        ? norma.fuentesConsultadas
        : `${ver.fuente_citada} — Catálogo oficial ISO (enlaces verificados ${cacheArchivo?.fecha_verificacion_enlaces ?? '2026-12-08'}).`,
    enlaceOficial: esEnlaceGenerico ? ver.enlace_oficial : norma.enlaceOficial,
    enlaceEnmienda: norma.enlaceEnmienda ?? ver.enlace_enmienda ?? null,
    tipoAcceso: esEnlaceGenerico
      ? mapearTipoAccesoTexto(ver.tipo_acceso)
      : norma.tipoAcceso,
    accesoDetalle: norma.accesoDetalle ?? ver.tipo_acceso,
  };
}
