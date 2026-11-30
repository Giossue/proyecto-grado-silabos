"use client"

import { Play } from "lucide-react"
import { useState } from "react"
import type { CoordinationConvocation } from "@/api/dashboard"
import { ConvocationOpeningDialog } from "@/components/domain/syllabus/ConvocationOpeningDialog"
import { Button } from "@/components/ui/button"
import { afterDialogExit } from "@/lib/dialogExit"
import { setupChecklistState } from "@/state/setupChecklist"

type ConvocationActionsProps = {
  convocation: CoordinationConvocation
  onChanged?: (message: string) => void
}

export function ConvocationActions({ convocation, onChanged }: ConvocationActionsProps) {
  const [openingOpen, setOpeningOpen] = useState(false)

  const opened = async (message: string): Promise<void> => {
    await afterDialogExit()
    onChanged?.(message)
  }

  if (convocation.convocation_id !== null) return null

  return (
    <>
      <Button type="button" onClick={() => (convocation.can_open ? setOpeningOpen(true) : setupChecklistState.requestOpen())}>
        <Play data-icon="inline-start" aria-hidden="true" />
        Abrir proceso de sílabos
      </Button>
      <ConvocationOpeningDialog
        open={openingOpen}
        onOpenChange={setOpeningOpen}
        processId={convocation.process_id}
        period={convocation.period}
        onOpened={(message) => void opened(message)}
      />
    </>
  )
}
