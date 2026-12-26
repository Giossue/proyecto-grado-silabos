"use client"

import * as React from "react"
import { cn } from "cn"
import { Tabs as TabsPrimitive } from "radix-ui"

import { TabsIndicator } from "@/components/ui/tabs-indicator"

function Tabs({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      className={cn("flex flex-col gap-2", className)}
      {...props}
    />
  )
}

type TabsListVariant = "default" | "line" | "steps"

const listStyles: Record<TabsListVariant, string> = {
  default: "relative isolate gap-0.5 rounded-lg bg-muted p-[3px]",
  line: "gap-1 bg-transparent",
  steps: "h-auto items-stretch justify-start bg-transparent",
}

const triggerStyles: Record<TabsListVariant, string> = {
  default:
    "rounded-md border aria-selected:border-primary aria-selected:bg-primary aria-selected:text-primary-foreground aria-selected:shadow-surface aria-selected:hover:text-primary-foreground relative z-10 in-data-indicator:aria-selected:border-transparent in-data-indicator:aria-selected:bg-transparent in-data-indicator:aria-selected:shadow-none",
  line: "rounded-none border-0 border-b-2 aria-selected:border-primary aria-selected:text-primary",
  steps:
    "group/step min-w-0 flex-col justify-start gap-2 rounded-md border-0 px-2 py-1 text-center whitespace-normal aria-selected:font-semibold aria-selected:text-primary aria-selected:hover:text-primary disabled:opacity-100 [--focus-ring:transparent]",
}

const TabsListContext = React.createContext<TabsListVariant>("default")

function TabsList({
  className,
  variant = "default",
  children,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List> & {
  variant?: TabsListVariant
}) {
  return (
    <TabsListContext.Provider value={variant}>
      <TabsPrimitive.List
        data-slot="tabs-list"
        data-variant={variant}
        className={cn(
          "text-muted-foreground inline-flex h-(--control-height) w-fit items-center justify-center",
          listStyles[variant],
          className
        )}
        {...props}
      >
        {variant === "default" ? <TabsIndicator name={props["aria-label"]} /> : null}
        {children}
      </TabsPrimitive.List>
    </TabsListContext.Provider>
  )
}

function TabsTrigger({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  const variant = React.useContext(TabsListContext)

  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        "text-muted-foreground inline-flex h-full flex-1 items-center justify-center gap-1.5 border-transparent bg-transparent px-1.5 py-0.5 text-base font-medium whitespace-nowrap outline-hidden transition-interactive hover:text-foreground aria-selected:text-foreground focus-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4.5",
        triggerStyles[variant],
        className
      )}
      {...props}
    />
  )
}

function TabsContent({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn("flex-1 outline-hidden", className)}
      {...props}
    />
  )
}

export { Tabs, TabsContent, TabsList, TabsTrigger }
