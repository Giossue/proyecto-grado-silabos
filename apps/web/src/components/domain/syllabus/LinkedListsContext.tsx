"use client"

import { createContext, useCallback, useContext, type ReactNode } from "react"
import { blockDefinition } from "@/lib/blocks/runtime"
import { documentEntries, schemaAt, splitLinkId } from "@silabos/shared/lib/blocks/linkedLists"
import { nodesOfType, type DocumentNode } from "@silabos/shared/lib/templateDocument"

/** The list another one follows: its number of entries (written or not) and its name. */
export type LinkedList = { count: number; title: string }
export type LinkedListField = { key: string; document: () => DocumentNode | null | undefined }

const NO_LIST = (): LinkedList | null => null
const LinkedListsContext = createContext<(id: string) => LinkedList | null>(NO_LIST)

export function LinkedListsProvider({ fields, children }: { fields: readonly LinkedListField[]; children: ReactNode }) {
  const lookup = useCallback(
    (id: string): LinkedList | null => {
      const link = splitLinkId(id)
      const document = link ? fields.find((field) => field.key === link.fieldKey)?.document() : null
      if (!link || !document) return null
      for (const node of nodesOfType(document, "documentBlock")) {
        const schema = schemaAt(blockDefinition(node.attrs?.kind)?.value ?? {}, link.path)
        if (schema) return { count: documentEntries(document, link.path).length, title: schema.title ?? link.path.split(".").at(-1) ?? "" }
      }
      return null
    },
    [fields],
  )
  return <LinkedListsContext.Provider value={lookup}>{children}</LinkedListsContext.Provider>
}

export const useLinkedList = (): ((id: string) => LinkedList | null) => useContext(LinkedListsContext)
