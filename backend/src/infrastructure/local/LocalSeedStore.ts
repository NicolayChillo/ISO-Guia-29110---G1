import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { UnauthorizedError } from '../../domain/errors/DomainError';
import {
  EvaluacionConDetalles,
  EvidenciaDetalle,
  EvidenciaRegistroEntrada,
  FamiliaCatalogo,
  FiltroNormas,
  ItemNormaCatalogo,
  NormaCatalogo,
  OrganizacionResumen,
  RolVse,
  SesionAutenticada,
  UsuarioPerfil,
} from '../../domain/models/types';
import {
  ActualizarEvaluacionPersistencia,
  CrearEvaluacionPersistencia,
  CrearOrganizacionPersistencia,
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
}

interface PersistenciaLocal {
  organizaciones: OrganizacionResumen[];
  evaluaciones: EvaluacionConDetalles[];
  asignacionesExtra: Record<string, Array<{ organizacionId: string; rolesVse: RolVse[] }>>;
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
  while ((m = reItem.exec(sql)) !== null) {
    const apCodigo = m[1] ?? '';
    const codigo = m[2] ?? '';
    const enunciado = m[3] ?? '';
    const producto = m[4] ?? null;
    const rolResp = m[5] ?? '';
    const rolesRaw = m[6] ?? '';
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
      codigo,
      enunciado,
      productoEsperado: producto,
      rolResponsable: rolResp,
      rolesVse,
      apartadoCodigo: apCodigo,
      apartadoNombre: apInfo.nombre,
      proceso: apInfo.proceso,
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
      codigo,
      enunciado,
      productoEsperado: producto,
      rolResponsable: rolResp,
      rolesVse,
      apartadoCodigo: 'VER',
      apartadoNombre: norma.titulo,
      proceso: 'VER',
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
  implements IAuthGateway, INormaRepository, IEvaluacionRepository
{
  private readonly familias: FamiliaCatalogo[];
  private readonly normas: NormaCatalogo[];
  private readonly itemsPorNorma: Map<string, ItemNormaCatalogo[]>;
  private readonly cuentas: CuentaLocal[];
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

    const orgFincaId = deterministicUuid('org:finca-jirah');
    const orgTurnoId = deterministicUuid('org:turno-salud');

    this.cuentas = [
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
      },
    ];

    this.estado = this.cargarOInicializarEstado(orgFincaId, orgTurnoId, perfilBasico);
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
        evidencias: prev?.evidencias ?? [],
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
}
