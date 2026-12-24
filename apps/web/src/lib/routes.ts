import type { ActiveRole } from '@/api/session';

export type RoleCode = ActiveRole['code'];

const segment = (value: string): string => encodeURIComponent(value);

/** Codes go in lowercase in addresses; the screens keep showing them as they were written. */
const codeSegment = (code: string): string => segment(code.toLowerCase());

export const paths = {
  root: '/',
  login: '/ingresar',
  passwordRecovery: '/recuperar-contrasena',
  publicSyllabi: '/explorar',
  passwordReset: '/restablecer-contrasena',
  accountActivation: '/activar-cuenta',
  emailVerificationRequired: '/verificar-correo',
  roleSelection: '/rol',
  dashboard: '/panel',
  notifications: '/notificaciones',
  configuration: {
    settings: '/configuracion',
  },
  documents: (revision: string): string =>
    `/revisiones/${segment(revision)}/documentos`,
  admin: {
    root: '/admin',
    home: '/admin/inicio',
    users: '/admin/usuarios',
    faculties: '/admin/facultades-y-carreras/facultades',
    convocations: '/admin/periodos',
    template: '/admin/plantilla-silabo',
    templateSection: (section: string): string => `/admin/plantilla-silabo/${segment(section)}`,
    supportDocuments: '/admin/documentos-apoyo',
    emailNotices: '/admin/avisos-por-correo',
    settings: '/admin/configuracion',
    notifications: '/admin/notificaciones',
    assistantSpending: '/admin/asistente/gasto',
    assistantUsage: '/admin/asistente/uso',
    assistantSettings: '/admin/asistente/configuracion',
    assistantCareer: (career: string): string => `/admin/asistente/uso/carreras/${codeSegment(career)}`,
    assistantCareerTeachers: (career: string): string => `/admin/asistente/uso/carreras/${codeSegment(career)}/docentes`,
    assistantCareerSubjects: (career: string): string => `/admin/asistente/uso/carreras/${codeSegment(career)}/materias`,
    assistantCareerDocuments: (career: string): string => `/admin/asistente/uso/carreras/${codeSegment(career)}/documentos`,
    assistantTeacher: (teacher: string): string => `/admin/asistente/uso/docentes/${segment(teacher)}`,
    careers: '/admin/facultades-y-carreras/carreras',
    careerCurriculum: (career: string): string => `/admin/facultades-y-carreras/carreras/${codeSegment(career)}/malla`,
    careerSchedule: (career: string): string => `/admin/facultades-y-carreras/carreras/${codeSegment(career)}/materias-asignaciones`,
    careerTeachers: (career: string): string => `/admin/facultades-y-carreras/carreras/${codeSegment(career)}/docentes`,
    careerProject: (career: string): string => `/admin/facultades-y-carreras/carreras/${codeSegment(career)}/proyecto-carrera`,
    careerDocuments: (career: string): string => `/admin/facultades-y-carreras/carreras/${codeSegment(career)}/documentos-apoyo`,
    careerData: (career: string): string => `/admin/facultades-y-carreras/carreras/${codeSegment(career)}/datos`,
  },
  coordination: {
    root: '/coordinacion',
    home: '/coordinacion/inicio',
    notifications: '/coordinacion/notificaciones',
    settings: '/coordinacion/configuracion',

    reviews: '/coordinacion/revision/cola',
    review: (revision: string): string => `/coordinacion/revision/cola/${segment(revision)}`,
    tracking: '/coordinacion/revision/seguimiento',
    periodHistory: '/coordinacion/revision/historial',
    academic: '/coordinacion/estructura-academica',
    curriculum: '/coordinacion/malla',
    scheduledSubjects: '/coordinacion/materias-asignaciones',
    careerProject: '/coordinacion/proyecto-carrera/banco-de-opciones',
    supportDocuments: '/coordinacion/proyecto-carrera/documentos-apoyo',
    teachers: '/coordinacion/docentes',
    documents: (revision: string): string =>
      `/coordinacion/revision/cola/${segment(revision)}/documentos`,
  },
  teacher: {
    root: '/docente',
    home: '/docente/inicio',
    notifications: '/docente/notificaciones',
    settings: '/docente/configuracion',
    syllabi: '/docente/mis-silabos',
    syllabus: (syllabus: string): string => `/docente/mis-silabos/${segment(syllabus)}`,
    history: '/docente/historial',
    historyCareer: (career: string): string => `/docente/historial/${codeSegment(career)}`,
    documents: (revision: string): string =>
      `/docente/revisiones/${segment(revision)}/documentos`,
  },
  library: {
    root: '/biblioteca',
    home: '/biblioteca/inicio',
    notifications: '/biblioteca/notificaciones',
    settings: '/biblioteca/configuracion',
    reviews: '/biblioteca/revision/cola',
    history: '/biblioteca/revision/historial',
    review: (revision: string): string => `/biblioteca/revision/cola/${segment(revision)}`,
  },
} as const;

