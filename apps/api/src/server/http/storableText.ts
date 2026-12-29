const UNSTORABLE = /[\0\p{Cs}]/gu

export function storableText(value: string): string {
  return value.replace(UNSTORABLE, "")
}
