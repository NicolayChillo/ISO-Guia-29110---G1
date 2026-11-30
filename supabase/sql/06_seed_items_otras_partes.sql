-- =============================================================================
-- PROYECTO: ISO-Guía 29110 (ESPE - Aseguramiento de la Calidad del Software)
-- TAREA: ISO-04 - Seed de datos iniciales
-- ARCHIVO: 06_seed_items_otras_partes.sql
-- DESCRIPCIÓN:
--   Inserta de forma idempotente un apartado principal y exactamente 5 ítems
--   de verificación para cada una de las 13 partes de ISO/IEC 29110 distintas
--   del Perfil Básico 29110-5-1-2 (65 ítems en total).
--
--   El cruce con public.norma se hace por código porque las partes 5-3 y 5-4
--   usan su edición real (2018 y 2025) tomada de seed/normas_29110.json,
--   mientras el resto conserva 'Edición vigente'.
--
--   Ejecutar después de 05_seed_perfil_basico_5_1_2.sql.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. APARTADO PRINCIPAL DE CADA UNA DE LAS 13 PARTES
-- -----------------------------------------------------------------------------
INSERT INTO public.apartado (
  norma_id,
  codigo,
  proceso,
  nombre,
  descripcion,
  orden
)
SELECT
  n.id,
  v.apartado_codigo,
  'VER',
  v.nombre,
  v.descripcion,
  1
FROM public.norma n
JOIN (VALUES
  ('ISO/IEC 29110-1-1', 'VER', 'Visión general y vocabulario', 'Verificación de los conceptos, alcance y vocabulario general de la familia.'),
  ('ISO/IEC 29110-1-2', 'VER', 'Vocabulario', 'Verificación del uso y consistencia del vocabulario oficial.'),
  ('ISO/IEC 29110-2-1', 'VER', 'Marco y taxonomía', 'Verificación de la selección y aplicación del marco y la taxonomía de perfiles.'),
  ('ISO/IEC 29110-3-1', 'VER', 'Guía de evaluación y certificación', 'Verificación de las prácticas de evaluación y certificación.'),
  ('ISO/IEC 29110-3-2', 'VER', 'Requisitos de conformidad para organismos de certificación', 'Verificación de los requisitos de competencia, imparcialidad y gestión del organismo certificador.'),
  ('ISO/IEC 29110-5-3', 'VER', 'Guía de prestación de servicios', 'Verificación de la prestación, operación y soporte de servicios de TI.'),
  ('ISO/IEC 29110-5-4', 'VER', 'Guía de desarrollo ágil de software', 'Verificación de la aplicación de prácticas ágiles alineadas al Perfil Básico.'),
  ('ISO/IEC 29110-4-1', 'VER', 'Especificaciones de perfil: Grupo de perfiles genéricos', 'Verificación de la selección y aplicación del perfil genérico.'),
  ('ISO/IEC 29110-5-1-1', 'VER', 'Guía de gestión e ingeniería: Perfil de Entrada', 'Verificación de las prácticas del Perfil de Entrada de software.'),
  ('ISO/IEC 29110-5-1-3', 'VER', 'Guía de gestión e ingeniería: Perfil Intermedio', 'Verificación de las prácticas del Perfil Intermedio de software.'),
  ('ISO/IEC 29110-5-1-4', 'VER', 'Guía de gestión e ingeniería: Perfil Avanzado', 'Verificación de las prácticas del Perfil Avanzado de software.'),
  ('ISO/IEC 29110-5-6-1', 'VER', 'Guía de ingeniería de sistemas: Perfil de Entrada', 'Verificación de las prácticas del Perfil de Entrada de ingeniería de sistemas.'),
  ('ISO/IEC 29110-5-6-2', 'VER', 'Guía de ingeniería de sistemas: Perfil Básico', 'Verificación de las prácticas del Perfil Básico de ingeniería de sistemas.')
) AS v (norma_codigo, apartado_codigo, nombre, descripcion)
  ON v.norma_codigo = n.codigo
ON CONFLICT (norma_id, codigo) DO UPDATE
SET proceso = EXCLUDED.proceso,
    nombre = EXCLUDED.nombre,
    descripcion = EXCLUDED.descripcion,
    orden = EXCLUDED.orden,
    updated_at = NOW();

