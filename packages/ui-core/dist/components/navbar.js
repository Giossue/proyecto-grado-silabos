"use client";
import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import * as React from "react";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cva } from "class-variance-authority";
import { cn } from "../lib/utils.js";
const navbarVariants = cva([
    "relative flex h-(--navbar-height) w-full items-center justify-between gap-4 px-4",
    // Línea inferior continua en rojo institucional.
    "after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-navbar-border",
    // Sidebar inset: el navbar respeta el mismo margen que el panel del sidebar.
    // Dentro de Sidebar.Inset el margen lo pone el panel y solo se redondea arriba.
    "group-has-[[data-slot=sidebar][data-variant=inset]]/sidebar-wrapper:mt-2 group-has-[[data-slot=sidebar][data-variant=inset]]/sidebar-wrapper:me-2 group-has-[[data-slot=sidebar][data-variant=inset]]/sidebar-wrapper:w-auto group-has-[[data-slot=sidebar][data-variant=inset]]/sidebar-wrapper:rounded-xl group-has-[[data-slot=sidebar][data-variant=inset]]/sidebar-wrapper:after:inset-x-3",
    "[[data-slot=sidebar-inset]_&]:m-0! [[data-slot=sidebar-inset]_&]:rounded-b-none! [[data-slot=sidebar-inset]_&]:after:inset-x-0!",
], {
    variants: {
        variant: {
            default: "bg-navbar bg-(image:--navbar-surface) text-navbar-foreground [--focus-ring:var(--navbar-foreground)] group-has-[[data-slot=sidebar][data-variant=integrated]]/sidebar-wrapper:bg-none",
            /* Sobre el fondo de la página: los tokens del navbar pasan a los neutros. */
            transparent: "bg-transparent text-foreground [--navbar:var(--background)] [--navbar-foreground:var(--foreground)] [--navbar-muted-foreground:var(--muted-foreground)] [--navbar-hover:var(--accent)] [--navbar-indicator:var(--destructive-text)] after:bg-border after:h-px",
            /* Cristal teñido con la marca: el fondo pasa por debajo con blur. En alto
               contraste y con transparencia reducida, --navbar-glass es opaco. */
            glass: "surface-glass edge-light bg-(image:--navbar-glass-sheen) text-navbar-foreground [--focus-ring:var(--navbar-foreground)] [--glass-bg-solid:var(--navbar)] [--glass-bg:var(--navbar-glass)] [--glass-blur:var(--navbar-glass-blur)] [--glass-saturate:1.8] [--glass-border:var(--navbar-glass-border)] [--glass-highlight:var(--navbar-glass-highlight)] [--surface-elevation:var(--elevation-2)]",
        },
    },
    defaultVariants: {
        variant: "default",
    },
});
const navbarPositions = {
    static: "",
    fixed: "fixed inset-x-0 top-0 z-30",
    sticky: "sticky top-0 z-30",
};
function NavbarRoot({ className, variant = "default", mode = "full", position = "static", children, ...props }) {
    const positionClass = navbarPositions[position];
    if (mode === "floating") {
        return (_jsx("header", { "data-slot": "navbar", "data-variant": variant, "data-mode": mode, "data-position": position, className: cn("w-full px-2 py-2", "group-has-[[data-slot=sidebar][data-variant=floating][data-side=left]]/sidebar-wrapper:ps-0", "group-has-[[data-slot=sidebar][data-variant=floating][data-side=right]]/sidebar-wrapper:pe-0", positionClass, className), ...props, children: _jsx("div", { "data-slot": "navbar-inner", className: cn(navbarVariants({ variant }), 
                // El anillo y la sombra ya marcan el borde: sin línea inferior.
                "rounded-xl shadow-elevation-2 ring-1 ring-border/60 after:hidden"), children: children }) }));
    }
    return (_jsx("header", { "data-slot": "navbar", "data-variant": variant, "data-mode": mode, "data-position": position, className: cn(navbarVariants({ variant }), positionClass, className), ...props, children: children }));
}
function NavbarStart({ className, ...props }) {
    return (_jsx("div", { "data-slot": "navbar-start", className: cn("flex min-w-0 flex-1 items-center gap-2", className), ...props }));
}
function NavbarCenter({ className, ...props }) {
    return (_jsx("div", { "data-slot": "navbar-center", className: cn("flex items-center justify-center gap-2", className), ...props }));
}
function NavbarEnd({ className, ...props }) {
    return (_jsx("div", { "data-slot": "navbar-end", className: cn("flex min-w-0 flex-1 items-center justify-end gap-1", className), ...props }));
}
/** Logo y nombre del sistema. Con `render={<a href="/" />}` enlaza al inicio. */
function NavbarBrand({ className, render, ...props }) {
    return useRender({
        defaultTagName: "div",
        props: mergeProps({
            className: cn("flex min-w-0 shrink items-center gap-2.5 rounded-md font-heading text-base font-semibold tracking-tight text-navbar-foreground outline-hidden focus-ring [&_svg]:size-6 [&_svg]:shrink-0 [&_img]:h-7 [&_img]:w-auto", className),
        }, props),
        render,
        state: { slot: "navbar-brand" },
    });
}
/** Navegación principal: `<nav>` con la lista de `Navbar.Link`. */
function NavbarNav({ className, children, "aria-label": ariaLabel = "Principal", ...props }) {
    return (_jsx("nav", { "data-slot": "navbar-nav", "aria-label": ariaLabel, className: cn("h-full", className), ...props, children: _jsx("ul", { className: "flex h-full items-center gap-1", children: React.Children.map(children, (child) => child == null || child === false ? null : _jsx("li", { className: "flex h-full items-center", children: child })) }) }));
}
const navbarLinkVariants = cva([
    "group/navbar-link relative inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm font-medium whitespace-nowrap text-navbar-muted-foreground outline-hidden select-none",
    "transition-interactive",
    "hover:bg-navbar-hover hover:text-navbar-foreground focus-ring",
    "data-active:text-navbar-foreground",
    // Indicador inferior: asoma al pasar el puntero y se completa en el activo.
    // Pegado al borde inferior del enlace (no al del navbar), cerca del texto.
    "after:absolute after:inset-x-3 after:bottom-0.5 after:h-[1.5px] after:origin-center after:scale-x-0 after:rounded-full after:bg-navbar-indicator after:transition-surface hover:after:scale-x-40 data-active:after:scale-x-100",
    "aria-disabled:pointer-events-none aria-disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
]);
/**
 * Enlace de la navegación principal. `isActive` marca la página actual
 * (`aria-current="page"`). Con `render` se usa el Link del router.
 */
