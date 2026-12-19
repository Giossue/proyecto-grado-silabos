const SOLID_SHADOW = {
    1: "shadow-elevation-1",
    2: "shadow-elevation-2",
    3: "shadow-elevation-3",
    4: "shadow-elevation-4",
};
const GLASS_SHADOW = {
    1: "[--surface-elevation:var(--elevation-1)]",
    2: "[--surface-elevation:var(--elevation-2)]",
    3: "[--surface-elevation:var(--elevation-3)]",
    4: "[--surface-elevation:var(--elevation-4)]",
};
/**
 * Clases de fondo, borde y sombra de una superficie flotante.
 * `outlined` añade el anillo sutil de los popups (ring-1 ring-foreground/10).
 */
export function surfaceClassName(surface = "solid", elevation = 2, { outlined = true } = {}) {
    if (surface === "glass") {
        return `surface-glass ${GLASS_SHADOW[elevation]}`;
    }
    return [
        "bg-popover",
        SOLID_SHADOW[elevation],
        outlined ? "ring-1 ring-foreground/10" : "",
    ]
        .filter(Boolean)
        .join(" ");
}
