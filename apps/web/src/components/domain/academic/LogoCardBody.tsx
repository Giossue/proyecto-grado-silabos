import { ArrowRight, type LucideIcon } from "lucide-react"
import { StatusBadge } from "@/components/domain/StatusBadge"
import { cardTitleClass } from "@/lib/rowActivation"

type LogoCardBodyProps = {
  logoUrl: string | null
  fallbackIcon: LucideIcon
  title: string
  detailIcon: LucideIcon
  detail: string
  inactive: boolean
}

export function LogoCardBody({ logoUrl, fallbackIcon: FallbackIcon, title, detailIcon: DetailIcon, detail, inactive }: LogoCardBodyProps) {
  return (
    <>
      <span className="flex h-32 items-center justify-center bg-white px-8 py-5">
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoUrl} alt="" className="max-h-full max-w-full object-contain" />
        ) : (
          <FallbackIcon className="size-10 text-muted-foreground" aria-hidden="true" />
        )}
      </span>
      <span className="flex flex-1 flex-col gap-3 border-t border-border/60 px-5 py-4">
        <span className={`${cardTitleClass} line-clamp-2 font-medium leading-snug`}>{title}</span>
        <span className="mt-auto flex items-end justify-between gap-3 text-sm text-muted-foreground">
          <span className="flex min-w-0 flex-col items-start gap-1.5">
            <span className="flex min-w-0 items-start gap-2">
              <DetailIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span className="line-clamp-2 min-w-0">{detail}</span>
            </span>
            {inactive ? <StatusBadge label="Inactiva" tone="neutral" /> : null}
          </span>
          <ArrowRight className="mb-0.5 size-4 shrink-0 transition-transform group-hover/card:translate-x-0.5 group-hover/card:text-primary-readable group-focus-visible/card:text-primary-readable" aria-hidden="true" />
        </span>
      </span>
    </>
  )
}

export const logoCardClass = "flex-1 gap-0 overflow-hidden p-0 transition-interactive hover:bg-accent/40 hover:ring-primary/30"
