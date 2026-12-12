import type { LucideIcon } from "lucide-react"
import { useId, type ReactNode } from "react"
import { AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"

type SectionHeadingProps = {
  title: string
  description: string
  icon: LucideIcon
}

type SettingsAccordionSectionProps = SectionHeadingProps & {
  value: string
  keepMounted?: boolean
  "data-tour"?: string
  children?: ReactNode
}

type SettingsSectionProps = SectionHeadingProps & {
  id?: string
  "data-tour"?: string
  children?: ReactNode
}

const CONTENT = "flex flex-col gap-6 px-1 pt-2 pb-2"

export function SettingsAccordionSection({ value, title, description, icon: Icon, keepMounted = false, "data-tour": tour, children }: SettingsAccordionSectionProps) {
  return (
    <AccordionItem value={value} data-tour={tour} className="group/settings-section">
      <AccordionTrigger>
        <span className="flex items-center gap-3 text-left">
          <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="flex flex-col gap-0.5">
            <span className="font-medium">{title}</span>
            <span className="font-sans text-sm font-normal text-muted-foreground">{description}</span>
          </span>
        </span>
      </AccordionTrigger>
      <AccordionContent forceMount={keepMounted || undefined} className={keepMounted ? "group-data-[state=closed]/settings-section:hidden" : undefined}>
        <div className={CONTENT}>{children}</div>
      </AccordionContent>
    </AccordionItem>
  )
}

export function SettingsSection({ id, title, description, icon: Icon, "data-tour": tour, children }: SettingsSectionProps) {
  const generated = useId()
  const titleId = id ?? generated
  return (
    <section data-tour={tour} aria-labelledby={titleId} className="-mt-2 flex min-w-0 flex-col">
      <header className="flex items-center gap-3 border border-transparent py-2.5 text-left">
        <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <div className="flex flex-col gap-0.5">
          <h2 id={titleId} className="font-medium">
            {title}
          </h2>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
      </header>
      <div className="pb-2.5">
        <div className={CONTENT}>{children}</div>
      </div>
    </section>
  )
}
