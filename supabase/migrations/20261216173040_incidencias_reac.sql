-- Incidencias disciplinarias con el catálogo de faltas del REAC 2026 (2026-12-16).
--
-- Origen: módulo de incidencias del Registro Académico MEP (lib/faltas-mep.ts: artículos 143 y 152–157,
-- 36 faltas en 5 categorías con rebajo de conducta). Se copia el catálogo; el Registro no se toca.
--
-- Decisiones del usuario (2026-12-16):
--   1. Igual al Registro: se elige una falta del catálogo; la categoría, el rebajo y la acción correctiva
--      salen del catálogo (la base los calcula, no el navegador). Detalle libre.
--   2. Con faltas Graves, Muy Graves o Gravísimas la app SUGIERE abrir o actualizar la boleta ATO;
--      el docente decide (no se crea ninguna boleta automática).
--   3. La familia ve las incidencias de su estudiante en su portal (solo las vigentes, sin el nombre del docente).
--   Ven y registran: los docentes de la sección del estudiante y el administrador (mismo alcance que las boletas).
--   Anular: quien la registró o el administrador, con motivo. Nada se borra.
--
-- Escritura solo por funciones (security definer, esquema private) que revisan permisos; tablas de solo
-- lectura con RLS. La tabla tiene institucion_id (respaldo y restauración).

-- ============ Catálogo de faltas (global, como ato_indicadores) ============

create table public.faltas_reac (
  codigo text primary key,
  categoria text not null check (categoria in ('Muy Leve', 'Leve', 'Grave', 'Muy Grave', 'Gravísima')),
  descripcion text not null,
  ejemplos text[] not null default '{}',
  rebajo_conducta int not null check (rebajo_conducta between 0 and 100),
  suspension boolean not null default false,
  dias_suspension int,
  accion_correctiva text not null,
  articulo int not null,
  activa boolean not null default true,
  orden int not null
);

