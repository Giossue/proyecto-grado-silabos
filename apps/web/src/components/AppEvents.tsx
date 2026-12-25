"use client"

import { useRouter } from "next/navigation"
import { useEffect } from "react"
import { initializeAccessibility } from "@/composables/useAccessibility"
import { initializeTheme } from "@/composables/useAppearance"
import { initializeDocumentPalette } from "@/lib/documentPalette"
import { installNativeValidation } from "@/lib/nativeValidation"
import { handleForbidden, handleRoleRequired, handleUnauthorized } from "@/lib/unauthorized"
import "@/queries/sessionScope"
import "@/state/screenHelp"

export default function AppEvents() {
  const router = useRouter()

  useEffect(() => {
    initializeTheme()
    initializeAccessibility()
    initializeDocumentPalette()

    return installNativeValidation()
  }, [])

  useEffect(() => {
    const onUnauthorized = (): void => handleUnauthorized(router)
    const onRoleRequired = (): void => handleRoleRequired(router)
    window.addEventListener("silabos:unauthorized", onUnauthorized)
    const onForbidden = (): void => void handleForbidden(router)
    window.addEventListener("silabos:role-required", onRoleRequired)
    window.addEventListener("silabos:forbidden", onForbidden)

    return () => {
      window.removeEventListener("silabos:unauthorized", onUnauthorized)
      window.removeEventListener("silabos:role-required", onRoleRequired)
      window.removeEventListener("silabos:forbidden", onForbidden)
    }
  }, [router])

  return null
}
