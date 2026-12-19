import { jsx as _jsx } from "react/jsx-runtime";
import { cva } from "class-variance-authority";
import { cn } from "../lib/utils.js";
const cardVariants = cva("group/card flex flex-col gap-(--card-spacing) overflow-hidden rounded-xl py-(--card-spacing) text-base text-card-foreground [--card-spacing:--spacing(4)] has-data-[slot=card-footer]:pb-0 has-[>img:first-child]:pt-0 data-[size=sm]:[--card-spacing:--spacing(3)] data-[size=sm]:has-data-[slot=card-footer]:pb-0 *:[img:first-child]:rounded-t-xl *:[img:last-child]:rounded-b-xl", {
    variants: {
        variant: {
            /* Superficie estándar: borde sutil y elevación mínima. */
            default: "bg-card shadow-elevation-1 ring-1 ring-foreground/10",
            /* Más profundidad, para destacar una tarjeta sobre las demás. */
            elevated: "bg-card shadow-elevation-3 ring-1 ring-foreground/5",
            /* Cristal con borde de luz: solo sobre un fondo con profundidad (imagen, color o contenido que pase por debajo). */
            glass: "surface-glass edge-light",
            /* Borde con el degradado de marca y halo al pasar el puntero. */
            highlight: "border border-transparent [background:linear-gradient(var(--card),var(--card))_padding-box,var(--gradient-edge)_border-box] shadow-elevation-2 transition-shadow duration-(--motion-duration-normal) ease-standard hover:glow",
        },
    },
    defaultVariants: {
        variant: "default",
    },
});
function CardRoot({ className, size = "default", variant = "default", ...props }) {
    return (_jsx("div", { "data-slot": "card", "data-size": size, "data-variant": variant, className: cn(cardVariants({ variant }), className), ...props }));
}
function CardHeader({ className, ...props }) {
    return (_jsx("div", { "data-slot": "card-header", className: cn("group/card-header @container/card-header grid auto-rows-min items-start gap-1 rounded-t-xl px-(--card-spacing) has-data-[slot=card-action]:grid-cols-[1fr_auto] has-data-[slot=card-description]:grid-rows-[auto_auto] [.border-b]:pb-(--card-spacing)", className), ...props }));
}
function CardTitle({ className, ...props }) {
    return (_jsx("div", { "data-slot": "card-title", className: cn("font-heading text-lg leading-snug font-medium group-data-[size=sm]/card:text-base", className), ...props }));
}
function CardDescription({ className, ...props }) {
    return (_jsx("div", { "data-slot": "card-description", className: cn("text-base text-muted-foreground", className), ...props }));
}
function CardAction({ className, ...props }) {
    return (_jsx("div", { "data-slot": "card-action", className: cn("col-start-2 row-span-2 row-start-1 self-start justify-self-end", className), ...props }));
}
function CardContent({ className, ...props }) {
    return (_jsx("div", { "data-slot": "card-content", className: cn("px-(--card-spacing)", className), ...props }));
}
function CardFooter({ className, ...props }) {
    return (_jsx("div", { "data-slot": "card-footer", className: cn("flex items-center rounded-b-xl border-t bg-muted/50 p-(--card-spacing)", className), ...props }));
}
CardRoot.displayName = "Card";
CardHeader.displayName = "Card.Header";
CardTitle.displayName = "Card.Title";
CardDescription.displayName = "Card.Description";
CardAction.displayName = "Card.Action";
CardContent.displayName = "Card.Content";
CardFooter.displayName = "Card.Footer";
export const Card = Object.assign(CardRoot, {
    Root: CardRoot,
    Header: CardHeader,
    Footer: CardFooter,
    Title: CardTitle,
    Action: CardAction,
    Description: CardDescription,
    Content: CardContent,
});
export { cardVariants, CardRoot, CardHeader, CardTitle, CardDescription, CardAction, CardContent, CardFooter, };