insert into public.faltas_reac (codigo, categoria, descripcion, ejemplos, rebajo_conducta, suspension, dias_suspension, accion_correctiva, articulo, activa, orden) values
  ('muy_leve_01', 'Muy Leve', 'Uso incorrecto del uniforme escolar.', array['Uso de prendas de vestir no reglamentarias', 'Uniforme incompleto o en mal estado durante la jornada lectiva']::text[], 5, false, null, 'Amonestación verbal o escrita por parte de la persona docente, con copia al padre, madre o encargado legal y al expediente del estudiante. (Art. 153, REAC 2026)', 153, true, 1),
  ('muy_leve_02', 'Muy Leve', 'Uso de accesorios personales no autorizados según las disposiciones del centro educativo.', array['Uso de accesorios prohibidos por el reglamento institucional', 'Portación de artículos personales contrarios a la normativa interna comunicada previamente']::text[], 5, false, null, 'Amonestación verbal o escrita por parte de la persona docente, con copia al padre, madre o encargado legal y al expediente del estudiante. (Art. 153, REAC 2026)', 153, true, 2),
  ('muy_leve_03', 'Muy Leve', 'Incumplimiento de las normas de presentación personal establecidas por el centro educativo, conforme a las disposiciones del MEP.', array['Incumplimiento de normas de higiene o presentación personal establecidas institucionalmente']::text[], 5, false, null, 'Amonestación verbal o escrita por parte de la persona docente, con copia al padre, madre o encargado legal y al expediente del estudiante. (Art. 153, REAC 2026)', 153, true, 3),
  ('muy_leve_04', 'Muy Leve', 'Otras faltas muy leves según la normativa interna del centro educativo, no clasificadas como leves, graves, muy graves o gravísimas en el reglamento.', array['Infracciones menores a la normativa institucional no contempladas en otras categorías']::text[], 5, false, null, 'Amonestación verbal o escrita por parte de la persona docente, con copia al padre, madre o encargado legal y al expediente del estudiante. (Art. 153, REAC 2026)', 153, true, 4),
  ('leve_01', 'Leve', 'Uso del cuaderno de comunicaciones para fines distintos al objetivo para el cual fue establecido.', array['Uso del cuaderno de comunicaciones para actividades personales o recreativas', 'Alteración o uso inapropiado del cuaderno de comunicaciones institucional']::text[], 10, false, null, 'Amonestación verbal o escrita por parte de la persona docente, con copia al padre, madre o encargado legal y al expediente del estudiante. (Art. 154, REAC 2026)', 154, true, 5),
  ('leve_02', 'Leve', 'No informar a las madres, padres o personas encargadas legales sobre la existencia de comunicaciones remitidas al hogar.', array['Omisión deliberada de entrega de comunicados oficiales a los encargados legales']::text[], 10, false, null, 'Amonestación verbal o escrita por parte de la persona docente, con copia al padre, madre o encargado legal y al expediente del estudiante. (Art. 154, REAC 2026)', 154, true, 6),
  ('leve_03', 'Leve', 'Interrupciones al proceso de aprendizaje en espacios educativos.', array['Conversaciones reiteradas que interrumpen el desarrollo de la lección', 'Comportamientos que afectan el normal desenvolvimiento de la clase']::text[], 10, false, null, 'Amonestación verbal o escrita por parte de la persona docente, con copia al padre, madre o encargado legal y al expediente del estudiante. (Art. 154, REAC 2026)', 154, true, 7),
  ('leve_04', 'Leve', 'Fuga de lecciones o de actividades curriculares y cocurriculares programadas por el centro educativo.', array['Ausencia no autorizada de lecciones regulares sin permiso docente', 'Abandono del aula sin autorización durante la jornada lectiva']::text[], 10, false, null, 'Amonestación verbal o escrita por parte de la persona docente, con copia al padre, madre o encargado legal y al expediente del estudiante. (Art. 154, REAC 2026)', 154, true, 8),
  ('leve_05', 'Leve', 'Ausencias injustificadas a actividades debidamente convocadas, no reguladas en los artículos 36° y 37° del reglamento.', array['Ausencia a actos cívicos o actividades institucionales sin justificación válida', 'Inasistencia a actividades cocurriculares oficialmente convocadas sin causa justificada']::text[], 10, false, null, 'Amonestación verbal o escrita por parte de la persona docente, con copia al padre, madre o encargado legal y al expediente del estudiante. (Art. 154, REAC 2026)', 154, true, 9),
  ('leve_06', 'Leve', 'Otras faltas leves según la normativa interna del centro educativo, no clasificadas como muy leves, graves, muy graves o gravísimas.', array['Infracciones a la normativa institucional de naturaleza leve no contempladas en otras categorías']::text[], 10, false, null, 'Amonestación verbal o escrita por parte de la persona docente, con copia al padre, madre o encargado legal y al expediente del estudiante. (Art. 154, REAC 2026)', 154, true, 10),
  ('grave_01', 'Grave', 'Daño contra bienes del centro educativo, del personal o de otros miembros de la comunidad educativa, incluyendo vehículos de transporte estudiantil.', array['Daño al mobiliario, infraestructura o equipo tecnológico del colegio', 'Destrucción de pertenencias personales de estudiantes, docentes o personal administrativo', 'Daño a bienes de terceros vinculados al centro educativo']::text[], 20, false, null, 'A criterio del centro educativo: traslado de sección, reparación de la ofensa mediante retractación pública y disculpas formales, o reparación/reposición del bien dañado. (Art. 155, REAC 2026)', 155, true, 11),
  ('grave_02', 'Grave', 'Sustracción de bienes del centro educativo o de bienes personales de los miembros de la comunidad educativa.', array['Hurto de pertenencias de compañeros, docentes o personal del centro', 'Robo de material, equipo o activos institucionales']::text[], 20, false, null, 'A criterio del centro educativo: traslado de sección, reparación de la ofensa mediante retractación pública y disculpas formales, o reparación/reposición del bien dañado. (Art. 155, REAC 2026)', 155, true, 12),
  ('grave_03', 'Grave', 'Uso sin consentimiento de las pertenencias de integrantes de la comunidad educativa.', array['Uso de útiles, dispositivos o artículos personales de compañeros sin su autorización']::text[], 20, false, null, 'A criterio del centro educativo: traslado de sección, reparación de la ofensa mediante retractación pública y disculpas formales, o reparación/reposición del bien dañado. (Art. 155, REAC 2026)', 155, true, 13),
  ('grave_04', 'Grave', 'Uso del lenguaje vulgar o soez, así como trato o hechos irrespetuosos hacia la dirección, el personal docente, estudiantes, encargados legales y demás miembros de la comunidad educativa.', array['Uso de palabras ofensivas o soeces dirigidas a docentes o compañeros', 'Insultos, gestos irrespetuosos o conductas ofensivas hacia la comunidad educativa']::text[], 20, false, null, 'A criterio del centro educativo: traslado de sección, reparación de la ofensa mediante retractación pública y disculpas formales, o reparación/reposición del bien dañado. (Art. 155, REAC 2026)', 155, true, 14),
  ('grave_05', 'Grave', 'Colocación de letreros, dibujos o gráficos no autorizados en la infraestructura, mobiliario u otros bienes del centro educativo.', array['Grafiti en paredes, puertas o mobiliario del colegio', 'Escritura o dibujos no autorizados en pupitres, paredes o instalaciones']::text[], 20, false, null, 'A criterio del centro educativo: traslado de sección, reparación de la ofensa mediante retractación pública y disculpas formales, o reparación/reposición del bien dañado. (Art. 155, REAC 2026)', 155, true, 15),
  ('grave_06', 'Grave', 'Alteración, falsificación o plagio de pruebas o cualquier otro tipo de trabajo académico, en beneficio propio o de otros estudiantes.', array['Copia durante la realización de pruebas escritas', 'Plagio de tareas, proyectos u otros trabajos académicos', 'Falsificación de firmas en instrumentos de evaluación']::text[], 20, false, null, 'A criterio del centro educativo: traslado de sección, reparación de la ofensa mediante retractación pública y disculpas formales, o reparación/reposición del bien dañado. (Art. 155, REAC 2026)', 155, true, 16),
  ('grave_07', 'Grave', 'Sustracción, reproducción, distribución o divulgación de pruebas antes de su aplicación.', array['Filtración de exámenes previo a su realización', 'Distribución no autorizada de materiales de evaluación entre estudiantes']::text[], 20, true, 15, 'Inasistencia al centro educativo por un período de quince (15) días naturales, contados a partir de la firmeza del acto. (Art. 155, REAC 2026)', 155, true, 17),
  ('grave_08', 'Grave', 'Portación, consumo, fumado o vapeo de cigarrillos, sistemas electrónicos de administración de nicotina (SEAN), sistemas similares sin nicotina (SSSN) y dispositivos de tabaco calentado.', array['Fumar cigarrillos convencionales dentro del centro educativo', 'Uso de cigarrillos electrónicos, vaporizadores o dispositivos de nicotina', 'Portación de dispositivos de tabaco calentado en la institución']::text[], 20, true, 15, 'Inasistencia al centro educativo por un período de quince (15) días naturales, contados a partir de la firmeza del acto. (Art. 155, REAC 2026)', 155, true, 18),
  ('grave_09', 'Grave', 'Portación o ingestión de bebidas con contenido alcohólico en el centro educativo o en actividades convocadas oficialmente.', array['Portación de bebidas alcohólicas dentro del colegio', 'Consumo de bebidas alcohólicas en actividades escolares o en instalaciones institucionales']::text[], 20, true, 15, 'Inasistencia al centro educativo por un período de quince (15) días naturales, contados a partir de la firmeza del acto. (Art. 155, REAC 2026)', 155, true, 19),
  ('grave_10', 'Grave', 'Ingreso al centro educativo en estado de ebriedad o bajo signos evidentes de consumo de bebidas alcohólicas u otras sustancias psicoactivas.', array['Presentarse a la institución en estado de ebriedad', 'Ingreso al colegio bajo los efectos de drogas u otras sustancias psicoactivas']::text[], 20, true, 15, 'Inasistencia al centro educativo por un período de quince (15) días naturales, contados a partir de la firmeza del acto. (Art. 155, REAC 2026)', 155, true, 20),
  ('grave_11', 'Grave', 'Uso de dispositivos móviles u otros medios tecnológicos que interfieran en el proceso de aprendizaje en espacios educativos, sin autorización de la persona docente.', array['Uso del teléfono celular durante la lección sin permiso docente', 'Uso de audífonos, tabletas u otros dispositivos tecnológicos sin autorización durante la clase', 'Grabaciones no autorizadas dentro del aula']::text[], 20, false, null, 'Acción correctiva seleccionada por el centro educativo conforme a criterios de razonabilidad y proporcionalidad, entre las opciones establecidas en el Art. 155. (REAC 2026)', 155, true, 21),
  ('grave_12', 'Grave', 'Otras faltas graves según la normativa interna del centro educativo, no clasificadas como muy leves, leves, muy graves o gravísimas.', array['Infracciones a la normativa institucional de naturaleza grave no contempladas en otras categorías']::text[], 20, false, null, 'Acción correctiva seleccionada por el centro educativo conforme a criterios de razonabilidad y proporcionalidad, entre las opciones establecidas en el Art. 155. (REAC 2026)', 155, true, 22),
  ('muy_grave_01', 'Muy Grave', 'Incentivar o participar en la escenificación pública de conductas que atenten contra la dignidad, seguridad o integridad de cualquier persona.', array['Organizar o participar en actos públicos que afecten la dignidad de otros miembros de la comunidad', 'Incitación a conductas degradantes o humillantes en espacios institucionales']::text[], 30, true, 20, 'Inasistencia al centro educativo por un período de veinte (20) días naturales. (Art. 156, REAC 2026)', 156, true, 23),
  ('muy_grave_02', 'Muy Grave', 'Impedir que otros miembros de la comunidad educativa participen en el normal desarrollo de las actividades institucionales, incluyendo el cierre del centro educativo, o incitar a otros a actuar con idénticos propósitos.', array['Obstaculización del ingreso a las clases o a instalaciones del colegio', 'Organización o participación en el cierre o toma del centro educativo', 'Incitación a compañeros para interrumpir actividades regulares de la institución']::text[], 30, true, 20, 'Inasistencia al centro educativo por un período de veinte (20) días naturales. (Art. 156, REAC 2026)', 156, true, 24),
  ('muy_grave_03', 'Muy Grave', 'Incitación a compañeros a participar en acciones que perjudiquen la salud o la seguridad individual o colectiva.', array['Instigar a otros estudiantes al consumo de sustancias dañinas para la salud', 'Promover conductas de riesgo que atenten contra la seguridad dentro del centro educativo']::text[], 30, true, 20, 'Inasistencia al centro educativo por un período de veinte (20) días naturales. (Art. 156, REAC 2026)', 156, true, 25),
  ('muy_grave_04', 'Muy Grave', 'Portación de armas, explosivos, objetos o sustancias peligrosas que pongan en riesgo la integridad y seguridad de cualquier miembro de la comunidad educativa, incluyendo el uso inadecuado de materiales didácticos con fines peligrosos.', array['Portación de armas blancas o de fuego en la institución', 'Ingreso con objetos explosivos o sustancias peligrosas al centro educativo', 'Uso de materiales diseñados para fines didácticos con propósitos peligrosos']::text[], 30, true, 20, 'Inasistencia al centro educativo por un período de veinte (20) días naturales. (Art. 156, REAC 2026)', 156, true, 26),
  ('muy_grave_05', 'Muy Grave', 'Cualquier tipo de acción discriminatoria por razones de género, edad, raza, origen étnico o nacional, condición socioeconómica u otras que violen la dignidad humana, incluyendo aquellas realizadas mediante dispositivos tecnológicos.', array['Actos de discriminación por género, identidad sexual o condición de discapacidad', 'Expresiones xenófobas o racistas contra compañeros o personal docente', 'Discriminación por condición socioeconómica o cualquier otra característica personal', 'Ciberacoso discriminatorio mediante redes sociales o dispositivos tecnológicos']::text[], 30, true, 20, 'Inasistencia al centro educativo por un período de veinte (20) días naturales. (Art. 156, REAC 2026)', 156, true, 27),
  ('muy_grave_06', 'Muy Grave', 'Realizar, grabar, distribuir o ser cómplice en actos de violencia en cualquiera de sus manifestaciones, incluyendo el bullying, acoso, violencia psicológica y violencia material entre estudiantes, de manera presencial o mediante dispositivos electrónicos (ciberbullying).', array['Grabación y difusión de peleas o agresiones entre estudiantes', 'Participación activa o como cómplice en acoso escolar presencial', 'Ciberbullying mediante redes sociales, mensajería o plataformas digitales', 'Violencia psicológica sostenida y sistemática contra compañeros']::text[], 30, true, 20, 'Inasistencia al centro educativo por un período de veinte (20) días naturales. (Art. 156, REAC 2026)', 156, true, 28),
  ('muy_grave_07', 'Muy Grave', 'Sustracción, alteración o falsificación de documentos oficiales del centro educativo.', array['Robo o alteración de expedientes estudiantiles o documentos institucionales', 'Falsificación de actas, certificaciones u otros documentos oficiales del colegio']::text[], 30, true, 20, 'Inasistencia al centro educativo por un período de veinte (20) días naturales. (Art. 156, REAC 2026)', 156, true, 29),
  ('muy_grave_08', 'Muy Grave', 'Otras faltas muy graves según la normativa interna del centro educativo, no valoradas como graves en el reglamento.', array['Infracciones a la normativa institucional clasificadas como muy graves no contempladas en otras categorías']::text[], 30, true, 20, 'Inasistencia al centro educativo por un período de veinte (20) días naturales. (Art. 156, REAC 2026)', 156, true, 30),
  ('gravisima_01', 'Gravísima', 'Agresión física contra cualquier miembro de la comunidad educativa: dirección, personal docente, administrativo, estudiantes o encargados legales.', array['Golpes, patadas u otras agresiones físicas contra estudiantes', 'Agresión física contra docentes, personal administrativo o la dirección del centro', 'Agresión física contra encargados legales en el recinto institucional']::text[], 50, true, 30, 'Inasistencia al centro educativo por un período de treinta (30) días naturales. En casos de contenido sexual o violencia, se coordina con autoridades judiciales y administrativas competentes. (Art. 157, REAC 2026)', 157, true, 31),
  ('gravisima_02', 'Gravísima', 'Tenencia, difusión, distribución o comercio de imágenes o videos con contenidos de índole sexual, acoso, violencia en línea, o material acosador, incluyendo el uso de Inteligencia Artificial u otras herramientas tecnológicas.', array['Distribución de imágenes íntimas sin consentimiento de la persona involucrada', 'Difusión de contenido sexual que involucre a integrantes de la comunidad educativa', 'Uso de Inteligencia Artificial para generar o modificar material sexual o de acoso', 'Comercio de contenido visual de naturaleza sexual entre miembros de la institución']::text[], 50, true, 30, 'Inasistencia al centro educativo por un período de treinta (30) días naturales. En casos de contenido sexual o violencia, se coordina con autoridades judiciales y administrativas competentes. (Art. 157, REAC 2026)', 157, true, 32),
  ('gravisima_03', 'Gravísima', 'Ingestión reiterada de bebidas alcohólicas en el centro educativo o en actividades oficialmente convocadas.', array['Consumo repetido y reiterado de alcohol dentro de la institución educativa', 'Ingestión reiterada de bebidas alcohólicas en actividades escolares oficiales']::text[], 50, true, 30, 'Inasistencia al centro educativo por un período de treinta (30) días naturales. En casos de contenido sexual o violencia, se coordina con autoridades judiciales y administrativas competentes. (Art. 157, REAC 2026)', 157, true, 33),
  ('gravisima_04', 'Gravísima', 'Consumo o portación de sustancias psicoactivas dentro del centro educativo, en actividades oficialmente convocadas o en las circunstancias descritas en el artículo 148° del reglamento.', array['Consumo de drogas o sustancias ilícitas dentro del colegio', 'Portación de estupefacientes o psicotrópicos en la institución o en actividades escolares']::text[], 50, true, 30, 'Inasistencia al centro educativo por un período de treinta (30) días naturales. En casos de contenido sexual o violencia, se coordina con autoridades judiciales y administrativas competentes. (Art. 157, REAC 2026)', 157, true, 34),
  ('gravisima_05', 'Gravísima', 'Distribución, inducción o facilitación del uso de cualquier tipo de sustancia psicoactiva dentro del centro educativo, en actividades convocadas oficialmente o en las circunstancias del artículo 148° del reglamento.', array['Venta o distribución de drogas dentro de la institución educativa', 'Inducción o facilitación a compañeros para el consumo de sustancias psicoactivas', 'Suministro de estupefacientes a otros estudiantes en actividades escolares']::text[], 50, true, 30, 'Inasistencia al centro educativo por un período de treinta (30) días naturales. En casos de contenido sexual o violencia, se coordina con autoridades judiciales y administrativas competentes. (Art. 157, REAC 2026)', 157, true, 35),
  ('gravisima_06', 'Gravísima', 'Daño reiterado mediante bullying o ciberbullying: comportamientos repetidos y abusivos con intención de agredir a una o varias personas estudiantes, de manera presencial o mediante las Tecnologías de la Información y la Comunicación (TIC).', array['Acoso escolar presencial sistemático, repetido y con intención deliberada de daño', 'Ciberbullying sostenido mediante redes sociales, aplicaciones de mensajería o plataformas digitales', 'Conductas abusivas reiteradas que afecten gravemente la integridad psicológica de compañeros']::text[], 50, true, 30, 'Inasistencia al centro educativo por un período de treinta (30) días naturales. En casos de contenido sexual o violencia, se coordina con autoridades judiciales y administrativas competentes. (Art. 157, REAC 2026)', 157, true, 36);

