import * as client from "openid-client"
import type { EnabledKeycloakSettings } from "./keycloak.config"

export type KeycloakFlow = { verifier: string; state: string; nonce: string }

export type KeycloakIdentity = { email: string | null; name: string | null; uid: string | null; groups: string[]; idToken: string | null }

export interface KeycloakOidc {
  authorization(): Promise<{ url: URL; flow: KeycloakFlow }>
  identity(callback: URL, flow: KeycloakFlow): Promise<KeycloakIdentity>
  endSession(idToken: string): Promise<URL>
}

// Datos que se piden a Keycloak: identidad (openid), correo y perfil (nombre).
export const SCOPE = "openid email profile"

// El realm de la UEB manda email_verified: false en cuentas institucionales reales, así que se usa el correo tal como llega.
const emailOf = (claims: Record<string, unknown> | undefined): string | null => {
  if (!claims) return null
  return typeof claims.email === "string" && claims.email.trim() !== "" ? claims.email : null
}

export function keycloakOidc(settings: EnabledKeycloakSettings): KeycloakOidc {
  let discovered: Promise<client.Configuration> | null = null
  const configuration = () =>
    (discovered ??= client.discovery(settings.issuer, settings.clientId, settings.clientSecret).catch((error: unknown) => {
      discovered = null
      throw error
    }))

  return {
    // Paso 1: arma el enlace al login de la UEB.
    // PKCE (verifier/challenge), state y nonce son valores aleatorios que impiden robar o reutilizar el código de acceso.
    async authorization() {
      const flow = { verifier: client.randomPKCECodeVerifier(), state: client.randomState(), nonce: client.randomNonce() }
      const url = client.buildAuthorizationUrl(await configuration(), {
        redirect_uri: settings.redirectUri,
        scope: SCOPE,
        code_challenge: await client.calculatePKCECodeChallenge(flow.verifier),
        code_challenge_method: "S256",
        state: flow.state,
        nonce: flow.nonce,
      })
      return { url, flow }
    },
    // Paso 2: al volver de la UEB, cambia el código por los tokens enviando el client_secret.
    // Valida que state, nonce y PKCE coincidan con los del paso 1 y que el token esté firmado por Keycloak.
    async identity(callback, flow) {
      const config = await configuration()
      const tokens = await client.authorizationCodeGrant(config, callback, {
        pkceCodeVerifier: flow.verifier,
        expectedState: flow.state,
        expectedNonce: flow.nonce,
        idTokenExpected: true,
      })
      const claims = tokens.claims()
      let source: Record<string, unknown> | undefined = claims
      let email = emailOf(source)
      if (claims && claims.email_verified !== false && tokens.access_token && (email === null || claims.email_verified === undefined)) {
        const info = await Promise.resolve().then(() => client.fetchUserInfo(config, tokens.access_token!, claims.sub)).catch((error: unknown) => {
          if (email === null) throw error
          return null
        })
        if (info && email === null) {
          source = info
          email = emailOf(info)
        } else if (info && email && info.email_verified === true && emailOf(info)?.trim().toLowerCase() === email.trim().toLowerCase()) {
          source = { ...claims, ...info, email }
        }
      }
      // Solo se usan el correo y el nombre del token. Los grupos de la UEB (claim rol) no dan permisos aquí.
      const name = typeof source?.name === "string" ? source.name.trim().replace(/\s+/g, " ").slice(0, 255) : ""
      // Grupos de la UEB que Keycloak manda en el claim `rol` (por ejemplo /D_Titulares o /E_Pregrado).
      const rol = source?.rol ?? claims?.rol
      const groups = Array.isArray(rol) ? rol.filter((group): group is string => typeof group === "string") : []
      const uid = source?.uid ?? claims?.uid
      return { email, name: name || null, uid: typeof uid === "string" && uid.trim() !== "" ? uid.trim() : null, groups, idToken: tokens.id_token ?? null }
    },
    async endSession(idToken) {
      return client.buildEndSessionUrl(await configuration(), {
        id_token_hint: idToken,
        post_logout_redirect_uri: settings.postLogoutRedirectUri,
        client_id: settings.clientId,
      })
    },
  }
}
