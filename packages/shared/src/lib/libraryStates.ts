export type LibraryReviewState = 'pendiente' | 'atendido' | 'firmado';

export type LibraryReviewOutcome = 'firmado' | 'devuelto' | 'reemplazado';

export const LIBRARY_STATE_LABELS: Record<LibraryReviewState, string> = { pendiente: 'Pendiente', atendido: 'Corrección solicitada', firmado: 'Aprobado' };

export const LIBRARY_LIST_STATES: LibraryReviewState[] = ['pendiente', 'firmado'];

export const libraryReviewState = (value: string): LibraryReviewState =>
  Object.hasOwn(LIBRARY_STATE_LABELS, value) ? (value as LibraryReviewState) : 'atendido';

export const LIBRARY_HIDDEN_SYLLABUS_STATES = ['borrador', 'sin_iniciar'];

export const libraryListed = (syllabusState: string): boolean => !LIBRARY_HIDDEN_SYLLABUS_STATES.includes(syllabusState);

