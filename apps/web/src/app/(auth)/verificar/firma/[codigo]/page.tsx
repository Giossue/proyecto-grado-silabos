"use client"

import { useQuery } from "@tanstack/react-query"
import { useParams } from "next/navigation"
import type { CSSProperties, ReactNode } from "react"
import { getPublicSignature, SIGNATURE_ROLE_LABELS } from "@/api/signatures"
import { ApiError } from "@/api/client"
import { formatDateDisplay } from "@/lib/dateDisplay"

/**
 * Esta página es pública y se ve igual que la verificación de firma de Trayecto Académico (misma hoja de estilos, medidas y colores),
 * siempre clara y con su propia letra, sin importar el tema de la app.
 */
const COLORS = { valid: "#28a745", invalid: "#dc3545" } as const

const page: CSSProperties = { minHeight: "100svh", margin: 0, background: "#f4f6f9", fontFamily: "Arial, Helvetica, sans-serif", color: "#333", lineHeight: "normal" }
const container: CSSProperties = { maxWidth: 640, margin: "0 auto", padding: "24px 16px" }
const card: CSSProperties = { background: "#fff", borderRadius: 8, boxShadow: "0 1px 4px rgba(0,0,0,.12)", overflow: "hidden" }
const header: CSSProperties = { textAlign: "center", padding: "20px 16px 12px", borderBottom: "1px solid #eee" }
const status: CSSProperties = { textAlign: "center", padding: "24px 16px" }
const icon: CSSProperties = { width: 64, height: 64, borderRadius: "50%", margin: "0 auto 12px", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 36, color: "#fff" }
const heading: CSSProperties = { fontSize: 22, margin: "0 0 6px", fontWeight: "bold", fontFamily: "inherit" }
const lead: CSSProperties = { margin: 0, color: "#666", fontSize: 14 }
const table: CSSProperties = { width: "100%", borderCollapse: "collapse", fontSize: 14 }
const cell: CSSProperties = { padding: "10px 16px", borderTop: "1px solid #eee", verticalAlign: "top", textAlign: "left", fontWeight: "normal" }
const label: CSSProperties = { ...cell, width: "38%", color: "#555", fontWeight: "bold", background: "#fafafa" }
const hash: CSSProperties = { ...cell, fontFamily: "monospace", fontSize: 11, wordBreak: "break-all" }
const note: CSSProperties = { fontSize: 12, color: "#777", padding: "12px 16px 16px", textAlign: "center", borderTop: "1px solid #eee", margin: 0 }
const footer: CSSProperties = { textAlign: "center", fontSize: 12, color: "#999", marginTop: 16 }

function Row({ name, children, code = false }: { name: string; children: string; code?: boolean }) {
  return (
    <tr>
      <th scope="row" style={label}>
        {name}
      </th>
      <td style={code ? hash : cell}>{children}</td>
    </tr>
  )
}

function Status({ valid, title, children }: { valid: boolean; title: string; children: ReactNode }) {
  const color = valid ? COLORS.valid : COLORS.invalid
  return (
    <div style={status}>
      <div style={{ ...icon, background: color }} aria-hidden="true">
        {valid ? "✓" : "✕"}
      </div>
      <h1 style={{ ...heading, color }}>{title}</h1>
      <p style={lead}>{children}</p>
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
  const data = signature.data

  return (
    <main id="contenido" tabIndex={-1} style={{ ...page, outline: "none" }}>
      <div style={container}>
        <div style={card}>
          <div style={header}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-ueb-verificacion.png" alt="Universidad Estatal de Bolívar" style={{ maxWidth: 220, height: "auto", display: "inline-block", verticalAlign: "middle" }} />
          </div>
          {signature.isPending ? (
            <p role="status" style={{ ...lead, padding: "40px 16px", textAlign: "center" }}>
              Consultando la firma…
            </p>
          ) : notFound ? (
            <Status valid={false} title="Firma no encontrada">
              No existe una firma con este código. Revise que el enlace del código QR esté completo.
            </Status>
          ) : signature.isError || !data ? (
            <Status valid={false} title="No se pudo consultar la firma">
              Intente de nuevo en unos minutos.
            </Status>
          ) : (
            <>
              <Status valid title="Firma válida">
                {`Firma electrónica de ${SIGNATURE_ROLE_LABELS[data.role]} registrada en el Sistema de Sílabos de la Universidad Estatal de Bolívar.`}
              </Status>
              <table style={table}>
                <tbody>
                  <Row name="Firmado por">{data.holder}</Row>
                  {data.holder_identification ? <Row name="Cédula">{data.holder_identification}</Row> : null}
                  <Row name="Firmó como">{SIGNATURE_ROLE_LABELS[data.role]}</Row>
                  <Row name="Sílabo">{`${data.subject} (${data.subject_code}), paralelo ${data.parallel}`}</Row>
                  <Row name="Carrera y periodo">{`${data.career} · ${data.period}`}</Row>
                  <Row name="Firmado el">{formatDateDisplay(data.signed_at, { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).replace(",", "")}</Row>
                  <Row name="Código de verificación" code>
                    {data.code}
                  </Row>
                </tbody>
              </table>
              <p style={note}>Firma electrónica registrada en el Sistema de Sílabos (UEB) con el certificado de firma del usuario.</p>
            </>
          )}
        </div>
        <div style={footer}>Copyright © {new Date().getFullYear()} Universidad Estatal de Bolívar - Dirección de TICs</div>
      </div>
    </main>
  )
}
