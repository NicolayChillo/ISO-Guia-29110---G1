import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '../../domain/errors/DomainError';
import {
  ActualizarUsuarioAdminInput,
  ApartadoCatalogo,
  CrearUsuarioAdminInput,
  EnunciadoTrabajoCliente,
  EvaluacionConDetalles,
  EvidenciaDetalle,
  EvidenciaRegistroEntrada,
  FamiliaCatalogo,
  FiltroNormas,
  GuardarApartadoInput,
  GuardarFamiliaInput,
  GuardarItemInput,
  GuardarNormaInput,
  ItemNormaCatalogo,
  NormaCatalogo,
  OrganizacionResumen,
  RolVse,
  SesionAutenticada,
  UsuarioAdminDetalle,
  UsuarioPerfil,
} from '../../domain/models/types';
import {
  ActualizarEvaluacionPersistencia,
  CrearEvaluacionPersistencia,
  CrearOrganizacionPersistencia,
  IAdminRepository,
  IAuthGateway,
  IEvaluacionRepository,
  INormaRepository,
} from '../../domain/ports/repositories';
import { esAdministradorPlataforma } from '../../domain/services/AccesoOrganizacion';
import { CalculadoraCumplimiento } from '../../domain/services/CalculadoraCumplimiento';
import {
  cargarCatalogoVerificadoJson,
  mapearGrupoATipo,
  mapearTipoAccesoTexto,
  normalizarCodigo,
} from '../catalog/normasCatalogoVerificado';

interface CuentaLocal {
  perfil: UsuarioPerfil;
  passwordHash: string;
  activo: boolean;
  createdAt: string;
}

interface CatalogoPersistidoLocal {
  familias: FamiliaCatalogo[];
  normas: NormaCatalogo[];
  apartados: ApartadoCatalogo[];
  itemsPorNorma: Record<string, ItemNormaCatalogo[]>;
  cuentas: CuentaLocal[];
}

interface PersistenciaLocal {
  organizaciones: OrganizacionResumen[];
  evaluaciones: EvaluacionConDetalles[];
  asignacionesExtra: Record<string, Array<{ organizacionId: string; rolesVse: RolVse[] }>>;
  catalogoAdmin?: CatalogoPersistidoLocal;
}

function deterministicUuid(seed: string): string {
  const hex = crypto.createHash('sha256').update(seed).digest('hex');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    '4' + hex.slice(13, 16),
    ((parseInt(hex.slice(16, 18), 16) & 0x3f) | 0x80).toString(16).padStart(2, '0') +
      hex.slice(18, 20),
    hex.slice(20, 32),
  ].join('-');
}

function hashPassword(pwd: string): string {
  return crypto.createHash('sha256').update(`iso29110::${pwd}`).digest('hex');
}

function leerArchivoRelativo(relativo: string): string | null {
  const candidatos = [
    path.resolve(__dirname, '../../../../', relativo),
    path.resolve(process.cwd(), '../', relativo),
    path.resolve(process.cwd(), relativo),
  ];
  for (const p of candidatos) {
    if (fs.existsSync(p)) {
      return fs.readFileSync(p, 'utf-8');
    }
  }
  return null;
}

