/**
 * Quita de los extremos los caracteres de `edge`. Avanza desde cada lado: `replace(/[…]+$/)` vuelve a empezar en cada
 * carácter y con un texto de miles de espacios deja trabado el servidor.
 */
export const trimEnds = (value: string, edge: string, { start = true }: { start?: boolean } = {}): string => {
  let from = 0
  let to = value.length
  while (start && from < to && edge.includes(value[from]!)) from += 1
  while (to > from && edge.includes(value[to - 1]!)) to -= 1
  return value.slice(from, to)
}
