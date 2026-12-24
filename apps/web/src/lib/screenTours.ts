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
  menu: step('[data-sidebar="sidebar"]', 'Menú', 'Aquí están todas sus pantallas. El botón de arriba a la izquierda lo esconde o lo muestra', 'right'),
  notifications: step('[aria-label^="Notificaciones"]', 'Avisos', 'Aquí le llegan los avisos. Pulse uno para ir a donde corresponde', 'bottom'),
  user: step('[data-user-menu]', 'Su cuenta', 'Cambie de carrera o de rol, vea su perfil, use el tema claro u oscuro o cierre la sesión', 'bottom'),
  accessibility: step('[aria-label="Abrir preferencias de accesibilidad"]', 'Accesibilidad', 'Cambie el tamaño del texto, los colores o la fuente. Alt + J abre este panel', 'bottom'),
};
const basics = [shell.menu, shell.notifications, shell.accessibility, shell.user];

const checklist = step(CHECKLIST, 'Antes de empezar', 'Lo que falta preparar. El punto rojo indica pasos pendientes. Pulse un paso y le mostramos dónde se hace', 'bottom');

/** Guía por pantalla, con la ruta del frontend como clave. Después de estos pasos, la guía cierra sola. */
const settingsTour: TourStep[] = [
  step('[data-tour="profile-readonly"]', 'Sus datos', 'Su nombre y correo, solo para consulta. Si están mal, Administración los corrige en Usuarios', 'bottom'),
  step('[data-tour="security-reset"]', 'Por correo', 'Si no recuerda su contraseña, le enviamos un enlace para crear otra', 'top'),
  step('[data-tour="email-notices"]', 'Avisos por correo', 'Active o apague el resumen diario de pendientes. En el sistema verá siempre los avisos', 'top'),
];

