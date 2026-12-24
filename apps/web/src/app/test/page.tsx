"use client"

import { ChevronDown, ChevronLeft, ChevronRight, Plus, Search, X } from "lucide-react"
import { useState, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

const GROUPS = [
  { title: "1. Identidad Institucional", fields: ["Correquisitos", "Tipo de discapacidad", "Breve descripción", "Formación y experiencia académica"] },
  { title: "2. Descripción de la asignatura", fields: ["Descripción de la asignatura"] },
  { title: "3. Objetivos de la asignatura", fields: ["Objetivo General", "Objetivos específicos"] },
  { title: "5. Habilidades blandas", fields: ["Habilidades blandas de la asignatura"] },
  { title: "7. Metodología", fields: ["7.1 Métodos de enseñanza", "7.2 Técnicas de enseñanza", "7.3 Recursos didácticos"] },
]
const FIELDS = GROUPS.flatMap((group) => group.fields)
const CYCLES = [1, 2, 3, 4, 5, 6, 7, 8]

function useGroup() {
  const [name, setName] = useState("")
  const [options, setOptions] = useState<string[]>(["Trabajo en equipo", "Comunicación asertiva"])
  const [draft, setDraft] = useState("")
  const [places, setPlaces] = useState<string[]>([])
  const [cycles, setCycles] = useState<number[]>(CYCLES)
  const add = () => {
    if (draft.trim() === "") return
    setOptions((current) => [...current, draft.trim()])
    setDraft("")
  }
  const remove = (index: number) => setOptions((current) => current.filter((_, at) => at !== index))
  const togglePlaces = (fields: string[], on: boolean) => setPlaces((current) => (on ? [...new Set([...current, ...fields])] : current.filter((field) => !fields.includes(field))))
  const toggleCycles = (list: number[], on: boolean) => setCycles((current) => (on ? [...new Set([...current, ...list])].sort((a, b) => a - b) : current.filter((cycle) => !list.includes(cycle))))
  const scope = cycles.length === CYCLES.length ? "Todas las materias" : cycles.length === 0 ? "Ninguna materia" : `Ciclos ${cycles.join(", ")}`
  return { name, setName, options, draft, setDraft, add, remove, places, togglePlaces, cycles, toggleCycles, scope }
}

type Group = ReturnType<typeof useGroup>

function Frame({ letter, title, idea, source, children }: { letter: string; title: string; idea: string; source: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <header className="flex flex-col gap-1">
        <p className="text-sm font-medium text-muted-foreground">Propuesta {letter}</p>
        <h2 className="font-heading text-xl font-semibold">{title}</h2>
        <p className="max-w-3xl text-muted-foreground">{idea}</p>
        <p className="max-w-3xl text-sm text-muted-foreground">Se parece a: {source}</p>
      </header>
      <div className="flex justify-center overflow-hidden rounded-xl border bg-foreground/35 p-6 sm:p-10">{children}</div>
    </section>
  )
}

function Modal({ title, className, footer, children }: { title: ReactNode; className?: string; footer: ReactNode; children: ReactNode }) {
  return (
    <div className={cn("flex w-full flex-col overflow-hidden rounded-xl bg-card shadow-modal ring-1 ring-surface-ring", className)}>
      <div className="flex items-center justify-between border-b px-5 py-3">
        <h3 className="font-heading text-lg font-medium">{title}</h3>
        <X className="size-4 text-muted-foreground" aria-hidden="true" />
      </div>
      <div className="flex flex-col gap-5 p-5">{children}</div>
      <div className="flex items-center justify-end gap-2 border-t bg-muted/40 px-5 py-3">{footer}</div>
    </div>
  )
}

function Check({ checked, onChange, children }: { checked: boolean; onChange: (on: boolean) => void; children: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start gap-2 text-sm">
      <Checkbox className="mt-0.5" checked={checked} onCheckedChange={(value) => onChange(value === true)} />
      <span>{children}</span>
    </label>
  )
}

function Label({ children }: { children: ReactNode }) {
  return <p className="text-sm font-medium">{children}</p>
}

function OptionAdder({ group, placeholder }: { group: Group; placeholder: string }) {
  return (
    <div className="flex flex-col gap-2">
      <Label>Opciones</Label>
      <ul className="flex flex-col">
        {group.options.map((option, index) => (
          <li key={`${index}-${option}`} className="flex items-center gap-3 border-b py-2 text-sm last:border-b-0">
            <span className="w-5 text-right text-muted-foreground">{index + 1}</span>
            <span className="flex-1">{option}</span>
            <button type="button" aria-label={`Quitar ${option}`} className="text-muted-foreground hover:text-foreground" onClick={() => group.remove(index)}>
              <X className="size-4" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <Input
        value={group.draft}
        placeholder={placeholder}
        onChange={(event) => group.setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return
          event.preventDefault()
          group.add()
        }}
      />
    </div>
  )
}

function PlaceList({ group, query = "" }: { group: Group; query?: string }) {
  const shown = GROUPS.map((item) => ({ ...item, fields: item.fields.filter((field) => `${item.title} ${field}`.toLowerCase().includes(query.toLowerCase())) })).filter((item) => item.fields.length > 0)
  return (
    <div className="flex flex-col gap-4">
      {shown.map((item) => (
        <div key={item.title} className="flex flex-col gap-2">
          <Check checked={item.fields.every((field) => group.places.includes(field))} onChange={(on) => group.togglePlaces(item.fields, on)}>
            <span className="font-medium">{item.title}</span>
          </Check>
          <div className="flex flex-col gap-2 pl-6">
            {item.fields.map((field) => (
              <Check key={field} checked={group.places.includes(field)} onChange={(on) => group.togglePlaces([field], on)}>
                {field}
              </Check>
            ))}
          </div>
        </div>
      ))}
      {shown.length === 0 ? <p className="text-sm text-muted-foreground">Ningún campo coincide</p> : null}
    </div>
  )
}

function CycleList({ group, columns }: { group: Group; columns?: boolean }) {
  const all = group.cycles.length === CYCLES.length
  return (
    <div className="flex flex-col gap-2">
      <Check checked={all} onChange={(on) => group.toggleCycles(CYCLES, on)}>
        <span className="font-medium">Todas las materias</span>
      </Check>
      <div className={cn("grid gap-2 pl-6", columns ? "grid-cols-4" : "grid-cols-1")}>
        {CYCLES.map((cycle) => (
          <Check key={cycle} checked={group.cycles.includes(cycle)} onChange={(on) => group.toggleCycles([cycle], on)}>
            Ciclo {cycle}
          </Check>
        ))}
      </div>
    </div>
  )
}

function Chip({ children, onRemove }: { children: ReactNode; onRemove: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-secondary py-1 pr-1 pl-2 text-sm">
      {children}
      <button type="button" aria-label="Quitar" className="rounded p-0.5 text-muted-foreground hover:text-foreground" onClick={onRemove}>
        <X className="size-3.5" aria-hidden="true" />
      </button>
    </span>
  )
}

function ProposalD() {
  const group = useGroup()
  const [step, setStep] = useState(0)
  const steps = ["Contenido", "Dónde aparece", "Materias"]
  return (
    <Frame
      letter="D"
      title="Por pasos"
      idea="Una cosa a la vez: primero el nombre y las opciones, luego en qué campos, al final para qué materias. La ventana es pequeña y no hay que desplazarse tanto."
      source="el patrón de asistente por pasos con indicador (no lo saqué de una página concreta)."
    >
      <Modal
        className="max-w-lg"
        title="Nuevo grupo"
        footer={
          <>
            {step > 0 ? (
              <Button variant="outline" onClick={() => setStep(step - 1)}>
                <ChevronLeft data-icon="inline-start" aria-hidden="true" />
                Atrás
              </Button>
            ) : (
              <Button variant="outline">Cancelar</Button>
            )}
            {step < 2 ? (
              <Button onClick={() => setStep(step + 1)}>
                Siguiente
                <ChevronRight data-icon="inline-end" aria-hidden="true" />
              </Button>
            ) : (
              <Button>
                <Plus data-icon="inline-start" aria-hidden="true" />
                Crear grupo
              </Button>
            )}
          </>
        }
      >
        <ol className="flex items-center gap-2 text-sm">
          {steps.map((label, index) => (
            <li key={label} className="flex flex-1 items-center gap-2">
              <span className={cn("grid size-6 shrink-0 place-items-center rounded-full text-xs font-medium", index <= step ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>{index + 1}</span>
              <span className={cn(index === step ? "font-medium" : "text-muted-foreground")}>{label}</span>
              {index < 2 ? <span className="h-px flex-1 bg-border" /> : null}
            </li>
          ))}
        </ol>
        <div className="flex min-h-72 flex-col gap-5">
          {step === 0 ? (
            <>
              <div className="flex flex-col gap-2">
                <Label>Nombre del grupo</Label>
                <Input value={group.name} placeholder="Por ejemplo: Habilidades blandas" onChange={(event) => group.setName(event.target.value)} />
              </div>
              <OptionAdder group={group} placeholder="Escriba una opción y presione Enter" />
            </>
          ) : null}
          {step === 1 ? (
            <div className="flex max-h-80 flex-col gap-3 overflow-y-auto pr-2">
              <p className="text-sm text-muted-foreground">Sin campos marcados, el docente no podrá verlas</p>
              <PlaceList group={group} />
            </div>
          ) : null}
          {step === 2 ? <CycleList group={group} /> : null}
        </div>
      </Modal>
    </Frame>
  )
}

function ProposalE() {
  const group = useGroup()
  const [query, setQuery] = useState("")
  return (
    <Frame
      letter="E"
      title="Dos columnas con resumen"
      idea="Izquierda lo que se escribe; derecha lo que se marca, con un buscador y las elecciones como etiquetas arriba para ver de un vistazo qué quedó marcado. Los ciclos van en una rejilla corta."
      source="la ventana de Syncfusion con buscador, lista de casillas y la ventana de dos columnas de sus bloques de interfaz."
    >
      <Modal
        className="max-w-4xl"
        title="Nuevo grupo"
        footer={
          <>
            <Button variant="outline">Cancelar</Button>
            <Button>
              <Plus data-icon="inline-start" aria-hidden="true" />
              Crear grupo
            </Button>
          </>
        }
      >
        <div className="grid gap-8 md:grid-cols-2">
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <Label>Nombre del grupo</Label>
              <Input value={group.name} placeholder="Por ejemplo: Habilidades blandas" onChange={(event) => group.setName(event.target.value)} />
            </div>
            <OptionAdder group={group} placeholder="Escriba una opción y presione Enter" />
            <div className="flex flex-col gap-2">
              <Label>¿Para qué materias?</Label>
              <CycleList group={group} columns />
            </div>
          </div>
          <div className="flex flex-col gap-3">
            <Label>¿Dónde aparece?</Label>
            <div className="relative">
              <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input className="pl-8" value={query} placeholder="Buscar un campo" onChange={(event) => setQuery(event.target.value)} />
            </div>
            <div className="flex min-h-8 flex-wrap gap-2">
              {group.places.length === 0 ? <p className="text-sm text-muted-foreground">Sin campos marcados, el docente no podrá verlas</p> : null}
              {group.places.map((field) => (
                <Chip key={field} onRemove={() => group.togglePlaces([field], false)}>
                  {field}
                </Chip>
              ))}
            </div>
            <div className="max-h-72 overflow-y-auto rounded-md border p-3">
              <PlaceList group={group} query={query} />
            </div>
          </div>
        </div>
      </Modal>
    </Frame>
  )
}

function Setting({ label, value, children }: { label: string; value: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <Label>{label}</Label>
      <Popover>
        <PopoverTrigger asChild>
          <button type="button" className="flex min-h-(--control-height) w-full items-center justify-between gap-2 rounded-lg border border-input bg-control px-2.5 py-1.5 text-left text-base">
            <span className="flex flex-wrap gap-1.5">{value}</span>
            <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="max-h-80 w-(--radix-popover-trigger-width) overflow-y-auto p-3">
          {children}
        </PopoverContent>
      </Popover>
    </div>
  )
}

function ProposalF() {
  const group = useGroup()
  return (
    <Frame
      letter="F"
      title="Compacta con selectores"
      idea="Una sola columna corta. Lo largo (campos y materias) no se muestra todo: queda en un selector que resume lo marcado y se abre al pulsarlo, como el editor de opciones de Airtable."
      source="el editor de opciones de un campo de Airtable y las preguntas de Google Forms (filas de opciones y selectores que se abren)."
    >
      <Modal
        className="max-w-xl"
        title="Nuevo grupo"
        footer={
          <>
            <Button variant="outline">Cancelar</Button>
            <Button>
              <Plus data-icon="inline-start" aria-hidden="true" />
              Crear grupo
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-2">
          <Label>Nombre del grupo</Label>
          <Input value={group.name} placeholder="Por ejemplo: Habilidades blandas" onChange={(event) => group.setName(event.target.value)} />
        </div>
        <OptionAdder group={group} placeholder="Añadir opción" />
        <Setting
          label="¿Dónde aparece?"
          value={
            group.places.length === 0 ? (
              <span className="text-muted-foreground">Elegir campos</span>
            ) : (
              <>
                {group.places.slice(0, 2).map((field) => (
                  <span key={field} className="rounded-md bg-secondary px-2 py-0.5 text-sm">
                    {field}
                  </span>
                ))}
                {group.places.length > 2 ? <span className="rounded-md bg-secondary px-2 py-0.5 text-sm">+{group.places.length - 2}</span> : null}
              </>
            )
          }
        >
          <PlaceList group={group} />
        </Setting>
        <Setting label="¿Para qué materias?" value={<span>{group.scope}</span>}>
          <CycleList group={group} />
        </Setting>
        <p className="text-xs text-muted-foreground">{FIELDS.length} campos disponibles</p>
      </Modal>
    </Frame>
  )
}

export default function TestPage() {
  return (
    <div className="h-dvh overflow-y-auto bg-background">
      <main className="mx-auto flex max-w-6xl flex-col gap-14 px-4 py-10">
        <header className="flex flex-col gap-2">
          <h1 className="font-heading text-2xl font-semibold">Nuevo grupo: 3 propuestas nuevas</h1>
          <p className="text-muted-foreground">Funcionan: escriba, agregue opciones con Enter, marque campos y ciclos. Nada se guarda.</p>
        </header>
        <ProposalD />
        <ProposalE />
        <ProposalF />
      </main>
    </div>
  )
}
