import { getKeptVersion, getSyllabusVersion, getSyllabusVersions, getTeacherHistory, getTeacherSyllabi, getTeacherSyllabus } from "@/api/syllabi"

export type TeacherSyllabiFilters = { q: string; state: string }

export const teacherKeys = {
  all: ["teacher"] as const,
  syllabi: (page: number, filters: TeacherSyllabiFilters) => ["teacher", "syllabi", page, filters] as const,
  syllabus: (syllabusId: string) => ["teacher", "syllabus", syllabusId] as const,
  syllabusPdf: (syllabusId: string, version: number) => ["teacher", "syllabus-pdf", syllabusId, version] as const,
  versions: (syllabusId: string) => ["teacher", "versions", syllabusId] as const,
  version: (syllabusId: string, versionId: string) => ["teacher", "versions", syllabusId, versionId] as const,
  keptVersion: (versionId: string) => ["teacher", "kept-version", versionId] as const,
  history: () => ["teacher", "history"] as const,
}

export const teacherSyllabiQuery = (page: number, filters: TeacherSyllabiFilters) => ({
  queryKey: teacherKeys.syllabi(page, filters),
  queryFn: () => getTeacherSyllabi({ ...filters, page }),
})

export const teacherSyllabusQuery = (syllabusId: string) => ({
  queryKey: teacherKeys.syllabus(syllabusId),
  queryFn: () => getTeacherSyllabus(syllabusId),
})

export const syllabusVersionsQuery = (syllabusId: string) => ({ queryKey: teacherKeys.versions(syllabusId), queryFn: () => getSyllabusVersions(syllabusId) })

export const syllabusVersionQuery = (syllabusId: string, versionId: string) => ({
  queryKey: teacherKeys.version(syllabusId, versionId),
  queryFn: () => getSyllabusVersion(syllabusId, versionId),
})

export const keptVersionQuery = (versionId: string) => ({ queryKey: teacherKeys.keptVersion(versionId), queryFn: () => getKeptVersion(versionId) })

export const teacherHistoryQuery = () => ({ queryKey: teacherKeys.history(), queryFn: getTeacherHistory })