-- ============ Incidencias ============

create table public.incidencias (
  id uuid primary key default gen_random_uuid(),
  institucion_id uuid not null references public.instituciones(id) on delete cascade,
  estudiante_id uuid not null references public.estudiantes(id) on delete cascade,
  seccion_id uuid references public.secciones(id) on delete set null,   -- sección al momento de registrarla
  docente_id uuid references public.docentes(id) on delete set null,    -- quien la registró
  fecha date not null,
  falta_codigo text not null references public.faltas_reac(codigo),
  categoria text not null,
  rebajo_conducta int not null,
  detalle text not null default '',
  estado text not null default 'registrada' check (estado in ('registrada', 'anulada')),
  anulada_motivo text,
  anulada_por uuid references public.docentes(id) on delete set null,
  anulada_en timestamptz,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create index incidencias_estudiante_idx on public.incidencias (estudiante_id, fecha desc);
create index incidencias_seccion_idx on public.incidencias (seccion_id);
create index incidencias_institucion_idx on public.incidencias (institucion_id);
create index incidencias_docente_idx on public.incidencias (docente_id);
create index incidencias_falta_idx on public.incidencias (falta_codigo);
create index incidencias_anulada_por_idx on public.incidencias (anulada_por);

-- Registra una incidencia. p: {estudiante_id, falta_codigo, fecha?, detalle?}.
-- Devuelve el id y si conviene sugerir una boleta ATO (falta Grave o más).
create or replace function private.registrar_incidencia(p jsonb)
returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_doc uuid; v_inst uuid; v_est uuid; v_sec uuid; v_fecha date; v_falta public.faltas_reac; v_id uuid; v_detalle text;
begin
  select x.docente_id, x.institucion_id into v_doc, v_inst from private.docente_actual() x;
  begin
    v_est := nullif(p->>'estudiante_id', '')::uuid;
  exception when others then
    raise exception 'Estudiante no válido.' using errcode = '22023';
  end;
  if v_est is null or not private.puedo_ver_estudiante(v_est) then
    raise exception 'Solo puedes registrar incidencias de estudiantes de tus secciones.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.estudiantes e where e.id = v_est and e.institucion_id = v_inst) then
    raise exception 'Ese estudiante no es de tu colegio.' using errcode = '42501';
  end if;
  select * into v_falta from public.faltas_reac f where f.codigo = p->>'falta_codigo' and f.activa;
  if v_falta.codigo is null then
    raise exception 'Elige una falta del catálogo del REAC.' using errcode = 'P0001';
  end if;
  begin
    v_fecha := coalesce(nullif(p->>'fecha', '')::date, private.hoy_cr());
  exception when others then
    raise exception 'La fecha no es válida.' using errcode = '22007';
  end;
  if v_fecha > private.hoy_cr() then
    raise exception 'La fecha no puede ser futura.' using errcode = 'P0001';
  end if;
  if v_fecha < private.hoy_cr() - 400 then
    raise exception 'La fecha es demasiado antigua.' using errcode = 'P0001';
  end if;
  v_detalle := left(btrim(coalesce(p->>'detalle', '')), 3000);
  select m.seccion_id into v_sec from public.matriculas m where m.estudiante_id = v_est and m.vigente limit 1;

  insert into public.incidencias (institucion_id, estudiante_id, seccion_id, docente_id, fecha, falta_codigo, categoria, rebajo_conducta, detalle)
  values (v_inst, v_est, v_sec, v_doc, v_fecha, v_falta.codigo, v_falta.categoria, v_falta.rebajo_conducta, v_detalle)
  returning id into v_id;

  return jsonb_build_object(
    'id', v_id,
    'categoria', v_falta.categoria,
    'rebajo_conducta', v_falta.rebajo_conducta,
    'sugerir_boleta', v_falta.categoria in ('Grave', 'Muy Grave', 'Gravísima'),
    'boleta_abierta', (select b.id from public.boletas b
                        where b.estudiante_id = v_est and b.estado in ('Activada', 'En proceso', 'En espera')
                        order by b.fecha_registro desc limit 1));
end $$;

-- Anula una incidencia (no se borra): quien la registró o el administrador, con motivo.
create or replace function private.anular_incidencia(p_id uuid, p_motivo text)
returns void
language plpgsql volatile security definer set search_path = '' as $$
declare v_doc uuid; v_inc public.incidencias;
begin
  select x.docente_id into v_doc from private.docente_actual() x;
  select * into v_inc from public.incidencias i where i.id = p_id;
  if v_inc.id is null or not private.puedo_ver_estudiante(v_inc.estudiante_id) then
    raise exception 'No encontré esa incidencia.' using errcode = 'P0002';
  end if;
  if v_inc.docente_id is distinct from v_doc and not private.soy_admin_de(v_inc.institucion_id) then
    raise exception 'Solo quien la registró o el administrador puede anularla.' using errcode = '42501';
  end if;
  if v_inc.estado = 'anulada' then
    raise exception 'Esa incidencia ya estaba anulada.' using errcode = 'P0001';
  end if;
  if length(btrim(coalesce(p_motivo, ''))) < 5 then
    raise exception 'Escribe el motivo de la anulación (al menos 5 letras).' using errcode = 'P0001';
  end if;
  update public.incidencias
     set estado = 'anulada', anulada_motivo = left(btrim(p_motivo), 500), anulada_por = v_doc,
         anulada_en = now(), actualizado_en = now()
   where id = p_id;
end $$;

-- Portal de la familia: incidencias vigentes de su estudiante, sin el docente ni datos internos.
create or replace function private.familia_incidencias(p_estudiante uuid)
returns table (fecha date, categoria text, falta text, articulo int, rebajo_conducta int, accion_correctiva text, detalle text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.es_mi_estudiante(p_estudiante) then
    raise exception 'No tienes acceso a ese estudiante.' using errcode = '42501';
  end if;
  return query
    select i.fecha, i.categoria, f.descripcion, f.articulo, i.rebajo_conducta, f.accion_correctiva, i.detalle
      from public.incidencias i join public.faltas_reac f on f.codigo = i.falta_codigo
     where i.estudiante_id = p_estudiante and i.estado = 'registrada'
     order by i.fecha desc, i.creado_en desc;
end $$;

-- Respaldo completo: igual que el anterior, más incidencias y el catálogo de faltas.
create or replace function private.respaldo_completo()
returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_doc uuid; v_inst uuid; v_txt text;
begin
  select x.docente_id, x.institucion_id into v_doc, v_inst from private.docente_actual() x;
  if not private.puedo_respaldar(v_inst) then
    raise exception 'No tienes permiso para la bitácora y el respaldo. Pídeselo al administrador.' using errcode = '42501';
  end if;
  v_txt := jsonb_build_object(
    'formato', 'respaldo-boletas-ato',
    'version', '1.0',
    'generado_en', to_char(now() at time zone 'America/Costa_Rica', 'YYYY-MM-DD"T"HH24:MI:SS'),
    'zona_horaria', 'America/Costa_Rica',
    'generado_por', (select jsonb_build_object('id_externo', d.id_externo, 'nombre', d.nombre_completo) from public.docentes d where d.id = v_doc),
    'nota', 'Copia de todas las tablas del colegio en Supabase. Contiene datos personales de estudiantes, docentes y familias (incluidos los mensajes del buzón): guardar en un lugar protegido.',
    'tablas', jsonb_build_object(
      'instituciones',      (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.instituciones t where t.id = v_inst),
      'anios_lectivos',     (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.anios_lectivos t where t.institucion_id = v_inst),
      'niveles',            (select coalesce(jsonb_agg(to_jsonb(t) order by t.orden), '[]') from public.niveles t where t.institucion_id = v_inst),
      'docentes',           (select coalesce(jsonb_agg(to_jsonb(t) - 'auth_user_id' order by t.apellido1, t.nombre), '[]') from public.docentes t where t.institucion_id = v_inst),
      'secciones',          (select coalesce(jsonb_agg(to_jsonb(t) order by t.nombre), '[]') from public.secciones t where t.institucion_id = v_inst),
      'docente_seccion',    (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.docente_seccion t join public.secciones s on s.id = t.seccion_id where s.institucion_id = v_inst),
      'estudiantes',        (select coalesce(jsonb_agg(to_jsonb(t) order by t.apellido1, t.apellido2, t.nombre), '[]') from public.estudiantes t where t.institucion_id = v_inst),
      'matriculas',         (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.matriculas t where t.institucion_id = v_inst),
      'boletas',            (select coalesce(jsonb_agg(to_jsonb(t) order by t.creado_en), '[]') from public.boletas t where t.institucion_id = v_inst),
      'boleta_alertas',     (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.boleta_alertas t join public.boletas b on b.id = t.boleta_id where b.institucion_id = v_inst),
      'plan_acciones',      (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.plan_acciones t join public.boletas b on b.id = t.boleta_id where b.institucion_id = v_inst),
      'contactos_familia',  (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.contactos_familia t join public.boletas b on b.id = t.boleta_id where b.institucion_id = v_inst),
      'bitacoras_ato',      (select coalesce(jsonb_agg(to_jsonb(t) order by t.mes, t.generado_en), '[]') from public.bitacoras_ato t where t.institucion_id = v_inst),
      'materias',           (select coalesce(jsonb_agg(to_jsonb(t) order by t.codigo), '[]') from public.materias t where t.institucion_id = v_inst),
      'plan_estudios',      (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.plan_estudios t where t.institucion_id = v_inst),
      'bloques_horario',    (select coalesce(jsonb_agg(to_jsonb(t) order by t.numero), '[]') from public.bloques_horario t where t.institucion_id = v_inst),
      'asignaciones',       (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.asignaciones t where t.institucion_id = v_inst),
      'asignacion_estudiantes', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.asignacion_estudiantes t where t.institucion_id = v_inst),
      'asistencia_sesiones',    (select coalesce(jsonb_agg(to_jsonb(t) order by t.fecha, t.creado_en), '[]') from public.asistencia_sesiones t where t.institucion_id = v_inst),
      'asistencia_lista',       (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.asistencia_lista t where t.institucion_id = v_inst),
      'asistencia_excepciones', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.asistencia_excepciones t where t.institucion_id = v_inst),
      'asistencia_historial',   (select coalesce(jsonb_agg(to_jsonb(t) order by t.cambiado_en), '[]') from public.asistencia_historial t where t.institucion_id = v_inst),
      'asistencia_avisos',      (select coalesce(jsonb_agg(to_jsonb(t) order by t.creado_en), '[]') from public.asistencia_avisos t where t.institucion_id = v_inst),
      'asistencia_ato_disparos',(select coalesce(jsonb_agg(to_jsonb(t) order by t.creado_en), '[]') from public.asistencia_ato_disparos t where t.institucion_id = v_inst),
      'asistencia_ajustes',     (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.asistencia_ajustes t where t.institucion_id = v_inst),
      'asistencia_justif_docente', (select coalesce(jsonb_agg(to_jsonb(t) order by t.creado_en), '[]') from public.asistencia_justif_docente t where t.institucion_id = v_inst),
      'encargados',             (select coalesce(jsonb_agg(to_jsonb(t) - 'auth_user_id' order by t.cedula), '[]') from public.encargados t where t.institucion_id = v_inst),
      'encargado_estudiante',   (select coalesce(jsonb_agg(to_jsonb(t) order by t.creado_en), '[]') from public.encargado_estudiante t where t.institucion_id = v_inst),
      'buzon_ajustes',          (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.buzon_ajustes t where t.institucion_id = v_inst),
      'buzon_hilos',            (select coalesce(jsonb_agg(to_jsonb(t) order by t.creado_en), '[]') from public.buzon_hilos t where t.institucion_id = v_inst),
      'buzon_mensajes',         (select coalesce(jsonb_agg(to_jsonb(t) order by t.creado_en), '[]') from public.buzon_mensajes t where t.institucion_id = v_inst),
      'incidencias',            (select coalesce(jsonb_agg(to_jsonb(t) order by t.creado_en), '[]') from public.incidencias t where t.institucion_id = v_inst),
      'faltas_reac',        (select coalesce(jsonb_agg(to_jsonb(t) order by t.orden), '[]') from public.faltas_reac t),
      'ato_indicadores',    (select coalesce(jsonb_agg(to_jsonb(t) order by t.codigo), '[]') from public.ato_indicadores t)
    )
  )::text;
  insert into public.respaldos_descargas (institucion_id, docente_id, bytes, sha256)
  values (v_inst, v_doc, octet_length(v_txt), encode(sha256(convert_to(v_txt, 'UTF8')), 'hex'));
  return v_txt;
