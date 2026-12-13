export const TEMPLATE_PAGES = ["formulario", "documento", "vista-docente", "formato"] as const

export type TemplatePage = (typeof TEMPLATE_PAGES)[number]
