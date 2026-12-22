import { Info } from "lucide-react"
import { useId, type ReactNode } from "react"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { cn } from "@/lib/utils"

export const SETTINGS_THIRD_CARD = "@2xl:col-span-full @5xl:col-span-1"
export const SETTINGS_WHOLE_ROW = "col-span-full"

type SectionHeadingProps = {
  title: string
  description?: string
  hint?: string
}

type SettingsAccordionSectionProps = SectionHeadingProps & {
  value: string
  "data-tour"?: string
  className?: string
  children?: ReactNode
}

type SettingsSectionProps = SectionHeadingProps & {
  id?: string
  "data-tour"?: string
  className?: string
  children?: ReactNode
}

export function SettingsAccordionSection({ value, title, description, "data-tour": tour, className, children }: SettingsAccordionSectionProps) {
  return (
    <SettingsSection id={`settings-${value}`} title={title} description={description} data-tour={tour} className={className}>
      {children}
    </SettingsSection>
  )
}

export function SettingsSection({ id, title, description, hint, "data-tour": tour, className, children }: SettingsSectionProps) {
  const generated = useId()
  const titleId = id ?? generated
  return (
    <section data-tour={tour} aria-labelledby={titleId} className={cn("flex min-w-0 flex-col gap-5 rounded-xl border bg-card p-5 text-card-foreground shadow-xs", className)}>
      <header className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <h2 id={titleId} className="text-base font-semibold">
            {title}
          </h2>
          {hint ? (
            <IconTooltip label={hint}>
              <button type="button" aria-label={hint} data-section-hint className="inline-flex size-5 items-center justify-center rounded-full text-muted-foreground outline-hidden hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
                <Info className="size-4" aria-hidden="true" />
              </button>
            </IconTooltip>
          ) : null}
        </div>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </header>
      <div className="flex flex-col gap-6">{children}</div>
    </section>
  )
}
