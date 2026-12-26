import { getSignatureAuthorities } from "@/api/signatureAuthorities"

export const signatureAuthoritiesKey = ["signature-authorities"] as const

export const signatureAuthoritiesQuery = () => ({ queryKey: signatureAuthoritiesKey, queryFn: getSignatureAuthorities })
