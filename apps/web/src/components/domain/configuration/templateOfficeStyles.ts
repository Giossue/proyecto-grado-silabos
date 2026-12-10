const HIDDEN_TABS: string[] = []

export const OFFICE_STYLES = HIDDEN_TABS.map((tab) => `.ribtab:has(a[data-tab="${tab}"]) { display: none !important; }`).join("\n")
