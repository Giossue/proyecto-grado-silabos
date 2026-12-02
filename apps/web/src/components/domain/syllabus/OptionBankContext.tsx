"use client"

import { createContext, useCallback, useContext, type ReactNode } from "react"
import { blockColumnPath, optionsForTarget, optionTargetId, type OptionBankEntry } from "@silabos/shared/lib/optionBank"

type OptionBank = readonly OptionBankEntry[]
type BlockPath = ReadonlyArray<string | number>

const NO_BANK: OptionBankEntry[] = []
const NO_OPTIONS: string[] = []

const BankContext = createContext<OptionBank>(NO_BANK)
const FieldKeyContext = createContext<string | null>(null)

export function OptionBankProvider({ bank, children }: { bank: OptionBank; children: ReactNode }) {
  return <BankContext.Provider value={bank}>{children}</BankContext.Provider>
}

export function OptionFieldProvider({ fieldKey, children }: { fieldKey: string; children: ReactNode }) {
  return <FieldKeyContext.Provider value={fieldKey}>{children}</FieldKeyContext.Provider>
}

export function useOptionsFor(): (path?: BlockPath) => string[] {
  const bank = useContext(BankContext)
  const fieldKey = useContext(FieldKeyContext)
  return useCallback(
    (path?: BlockPath) => (fieldKey === null || bank.length === 0 ? NO_OPTIONS : optionsForTarget(bank, optionTargetId(fieldKey, path === undefined ? undefined : blockColumnPath(path)))),
    [bank, fieldKey],
  )
}
