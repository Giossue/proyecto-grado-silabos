"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { answerPurge } from "@/lib/purgeNotice"
import { useSignal } from "@/lib/signal"
import { purgeQuestion } from "@/state/shellDialogs"

/** Asks before any change that deletes syllabus work or sends it back to draft (`askPurge`). Closing it cancels. */
export function PurgeConfirmDialog() {
  const question = useSignal(purgeQuestion)
  // Keeps the text while the dialog fades out after it was answered.
  const [message, setMessage] = useState("")
  if (question && question.message !== message) setMessage(question.message)

  return (
    <Dialog open={question !== null} onOpenChange={(open) => { if (!open) answerPurge(false) }}>
      <DialogContent className="sm:max-w-md" layer="confirmation">
        <DialogHeader>
          <DialogTitle>¿Continuar con este cambio?</DialogTitle>
          <DialogDescription>{question?.message ?? message}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => answerPurge(false)}>Cancelar</Button>
          <Button type="button" variant="destructive" onClick={() => answerPurge(true)}>Continuar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
