import { signingStatement } from "../syllabus/snapshotDocuments"
import { SignatureRejected, verifyCmsSignature, type SignatureSettings, type SignerCertificate } from "./cmsVerifier"
import type { DecisionSignature } from "./decisionSignature"

export type SignatureRow = {
  syllabusId: string
  revisionId: string
  role: string
  userId: string
  statement: string
  cms: string
  holder: string
  serial: string
  issuer: string
  validTo: number
  signedAt: number
  /** El día que el firmante eligió (AAAA-MM-DD), si la firma lo pide. */
  signedOn?: string | null
}

export interface SignatureTx {
  signed(syllabusId: string, role: string, revisionId?: string): Promise<boolean>
  accountIdNumber?(userId: string): Promise<string | null>
  insertSignature(row: SignatureRow): Promise<string>
}

export type SignedRevision = { id: string; syllabusId: string; number: number; fingerprint: string }
export type Signer = { id: string; name: string }
export type DecisionToSign = { revision: SignedRevision; role: string; signature: DecisionSignature | null; actor: Signer; now: number; signedOn?: string | null }
export type Verifier = (content: string, signature: string, settings: SignatureSettings) => Promise<SignerCertificate>

export async function signatureRequired(tx: Pick<SignatureTx, "signed">, syllabusId: string, role: string, revisionId?: string): Promise<boolean> {
  return !(await tx.signed(syllabusId, role, revisionId))
}

async function assertHolderIsAccount(tx: SignatureTx, userId: string, certificate: SignerCertificate, settings: SignatureSettings): Promise<void> {
  const mode = settings.holderCheck ?? "off"
  if (mode === "off") return
  const registered = (await tx.accountIdNumber?.(userId)) ?? null
  if (registered === null) {
    if (mode === "required") throw new SignatureRejected("Su cuenta no tiene cédula registrada. Solicite el registro a Administración.")
    return
  }
  if ((certificate.idNumber ?? null) === null) throw new SignatureRejected("El certificado no contiene la cédula de su titular.")
  if (certificate.idNumber !== registered) throw new SignatureRejected("La cédula del certificado no coincide con la de su cuenta. Firme con su propio certificado.")
}

export async function signDecision(
  tx: SignatureTx,
  decision: DecisionToSign,
  settings: SignatureSettings,
  verify: Verifier = verifyCmsSignature,
): Promise<string | null> {
  const { revision, role, signature, actor } = decision
  if (!(await signatureRequired(tx, revision.syllabusId, role, revision.id))) return null
  if (signature === null) throw new SignatureRejected("Firme con su firma electrónica.")
  const expected = signingStatement(revision.syllabusId, role, revision.fingerprint)
  if (expected !== signature.statement) throw new SignatureRejected("La declaración firmada no corresponde. Vuelva a firmar.")
  const certificate = await verify(expected, signature.cms, settings)
  await assertHolderIsAccount(tx, actor.id, certificate, settings)
  const id = await tx.insertSignature({
    syllabusId: revision.syllabusId,
    revisionId: revision.id,
    role,
    userId: actor.id,
    statement: expected,
    cms: signature.cms.replace(/[ \t\n\v\f\r]+/g, ""),
    holder: certificate.holder,
    serial: certificate.serial,
    issuer: certificate.issuer,
    validTo: certificate.validTo,
    signedAt: decision.now,
    signedOn: decision.signedOn ?? null,
  })
  return id
}