export const screenTours: Record<string, TourStep[]> = {
  '/admin/periodos': [
    step(METRICS, 'Resumen', 'El proceso de sílabos en curso o pausado, con su avance y su plazo; aquí mismo se prorroga, pausa o finaliza. Si no hay ninguno, muestra cómo terminó el último', 'bottom'),
    step(ACTIONS, 'Nuevo periodo académico', 'Ponga las fechas de clases y, dentro de ellas, las de elaboración. Se abre en todas las carreras. Si faltan pasos, abre «Antes de empezar»', 'left'),
    step(FILTERS, 'Buscar', 'Busque un período o filtre por estado', 'bottom'),
    step(TABLE, 'Períodos', 'Pulse un período para ver qué puede hacer: abrirlo, reabrirlo o eliminarlo si nunca lo abrió', 'top'),
    checklist,
    ...basics,
  ],
  '/admin/facultades-y-carreras/facultades': [
    step(ACTIONS, 'Crear facultad', 'Cree una facultad con su nombre y su logo', 'left'),
    step(FILTERS, 'Buscar', 'Busque por nombre o filtre por estado', 'bottom'),
    step('[aria-label="Facultades"]', 'Facultades', 'El ojo muestra las carreras de la facultad; pulse una para abrirla. El lápiz cambia su nombre o su logo. Nada se borra: lo que ya no se usa se desactiva', 'top'),
  ],
  '/admin/facultades-y-carreras/carreras': [
    step(ACTIONS, 'Crear carrera', 'Cree una carrera o, desde los tres puntos, use «Importación masiva» para subir varias con un Excel. La malla de cada una se crea después, con «Nueva malla»', 'left'),
    step(FILTERS, 'Buscar', 'Busque por nombre y filtre por facultad o estado', 'bottom'),
    step('[aria-label="Carreras"]', 'Carreras', 'Pulse una carrera para ver sus datos. Su malla y sus docentes están en las otras pestañas', 'top'),
  ],
  '/admin/usuarios': [
    step(ACTIONS, 'Crear cuentas', 'Cree una cuenta o, desde los tres puntos, use «Importación masiva» para subir varias con un Excel. Cada persona recibe un correo para entrar', 'left'),
    step(FILTERS, 'Buscar', 'Busque por nombre o correo, o filtre por rol, carrera o estado', 'bottom'),
    step(TABLE, 'Cuentas', 'Pulse una persona para ver sus datos, cambiar sus roles o quitarle el acceso', 'top'),
  ],
  '/admin/asistente/gasto': [
    step('[data-tour="spending-range"]', 'Rango de fechas', 'Seleccione los días que abarca el informe, incluido hoy', 'bottom'),
    step('[data-tour="spending-tiles"]', 'Resumen', 'Gasto comparado con el rango anterior, saldo de la cuenta con su duración estimada y costo promedio por pregunta y por documento', 'bottom'),
    step('[data-tour="spending-chart"]', 'Gasto por día', 'Cada barra corresponde a un día y se divide por tipo de uso. Pase el cursor para ver los montos', 'top'),
    step('[data-tour="assistant-group"]', 'Mayor gasto', 'Agrupe por carrera, facultad, período, persona o modelo; el detalle inferior usa la misma agrupación. Pulse un nombre para consultar su uso', 'top'),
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
    step('[data-tour="assistant-flows"]', 'Flujos de la IA', '«Chat» corresponde al asistente del docente y «Documentos», al procesamiento de los documentos de apoyo', 'bottom'),
    step('[data-tour="assistant-settings"]', 'Diagrama', 'Los recuadros con lápiz son configurables. En «Chat»: activación (empieza apagado), modelo, instrucciones y «Páginas confiables». En «Documentos»: la información que se extrae de cada PDF', 'top'),
  ],
  '/admin/plantilla-silabo': [
    step('[data-tour="template-form"]', 'Formulario', 'Así lo verá el docente. Desde ahí, «Editar formulario» cambia las preguntas; con un proceso abierto, primero páuselo', 'bottom'),
    step('[data-tour="template-format"]', 'Formato', 'Así sale impreso. Desde ahí, «Editar documento» abre la hoja como en Word: escriba «{{» para poner lo que responde el docente', 'bottom'),
    step('[data-tour="template-teacher-view"]', 'Ver como docente', 'Así lo verá el docente', 'bottom'),
    step('[data-tour="template-back"]', 'Volver', 'Sale de las tarjetas. Si no guardó, le avisa antes', 'bottom'),
    step('[data-tour="template-cards"]', 'Tarjetas', 'Cada sección y cada pregunta es una tarjeta. Pulse una pregunta para abrirla; las demás quedan en una línea', 'top'),
    step('[data-section-toggle]', 'Contraer', 'Abre o cierra una sección', 'bottom'),
    step('[data-move-buttons]', 'Mover', 'Con las flechas sube o baja una sección o una pregunta', 'right'),
    step('[data-card-summary]', 'Pregunta', 'Al abrirla elige cómo responde el docente. Abajo: si es obligatoria, duplicar, eliminar y más ajustes', 'top'),
    step('[data-section-aside]', 'Agregar', 'Cada sección abierta termina con «Agregar», para una pregunta más. A la derecha de lo que elija salen los botones para agregar una pregunta o una sección debajo', 'left'),
    step('[data-tour="template-save"]', 'Guardar', 'Guarda sus cambios. Antes le muestra qué sílabos cambian', 'bottom'),
  ],
  '/admin/documentos-apoyo': [
    step(ACTIONS, 'Agregar documento', 'Póngale nombre, diga qué archivo se debe subir y elija quién lo sube: Coordinación, uno por carrera, o Administración, uno para todas', 'left'),
    step('[data-tour="support-document-types"]', 'Documentos que se piden', 'El asterisco marca los obligatorios. En los de cada carrera ve cuántas ya lo subieron; los institucionales los sube usted aquí mismo, y sin los obligatorios no se abre el proceso de sílabos. En los tres puntos, «Editar» cambia sus datos o lo quita', 'top'),
  ],
  '/admin/avisos-por-correo': [
    step('[data-tour="email-notices"]', 'Avisos por correo', 'Active o apague el resumen de pendientes de todos los usuarios y elija a qué hora llega. Los cambios se guardan solos', 'bottom'),
  ],
  '/admin/configuracion': settingsTour.slice(0, 2),
  '/coordinacion/revision/cola': [
    step(DEADLINE, 'Plazo', 'Hasta cuándo pueden entregar los docentes', 'bottom'),
    step(FILTERS, 'Buscar', 'Arriba elija una malla para ver solo sus sílabos. Aquí busque una materia por su nombre', 'bottom'),
    step(TABLE, 'Sílabos', 'Llegan cuando el docente los envía. Pulse uno para revisarlo: puede pedir correcciones o firmarlo y aprobarlo; después pasa a Biblioteca', 'top'),
    checklist,
    ...basics,
  ],
  '/coordinacion/revision/cola/:revision': [
    step(ACTIONS, 'Qué puede hacer', 'Pida una corrección con una nota para el docente o firme y apruebe el sílabo con la «Fecha de revisión»', 'bottom'),
    step('[data-review-document]', 'El sílabo', 'Así saldrá el sílabo que entregó el docente. Pulse el ícono de comentar al lado de un campo: queda en amarillo y el docente lo ve junto a ese campo', 'top'),
  ],
  '/coordinacion/materias-asignaciones': [
    step(MALLA, 'Malla', 'Salen las materias de todas las mallas. Elija aquí una sola', 'bottom'),
    step(FILTERS, 'Buscar', 'Busque una materia o filtre por ciclo, paralelo o jornada', 'bottom'),
    step(TABLE, 'Materias', 'Pulse una materia para cambiar sus paralelos. Para agregar paralelos o poner docente a varias a la vez, pulse «Seleccionar» y márquelas', 'top'),
    step('[aria-label="Acciones masivas de materias"]', 'Para lo marcado', 'Agregue un paralelo o asigne jornada y docente a todo lo que marcó', 'bottom'),
  ],
  '/coordinacion/docentes': [
    step(ACTIONS, 'Crear docente', 'Cree un docente o, desde los tres puntos, use «Importación masiva» para subir varios con un Excel. Cada uno recibe un correo para entrar', 'left'),
    step(FILTERS, 'Buscar', 'Busque por nombre o correo, o filtre por estado', 'bottom'),
    step(TABLE, 'Docentes', 'Pulse uno para ver sus datos, reenviarle la invitación, desactivarlo o reactivarlo', 'top'),
  ],
  '/coordinacion/proyecto-carrera/banco-de-opciones': [
    step(ACTIONS, 'Nuevo grupo', 'Se abre una ventana de tres pasos: nombre y opciones (Enter agrega cada una), en qué campos las verá el docente y para qué materias', 'left'),
    step('[data-tour="option-bank"]', 'Banco de opciones', 'Cada tarjeta es un grupo: con el lápiz cambia su nombre, sus opciones y dónde aparecen, o lo elimina. El docente las pega en su sílabo y las puede cambiar', 'top'),
  ],
  '/coordinacion/proyecto-carrera/documentos-apoyo': [
    step('[data-tour="support-documents"]', 'Documentos de apoyo', 'Suba el PDF que se pide en cada uno; el asterisco marca los obligatorios. Pulse un archivo para verlo; con los tres puntos lo descarga, lo actualiza o lo elimina. Los institucionales los sube Administración. El asistente del docente también los lee: ahí mismo ve si uno sigue en cola o ya está listo', 'top'),
  ],
  '/coordinacion/revision/seguimiento': [
    step(FILTERS, 'Buscar', 'Arriba elija una malla; aquí busque una materia o filtre por estado', 'bottom'),
    step(TABLE, 'Seguimiento', 'Cómo va cada sílabo de su carrera. Solo se abren los que el docente ya envió. Con «Seleccionar» puede descargar juntos los aprobados', 'top'),
  ],
  '/coordinacion/revision/historial': [
    step('[data-tour="history-periods"]', 'Períodos', 'Cada tarjeta es un período que ya terminó. Pulse una para ver sus sílabos aprobados', 'bottom'),
    step(FILTERS, 'Buscar', 'En las tarjetas busca un período; dentro de uno, por materia', 'bottom'),
    step(TABLE, 'Sílabos aprobados', 'Pulse uno para verlo o use «Ver PDF» para abrir el documento firmado. Con «Seleccionar» descarga varios, o todos, en un ZIP', 'top'),
  ],
  '/coordinacion/malla': [
    step(ACTIONS, 'Editar malla', 'Cambie ciclos, materias y requisitos. Con los tres puntos, «Importación masiva», también puede subir la malla con un Excel', 'left'),
    step(MALLA, 'Malla', 'Elija qué malla ver o cambiar. Al final de la lista puede crear otra', 'bottom'),
    step('[aria-label="Zoom de la malla"]', 'Tamaño de la malla', 'Ajústela al ancho o elija 50 %, 75 % o 100 %. Se mueve con la rueda o las barras', 'right'),
    // Pasos del editor: solo aparecen mientras se edita.
    step('[data-tour="curriculum-back"]', 'Volver', 'Sale del editor', 'bottom'),
    step('[data-tour="curriculum-data"]', 'Editar malla', 'Cambie el código, los ciclos o el estado', 'bottom'),
    step('[data-tour="curriculum-add"]', 'Agregar materia', 'Agrega una materia en ese ciclo. Arrastre de una materia a otra para unirlas como requisito', 'top'),
    step('[data-tour="curriculum-save"]', 'Guardar cambios', 'Las materias que mueva y los requisitos que una se guardan solo al pulsar este botón', 'bottom'),
  ],
  '/biblioteca/revision/cola': [
    shell.menu,
    step(FILTERS, 'Buscar', 'Busque por materia, carrera o docente, o filtre por facultad y estado. La facultad se recuerda', 'bottom'),
    step(TABLE, 'Sílabos', '«Pendiente»: puede firmarlo ahora. «Aprobado»: ya lo firmó. Con «Seleccionar» puede descargar juntos los aprobados', 'top'),
    shell.notifications,
    shell.user,
  ],
  '/biblioteca/revision/cola/:revision': [
    step(ACTIONS, 'Qué puede hacer', 'Si los libros están bien, firme la bibliografía con la fecha de verificación: el docente firma al final. Si algo falla, pida la corrección al docente diciendo qué corregir', 'bottom'),
    step('[aria-label="Bibliografía"]', 'Libros del sílabo', 'Revise que cada libro esté en la biblioteca y que sus datos sean correctos', 'top'),
  ],
  '/biblioteca/revision/historial': [
    step(FILTERS, 'Buscar', 'Busque o filtre por período o facultad. «Solo los míos» muestra los que usted atendió', 'bottom'),
    step(TABLE, 'Sílabos', 'Pulse uno para verlo. En los aprobados puede abrir el PDF; con «Seleccionar» descarga varios, o todos, en un ZIP', 'top'),
  ],
  '/docente/mis-silabos': [
    step(DEADLINE, 'Plazo', 'Hasta cuándo puede entregar. Después solo puede ver sus sílabos', 'bottom'),
    step(FILTERS, 'Buscar', 'Busque una materia o filtre por estado', 'bottom'),
    step('ul[aria-label="Mis sílabos"]', 'Sus sílabos', 'Uno por materia. Pulse uno para empezar o seguir. Cuando tenga aprobados, con «Seleccionar» los descarga juntos', 'top'),
    ...basics,
  ],
  '/docente/mis-silabos/:syllabus': [
    step(DEADLINE, 'Plazo', 'Hasta cuándo puede entregar este sílabo', 'bottom'),
    step('.review-comment', 'Correcciones', 'Lo que le solicitaron cambiar. Pulse un comentario para ir a su campo', 'bottom'),
    step('[data-review-comment]', 'Comentario', 'Lo que piden corregir en este campo', 'top'),
    step('[data-tour="syllabus-sections"]', 'Secciones', 'Se llenan en orden: complete una sección para abrir la siguiente. Un número rojo marca lo que falta. Si no caben todas, use las flechas. «Enviar» está al final del último punto', 'bottom'),
    step('.teacher-form', 'Su parte', 'Responda las preguntas; las que llevan asterisco son obligatorias. Todo se guarda solo y junto a cada una verá «Guardado»', 'top'),
    step('[data-tour="teacher-assistant"]', 'Asistente IA', 'Abre una ventana a la derecha. Pida ideas, seleccione lo que le sirva y péguelo en su campo. En cada respuesta, «Consulto…» dice qué revisó. Si le devuelven el sílabo, también le ayuda con las correcciones. Revise las respuestas y no escriba datos personales: Administración puede leer estos chats', 'bottom'),
    step('[aria-label="Vista previa"]', 'Vista previa', 'Revise juntas todas sus respuestas', 'bottom'),
    step('[data-tour="page-tools"] [aria-label="Más acciones"]', 'Más acciones', 'Documentos de apoyo de su coordinación y copiar desde otro paralelo', 'bottom'),
    step('[data-tour="syllabus-submit"]', 'Enviar', 'Si falta algo, arriba sale la lista: pulse cada aviso para ir a la pregunta. Cuando Coordinación y Biblioteca lo aprueben, vuelva para firmarlo y elegir la fecha de entrega', 'top'),
  ],
  '/docente/historial': [
    step(TABLE, 'Carreras', 'Pulse una carrera para ver sus sílabos de períodos anteriores', 'top'),
  ],
  '/docente/historial/:career': [
    step(TABLE, 'Sílabos anteriores', 'Uno por período. Pulse uno para verlo. Con «Seleccionar» descarga juntos los aprobados', 'top'),
  ],
};

