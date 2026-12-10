import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  ExternalServiceError,
  NotFoundError,
  ValidationError,
} from '../../domain/errors/DomainError';
import { AppEnvConfig } from '../supabase/env';
import { createSupabaseDataClient } from '../supabase/supabaseClient';

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

const EXTENSIONES_PERMITIDAS = new Map<string, string>([
  ['.pdf', 'application/pdf'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'],
  ['.txt', 'text/plain; charset=utf-8'],
  ['.md', 'text/markdown; charset=utf-8'],
  ['.csv', 'text/csv; charset=utf-8'],
  [
    '.docx',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ],
  ['.doc', 'application/msword'],
  [
    '.xlsx',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ],
]);

export interface GuardarArchivoEvidenciaInput {
  nombreArchivo: string;
  mimeType?: string;
  contenidoBase64: string;
  organizacionId?: string;
}

export interface ArchivoEvidenciaGuardado {
  id: string;
  nombreArchivo: string;
  mimeType: string;
  tamanoBytes: number;
  ruta: string;
  almacenamiento: 'local' | 'supabase';
}

export interface ArchivoEvidenciaDescarga {
  buffer: Buffer;
  mimeType: string;
  nombreArchivo: string;
}

export class EvidenciaStorageService {
  private readonly localDir: string;

  constructor(
    private readonly envConfig: AppEnvConfig,
    customLocalDir?: string,
  ) {
    const baseDir = process.env.VERCEL ? os.tmpdir() : process.cwd();
    this.localDir =
      customLocalDir ?? path.resolve(baseDir, '.local-evidencias');
  }

  public async guardarArchivo(
    input: GuardarArchivoEvidenciaInput,
  ): Promise<ArchivoEvidenciaGuardado> {
    const nombreOriginal = (input.nombreArchivo || '').trim();
    if (!nombreOriginal) {
      throw new ValidationError('Debe indicar el nombre del archivo de evidencia.');
    }

    const ext = path.extname(nombreOriginal).toLowerCase();
    const mimePermitido = EXTENSIONES_PERMITIDAS.get(ext);
    if (!mimePermitido) {
      throw new ValidationError(
        `Tipo de archivo no permitido ("${ext || 'sin extensión'}"). Formatos aceptados: PDF, DOCX, PNG, JPG, WEBP, TXT, CSV, XLSX.`,
      );
    }

    const base64Limpio = this.limpiarBase64(input.contenidoBase64);
    if (!base64Limpio) {
      throw new ValidationError('El contenido del archivo en base64 está vacío.');
    }

    const buffer = Buffer.from(base64Limpio, 'base64');
    if (buffer.length === 0) {
      throw new ValidationError('El archivo adjunto no contiene datos válidos.');
    }
    if (buffer.length > MAX_BYTES) {
      throw new ValidationError(
        'El archivo supera el tamaño máximo permitido de 5 MB.',
      );
    }

    const nombreSeguro = this.sanitizarNombre(nombreOriginal, ext);
    const id = `${crypto.randomUUID()}-${nombreSeguro}`;
    const mimeType =
      typeof input.mimeType === 'string' && input.mimeType.trim()
        ? input.mimeType.trim()
        : mimePermitido;

    // Si estamos en modo Supabase y tenemos credenciales configuradas, intentamos subir al bucket 'evidencias'
    if (
      this.envConfig.dataSource === 'supabase' &&
      this.envConfig.supabaseUrl &&
      (this.envConfig.supabaseServiceRoleKey || this.envConfig.supabaseAnonKey)
    ) {
      try {
        const db = createSupabaseDataClient(this.envConfig);
        const prefijo = input.organizacionId
          ? input.organizacionId.replace(/[^a-zA-Z0-9-]/g, '')
          : 'general';
        const objectPath = `${prefijo}/${id}`;

        const bucket = this.envConfig.storageBucket || 'evidencias';
        const { error: uploadError } = await db.storage
          .from(bucket)
          .upload(objectPath, buffer, {
            contentType: mimeType,
            upsert: false,
          });

        if (!uploadError) {
          // El bucket 'evidencias' es privado (03_storage_bucket.sql): emitimos URL firmada válida por 30 días
          const { data: signed, error: signError } = await db.storage
            .from(bucket)
            .createSignedUrl(objectPath, 60 * 60 * 24 * 30);
          const urlFinal =
            !signError && signed?.signedUrl
              ? signed.signedUrl
              : db.storage.from(bucket).getPublicUrl(objectPath).data?.publicUrl;

          if (urlFinal) {
            return {
              id,
              nombreArchivo: nombreOriginal,
              mimeType,
              tamanoBytes: buffer.length,
              ruta: urlFinal,
              almacenamiento: 'supabase',
            };
          }
        }

        if (process.env.VERCEL) {
          throw new ExternalServiceError(
            `Error al subir evidencia al bucket "${bucket}" en Supabase Storage: ${uploadError?.message ?? 'no se pudo generar la URL firmada'}.`,
          );
        }
      } catch (err) {
        if (err instanceof ExternalServiceError) {
          throw err;
        }
        if (process.env.VERCEL) {
          throw new ExternalServiceError(
            `Error al conectar con Supabase Storage en Vercel: ${err instanceof Error ? err.message : 'fallo inesperado'}.`,
          );
        }
        // Respaldo automático en almacenamiento local del servidor si el bucket aún no está configurado
      }
    }

    if (!fs.existsSync(this.localDir)) {
      fs.mkdirSync(this.localDir, { recursive: true });
    }

    const targetPath = path.join(this.localDir, id);
    fs.writeFileSync(targetPath, buffer);
    fs.writeFileSync(
      `${targetPath}.meta.json`,
      JSON.stringify({ nombreArchivo: nombreOriginal, mimeType }),
      'utf-8',
    );

    return {
      id,
      nombreArchivo: nombreOriginal,
      mimeType,
      tamanoBytes: buffer.length,
      ruta: `/api/evidencias/archivos/${encodeURIComponent(id)}`,
      almacenamiento: 'local',
    };
  }

  public obtenerArchivoLocal(rawArchivoId: string): ArchivoEvidenciaDescarga {
    const archivoId = (rawArchivoId || '').trim();
    if (!/^[a-f0-9-]{36}-[a-zA-Z0-9._-]+$/.test(archivoId)) {
      throw new ValidationError('Identificador de archivo de evidencia inválido.');
    }

    const fullPath = path.join(this.localDir, archivoId);
    const resolved = path.resolve(fullPath);
    const baseResolved = path.resolve(this.localDir);
    if (!resolved.startsWith(baseResolved + path.sep) || !fs.existsSync(resolved)) {
      throw new NotFoundError('No se encontró el archivo de evidencia solicitado.');
    }

    let nombreArchivo = archivoId.slice(37);
    let mimeType =
      EXTENSIONES_PERMITIDAS.get(path.extname(archivoId).toLowerCase()) ??
      'application/octet-stream';

    const metaPath = `${resolved}.meta.json`;
    if (fs.existsSync(metaPath)) {
      try {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8')) as {
          nombreArchivo?: string;
          mimeType?: string;
        };
        if (meta.nombreArchivo) nombreArchivo = meta.nombreArchivo;
        if (meta.mimeType) mimeType = meta.mimeType;
      } catch {
        // usar valores por defecto
      }
    }

    return {
      buffer: fs.readFileSync(resolved),
      mimeType,
      nombreArchivo,
    };
  }

  private limpiarBase64(raw: string): string {
    if (typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    const commaIdx = trimmed.indexOf('base64,');
    return commaIdx >= 0 ? trimmed.slice(commaIdx + 7).trim() : trimmed;
  }

  private sanitizarNombre(nombre: string, ext: string): string {
    const base = path
      .basename(nombre, ext)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9._-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 64);
    return `${base || 'evidencia'}${ext}`;
  }
}