export type RoleArea = 'admin' | 'coordination' | 'teacher' | 'library';

type AreaPaths = {
  root: string;
  notifications: string;
  settings: string;
};

const roleAreas: Record<RoleCode, RoleArea> = {
  administrador: 'admin',
  coordinador: 'coordination',
  docente: 'teacher',
  bibliotecario: 'library',
};

const areaPaths: Record<RoleArea, AreaPaths> = {
  admin: paths.admin,
  coordination: paths.coordination,
  teacher: paths.teacher,
  library: paths.library,
};

const areaHomes: Record<RoleArea, string> = {
  admin: paths.admin.convocations,
  coordination: paths.coordination.reviews,
  teacher: paths.teacher.syllabi,
  library: paths.library.reviews,
};

const areaDocuments: Record<RoleArea, (revision: string) => string> = {
  admin: () => paths.admin.convocations,
  coordination: paths.coordination.documents,
  teacher: paths.teacher.documents,
  library: paths.library.review,
};

export const reviewAreaPaths = () => paths.coordination;

export const rolePrefix = (role: RoleCode): RoleArea | null =>
  Object.hasOwn(roleAreas, role) ? roleAreas[role] : null;

const areaOf = (role: RoleCode): AreaPaths | null => {
  const area = rolePrefix(role);
  return area ? areaPaths[area] : null;
};

export const roleHome = (role: RoleCode | undefined): string => {
  if (!role) return paths.root;
  const area = rolePrefix(role);
  return area ? areaHomes[area] : paths.roleSelection;
};

export const roleEntry = (role: RoleCode | undefined): string => {
  if (!role) return paths.roleSelection;
  return roleHome(role);
};

export const roleSetting = (role: RoleCode): string =>
  areaOf(role)?.settings ?? paths.roleSelection;

export const roleNotifications = (role: RoleCode): string =>
  areaOf(role)?.notifications ?? paths.roleSelection;

export const roleDocuments = (role: RoleCode, revision: string): string => {
  const area = rolePrefix(role);
  return area ? areaDocuments[area](revision) : paths.roleSelection;
};

/** Configuración › Notificaciones (avisos por correo): Coordinación, Docente y Biblioteca. */
export const areaHasEmailNotices = (area: RoleArea): boolean => area !== 'admin';

export const areaForPath = (path: string): RoleArea | null =>
  (Object.keys(areaPaths) as RoleArea[]).find((area) => path.startsWith(`${areaPaths[area].root}/`)) ?? null;

export type RouteDefinition = {
  name: string;
  path: string;
  component?: string;
  states?: readonly string[];
  breadcrumb?: string;
  shortcut?: 'panel' | 'notifications' | 'settings' | 'documents';
  roles?: readonly RoleCode[];
  guest?: boolean;
  requiresAuth?: boolean;
  layout?: 'syllabus-editor';
};

const authenticated = { requiresAuth: true } as const;
const admin = { ...authenticated, roles: ['administrador'] as const };
const coordinator = { ...authenticated, roles: ['coordinador'] as const };
const teacher = { ...authenticated, roles: ['docente'] as const };
const librarian = { ...authenticated, roles: ['bibliotecario'] as const };

