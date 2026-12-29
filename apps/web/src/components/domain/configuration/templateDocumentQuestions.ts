import { useQuery } from "@tanstack/react-query"
import { getTemplateForm, type TemplateField } from "@/api/template"

export const NO_QUESTIONS: readonly string[] = []

export const documentQuestionsKey = (templateId: string) => ["template", "document-questions", templateId] as const

export function useDocumentQuestions(templateId: string, enabled: boolean): readonly string[] {
  const { data } = useQuery({
    queryKey: documentQuestionsKey(templateId),
    enabled,
    queryFn: async () => (await getTemplateForm(templateId)).preguntas_en_documento ?? [],
    staleTime: 0,
    refetchOnWindowFocus: false,
    retry: false,
  })
  return data ?? NO_QUESTIONS
}

export const countInDocument = (fields: TemplateField[], questions: readonly string[]): number => fields.filter(({ key }) => questions.includes(key)).length
