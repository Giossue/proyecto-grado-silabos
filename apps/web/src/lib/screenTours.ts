import type { Side } from 'driver.js';

/** Un paso de la guía de una pantalla: resalta un elemento real; si no existe en ese momento, se omite. */
export type TourStep = { selector: string; title: string; description: string; side?: Side };

const step = (selector: string, title: string, description: string, side?: Side): TourStep => ({ selector, title, description, side });

const TABLE = '[data-slot="table-container"]';
const FILTERS = '[data-tour="filters"]';
const ACTIONS = '[data-tour="page-actions"]';
const TOOLS = '[data-tour="page-tools"]';
const METRICS = '[data-tour="metrics"]';
const DEADLINE = '[data-tour="deadline"]';
const SHEET = '[aria-label="Vista previa del sílabo"]';
const CHECKLIST = 'button[data-setup-checklist]';
const MALLA = '[data-tour="malla-selector"]';

const shell = {
  menu: step('[data-sidebar="sidebar"]', 'Menú', 'Acceso a todas sus pantallas. El botón superior izquierdo lo oculta o lo muestra', 'right'),
  notifications: step('[aria-label^="Notificaciones"]', 'Avisos', 'Notificaciones del sistema. Pulse una para abrir la pantalla correspondiente', 'bottom'),
  user: step('[data-user-menu]', 'Su cuenta', 'Cambio de carrera o rol, perfil, tema claro u oscuro y cierre de sesión', 'bottom'),
  accessibility: step('[aria-label="Abrir preferencias de accesibilidad"]', 'Accesibilidad', 'Tamaño del texto, colores y tipo de letra. Alt + J abre este panel', 'bottom'),
};
const basics = [shell.menu, shell.notifications, shell.accessibility, shell.user];

const checklist = step(CHECKLIST, 'Antes de empezar', 'Requisitos previos. El punto rojo indica pasos pendientes. Pulse un paso para ubicar la pantalla donde se completa', 'bottom');

/** Guía por pantalla, con la ruta del frontend como clave. Después de estos pasos, la guía cierra sola. */
const settingsTour: TourStep[] = [
  step('[data-tour="profile-readonly"]', 'Sus datos', 'Nombre y correo, solo para consulta. Las correcciones las realiza Administración en «Usuarios y roles»', 'bottom'),
  step('[data-tour="security-reset"]', 'Por correo', 'Envía a su correo un enlace para restablecer la contraseña', 'top'),
  step('[data-tour="email-notices"]', 'Avisos por correo', 'Activa o desactiva el resumen diario de notificaciones sin leer y sílabos pendientes. Las notificaciones del sistema se mantienen', 'top'),
];

const homeTour: TourStep[] = [
  step('[data-tour="home-tutorials"]', 'Tutoriales', 'Pulse uno para reproducirlo. Se puede pausar, silenciar e ir directamente a cualquier etapa', 'right'),
  step('[data-tour="home-pending"]', 'Pendientes', 'Resumen de lo que requiere su atención. Pulse una fila para abrirla', 'left'),
  ...basics,
];

