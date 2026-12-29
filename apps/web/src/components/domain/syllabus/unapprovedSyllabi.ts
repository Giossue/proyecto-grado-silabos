import { api } from "@/api/client"

type ProcessImpact = { syllabi: Record<string, number>; total: number }

export const countUnapprovedSyllabi = async (processId: string): Promise<number> => {
  const { syllabi, total } = await api<ProcessImpact>(`/admin/processes/${processId}/impact`)
  return total - (syllabi.aprobado ?? 0)
}
