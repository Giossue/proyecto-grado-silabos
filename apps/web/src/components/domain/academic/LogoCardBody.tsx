import type { LucideIcon } from "lucide-react"
import type { ReactNode } from "react"
import { StatusBadge } from "@/components/domain/StatusBadge"
import { cardTitleClass } from "@/lib/rowActivation"

type LogoCardBodyProps = {
  logoUrl: string | null
  fallbackIcon: LucideIcon
  title: string
  detailIcon: LucideIcon
  detail: string
  inactive: boolean
  actions: ReactNode
}

export function LogoCardBody({ logoUrl, fallbackIcon: FallbackIcon, title, detailIcon: DetailIcon, detail, inactive, actions }: LogoCardBodyProps) {
  return (
    <>
      <div className="flex h-32 items-center justify-center bg-card px-8 py-5">
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoUrl} alt="" className="max-h-full max-w-full object-contain" />
        ) : (
          <FallbackIcon className="size-10 text-muted-foreground" aria-hidden="true" />
        )}
      </div>
      <div className="flex flex-1 flex-col gap-3 border-t border-border/60 px-5 py-4">
        <p className={`${cardTitleClass} line-clamp-2 font-medium leading-snug`}>{title}</p>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
          <div className="flex min-w-0 flex-col items-start gap-1.5">
            <p className="flex min-w-0 items-start gap-2">
              <DetailIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span className="line-clamp-2 min-w-0">{detail}</span>
            </p>
            {inactive ? <StatusBadge label="Inactiva" tone="neutral" /> : null}
          </div>
          <div className="ml-auto flex shrink-0 gap-2 text-foreground">{actions}</div>
        </div>
      </div>
    </>
  )
}

export const logoCardClass = "flex-1 gap-0 overflow-hidden p-0"
