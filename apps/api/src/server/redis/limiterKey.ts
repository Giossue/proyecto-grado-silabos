import { createHash } from "node:crypto"

const LONGEST = 200

/** El correo lo escribe quien envía: una clave larga se guarda resumida para que no llene Redis. */
export const limiterKey = (key: string): string => (key.length <= LONGEST ? key : `${key.slice(0, 40)}#${createHash("sha256").update(key).digest("hex")}`)
