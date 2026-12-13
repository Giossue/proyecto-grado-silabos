import type { DocumentField } from "@/types/configuration"

export type PreviewSection = {
  id: string
  title: string
  orientation?: "portrait" | "landscape"
  fields: Array<Pick<DocumentField, "label" | "value" | "document"> & { quien_llena?: DocumentField["quien_llena"] } & { id: string; key?: string }>
}