export const screenTours: Record<string, TourStep[]> = {
  '/admin/inicio': homeTour,
  '/coordinacion/inicio': homeTour,
  '/docente/inicio': homeTour,
  '/biblioteca/inicio': homeTour,
  '/admin/periodos': [
    step(METRICS, 'Resumen', 'Proceso de sílabos en curso o pausado, con sus fechas y los días que quedan; el menú de tres puntos lo pausa, prorroga o finaliza. Sin proceso vigente, muestra el último', 'bottom'),
    step(ACTIONS, 'Nuevo periodo académico', 'Defina las fechas de clases y, dentro de ellas, las de elaboración. El proceso se abre en todas las carreras. Si faltan requisitos, se muestra «Antes de empezar»', 'left'),
    step(FILTERS, 'Buscar', 'Busque un periodo o filtre por estado', 'bottom'),
    step(TABLE, 'Periodos', 'Pulse un periodo para abrirlo, reabrirlo o, si nunca se abrió, eliminarlo', 'top'),
    checklist,
    ...basics,
  ],
  '/admin/facultades-y-carreras/facultades': [
    step(ACTIONS, 'Crear facultad', 'Registre una facultad con su nombre y su logo', 'left'),
    step(FILTERS, 'Buscar', 'Busque por nombre o filtre por estado', 'bottom'),
    step('[aria-label="Facultades"]', 'Facultades', 'El ícono de ojo muestra las carreras de la facultad; el de lápiz modifica su nombre o su logo. Los registros no se eliminan: se desactivan', 'top'),
  ],
  '/admin/facultades-y-carreras/carreras': [
    step(ACTIONS, 'Crear carrera', 'Registre una carrera o, en el menú de tres puntos, use «Importación masiva» para cargar varias desde Excel. La malla se crea después, con «Nueva malla»', 'left'),
    step(FILTERS, 'Buscar', 'Busque por nombre y filtre por facultad o estado', 'bottom'),
    step('[aria-label="Carreras"]', 'Carreras', 'Pulse una carrera para consultar sus datos. Las demás pestañas contienen su malla y sus docentes', 'top'),
  ],
  '/admin/usuarios': [
    step(ACTIONS, 'Crear cuentas', 'Registre una cuenta o, en el menú de tres puntos, use «Importación masiva» para cargar varias desde Excel. Cada persona recibe un correo de activación', 'left'),
    step(FILTERS, 'Buscar', 'Busque por nombre o correo, o filtre por rol, carrera o estado', 'bottom'),
    step(TABLE, 'Cuentas', 'Pulse una persona para consultar sus datos, modificar sus roles o deshabilitar su acceso', 'top'),
  ],
  '/admin/asistente/gasto': [
    step('[data-tour="spending-range"]', 'Rango de fechas', 'Seleccione los días que abarca el informe, incluido hoy', 'bottom'),
    step('[data-tour="spending-tiles"]', 'Resumen', 'Gasto comparado con el rango anterior, saldo de la cuenta con su duración estimada y costo promedio por pregunta y por documento', 'bottom'),
    step('[data-tour="spending-chart"]', 'Gasto por día', 'Cada barra corresponde a un día y se divide por tipo de uso. Pase el cursor para ver los montos', 'top'),
    step('[data-tour="assistant-group"]', 'Mayor gasto', 'Agrupe por carrera, facultad, periodo, persona o modelo; el detalle inferior usa la misma agrupación. Pulse un nombre para consultar su uso', 'top'),
  ],
  '/admin/asistente/uso': [
    step(TABLE, 'Uso por carrera', 'Docentes activos, preguntas, documentos procesados y costo de cada carrera. Pulse una para consultar el desglose', 'top'),
  ],
  '/admin/asistente/uso/carreras/:career': [
    step('[data-tour="spending-range"]', 'Rango de fechas', 'Seleccione los días que abarca el informe, incluido hoy', 'bottom'),
    step('[data-tour="spending-tiles"]', 'Resumen', 'Gasto de la carrera comparado con el rango anterior y costo promedio por pregunta y por documento. Las pestañas superiores muestran docentes, materias y documentos', 'bottom'),
    step('[data-tour="spending-chart"]', 'Gasto por día', 'Cada barra corresponde a un día y se divide por tipo de uso. Pase el cursor para ver los montos', 'top'),
  ],
  '/admin/asistente/uso/carreras/:career/docentes': [
    step(TABLE, 'Docentes', 'Docentes de la carrera que usaron el asistente. Pulse uno para consultar sus conversaciones por materia', 'top'),
  ],
  '/admin/asistente/uso/carreras/:career/materias': [
    step(TABLE, 'Materias', 'Cada fila corresponde a un paralelo y su docente. Pulse una para consultar la conversación', 'top'),
  ],
  '/admin/asistente/uso/carreras/:career/documentos': [
    step(TABLE, 'Documentos procesados', 'Documentos de apoyo procesados por la IA, con su responsable y su costo. El registro se conserva aunque el archivo se elimine', 'top'),
  ],
  '/admin/asistente/uso/docentes/:teacher': [
    step('[data-tour="assistant-subjects"]', 'Materias', 'Seleccione la materia que desea consultar', 'right'),
    step('[data-tour="assistant-conversation"]', 'Conversación', 'Reúne todos los chats de la materia en orden cronológico. Cada respuesta indica las fuentes consultadas, el modelo, el tiempo, los tokens y el costo', 'top'),
  ],
  '/admin/asistente/configuracion': [
    step('[data-tour="assistant-settings"]', 'Ajustes', 'Activación (empieza apagado), modelo de IA y «Páginas confiables», donde puede buscar en internet. Los cambios se aplican con «Guardar cambios»', 'bottom'),
    step('[data-tour="assistant-instructions"]', 'Instrucciones', 'Criterios con los que responde al docente. Pulse una parte para leerla o modificarla; «Restaurar el original» recupera el texto inicial', 'top'),
    step('[data-tour="assistant-documents"]', 'Lectura de documentos', 'Información que se extrae de cada documento de apoyo nuevo', 'top'),
  ],
  '/admin/plantilla-silabo': [
    step('[data-tour="template-form"]', 'Formulario', 'Vista del docente. «Editar formulario» modifica las preguntas; con un proceso abierto, primero debe pausarlo', 'bottom'),
    step('[data-tour="template-format"]', 'Formato', 'Versión impresa. «Editar documento» abre la hoja en un editor similar a Word: el botón «Variables», o escribir «{{», inserta una respuesta o un dato del sistema; «Insertar › Texto de archivo» importa un Word', 'bottom'),
    step('[data-tour="template-teacher-view"]', 'Ver como docente', 'Muestra el formulario tal como lo ve el docente', 'bottom'),
    step('[data-tour="template-back"]', 'Volver', 'Cierra el editor. Si hay cambios sin guardar, solicita confirmación', 'bottom'),
    step('[data-tour="template-cards"]', 'Tarjetas', 'Cada sección y cada pregunta es una tarjeta. Pulse una pregunta para desplegarla', 'top'),
    step('[data-section-toggle]', 'Contraer', 'Despliega o contrae una sección', 'bottom'),
    step('[data-move-buttons]', 'Mover', 'Las flechas cambian el orden de secciones y preguntas', 'right'),
    step('[data-card-summary]', 'Pregunta', 'Al desplegarla se define el tipo de respuesta. En la parte inferior: obligatoriedad, duplicar, eliminar y más ajustes', 'top'),
    step('[data-section-aside]', 'Agregar', 'Al final de cada sección, «Agregar» añade una pregunta. Los botones a la derecha del elemento seleccionado insertan una pregunta o una sección a continuación', 'left'),
    step('[data-tour="template-save"]', 'Guardar', 'Guarda los cambios. Antes muestra los sílabos afectados', 'bottom'),
  ],
  '/admin/documentos-apoyo': [
    step(ACTIONS, 'Agregar documento', 'Defina el nombre, la indicación y el responsable de la carga: Coordinación, un archivo por carrera, o Administración, uno para todas, que se sube ahí mismo', 'left'),
    step('[data-tour="support-document-types"]', 'Documentos requeridos', 'Todos son obligatorios. Los de cada carrera muestran cuántas los subieron; los institucionales se suben desde esta pantalla y son requisito para abrir el proceso de sílabos. En el menú de tres puntos, «Editar» modifica sus datos, actualiza el archivo institucional o quita el documento de la lista', 'top'),
  ],
  '/admin/avisos-por-correo': [
    step('[data-tour="email-notices"]', 'Avisos por correo', 'Activa o desactiva el resumen de pendientes de todos los usuarios y define su hora de envío. Los cambios se guardan automáticamente', 'bottom'),
  ],
  '/admin/entidades-firma': [
    step('[data-tour="authorities-result"]', 'Comparación con la lista oficial', 'Indica si la lista coincide con la oficial de FirmaEC y la fecha de la última comprobación', 'bottom'),
    step(ACTIONS, 'Comprobar ahora', 'Repite la comparación. El sistema la hace también cada semana y notifica a Administración si hay diferencias; la lista no se modifica', 'left'),
    step(TABLE, 'Entidades', 'Entidades cuyos certificados se aceptan al firmar, con la vigencia de cada una', 'top'),
  ],
  '/admin/configuracion': settingsTour.slice(0, 2),
  '/coordinacion/revision/cola': [
    step(DEADLINE, 'Plazo', 'Fecha límite para que los docentes envíen sus sílabos', 'bottom'),
    step(FILTERS, 'Buscar', 'Seleccione una malla en la parte superior o busque una materia por su nombre', 'bottom'),
    step(TABLE, 'Sílabos', 'Sílabos enviados por los docentes. Pulse uno para revisarlo, solicitar correcciones o firmarlo y aprobarlo; después pasa a Biblioteca', 'top'),
    checklist,
    ...basics,
  ],
  '/coordinacion/revision/cola/:revision': [
    step(ACTIONS, 'Acciones', 'Solicite una corrección con una nota para el docente, o firme y apruebe el sílabo con la «Fecha de revisión»', 'bottom'),
    step('[data-review-document]', 'El sílabo', 'Documento entregado por el docente. El ícono de comentar al lado de un campo registra una observación, que el docente ve junto a ese campo', 'top'),
  ],
  '/coordinacion/materias-asignaciones': [
    step(MALLA, 'Malla', 'Incluye las materias de todas las mallas. Seleccione una para filtrarlas', 'bottom'),
    step(FILTERS, 'Buscar', 'Busque una materia o filtre por ciclo, paralelo o jornada', 'bottom'),
    step(TABLE, 'Materias', 'Pulse una materia para gestionar sus paralelos. Para aplicar cambios a varias, pulse «Seleccionar» y márquelas', 'top'),
    step('[aria-label="Acciones masivas de materias"]', 'Acciones masivas', 'Agregue un paralelo o asigne jornada y docente a las materias seleccionadas', 'bottom'),
  ],
  '/coordinacion/docentes': [
    step(ACTIONS, 'Crear docente', 'Registre un docente o, en el menú de tres puntos, use «Importación masiva» para cargar varios desde Excel. Cada uno recibe un correo de activación', 'left'),
    step(FILTERS, 'Buscar', 'Busque por nombre o correo, o filtre por estado', 'bottom'),
    step(TABLE, 'Docentes', 'Pulse un docente para consultar sus datos, reenviar la invitación, desactivarlo o reactivarlo', 'top'),
  ],
  '/coordinacion/proyecto-carrera/banco-de-opciones': [
    step(ACTIONS, 'Nuevo grupo', 'Ventana de tres pasos: nombre y opciones (Enter agrega cada una), campos donde aparecen y materias a las que aplican', 'left'),
    step('[data-tour="option-bank"]', 'Banco de opciones', 'Cada tarjeta es un grupo. El lápiz modifica su nombre, sus opciones y los campos donde aparecen, o lo elimina. El docente las inserta en su sílabo y puede modificarlas', 'top'),
  ],
  '/coordinacion/proyecto-carrera/documentos-apoyo': [
    step('[data-tour="support-documents"]', 'Documentos de apoyo', 'Suba el PDF en cada entrada; todos son obligatorios. Pulse un archivo para abrirlo; el menú de tres puntos permite descargarlo, actualizarlo o eliminarlo. Los institucionales corresponden a Administración. El estado indica si la IA ya procesó el documento; si no pudo, «Volver a procesar» lo intenta otra vez', 'top'),
  ],
  '/coordinacion/revision/seguimiento': [
    step(FILTERS, 'Buscar', 'Seleccione una malla en la parte superior; busque una materia o filtre por estado', 'bottom'),
    step(TABLE, 'Seguimiento', 'Estado de cada sílabo de la carrera. Solo se abren los enviados por el docente. «Seleccionar» permite descargar varios aprobados', 'top'),
  ],
  '/coordinacion/revision/historial': [
    step('[data-tour="history-periods"]', 'Periodos', 'Cada tarjeta corresponde a un periodo anterior. Pulse una para consultar sus sílabos', 'bottom'),
    step(FILTERS, 'Buscar', 'En las tarjetas, busca por periodo; dentro de un periodo, por asignatura', 'bottom'),
    step(TABLE, 'Sílabos aprobados', 'Pulse un sílabo para consultarlo y descargar su PDF. «Seleccionar» permite descargar varios, o todos, en un ZIP', 'top'),
  ],
  '/coordinacion/malla': [
    step(ACTIONS, 'Editar malla', 'Modifique ciclos, materias y requisitos. En el menú de tres puntos, «Importación masiva» carga la malla desde Excel', 'left'),
    step(MALLA, 'Malla', 'Seleccione la malla que desea consultar o modificar. La última opción de la lista crea otra', 'bottom'),
    step('[aria-label="Zoom de la malla"]', 'Tamaño de la malla', 'Ajuste al ancho o seleccione 50 %, 75 % o 100 %. El desplazamiento se realiza con la rueda o las barras', 'right'),
    // Pasos del editor: solo aparecen mientras se edita.
    step('[data-tour="curriculum-back"]', 'Volver', 'Cierra el editor', 'bottom'),
    step('[data-tour="curriculum-data"]', 'Editar malla', 'Modifique el código, los ciclos o el estado', 'bottom'),
    step('[data-tour="curriculum-add"]', 'Agregar materia', 'Agrega una materia en ese ciclo. Arrastre de una materia a otra para registrar un requisito', 'top'),
    step('[data-tour="curriculum-save"]', 'Guardar cambios', 'Los cambios de posición y los requisitos se guardan únicamente con este botón', 'bottom'),
  ],
  '/biblioteca/revision/cola': [
    shell.menu,
    step(FILTERS, 'Buscar', 'Busque por materia, carrera o docente, o filtre por facultad y estado. El sistema conserva la facultad seleccionada', 'bottom'),
    step(TABLE, 'Sílabos', '«Pendiente»: disponible para su firma. «Aprobado»: firmado. «Seleccionar» permite descargar varios aprobados', 'top'),
    shell.notifications,
    shell.user,
  ],
  '/biblioteca/revision/cola/:revision': [
    step(ACTIONS, 'Acciones', 'Si la bibliografía es correcta, fírmela con la fecha de verificación; el docente firma al final. De lo contrario, solicite la corrección e indique los motivos', 'bottom'),
    step('[aria-label="Bibliografía"]', 'Libros del sílabo', 'Verifique que cada libro conste en la biblioteca y que sus datos sean correctos', 'top'),
  ],
  '/biblioteca/revision/historial': [
    step('[data-tour="history-periods"]', 'Periodos', 'Cada tarjeta corresponde a un periodo anterior. Pulse una para consultar sus sílabos', 'bottom'),
    step('[data-tour="history-careers"]', 'Facultades y carreras', 'Una tarjeta por facultad con sus carreras. Pulse una carrera para consultar sus sílabos', 'top'),
    step(FILTERS, 'Buscar', 'En las tarjetas, busca por periodo; dentro de un periodo, por carrera, asignatura o docente', 'bottom'),
    step(TABLE, 'Sílabos', 'Pulse un sílabo para consultarlo. «Seleccionar» permite descargar varios aprobados, o todos, en un ZIP', 'top'),
  ],
  '/docente/mis-silabos': [
    step(DEADLINE, 'Plazo', 'Fecha límite de entrega. Después, los sílabos quedan solo para consulta', 'bottom'),
    step(FILTERS, 'Buscar', 'Busque una materia o filtre por estado', 'bottom'),
    step('ul[aria-label="Mis sílabos"]', 'Sus sílabos', 'Un sílabo por materia. Pulse uno para iniciarlo o continuarlo. «Seleccionar» permite descargar los aprobados', 'top'),
    step('[data-kept-versions]', 'Paralelos que ya no están a su cargo', 'Conserva lo que escribió en ellos. Pulse uno para consultarlo', 'top'),
    ...basics,
  ],
  '/docente/mis-silabos/:syllabus': [
    step(DEADLINE, 'Plazo', 'Fecha límite de entrega de este sílabo', 'bottom'),
    step('.review-comment', 'Correcciones', 'Cambios solicitados. Pulse un comentario para ir al campo correspondiente', 'bottom'),
    step('[data-review-comment]', 'Comentario', 'Corrección solicitada en este campo', 'top'),
    step('[data-tour="syllabus-sections"]', 'Secciones', 'Se completan en orden: al terminar una se habilita la siguiente. El número rojo indica los campos pendientes. «Enviar» está al final de la última sección', 'bottom'),
    step('.teacher-form', 'Formulario', 'Las preguntas con asterisco son obligatorias. Las respuestas se guardan automáticamente; el indicador «Guardado» aparece junto a cada una', 'top'),
    step('[data-tour="teacher-assistant"]', 'Asistente IA', 'Abre una ventana a la derecha. Solicite sugerencias, seleccione el texto que necesite y péguelo en su campo. «Consulto…» indica las fuentes revisadas. También ayuda con las correcciones solicitadas. Revise las respuestas y no escriba datos personales: Administración puede leer estos chats', 'bottom'),
    step('[aria-label="Vista previa"]', 'Vista previa', 'Muestra el sílabo completo', 'bottom'),
    step('[data-tour="page-tools"] [aria-label="Más acciones"]', 'Más acciones', 'Versiones anteriores de lo que escribió, documentos de apoyo y copia desde otro paralelo', 'bottom'),
    step('[data-tour="syllabus-submit"]', 'Enviar', 'Si hay campos pendientes, la parte superior muestra la lista; pulse cada aviso para ir a la pregunta. Con la aprobación de Coordinación y Biblioteca, fírmelo y seleccione la fecha de entrega', 'top'),
  ],
  '/docente/historial': [
    step('[data-tour="history-periods"]', 'Periodos', 'Cada tarjeta corresponde a un periodo anterior. Pulse una para consultar sus sílabos', 'bottom'),
    step('[data-tour="history-careers"]', 'Facultades y carreras', 'Una tarjeta por facultad con sus carreras. Pulse una carrera para consultar sus sílabos', 'top'),
    step(FILTERS, 'Buscar', 'En las tarjetas, busca por periodo; dentro de un periodo, por asignatura', 'bottom'),
    step(TABLE, 'Sílabos anteriores', 'Pulse un sílabo para consultarlo. «Seleccionar» permite descargar los aprobados', 'top'),
  ],
};

