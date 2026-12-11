import { getSession } from "@/api/session"
import { createTemplate, getTemplate } from "@/api/template"

export const templateKeys = {
  all: ["template"] as const,
  current: () => ["template", "current"] as const,
}

export const adminTemplateQuery = () => ({
  queryKey: templateKeys.current(),
  queryFn: async () => {
    const session = await getSession()
    if (session.active_role?.code !== "administrador") return null
    const payload = await getTemplate()
    if (payload.template !== null) return payload
    await createTemplate()

    return getTemplate()
  },
})
