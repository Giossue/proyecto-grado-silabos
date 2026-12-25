import { cn } from "cn"

/** Persona con un candado, en los colores de la UEB y con el trazo de `EmptyBox`: la cuenta no tiene acceso. Archivo original del usuario. */
export function RestrictedAccess({ className }: { className?: string }) {
  return (
    <svg data-slot="restricted-access" aria-hidden="true" viewBox="5 20 390 358" fill="none" className={cn("h-auto w-40", className)}>
      <ellipse cx="200" cy="354" rx="191" ry="21" className="fill-info-soft" />
      <g strokeWidth="3.75" strokeLinejoin="round" className="stroke-primary-readable">
        <path d="M30 337Q23 337 23 330V298C23 230 85 177 160 177S297 230 297 298V337Z" className="fill-card" />
        <path d="M30 337Q23 337 23 330V298C23 230 85 177 160 177S297 230 297 298V337Z" className="fill-primary-readable/25" />
        <circle cx="160" cy="105" r="77.5" className="fill-card" />
        <circle cx="160" cy="105" r="77.5" className="fill-primary-readable/25" />
        <path d="M232 225V198A60.5 60.5 0 0 1 353 198V225H325V198A32.5 32.5 0 0 0 260 198V225Z" className="fill-info-soft" />
        <rect x="206" y="218" width="173" height="134" rx="22" className="fill-card" />
      </g>
      <path d="M284 289A20 20 0 1 1 301 289L303 314Q303 320 292.5 320T282 314Z" className="fill-navbar-border dark:fill-sidebar-indicator" />
    </svg>
  )
}
