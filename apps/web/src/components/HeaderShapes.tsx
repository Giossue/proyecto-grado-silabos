import { ChevronDown, type LucideIcon } from "lucide-react"
import { buttonVariants } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import type { HeaderExtra } from "@/lib/headerMemory"
import { cn } from "@/lib/utils"

export const HEADER_ACTION_CLASSES = "relative rounded-full max-sm:size-10 [&_svg]:max-sm:size-5"

export const HEADER_DOT_CLASSES = "absolute top-1 right-1 size-1.5 border-0 p-0 ring-1 ring-background max-sm:top-2 max-sm:right-2"

export const HEADER_USER_CLASSES = "h-10 rounded-full pr-3 pl-1 max-sm:w-10 max-sm:px-1"

const REMEMBERED: Record<HeaderExtra, string> = {
  scope: "hidden sm:[html[data-header-extras~=scope]_&]:inline-flex",
  checklist: "hidden [html[data-header-extras~=checklist]_&]:inline-flex",
}

export function HeaderActionShape({ icon: Icon, extra, className }: { icon: LucideIcon; extra?: HeaderExtra; className?: string }) {
  return (
    <span aria-hidden="true" data-header-shape={extra ?? "action"} className={cn(buttonVariants({ variant: "ghost", size: "icon-sm" }), HEADER_ACTION_CLASSES, extra && REMEMBERED[extra], className)}>
      <Icon />
    </span>
  )
}

export function HeaderUserShape() {
  return (
    <span aria-hidden="true" data-header-shape="user" className={cn(buttonVariants({ variant: "ghost" }), HEADER_USER_CLASSES, "sm:w-[var(--header-user-width,10rem)]")}>
      <span className="flex min-w-0 flex-1 items-center gap-2">
        <Skeleton className="size-8 shrink-0 rounded-full bg-sidebar-foreground/20" />
        <Skeleton className="h-3.5 min-w-0 flex-1 bg-sidebar-foreground/20 max-sm:hidden" />
        <ChevronDown className="max-sm:hidden" data-icon="inline-end" />
      </span>
    </span>
  )
}
