"use client"

import { usePathname } from "next/navigation"
import AdminSystemSettingsPage from "@/app/(shell)/admin/configuracion/sistema/AdminSystemSettingsPage"
import EmailPreferencesPage from "@/app/(shell)/configuracion/_account/EmailPreferencesPage"
import ProfilePage from "@/app/(shell)/configuracion/_account/ProfilePage"
import SecurityPage from "@/app/(shell)/configuracion/_account/SecurityPage"
import { SettingsLayout } from "@/layouts/settings/Layout"
import { areaForPath, areaHasEmailNotices } from "@/lib/routes"

export default function SettingsPage() {
  const area = areaForPath(usePathname())

  return (
    <SettingsLayout>
      <ProfilePage />
      <SecurityPage />
      {area && areaHasEmailNotices(area) ? <EmailPreferencesPage /> : null}
      {area === "admin" ? <AdminSystemSettingsPage /> : null}
    </SettingsLayout>
  )
}
