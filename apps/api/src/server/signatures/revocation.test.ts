// @vitest-environment node
import { webcrypto } from "node:crypto"
import * as asn1js from "asn1js"
import * as pkijs from "pkijs"
import { beforeAll, describe, expect, it } from "vitest"
import { certificateRevocation, crlUrls, isPublicAddress, ocspUrls, revocationMode, type RevocationFetcher } from "./revocation"

const engine = new pkijs.CryptoEngine({ name: "node", crypto: webcrypto as unknown as Crypto })
const ALGORITHM = { name: "ECDSA", namedCurve: "P-256" }
const OCSP_URL = "http://ocsp.entidad.test/"
const CRL_URL = "http://crl.entidad.test/lista.crl"
const now = Math.floor(Date.now() / 1000)

type Party = { certificate: pkijs.Certificate; privateKey: CryptoKey }

function name(common: string): pkijs.RelativeDistinguishedNames {
  const result = new pkijs.RelativeDistinguishedNames()
  result.typesAndValues.push(new pkijs.AttributeTypeAndValue({ type: "2.5.4.3", value: new asn1js.Utf8String({ value: common }) }))
  return result
}

function accessInfo(): pkijs.Extension {
  const info = new pkijs.InfoAccess({
    accessDescriptions: [new pkijs.AccessDescription({ accessMethod: "1.3.6.1.5.5.7.48.1", accessLocation: new pkijs.GeneralName({ type: 6, value: OCSP_URL }) })],
  })
  return new pkijs.Extension({ extnID: "1.3.6.1.5.5.7.1.1", critical: false, extnValue: info.toSchema().toBER(false) })
}

function authorityConstraints(): pkijs.Extension {
  return new pkijs.Extension({ extnID: "2.5.29.19", critical: true, extnValue: new pkijs.BasicConstraints({ cA: true }).toSchema().toBER(false) })
}

function distributionPoints(): pkijs.Extension {
  const points = new pkijs.CRLDistributionPoints({
    distributionPoints: [new pkijs.DistributionPoint({ distributionPoint: [new pkijs.GeneralName({ type: 6, value: CRL_URL })] })],
  })
  return new pkijs.Extension({ extnID: "2.5.29.31", critical: false, extnValue: points.toSchema().toBER(false) })
}

async function party(common: string, serial: number, issuer: Party | null, extensions: pkijs.Extension[] = []): Promise<Party> {
  const keys = (await webcrypto.subtle.generateKey(ALGORITHM, true, ["sign", "verify"])) as CryptoKeyPair
  const certificate = new pkijs.Certificate()
  certificate.version = 2
  certificate.serialNumber = new asn1js.Integer({ value: serial })
  certificate.subject = name(common)
  certificate.issuer = issuer ? issuer.certificate.subject : name(common)
  certificate.notBefore.value = new Date((now - 86_400) * 1000)
  certificate.notAfter.value = new Date((now + 86_400) * 1000)
  certificate.extensions = extensions
  await certificate.subjectPublicKeyInfo.importKey(keys.publicKey, engine)
  await certificate.sign(issuer?.privateKey ?? keys.privateKey, "SHA-256", engine)
  return { certificate: pkijs.Certificate.fromBER(certificate.toSchema(true).toBER(false)), privateKey: keys.privateKey }
}

async function crl(authority: Party, revokedSerials: number[], nextUpdateSeconds: number): Promise<Uint8Array> {
  const list = new pkijs.CertificateRevocationList()
  list.issuer = authority.certificate.subject
  list.thisUpdate = new pkijs.Time({ value: new Date((now - 3600) * 1000) })
  list.nextUpdate = new pkijs.Time({ value: new Date((now + nextUpdateSeconds) * 1000) })
  list.revokedCertificates = revokedSerials.map(
    (serial) => new pkijs.RevokedCertificate({ userCertificate: new asn1js.Integer({ value: serial }), revocationDate: new pkijs.Time({ value: new Date((now - 60) * 1000) }) }),
  )
  await list.sign(authority.privateKey, "SHA-256", engine)
  return new Uint8Array(list.toSchema(true).toBER(false))
}

function certStatus(status: 0 | 1 | 2): asn1js.BaseBlock {
  if (status === 1) return new asn1js.Constructed({ idBlock: { tagClass: 3, tagNumber: 1 }, value: [new asn1js.GeneralizedTime({ valueDate: new Date((now - 60) * 1000) })] })
  return new asn1js.Primitive({ idBlock: { tagClass: 3, tagNumber: status }, lenBlock: { length: 0 } })
}

async function ocsp(authority: Party, leaf: Party, status: 0 | 1 | 2): Promise<Uint8Array> {
  const request = new pkijs.OCSPRequest()
  await request.createForCertificate(leaf.certificate, { hashAlgorithm: "SHA-256", issuerCertificate: authority.certificate }, engine)
  const single = new pkijs.SingleResponse({
    certID: request.tbsRequest.requestList[0]!.reqCert,
    certStatus: certStatus(status),
    thisUpdate: new Date((now - 60) * 1000),
  })
  const basic = new pkijs.BasicOCSPResponse()
  basic.tbsResponseData.responderID = authority.certificate.subject
  basic.tbsResponseData.producedAt = new Date()
  basic.tbsResponseData.responses.push(single)
  await basic.sign(authority.privateKey, "SHA-256", engine)
  const response = new pkijs.OCSPResponse({
    responseStatus: new asn1js.Enumerated({ value: 0 }),
    responseBytes: new pkijs.ResponseBytes({ responseType: "1.3.6.1.5.5.7.48.1.1", response: new asn1js.OctetString({ valueHex: basic.toSchema().toBER(false) }) }),
  })
  return new Uint8Array(response.toSchema().toBER(false))
}

