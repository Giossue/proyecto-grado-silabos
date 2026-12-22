import { ChevronDown, CircleUser, type LucideIcon } from "lucide-react"
import { buttonVariants } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import type { HeaderExtra } from "@/lib/headerMemory"
import { cn } from "@/lib/utils"

export const HEADER_ACTION_CLASSES = "relative sm:rounded-full max-sm:h-12 max-sm:w-auto max-sm:min-w-16 max-sm:flex-col max-sm:gap-0.5 max-sm:px-3 max-sm:order-1 [&_svg]:max-sm:size-5"

export const HEADER_USER_CLASSES = "h-10 rounded-full pr-3 pl-1 max-sm:rounded-md max-sm:px-2 max-sm:h-12 max-sm:min-w-16 max-sm:flex-col max-sm:gap-0.5 max-sm:order-2"

const REMEMBERED: Record<HeaderExtra, string> = {
  scope: "hidden sm:[html[data-header-extras~=scope]_&]:inline-flex",
  checklist: "hidden [html[data-header-extras~=checklist]_&]:inline-flex",
}

export function HeaderActionShape({ icon: Icon, label, extra, className }: { icon: LucideIcon; label: string; extra?: HeaderExtra; className?: string }) {
  return (
    <span aria-hidden="true" data-header-shape={extra ?? "action"} className={cn(buttonVariants({ variant: "ghost", size: "icon-sm" }), HEADER_ACTION_CLASSES, extra && REMEMBERED[extra], className)}>
      <Icon />
      <span className="text-xs font-medium sm:hidden">{label}</span>
    </span>
  )
}

export function HeaderUserShape() {
  return (
    <span aria-hidden="true" data-header-shape="user" className={cn(buttonVariants({ variant: "ghost" }), HEADER_USER_CLASSES, "sm:w-[var(--header-user-width,10rem)]")}>
      <CircleUser className="size-5 sm:hidden" />
      <span className="text-xs font-medium sm:hidden">Perfil</span>
      <span className="flex min-w-0 flex-1 items-center gap-2 max-sm:hidden">
        <Skeleton className="size-8 shrink-0 rounded-full bg-sidebar-foreground/20" />
        <Skeleton className="h-3.5 min-w-0 flex-1 bg-sidebar-foreground/20" />
        <ChevronDown data-icon="inline-end" />
      </span>
    </span>
  )
}
