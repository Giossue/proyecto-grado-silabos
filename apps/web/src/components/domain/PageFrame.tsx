"use client"

import { Children, Fragment, isValidElement, useEffect, type ReactNode } from "react"
import { Skeleton } from "@/components/ui/skeleton"
import { usePageTitle } from "@/composables/usePageBreadcrumbs"
import { withoutEndPeriod } from "@/lib/text"
import { cn } from "@/lib/utils"

type PageFrameProps = {
  title: string
  /** El título queda solo para los lectores de pantalla y la pestaña del navegador. */
  titleHidden?: boolean
  /** Una línea, o varias (cada una en su renglón). Una línea puede llevar un chip u otro elemento. */
  description?: ReactNode | ReactNode[]
  /** Los tres anchos del sistema: `standard`, `medium` (listas de cinco columnas o más) y `large` (documento, tarjetas). `full` es solo para los lienzos de edición. */
  size?: "standard" | "medium" | "large" | "full"
  headerClass?: string
  loading?: boolean
  actionsSkeleton?: string[]
  className?: string
  banner?: ReactNode
  eyebrow?: ReactNode
  /** Entre «Volver» y el título, a todo el ancho: las pestañas que llevan a las pantallas hermanas. */
  switcher?: ReactNode
  meta?: ReactNode
  tools?: ReactNode
  actions?: ReactNode
  children?: ReactNode
}

const widthClasses = {
  standard: "mx-auto w-full max-w-6xl",
  medium: "mx-auto w-full max-w-7xl",
  large: "mx-auto w-full max-w-396",
  full: "",
} as const

const countActions = (nodes: ReactNode): number =>
  Children.toArray(nodes).reduce<number>((total, node) => {
    if (isValidElement<{ children?: ReactNode }>(node) && node.type === Fragment) {
      return total + countActions(node.props.children)
    }
    return isValidElement(node) ? total + 1 : total
  }, 0)

export function PageFrame({
  title,
  titleHidden = false,
  description,
  size = "standard",
  headerClass,
  loading = false,
  actionsSkeleton = [],
  className,
  banner,
  eyebrow,
  switcher,
  meta,
  tools,
  actions,
  children,
}: PageFrameProps) {
  const descriptionLines: ReactNode[] = description === undefined ? [] : Array.isArray(description) ? description : [description]
  const { setTitle } = usePageTitle()

  useEffect(() => {
    setTitle(title)
    return () => setTitle((current) => (current === title ? "" : current))
  }, [setTitle, title])

  const actionCount = loading ? 0 : countActions(actions)

  return (
    <div className="contents">
      {banner ? <div className="flex flex-col [&>*+*]:border-t-0">{banner}</div> : null}
      <div
        className={cn(
          "flex min-w-0 flex-col gap-6 overflow-x-clip p-4 sm:p-6",
          widthClasses[size],
          className,
        )}
      >
        <header
          data-tour="page-header"
          className={cn("flex flex-wrap items-center justify-between gap-4", tools && "max-sm:items-start", headerClass, titleHidden && "sr-only")}
        >
          {switcher ? (
            <div data-page-switcher className="flex w-full min-w-0 flex-col gap-3">
              {eyebrow ? <div className="-mt-1">{eyebrow}</div> : null}
              {switcher}
            </div>
          ) : null}
          <div className={cn("flex min-w-min flex-1 flex-col gap-2", tools ? loading && "min-w-0" : "max-sm:flex-auto")}>
            {eyebrow && !switcher ? <div className="-mt-1">{eyebrow}</div> : null}

            <div className="flex items-center gap-3">
              {loading ? (
                <div className="flex min-w-0 flex-col gap-1">
                  {title ? (
                    <Skeleton data-skeleton="page-title" className="w-fit max-w-full">
                      <h1 className="text-xl font-semibold text-balance text-transparent select-none">{title}</h1>
                    </Skeleton>
                  ) : (
                    <Skeleton data-skeleton="page-title" className="h-7 w-72 max-w-full" />
                  )}
                  {descriptionLines.map((_, index) => (
                    <div key={index} data-skeleton="page-description" className="flex h-6 items-center">
                      <Skeleton className={cn("h-4 max-w-full", Array.isArray(description) ? "w-64" : "w-72 sm:w-96")} />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex min-w-0 flex-col gap-1">
                  {title ? <h1 className="text-xl font-semibold text-balance">{title}</h1> : null}
                  {descriptionLines.map((line, index) =>
                    !line ? null : typeof line === "string" ? (
                      <p key={line} className="max-w-3xl text-muted-foreground">
                        {withoutEndPeriod(line)}
                      </p>
                    ) : (
                      <p key={index} className="flex max-w-3xl flex-wrap items-center gap-2 text-muted-foreground">
                        {line}
                      </p>
                    ),
                  )}
                </div>
              )}
            </div>
            {meta ? <div className="flex flex-wrap items-center gap-2 pt-1">{meta}</div> : null}
          </div>

          {tools && !loading ? (
            <div data-tour="page-tools" className="flex shrink-0 items-center gap-1 sm:-mr-2 sm:gap-2 sm:has-[[data-labeled-tool]]:mr-0">
              {tools}
            </div>
          ) : null}

          {actionCount === 0 && actionsSkeleton.length > 0 ? (
            <div data-skeleton="page-actions" className="flex max-w-full shrink-0 flex-wrap items-center gap-2" aria-hidden="true">
              {actionsSkeleton.map((width, index) => (
                <Skeleton key={index} className={cn("h-(--control-height)", width)} />
              ))}
            </div>
          ) : null}

          {actionCount > 0 ? (
            <div data-tour="page-actions" className={cn("flex max-w-full shrink-0 flex-wrap items-center gap-2 sm:flex-nowrap sm:justify-end", tools && "max-sm:w-full")}>
              {actions}
            </div>
          ) : null}
        </header>

        {children}
      </div>
    </div>
  )
}
