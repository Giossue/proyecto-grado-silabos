/** Los cinco estados que guarda `silabos.estado_silabo`. Lo que se muestra es el estado visible,
 * en `syllabusVisibleStatus.ts`; estas palabras solo quedan como nombre interno. */
const SYLLABUS_STATE_LABELS = {
    sin_iniciar: 'Sin iniciar',
    borrador: 'Borrador',
    en_revision: 'En revisión',
    correccion_solicitada: 'Corrección solicitada',
    aprobado: 'Aprobado',
} as const;

export type SyllabusState = keyof typeof SYLLABUS_STATE_LABELS;
/** Los cinco estados guardados en `silabos.estado_silabo`. */
export const SYLLABUS_STATES = Object.keys(SYLLABUS_STATE_LABELS) as SyllabusState[];
export const COPYABLE_STATES: readonly string[] = ['sin_iniciar', 'borrador', 'correccion_solicitada'];
