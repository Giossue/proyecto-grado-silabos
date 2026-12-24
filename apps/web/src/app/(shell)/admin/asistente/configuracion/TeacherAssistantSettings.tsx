"use client"

import { BookOpen, Bot, Brain, FileText, FileUp, Globe, IdCard, Library, ListChecks, ListTree, MessageCircleQuestionMark, MessageSquareText, MessagesSquare, Network, NotebookText, ScanText, Table2, TextQuote } from "lucide-react"
import { useState } from "react"
import { DEFAULT_INSTRUCTIONS, DOCUMENT_PARTS, INSTRUCTION_PARTS, type AssistantInstructions, type InstructionPart } from "@silabos/shared/lib/assistantInstructions"
import { ASSISTANT_PROVIDER_NAMES, assistantModelFrom, DEEPSEEK_READER, type AssistantProvider } from "@silabos/shared/lib/assistantProviders"
import { FormModal } from "@/components/domain/FormModal"
import { AssistantFlow } from "@/components/domain/settings/AssistantFlow"
import type { FlowSlot, FlowStep } from "@/components/domain/settings/assistantFlowLayout"
import { useShownWhileClosing } from "@/lib/dialogExit"
import { counted } from "@/lib/numberDisplay"
import { AssistantNodeForm, type SettingsNode, type TeacherAssistantForm } from "./AssistantNodeForm"

export type AssistantFlowName = "chat" | "documentos"

const TITLES: Record<SettingsNode, string> = {
  asistente: "Asistente del docente",
  modelo: "Modelo de IA",
  instrucciones: "Instrucciones del asistente",
  internet: "Páginas confiables",
  lectura: "Instrucciones del lector",
}

type Open = (node: SettingsNode) => void

function changesIn(parts: ReadonlyArray<{ clave: InstructionPart }>, instructions: AssistantInstructions): string {
  const changed = parts.filter(({ clave }) => instructions[clave] !== DEFAULT_INSTRUCTIONS[clave]).length
  return changed === 0 ? "Originales" : counted(changed, "parte cambiada", "partes cambiadas")
}

const modelName = (provider: AssistantProvider, model: string): string => `${ASSISTANT_PROVIDER_NAMES[provider]} ${assistantModelFrom(provider, model).name}`

const chatSteps = ({ enabled, provider, model, trusted_sites, instructions }: TeacherAssistantForm, open: Open): Record<FlowSlot, FlowStep> => ({
  entrada: { id: "pregunta", icon: MessageCircleQuestionMark, title: "Pregunta", detail: "Del docente" },
  agente: { id: "asistente", icon: Bot, title: "Asistente", detail: enabled ? "Activado" : "Apagado", muted: !enabled, onOpen: () => open("asistente") },
  salida: { id: "respuesta", icon: MessageSquareText, title: "Respuesta", detail: "Al docente" },
  modelo: { id: "modelo", icon: Brain, title: "Modelo de IA", detail: modelName(provider, model), onOpen: () => open("modelo") },
  centro: { id: "fuentes", icon: Library, title: "Fuentes", detail: "Información disponible" },
  instrucciones: { id: "instrucciones", icon: ListChecks, title: "Instrucciones", detail: changesIn(INSTRUCTION_PARTS, instructions), onOpen: () => open("instrucciones") },
  primera: { id: "silabo", icon: FileText, title: "Sílabo", detail: "Campos y revisiones" },
  segunda: { id: "malla", icon: Network, title: "Malla", detail: "Ciclos y requisitos" },
  tercera: { id: "documentos", icon: BookOpen, title: "Documentos", detail: "De apoyo" },
  cuarta: {
    id: "internet",
    icon: Globe,
    title: "Internet",
    detail: provider === "gemini" ? "No con Gemini" : trusted_sites.length === 0 ? "Sin páginas" : counted(trusted_sites.length, "página", "páginas"),
    muted: provider === "gemini" || trusted_sites.length === 0,
    onOpen: () => open("internet"),
  },
})

const documentSteps = ({ provider, model, instructions }: TeacherAssistantForm, ready: boolean, open: Open): Record<FlowSlot, FlowStep> => {
  const tables = instructions.ficha_tablas.trim() !== ""
  return {
    entrada: { id: "pdf", icon: FileUp, title: "PDF", detail: "De apoyo" },
    agente: { id: "lector", icon: ScanText, title: "Lector", detail: ready ? "Al subir el archivo" : "Sin clave", muted: !ready },
    salida: { id: "chat", icon: MessagesSquare, title: "Chat", detail: "Del docente" },
    modelo: { id: "modelo-lector", icon: Brain, title: "Modelo de IA", detail: modelName(provider, provider === "deepseek" ? DEEPSEEK_READER : model) },
    centro: { id: "ficha", icon: IdCard, title: "Ficha", detail: "Contenido extraído" },
    instrucciones: { id: "lectura", icon: ListChecks, title: "Instrucciones", detail: changesIn(DOCUMENT_PARTS, instructions), onOpen: () => open("lectura") },
    primera: { id: "resumen", icon: TextQuote, title: "Resumen", detail: "Tema y propósito" },
    segunda: { id: "datos", icon: NotebookText, title: "Datos", detail: "Página de origen" },
    tercera: { id: "tablas", icon: Table2, title: "Tablas", detail: tables ? "Completas" : "Omitidas", muted: !tables },
    cuarta: { id: "secciones", icon: ListTree, title: "Secciones", detail: "Títulos y páginas" },
  }
}

type TeacherAssistantSettingsProps = { flow: AssistantFlowName; value: TeacherAssistantForm; providersReady: readonly AssistantProvider[] }

export function TeacherAssistantSettings({ flow, value, providersReady }: TeacherAssistantSettingsProps) {
  const [open, setOpen] = useState<SettingsNode | null>(null)
  const node = useShownWhileClosing(open) ?? "asistente"
  const ready = providersReady.includes(value.provider)

  return (
    <>
      {flow === "chat" ? (
        <AssistantFlow key="chat" id="asistente-docente" label="Cómo trabaja el asistente" active={value.enabled} steps={chatSteps(value, setOpen)} />
      ) : (
        <AssistantFlow key="documentos" id="lector-documentos" label="Flujo de lectura de documentos" active={ready} steps={documentSteps(value, ready, setOpen)} />
      )}
      <FormModal
        open={open !== null}
        onOpenChange={(next) => {
          if (!next) setOpen(null)
        }}
        triggerLabel={TITLES[node]}
        title={TITLES[node]}
        showTrigger={false}
        wide={node === "instrucciones" || node === "lectura"}
      >
        {({ close }) => <AssistantNodeForm key={node} node={node} saved={value} providersReady={providersReady} close={close} />}
      </FormModal>
    </>
  )
}
