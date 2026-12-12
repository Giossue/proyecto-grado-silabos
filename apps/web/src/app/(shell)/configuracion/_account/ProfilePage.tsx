"use client"

import { UserRound } from "lucide-react"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { SettingsSection } from "@/components/domain/SettingsAccordionSection"
import { TextLink } from "@/components/TextLink"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { SettingsLayout } from "@/layouts/settings/Layout"
import { useSession } from "@/state/session"

export default function ProfilePage() {
  const { session } = useSession()
  const user = session?.user

  return (
    <SettingsLayout loading={!user}>
      {!user ? (
        <LoadingSkeleton variant="settings" settingsSection="profile" />
      ) : (
        <SettingsSection id="profile-account-title" data-tour="profile-readonly" icon={UserRound} title="Datos de la cuenta" description="Consulte su nombre y correo">
          <div className="grid gap-2">
            <Label htmlFor="readonly-name">Nombre completo</Label>
            <Input id="readonly-name" value={user.name} readOnly placeholder="Ej. MARÍA JOSÉ PÉREZ LÓPEZ" disabled aria-describedby="identity-help" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="readonly-email">Correo electrónico</Label>
            <Input id="readonly-email" type="email" value={user.email} readOnly placeholder="Ej. maria.perez@ueb.edu.ec" disabled aria-describedby="identity-help" />
          </div>
          <p id="identity-help" className="text-muted-foreground">
            {user.can_edit_identity ? (
              <>
                Si su nombre o correo están mal, corríjalos en <TextLink href="/admin/usuarios">Usuarios</TextLink>
              </>
            ) : (
              "Si necesita corregir su nombre o correo, solicite el cambio a Administración"
            )}
          </p>
        </SettingsSection>
      )}
    </SettingsLayout>
  )
}