for (const screen of ['malla', 'materias-asignaciones', 'docentes']) {
  screenTours[`/admin/facultades-y-carreras/carreras/:career/${screen}`] = screenTours[`/coordinacion/${screen}`]!;
}
screenTours['/admin/facultades-y-carreras/carreras/:career/datos'] = [
  step('[data-tour="career-data"]', 'Datos', 'Facultad, nombre, código y estado de la carrera', 'top'),
  step(ACTIONS, 'Editar y desactivar', '«Editar datos» permite modificarlos. «Desactivar» retira la carrera de los procesos de sílabos; su historial se conserva', 'left'),
];
screenTours['/admin/facultades-y-carreras/carreras/:career/proyecto-carrera'] = [
  step(ACTIONS, 'Nuevo grupo', 'Ventana de tres pasos: nombre y opciones (Enter agrega cada una), campos donde aparecen y materias a las que aplican', 'left'),
  step('[data-tour="option-bank"]', 'Banco de opciones', 'Cada tarjeta es un grupo. El lápiz modifica su nombre, sus opciones y los campos donde aparecen, o lo elimina. El docente las inserta en su sílabo y puede modificarlas', 'top'),
];

screenTours['/admin/facultades-y-carreras/carreras/:career/documentos-apoyo'] = screenTours['/coordinacion/proyecto-carrera/documentos-apoyo']!;

/** Pantallas que tienen todos los roles. */
const sharedScreens: Record<string, TourStep[]> = {
  configuracion: settingsTour,
  notificaciones: [
    step(TOOLS, 'Marcar todo', 'Marca todos los avisos como leídos', 'left'),
    step('nav[aria-label="Filtrar notificaciones"]', 'Ver', 'Muestra las no leídas o todas', 'bottom'),
    step('[data-tour="notifications-list"]', 'Avisos', 'Pulse una notificación para abrir la pantalla correspondiente, o «Marcar leída» para retirarla de las nuevas', 'top'),
  ],
  'revisiones/:revision/documentos': [step(ACTIONS, 'PDF', 'Consulte o descargue el PDF del sílabo aprobado', 'left')],
};
for (const role of ['admin', 'coordinacion', 'docente', 'biblioteca']) {
  for (const [screen, steps] of Object.entries(sharedScreens)) {
    const address = role === 'coordinacion' ? screen.replace(/^revisiones\//, 'revision/cola/') : screen;
    screenTours[`/${role}/${address}`] ??= steps;
  }
}
