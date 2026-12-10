-- =============================================================================
-- PROYECTO: ISO-Guía 29110 (ESPE - Aseguramiento de la Calidad del Software)
-- TAREA: ISO-04 - Seed de datos iniciales
-- ARCHIVO: 05_seed_perfil_basico_5_1_2.sql
-- DESCRIPCIÓN:
--   Inserta de forma idempotente los 10 apartados y 40 ítems de verificación
--   del Perfil Básico ISO/IEC 29110-5-1-2. Las claves foráneas se resuelven
--   por código y las listas roles_vse respetan el CHECK de 01_tablas.
--
--   Ejecutar después de 04_seed_familia_normas.sql.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. APARTADOS DEL PERFIL BÁSICO (GP.1 a GP.4 e IS.1 a IS.6)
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
  v.codigo,
  v.proceso,
  v.nombre,
  v.descripcion,
  v.orden
FROM public.norma n
CROSS JOIN (VALUES
  ('GP.1', 'GP', 'Planificación del proyecto', 'Definición del alcance, estimación, plan del proyecto y entorno de trabajo.', 1),
  ('GP.2', 'GP', 'Ejecución del plan', 'Ejecución de las actividades planificadas, gestión de cambios, comunicación y riesgos.', 2),
  ('GP.3', 'GP', 'Evaluación y control del proyecto', 'Seguimiento del avance, calidad, configuración, indicadores y no conformidades.', 3),
  ('GP.4', 'GP', 'Cierre del proyecto', 'Aceptación del cliente, lecciones aprendidas y archivo de evidencias.', 4),
  ('IS.1', 'IS', 'Inicio de la implementación', 'Revisión del alcance, requisitos iniciales, restricciones y planificación técnica.', 5),
  ('IS.2', 'IS', 'Análisis de requisitos del software', 'Elicitación, documentación, validación y trazabilidad de requisitos.', 6),
  ('IS.3', 'IS', 'Diseño arquitectónico y detallado', 'Arquitectura, componentes, interfaces, datos y verificación del diseño.', 7),
  ('IS.4', 'IS', 'Construcción del software', 'Codificación, pruebas unitarias, revisión de código y documentación técnica.', 8),
  ('IS.5', 'IS', 'Integración y pruebas del software', 'Integración, pruebas de sistema y regresión, defectos y verificación final.', 9),
  ('IS.6', 'IS', 'Entrega del producto', 'Preparación, validación de aceptación, capacitación y cierre de la entrega.', 10)
) AS v (codigo, proceso, nombre, descripcion, orden)
WHERE n.codigo = 'ISO/IEC 29110-5-1-2'
  AND n.edicion = 'Edición vigente'
ON CONFLICT (norma_id, codigo) DO UPDATE
SET proceso = EXCLUDED.proceso,
    nombre = EXCLUDED.nombre,
    descripcion = EXCLUDED.descripcion,
    orden = EXCLUDED.orden,
    updated_at = NOW();

