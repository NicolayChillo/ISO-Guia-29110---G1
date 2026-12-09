-- =============================================================================
-- PROYECTO: ISO-Guía 29110 (ESPE - Aseguramiento de la Calidad del Software)
-- TAREA: ISO-04 - Seed de datos iniciales
-- ARCHIVO: 04_seed_familia_normas.sql
-- DESCRIPCIÓN:
--   Inserta de forma idempotente la familia ISO/IEC 29110 y las 14 partes
--   oficiales utilizadas por el sistema. Respeta las restricciones UNIQUE y
--   CHECK definidas en 01_tablas_modelo_datos.sql.
--
--   Ejecutar después de 01_tablas_modelo_datos.sql.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. FAMILIA
-- -----------------------------------------------------------------------------
INSERT INTO public.familia (codigo, nombre, descripcion)
VALUES (
  'ISO/IEC 29110',
  'Ingeniería de sistemas y software — Perfiles de ciclo de vida para entidades muy pequeñas (VSE)',
  'Familia de normas internacionales que define perfiles de ciclo de vida, guías de gestión e ingeniería, evaluación y certificación para entidades muy pequeñas (VSE).'
)
ON CONFLICT (codigo) DO UPDATE
SET nombre = EXCLUDED.nombre,
    descripcion = EXCLUDED.descripcion,
    activo = TRUE,
    updated_at = NOW();

-- -----------------------------------------------------------------------------
-- 2. NORMAS (14 PARTES OFICIALES)
--    La clave foránea se resuelve con SELECT id FROM public.familia.
-- -----------------------------------------------------------------------------
INSERT INTO public.norma (
  familia_id,
  codigo,
  titulo,
  edicion,
  tipo,
  proposito,
  audiencia,
  introduccion,
  contenido_principal,
  perfiles_relacionados,
  normas_vinculadas,
  fuentes_consultadas,
  enlace_oficial,
  tipo_acceso,
  orden,
  activo
)
SELECT
  f.id,
  v.codigo,
  v.titulo,
  v.edicion,
  v.tipo,
  v.proposito,
  v.audiencia,
  v.introduccion,
  v.contenido_principal,
  v.perfiles_relacionados,
  v.normas_vinculadas,
  v.fuentes_consultadas,
  v.enlace_oficial,
  v.tipo_acceso,
  v.orden,
  TRUE
