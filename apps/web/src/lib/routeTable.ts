import type { RoleCode } from '@/lib/routes';

export type Shortcut = 'panel' | 'notifications' | 'settings' | 'documents';

export type RouteMeta = {
  guest?: boolean;
  requiresAuth?: boolean;
  shell?: false;
  layout?: 'workspace' | 'syllabus-editor';
  title?: string;
  shortcut?: Shortcut;
  roles?: readonly RoleCode[];
};

export type RouteRecord = {
  path: string;
  screen?: string;
  meta: RouteMeta;
  redirect?: string;
};

const admin = { requiresAuth: true, roles: ['administrador'] } as const;
const coordinator = { requiresAuth: true, roles: ['coordinador'] } as const;
const teacher = { requiresAuth: true, roles: ['docente'] } as const;
const librarian = { requiresAuth: true, roles: ['bibliotecario'] } as const;

export const NOT_FOUND_PATH = '/:pathMatch(.*)*';

export const routeTable: readonly RouteRecord[] = [
  { path: '/ingresar', meta: { guest: true } },
  { path: '/recuperar-contrasena', meta: { guest: true } },
  { path: '/restablecer-contrasena', meta: {} },
  { path: '/activar-cuenta', meta: { shell: false } },
  { path: '/explorar', meta: { shell: false } },
  { path: '/verificar/firma/:code', meta: { shell: false } },
  { path: '/visor-pdf', meta: { requiresAuth: true, shell: false } },
  { path: '/verificar-correo', meta: { requiresAuth: true, shell: false } },
  { path: '/', meta: {}, redirect: '/ingresar' },
  { path: '/rol', meta: { requiresAuth: true, layout: 'workspace', title: 'Seleccionar ámbito de trabajo' } },

  { path: '/panel', meta: { requiresAuth: true, shortcut: 'panel', title: 'Panel' } },
  { path: '/notificaciones', meta: { requiresAuth: true, shortcut: 'notifications', title: 'Notificaciones' } },
  { path: '/configuracion', meta: { requiresAuth: true, shortcut: 'settings', title: 'Configuración' } },
  { path: '/revisiones/:revision/documentos', meta: { requiresAuth: true, shortcut: 'documents', title: 'Documentos' } },

  { path: '/admin/inicio', meta: { ...admin, title: 'Inicio' } },
  { path: '/admin/panel', meta: {}, redirect: '/admin/periodos' },
  { path: '/admin/puesta-en-marcha', meta: {}, redirect: '/admin/periodos' },
  { path: '/admin/usuarios', meta: { ...admin, title: 'Usuarios y roles' } },
  { path: '/admin/facultades-y-carreras/facultades', meta: { ...admin, title: 'Facultades' } },
  { path: '/admin/facultades-y-carreras/carreras', meta: { ...admin, title: 'Carreras' } },
  { path: '/admin/periodos', meta: { ...admin, title: 'Periodos académicos' } },
  { path: '/admin/convocatorias', meta: {}, redirect: '/admin/periodos' },
  { path: '/admin/plantilla-silabo', meta: { ...admin, title: 'Plantilla' } },
  { path: '/admin/plantilla-silabo/:section', screen: '/admin/plantilla-silabo', meta: { ...admin, title: 'Plantilla' } },
  { path: '/admin/documentos-apoyo', meta: { ...admin, title: 'Documentos de apoyo' } },
  { path: '/admin/avisos-por-correo', meta: { ...admin, title: 'Avisos por correo' } },
  { path: '/admin/entidades-firma', meta: { ...admin, title: 'Entidades de firma' } },
  { path: '/admin/configuracion', meta: { ...admin, title: 'Configuración' } },
  { path: '/admin/notificaciones', meta: { ...admin, title: 'Notificaciones' } },
  { path: '/admin/asistente/gasto', meta: { ...admin, title: 'Gasto del asistente' } },
  { path: '/admin/asistente/uso', meta: { ...admin, title: 'Uso por carrera' } },
  { path: '/admin/asistente/configuracion', meta: { ...admin, title: 'Configuración del asistente' } },
  { path: '/admin/asistente/uso/carreras/:career', meta: { ...admin, title: 'Uso de la carrera' } },
  { path: '/admin/asistente/uso/carreras/:career/docentes', meta: { ...admin, title: 'Uso por docente' } },
  { path: '/admin/asistente/uso/carreras/:career/materias', meta: { ...admin, title: 'Uso por materia' } },
  { path: '/admin/asistente/uso/carreras/:career/documentos', meta: { ...admin, title: 'Documentos procesados' } },
  { path: '/admin/asistente/uso/docentes/:teacher', meta: { ...admin, title: 'Conversaciones con el asistente' } },
  { path: '/admin/facultades-y-carreras/carreras/:career/malla', meta: { ...admin, title: 'Malla de la carrera' } },
  { path: '/admin/facultades-y-carreras/carreras/:career/materias-asignaciones', meta: { ...admin, title: 'Paralelos de la carrera' } },
  { path: '/admin/facultades-y-carreras/carreras/:career/docentes', meta: { ...admin, title: 'Docentes de la carrera' } },
  { path: '/admin/facultades-y-carreras/carreras/:career/proyecto-carrera', meta: { ...admin, title: 'Banco de opciones de la carrera' } },
  { path: '/admin/facultades-y-carreras/carreras/:career/documentos-apoyo', meta: { ...admin, title: 'Documentos de la carrera' } },
  { path: '/admin/facultades-y-carreras/carreras/:career/datos', meta: { ...admin, title: 'Datos de la carrera' } },

  { path: '/coordinacion/inicio', meta: { ...coordinator, title: 'Inicio' } },
  { path: '/coordinacion/puesta-en-marcha', meta: {}, redirect: '/coordinacion/revision/cola' },
  { path: '/coordinacion/notificaciones', meta: { ...coordinator, title: 'Notificaciones' } },
  { path: '/coordinacion/configuracion', meta: { ...coordinator, title: 'Configuración' } },

  { path: '/coordinacion/revision/cola', meta: { ...coordinator, title: 'Cola de revisión' } },
  { path: '/coordinacion/revision/seguimiento', meta: { ...coordinator, title: 'Seguimiento' } },
  { path: '/coordinacion/revision/historial', meta: { ...coordinator, title: 'Historial' } },
  { path: '/coordinacion/revision/cola/:revision', meta: { ...coordinator, title: 'Detalle de revisión' } },
  { path: '/coordinacion/proyecto-carrera/banco-de-opciones', meta: { ...coordinator, title: 'Banco de opciones' } },
  { path: '/coordinacion/proyecto-carrera/documentos-apoyo', meta: { ...coordinator, title: 'Documentos de apoyo' } },
  { path: '/coordinacion/malla', meta: { ...coordinator, title: 'Malla' } },
  { path: '/coordinacion/materias-asignaciones', meta: { ...coordinator, title: 'Materias y asignaciones' } },
  { path: '/coordinacion/docentes', meta: { ...coordinator, title: 'Docentes' } },
  { path: '/coordinacion/revision/cola/:revision/documentos', meta: { ...coordinator, title: 'Documentos' } },

  { path: '/docente/inicio', meta: { ...teacher, title: 'Inicio' } },
  { path: '/docente/notificaciones', meta: { ...teacher, title: 'Notificaciones' } },
  { path: '/docente/configuracion', meta: { ...teacher, title: 'Configuración' } },
  { path: '/docente/mis-silabos', meta: { ...teacher, title: 'Mis sílabos' } },
  { path: '/docente/historial', meta: { ...teacher, title: 'Historial' } },
  { path: '/docente/mis-silabos/:syllabus', meta: { ...teacher, title: 'Mis sílabos' } },
  { path: '/docente/revisiones/:revision/documentos', meta: { ...teacher, title: 'Documentos' } },

  { path: '/biblioteca/inicio', meta: { ...librarian, title: 'Inicio' } },
  { path: '/biblioteca/notificaciones', meta: { ...librarian, title: 'Notificaciones' } },
  { path: '/biblioteca/configuracion', meta: { ...librarian, title: 'Configuración' } },
  { path: '/biblioteca/revision/cola', meta: { ...librarian, title: 'Revisiones de biblioteca' } },
  { path: '/biblioteca/revision/historial', meta: { ...librarian, title: 'Historial' } },
  { path: '/biblioteca/revision/cola/:revision', meta: { ...librarian, title: 'Revisión de bibliografía' } },

  { path: NOT_FOUND_PATH, meta: { title: 'Página no encontrada' } },
];

export type RouteMatch = {
  record: RouteRecord;
  params: Record<string, string>;
};

const decode = (value: string): string => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

const matchPattern = (pattern: string, path: string): Record<string, string> | null => {
  const expected = pattern.split('/').filter(Boolean);
  const actual = path.split('/').filter(Boolean);
  if (expected.length !== actual.length) return null;
  const params: Record<string, string> = {};
  for (const [index, part] of expected.entries()) {
    const value = actual[index] ?? '';
    if (part.startsWith(':')) params[part.slice(1)] = decode(value);
    else if (part !== decode(value)) return null;
  }
  return params;
};

export const pathOf = (fullPath: string): string => {
  const path = fullPath.split(/[?#]/, 1)[0] || '/';
  return path.length > 1 ? path.replace(/\/+$/, '') : path;
};

export const matchRoute = (fullPath: string): RouteMatch => {
  const path = pathOf(fullPath);
  for (const record of routeTable) {
    if (record.path === NOT_FOUND_PATH) continue;
    const params = matchPattern(record.path, path);
    if (params) return { record, params };
  }
  return { record: routeTable[routeTable.length - 1], params: {} };
};