for (const screen of ['malla', 'materias-asignaciones', 'docentes']) {
  screenTours[`/admin/facultades-y-carreras/carreras/:career/${screen}`] = screenTours[`/coordinacion/${screen}`]!;
}
screenTours['/admin/facultades-y-carreras/carreras/:career/datos'] = [
  step('[data-tour="career-data"]', 'Datos', 'Aquí ve la facultad, el nombre, el código y el estado de la carrera', 'top'),
  step(ACTIONS, 'Editar y desactivar', 'Con «Editar datos» los cambia y luego pulsa «Guardar cambios». «Desactivar» la saca de los procesos de sílabos; su historial se conserva', 'left'),
];
screenTours['/admin/facultades-y-carreras/carreras/:career/proyecto-carrera'] = [
  step(ACTIONS, 'Nuevo grupo', 'Se abre una ventana de tres pasos: nombre y opciones (Enter agrega cada una), en qué campos las verá el docente y para qué materias', 'left'),
  step('[data-tour="option-bank"]', 'Banco de opciones', 'Cada tarjeta es un grupo: con el lápiz cambia su nombre, sus opciones y dónde aparecen, o lo elimina. El docente las pega en su sílabo y las puede cambiar', 'top'),
];

screenTours['/admin/facultades-y-carreras/carreras/:career/documentos-apoyo'] = screenTours['/coordinacion/proyecto-carrera/documentos-apoyo']!;

/** Pantallas que tienen todos los roles. */
const sharedScreens: Record<string, TourStep[]> = {
  configuracion: settingsTour,
  notificaciones: [
    step(TOOLS, 'Marcar todo', 'Marca todos los avisos como leídos', 'left'),
    step('nav[aria-label="Filtrar notificaciones"]', 'Ver', 'Vea solo los nuevos o todos', 'bottom'),
    step('[data-tour="notifications-list"]', 'Avisos', 'Pulse un aviso para ir a donde corresponde, o «Marcar leída» para quitarlo de los nuevos', 'top'),
  ],
  'revisiones/:revision/documentos': [step(ACTIONS, 'PDF', 'Vea o descargue el PDF del sílabo aprobado', 'left')],
};
for (const role of ['admin', 'coordinacion', 'docente', 'biblioteca']) {
  for (const [screen, steps] of Object.entries(sharedScreens)) {
    const address = role === 'coordinacion' ? screen.replace(/^revisiones\//, 'revision/cola/') : screen;
    screenTours[`/${role}/${address}`] ??= steps;
  }
}
