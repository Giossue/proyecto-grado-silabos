"use client"

import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { SettingsSection } from "@/components/domain/SettingsAccordionSection"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useSession } from "@/state/session"

export default function ProfilePage() {
  const { session } = useSession()
  const user = session?.user

  return (
    <>
      {!user ? (
        <LoadingSkeleton variant="settings" settingsSection="profile" />
      ) : (
        <SettingsSection
          id="profile-account-title"
          data-tour="profile-readonly"
          title="Datos de la cuenta"
          hint={user.can_edit_identity ? "El nombre y el correo se modifican en «Usuarios y roles»" : "Si necesita corregir su nombre o correo, solicite el cambio a Administración"}
        >
          <div className="grid gap-2">
            <Label htmlFor="readonly-name">Nombre completo</Label>
            <Input id="readonly-name" value={user.name} readOnly placeholder="Ej. MARÍA JOSÉ PÉREZ LÓPEZ" disabled />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="readonly-email">Correo electrónico</Label>
            <Input id="readonly-email" type="email" value={user.email} readOnly placeholder="Ej. maria.perez@ueb.edu.ec" disabled />
          </div>
        </SettingsSection>
      )}
    </>
  )
}
