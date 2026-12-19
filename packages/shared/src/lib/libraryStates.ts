export type LibraryReviewState = 'pendiente' | 'atendido' | 'firmado';

export type LibraryReviewOutcome = 'firmado' | 'devuelto' | 'reemplazado';

type Tone = 'neutral' | 'info' | 'warning' | 'danger' | 'success';

export const LIBRARY_STATE_LABELS: Record<LibraryReviewState, string> = { pendiente: 'Pendiente', atendido: 'Revisado', firmado: 'Aprobado' };

/** Estados que se eligen en la lista de Biblioteca: lo que puede revisar y lo que ya firmó. «Revisado» queda solo para un envío viejo abierto por su enlace. */
export const LIBRARY_LIST_STATES: LibraryReviewState[] = ['pendiente', 'firmado'];

const TONES: Record<LibraryReviewState, Tone> = { pendiente: 'warning', atendido: 'info', firmado: 'success' };

export const libraryReviewState = (value: string): LibraryReviewState =>
  Object.hasOwn(LIBRARY_STATE_LABELS, value) ? (value as LibraryReviewState) : 'atendido';

export const libraryStateLabel = (value: string): string => LIBRARY_STATE_LABELS[libraryReviewState(value)];

export const libraryStateTone = (value: string): Tone => TONES[libraryReviewState(value)];

export const LIBRARY_HIDDEN_SYLLABUS_STATES = ['borrador', 'sin_iniciar'];

export const libraryListed = (syllabusState: string): boolean => !LIBRARY_HIDDEN_SYLLABUS_STATES.includes(syllabusState);

export type LibraryNoteFacts = { state: string; syllabusState: string; verified: boolean; newer: boolean };

export const libraryNote = ({ state, syllabusState, verified, newer }: LibraryNoteFacts): string | null => {
  if (state !== 'atendido' || !libraryListed(syllabusState)) return null;
  return verified && !newer && syllabusState === 'en_revision' ? 'Falta la firma del docente' : 'Devuelto al docente';
};
