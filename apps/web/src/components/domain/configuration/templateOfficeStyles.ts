const HIDDEN_TABS = ["draw", "review", "protect"]
const FILE_ENTRIES = ["print", "protect", "info", "settings", "suggest"]
const DOWNLOADS = { docx: 65, pdf: 513 }

const keptDownloads = Object.values(DOWNLOADS).map((format) => `[format="${format}"]`).join(", ")
const HIDDEN_PARTS = [
  ".btn-current-user",
  "#rib-doc-name",
  ...FILE_ENTRIES.map((entry) => `#fm-btn-${entry}`),
  "#file-menu-panel .devider:not(.devider-small)",
  `#panel-saveas .format-item:not(:has(${keptDownloads}))`,
  "#panel-saveas .divider",
]

export const OFFICE_STYLES = [...HIDDEN_TABS.map((tab) => `.ribtab:has(a[data-tab="${tab}"])`), ...HIDDEN_PARTS].map((part) => `${part} { display: none !important; }`).join("\n")
