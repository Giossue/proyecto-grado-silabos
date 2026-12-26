import { api } from "@/api/client"

export type AuthorityState = "vigente" | "por_vencer" | "vencida"
export type AuthorityEntity = { name: string; certificates: number; valid_to: string; state: AuthorityState }
export type ChangedAuthority = { entity: string; name: string }
export type SignatureAuthorities = {
  entities: AuthorityEntity[]
  checked_at: string | null
  failed_at: string | null
  missing: ChangedAuthority[]
  withdrawn: ChangedAuthority[]
}

export const getSignatureAuthorities = (): Promise<SignatureAuthorities> => api<SignatureAuthorities>("/admin/signature-authorities")

export const checkSignatureAuthorities = (): Promise<SignatureAuthorities> => api<SignatureAuthorities>("/admin/signature-authorities/check", { method: "POST" })
