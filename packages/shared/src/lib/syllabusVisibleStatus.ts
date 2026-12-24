import type { StatusTone } from './statusTone';

/**
 * El estado que ve cualquier rol: dice dónde está el sílabo y a quién le toca.
 * Lo calcula la base de datos (`visibleStatusSql` en la API); aquí solo se nombra y se pinta.
 */
export type SyllabusVisibleStatus =
  | 'sin_iniciar'
  | 'borrador'
  | 'en_coordinacion'
  | 'en_biblioteca'
  | 'pendiente_firma_docente'
  | 'correccion_coordinacion'
  | 'correccion_biblioteca'
  | 'aprobado'
  /** Compatibilidad: el estado dice «en revisión» pero su revisión no permite decir la etapa. */
  | 'en_revision'
  /** Compatibilidad: hay corrección pedida pero no consta quién la pidió. */
  | 'correccion_solicitada';

/** Quién tiene que actuar. Null cuando el sílabo no espera a nadie. */
export type SyllabusResponsible = 'docente' | 'coordinacion' | 'biblioteca' | null;

/** `hint` es la explicación de la «i» del chip: dónde está el sílabo y qué falta, en una o dos frases. */
type Entry = { label: string; tone: StatusTone; responsible: SyllabusResponsible; hint: string };

const ENTRIES: Record<SyllabusVisibleStatus, Entry> = {
  sin_iniciar: {
    label: 'Sin iniciar',
    tone: 'neutral',
    responsible: 'docente',
    hint: 'El docente aún no inicia la elaboración. El contenido será visible cuando lo envíe.',
  },
  borrador: {
    label: 'Borrador',
    tone: 'neutral',
    responsible: 'docente',
    hint: 'El docente lo está elaborando. El contenido será visible cuando lo envíe.',
  },
  en_coordinacion: {
    label: 'En coordinación',
    tone: 'info',
    responsible: 'coordinacion',
    hint: 'Enviado por el docente. Lo revisa la Coordinación de la carrera; con su firma pasa a Biblioteca.',
  },
  en_biblioteca: {
    label: 'En biblioteca',
    tone: 'info',
    responsible: 'biblioteca',
    hint: 'Aprobado y firmado por Coordinación. Biblioteca revisa la bibliografía y la firma.',
  },
  pendiente_firma_docente: {
    label: 'Pendiente de firma docente',
    tone: 'warning',
    responsible: 'docente',
    hint: 'Coordinación y Biblioteca ya firmaron. Queda pendiente la firma del docente para su aprobación.',
  },
  correccion_coordinacion: {
    label: 'Corrección solicitada por Coordinación',
    tone: 'danger',
    responsible: 'docente',
    hint: 'Coordinación solicitó correcciones. El docente las atiende y vuelve a enviar el sílabo.',
  },
  correccion_biblioteca: {
    label: 'Corrección solicitada por Biblioteca',
    tone: 'danger',
    responsible: 'docente',
    hint: 'Biblioteca solicitó correcciones en la bibliografía. Al reenviarlo, el sílabo vuelve a empezar en Coordinación.',
  },
  aprobado: {
    label: 'Aprobado',
    tone: 'success',
    responsible: null,
    hint: 'Revisado y firmado por Coordinación, Biblioteca y el docente. Queda como documento final.',
  },
  en_revision: {
    label: 'En revisión',
    tone: 'info',
    responsible: null,
    hint: 'En revisión, sin responsable registrado. Comuníquelo a Administración.',
  },
  correccion_solicitada: {
    label: 'Corrección solicitada',
    tone: 'danger',
    responsible: 'docente',
    hint: 'Correcciones solicitadas, sin responsable registrado. Comuníquelo a Administración.',
  },
};

/** Los ocho del flujo normal, en el orden en que ocurren. Los de compatibilidad no se ofrecen como filtro. */
export const SYLLABUS_VISIBLE_STATUSES: SyllabusVisibleStatus[] = [
  'sin_iniciar',
  'borrador',
  'en_coordinacion',
  'en_biblioteca',
  'pendiente_firma_docente',
  'correccion_coordinacion',
  'correccion_biblioteca',
  'aprobado',
];

export const isSyllabusVisibleStatus = (value: string): value is SyllabusVisibleStatus => Object.hasOwn(ENTRIES, value);

const entryOf = (value: string): Entry | null => (isSyllabusVisibleStatus(value) ? ENTRIES[value] : null);

export const visibleStatusLabel = (value: string): string => entryOf(value)?.label ?? 'Estado no disponible';

export const visibleStatusTone = (value: string): StatusTone => entryOf(value)?.tone ?? 'neutral';

export const visibleStatusResponsible = (value: string): SyllabusResponsible => entryOf(value)?.responsible ?? null;

/** La explicación que acompaña al estado: dice dónde está el sílabo y qué falta. */
export const visibleStatusHint = (value: string): string => entryOf(value)?.hint ?? '';

export const SYLLABUS_VISIBLE_STATUS_OPTIONS = SYLLABUS_VISIBLE_STATUSES.map((value) => ({ value, label: ENTRIES[value].label }));

/** Lo que hizo Biblioteca en una revisión concreta; es historial, no el estado del sílabo. */
export type LibraryRevisionOutcome = 'pendiente' | 'firmado' | 'devuelto' | 'reemplazado';

const OUTCOME_LABELS: Record<LibraryRevisionOutcome, string> = {
  pendiente: 'Pendiente',
  firmado: 'Verificada',
  devuelto: 'Corrección solicitada',
  reemplazado: 'Reemplazada',
};

export const libraryOutcomeLabel = (value: string): string =>
  Object.hasOwn(OUTCOME_LABELS, value) ? OUTCOME_LABELS[value as LibraryRevisionOutcome] : '';

/** Disponibilidad del proceso. No es un estado del sílabo: solo limita lo que se puede hacer. */
export type ProcessAvailability = 'disponible' | 'en_pausa' | 'cerrado' | 'plazo_vencido';

const AVAILABILITY_LABELS: Record<ProcessAvailability, string> = {
  disponible: '',
  en_pausa: 'En pausa',
  cerrado: 'Proceso cerrado',
  plazo_vencido: 'Plazo vencido',
};

const AVAILABILITY_NOTES: Record<ProcessAvailability, string> = {
  disponible: '',
  en_pausa: 'El proceso de sílabos está en pausa. Podrá continuar cuando se reanude.',
  cerrado: 'El proceso de sílabos está cerrado: el sílabo queda solo para consulta.',
  plazo_vencido: 'El plazo para entregar el sílabo ya terminó.',
};

export const availabilityLabel = (value: string): string =>
  Object.hasOwn(AVAILABILITY_LABELS, value) ? AVAILABILITY_LABELS[value as ProcessAvailability] : '';

export const availabilityNote = (value: string): string =>
  Object.hasOwn(AVAILABILITY_NOTES, value) ? AVAILABILITY_NOTES[value as ProcessAvailability] : '';