function parseSqlItemsPerfilBasico(normaId: string): ItemNormaCatalogo[] {
  const sql = leerArchivoRelativo('supabase/sql/05_seed_perfil_basico_5_1_2.sql');
  if (!sql) return [];

  const apartadosNombres = new Map<string, { nombre: string; proceso: string }>();
  const reAp = /\('([A-Z]+\.\d+)',\s*'([A-Z]+)',\s*'([^']+)'/g;
  let m: RegExpExecArray | null;
  while ((m = reAp.exec(sql)) !== null) {
    const apCode = m[1] ?? '';
    const proc = m[2] ?? '';
    const nom = m[3] ?? '';
    if (apCode) apartadosNombres.set(apCode, { proceso: proc, nombre: nom });
  }

  const items: ItemNormaCatalogo[] = [];
  const reItem =
    /\('([A-Z]+\.\d+)',\s*'([A-Z]+\.\d+\.\d+)',\s*'([^']+)',\s*'([^']+)',\s*'([^']+)',\s*ARRAY\[([^\]]+)\]::TEXT\[\],\s*(\d+)\)/g;
    let ord = 0;
    while ((m = reItem.exec(sql)) !== null) {
      ord += 1;
      const apCodigo = m[1] ?? '';
      const codigo = m[2] ?? '';
      const enunciado = m[3] ?? '';
      const producto = m[4] ?? null;
      const rolResp = m[5] ?? '';
      const rolesRaw = m[6] ?? '';
      const ordenSql = Number(m[7] ?? ord);
      const apInfo = apartadosNombres.get(apCodigo) ?? {
        proceso: apCodigo.split('.')[0] ?? 'GP',
        nombre: apCodigo,
      };
      const rolesVse = rolesRaw
        .split(',')
        .map((s) => s.replace(/['"\s]/g, '') as RolVse)
        .filter(Boolean);

      items.push({
        id: deterministicUuid(`item:${normaId}:${codigo}`),
        apartadoId: deterministicUuid(`apartado:${normaId}:${apCodigo}`),
        codigo,
        enunciado,
        productoEsperado: producto,
        rolResponsable: rolResp,
        rolesVse,
        apartadoCodigo: apCodigo,
        apartadoNombre: apInfo.nombre,
        proceso: apInfo.proceso,
        orden: ordenSql,
      });
    }

  return items;
}

function parseSqlItemsOtrasPartes(normasPorCodigo: Map<string, NormaCatalogo>): Map<string, ItemNormaCatalogo[]> {
  const mapa = new Map<string, ItemNormaCatalogo[]>();
  const sql = leerArchivoRelativo('supabase/sql/06_seed_items_otras_partes.sql');
  if (!sql) return mapa;

  const reItem =
    /\('(ISO\/IEC [^']+)',\s*'([^']+)',\s*'([^']+)',\s*'([^']+)',\s*'([^']+)',\s*ARRAY\[([^\]]+)\]::TEXT\[\],\s*(\d+)\)/g;
  let m: RegExpExecArray | null;
  while ((m = reItem.exec(sql)) !== null) {
    const normaCodigo = m[1] ?? '';
    const codigo = m[2] ?? '';
    const enunciado = m[3] ?? '';
    const producto = m[4] ?? null;
    const rolResp = m[5] ?? '';
    const rolesRaw = m[6] ?? '';
    const norma = normasPorCodigo.get(normalizarCodigo(normaCodigo));
    if (!norma) continue;

    const rolesVse = rolesRaw
      .split(',')
      .map((s) => s.replace(/['"\s]/g, '') as RolVse)
      .filter(Boolean);

    const lista = mapa.get(norma.id) ?? [];
    lista.push({
      id: deterministicUuid(`item:${norma.id}:${codigo}`),
      apartadoId: deterministicUuid(`apartado:${norma.id}:VER`),
      codigo,
      enunciado,
      productoEsperado: producto,
      rolResponsable: rolResp,
      rolesVse,
      apartadoCodigo: 'VER',
      apartadoNombre: norma.titulo,
      proceso: 'VER',
      orden: Number(m[7] ?? lista.length + 1),
    });
    mapa.set(norma.id, lista);
  }

  return mapa;
}

function parseSqlDetallesNormas(): Map<
  string,
  { contenidoPrincipal: string; perfilesRelacionados: string; normasVinculadas: string }
> {
  const mapa = new Map<
    string,
    { contenidoPrincipal: string; perfilesRelacionados: string; normasVinculadas: string }
  >();
  const sql = leerArchivoRelativo('supabase/sql/04_seed_familia_normas.sql');
  if (!sql) return mapa;

  const bloques = sql.split(/\n\s*\(\s*\n\s*'ISO\/IEC /);
  for (let i = 1; i < bloques.length; i += 1) {
    const bloque = "'ISO/IEC " + (bloques[i] ?? '');
    const cadenas: string[] = [];
    const reStr = /'((?:[^']|'')*)'/g;
    let m: RegExpExecArray | null;
    while ((m = reStr.exec(bloque)) !== null && cadenas.length < 13) {
      cadenas.push((m[1] ?? '').replace(/''/g, "'"));
    }
    if (cadenas.length >= 10) {
      const codigo = normalizarCodigo(cadenas[0] ?? '');
      mapa.set(codigo, {
        contenidoPrincipal: cadenas[7] ?? '',
        perfilesRelacionados: cadenas[8] ?? '',
        normasVinculadas: cadenas[9] ?? '',
      });
    }
  }
  return mapa;
}

export class LocalSeedStore
  implements IAuthGateway, INormaRepository, IEvaluacionRepository, IAdminRepository
{
  private familias: FamiliaCatalogo[];
  private normas: NormaCatalogo[];
  private readonly apartadosPorNorma = new Map<string, ApartadoCatalogo[]>();
  private readonly itemsPorNorma: Map<string, ItemNormaCatalogo[]>;
  private cuentas: CuentaLocal[];
  private readonly tokensActivos = new Map<string, string>();
  private readonly storagePath: string;
  private estado: PersistenciaLocal;

  constructor(storagePath?: string) {
    this.storagePath =
      storagePath ?? path.resolve(process.cwd(), '.local-data.json');

    const familiaId = deterministicUuid('familia:ISO/IEC 29110');
    const jsonData = cargarCatalogoVerificadoJson();
    const sqlDetalles = parseSqlDetallesNormas();

    this.familias = [
      {
        id: familiaId,
        codigo: jsonData?.familia ?? 'ISO/IEC 29110',
        nombre:
          'Ingeniería de sistemas y software — Perfiles de ciclo de vida para entidades muy pequeñas (VSE)',
        descripcion:
          jsonData?.descripcion ??
          'Perfiles de ciclo de vida para entidades muy pequeñas (VSE) de hasta 25 personas.',
      },
    ];

    this.normas = (jsonData?.normas ?? []).map((n, index) => {
      const normKey = normalizarCodigo(n.codigo);
      const extra = sqlDetalles.get(normKey);
      return {
        id: deterministicUuid(`norma:${normKey}`),
        familiaId,
        familiaNombre: 'ISO/IEC 29110',
        codigo: n.codigo,
        titulo: n.titulo,
        edicion: n.edicion,
        tipo: mapearGrupoATipo(n.grupo),
        proposito: n.proposito,
        audiencia: n.audiencia,
        introduccion: n.introduccion_equipo,
        contenidoPrincipal: extra?.contenidoPrincipal ?? n.proposito,
        perfilesRelacionados: extra?.perfilesRelacionados ?? n.grupo,
        normasVinculadas: extra?.normasVinculadas ?? 'ISO/IEC 29110-1-1, ISO/IEC 29110-4-1',
        fuentesConsultadas: `${n.fuente_citada} — Catálogo oficial ISO (verificado ${jsonData?.fecha_verificacion_enlaces ?? '2026-12-08'}).`,
        enlaceOficial: n.enlace_oficial,
        enlaceEnmienda: n.enlace_enmienda ?? null,
        tipoAcceso: mapearTipoAccesoTexto(n.tipo_acceso),
        accesoDetalle: n.tipo_acceso,
        orden: index + 1,
      };
    });

    const normasPorCodigo = new Map(
      this.normas.map((n) => [normalizarCodigo(n.codigo), n]),
    );
    this.itemsPorNorma = parseSqlItemsOtrasPartes(normasPorCodigo);

    const perfilBasico = normasPorCodigo.get('29110-5-1-2');
    if (perfilBasico) {
      this.itemsPorNorma.set(
        perfilBasico.id,
        parseSqlItemsPerfilBasico(perfilBasico.id),
      );
    }

    for (const [normaId, listaItems] of this.itemsPorNorma.entries()) {
      const vistos = new Map<string, ApartadoCatalogo>();
      let ordAp = 0;
      for (const it of listaItems) {
        const apId =
          it.apartadoId ?? deterministicUuid(`apartado:${normaId}:${it.apartadoCodigo}`);
        it.apartadoId = apId;
        if (!vistos.has(apId)) {
          ordAp += 1;
          vistos.set(apId, {
            id: apId,
            normaId,
            codigo: it.apartadoCodigo,
            proceso: it.proceso,
            nombre: it.apartadoNombre,
            descripcion: null,
            orden: ordAp,
          });
        }
      }
      this.apartadosPorNorma.set(normaId, Array.from(vistos.values()));
    }

    const orgFincaId = deterministicUuid('org:finca-jirah');
    const orgTurnoId = deterministicUuid('org:turno-salud');

    this.cuentas = [
      {
        perfil: {
          id: deterministicUuid('user:docente'),
          nombre: 'Ing. Diego Gamboa Mgtr. (Docente · Evaluador VSE)',
          correo: 'docente@espe.edu.ec',
          rol: 'evaluador',
          rolVsePredeterminado: 'GP',
          organizaciones: [
            {
              organizacionId: orgFincaId,
              rolesVse: ['GP', 'LT', 'AN', 'DIS', 'PR', 'ET', 'CL'],
            },
            {
              organizacionId: orgTurnoId,
              rolesVse: ['GP', 'LT', 'AN', 'DIS', 'PR', 'ET', 'CL'],
            },
          ],
        },
        passwordHash: hashPassword('Espe2026!'),
        activo: true,
        createdAt: '2026-11-28T11:55:00.000Z',
      },
      {
        perfil: {
          id: deterministicUuid('user:admin'),
          nombre: 'Nicolay Chillo (Admin · GP/AN)',
          correo: 'admin@espe.edu.ec',
          rol: 'administrador',
          rolVsePredeterminado: 'GP',
          organizaciones: [
            {
              organizacionId: orgFincaId,
              rolesVse: ['GP', 'LT', 'AN', 'DIS', 'PR', 'ET', 'CL'],
            },
            {
              organizacionId: orgTurnoId,
              rolesVse: ['GP', 'LT', 'AN', 'DIS', 'PR', 'ET', 'CL'],
            },
          ],
        },
        passwordHash: hashPassword('Espe2026!'),
        activo: true,
        createdAt: '2026-11-28T12:00:00.000Z',
      },
      {
        perfil: {
          id: deterministicUuid('user:evaluador'),
          nombre: 'Ariel Morillo (Evaluador · PR/ET)',
          correo: 'evaluador@espe.edu.ec',
          rol: 'evaluador',
          rolVsePredeterminado: 'PR',
          organizaciones: [
            {
              organizacionId: orgFincaId,
              rolesVse: ['GP', 'LT', 'AN', 'DIS', 'PR', 'ET'],
            },
            {
              organizacionId: orgTurnoId,
              rolesVse: ['AN', 'PR', 'ET'],
            },
          ],
        },
        passwordHash: hashPassword('Espe2026!'),
        activo: true,
        createdAt: '2026-11-28T12:05:00.000Z',
      },
      {
        perfil: {
          id: deterministicUuid('user:gp'),
          nombre: 'Nicolay Chillo (GP / AN · Gestión y Análisis)',
          correo: 'gp@espe.edu.ec',
          rol: 'evaluador',
          rolVsePredeterminado: 'GP',
          organizaciones: [
            {
              organizacionId: orgFincaId,
              rolesVse: ['GP', 'AN'],
            },
            {
              organizacionId: orgTurnoId,
              rolesVse: ['GP', 'AN'],
            },
          ],
        },
        passwordHash: hashPassword('Espe2026!'),
        activo: true,
        createdAt: '2026-11-28T12:12:00.000Z',
      },
      {
        perfil: {
          id: deterministicUuid('user:lt'),
          nombre: 'Justin Villarroel (LT / DIS · Líder Técnico y Diseño)',
          correo: 'lt@espe.edu.ec',
          rol: 'evaluador',
          rolVsePredeterminado: 'LT',
          organizaciones: [
            {
              organizacionId: orgFincaId,
              rolesVse: ['LT', 'DIS'],
            },
            {
              organizacionId: orgTurnoId,
              rolesVse: ['LT', 'DIS'],
            },
          ],
        },
        passwordHash: hashPassword('Espe2026!'),
        activo: true,
        createdAt: '2026-11-28T12:14:00.000Z',
      },
      {
        perfil: {
          id: deterministicUuid('user:pr'),
          nombre: 'Ariel Morillo (PR / ET · Programación y Pruebas)',
          correo: 'pr@espe.edu.ec',
          rol: 'evaluador',
          rolVsePredeterminado: 'PR',
          organizaciones: [
            {
              organizacionId: orgFincaId,
              rolesVse: ['PR', 'ET'],
            },
            {
              organizacionId: orgTurnoId,
              rolesVse: ['PR', 'ET'],
            },
          ],
        },
        passwordHash: hashPassword('Espe2026!'),
        activo: true,
        createdAt: '2026-11-28T12:16:00.000Z',
      },
      {
        perfil: {
          id: deterministicUuid('user:et'),
          nombre: 'Kenny Gavilanez (ET / PR · Pruebas y QA)',
          correo: 'et@espe.edu.ec',
          rol: 'evaluador',
          rolVsePredeterminado: 'ET',
          organizaciones: [
            {
              organizacionId: orgFincaId,
              rolesVse: ['ET', 'PR'],
            },
            {
              organizacionId: orgTurnoId,
              rolesVse: ['ET', 'PR'],
            },
          ],
        },
        passwordHash: hashPassword('Espe2026!'),
        activo: true,
        createdAt: '2026-11-28T12:18:00.000Z',
      },
      {
        perfil: {
          id: deterministicUuid('user:cliente'),
          nombre: 'Cliente Finca JIRAH (Consultor · CL)',
          correo: 'cliente@fincajirah.ec',
          rol: 'consultor',
          rolVsePredeterminado: 'CL',
          organizaciones: [
            {
              organizacionId: orgFincaId,
              rolesVse: ['CL'],
            },
          ],
        },
        passwordHash: hashPassword('Espe2026!'),
        activo: true,
        createdAt: '2026-11-28T12:10:00.000Z',
      },
    ];

    this.estado = this.cargarOInicializarEstado(orgFincaId, orgTurnoId, perfilBasico);
    this.restaurarCatalogoAdminSiExiste();
  }

  private restaurarCatalogoAdminSiExiste(): void {
    const snap = this.estado.catalogoAdmin;
    if (!snap) return;
    if (Array.isArray(snap.familias) && snap.familias.length > 0) {
      this.familias = snap.familias;
    }
    if (Array.isArray(snap.normas) && snap.normas.length > 0) {
      this.normas = snap.normas;
    }
    if (Array.isArray(snap.apartados)) {
      this.apartadosPorNorma.clear();
      for (const ap of snap.apartados) {
        const list = this.apartadosPorNorma.get(ap.normaId) ?? [];
        list.push(ap);
        this.apartadosPorNorma.set(ap.normaId, list);
      }
    }
    if (snap.itemsPorNorma && typeof snap.itemsPorNorma === 'object') {
      this.itemsPorNorma.clear();
      for (const [normaId, lista] of Object.entries(snap.itemsPorNorma)) {
        this.itemsPorNorma.set(normaId, lista);
      }
    }
    if (Array.isArray(snap.cuentas) && snap.cuentas.length > 0) {
      const defaultsPorCorreo = new Map(
        this.cuentas.map((c) => [c.perfil.correo.toLowerCase(), c]),
      );
      const existentes = new Set(
        snap.cuentas.map((c) => c.perfil.correo.toLowerCase()),
      );
      this.cuentas = [...snap.cuentas];
      for (const [correo, cuentaBase] of defaultsPorCorreo.entries()) {
        if (!existentes.has(correo)) {
          this.cuentas.push(cuentaBase);
        }
      }
    }
  }

  private persistirCatalogoAdmin(): void {
    const apartados: ApartadoCatalogo[] = [];
    for (const lista of this.apartadosPorNorma.values()) {
      apartados.push(...lista);
    }
    const itemsObj: Record<string, ItemNormaCatalogo[]> = {};
    for (const [normaId, lista] of this.itemsPorNorma.entries()) {
      itemsObj[normaId] = lista;
    }
    this.estado.catalogoAdmin = {
      familias: this.familias,
      normas: this.normas,
      apartados,
      itemsPorNorma: itemsObj,
      cuentas: this.cuentas,
    };
    this.guardarEstado();
  }

  private cargarOInicializarEstado(
    orgFincaId: string,
    orgTurnoId: string,
    perfilBasico: NormaCatalogo | undefined,
  ): PersistenciaLocal {
    if (fs.existsSync(this.storagePath)) {
      try {
        const parsed = JSON.parse(
          fs.readFileSync(this.storagePath, 'utf-8'),
        ) as PersistenciaLocal;
        if (Array.isArray(parsed.organizaciones) && Array.isArray(parsed.evaluaciones)) {
          return parsed;
        }
      } catch {
        // Re-crear si el JSON local estaba corrupto
      }
    }

    const organizaciones: OrganizacionResumen[] = [
      {
        id: orgFincaId,
        nombre: 'Finca JIRAH — Sistema Agrícola',
        numeroPersonas: 4,
        perfilObjetivo: 'Perfil Básico (ISO/IEC 29110-5-1-2)',
        descripcion:
          'Organización VSE de ejemplo evaluada con el Perfil Básico de ingeniería de software.',
      },
      {
        id: orgTurnoId,
        nombre: 'TurnoSalud — Clínica Sangolquí',
        numeroPersonas: 6,
        perfilObjetivo: 'Perfil Básico (ISO/IEC 29110-5-1-2)',
        descripcion:
          'VSE ecuatoriana de 6 integrantes para plataforma web de agendamiento clínico.',
      },
    ];

    const evaluaciones: EvaluacionConDetalles[] = [];
    if (perfilBasico) {
      const itemsBasico = this.itemsPorNorma.get(perfilBasico.id) ?? [];
      const calc = new CalculadoraCumplimiento();
      const eval1Id = deterministicUuid('eval:finca-jirah:corte-1');
      const eval2Id = deterministicUuid('eval:finca-jirah:corte-2');

      const construirRespuestas = (
        evalId: string,
        corte: 1 | 2,
      ): EvaluacionConDetalles['respuestas'] =>
        itemsBasico.map((item, idx) => {
          let valor: 'C' | 'P' | 'NC' | 'NA' = 'C';
          if (corte === 1) {
            if (idx % 7 === 0) valor = 'NC';
            else if (idx % 4 === 0) valor = 'P';
            else if (idx === itemsBasico.length - 1) valor = 'NA';
          } else {
            if (idx === 6 || idx === 22) valor = 'NC';
            else if (idx === 10 || idx === 18 || idx === 31 || idx === 37) valor = 'P';
            else if (idx === itemsBasico.length - 1) valor = 'NA';
          }
          const respId = deterministicUuid(`resp:${evalId}:${item.codigo}`);
          const rol = item.rolesVse[0] ?? 'GP';
          return {
            id: respId,
            itemId: item.id,
            valor,
            estadoTrabajo:
              valor === 'C'
                ? 'aprobado'
                : valor === 'P'
                  ? 'validacion_pendiente'
                  : valor === 'NC'
                    ? 'observado'
                    : 'aprobado',
            observacion:
              valor === 'C'
                ? `Evidencia verificada conforme a ${item.productoEsperado ?? item.codigo}.`
                : valor === 'P'
                  ? `Producto ${item.productoEsperado ?? item.codigo} creado, falta firma formal o actualización final.`
                  : valor === 'NC'
                    ? `Brecha detectada: aún no existe evidencia formal de ${item.productoEsperado ?? item.codigo}.`
                    : 'No aplica en el alcance actual del proyecto.',
            accionMejora:
              valor === 'NC' || valor === 'P'
                ? `Completar y validar ${item.productoEsperado ?? item.codigo} con el rol ${item.rolResponsable}.`
                : null,
            responsable:
              rol === 'GP' || rol === 'AN'
                ? 'Nicolay Chillo'
                : rol === 'LT' || rol === 'DIS'
                  ? 'Justin Villarroel'
                  : rol === 'PR'
                    ? 'Ariel Morillo'
                    : 'Kenny Gavilanez',
            rolAportante: rol,
            validadoPorCliente: valor === 'C',
            fecha:
              corte === 1
                ? '2026-11-30T15:00:00.000Z'
                : '2026-12-08T18:30:00.000Z',
            evidencias:
              valor === 'C' || valor === 'P'
                ? [
                    {
                      id: deterministicUuid(`ev:${respId}`),
                      respuestaId: respId,
                      tipo: 'enlace',
                      ruta: `https://github.com/NicolayChillo/ISO-Guia-29110---G1#evidencia-${item.codigo.toLowerCase()}`,
                      descripcion: item.productoEsperado ?? `Respaldo ${item.codigo}`,
                      version: corte === 1 ? 'v1.0' : 'v1.1',
                      nombreArchivo: null,
                      rolAutor: rol,
                      createdAt:
                        corte === 1
                          ? '2026-11-30T14:45:00.000Z'
                          : '2026-12-08T18:15:00.000Z',
                    },
                  ]
                : [],
          };
        });

      const r1 = construirRespuestas(eval1Id, 1);
      const m1 = calc.calcular({ totalItems: itemsBasico.length, respuestas: r1 });
      const r2 = construirRespuestas(eval2Id, 2);
      const m2 = calc.calcular({ totalItems: itemsBasico.length, respuestas: r2 });

      const evaluadorDemoId = this.cuentas[1]?.perfil.id ?? deterministicUuid('user:evaluador');
      evaluaciones.push(
        {
          id: eval2Id,
          organizacionId: orgFincaId,
          normaId: perfilBasico.id,
          normaCodigo: perfilBasico.codigo,
          normaTitulo: perfilBasico.titulo,
          normaEdicion: perfilBasico.edicion,
          evaluadorId: evaluadorDemoId,
          fecha: '2026-12-08T18:30:00.000Z',
          porcentaje: m2.porcentaje,
          estado: m2.estado,
          estadoCiclo: 'cerrada',
          observacionGeneral:
            'Segunda evaluación (corte parcial publicado) tras integrar pruebas y evidencias GP/IS.',
          respuestas: r2,
        },
        {
          id: eval1Id,
          organizacionId: orgFincaId,
          normaId: perfilBasico.id,
          normaCodigo: perfilBasico.codigo,
          normaTitulo: perfilBasico.titulo,
          normaEdicion: perfilBasico.edicion,
          evaluadorId: evaluadorDemoId,
          fecha: '2026-11-30T15:00:00.000Z',
          porcentaje: m1.porcentaje,
          estado: m1.estado,
          estadoCiclo: 'cerrada',
          observacionGeneral: 'Evaluación diagnóstica inicial del Perfil Básico.',
          respuestas: r1,
        },
      );
    }

    const inicial: PersistenciaLocal = {
      organizaciones,
      evaluaciones,
      asignacionesExtra: {},
    };
    this.guardarEstado(inicial);
    return inicial;
  }

  private guardarEstado(estado: PersistenciaLocal = this.estado): void {
    try {
      fs.writeFileSync(this.storagePath, JSON.stringify(estado, null, 2), 'utf-8');
    } catch {
      // No bloquear si el entorno es de solo lectura
    }
  }

  private construirPerfilConAsignaciones(perfilBase: UsuarioPerfil): UsuarioPerfil {
    const extras = this.estado.asignacionesExtra[perfilBase.id] ?? [];
    const mapa = new Map<string, RolVse[]>();
    for (const a of perfilBase.organizaciones) {
      mapa.set(a.organizacionId, [...a.rolesVse]);
    }
    for (const e of extras) {
      mapa.set(e.organizacionId, [...e.rolesVse]);
    }
    return {
      ...perfilBase,
      organizaciones: Array.from(mapa.entries()).map(([organizacionId, rolesVse]) => ({
        organizacionId,
        rolesVse,
      })),
    };
  }

  // --- IAuthGateway ---
  public async loginConPassword(
    correo: string,
    password: string,
  ): Promise<SesionAutenticada> {
    const cuenta = this.cuentas.find(
      (c) =>
        c.perfil.correo.toLowerCase() === correo.toLowerCase() &&
        c.passwordHash === hashPassword(password),
    );
    if (!cuenta) {
      throw new UnauthorizedError('Correo electrónico o contraseña incorrectos.');
    }
    if (!cuenta.activo) {
      throw new ForbiddenError('La cuenta de usuario se encuentra desactivada.');
    }

    const accessToken = `local.${cuenta.perfil.id}.${crypto.randomBytes(12).toString('hex')}`;
    this.tokensActivos.set(accessToken, cuenta.perfil.id);

    return {
      accessToken,
      refreshToken: `refresh.${crypto.randomBytes(12).toString('hex')}`,
      expiresAt: Math.floor(Date.now() / 1000) + 86400,
      usuario: this.construirPerfilConAsignaciones(cuenta.perfil),
    };
  }

  public async verificarToken(accessToken: string): Promise<UsuarioPerfil> {
    let userId = this.tokensActivos.get(accessToken);
    if (!userId && accessToken.startsWith('local.')) {
      const partes = accessToken.split('.');
      if (partes.length === 3) {
        const existe = this.cuentas.find((c) => c.perfil.id === partes[1]);
        if (existe) userId = existe.perfil.id;
      }
    }
    const cuenta = this.cuentas.find((c) => c.perfil.id === userId);
    if (!cuenta) {
      throw new UnauthorizedError('Token de sesión inválido o expirado.');
    }
    if (!cuenta.activo) {
      throw new ForbiddenError('La cuenta de usuario se encuentra desactivada.');
    }
    return this.construirPerfilConAsignaciones(cuenta.perfil);
  }

  // --- INormaRepository ---
  public async listarFamilias(): Promise<FamiliaCatalogo[]> {
    return [...this.familias];
  }

  public async listarNormas(filtro?: FiltroNormas): Promise<NormaCatalogo[]> {
    return this.normas.filter((n) => {
      if (filtro?.familiaId && n.familiaId !== filtro.familiaId) return false;
      if (filtro?.tipo && n.tipo !== filtro.tipo) return false;
      if (filtro?.busqueda) {
        const q = filtro.busqueda.toLowerCase();
        const texto = `${n.codigo} ${n.titulo} ${n.introduccion} ${n.proposito ?? ''} ${n.audiencia}`.toLowerCase();
        if (!texto.includes(q)) return false;
      }
      return true;
    });
  }

  public async obtenerNormaPorId(normaId: string): Promise<NormaCatalogo | null> {
    return this.normas.find((n) => n.id === normaId) ?? null;
  }

  public async listarItemsPorNorma(normaId: string): Promise<ItemNormaCatalogo[]> {
    return [...(this.itemsPorNorma.get(normaId) ?? [])];
  }

  // --- IEvaluacionRepository ---
  public async listarOrganizaciones(
    usuario: UsuarioPerfil,
  ): Promise<OrganizacionResumen[]> {
    if (esAdministradorPlataforma(usuario)) {
      return [...this.estado.organizaciones];
    }
    const ids = new Set(usuario.organizaciones.map((o) => o.organizacionId));
    return this.estado.organizaciones.filter((o) => ids.has(o.id));
  }

  public async crearOrganizacion(
    datos: CrearOrganizacionPersistencia,
  ): Promise<OrganizacionResumen> {
    const nueva: OrganizacionResumen = {
      id: crypto.randomUUID(),
      nombre: datos.nombre,
      numeroPersonas: datos.numeroPersonas,
      perfilObjetivo: datos.perfilObjetivo,
      descripcion: datos.descripcion ?? null,
    };
    this.estado.organizaciones.unshift(nueva);

    const roles: RolVse[] = datos.rolesCreador?.length
      ? datos.rolesCreador
      : ['GP', 'LT', 'AN', 'DIS', 'PR', 'ET'];
    const lista = this.estado.asignacionesExtra[datos.creadorUsuarioId] ?? [];
    lista.push({ organizacionId: nueva.id, rolesVse: roles });
    this.estado.asignacionesExtra[datos.creadorUsuarioId] = lista;

    this.guardarEstado();
    return nueva;
  }

  public async obtenerOrganizacionPorId(
    organizacionId: string,
  ): Promise<OrganizacionResumen | null> {
    return this.estado.organizaciones.find((o) => o.id === organizacionId) ?? null;
  }

  public async guardarEnunciadoTrabajo(
    organizacionId: string,
    enunciado: EnunciadoTrabajoCliente,
  ): Promise<OrganizacionResumen> {
    const org = this.estado.organizaciones.find((o) => o.id === organizacionId);
    if (!org) {
      throw new NotFoundError(
        `No existe la organización con id "${organizacionId}".`,
      );
    }
    org.enunciadoTrabajo = enunciado;
    this.guardarEstado();
    return { ...org };
  }

  public async crearEvaluacion(
    datos: CrearEvaluacionPersistencia,
  ): Promise<EvaluacionConDetalles> {
    const norma = this.normas.find((n) => n.id === datos.normaId);
    const ahora = new Date().toISOString();
    const evalId = crypto.randomUUID();

    const evaluacion: EvaluacionConDetalles = {
      id: evalId,
      organizacionId: datos.organizacionId,
      normaId: datos.normaId,
      normaCodigo: norma?.codigo ?? 'ISO/IEC 29110',
      normaTitulo: norma?.titulo ?? 'Norma ISO/IEC 29110',
      normaEdicion: norma?.edicion ?? '',
      evaluadorId: datos.evaluadorId,
      fecha: ahora,
      porcentaje: datos.porcentaje,
      estado: datos.estado,
      estadoCiclo: datos.estadoCiclo,
      observacionGeneral: datos.observacionGeneral ?? null,
      respuestas: datos.respuestas.map((r) => {
        const respId = crypto.randomUUID();
        return {
          id: respId,
          itemId: r.itemId,
          valor: r.valor,
          estadoTrabajo:
            r.estadoTrabajo ?? (r.valor === 'C' ? 'aprobado' : 'en_revision'),
          observacion: r.observacion ?? null,
          accionMejora: r.accionMejora ?? null,
          responsable: r.responsable ?? null,
          rolAportante: r.rolAportante ?? null,
          validadoPorCliente: false,
          fecha: ahora,
          evidencias: (r.evidencias ?? []).map((ev) => ({
            id: crypto.randomUUID(),
            respuestaId: respId,
            tipo: ev.tipo,
            ruta: ev.ruta,
            descripcion: ev.descripcion ?? null,
            version: ev.version ?? 'v1.0',
            nombreArchivo: ev.nombreArchivo ?? null,
            rolAutor: ev.rolAutor ?? r.rolAportante ?? null,
            createdAt: ahora,
          })),
        };
      }),
    };

    this.estado.evaluaciones.unshift(evaluacion);
    this.guardarEstado();
    return evaluacion;
  }

  public async actualizarEvaluacion(
    datos: ActualizarEvaluacionPersistencia,
  ): Promise<EvaluacionConDetalles> {
    const idx = this.estado.evaluaciones.findIndex((e) => e.id === datos.evaluacionId);
    const actual = idx >= 0 ? this.estado.evaluaciones[idx] : undefined;
    if (!actual) {
      throw new Error(`Evaluación no encontrada: ${datos.evaluacionId}`);
    }
    const ahora = new Date().toISOString();
    const mapa = new Map(actual.respuestas.map((r) => [r.itemId, r]));

    for (const r of datos.respuestas) {
      const prev = mapa.get(r.itemId);
      const respId = prev?.id ?? crypto.randomUUID();
      const evidenciasPrevias = prev?.evidencias ?? [];
      const evidenciasNuevas = (r.evidencias ?? []).map((ev) => ({
        id: crypto.randomUUID(),
        respuestaId: respId,
        tipo: ev.tipo,
        ruta: ev.ruta,
        descripcion: ev.descripcion ?? null,
        version: ev.version ?? 'v1.0',
        nombreArchivo: ev.nombreArchivo ?? null,
        rolAutor: ev.rolAutor ?? r.rolAportante ?? null,
        createdAt: ahora,
      }));
      mapa.set(r.itemId, {
        id: respId,
        itemId: r.itemId,
        valor: r.valor,
        estadoTrabajo:
          r.estadoTrabajo ??
          prev?.estadoTrabajo ??
          (r.valor === 'C' ? 'aprobado' : 'en_revision'),
        observacion: r.observacion ?? null,
        accionMejora: r.accionMejora ?? null,
        responsable: r.responsable ?? null,
        rolAportante: r.rolAportante ?? prev?.rolAportante ?? null,
        validadoPorCliente: prev?.validadoPorCliente ?? false,
        fecha: ahora,
        evidencias: [...evidenciasPrevias, ...evidenciasNuevas],
      });
    }

    const actualizada: EvaluacionConDetalles = {
      ...actual,
      porcentaje: datos.porcentaje,
      estado: datos.estado,
      estadoCiclo: datos.estadoCiclo,
      observacionGeneral: datos.observacionGeneral ?? actual.observacionGeneral,
      fecha: ahora,
      respuestas: Array.from(mapa.values()),
    };

    this.estado.evaluaciones[idx] = actualizada;
    this.guardarEstado();
    return actualizada;
  }

  public async registrarEvidencia(
    respuestaId: string,
    evidencia: EvidenciaRegistroEntrada,
  ): Promise<EvidenciaDetalle> {
    const ahora = new Date().toISOString();
    const nueva: EvidenciaDetalle = {
      id: crypto.randomUUID(),
      respuestaId,
      tipo: evidencia.tipo,
      ruta: evidencia.ruta,
      descripcion: evidencia.descripcion ?? null,
      version: evidencia.version ?? 'v1.0',
      nombreArchivo: evidencia.nombreArchivo ?? null,
      rolAutor: evidencia.rolAutor ?? null,
      createdAt: ahora,
    };

    for (const ev of this.estado.evaluaciones) {
      const resp = ev.respuestas.find((r) => r.id === respuestaId);
      if (resp) {
        resp.evidencias = [...(resp.evidencias ?? []), nueva];
        this.guardarEstado();
        return nueva;
      }
    }

    throw new Error(`Respuesta no encontrada: ${respuestaId}`);
  }

  public async listarEvaluacionesPorOrganizacion(
    organizacionId: string,
  ): Promise<EvaluacionConDetalles[]> {
    return this.estado.evaluaciones
      .filter((e) => e.organizacionId === organizacionId)
      .sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());
  }

  public async obtenerEvaluacionPorId(
    evaluacionId: string,
  ): Promise<EvaluacionConDetalles | null> {
    return this.estado.evaluaciones.find((e) => e.id === evaluacionId) ?? null;
  }

  // --- IAdminRepository (M7 · RF-15) ---
  public async crearFamilia(datos: GuardarFamiliaInput): Promise<FamiliaCatalogo> {
    const dup = this.familias.find(
      (f) => f.codigo.toLowerCase() === datos.codigo.toLowerCase(),
    );
    if (dup) {
      throw new ValidationError(`Ya existe una familia con el código "${datos.codigo}".`);
    }
    const nueva: FamiliaCatalogo = {
      id: crypto.randomUUID(),
      codigo: datos.codigo,
      nombre: datos.nombre,
      descripcion: datos.descripcion ?? null,
    };
    this.familias.push(nueva);
    this.persistirCatalogoAdmin();
    return nueva;
  }

  public async actualizarFamilia(
    id: string,
    datos: Partial<GuardarFamiliaInput>,
  ): Promise<FamiliaCatalogo> {
    const fam = this.familias.find((f) => f.id === id);
    if (!fam) {
      throw new NotFoundError(`No se encontró la familia con id "${id}".`);
    }
    if (datos.codigo !== undefined) fam.codigo = datos.codigo;
    if (datos.nombre !== undefined) {
      fam.nombre = datos.nombre;
      for (const n of this.normas) {
        if (n.familiaId === id) n.familiaNombre = datos.codigo ?? datos.nombre;
      }
    }
    if (datos.descripcion !== undefined) fam.descripcion = datos.descripcion ?? null;
    this.persistirCatalogoAdmin();
    return { ...fam };
  }

  public async eliminarFamilia(id: string): Promise<void> {
    const idx = this.familias.findIndex((f) => f.id === id);
    if (idx < 0) {
      throw new NotFoundError(`No se encontró la familia con id "${id}".`);
    }
    const normasDeFamilia = this.normas.filter((n) => n.familiaId === id);
    for (const n of normasDeFamilia) {
      this.apartadosPorNorma.delete(n.id);
      this.itemsPorNorma.delete(n.id);
    }
    this.normas = this.normas.filter((n) => n.familiaId !== id);
    this.familias.splice(idx, 1);
    this.persistirCatalogoAdmin();
  }

  public async crearNorma(datos: GuardarNormaInput): Promise<NormaCatalogo> {
    const familia = this.familias.find((f) => f.id === datos.familiaId);
    if (!familia) {
      throw new NotFoundError(`No existe la familia con id "${datos.familiaId}".`);
    }
    const nueva: NormaCatalogo = {
      id: crypto.randomUUID(),
      familiaId: familia.id,
      familiaNombre: familia.codigo,
      codigo: datos.codigo,
      titulo: datos.titulo,
      edicion: datos.edicion,
      tipo: datos.tipo,
      proposito: datos.proposito ?? null,
      audiencia: datos.audiencia,
      introduccion: datos.introduccion,
      contenidoPrincipal: datos.contenidoPrincipal ?? datos.proposito ?? null,
      perfilesRelacionados: datos.perfilesRelacionados ?? null,
      normasVinculadas: datos.normasVinculadas ?? null,
      fuentesConsultadas: datos.fuentesConsultadas ?? null,
      enlaceOficial: datos.enlaceOficial,
      tipoAcceso: datos.tipoAcceso,
      orden: datos.orden ?? this.normas.length + 1,
    };
    this.normas.push(nueva);
    this.normas.sort((a, b) => a.orden - b.orden);
    this.persistirCatalogoAdmin();
    return { ...nueva };
  }

  public async actualizarNorma(
    id: string,
    datos: Partial<GuardarNormaInput>,
  ): Promise<NormaCatalogo> {
    const norma = this.normas.find((n) => n.id === id);
    if (!norma) {
      throw new NotFoundError(`No se encontró la norma con id "${id}".`);
    }
    if (datos.familiaId !== undefined) {
      const fam = this.familias.find((f) => f.id === datos.familiaId);
      if (!fam) {
        throw new NotFoundError(`No existe la familia con id "${datos.familiaId}".`);
      }
      norma.familiaId = fam.id;
      norma.familiaNombre = fam.codigo;
    }
    if (datos.codigo !== undefined) norma.codigo = datos.codigo;
    if (datos.titulo !== undefined) norma.titulo = datos.titulo;
    if (datos.edicion !== undefined) norma.edicion = datos.edicion;
    if (datos.tipo !== undefined) norma.tipo = datos.tipo;
    if (datos.proposito !== undefined) norma.proposito = datos.proposito;
    if (datos.audiencia !== undefined) norma.audiencia = datos.audiencia;
    if (datos.introduccion !== undefined) norma.introduccion = datos.introduccion;
    if (datos.contenidoPrincipal !== undefined) {
      norma.contenidoPrincipal = datos.contenidoPrincipal;
    }
    if (datos.perfilesRelacionados !== undefined) {
      norma.perfilesRelacionados = datos.perfilesRelacionados;
    }
    if (datos.normasVinculadas !== undefined) {
      norma.normasVinculadas = datos.normasVinculadas;
    }
    if (datos.fuentesConsultadas !== undefined) {
      norma.fuentesConsultadas = datos.fuentesConsultadas;
    }
    if (datos.enlaceOficial !== undefined) norma.enlaceOficial = datos.enlaceOficial;
    if (datos.tipoAcceso !== undefined) norma.tipoAcceso = datos.tipoAcceso;
    if (datos.orden !== undefined) norma.orden = datos.orden;
    this.normas.sort((a, b) => a.orden - b.orden);
    this.persistirCatalogoAdmin();
    return { ...norma };
  }

  public async eliminarNorma(id: string): Promise<void> {
    const idx = this.normas.findIndex((n) => n.id === id);
    if (idx < 0) {
      throw new NotFoundError(`No se encontró la norma con id "${id}".`);
    }
    this.normas.splice(idx, 1);
    this.apartadosPorNorma.delete(id);
    this.itemsPorNorma.delete(id);
    this.persistirCatalogoAdmin();
  }

  public async listarApartadosPorNorma(normaId: string): Promise<ApartadoCatalogo[]> {
    const lista = this.apartadosPorNorma.get(normaId) ?? [];
    return [...lista].sort((a, b) => a.orden - b.orden);
  }

  public async crearApartado(datos: GuardarApartadoInput): Promise<ApartadoCatalogo> {
    const norma = this.normas.find((n) => n.id === datos.normaId);
    if (!norma) {
      throw new NotFoundError(`No existe la norma con id "${datos.normaId}".`);
    }
    const existentes = this.apartadosPorNorma.get(norma.id) ?? [];
    const nuevo: ApartadoCatalogo = {
      id: crypto.randomUUID(),
      normaId: norma.id,
      codigo: datos.codigo,
      proceso: datos.proceso ?? datos.codigo.split('.')[0] ?? 'VER',
      nombre: datos.nombre,
      descripcion: datos.descripcion ?? null,
      orden: datos.orden ?? existentes.length + 1,
    };
    existentes.push(nuevo);
    existentes.sort((a, b) => a.orden - b.orden);
    this.apartadosPorNorma.set(norma.id, existentes);
    this.persistirCatalogoAdmin();
    return { ...nuevo };
  }

  public async actualizarApartado(
    id: string,
    datos: Partial<GuardarApartadoInput>,
  ): Promise<ApartadoCatalogo> {
    for (const [normaId, lista] of this.apartadosPorNorma.entries()) {
      const ap = lista.find((a) => a.id === id);
      if (ap) {
        if (datos.codigo !== undefined) ap.codigo = datos.codigo;
        if (datos.proceso !== undefined && datos.proceso !== null) {
          ap.proceso = datos.proceso;
        }
        if (datos.nombre !== undefined) ap.nombre = datos.nombre;
        if (datos.descripcion !== undefined) ap.descripcion = datos.descripcion;
        if (datos.orden !== undefined) ap.orden = datos.orden;
        lista.sort((a, b) => a.orden - b.orden);

        const items = this.itemsPorNorma.get(normaId) ?? [];
        for (const it of items) {
          if (it.apartadoId === id) {
            it.apartadoCodigo = ap.codigo;
            it.apartadoNombre = ap.nombre;
            it.proceso = ap.proceso;
          }
        }
        this.persistirCatalogoAdmin();
        return { ...ap };
      }
    }
    throw new NotFoundError(`No se encontró el apartado con id "${id}".`);
  }

  public async eliminarApartado(id: string): Promise<void> {
    for (const [normaId, lista] of this.apartadosPorNorma.entries()) {
      const idx = lista.findIndex((a) => a.id === id);
      if (idx >= 0) {
        lista.splice(idx, 1);
        const items = (this.itemsPorNorma.get(normaId) ?? []).filter(
          (it) => it.apartadoId !== id,
        );
        this.itemsPorNorma.set(normaId, items);
        this.persistirCatalogoAdmin();
        return;
      }
    }
    throw new NotFoundError(`No se encontró el apartado con id "${id}".`);
  }

  public async crearItem(datos: GuardarItemInput): Promise<ItemNormaCatalogo> {
    let apartadoEncontrado: ApartadoCatalogo | undefined;
    for (const lista of this.apartadosPorNorma.values()) {
      const hit = lista.find((a) => a.id === datos.apartadoId);
      if (hit) {
        apartadoEncontrado = hit;
        break;
      }
    }
    if (!apartadoEncontrado) {
      throw new NotFoundError(`No existe el apartado con id "${datos.apartadoId}".`);
    }

    const items = this.itemsPorNorma.get(apartadoEncontrado.normaId) ?? [];
    const nuevo: ItemNormaCatalogo = {
      id: crypto.randomUUID(),
      apartadoId: apartadoEncontrado.id,
      codigo: datos.codigo,
      enunciado: datos.enunciado,
      productoEsperado: datos.productoEsperado ?? null,
      rolResponsable: datos.rolResponsable,
      rolesVse: datos.rolesVse,
      apartadoCodigo: apartadoEncontrado.codigo,
      apartadoNombre: apartadoEncontrado.nombre,
      proceso: apartadoEncontrado.proceso,
      orden: datos.orden ?? items.length + 1,
    };
    items.push(nuevo);
    items.sort((a, b) => (a.orden ?? 1) - (b.orden ?? 1));
    this.itemsPorNorma.set(apartadoEncontrado.normaId, items);
    this.persistirCatalogoAdmin();
    return { ...nuevo };
  }

  public async actualizarItem(
    id: string,
    datos: Partial<GuardarItemInput>,
  ): Promise<ItemNormaCatalogo> {
    for (const lista of this.itemsPorNorma.values()) {
      const it = lista.find((x) => x.id === id);
      if (it) {
        if (datos.codigo !== undefined) it.codigo = datos.codigo;
        if (datos.enunciado !== undefined) it.enunciado = datos.enunciado;
        if (datos.productoEsperado !== undefined) {
          it.productoEsperado = datos.productoEsperado;
        }
        if (datos.rolResponsable !== undefined) {
          it.rolResponsable = datos.rolResponsable;
        }
        if (datos.rolesVse !== undefined) it.rolesVse = datos.rolesVse;
        if (datos.orden !== undefined) it.orden = datos.orden;
        lista.sort((a, b) => (a.orden ?? 1) - (b.orden ?? 1));
        this.persistirCatalogoAdmin();
        return { ...it };
      }
    }
    throw new NotFoundError(`No se encontró el ítem con id "${id}".`);
  }

  public async eliminarItem(id: string): Promise<void> {
    for (const [normaId, lista] of this.itemsPorNorma.entries()) {
      const idx = lista.findIndex((x) => x.id === id);
      if (idx >= 0) {
        lista.splice(idx, 1);
        this.itemsPorNorma.set(normaId, lista);
        this.persistirCatalogoAdmin();
        return;
      }
    }
    throw new NotFoundError(`No se encontró el ítem con id "${id}".`);
  }

  public async listarUsuarios(): Promise<UsuarioAdminDetalle[]> {
    return this.cuentas.map((c) => {
      const perfil = this.construirPerfilConAsignaciones(c.perfil);
      return {
        ...perfil,
        activo: c.activo,
        createdAt: c.createdAt,
      };
    });
  }

  public async crearUsuario(
    datos: CrearUsuarioAdminInput,
  ): Promise<UsuarioAdminDetalle> {
    const dup = this.cuentas.find(
      (c) => c.perfil.correo.toLowerCase() === datos.correo.toLowerCase(),
    );
    if (dup) {
      throw new ValidationError(`Ya existe un usuario con el correo "${datos.correo}".`);
    }

    const ahora = new Date().toISOString();
    const nuevaCuenta: CuentaLocal = {
      perfil: {
        id: crypto.randomUUID(),
        nombre: datos.nombre,
        correo: datos.correo,
        rol: datos.rol,
        rolVsePredeterminado: datos.rolVsePredeterminado ?? null,
        organizaciones: datos.organizaciones ?? [],
      },
      passwordHash: hashPassword(datos.password),
      activo: true,
      createdAt: ahora,
    };
    this.cuentas.push(nuevaCuenta);
    this.persistirCatalogoAdmin();

    return {
      ...nuevaCuenta.perfil,
      activo: true,
      createdAt: ahora,
    };
  }

  public async actualizarUsuario(
    id: string,
    datos: ActualizarUsuarioAdminInput,
  ): Promise<UsuarioAdminDetalle> {
    const cuenta = this.cuentas.find((c) => c.perfil.id === id);
    if (!cuenta) {
      throw new NotFoundError(`No se encontró el usuario con id "${id}".`);
    }
    if (datos.nombre !== undefined) cuenta.perfil.nombre = datos.nombre;
    if (datos.rol !== undefined) cuenta.perfil.rol = datos.rol;
    if (datos.rolVsePredeterminado !== undefined) {
      cuenta.perfil.rolVsePredeterminado = datos.rolVsePredeterminado;
    }
    if (datos.password !== undefined) {
      cuenta.passwordHash = hashPassword(datos.password);
    }
    if (datos.activo !== undefined) {
      cuenta.activo = datos.activo;
    }
    if (datos.organizaciones !== undefined) {
      cuenta.perfil.organizaciones = datos.organizaciones;
      delete this.estado.asignacionesExtra[id];
    }
    this.persistirCatalogoAdmin();

    const perfil = this.construirPerfilConAsignaciones(cuenta.perfil);
    return {
      ...perfil,
      activo: cuenta.activo,
      createdAt: cuenta.createdAt,
    };
  }

  public async eliminarUsuario(id: string): Promise<void> {
    const idx = this.cuentas.findIndex((c) => c.perfil.id === id);
    if (idx < 0) {
      throw new NotFoundError(`No se encontró el usuario con id "${id}".`);
    }
    this.cuentas.splice(idx, 1);
    delete this.estado.asignacionesExtra[id];
    for (const [tok, uid] of this.tokensActivos.entries()) {
      if (uid === id) this.tokensActivos.delete(tok);
    }
    this.persistirCatalogoAdmin();
  }
}
