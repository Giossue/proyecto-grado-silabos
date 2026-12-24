import { signal } from "@/lib/signal"
import { afterDialogExit } from "@/lib/dialogExit"
import { accessibilityPanelOpen } from "@/state/accessibilityPanel"

export const screenTourRequests = signal(0)

export const focusMenuButton = (): void => document.querySelector<HTMLElement>("[data-menu-button]")?.focus()

export const requestScreenTour = (): void => {
  void afterDialogExit().then(() => {
    screenTourRequests.value += 1
  })
}

export const requestAccessibilityPanel = (): void => {
  void afterDialogExit().then(() => {
    accessibilityPanelOpen.value = true
  })
}
