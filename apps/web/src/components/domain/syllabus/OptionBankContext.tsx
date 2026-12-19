"use client"

import { createContext, useContext, useMemo, type ReactNode } from "react"
import { optionGroupsForTarget, optionsForTarget, type OptionBankEntry, type OptionGroup } from "@silabos/shared/lib/optionBank"

type OptionBank = readonly OptionBankEntry[]

const NO_BANK: OptionBankEntry[] = []
const NO_OPTIONS: string[] = []
const NO_GROUPS: OptionGroup[] = []

const BankContext = createContext<OptionBank>(NO_BANK)
const FieldKeyContext = createContext<string | null>(null)

export function OptionBankProvider({ bank, children }: { bank: OptionBank; children: ReactNode }) {
  return <BankContext.Provider value={bank}>{children}</BankContext.Provider>
}

export function OptionFieldProvider({ fieldKey, children }: { fieldKey: string; children: ReactNode }) {
  return <FieldKeyContext.Provider value={fieldKey}>{children}</FieldKeyContext.Provider>
}

export function useFieldOptions(): readonly string[] {
  const bank = useContext(BankContext)
  const fieldKey = useContext(FieldKeyContext)
  return useMemo(() => (fieldKey === null || bank.length === 0 ? NO_OPTIONS : optionsForTarget(bank, fieldKey)), [bank, fieldKey])
}

export function useFieldOptionGroups(): readonly OptionGroup[] {
  const bank = useContext(BankContext)
  const fieldKey = useContext(FieldKeyContext)
  return useMemo(() => (fieldKey === null || bank.length === 0 ? NO_GROUPS : optionGroupsForTarget(bank, fieldKey)), [bank, fieldKey])
}
