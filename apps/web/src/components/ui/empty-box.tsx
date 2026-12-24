import { cn } from "cn"

const OUTLINE = "stroke-primary-readable"
const INSIDE = "fill-info-soft"
const FLIGHT = "stroke-navbar-border dark:stroke-sidebar-indicator"

/** Caja vacía con una mosca, en los colores de la UEB: lo que se ve donde no hay nada. Archivo original del usuario. */
export function EmptyBox({ className }: { className?: string }) {
  return (
    <svg data-slot="empty-box" aria-hidden="true" viewBox="90 54 273 234" fill="none" className={cn("h-auto w-40", className)}>
      <polygon points="94,274 128,266 325,266 359,274 310,284 143,284" className={INSIDE} />
      <g strokeWidth="2.5" strokeLinejoin="miter">
        <rect x="128" y="199" width="197.5" height="74" className="fill-card" />
        <path d="M128 199L161.5 172H292L325.5 199Z" className="fill-primary-readable/25" />
        <rect x="161.5" y="172" width="130.5" height="27" className={INSIDE} />
        <rect x="202" y="180.5" width="49.5" height="11" rx="5.5" className={cn("fill-card", OUTLINE)} />
        <path d="M128 199L161.5 172H292L325.5 199V273H128Z M128 199H325.5 M161.5 172V199 M292 172V199" className={OUTLINE} />
        <rect x="194" y="214" width="65.5" height="16" rx="8" className={cn(INSIDE, OUTLINE)} />
      </g>
      <path strokeWidth="2.5" strokeDasharray="8 5" d="M193 82C229 114 306 163 313 121C319 77 281 42 254 92C235 128 236 171 273 192" className={FLIGHT} />
      <g strokeWidth="1.8" transform="translate(181 71)" className={cn("fill-card", FLIGHT)}>
        <ellipse cx="-1.5" cy="-5" rx="3.6" ry="6.4" transform="rotate(28 -1.5 -5)" />
        <ellipse cx="5.5" cy="-2.5" rx="5.7" ry="3.4" transform="rotate(-28 5.5 -2.5)" />
        <ellipse cx="-4.5" cy="-.5" rx="8.5" ry="4" transform="rotate(40 -4.5 -.5)" />
      </g>
    </svg>
  )
}
