import { getCoordinationSupportDocuments, getTeacherSupportDocuments } from "@/api/support-documents"

export const supportDocumentKeys = {
  all: ["support-documents"] as const,
  teacher: () => ["support-documents", "teacher"] as const,
  coordination: (careerId: string | null = null) => ["support-documents", "coordination", ...(careerId ? [careerId] : [])] as const,
}

export const teacherSupportDocumentsQuery = () => ({ queryKey: supportDocumentKeys.teacher(), queryFn: getTeacherSupportDocuments })

export const coordinationSupportDocumentsQuery = (careerId: string | null = null) => ({ queryKey: supportDocumentKeys.coordination(careerId), queryFn: () => getCoordinationSupportDocuments(careerId) })