-- -----------------------------------------------------------------------------
-- 2. CINCO ÍTEMS POR CADA UNA DE LAS 13 PARTES (65 ÍTEMS)
-- -----------------------------------------------------------------------------
INSERT INTO public.item (
  apartado_id,
  codigo,
  enunciado,
  producto_esperado,
  rol_responsable,
  roles_vse,
  orden
)
SELECT
  a.id,
  v.codigo,
  v.enunciado,
  v.producto_esperado,
  v.rol_responsable,
  v.roles_vse,
  v.orden
FROM public.apartado a
JOIN public.norma n ON n.id = a.norma_id
JOIN (VALUES
  -- ISO/IEC 29110-1-1 Visión general y vocabulario
  ('ISO/IEC 29110-1-1', '29110-1-1-01', 'Se comprende el concepto de VSE y su relación con los perfiles de ciclo de vida de la familia ISO/IEC 29110.', 'Diagnóstico de comprensión y alcance de la familia', 'GP, LT, CL', ARRAY['GP','LT','CL']::TEXT[], 1),
  ('ISO/IEC 29110-1-1', '29110-1-1-02', 'Se identifican las partes de ISO/IEC 29110 aplicables a la organización y el propósito de cada una.', 'Matriz de partes aplicables', 'GP, LT', ARRAY['GP','LT']::TEXT[], 2),
  ('ISO/IEC 29110-1-1', '29110-1-1-03', 'Se utiliza el vocabulario oficial de la familia en los documentos y registros del proyecto.', 'Glosario del proyecto alineado a ISO/IEC 29110', 'LT, AN, ET', ARRAY['LT','AN','ET']::TEXT[], 3),
  ('ISO/IEC 29110-1-1', '29110-1-1-04', 'Se reconocen los beneficios, limitaciones y condiciones de aplicación del modelo de perfiles.', 'Informe de beneficios y restricciones', 'GP, CL', ARRAY['GP','CL']::TEXT[], 4),
  ('ISO/IEC 29110-1-1', '29110-1-1-05', 'Se difunde la visión general de la norma al equipo y a las partes interesadas.', 'Registro de difusión o capacitación', 'GP, LT, ET', ARRAY['GP','LT','ET']::TEXT[], 5),

  -- ISO/IEC 29110-1-2 Vocabulario
  ('ISO/IEC 29110-1-2', '29110-1-2-01', 'Se definen los términos clave de la familia ISO/IEC 29110 utilizados por la organización.', 'Glosario institucional de términos ISO/IEC 29110', 'LT, AN, ET', ARRAY['LT','AN','ET']::TEXT[], 1),
  ('ISO/IEC 29110-1-2', '29110-1-2-02', 'Se verifica que los términos se utilicen de forma consistente en los documentos del proyecto.', 'Registro de revisión de consistencia terminológica', 'LT, AN', ARRAY['LT','AN']::TEXT[], 2),
  ('ISO/IEC 29110-1-2', '29110-1-2-03', 'Se mapean los términos oficiales a los documentos, roles y productos de trabajo de la organización.', 'Matriz de equivalencia terminológica', 'AN, ET', ARRAY['AN','ET']::TEXT[], 3),
  ('ISO/IEC 29110-1-2', '29110-1-2-04', 'Se controlan las versiones y cambios del glosario de términos.', 'Glosario versionado y control de cambios', 'LT, ET', ARRAY['LT','ET']::TEXT[], 4),
  ('ISO/IEC 29110-1-2', '29110-1-2-05', 'Se capacita al equipo en el vocabulario común para evitar interpretaciones ambiguas.', 'Registro de capacitación en vocabulario', 'GP, LT, ET', ARRAY['GP','LT','ET']::TEXT[], 5),

  -- ISO/IEC 29110-2-1 Marco y taxonomía
  ('ISO/IEC 29110-2-1', '29110-2-1-01', 'Se clasifica la VSE según su tamaño, dominio y características para ubicarla en la taxonomía de perfiles.', 'Ficha de clasificación de la VSE', 'GP, LT', ARRAY['GP','LT']::TEXT[], 1),
  ('ISO/IEC 29110-2-1', '29110-2-1-02', 'Se selecciona el perfil objetivo y se justifica su correspondencia con la organización y sus proyectos.', 'Perfil objetivo seleccionado y justificado', 'GP, LT, CL', ARRAY['GP','LT','CL']::TEXT[], 2),
  ('ISO/IEC 29110-2-1', '29110-2-1-03', 'Se identifican los procesos de gestión e implementación aplicables al perfil seleccionado.', 'Mapa de procesos aplicables', 'GP, LT, AN', ARRAY['GP','LT','AN']::TEXT[], 3),
  ('ISO/IEC 29110-2-1', '29110-2-1-04', 'Se documenta el alcance y la taxonomía adoptada para la evaluación de la organización.', 'Documento de alcance y taxonomía', 'GP, LT', ARRAY['GP','LT']::TEXT[], 4),
  ('ISO/IEC 29110-2-1', '29110-2-1-05', 'Se revisa la coherencia entre el perfil seleccionado, las partes 4-1 y las guías 5-x aplicables.', 'Informe de coherencia de perfil y guías', 'GP, LT, AN, DIS', ARRAY['GP','LT','AN','DIS']::TEXT[], 5),

  -- ISO/IEC 29110-3-1 Guía de evaluación y certificación
  ('ISO/IEC 29110-3-1', '29110-3-1-01', 'Se define el alcance de la evaluación y los procesos, proyectos o sitios que serán evaluados.', 'Alcance de la evaluación documentado', 'GP, LT, CL', ARRAY['GP','LT','CL']::TEXT[], 1),
  ('ISO/IEC 29110-3-1', '29110-3-1-02', 'Se seleccionan los criterios de evaluación y las evidencias requeridas para cada proceso.', 'Matriz de criterios y evidencias', 'GP, LT, AN', ARRAY['GP','LT','AN']::TEXT[], 2),
  ('ISO/IEC 29110-3-1', '29110-3-1-03', 'Se planifica la evaluación con responsables, fechas, métodos y recursos.', 'Plan de evaluación aprobado', 'GP, LT', ARRAY['GP','LT']::TEXT[], 3),
  ('ISO/IEC 29110-3-1', '29110-3-1-04', 'Se ejecuta la evaluación y se registran hallazgos, evidencias y no conformidades.', 'Informe de hallazgos y evidencias', 'GP, LT, ET', ARRAY['GP','LT','ET']::TEXT[], 4),
  ('ISO/IEC 29110-3-1', '29110-3-1-05', 'Se definen acciones de mejora y se verifica su cierre antes de la certificación.', 'Plan de acciones de mejora y cierre', 'GP, LT, CL', ARRAY['GP','LT','CL']::TEXT[], 5),

  -- ISO/IEC 29110-3-2 Requisitos de conformidad para organismos de certificación
  ('ISO/IEC 29110-3-2', '29110-3-2-01', 'Se identifican los requisitos de competencia e imparcialidad aplicables al organismo de certificación.', 'Matriz de requisitos del organismo', 'GP, LT', ARRAY['GP','LT']::TEXT[], 1),
  ('ISO/IEC 29110-3-2', '29110-3-2-02', 'Se verifican las condiciones de imparcialidad, confidencialidad y conflicto de interés.', 'Declaración de imparcialidad y confidencialidad', 'GP, CL', ARRAY['GP','CL']::TEXT[], 2),
  ('ISO/IEC 29110-3-2', '29110-3-2-03', 'Se documenta el procedimiento de certificación y los criterios de decisión.', 'Procedimiento de certificación', 'GP, LT', ARRAY['GP','LT']::TEXT[], 3),
  ('ISO/IEC 29110-3-2', '29110-3-2-04', 'Se mantienen registros de competencia de auditores y de las auditorías realizadas.', 'Expediente de competencia y registros de auditoría', 'LT, ET', ARRAY['LT','ET']::TEXT[], 4),
  ('ISO/IEC 29110-3-2', '29110-3-2-05', 'Se gestionan las quejas y apelaciones relacionadas con el proceso de certificación.', 'Registro de quejas y apelaciones atendidas', 'GP, CL', ARRAY['GP','CL']::TEXT[], 5),

  -- ISO/IEC 29110-5-3 Guía de prestación de servicios
  ('ISO/IEC 29110-5-3', '29110-5-3-01', 'Se define el catálogo de servicios de TI y el alcance de cada servicio ofrecido.', 'Catálogo de servicios documentado', 'GP, LT, CL', ARRAY['GP','LT','CL']::TEXT[], 1),
  ('ISO/IEC 29110-5-3', '29110-5-3-02', 'Se establecen y revisan acuerdos de nivel de servicio (SLA) con los clientes.', 'Acuerdos de nivel de servicio aprobados', 'GP, CL, LT', ARRAY['GP','CL','LT']::TEXT[], 2),
  ('ISO/IEC 29110-5-3', '29110-5-3-03', 'Se gestionan incidentes y solicitudes de servicio mediante una mesa de ayuda.', 'Registro de incidentes y solicitudes atendidas', 'LT, ET, CL', ARRAY['LT','ET','CL']::TEXT[], 3),
  ('ISO/IEC 29110-5-3', '29110-5-3-04', 'Se planifica la continuidad y disponibilidad de los servicios críticos.', 'Plan de continuidad del servicio', 'GP, LT, ET', ARRAY['GP','LT','ET']::TEXT[], 4),
  ('ISO/IEC 29110-5-3', '29110-5-3-05', 'Se miden los niveles de servicio y se aplican acciones de mejora.', 'Informe de niveles de servicio y mejora', 'GP, LT, CL', ARRAY['GP','LT','CL']::TEXT[], 5),

  -- ISO/IEC 29110-5-4 Guía de desarrollo ágil de software
  ('ISO/IEC 29110-5-4', '29110-5-4-01', 'Se gestiona un backlog priorizado y acordado con el cliente.', 'Product backlog priorizado', 'AN, CL, LT', ARRAY['AN','CL','LT']::TEXT[], 1),
  ('ISO/IEC 29110-5-4', '29110-5-4-02', 'Se planifican y ejecutan iteraciones o sprints con objetivos verificables.', 'Plan de iteración y registro de avances', 'GP, LT, AN', ARRAY['GP','LT','AN']::TEXT[], 2),
  ('ISO/IEC 29110-5-4', '29110-5-4-03', 'Se realizan revisiones y retrospectivas al cierre de cada iteración.', 'Actas de revisión y retrospectiva', 'GP, LT, ET', ARRAY['GP','LT','ET']::TEXT[], 3),
  ('ISO/IEC 29110-5-4', '29110-5-4-04', 'Se mantiene la trazabilidad de requisitos y las evidencias exigidas por el Perfil Básico durante el ciclo ágil.', 'Matriz de trazabilidad y evidencias del Perfil Básico', 'AN, LT, CL', ARRAY['AN','LT','CL']::TEXT[], 4),
  ('ISO/IEC 29110-5-4', '29110-5-4-05', 'Se entrega al cliente un incremento de software validado al final de la iteración.', 'Incremento validado y acta de aceptación', 'PR, CL, ET', ARRAY['PR','CL','ET']::TEXT[], 5),

  -- ISO/IEC 29110-4-1 Especificaciones de perfil: Grupo de perfiles genéricos
  ('ISO/IEC 29110-4-1', '29110-4-1-01', 'Se selecciona el grupo de perfiles genéricos que corresponde al tipo de organización y proyecto.', 'Perfil genérico seleccionado', 'GP, LT, AN', ARRAY['GP','LT','AN']::TEXT[], 1),
  ('ISO/IEC 29110-4-1', '29110-4-1-02', 'Se verifica la correspondencia entre el perfil seleccionado y las características de la VSE.', 'Informe de correspondencia perfil-organización', 'GP, LT, CL', ARRAY['GP','LT','CL']::TEXT[], 2),
  ('ISO/IEC 29110-4-1', '29110-4-1-03', 'Se identifican los procesos, resultados y productos de trabajo exigidos por el perfil.', 'Matriz de procesos y productos del perfil', 'AN, DIS, PR', ARRAY['AN','DIS','PR']::TEXT[], 3),
  ('ISO/IEC 29110-4-1', '29110-4-1-04', 'Se documentan los requisitos del perfil que deben evidenciarse en la evaluación.', 'Lista de requisitos del perfil', 'GP, LT, AN', ARRAY['GP','LT','AN']::TEXT[], 4),
  ('ISO/IEC 29110-4-1', '29110-4-1-05', 'Se controlan los cambios de perfil y su impacto en los procesos y evidencias.', 'Registro de cambios de perfil', 'GP, LT', ARRAY['GP','LT']::TEXT[], 5),

  -- ISO/IEC 29110-5-1-1 Perfil de Entrada
  ('ISO/IEC 29110-5-1-1', '29110-5-1-1-01', 'Se planifica el proyecto del Perfil de Entrada con alcance, tareas, responsables y entregables.', 'Plan del proyecto del Perfil de Entrada', 'GP, LT, CL', ARRAY['GP','LT','CL']::TEXT[], 1),
  ('ISO/IEC 29110-5-1-1', '29110-5-1-1-02', 'Se documentan y validan los requisitos básicos del software con el cliente.', 'Documento de requisitos básicos validado', 'AN, CL, LT', ARRAY['AN','CL','LT']::TEXT[], 2),
  ('ISO/IEC 29110-5-1-1', '29110-5-1-1-03', 'Se construyen e integran los componentes del software conforme a los requisitos.', 'Software construido e integrado', 'PR, DIS, LT', ARRAY['PR','DIS','LT']::TEXT[], 3),
  ('ISO/IEC 29110-5-1-1', '29110-5-1-1-04', 'Se prueban el software y sus componentes para verificar el cumplimiento de los requisitos.', 'Registro de pruebas del software', 'PR, ET, LT', ARRAY['PR','ET','LT']::TEXT[], 4),
  ('ISO/IEC 29110-5-1-1', '29110-5-1-1-05', 'Se entrega el producto y se obtiene la validación o aceptación del cliente.', 'Acta de entrega y aceptación', 'CL, LT, ET', ARRAY['CL','LT','ET']::TEXT[], 5),

  -- ISO/IEC 29110-5-1-3 Perfil Intermedio
  ('ISO/IEC 29110-5-1-3', '29110-5-1-3-01', 'Se planifica el proyecto considerando múltiples equipos, dependencias y recursos compartidos.', 'Plan del proyecto con dependencias y recursos', 'GP, LT, CL', ARRAY['GP','LT','CL']::TEXT[], 1),
  ('ISO/IEC 29110-5-1-3', '29110-5-1-3-02', 'Se gestionan los requisitos y los cambios con trazabilidad durante todo el ciclo de vida.', 'Matriz de requisitos y control de cambios', 'AN, LT, CL', ARRAY['AN','LT','CL']::TEXT[], 2),
  ('ISO/IEC 29110-5-1-3', '29110-5-1-3-03', 'Se define y verifica la arquitectura del software y las interfaces entre componentes.', 'Documento de arquitectura verificado', 'DIS, LT, PR', ARRAY['DIS','LT','PR']::TEXT[], 3),
  ('ISO/IEC 29110-5-1-3', '29110-5-1-3-04', 'Se asegura la calidad mediante revisiones, pruebas y control de la integración.', 'Informe de calidad e integración', 'ET, PR, LT', ARRAY['ET','PR','LT']::TEXT[], 4),
  ('ISO/IEC 29110-5-1-3', '29110-5-1-3-05', 'Se entrega el producto y se evalúa la satisfacción del cliente con los resultados.', 'Acta de entrega y encuesta de satisfacción', 'CL, LT, GP', ARRAY['CL','LT','GP']::TEXT[], 5),

  -- ISO/IEC 29110-5-1-4 Perfil Avanzado
  ('ISO/IEC 29110-5-1-4', '29110-5-1-4-01', 'Se ejerce el gobierno del portafolio de proyectos y se alinean con los objetivos de la organización.', 'Plan de gobierno y portafolio', 'GP, LT, CL', ARRAY['GP','LT','CL']::TEXT[], 1),
  ('ISO/IEC 29110-5-1-4', '29110-5-1-4-02', 'Se miden los procesos y el desempeño mediante métricas e indicadores definidos.', 'Cuadro de mando y métricas de proceso', 'GP, LT', ARRAY['GP','LT']::TEXT[], 2),
  ('ISO/IEC 29110-5-1-4', '29110-5-1-4-03', 'Se gestionan riesgos y oportunidades con planes de respuesta y seguimiento.', 'Registro de riesgos y oportunidades', 'GP, LT, ET', ARRAY['GP','LT','ET']::TEXT[], 3),
  ('ISO/IEC 29110-5-1-4', '29110-5-1-4-04', 'Se ejecutan acciones de mejora continua e innovación sobre los procesos de software.', 'Plan de mejora continua e innovación', 'GP, LT, ET', ARRAY['GP','LT','ET']::TEXT[], 4),
  ('ISO/IEC 29110-5-1-4', '29110-5-1-4-05', 'Se evalúa la alineación estratégica y la satisfacción de las partes interesadas.', 'Informe de alineación y satisfacción', 'GP, CL, LT', ARRAY['GP','CL','LT']::TEXT[], 5),

  -- ISO/IEC 29110-5-6-1 Ingeniería de sistemas: Perfil de Entrada
  ('ISO/IEC 29110-5-6-1', '29110-5-6-1-01', 'Se define el concepto de operación, los stakeholders y el alcance del sistema.', 'Documento de concepto de operación', 'GP, LT, CL', ARRAY['GP','LT','CL']::TEXT[], 1),
  ('ISO/IEC 29110-5-6-1', '29110-5-6-1-02', 'Se elicitan y documentan los requisitos del sistema y sus criterios de aceptación.', 'Especificación de requisitos del sistema', 'AN, CL, LT', ARRAY['AN','CL','LT']::TEXT[], 2),
  ('ISO/IEC 29110-5-6-1', '29110-5-6-1-03', 'Se define la arquitectura del sistema y sus interfaces principales.', 'Documento de arquitectura del sistema', 'DIS, LT, AN', ARRAY['DIS','LT','AN']::TEXT[], 3),
  ('ISO/IEC 29110-5-6-1', '29110-5-6-1-04', 'Se integran los elementos del sistema y se verifica su funcionamiento.', 'Registro de integración y verificación del sistema', 'ET, PR, LT', ARRAY['ET','PR','LT']::TEXT[], 4),
  ('ISO/IEC 29110-5-6-1', '29110-5-6-1-05', 'Se entrega el sistema y se valida su aceptación con el cliente.', 'Acta de entrega y validación del sistema', 'CL, LT, ET', ARRAY['CL','LT','ET']::TEXT[], 5),

  -- ISO/IEC 29110-5-6-2 Ingeniería de sistemas: Perfil Básico
  ('ISO/IEC 29110-5-6-2', '29110-5-6-2-01', 'Se planifica el proyecto de ingeniería de sistemas con alcance, hitos, riesgos y recursos.', 'Plan del proyecto de sistemas', 'GP, LT, CL', ARRAY['GP','LT','CL']::TEXT[], 1),
  ('ISO/IEC 29110-5-6-2', '29110-5-6-2-02', 'Se definen los requisitos del sistema y se mantiene su trazabilidad.', 'Especificación y matriz de trazabilidad del sistema', 'AN, LT, CL', ARRAY['AN','LT','CL']::TEXT[], 2),
  ('ISO/IEC 29110-5-6-2', '29110-5-6-2-03', 'Se diseña la arquitectura del sistema, los componentes y las interfaces.', 'Documento de arquitectura e interfaces del sistema', 'DIS, LT, PR', ARRAY['DIS','LT','PR']::TEXT[], 3),
  ('ISO/IEC 29110-5-6-2', '29110-5-6-2-04', 'Se integra, verifica y valida el sistema conforme a los requisitos y criterios de aceptación.', 'Informe de integración, verificación y validación', 'ET, PR, LT', ARRAY['ET','PR','LT']::TEXT[], 4),
  ('ISO/IEC 29110-5-6-2', '29110-5-6-2-05', 'Se entrega el sistema, se documenta su operación y se planifica su mantenimiento.', 'Paquete de entrega y plan de mantenimiento', 'CL, LT, ET', ARRAY['CL','LT','ET']::TEXT[], 5)
) AS v (
  norma_codigo,
  codigo,
  enunciado,
  producto_esperado,
  rol_responsable,
  roles_vse,
  orden
)
  ON v.norma_codigo = n.codigo
WHERE a.codigo = 'VER'
ON CONFLICT (apartado_id, codigo) DO UPDATE
SET enunciado = EXCLUDED.enunciado,
    producto_esperado = EXCLUDED.producto_esperado,
    rol_responsable = EXCLUDED.rol_responsable,
    roles_vse = EXCLUDED.roles_vse,
    orden = EXCLUDED.orden,
    updated_at = NOW();

COMMIT;
