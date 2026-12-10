const HIDDEN_TABS = ["draw", "review", "protect"]
const HIDDEN_PARTS = [".btn-current-user"]

export const OFFICE_STYLES = [...HIDDEN_TABS.map((tab) => `.ribtab:has(a[data-tab="${tab}"])`), ...HIDDEN_PARTS].map((part) => `${part} { display: none !important; }`).join("\n")
