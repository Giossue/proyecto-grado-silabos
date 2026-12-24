"use client"

import { Plus, X } from "lucide-react"
import { Children, Fragment, isValidElement, useEffect, useState, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useCurrentFullPath } from "@/composables/useCurrentUrl"
import { usePageTitle } from "@/composables/usePageBreadcrumbs"
import { useScrollDirection } from "@/composables/useScrollDirection"
import { withoutEndPeriod } from "@/lib/text"
import { cn } from "@/lib/utils"

type PageFrameProps = {
  title: string
  /** Una línea, o varias (cada una en su renglón). Una línea puede llevar un chip u otro elemento. */
  description?: ReactNode | ReactNode[]
  size?: "full" | "document" | "wide" | "narrow"
  headerClass?: string
  loading?: boolean
  actionsSkeleton?: string[]
  className?: string
  banner?: ReactNode
  eyebrow?: ReactNode
  meta?: ReactNode
  tools?: ReactNode
  actions?: ReactNode
  children?: ReactNode
}

const widthClasses = {
  full: "",
  document: "mx-auto w-full max-w-396",
  wide: "mx-auto w-full max-w-6xl",
  narrow: "mx-auto w-full max-w-4xl",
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
  description,
  size = "full",
  headerClass,
  loading = false,
  actionsSkeleton = [],
  className,
  banner,
  eyebrow,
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
  const needsTrigger = actionCount > 1

  const [expanded, setExpanded] = useState(false)
  const { hidden } = useScrollDirection()
  const fullPath = useCurrentFullPath()
  const [expandedPath, setExpandedPath] = useState(fullPath)
  if (expandedPath !== fullPath) {
    setExpandedPath(fullPath)
    setExpanded(false)
  }

  const floatingHidden = hidden && !expanded

  return (
    <div className="contents">
      {banner ? <div className="flex flex-col [&>*+*]:border-t-0">{banner}</div> : null}
      <div
        className={cn(
          "flex min-w-0 flex-col gap-6 overflow-x-clip p-4 sm:p-6",
          actionCount > 0 && "max-sm:pb-(--page-mobile-actions-inset)",
          widthClasses[size],
          className,
        )}
      >
        <header
          data-tour="page-header"
          className={cn("flex flex-col flex-wrap gap-4 sm:flex-row sm:items-center sm:justify-between", tools && "max-sm:flex-row max-sm:items-start", headerClass)}
        >
          <div className="flex min-w-min flex-1 flex-col gap-2">
            {eyebrow ? <div className="-mt-1">{eyebrow}</div> : null}

            <div className="flex items-center gap-3">
              {loading ? (
                <div className="flex min-w-0 flex-col gap-1">
                  {title ? <h1 className="sr-only">{title}</h1> : null}
                  <Skeleton data-skeleton="page-title" className="h-7 w-72 max-w-full" />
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
            <div data-skeleton="page-actions" className="hidden shrink-0 items-center gap-2 sm:flex" aria-hidden="true">
              {actionsSkeleton.map((width, index) => (
                <Skeleton key={index} className={cn("h-(--control-height)", width)} />
              ))}
            </div>
          ) : null}

          {actionCount > 0 ? (
            <div
              data-tour="page-actions"
              className={cn(
                "flex w-full shrink-0 flex-wrap items-center gap-2 sm:w-auto sm:flex-nowrap sm:justify-end",
                "max-sm:fixed max-sm:scroll-lock-offset max-sm:z-40 max-sm:w-auto max-sm:flex-col max-sm:items-end",
                "max-sm:right-(--page-mobile-actions-right) max-sm:bottom-(--page-mobile-actions-bottom)",
                "max-sm:transition-[translate,opacity] max-sm:duration-200 max-sm:ease-out",
                floatingHidden && "max-sm:pointer-events-none max-sm:translate-y-24 max-sm:opacity-0",
              )}
            >
              <div
                className={cn(
                  "contents",
                  needsTrigger && !expanded && "max-sm:hidden max-sm:[&>*]:hidden",
                  "max-sm:[&_button]:shadow-menu",
                  !needsTrigger &&
                    "max-sm:[&>*]:rounded-full max-sm:[&_button]:size-14 max-sm:[&_button]:rounded-full max-sm:[&_button]:gap-0 max-sm:[&_button]:p-0 max-sm:[&_button]:text-[length:0] max-sm:[&_button]:[&_svg]:size-5",
                )}
              >
                {actions}
              </div>

              {needsTrigger ? (
                <Button
                  type="button"
                  className="size-14 rounded-full p-0 shadow-menu sm:hidden"
                  aria-expanded={expanded}
                  aria-label={expanded ? "Cerrar acciones de la pantalla" : `Ver ${actionCount} acciones de la pantalla`}
                  onClick={() => setExpanded((value) => !value)}
                >
                  {expanded ? <X aria-hidden="true" /> : <Plus aria-hidden="true" />}
                </Button>
              ) : null}
            </div>
          ) : null}
        </header>

        {children}
      </div>
    </div>
  )
}
