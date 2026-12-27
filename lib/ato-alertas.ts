// @skill: alerta-temprana-automatica
/** Catálogo de alertas de la Boleta de Alerta Temprana Oportuna. */
export interface ATOAlerta { codigo: number; descripcion: string }
export interface ATODimension { nombre: string; color: string; bgColor: string; alertas: ATOAlerta[] }

export const ATO_DIMENSIONES: ATODimension[] = [
  { nombre: 'Desempeño Educativo', color: '#4f46e5', bgColor: '#eef2ff', alertas: [
    {codigo:1,descripcion:'Reincorporación de matrícula'},{codigo:2,descripcion:'Repitencia (ha repetido una o más veces)'},{codigo:3,descripcion:'Sobreedad (dos o más años de sobreedad)'},{codigo:4,descripcion:'Traslados frecuentes de institución educativa'},{codigo:5,descripcion:'Bajo rendimiento académico (nota inferior a 65)'},{codigo:6,descripcion:'Expulsión o exclusión temporal'},{codigo:7,descripcion:'Ausentismo recurrente'},{codigo:8,descripcion:'Dificultades en lectoescritura'},{codigo:9,descripcion:'Dificultades de aprendizaje'},
  ]},
  { nombre: 'Convivencia Educativa', color: '#d97706', bgColor: '#fffbeb', alertas: [
    {codigo:10,descripcion:'Desmotivación o desinterés hacia el estudio'},{codigo:11,descripcion:'Cambios bruscos de estado de ánimo'},{codigo:12,descripcion:'Aislamiento o retraimiento social'},{codigo:13,descripcion:'Conductas agresivas o disruptivas'},{codigo:14,descripcion:'Acoso escolar — víctima (bullying)'},{codigo:15,descripcion:'Acoso escolar — agresor (bullying)'},{codigo:16,descripcion:'Ciberbullying'},{codigo:17,descripcion:'Violencia física entre pares'},{codigo:18,descripcion:'Violencia verbal o emocional'},{codigo:19,descripcion:'Consumo de sustancias (tabaco, alcohol, drogas)'},{codigo:20,descripcion:'Porte de armas u objetos peligrosos'},{codigo:21,descripcion:'Pertenencia a grupos de riesgo o pandillas'},{codigo:22,descripcion:'Actitudes xenofóbicas o discriminatorias'},{codigo:23,descripcion:'Conflictos reiterados con docentes o autoridades'},{codigo:24,descripcion:'Crisis de identidad'},{codigo:25,descripcion:'Conductas sexuales inapropiadas en el centro'},{codigo:26,descripcion:'Exposición o distribución de pornografía / sexting'},
  ]},
  { nombre: 'Socioeconómica', color: '#059669', bgColor: '#ecfdf5', alertas: [
    {codigo:27,descripcion:'Desempleo o trabajo informal del grupo familiar'},{codigo:28,descripcion:'Trabajo informal del estudiante'},{codigo:29,descripcion:'Estudiante jefe o jefa de hogar'},{codigo:30,descripcion:'Situación de pobreza o pobreza extrema'},
  ]},
  { nombre: 'Familia y Hogares', color: '#7c3aed', bgColor: '#f5f3ff', alertas: [
    {codigo:31,descripcion:'Consumo de sustancias por parte del encargado(a)'},{codigo:32,descripcion:'Bajo nivel educativo del encargado(a)'},{codigo:33,descripcion:'Muerte reciente de familiar cercano'},{codigo:34,descripcion:'Negligencia o abandono por parte del grupo familiar'},{codigo:35,descripcion:'Cuido inadecuado de menores en el hogar'},
  ]},
  { nombre: 'Salud y Sexualidad', color: '#db2777', bgColor: '#fdf2f8', alertas: [
    {codigo:36,descripcion:'Embarazo adolescente'},{codigo:37,descripcion:'Relaciones sentimentales inapropiadas o de riesgo'},{codigo:38,descripcion:'Estudiante madre o padre adolescente'},{codigo:39,descripcion:'Enfermedades crónicas sin atención'},{codigo:40,descripcion:'Adicciones a sustancias'},{codigo:41,descripcion:'Discapacidad sin apoyo institucional'},{codigo:42,descripcion:'Problemas de salud mental no atendidos'},
  ]},
  { nombre: 'Diversidad e Inclusión', color: '#0284c7', bgColor: '#f0f9ff', alertas: [
    {codigo:43,descripcion:'Pertenencia a comunidad indígena'},{codigo:44,descripcion:'Barrera idiomática'},{codigo:45,descripcion:'Condición migrante'},{codigo:46,descripcion:'Riesgo de deportación'},{codigo:47,descripcion:'Incompatibilidad cultural con el sistema educativo'},{codigo:48,descripcion:'Discriminación por orientación sexual'},{codigo:49,descripcion:'Discriminación por identidad de género'},{codigo:50,descripcion:'Discriminación por etnia o raza'},{codigo:51,descripcion:'Necesidades educativas especiales sin atender'},{codigo:52,descripcion:'Altas capacidades sin atender'},{codigo:53,descripcion:'Problemas de accesibilidad física'},{codigo:54,descripcion:'Sin acceso a tecnología o conectividad'},
  ]},
  { nombre: 'Apoyos', color: '#475569', bgColor: '#f8fafc', alertas: [
    {codigo:55,descripcion:'Sin apoyo curricular adecuado'},{codigo:56,descripcion:'Sin apoyos específicos para discapacidad'},{codigo:57,descripcion:'Sin servicios para altas capacidades'},{codigo:58,descripcion:'Sin acceso a becas o beneficios disponibles'},{codigo:59,descripcion:'Sin transporte adecuado para llegar al centro'},{codigo:60,descripcion:'Falta de materiales o útiles educativos'},{codigo:61,descripcion:'Sin acceso al comedor escolar'},{codigo:62,descripcion:'Sin apoyo psicológico o de orientación'},{codigo:63,descripcion:'Sin apoyo de trabajo social'},
  ]},
  { nombre: 'Salud Integral', color: '#dc2626', bgColor: '#fef2f2', alertas: [
    {codigo:64,descripcion:'Ideación suicida'},{codigo:65,descripcion:'Autolesiones'},{codigo:66,descripcion:'Trastornos alimentarios'},{codigo:67,descripcion:'Alergias o condiciones médicas graves'},{codigo:68,descripcion:'Hospitalización reciente'},{codigo:69,descripcion:'Diagnóstico de enfermedad grave o crónica'},
  ]},
  { nombre: 'Violencias y Abuso', color: '#991b1b', bgColor: '#fff1f2', alertas: [
    {codigo:70,descripcion:'Acoso sexual en el entorno educativo'},{codigo:71,descripcion:'Abuso sexual'},{codigo:72,descripcion:'Violencia intrafamiliar'},{codigo:73,descripcion:'Vinculación con organizaciones criminales'},{codigo:74,descripcion:'Refugiado(a) o en proceso de asilo'},
  ]},
];

export const ATO_ESTADOS = ['Activada', 'En proceso', 'En espera', 'Cerrada', 'Eliminada'] as const;
