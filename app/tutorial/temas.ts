// Tutorial para docentes: el mismo contenido de la «Guía de SAAT para docentes».
// Si cambia el nombre de un botón en la app, cambiarlo también aquí. En los textos, *así* va en negrita.
import type { Clave } from '@/app/components/modulos';

export type Bloque = { titulo?: string; pasos?: string[]; texto?: string; tabla?: [string, string][] };
export type Tema = { id: string; titulo: string; resumen: string; dibujo: string; abrir?: { href: string; texto: string }; bloques: Bloque[] };

export const TEMAS: Tema[] = [
  { id: 'empezar', titulo: 'Primeros pasos', resumen: 'Cambia tu contraseña y conoce el inicio', dibujo: 'cuenta.svg', abrir: { href: '/cuenta', texto: 'Cambiar mi contraseña' }, bloques: [
    { pasos: ['Toca la tarjeta *Mi cuenta* y cambia la contraseña que te dieron por una que solo tú conozcas, de 8 caracteres o más.', 'Toca *Mis secciones* y revisa que estén todas las tuyas.', 'Si falta una sección o una materia, pídesela a soporte: la administración, los auxiliares o el personal administrativo.'] },
    { titulo: 'La barra de abajo', texto: 'Con *Inicio* vuelves a las tarjetas. Con *Nueva boleta* y *Nueva incidencia* registras de una vez. En *Más* están los otros módulos y *Cerrar sesión*.' },
    { titulo: 'Cuida los datos de tus estudiantes', texto: 'Cierra la sesión si usas una computadora compartida y no prestes tu contraseña.' },
  ] },
  { id: 'lista', titulo: 'Pasar lista', resumen: 'Todos empiezan presentes: marcas solo las excepciones', dibujo: 'asistencia.webp', abrir: { href: '/asistencia', texto: 'Abrir Asistencia' }, bloques: [
    { pasos: ['Entra a *Asistencia* y toca tu sección y materia.', 'En *Pasar lista*, revisa la fecha, el bloque y la cantidad de lecciones.', 'Toca *Abrir sesión*. Sale la lista de estudiantes.', 'Toca la casilla de una lección para cambiarla. Cada toque pasa a la letra siguiente.', 'Si faltó a todas las lecciones, toca *Ausente* en su fila.', 'Al terminar, toca *Confirmar asistencia*. Mientras no confirmes, la lista no cuenta en el resumen.'] },
    { titulo: 'Qué significa cada letra', tabla: [['P', 'Presente'], ['T', 'Tardía; puedes anotar los minutos'], ['AI', 'Ausencia injustificada'], ['E', 'Escapada'], ['J', 'Justificada; la justificación oficial la pone un auxiliar o la administración']] },
    { titulo: 'Tres ausencias seguidas', texto: 'Si un estudiante suma 3 sesiones seguidas ausente en tu materia, SAAT activa su boleta ATO cuando confirmas la lista.' },
    { titulo: 'Corregir una lista confirmada', texto: 'Abre la sesión en *Sesiones*, toca *Reabrir* y escribe el motivo. Puedes hacerlo durante 72 horas; después, pídeselo al administrador.' },
    { titulo: 'Si atiendes solo a una parte de la sección', texto: 'Toca *Grupo dividido*, marca a tus estudiantes y toca *Guardar grupo*. Hazlo antes de abrir la sesión.' },
  ] },
  { id: 'boleta', titulo: 'Hacer una boleta ATO', resumen: 'Señales, acciones de apoyo y contacto con la familia', dibujo: 'boletas.svg', abrir: { href: '/?v=boletas&nueva=1', texto: 'Hacer una boleta' }, bloques: [
    { pasos: ['Toca *Nueva boleta* en la barra de abajo.', 'Elige la sección, el estudiante, la fecha y el estado.', 'En *Alertas identificadas*, abre una dimensión y marca las señales que observaste. Debes marcar al menos una.', 'Escribe las observaciones: hechos, no opiniones.', 'Con *Agregar acción*, anota el apoyo acordado, el responsable y las fechas.', 'Con *Agregar contacto*, anota cada llamada o reunión con la familia.', 'Toca *Guardar boleta*.'] },
    { titulo: 'Darle seguimiento', texto: 'Abre *Boletas ATO*, toca el ícono de editar, cambia el estado y agrega lo nuevo. Al terminar el proceso, pon el estado *Cerrada* y la fecha de cierre.' },
    { titulo: 'Entregarla', texto: 'Descarga el Excel con la flecha hacia abajo y súbelo a la carpeta de tu nivel en SharePoint. SAAT no lo sube por ti.' },
  ] },
  { id: 'incidencia', titulo: 'Registrar una incidencia', resumen: 'La falta y su rebajo salen del REAC', dibujo: 'incidencias.webp', abrir: { href: '/incidencias?nueva=1', texto: 'Registrar una incidencia' }, bloques: [
    { pasos: ['Toca *Nueva incidencia* en la barra de abajo.', 'Elige al estudiante y la fecha.', 'Elige la categoría y toca la falta que corresponde. El rebajo de conducta sale solo.', 'Si hace falta, cuenta en *Qué pasó* los hechos, de forma breve.', 'Toca *Registrar incidencia*.'] },
    { titulo: 'La familia lee ese texto', texto: 'No escribas nombres de otros estudiantes.' },
    { titulo: 'Si la falta es grave', texto: 'SAAT te pregunta si quieres abrir una boleta ATO. Tú decides.' },
    { titulo: 'Si te equivocaste', texto: 'Una incidencia no se borra: toca el ícono de *Anular* y escribe el motivo. La familia deja de verla.' },
  ] },
  { id: 'familias', titulo: 'Escribir a una familia', resumen: 'Mensajes al encargado de cada estudiante', dibujo: 'buzon.svg', abrir: { href: '/buzon', texto: 'Abrir el Buzón' }, bloques: [
    { pasos: ['Entra a *Buzón* y toca *Nuevo mensaje*.', 'Busca al estudiante. El mensaje va a su encargado.', 'Escribe el asunto y el mensaje, y toca *Enviar*.'] },
    { titulo: 'Quién lo ve', texto: 'Solo tú y la familia ven la conversación. La familia puede responder una vez por cada mensaje tuyo.' },
  ] },
  { id: 'estudiantes', titulo: 'Datos y cambios de sección', resumen: 'Corregir un teléfono o mover a un estudiante', dibujo: 'mover.svg', abrir: { href: '/?v=students', texto: 'Abrir Estudiantes' }, bloques: [
    { titulo: 'Corregir un teléfono o un correo', pasos: ['Entra a *Estudiantes* y busca al estudiante.', 'Toca el ícono de editar contacto, corrige y toca *Guardar contacto*.'] },
    { titulo: 'Mover a un estudiante de sección', pasos: ['Entra a *Mover estudiantes* y búscalo por nombre o cédula.', 'Toca *Mover*, elige la sección nueva y confirma.'] },
    { texto: 'El cambio lo ve todo el colegio y queda registrado que lo hiciste tú. Sus boletas abiertas pasan a la sección nueva.' },
  ] },
  { id: 'problemas', titulo: 'Si algo no sale', resumen: 'Qué hacer en los casos más comunes', dibujo: 'estudiantes.webp', bloques: [
    { tabla: [['Olvidé la contraseña', 'Pide al administrador que te asigne una nueva'], ['No me sale una sección o una materia', 'Pídesela a soporte'], ['Falta un estudiante en mi lista', 'Búscalo en Mover estudiantes; si no aparece, avisa al administrador'], ['Llegó un estudiante después de abrir la sesión', 'Úsalo en «Agregar estudiante que llegó…», debajo de la lista'], ['Abrí una sesión por error', 'Ábrela y toca Eliminar, antes de confirmarla'], ['El estudiante no tiene encargado en el Buzón', 'Pide a un auxiliar o al administrador que lo registre']] },
  ] },
];

/** Tema que abre el botón «Ayuda» en cada pantalla. */
export const TEMA_DE: Partial<Record<Clave, string>> = {
  boletas: 'boleta', asistencia: 'lista', incidencias: 'incidencia', buzon: 'familias', students: 'estudiantes', traslados: 'estudiantes', sections: 'empezar',
};