let authority: Party
let leaf: Party

beforeAll(async () => {
  authority = await party("Entidad de prueba", 1, null, [authorityConstraints()])
  leaf = await party("Docente de prueba", 4242, authority, [accessInfo(), distributionPoints()])
})

const answering = (answers: Record<string, Uint8Array | null>): RevocationFetcher => async (url) => answers[url] ?? null

describe("direcciones del certificado", () => {
  it("lee la del servicio OCSP y la de la lista CRL", () => {
    expect(ocspUrls(leaf.certificate)).toEqual([OCSP_URL])
    expect(crlUrls(leaf.certificate)).toEqual([CRL_URL])
  })

  it("no devuelve nada cuando el certificado no las trae", () => {
    expect(ocspUrls(authority.certificate)).toEqual([])
    expect(crlUrls(authority.certificate)).toEqual([])
  })
})

describe("certificateRevocation por OCSP", () => {
  it.each([
    [0, "good"],
    [1, "revoked"],
    [2, "unknown"],
  ] as const)("respuesta %i da %s", async (code, expected) => {
    const fetcher = answering({ [OCSP_URL]: await ocsp(authority, leaf, code) })

    expect(await certificateRevocation(leaf.certificate, authority.certificate, fetcher, now)).toBe(expected)
  })

  it("no confía en una respuesta firmada por otra entidad", async () => {
    const other = await party("Otra entidad", 9, null, [authorityConstraints()])
    const fetcher = answering({ [OCSP_URL]: await ocsp(other, leaf, 0) })

    expect(await certificateRevocation(leaf.certificate, authority.certificate, fetcher, now)).toBe("unknown")
  })
})

describe("certificateRevocation por CRL", () => {
  it("da revocado cuando el número de serie está en la lista", async () => {
    const fetcher = answering({ [CRL_URL]: await crl(authority, [4242], 3600) })

    expect(await certificateRevocation(leaf.certificate, authority.certificate, fetcher, now)).toBe("revoked")
  })

  it("da bueno cuando la lista vigente no lo incluye", async () => {
    const fetcher = answering({ [CRL_URL]: await crl(authority, [7], 3600) })

    expect(await certificateRevocation(leaf.certificate, authority.certificate, fetcher, now)).toBe("good")
  })

  it("no se fía de una lista vencida", async () => {
    const fetcher = answering({ [CRL_URL]: await crl(authority, [], -10) })

    expect(await certificateRevocation(leaf.certificate, authority.certificate, fetcher, now)).toBe("unknown")
  })

  it("no se fía de una lista firmada por otra entidad", async () => {
    const other = await party("Otra entidad", 9, null, [authorityConstraints()])
    const fetcher = answering({ [CRL_URL]: await crl(other, [4242], 3600) })

    expect(await certificateRevocation(leaf.certificate, authority.certificate, fetcher, now)).toBe("unknown")
  })

  it("da desconocido cuando no hay respuesta ni lista", async () => {
    expect(await certificateRevocation(leaf.certificate, authority.certificate, answering({}), now)).toBe("unknown")
  })

  it("usa la lista cuando el servicio OCSP no responde", async () => {
    const fetcher = answering({ [CRL_URL]: await crl(authority, [4242], 3600) })

    expect(await certificateRevocation(leaf.certificate, authority.certificate, fetcher, now)).toBe("revoked")
  })

  it("sigue con la lista cuando el fetcher falla", async () => {
    const list = await crl(authority, [], 3600)
    const fetcher: RevocationFetcher = async (url) => {
      if (url === OCSP_URL) throw new Error("sin red")
      return list
    }

    expect(await certificateRevocation(leaf.certificate, authority.certificate, fetcher, now)).toBe("good")
  })
})

describe("revocationMode", () => {
  it("en producción comprueba sin exigir, y fuera de producción no comprueba", () => {
    expect(revocationMode(undefined, true)).toBe("best_effort")
    expect(revocationMode("", false)).toBe("off")
  })

  it("acepta los tres modos y rechaza cualquier otro", () => {
    expect(revocationMode(" Required ", true)).toBe("required")
    expect(revocationMode("off", true)).toBe("off")
    expect(() => revocationMode("siempre", true)).toThrow()
  })
})

describe("isPublicAddress", () => {
  it.each(["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fe80::1", "fd00::1", "::ffff:10.0.0.1", "nombre"])("rechaza %s", (address) => {
    expect(isPublicAddress(address)).toBe(false)
  })

  it.each(["8.8.8.8", "190.15.1.1", "172.32.0.1", "2001:4860:4860::8888"])("acepta %s", (address) => {
    expect(isPublicAddress(address)).toBe(true)
  })
})