end $$;

-- ============ Permisos de funciones ============

revoke all on function private.registrar_incidencia(jsonb), private.anular_incidencia(uuid, text),
  private.familia_incidencias(uuid) from public, anon;
grant execute on function private.registrar_incidencia(jsonb), private.anular_incidencia(uuid, text),
  private.familia_incidencias(uuid) to authenticated;

create or replace function public.registrar_incidencia(p jsonb) returns jsonb
  language sql security invoker set search_path = '' as $$ select private.registrar_incidencia(p) $$;
create or replace function public.anular_incidencia(p_id uuid, p_motivo text) returns void
  language sql security invoker set search_path = '' as $$ select private.anular_incidencia(p_id, p_motivo) $$;
create or replace function public.familia_incidencias(p_estudiante uuid)
  returns table (fecha date, categoria text, falta text, articulo int, rebajo_conducta int, accion_correctiva text, detalle text)
  language sql stable security invoker set search_path = '' as $$ select * from private.familia_incidencias(p_estudiante) $$;

revoke all on function public.registrar_incidencia(jsonb), public.anular_incidencia(uuid, text),
  public.familia_incidencias(uuid) from public, anon;
grant execute on function public.registrar_incidencia(jsonb), public.anular_incidencia(uuid, text),
  public.familia_incidencias(uuid) to authenticated;

-- ============ RLS: solo lectura ============

alter table public.faltas_reac enable row level security;
alter table public.incidencias enable row level security;

create policy "catálogo de faltas" on public.faltas_reac for select to authenticated using (true);
create policy "incidencias de mis estudiantes" on public.incidencias for select to authenticated
  using ((select private.puedo_ver_estudiante(estudiante_id)));

revoke all on public.faltas_reac, public.incidencias from anon, authenticated;
grant select on public.faltas_reac, public.incidencias to authenticated;
