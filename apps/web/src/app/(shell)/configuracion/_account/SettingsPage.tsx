"use client"

import { usePathname } from "next/navigation"
import EmailPreferencesPage from "@/app/(shell)/configuracion/_account/EmailPreferencesPage"
import ProfilePage from "@/app/(shell)/configuracion/_account/ProfilePage"
import SecurityPage from "@/app/(shell)/configuracion/_account/SecurityPage"
import { SettingsLayout } from "@/layouts/settings/Layout"
import { areaForPath, areaHasEmailNotices } from "@/lib/routes"

export default function SettingsPage() {
  const area = areaForPath(usePathname())
  const notices = area !== null && areaHasEmailNotices(area)

  return (
    <SettingsLayout notices={notices}>
      <ProfilePage />
      <SecurityPage />
      {notices ? <EmailPreferencesPage /> : null}
    </SettingsLayout>
  )
}