-- -----------------------------------------------------------------------------
-- 2. ÍTEMS DE VERIFICACIÓN DEL PERFIL BÁSICO (40 ítems)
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
  -- GP.1 Planificación del proyecto
  ('GP.1', 'GP.1.1', 'Se revisa el Enunciado del Trabajo con el cliente y se confirman alcance, entregables y criterios de aceptación.', 'Enunciado del Trabajo revisado y firmado', 'GP, LT, CL', ARRAY['GP','LT','CL']::TEXT[], 1),
  ('GP.1', 'GP.1.2', 'Se estiman el esfuerzo, el costo y los recursos necesarios para ejecutar el proyecto.', 'Estimación de esfuerzo, costo y recursos', 'GP, LT', ARRAY['GP','LT']::TEXT[], 2),
  ('GP.1', 'GP.1.3', 'Se elabora el Plan del Proyecto con cronograma, hitos, riesgos, responsabilidades y criterios de calidad.', 'Plan del Proyecto aprobado', 'GP, LT, CL', ARRAY['GP','LT','CL']::TEXT[], 3),
  ('GP.1', 'GP.1.4', 'Se establecen el repositorio de trabajo, las herramientas, el control de versiones y los canales de comunicación.', 'Entorno de trabajo y repositorio configurados', 'GP, LT, ET', ARRAY['GP','LT','ET']::TEXT[], 4),

  -- GP.2 Ejecución del plan
  ('GP.2', 'GP.2.1', 'Se ejecutan las actividades del Plan del Proyecto y se registra el avance real de las tareas.', 'Registro de avance y tareas ejecutadas', 'GP, LT, ET', ARRAY['GP','LT','ET']::TEXT[], 1),
  ('GP.2', 'GP.2.2', 'Se gestionan las solicitudes de cambio y se evalúa su impacto en alcance, plazo y costo.', 'Registro de cambios aprobados y evaluados', 'GP, LT, CL', ARRAY['GP','LT','CL']::TEXT[], 2),
  ('GP.2', 'GP.2.3', 'Se mantiene comunicación formal con el cliente y el equipo mediante reuniones, actas y acuerdos.', 'Actas de reunión y matriz de comunicación', 'GP, LT, CL', ARRAY['GP','LT','CL']::TEXT[], 3),
  ('GP.2', 'GP.2.4', 'El repositorio del proyecto tiene respaldo periódico y se identifican, evalúan y atienden los riesgos, incidencias y acciones correctivas.', 'Respaldo del repositorio y registro de riesgos e incidencias', 'GP, LT, ET', ARRAY['GP','LT','ET']::TEXT[], 4),

  -- GP.3 Evaluación y control del proyecto
  ('GP.3', 'GP.3.1', 'Se realizan reuniones de revisión de avance y se comparan los resultados con el plan aprobado.', 'Informe de avance y desviaciones', 'GP, LT, ET', ARRAY['GP','LT','ET']::TEXT[], 1),
  ('GP.3', 'GP.3.2', 'Se verifica la calidad de los productos de trabajo mediante revisiones y listas de verificación.', 'Registros de revisión y verificación de productos', 'GP, LT, AN, DIS, PR', ARRAY['GP','LT','AN','DIS','PR']::TEXT[], 2),
  ('GP.3', 'GP.3.3', 'Se controla la configuración y el versionado de los productos de trabajo y de las evidencias.', 'Línea base y registro de configuración', 'GP, LT, ET', ARRAY['GP','LT','ET']::TEXT[], 3),
  ('GP.3', 'GP.3.4', 'Se evalúa el cumplimiento de los objetivos e indicadores del proyecto y se informa al cliente.', 'Informe de indicadores y cumplimiento', 'GP, LT, CL', ARRAY['GP','LT','CL']::TEXT[], 4),
  ('GP.3', 'GP.3.5', 'Se gestionan las no conformidades y brechas detectadas hasta su corrección y cierre.', 'Registro de no conformidades cerradas', 'GP, LT, ET', ARRAY['GP','LT','ET']::TEXT[], 5),

  -- GP.4 Cierre del proyecto
  ('GP.4', 'GP.4.1', 'Se confirma la aceptación formal de los entregables por parte del cliente.', 'Acta de aceptación del cliente', 'GP, CL', ARRAY['GP','CL']::TEXT[], 1),
  ('GP.4', 'GP.4.2', 'Se documentan los resultados del proyecto, las lecciones aprendidas y las recomendaciones.', 'Informe de cierre y lecciones aprendidas', 'GP, LT, ET', ARRAY['GP','LT','ET']::TEXT[], 2),
  ('GP.4', 'GP.4.3', 'Se archivan los productos, evidencias y registros del proyecto para su consulta posterior.', 'Repositorio del proyecto archivado', 'GP, LT, ET', ARRAY['GP','LT','ET']::TEXT[], 3),

  -- IS.1 Inicio de la implementación
  ('IS.1', 'IS.1.1', 'El equipo revisó el Plan del proyecto al iniciar la implementación, junto con el Enunciado del Trabajo y los requisitos de alto nivel con el cliente.', 'Acta de reunión y requisitos iniciales revisados', 'LT, ET, AN, CL', ARRAY['LT','ET','AN','CL']::TEXT[], 1),
  ('IS.1', 'IS.1.2', 'Se define el alcance técnico y la arquitectura inicial de la solución de software.', 'Documento de alcance técnico y arquitectura preliminar', 'LT, DIS, AN', ARRAY['LT','DIS','AN']::TEXT[], 2),
  ('IS.1', 'IS.1.3', 'Se identifican los estándares, tecnologías, restricciones y dependencias aplicables.', 'Registro de restricciones, estándares y dependencias', 'LT, DIS, PR', ARRAY['LT','DIS','PR']::TEXT[], 3),
  ('IS.1', 'IS.1.4', 'Se planifican las actividades de implementación, verificación y pruebas del software.', 'Plan de implementación y pruebas', 'LT, AN, PR', ARRAY['LT','AN','PR']::TEXT[], 4),

  -- IS.2 Análisis de requisitos del software
  ('IS.2', 'IS.2.1', 'Se elicitan y documentan los requisitos funcionales y no funcionales del software.', 'Especificación de Requisitos del Software (SRS)', 'AN, LT, CL', ARRAY['AN','LT','CL']::TEXT[], 1),
  ('IS.2', 'IS.2.2', 'Se analizan, priorizan y validan los requisitos con el cliente y las partes interesadas.', 'SRS validada y priorizada', 'AN, CL, LT', ARRAY['AN','CL','LT']::TEXT[], 2),
  ('IS.2', 'IS.2.3', 'Se verifica la trazabilidad y consistencia entre requisitos, criterios de aceptación y productos.', 'Matriz de trazabilidad de requisitos', 'AN, LT', ARRAY['AN','LT']::TEXT[], 3),
  ('IS.2', 'IS.2.4', 'Se actualizan los requisitos ante cambios aprobados y se mantiene el control de versiones.', 'SRS actualizada y control de cambios', 'AN, LT, GP', ARRAY['AN','LT','GP']::TEXT[], 4),

  -- IS.3 Diseño arquitectónico y detallado
  ('IS.3', 'IS.3.1', 'Se diseña la arquitectura del software y se descompone en componentes identificables.', 'Documento de arquitectura y componentes', 'DIS, LT', ARRAY['DIS','LT']::TEXT[], 1),
  ('IS.3', 'IS.3.2', 'Se diseña el detalle de los componentes, interfaces, datos y estructuras de control.', 'Especificación de diseño detallado', 'DIS, AN, PR', ARRAY['DIS','AN','PR']::TEXT[], 2),
  ('IS.3', 'IS.3.3', 'Se verifica que el diseño satisface los requisitos, restricciones y criterios de calidad.', 'Registro de verificación del diseño', 'DIS, LT, AN', ARRAY['DIS','LT','AN']::TEXT[], 3),
  ('IS.3', 'IS.3.4', 'Se actualiza el diseño ante cambios de requisitos o defectos detectados.', 'Diseño actualizado y versionado', 'DIS, LT, PR', ARRAY['DIS','LT','PR']::TEXT[], 4),

  -- IS.4 Construcción del software
  ('IS.4', 'IS.4.1', 'Se codifican los componentes conforme al diseño y a los estándares de codificación definidos.', 'Código fuente versionado', 'PR, DIS', ARRAY['PR','DIS']::TEXT[], 1),
  ('IS.4', 'IS.4.2', 'Se realizan pruebas unitarias de los componentes construidos y se registran los resultados.', 'Casos y resultados de pruebas unitarias', 'PR, LT', ARRAY['PR','LT']::TEXT[], 2),
  ('IS.4', 'IS.4.3', 'Se revisa el código y se corrigen los defectos detectados antes de integrar los componentes.', 'Registro de revisión de código y defectos corregidos', 'PR, LT, ET', ARRAY['PR','LT','ET']::TEXT[], 3),
  ('IS.4', 'IS.4.4', 'Se actualiza la documentación técnica del código y de los componentes construidos.', 'Documentación técnica actualizada', 'PR, DIS, LT', ARRAY['PR','DIS','LT']::TEXT[], 4),

  -- IS.5 Integración y pruebas del software
  ('IS.5', 'IS.5.1', 'Se integran los componentes y se verifican las interfaces y dependencias entre ellos.', 'Build integrado y registro de integración', 'PR, ET, LT', ARRAY['PR','ET','LT']::TEXT[], 1),
  ('IS.5', 'IS.5.2', 'Se ejecutan pruebas de integración, de sistema y de regresión conforme al plan de pruebas.', 'Plan y resultados de pruebas', 'ET, PR, LT', ARRAY['ET','PR','LT']::TEXT[], 2),
  ('IS.5', 'IS.5.3', 'Se registran, clasifican y dan seguimiento a los defectos encontrados hasta su corrección.', 'Registro de defectos y estado de corrección', 'ET, PR, LT', ARRAY['ET','PR','LT']::TEXT[], 3),
  ('IS.5', 'IS.5.4', 'Se verifica el cumplimiento de los requisitos y criterios de aceptación antes de la entrega.', 'Informe de verificación y validación', 'ET, AN, CL, LT', ARRAY['ET','AN','CL','LT']::TEXT[], 4),

  -- IS.6 Entrega del producto
  ('IS.6', 'IS.6.1', 'Se preparan la configuración de software, el producto, los instaladores, la guía de usuario y el documento de mantenimiento para la entrega.', 'Configuración de software, guía de usuario y documento de mantenimiento', 'LT, ET, PR', ARRAY['LT','ET','PR']::TEXT[], 1),
  ('IS.6', 'IS.6.2', 'Se ejecuta la validación de aceptación del producto con el cliente.', 'Acta de validación y aceptación del cliente', 'CL, LT, ET', ARRAY['CL','LT','ET']::TEXT[], 2),
  ('IS.6', 'IS.6.3', 'Se capacita al cliente o usuario en el uso, operación y soporte del producto entregado.', 'Registro de capacitación y manual de usuario', 'ET, CL, LT', ARRAY['ET','CL','LT']::TEXT[], 3),
  ('IS.6', 'IS.6.4', 'Se cierra la entrega, se archivan las evidencias y se registran las lecciones aprendidas técnicas.', 'Acta de entrega y evidencias archivadas', 'LT, ET, GP', ARRAY['LT','ET','GP']::TEXT[], 4)
) AS v (
  apartado_codigo,
  codigo,
  enunciado,
  producto_esperado,
  rol_responsable,
  roles_vse,
  orden
)
  ON v.apartado_codigo = a.codigo
WHERE n.codigo = 'ISO/IEC 29110-5-1-2'
  AND n.edicion = 'Edición vigente'
ON CONFLICT (apartado_id, codigo) DO UPDATE
SET enunciado = EXCLUDED.enunciado,
    producto_esperado = EXCLUDED.producto_esperado,
    rol_responsable = EXCLUDED.rol_responsable,
    roles_vse = EXCLUDED.roles_vse,
    orden = EXCLUDED.orden,
    updated_at = NOW();

COMMIT;
