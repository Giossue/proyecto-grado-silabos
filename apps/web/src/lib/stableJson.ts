/** El mismo texto para el mismo contenido, sin importar el orden de las claves ni si una fila vacía llega como «{}» o como «[]». */
export const stableJson = (value: unknown): string =>
  JSON.stringify(value ?? null, (_key, item: unknown) =>
    item && typeof item === "object" && Object.keys(item).length === 0 ? [] : item && typeof item === "object" && !Array.isArray(item) ? Object.fromEntries(Object.entries(item).sort(([left], [right]) => left.localeCompare(right))) : item,
  )