function NavbarLink({ className, render, isActive = false, ...props }) {
    return useRender({
        defaultTagName: "a",
        props: mergeProps({
            className: cn(navbarLinkVariants(), className),
            "aria-current": isActive ? "page" : undefined,
        }, props),
        render,
        state: { slot: "navbar-link", active: isActive },
    });
}
const navbarActionVariants = cva([
    "relative inline-flex size-9 shrink-0 items-center justify-center rounded-full text-navbar-muted-foreground outline-hidden",
    "transition-interactive",
    "hover:bg-navbar-hover hover:text-navbar-foreground focus-ring",
    "data-popup-open:bg-navbar-hover data-popup-open:text-navbar-foreground",
    "disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-5 [&_svg]:shrink-0",
]);
/**
 * Botón de icono para el navbar (búsqueda, notificaciones, menú). Requiere
 * `aria-label`. `badge` muestra un contador o, con `true`, un punto.
 */
function NavbarAction({ className, render, badge, children, ...props }) {
    const badgeNode = badge == null || badge === false ? null : (_jsx("span", { "aria-hidden": "true", "data-slot": "navbar-action-badge", className: cn("pointer-events-none absolute top-1 right-1 flex items-center justify-center rounded-full bg-destructive text-[0.625rem] leading-none font-semibold text-destructive-foreground tabular-nums ring-2 ring-navbar", badge === true ? "size-2" : "h-4 min-w-4 px-1 -translate-y-1/4 translate-x-1/4"), children: badge === true ? null : badge }));
    return useRender({
        defaultTagName: "button",
        props: mergeProps({
            type: render ? undefined : "button",
            className: cn(navbarActionVariants(), className),
            children: (_jsxs(_Fragment, { children: [children, badgeNode] })),
        }, props),
        render,
        state: { slot: "navbar-action" },
    });
}
NavbarRoot.displayName = "Navbar";
NavbarStart.displayName = "Navbar.Start";
NavbarCenter.displayName = "Navbar.Center";
NavbarEnd.displayName = "Navbar.End";
NavbarBrand.displayName = "Navbar.Brand";
NavbarNav.displayName = "Navbar.Nav";
NavbarLink.displayName = "Navbar.Link";
NavbarAction.displayName = "Navbar.Action";
export const Navbar = Object.assign(NavbarRoot, {
    Root: NavbarRoot,
    Start: NavbarStart,
    Center: NavbarCenter,
    End: NavbarEnd,
    Brand: NavbarBrand,
    Nav: NavbarNav,
    Link: NavbarLink,
    Action: NavbarAction,
});
export { NavbarRoot, NavbarCenter, NavbarEnd, NavbarStart, NavbarBrand, NavbarNav, NavbarLink, NavbarAction, navbarVariants, navbarLinkVariants, navbarActionVariants, };
