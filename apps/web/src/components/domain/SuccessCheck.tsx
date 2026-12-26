import "./SuccessCheck.css"

/** El visto de una acción terminada: entra girando y dibuja su trazo. */
export function SuccessCheck() {
  return (
    <span className="t-success-check" aria-hidden="true">
      <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" />
        <path d="m9 12 2 2 4-4" pathLength="20" />
      </svg>
    </span>
  )
}
