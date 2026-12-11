const HIDDEN_TABS = ["draw", "links", "review", "protect"]
const FILE_ENTRIES = ["print", "protect", "info", "settings", "suggest"]
const BUTTONS = [
  "#slot-btn-copystyle",
  "#slot-btn-direction",
  "#slot-btn-instext",
  "#slot-btn-instextart",
  "#slot-btn-dropcap",
  ".slot-insertdatetime",
  "#slot-btn-text-from-file",
  ".slot-insertfield",
  "#slot-btn-insequation",
  "#slot-btn-controls",
  "#slot-btn-hyphenation",
  "#slot-img-group",
  "#slot-shapes-merge",
  "#slot-btn-watermark",
  "#slot-btn-pagecolor",
  "#slot-btn-colorschemas",
]
const EMPTY_GROUPS = ["#slot-btn-instext", "#slot-btn-controls", "#slot-btn-watermark", "#slot-btn-colorschemas"]
const DOWNLOADS = { docx: 65, pdf: 513 }

const keptDownloads = Object.values(DOWNLOADS).map((format) => `[format="${format}"]`).join(", ")
const HIDDEN_PARTS = [
  ".btn-current-user",
  "#rib-doc-name",
  ".toolbar .logo",
  ...BUTTONS,
  ...EMPTY_GROUPS.flatMap((button) => [`.group:has(> ${button})`, `.separator:has(+ .group > ${button})`]),
  ...FILE_ENTRIES.map((entry) => `#fm-btn-${entry}`),
  "#file-menu-panel .devider:not(.devider-small)",
  `#panel-saveas .format-item:not(:has(${keptDownloads}))`,
  "#panel-saveas .divider",
]

export const OFFICE_STYLES = [...HIDDEN_TABS.map((tab) => `.ribtab:has(a[data-tab="${tab}"])`), ...HIDDEN_PARTS].map((part) => `${part} { display: none !important; }`).join("\n")
