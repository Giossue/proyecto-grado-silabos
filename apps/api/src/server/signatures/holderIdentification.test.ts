// @vitest-environment node
import { webcrypto } from "node:crypto"
import * as asn1js from "asn1js"
import * as pkijs from "pkijs"
import { describe, expect, it } from "vitest"
import { certificateCedula, isValidCedula } from "./holderIdentification"

const engine = new pkijs.CryptoEngine({ name: "node", crypto: webcrypto as unknown as Crypto })
const VALID = "0102030400"
const OTHER_VALID = "1710034065"

async function certificate(subjectSerial: string | null, otherNames: string[] = []): Promise<pkijs.Certificate> {
  const keys = (await webcrypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair
  const cert = new pkijs.Certificate()
  cert.version = 2
  cert.serialNumber = new asn1js.Integer({ value: 7 })
  const entries: [string, string][] = [["2.5.4.3", "Docente de Prueba"], ...(subjectSerial === null ? [] : ([["2.5.4.5", subjectSerial]] as [string, string][]))]
  for (const [type, value] of entries) {
    cert.subject.typesAndValues.push(new pkijs.AttributeTypeAndValue({ type, value: new asn1js.Utf8String({ value }) }))
    cert.issuer.typesAndValues.push(new pkijs.AttributeTypeAndValue({ type, value: new asn1js.Utf8String({ value }) }))
  }
  cert.notBefore.value = new Date(Date.now() - 86_400_000)
  cert.notAfter.value = new Date(Date.now() + 86_400_000)
  if (otherNames.length > 0) {
    const names = new asn1js.Sequence({
      value: otherNames.map(
        (text, index) =>
          new asn1js.Constructed({
            idBlock: { tagClass: 3, tagNumber: 0 },
            value: [
              new asn1js.ObjectIdentifier({ value: `1.3.6.1.4.1.47286.102.3.${index + 1}` }),
              new asn1js.Constructed({ idBlock: { tagClass: 3, tagNumber: 0 }, value: [new asn1js.Utf8String({ value: text })] }),
            ],
          }),
      ),
    })
    cert.extensions = [new pkijs.Extension({ extnID: "2.5.29.17", critical: false, extnValue: names.toBER(false) })]
  }
  await cert.subjectPublicKeyInfo.importKey(keys.publicKey, engine)
  await cert.sign(keys.privateKey, "SHA-256", engine)
  return pkijs.Certificate.fromBER(cert.toSchema(true).toBER(false))
}

describe("isValidCedula", () => {
  it.each([VALID, OTHER_VALID])("acepta %s", (value) => expect(isValidCedula(value)).toBe(true))

  it.each(["", "123", "0102030406", "9902030405", "0162030405", "01020304050", "010203040a"])("rechaza «%s»", (value) => expect(isValidCedula(value)).toBe(false))
})

describe("certificateCedula", () => {
  it("la lee del número de serie del titular con el prefijo de la entidad", async () => {
    expect(certificateCedula(await certificate(`IDCEC-${VALID}`))).toBe(VALID)
  })

  it("la lee del número de serie sin prefijo", async () => {
    expect(certificateCedula(await certificate(VALID))).toBe(VALID)
  })

  it("la lee de los nombres alternativos cuando el titular no la trae", async () => {
    expect(certificateCedula(await certificate(null, ["PERSONA NATURAL", OTHER_VALID]))).toBe(OTHER_VALID)
  })

  it("ignora números de diez dígitos que no son una cédula válida", async () => {
    expect(certificateCedula(await certificate("TINEC-1234567890001", ["1234567890"]))).toBeNull()
  })

  it("da null cuando el certificado no trae ninguna", async () => {
    expect(certificateCedula(await certificate(null))).toBeNull()
  })
})
