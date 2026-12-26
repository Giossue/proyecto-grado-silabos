import "./ToastIcon.css"

/** Los mismos dibujos de lucide, separados en el contorno y el trazo que se dibuja. */
const SHAPES = {
  success: {
    outline: <circle cx="12" cy="12" r="10" />,
    marks: ["M8 12l2.5 2.5L16 9"],
  },
  info: {
    outline: <circle cx="12" cy="12" r="10" />,
    marks: ["M12 16v-4", "M12 8h.01"],
  },
  warning: {
    outline: <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" />,
    marks: ["M12 9v4", "M12 17h.01"],
  },
  error: {
    outline: (
      <path d="M2.586 16.726A2 2 0 0 1 2 15.312V8.688a2 2 0 0 1 .586-1.414l4.688-4.688A2 2 0 0 1 8.688 2h6.624a2 2 0 0 1 1.414.586l4.688 4.688A2 2 0 0 1 22 8.688v6.624a2 2 0 0 1-.586 1.414l-4.688 4.688a2 2 0 0 1-1.414.586H8.688a2 2 0 0 1-1.414-.586z" />
    ),
    marks: ["m15 9-6 6", "m9 9 6 6"],
  },
}

/** El ícono de un aviso: entra girando y dibuja su trazo. */
export function ToastIcon({ kind }: { kind: keyof typeof SHAPES }) {
  const { outline, marks } = SHAPES[kind]
  return (
    <span className="t-toast-icon" data-kind={kind} aria-hidden="true">
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {outline}
        {marks.map((d) => (
          <path key={d} className="t-toast-mark" d={d} pathLength="20" />
        ))}
      </svg>
    </span>
  )
}
