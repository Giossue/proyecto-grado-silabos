"use client"

import { useQuery } from "@tanstack/react-query"
import { getTemplateExampleCases } from "@/api/template"
import { ChoiceGroup } from "@/components/domain/ChoiceGroup"
import { templateCasesKey } from "@/components/domain/configuration/TemplateDocumentPdf"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { errorMessage } from "@/lib/queryClient"

type TemplateExampleControlsProps = {
  templateId: string
  example: boolean
  cases: Record<string, string>
  onExampleChange: (example: boolean) => void
  onCasesChange: (cases: Record<string, string>) => void
}

const MODES = [
  { value: "vacio", label: "Sin datos" },
  { value: "ejemplo", label: "Con ejemplo" },
]

export function TemplateExampleControls({ templateId, example, cases, onExampleChange, onCasesChange }: TemplateExampleControlsProps) {
  const choices = useQuery({
    queryKey: templateCasesKey(templateId),
    queryFn: () => getTemplateExampleCases(templateId),
    enabled: example,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    retry: false,
  })
  const found = choices.data?.casos ?? []

  return (
    <div className="flex flex-col gap-3" data-template-example-controls>
      <Tabs value={example ? "ejemplo" : "vacio"} onValueChange={(value) => onExampleChange(value === "ejemplo")}>
        <TabsList className="justify-start" aria-label="Datos del documento">
          {MODES.map(({ value, label }) => (
            <TabsTrigger key={value} value={value} aria-controls={undefined} className="flex-none px-3">
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {!example ? null : choices.isError ? (
        <Alert variant="destructive">
          <AlertDescription>{errorMessage(choices.error, "No se pudieron cargar los casos")}</AlertDescription>
        </Alert>
      ) : choices.data === undefined ? (
        <Skeleton className="h-14 w-full" data-skeleton="template-example-cases" />
      ) : found.length === 0 ? null : (
        <div role="group" aria-label="Casos de prueba" className="flex flex-col gap-3 rounded-md bg-muted/60 px-4 py-3 text-sm" data-template-example-cases>
          {found.map((item) => {
            const chosen = item.opciones.some(({ valor }) => valor === cases[item.clave]) ? cases[item.clave] : item.por_omision
            return (
              <div key={item.clave} className="flex flex-wrap items-center gap-x-4 gap-y-2" data-template-example-case={item.clave}>
                <span>
                  <span className="text-muted-foreground">Caso de prueba: </span>
                  {item.nombre}
                </span>
                <ChoiceGroup
                  label={`Caso de «${item.nombre}»`}
                  value={chosen}
                  options={item.opciones.map(({ valor, etiqueta }) => ({ value: valor, label: etiqueta }))}
                  onValueChange={(value) => onCasesChange({ ...cases, [item.clave]: value })}
                />
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
