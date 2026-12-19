/**
 * Superficie de los componentes flotantes (Popover, menús, Dialog, Sheet…).
 * - "solid": fondo opaco con sombra de la escala de elevación. Valor por defecto de Dialog, AlertDialog, Sheet y Drawer.
 * - "glass": cristal translúcido con blur y borde de luz. Úsalo solo sobre un
 *   fondo con profundidad (imágenes, color); en alto contraste, con
 *   prefers-reduced-transparency o sin soporte de backdrop-filter es opaco.
 *   Valor por defecto de los paneles desplegables (Popover, HoverCard,
 *   DropdownMenu, ContextMenu, Select, Combobox): equivale a
 *   `menuColor: "default-translucent"` de shadcn (components.json).
 */
export type Surface = "solid" | "glass";
/** Escala de elevación: 1 tarjeta, 2 menú/popover, 3 panel, 4 modal. */
export type Elevation = 1 | 2 | 3 | 4;
/**
 * Clases de fondo, borde y sombra de una superficie flotante.
 * `outlined` añade el anillo sutil de los popups (ring-1 ring-foreground/10).
 */
export declare function surfaceClassName(surface?: Surface, elevation?: Elevation, { outlined }?: {
    outlined?: boolean;
}): string;
