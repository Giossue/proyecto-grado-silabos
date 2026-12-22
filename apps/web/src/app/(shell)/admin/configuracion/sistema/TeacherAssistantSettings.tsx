"use client"

import { useState } from "react"
import { DEFAULT_INSTRUCTIONS, INSTRUCTION_PARTS } from "@silabos/shared/lib/assistantInstructions"
import { ASSISTANT_PROVIDER_NAMES, assistantModelFrom, type AssistantProvider } from "@silabos/shared/lib/assistantProviders"
import { FormModal } from "@/components/domain/FormModal"
import { AssistantFlow } from "@/components/domain/settings/AssistantFlow"
import type { FlowNodeContent, FlowNodeId, SettingsNode } from "@/components/domain/settings/assistantFlowLayout"
import { useShownWhileClosing } from "@/lib/dialogExit"
import { AssistantNodeForm, type TeacherAssistantForm } from "./AssistantNodeForm"

const TITLES: Record<SettingsNode, string> = {
  asistente: "Asistente del docente",
  modelo: "Modelo de IA",
  instrucciones: "Instrucciones del asistente",
  internet: "Páginas confiables",
}

const counted = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`

const contentOf = ({ enabled, provider, model, trusted_sites, instructions }: TeacherAssistantForm): Record<FlowNodeId, FlowNodeContent> => {
  const changed = INSTRUCTION_PARTS.filter(({ clave }) => instructions[clave] !== DEFAULT_INSTRUCTIONS[clave]).length
  const offline = provider === "gemini" || trusted_sites.length === 0

  return {
    pregunta: { title: "Pregunta", detail: "Del docente" },
    asistente: { title: "Asistente", detail: enabled ? "Activado" : "Apagado", muted: !enabled },
    respuesta: { title: "Respuesta", detail: "Al docente" },
    modelo: { title: "Modelo de IA", detail: `${ASSISTANT_PROVIDER_NAMES[provider]} ${assistantModelFrom(provider, model).name}` },
    instrucciones: { title: "Instrucciones", detail: changed === 0 ? "Originales" : counted(changed, "parte cambiada", "partes cambiadas") },
    fuentes: { title: "Fuentes", detail: "Lo que consulta" },
    silabo: { title: "Sílabo", detail: "Lo ya escrito" },
    malla: { title: "Malla", detail: "Ciclos y requisitos" },
    documentos: { title: "Documentos", detail: "De la carrera" },
    internet: { title: "Internet", detail: provider === "gemini" ? "No con Gemini" : trusted_sites.length === 0 ? "Sin páginas" : counted(trusted_sites.length, "página", "páginas"), muted: offline },
  }
}

export function TeacherAssistantSettings({ value, providersReady }: { value: TeacherAssistantForm; providersReady: readonly AssistantProvider[] }) {
  const [open, setOpen] = useState<SettingsNode | null>(null)
  const node = useShownWhileClosing(open) ?? "asistente"

  return (
    <>
      <AssistantFlow enabled={value.enabled} content={contentOf(value)} onOpen={setOpen} />
      <FormModal
        open={open !== null}
        onOpenChange={(next) => {
          if (!next) setOpen(null)
        }}
        triggerLabel={TITLES[node]}
        title={TITLES[node]}
        showTrigger={false}
        wide={node === "instrucciones"}
      >
        {({ close }) => <AssistantNodeForm key={node} node={node} saved={value} providersReady={providersReady} close={close} />}
      </FormModal>
    </>
  )
}