FROM public.familia f
CROSS JOIN (VALUES
  (
    'ISO/IEC 29110-1-1',
    'Visión general y vocabulario',
    'Edición vigente',
    'vision_general',
    'Presentar los conceptos, la estructura y los beneficios de la familia ISO/IEC 29110 para entidades muy pequeñas.',
    'Directivos, consultores, evaluadores y equipos de VSE que se inician en la familia ISO/IEC 29110.',
    'Explica el enfoque de perfiles de ciclo de vida y establece el vocabulario común para interpretar las demás partes de la familia.',
    'Estructura de la familia, concepto de VSE, perfiles de ciclo de vida, procesos, roles, productos de trabajo y modelo general de evaluación.',
    'Todos los perfiles de la familia ISO/IEC 29110.',
    'ISO/IEC 29110-1-2, ISO/IEC 29110-2-1',
    'ISO/IEC 29110-1-1 (edición vigente) y catálogo oficial de ISO.',
    'https://www.iso.org/search.html?q=ISO%2FIEC%2029110-1-1',
    'catalogo_iso',
    1
  ),
  (
    'ISO/IEC 29110-1-2',
    'Vocabulario',
    'Edición vigente',
    'vision_general',
    'Definir y armonizar los términos técnicos utilizados en la familia ISO/IEC 29110.',
    'Equipos de VSE, consultores, auditores y responsables de implantación de los perfiles.',
    'Proporciona un vocabulario controlado para evitar ambigüedades entre las partes de la norma y los documentos de los proyectos.',
    'Términos y definiciones de VSE, perfil, proceso, actividad, tarea, producto de trabajo, rol, evaluación y conformidad.',
    'Todos los perfiles de la familia ISO/IEC 29110.',
    'ISO/IEC 29110-1-1, ISO/IEC 29110-2-1',
    'ISO/IEC 29110-1-2 (edición vigente) y catálogo oficial de ISO.',
    'https://www.iso.org/search.html?q=ISO%2FIEC%2029110-1-2',
    'catalogo_iso',
    2
  ),
  (
    'ISO/IEC 29110-2-1',
    'Marco y taxonomía',
    'Edición vigente',
    'vision_general',
    'Establecer el marco conceptual y la taxonomía de perfiles, procesos y grupos de perfiles de la familia ISO/IEC 29110.',
    'Arquitectos de procesos, consultores, evaluadores y organizaciones que seleccionan un perfil objetivo.',
    'Define cómo se organizan los perfiles de ciclo de vida y cómo se relacionan con el tamaño, el dominio y la madurez de la VSE.',
    'Marco de referencia, taxonomía de perfiles, grupos de perfiles genéricos, procesos de gestión e implementación y criterios de selección.',
    'Grupos de perfiles genéricos de software y de ingeniería de sistemas.',
    'ISO/IEC 29110-4-1, ISO/IEC 29110-5-1-1, ISO/IEC 29110-5-6-1',
    'ISO/IEC 29110-2-1 (edición vigente) y catálogo oficial de ISO.',
    'https://www.iso.org/search.html?q=ISO%2FIEC%2029110-2-1',
    'catalogo_iso',
    3
  ),
  (
    'ISO/IEC 29110-3-1',
    'Guía de evaluación y certificación',
    'Edición vigente',
    'evaluacion_certificacion',
    'Orientar la planificación y ejecución de evaluaciones de conformidad de los procesos de una VSE.',
    'Evaluadores, consultores, organismos de certificación y responsables de calidad de una VSE.',
    'Presenta el enfoque general para evaluar la aplicación de los perfiles, recolectar evidencias y determinar el nivel de conformidad.',
    'Alcance de la evaluación, criterios, métodos de recolección de evidencias, hallazgos, no conformidades y acciones de mejora.',
    'Perfil de Entrada, Perfil Básico, Perfil Intermedio y Perfil Avanzado.',
    'ISO/IEC 29110-3-2, ISO/IEC 29110-3-3, ISO/IEC 29110-3-4',
    'ISO/IEC 29110-3-1 (edición vigente) y catálogo oficial de ISO.',
    'https://www.iso.org/search.html?q=ISO%2FIEC%2029110-3-1',
    'catalogo_iso',
    4
  ),
  (
    'ISO/IEC 29110-3-2',
    'Requisitos de conformidad para organismos de certificación',
    'Edición vigente',
    'evaluacion_certificacion',
    'Definir los requisitos que deben cumplir los organismos que certifican la conformidad de una VSE con ISO/IEC 29110.',
    'Organismos de certificación, auditores líderes y responsables de esquemas de certificación.',
    'Establece criterios de competencia, imparcialidad, confidencialidad y gestión de registros para los organismos de certificación.',
    'Requisitos organizacionales, competencia de auditores, imparcialidad, confidencialidad, procedimientos, registros, quejas y apelaciones.',
    'Perfiles de la familia ISO/IEC 29110.',
    'ISO/IEC 29110-3-1, ISO/IEC 29110-3-3, ISO/IEC 29110-3-4',
    'ISO/IEC 29110-3-2 (edición vigente) y catálogo oficial de ISO.',
    'https://www.iso.org/search.html?q=ISO%2FIEC%2029110-3-2',
    'catalogo_iso',
    5
  ),
  (
    'ISO/IEC 29110-3-3',
    'Requisitos de evaluación para procesos VSE',
    'Edición vigente',
    'evaluacion_certificacion',
    'Especificar los requisitos y criterios para evaluar los procesos de gestión e implementación de una VSE.',
    'Evaluadores, consultores y equipos de mejora de procesos de una VSE.',
    'Proporciona una base común para evaluar los procesos GP e IS, recopilar evidencias y emitir resultados comparables.',
    'Modelo de evaluación, criterios de conformidad, evidencias objetivas, muestreo, hallazgos, informes y seguimiento.',
    'Perfiles de software y de ingeniería de sistemas.',
    'ISO/IEC 29110-3-1, ISO/IEC 29110-3-2, ISO/IEC 29110-3-4',
    'ISO/IEC 29110-3-3 (edición vigente) y catálogo oficial de ISO.',
    'https://www.iso.org/search.html?q=ISO%2FIEC%2029110-3-3',
    'catalogo_iso',
    6
  ),
  (
    'ISO/IEC 29110-3-4',
    'Esquema de certificación',
    'Edición vigente',
    'evaluacion_certificacion',
    'Describir un esquema de certificación aplicable a la conformidad de una VSE con los perfiles ISO/IEC 29110.',
    'Organismos de certificación, reguladores, consultores y organizaciones que buscan certificar sus procesos.',
    'Define las reglas del esquema, los criterios de otorgamiento, la vigencia, el mantenimiento y la suspensión de la certificación.',
    'Alcance del esquema, reglas, criterios, proceso de certificación, vigencia, uso de marca, seguimiento y revisión periódica.',
    'Perfiles de la familia ISO/IEC 29110.',
    'ISO/IEC 29110-3-1, ISO/IEC 29110-3-2, ISO/IEC 29110-3-3',
    'ISO/IEC 29110-3-4 (edición vigente) y catálogo oficial de ISO.',
    'https://www.iso.org/search.html?q=ISO%2FIEC%2029110-3-4',
    'catalogo_iso',
    7
  ),
  (
    'ISO/IEC 29110-4-1',
    'Especificaciones de perfil: Grupo de perfiles genéricos',
    'Edición vigente',
    'perfiles',
    'Especificar los requisitos comunes y las variantes del grupo de perfiles genéricos de ISO/IEC 29110.',
    'Arquitectos de procesos, responsables de calidad y organizaciones que seleccionan o adaptan un perfil.',
    'Define la estructura de los perfiles genéricos y los elementos que deben cumplir las guías de gestión e ingeniería derivadas.',
    'Especificación de perfiles, procesos, resultados esperados, productos de trabajo, roles y criterios de conformidad por perfil.',
    'Perfiles de Entrada, Básico, Intermedio y Avanzado.',
    'ISO/IEC 29110-2-1, ISO/IEC 29110-5-1-1, ISO/IEC 29110-5-1-2',
    'ISO/IEC 29110-4-1 (edición vigente) y catálogo oficial de ISO.',
    'https://www.iso.org/search.html?q=ISO%2FIEC%2029110-4-1',
    'catalogo_iso',
    8
  ),
  (
    'ISO/IEC 29110-5-1-1',
    'Guía de gestión e ingeniería: Perfil de Entrada',
    'Edición vigente',
    'guias',
    'Proporcionar una guía simplificada de gestión de proyectos e implementación de software para VSE que inician su formalización.',
    'VSE pequeñas, equipos de uno a pocos integrantes y clientes de proyectos de software de baja complejidad.',
    'Describe las prácticas mínimas de los procesos de gestión e implementación para el Perfil de Entrada, con un enfoque incremental y de bajo costo.',
    'Procesos GP e IS del Perfil de Entrada, tareas, productos de trabajo, roles, plantillas y criterios de evaluación.',
    'Perfil de Entrada.',
    'ISO/IEC 29110-4-1, ISO/IEC 29110-5-1-2, ISO/IEC 29110-5-1-3',
    'ISO/IEC 29110-5-1-1 (edición vigente) y catálogo oficial de ISO.',
    'https://www.iso.org/search.html?q=ISO%2FIEC%2029110-5-1-1',
    'catalogo_iso',
    9
  ),
  (
    'ISO/IEC 29110-5-1-2',
    'Guía de gestión e ingeniería: Perfil Básico',
    'Edición vigente',
    'guias',
    'Definir las prácticas de gestión e implementación de software del Perfil Básico para VSE que ejecutan proyectos con un alcance y un equipo reducidos.',
    'VSE de hasta 25 personas, equipos de proyecto pequeños y clientes que requieren entregables verificables.',
    'Es la guía central del Perfil Básico: articula los procesos de Gestión del Proyecto (GP) y de Implementación de Software (IS) mediante tareas, roles y productos de trabajo.',
    'Procesos GP.1 a GP.4 e IS.1 a IS.6, tareas verificables, productos esperados, roles VSE, plantillas, evidencias y criterios de conformidad.',
    'Perfil Básico de software.',
    'ISO/IEC 29110-4-1, ISO/IEC 29110-5-1-1, ISO/IEC 29110-5-1-3',
    'ISO/IEC 29110-5-1-2 (edición vigente) y catálogo oficial de ISO.',
    'https://www.iso.org/search.html?q=ISO%2FIEC%2029110-5-1-2',
    'catalogo_iso',
    10
  ),
  (
    'ISO/IEC 29110-5-1-3',
    'Guía de gestión e ingeniería: Perfil Intermedio',
    'Edición vigente',
    'guias',
    'Extender las prácticas del Perfil Básico para VSE que gestionan proyectos de mayor complejidad o varios proyectos simultáneos.',
    'VSE en crecimiento, equipos con varios roles y organizaciones que requieren mayor control de requisitos, arquitectura y calidad.',
    'Incrementa la madurez de los procesos GP e IS incorporando planificación multi-proyecto, gestión de requisitos, arquitectura y aseguramiento de la calidad.',
    'Procesos ampliados de gestión e implementación, planificación de portafolio, requisitos, arquitectura, verificación, validación y métricas.',
    'Perfil Intermedio.',
    'ISO/IEC 29110-4-1, ISO/IEC 29110-5-1-2, ISO/IEC 29110-5-1-4',
    'ISO/IEC 29110-5-1-3 (edición vigente) y catálogo oficial de ISO.',
    'https://www.iso.org/search.html?q=ISO%2FIEC%2029110-5-1-3',
    'catalogo_iso',
    11
  ),
  (
    'ISO/IEC 29110-5-1-4',
    'Guía de gestión e ingeniería: Perfil Avanzado',
    'Edición vigente',
    'guias',
    'Orientar a VSE maduras hacia prácticas avanzadas de gobierno, medición, gestión de riesgos y mejora continua.',
    'VSE con procesos consolidados, múltiples equipos, cartera de proyectos y objetivos estratégicos de mejora.',
    'Profundiza en el gobierno del portafolio, la medición del desempeño, la gestión de riesgos y la mejora continua de los procesos de software.',
    'Gobierno, portafolio, métricas, riesgos y oportunidades, innovación, mejora continua, satisfacción del cliente y alineación estratégica.',
    'Perfil Avanzado.',
    'ISO/IEC 29110-4-1, ISO/IEC 29110-5-1-3, ISO/IEC 29110-5-6-2',
    'ISO/IEC 29110-5-1-4 (edición vigente) y catálogo oficial de ISO.',
    'https://www.iso.org/search.html?q=ISO%2FIEC%2029110-5-1-4',
    'catalogo_iso',
    12
  ),
  (
    'ISO/IEC 29110-5-6-1',
    'Guía de ingeniería de sistemas: Perfil de Entrada',
    'Edición vigente',
    'guias',
    'Proporcionar una guía simplificada de ingeniería de sistemas para VSE que desarrollan sistemas con un alcance acotado.',
    'VSE que desarrollan sistemas, equipos de ingeniería pequeños y clientes con requisitos de sistema de baja complejidad.',
    'Adapta las prácticas del Perfil de Entrada al ciclo de vida de sistemas, incluyendo concepto de operación, requisitos, arquitectura, integración y entrega.',
    'Procesos de ingeniería de sistemas del Perfil de Entrada, tareas, productos de trabajo, roles, verificación, validación y entrega.',
    'Perfil de Entrada de ingeniería de sistemas.',
    'ISO/IEC 29110-2-1, ISO/IEC 29110-5-6-2, ISO/IEC 29110-5-1-1',
    'ISO/IEC 29110-5-6-1 (edición vigente) y catálogo oficial de ISO.',
    'https://www.iso.org/search.html?q=ISO%2FIEC%2029110-5-6-1',
    'catalogo_iso',
    13
  ),
  (
    'ISO/IEC 29110-5-6-2',
    'Guía de ingeniería de sistemas: Perfil Básico',
    'Edición vigente',
    'guias',
    'Definir las prácticas de gestión e ingeniería de sistemas del Perfil Básico para VSE que desarrollan sistemas completos.',
    'VSE de hasta 25 personas, equipos de ingeniería de sistemas y clientes que requieren entregables verificables de sistema.',
    'Articula los procesos de gestión del proyecto y de ingeniería de sistemas del Perfil Básico, con énfasis en requisitos, arquitectura, integración y validación.',
    'Procesos de gestión e ingeniería de sistemas, requisitos, arquitectura, interfaces, integración, verificación, validación, entrega y mantenimiento.',
    'Perfil Básico de ingeniería de sistemas.',
    'ISO/IEC 29110-5-6-1, ISO/IEC 29110-5-1-2, ISO/IEC 29110-4-1',
    'ISO/IEC 29110-5-6-2 (edición vigente) y catálogo oficial de ISO.',
    'https://www.iso.org/search.html?q=ISO%2FIEC%2029110-5-6-2',
    'catalogo_iso',
    14
  )
) AS v (
  codigo,
  titulo,
  edicion,
  tipo,
  proposito,
  audiencia,
  introduccion,
  contenido_principal,
  perfiles_relacionados,
  normas_vinculadas,
  fuentes_consultadas,
  enlace_oficial,
  tipo_acceso,
  orden
)
WHERE f.codigo = 'ISO/IEC 29110'
ON CONFLICT (familia_id, codigo, edicion) DO UPDATE
SET titulo = EXCLUDED.titulo,
    tipo = EXCLUDED.tipo,
    proposito = EXCLUDED.proposito,
    audiencia = EXCLUDED.audiencia,
    introduccion = EXCLUDED.introduccion,
    contenido_principal = EXCLUDED.contenido_principal,
    perfiles_relacionados = EXCLUDED.perfiles_relacionados,
    normas_vinculadas = EXCLUDED.normas_vinculadas,
    fuentes_consultadas = EXCLUDED.fuentes_consultadas,
    enlace_oficial = EXCLUDED.enlace_oficial,
    tipo_acceso = EXCLUDED.tipo_acceso,
    orden = EXCLUDED.orden,
    activo = TRUE,
    updated_at = NOW();

COMMIT;
