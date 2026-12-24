import { getCoordinationSupportDocuments, getSupportDocumentTypes, getTeacherSupportDocuments } from "@/api/support-documents"

export const supportDocumentKeys = {
  all: ["support-documents"] as const,
  teacher: () => ["support-documents", "teacher"] as const,
  coordination: (careerId: string | null = null) => ["support-documents", "coordination", ...(careerId ? [careerId] : [])] as const,
  types: () => ["support-documents", "types"] as const,
}

export const teacherSupportDocumentsQuery = () => ({ queryKey: supportDocumentKeys.teacher(), queryFn: getTeacherSupportDocuments })

export const coordinationSupportDocumentsQuery = (careerId: string | null = null, activeCareer: string | null = null) => ({ queryKey: supportDocumentKeys.coordination(careerId ?? activeCareer), queryFn: () => getCoordinationSupportDocuments(careerId) })

export const supportDocumentTypesQuery = () => ({ queryKey: supportDocumentKeys.types(), queryFn: getSupportDocumentTypes })
