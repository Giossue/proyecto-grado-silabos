import type { CorrectionComment } from "@silabos/shared/lib/correctionComments"

export type TeacherComment = CorrectionComment & { index: number; changed: boolean }
