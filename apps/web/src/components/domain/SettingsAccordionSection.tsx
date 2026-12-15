import { useId, type ReactNode } from "react"

type SectionHeadingProps = {
  title: string
  description: string
}

type SettingsAccordionSectionProps = SectionHeadingProps & {
  value: string
  "data-tour"?: string
  children?: ReactNode
}

type SettingsSectionProps = SectionHeadingProps & {
  id?: string
  "data-tour"?: string
  children?: ReactNode
}

export function SettingsAccordionSection({ value, title, description, "data-tour": tour, children }: SettingsAccordionSectionProps) {
  return (
    <SettingsSection id={`settings-${value}`} title={title} description={description} data-tour={tour}>
      {children}
    </SettingsSection>
  )
}

export function SettingsSection({ id, title, description, "data-tour": tour, children }: SettingsSectionProps) {
  const generated = useId()
  const titleId = id ?? generated
  return (
    <section data-tour={tour} aria-labelledby={titleId} className="flex min-w-0 flex-col gap-5 rounded-xl border bg-card p-5 text-card-foreground shadow-xs">
      <header className="flex flex-col gap-1">
        <h2 id={titleId} className="text-base font-semibold">
          {title}
        </h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </header>
      <div className="flex flex-col gap-6">{children}</div>
    </section>
  )
}
