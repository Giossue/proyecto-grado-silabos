"use client"

import { useQuery } from "@tanstack/react-query"
import { useParams } from "next/navigation"
import { getPublicSignature, SIGNATURE_ROLE_LABELS } from "@/api/signatures"
import { ApiError } from "@/api/client"
import { FeedbackAlert } from "@/components/domain/FeedbackAlert"
import { Spinner } from "@/components/ui/spinner"
import { AuthSplitLayout } from "@/layouts/auth/AuthSplitLayout"
import { formatDateDisplay } from "@/lib/dateDisplay"

function Row({ label, children }: { label: string; children: string }) {
  return (
    <div className="flex flex-col gap-0.5 border-b py-3 last:border-b-0">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  )
}

export default function SignatureVerificationPage() {
  const params = useParams<{ codigo: string }>()
  const code = params.codigo ?? ""
  const signature = useQuery({
    queryKey: ["public-signature", code],
    queryFn: () => getPublicSignature(code),
    retry: false,
  })

  const notFound = signature.error instanceof ApiError && signature.error.status === 404

  return (
    <AuthSplitLayout title="Verificación de firma" description="Datos de la firma registrada en el sistema de sílabos.">
      {signature.isPending ? (
        <div className="flex justify-center py-6">
          <Spinner aria-label="Consultando la firma" />
        </div>
      ) : notFound ? (
        <FeedbackAlert title="No existe una firma con este código" message="Revise que el enlace del código QR esté completo." />
      ) : signature.isError ? (
        <FeedbackAlert title="No se pudo consultar la firma" message="Intente de nuevo en unos minutos." />
      ) : (
        <div className="flex flex-col gap-4">
          <FeedbackAlert
            variant="default"
            title="Firma registrada"
            message={`Firmó como ${SIGNATURE_ROLE_LABELS[signature.data.role]} el ${formatDateDisplay(signature.data.signed_at)}`}
          />
          <dl className="rounded-lg border px-4">
            <Row label="Firmante">{signature.data.holder}</Row>
            <Row label="Sílabo">{`${signature.data.subject} (${signature.data.subject_code}), paralelo ${signature.data.parallel}`}</Row>
            <Row label="Carrera y periodo">{`${signature.data.career} · ${signature.data.period}`}</Row>
            <Row label="Entidad emisora del certificado">{signature.data.issuer}</Row>
            <Row label="Número de certificado">{signature.data.serial}</Row>
            <Row label="Certificado válido hasta">{formatDateDisplay(signature.data.certificate_valid_until, { dateStyle: "medium" })}</Row>
          </dl>
        </div>
      )}
    </AuthSplitLayout>
  )
}