export const routeRegistry: readonly RouteDefinition[] = [
  { name: 'login', path: paths.login, component: 'LoginPage', guest: true },
  { name: 'password-recovery', path: paths.passwordRecovery, component: 'PasswordRecoveryPage', guest: true },
  { name: 'password-reset', path: paths.passwordReset, component: 'ResetPasswordPage' },
  { name: 'public-syllabi', path: paths.publicSyllabi, component: 'PublicSyllabiPage' },
  { name: 'signature-verification', path: '/verificar/firma/:code', component: 'SignatureVerificationPage' },
  { name: 'pdf-viewer', path: '/visor-pdf', component: 'PdfViewerPage', ...authenticated },
  { name: 'email-verification-required', path: paths.emailVerificationRequired, component: 'VerifyEmailPage', ...authenticated },
  { name: 'role-selection', path: paths.roleSelection, component: 'WorkspacePage', ...authenticated },
  { name: 'dashboard', path: paths.dashboard, component: 'WorkspacePage', shortcut: 'panel', ...authenticated },
  { name: 'notifications', path: paths.notifications, component: 'NotificationsPage', shortcut: 'notifications', ...authenticated },
  { name: 'settings', path: paths.configuration.settings, component: 'SettingsPage', shortcut: 'settings', ...authenticated },
  { name: 'documents', path: '/revisiones/:revision/documentos', component: 'DocumentsPage', shortcut: 'documents', ...authenticated },

  { name: 'admin-home', path: paths.admin.home, component: 'HomePage', breadcrumb: 'Inicio', ...admin },
  { name: 'admin-users', path: paths.admin.users, component: 'AdminUsersPage', breadcrumb: 'Usuarios y roles', ...admin },
  { name: 'admin-faculties', path: paths.admin.faculties, component: 'AcademicGovernancePage', breadcrumb: 'Facultades', ...admin },
  { name: 'admin-careers', path: paths.admin.careers, component: 'AcademicGovernancePage', breadcrumb: 'Carreras', ...admin },
  { name: 'admin-convocations', path: paths.admin.convocations, component: 'AdminProcessesPage', breadcrumb: 'Periodos académicos', ...admin },
  { name: 'admin-template', path: paths.admin.template, component: 'AdminTemplatePage', states: ['indice', 'lectura', 'edicion'], breadcrumb: 'Plantilla', ...admin },
  { name: 'admin-template-section', path: '/admin/plantilla-silabo/:section', component: 'AdminTemplatePage', states: ['lectura', 'edicion'], breadcrumb: 'Plantilla', ...admin },
  { name: 'admin-support-documents', path: paths.admin.supportDocuments, component: 'AdminSupportDocumentsPage', breadcrumb: 'Documentos de apoyo', ...admin },
  { name: 'admin-email-notices', path: paths.admin.emailNotices, component: 'AdminEmailNoticesPage', breadcrumb: 'Avisos por correo', ...admin },
  { name: 'admin-settings', path: paths.admin.settings, component: 'SettingsPage', breadcrumb: 'Configuración', ...admin },
  { name: 'admin-notifications', path: paths.admin.notifications, component: 'NotificationsPage', shortcut: 'notifications', ...admin },
  { name: 'admin-assistant-spending', path: paths.admin.assistantSpending, component: 'AssistantSpendingPage', breadcrumb: 'Gasto del asistente', ...admin },
  { name: 'admin-assistant-usage', path: paths.admin.assistantUsage, component: 'AssistantUsagePage', breadcrumb: 'Uso por carrera', ...admin },
  { name: 'admin-assistant-settings', path: paths.admin.assistantSettings, component: 'AssistantSettingsPage', breadcrumb: 'Configuración del asistente', ...admin },
  { name: 'admin-assistant-career', path: '/admin/asistente/uso/carreras/:career', component: 'AssistantCareerPage', breadcrumb: 'Uso de la carrera', ...admin },
  { name: 'admin-assistant-career-teachers', path: '/admin/asistente/uso/carreras/:career/docentes', component: 'AssistantCareerPage', breadcrumb: 'Docentes', ...admin },
  { name: 'admin-assistant-career-subjects', path: '/admin/asistente/uso/carreras/:career/materias', component: 'AssistantCareerPage', breadcrumb: 'Materias', ...admin },
  { name: 'admin-assistant-career-documents', path: '/admin/asistente/uso/carreras/:career/documentos', component: 'AssistantCareerPage', breadcrumb: 'Documentos', ...admin },
  { name: 'admin-assistant-teacher', path: '/admin/asistente/uso/docentes/:teacher', component: 'AssistantTeacherPage', breadcrumb: 'Conversaciones', ...admin },
  { name: 'admin-career-curriculum', path: '/admin/facultades-y-carreras/carreras/:career/malla', component: 'CoordinationAcademicStructurePage', states: ['curriculum'], breadcrumb: 'Malla de la carrera', ...admin },
  { name: 'admin-career-schedule', path: '/admin/facultades-y-carreras/carreras/:career/materias-asignaciones', component: 'CoordinationAcademicStructurePage', states: ['schedule'], breadcrumb: 'Paralelos de la carrera', ...admin },
  { name: 'admin-career-teachers', path: '/admin/facultades-y-carreras/carreras/:career/docentes', component: 'CoordinationAcademicStructurePage', states: ['teachers'], breadcrumb: 'Docentes de la carrera', ...admin },
  { name: 'admin-career-project', path: '/admin/facultades-y-carreras/carreras/:career/proyecto-carrera', component: 'CoordinationCareerProjectPage', breadcrumb: 'Banco de opciones de la carrera', ...admin },
  { name: 'admin-career-documents', path: '/admin/facultades-y-carreras/carreras/:career/documentos-apoyo', component: 'CoordinationSupportDocumentsPage', breadcrumb: 'Documentos de la carrera', ...admin },
  { name: 'admin-career-data', path: '/admin/facultades-y-carreras/carreras/:career/datos', component: 'CareerDataPage', breadcrumb: 'Datos de la carrera', ...admin },

  { name: 'coordination-home', path: paths.coordination.home, component: 'HomePage', breadcrumb: 'Inicio', ...coordinator },
  { name: 'coordination-notifications', path: paths.coordination.notifications, component: 'NotificationsPage', shortcut: 'notifications', ...coordinator },
  { name: 'coordination-settings', path: paths.coordination.settings, component: 'SettingsPage', breadcrumb: 'Configuración', ...coordinator },

  { name: 'coordination-reviews', path: paths.coordination.reviews, component: 'CoordinationReviewsPage', breadcrumb: 'Cola de revisión', ...coordinator },
  { name: 'coordination-tracking', path: paths.coordination.tracking, component: 'CoordinationTrackingPage', breadcrumb: 'Seguimiento', ...coordinator },
  { name: 'coordination-review', path: '/coordinacion/revision/cola/:revision', component: 'CoordinationReviewDetailPage', breadcrumb: 'Detalle de revisión', ...coordinator },
  { name: 'coordination-curriculum', path: paths.coordination.curriculum, component: 'CoordinationAcademicStructurePage', states: ['curriculum'], breadcrumb: 'Malla', ...coordinator },
  { name: 'coordination-career-project', path: paths.coordination.careerProject, component: 'CoordinationCareerProjectPage', breadcrumb: 'Banco de opciones', ...coordinator },
  { name: 'coordination-support-documents', path: paths.coordination.supportDocuments, component: 'CoordinationSupportDocumentsPage', breadcrumb: 'Documentos de apoyo', ...coordinator },
  { name: 'coordination-scheduled-subjects', path: paths.coordination.scheduledSubjects, component: 'CoordinationAcademicStructurePage', states: ['schedule'], breadcrumb: 'Materias y asignaciones', ...coordinator },
  { name: 'coordination-teachers', path: paths.coordination.teachers, component: 'CoordinationAcademicStructurePage', states: ['teachers'], breadcrumb: 'Docentes', ...coordinator },
  { name: 'coordination-documents', path: '/coordinacion/revision/cola/:revision/documentos', component: 'DocumentsPage', shortcut: 'documents', ...coordinator },

  { name: 'teacher-home', path: paths.teacher.home, component: 'HomePage', breadcrumb: 'Inicio', ...teacher },
  { name: 'teacher-notifications', path: paths.teacher.notifications, component: 'NotificationsPage', shortcut: 'notifications', ...teacher },
  { name: 'teacher-settings', path: paths.teacher.settings, component: 'SettingsPage', breadcrumb: 'Configuración', ...teacher },
  { name: 'teacher-syllabi', path: paths.teacher.syllabi, component: 'TeacherSyllabiPage', breadcrumb: 'Mis sílabos', ...teacher },
  { name: 'teacher-history', path: paths.teacher.history, component: 'TeacherHistoryPage', breadcrumb: 'Historial', ...teacher },
  { name: 'teacher-history-career', path: '/docente/historial/:career', component: 'TeacherHistoryCareerPage', breadcrumb: 'Historial', ...teacher },
  { name: 'teacher-syllabus', path: '/docente/mis-silabos/:syllabus', component: 'TeacherSyllabusDetailPage', states: ['resumen', 'edicion', 'ia', 'envio'], breadcrumb: 'Mis sílabos', ...teacher },
  { name: 'teacher-documents', path: '/docente/revisiones/:revision/documentos', component: 'DocumentsPage', shortcut: 'documents', ...teacher },

  { name: 'library-home', path: paths.library.home, component: 'HomePage', breadcrumb: 'Inicio', ...librarian },
  { name: 'library-notifications', path: paths.library.notifications, component: 'NotificationsPage', shortcut: 'notifications', ...librarian },
  { name: 'library-settings', path: paths.library.settings, component: 'SettingsPage', breadcrumb: 'Configuración', ...librarian },
  { name: 'library-reviews', path: paths.library.reviews, component: 'LibraryReviewsPage', breadcrumb: 'Revisiones de biblioteca', ...librarian },
  { name: 'library-history', path: paths.library.history, component: 'LibraryHistoryPage', breadcrumb: 'Historial', ...librarian },
  { name: 'library-review', path: '/biblioteca/revision/cola/:revision', component: 'LibraryReviewDetailPage', breadcrumb: 'Revisión de bibliografía', ...librarian },


];
