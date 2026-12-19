"use client";
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import * as React from "react";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cva } from "class-variance-authority";
import { useIsMobile } from "../hooks/use-mobile.js";
import { cn } from "../lib/utils.js";
import { Button } from "./button.js";
import { CollapsibleContent, CollapsibleRoot, CollapsibleTrigger, } from "./collapsible.js";
import { Input } from "./input.js";
import { Separator } from "./separator.js";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, } from "./sheet.js";
import { Skeleton } from "./skeleton.js";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger, } from "./tooltip.js";
import { IconChevronRight, IconLayoutSidebar } from "@tabler/icons-react";
import gridBg from "../assets/grid-01.svg";
// Bundlers return either a URL string or an object with `src` (Next.js).
// Resolve it inside a function: the Vite 8 minifier miscompiles the same
// check when it is inlined at module level.
function resolveAssetSrc(asset) {
    return typeof asset === "string" ? asset : asset.src;
}
const SIDEBAR_COOKIE_NAME = "sidebar_state";
const SIDEBAR_COOKIE_MAX_AGE = 60 * 60 * 24 * 7;
const SIDEBAR_WIDTH = "16rem";
const SIDEBAR_WIDTH_MOBILE = "18rem";
const SIDEBAR_WIDTH_ICON = "3rem";
const SIDEBAR_KEYBOARD_SHORTCUT = "b";
const SidebarContext = React.createContext(null);
function useSidebar() {
    const context = React.useContext(SidebarContext);
    if (!context) {
        throw new Error("useSidebar must be used within a SidebarProvider.");
    }
    return context;
}
function SidebarProvider({ defaultOpen = true, open: openProp, onOpenChange: setOpenProp, className, style, children, ...props }) {
    const isMobile = useIsMobile();
    const [openMobile, setOpenMobile] = React.useState(false);
    // This is the internal state of the sidebar.
    // We use openProp and setOpenProp for control from outside the component.
    const [_open, _setOpen] = React.useState(defaultOpen);
    const open = openProp ?? _open;
    const setOpen = React.useCallback((value) => {
        const openState = typeof value === "function" ? value(open) : value;
        if (setOpenProp) {
            setOpenProp(openState);
        }
        else {
            _setOpen(openState);
        }
        // This sets the cookie to keep the sidebar state.
        document.cookie = `${SIDEBAR_COOKIE_NAME}=${openState}; path=/; max-age=${SIDEBAR_COOKIE_MAX_AGE}`;
    }, [setOpenProp, open]);
    // Helper to toggle the sidebar.
    const toggleSidebar = React.useCallback(() => {
        return isMobile ? setOpenMobile((open) => !open) : setOpen((open) => !open);
    }, [isMobile, setOpen, setOpenMobile]);
    // Adds a keyboard shortcut to toggle the sidebar.
    React.useEffect(() => {
        const handleKeyDown = (event) => {
            if (event.key === SIDEBAR_KEYBOARD_SHORTCUT &&
                (event.metaKey || event.ctrlKey)) {
                event.preventDefault();
                toggleSidebar();
            }
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [toggleSidebar]);
    // We add a state so that we can do data-state="expanded" or "collapsed".
    // This makes it easier to style the sidebar with Tailwind classes.
    const state = open ? "expanded" : "collapsed";
    const contextValue = React.useMemo(() => ({
        state,
        open,
        setOpen,
        isMobile,
        openMobile,
        setOpenMobile,
        toggleSidebar,
    }), [state, open, setOpen, isMobile, openMobile, setOpenMobile, toggleSidebar]);
    return (_jsx(SidebarContext.Provider, { value: contextValue, children: _jsx(TooltipProvider, { delay: 0, children: _jsx("div", { "data-slot": "sidebar-wrapper", style: {
                    "--sidebar-width": SIDEBAR_WIDTH,
                    "--sidebar-width-icon": SIDEBAR_WIDTH_ICON,
                    ...style,
                }, className: cn("group/sidebar-wrapper flex min-h-svh w-full has-data-[variant=inset]:bg-sidebar", className), ...props, children: children }) }) }));
}
function SidebarRoot({ side = "left", variant = "sidebar", collapsible = "offcanvas", className, children, dir, ...props }) {
    const { isMobile, state, openMobile, setOpenMobile } = useSidebar();
    if (collapsible === "none") {
        return (_jsx("div", { "data-slot": "sidebar", className: cn("flex h-full w-(--sidebar-width) flex-col bg-sidebar [background-image:var(--sidebar-surface)] text-sidebar-foreground", className), ...props, children: children }));
    }
    if (isMobile) {
        return (_jsx(Sheet, { open: openMobile, onOpenChange: setOpenMobile, ...props, children: _jsxs(SheetContent, { dir: dir, "data-sidebar": "sidebar", "data-slot": "sidebar", "data-mobile": "true", "data-variant": variant, className: "group w-(--sidebar-width) bg-sidebar [background-image:var(--sidebar-surface)] p-0 text-sidebar-foreground data-[side=left]:border-r-0 data-[side=right]:border-l-0 [&>button]:hidden", style: {
                    "--sidebar-width": SIDEBAR_WIDTH_MOBILE,
                }, side: side, children: [_jsxs(SheetHeader, { className: "sr-only", children: [_jsx(SheetTitle, { children: "Sidebar" }), _jsx(SheetDescription, { children: "Displays the mobile sidebar." })] }), _jsxs("div", { className: "relative isolate flex h-full w-full flex-col", children: [_jsx(SidebarGridBackground, {}), children] })] }) }));
    }
    return (_jsxs("div", { className: "group peer hidden text-sidebar-foreground md:block", "data-state": state, "data-collapsible": state === "collapsed" ? collapsible : "", "data-variant": variant, "data-side": side, "data-slot": "sidebar", children: [_jsx("div", { "data-slot": "sidebar-gap", className: cn("relative w-(--sidebar-width) bg-transparent transition-layout", "group-data-[collapsible=offcanvas]:w-0", "group-data-[side=right]:rotate-180", variant === "floating" || variant === "inset"
                    ? "group-data-[collapsible=icon]:w-[calc(var(--sidebar-width-icon)+(--spacing(4)))]"
                    : "group-data-[collapsible=icon]:w-(--sidebar-width-icon)") }), _jsx("div", { "data-slot": "sidebar-container", "data-side": side, className: cn("fixed inset-y-0 z-10 hidden h-svh w-(--sidebar-width) transition-layout data-[side=left]:left-0 data-[side=left]:group-data-[collapsible=offcanvas]:left-[calc(var(--sidebar-width)*-1)] data-[side=right]:right-0 data-[side=right]:group-data-[collapsible=offcanvas]:right-[calc(var(--sidebar-width)*-1)] md:flex", 
                // Adjust the padding for floating and inset variants.
                variant === "floating" || variant === "inset"
                    ? "p-2 group-data-[collapsible=icon]:w-[calc(var(--sidebar-width-icon)+(--spacing(4))+2px)]"
                    : "group-data-[collapsible=icon]:w-(--sidebar-width-icon)", className), ...props, children: _jsxs("div", { "data-sidebar": "sidebar", "data-slot": "sidebar-inner", className: "relative isolate flex size-full flex-col bg-sidebar [background-image:var(--sidebar-surface)] group-data-[variant=floating]:rounded-xl group-data-[variant=floating]:shadow-elevation-3", children: [_jsx(SidebarGridBackground, {}), children] }) })] }));
}
/*
 * Cuadrícula decorativa del pie: líneas blancas que se desvanecen desde abajo a
 * la derecha hacia arriba a la izquierda. El SVG es blanco sólido; la
 * intensidad la fija --sidebar-grid-opacity. Encima lleva un velo de vidrio
 * (capa con backdrop-filter, no un filtro sobre la imagen) que la desenfoca y
 * la funde con el vidrio de los enlaces: --sidebar-grid-blur y
 * --sidebar-grid-veil. Va detrás del contenido (-z-10 dentro de un panel con
 * isolate), así el velo nunca desenfoca textos ni enlaces.
 */
function SidebarGridBackground() {
    return (_jsxs("div", { "aria-hidden": true, "data-slot": "sidebar-grid-layer", className: "pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-72 overflow-hidden", children: [_jsx("img", { src: resolveAssetSrc(gridBg), alt: "", "data-slot": "sidebar-grid", className: "absolute inset-0 size-full object-cover object-right-bottom opacity-[var(--sidebar-grid-opacity,0.2)]" }), _jsx("div", { "data-slot": "sidebar-grid-veil", className: "absolute inset-0 bg-(image:--sidebar-grid-veil) backdrop-blur-(--sidebar-grid-blur) [mask-image:linear-gradient(to_top,#000_55%,transparent)]" })] }));
}
function SidebarTrigger({ className, onClick, ...props }) {
    const { toggleSidebar } = useSidebar();
    return (_jsxs(Button, { "data-sidebar": "trigger", "data-slot": "sidebar-trigger", variant: "ghost", size: "icon-sm", className: cn(className), onClick: (event) => {
            onClick?.(event);
            toggleSidebar();
        }, ...props, children: [_jsx(IconLayoutSidebar, {}), _jsx("span", { className: "sr-only", children: "Toggle Sidebar" })] }));
}
function SidebarRail({ className, ...props }) {
    const { toggleSidebar } = useSidebar();
    return (_jsx("button", { "data-sidebar": "rail", "data-slot": "sidebar-rail", "aria-label": "Toggle Sidebar", tabIndex: -1, onClick: toggleSidebar, title: "Toggle Sidebar", className: cn("absolute inset-y-0 z-20 hidden w-4 transition-interactive group-data-[side=left]:-right-4 group-data-[side=right]:left-0 after:absolute after:inset-y-0 after:start-1/2 after:w-[2px] hover:after:bg-sidebar-border sm:flex ltr:-translate-x-1/2 rtl:-translate-x-1/2", "in-data-[side=left]:cursor-w-resize in-data-[side=right]:cursor-e-resize", "[[data-side=left][data-state=collapsed]_&]:cursor-e-resize [[data-side=right][data-state=collapsed]_&]:cursor-w-resize", "group-data-[collapsible=offcanvas]:translate-x-0 group-data-[collapsible=offcanvas]:after:left-full hover:group-data-[collapsible=offcanvas]:bg-sidebar", "[[data-side=left][data-collapsible=offcanvas]_&]:-right-2", "[[data-side=right][data-collapsible=offcanvas]_&]:-left-2", className), ...props }));
}
function SidebarInset({ className, ...props }) {
    return (_jsx("main", { "data-slot": "sidebar-inset", className: cn("relative flex w-full flex-1 flex-col bg-background md:peer-data-[variant=inset]:m-2 md:peer-data-[variant=inset]:ml-0 md:peer-data-[variant=inset]:rounded-xl md:peer-data-[variant=inset]:shadow-sm md:peer-data-[variant=inset]:peer-data-[state=collapsed]:ml-2", className), ...props }));
}
function SidebarInput({ className, ...props }) {
    return (_jsx(Input, { "data-slot": "sidebar-input", "data-sidebar": "input", className: cn("h-8 w-full border-sidebar-input-border bg-sidebar-hover group-data-[collapsible=icon]:hidden text-sidebar-foreground shadow-none placeholder:text-sidebar-muted-foreground focus-visible:border-sidebar-ring [--focus-ring:var(--sidebar-ring)]", className), ...props }));
}
function SidebarHeader({ className, ...props }) {
    return (_jsx("div", { "data-slot": "sidebar-header", "data-sidebar": "header", className: cn(
        // Alto fijo (alineado con el navbar) sin padding vertical: así el
        // MenuButton lg (48px) cabe dentro y no invade el área con scroll,
        // donde empieza la sombra de Sidebar.Content.
        "flex h-(--sidebar-header-height) shrink-0 flex-col justify-center gap-2 px-2", 
        // Integrated: el header es el inicio del navbar (mismo fondo y misma línea).
        "group-data-[variant=integrated]:bg-navbar group-data-[variant=integrated]:bg-(image:--navbar-surface) group-data-[variant=integrated]:border-b-2 group-data-[variant=integrated]:border-b-navbar-border", 
        // Y su texto: los colores del sidebar pasan a los del navbar (un tema puede darles fondos distintos).
        "group-data-[variant=integrated]:text-navbar-foreground group-data-[variant=integrated]:[--sidebar-foreground:var(--navbar-foreground)] group-data-[variant=integrated]:[--sidebar-muted-foreground:var(--navbar-muted-foreground)] group-data-[variant=integrated]:[--sidebar-hover:var(--navbar-hover)] group-data-[variant=integrated]:[--sidebar-ring:var(--navbar-foreground)] group-data-[variant=integrated]:[--sidebar-primary:var(--navbar-foreground)] group-data-[variant=integrated]:[--sidebar-primary-foreground:var(--navbar)]", className), ...props }));
}
function SidebarFooter({ className, children, ...props }) {
    // Without content, skip rendering so SidebarContent fills the full height.
    if (React.Children.count(children) === 0) {
        return null;
    }
    return (_jsx("div", { "data-slot": "sidebar-footer", "data-sidebar": "footer", className: cn("flex flex-col gap-2 p-2", className), ...props, children: children }));
}
function SidebarSeparator({ className, ...props }) {
    return (_jsx(Separator, { "data-slot": "sidebar-separator", "data-sidebar": "separator", className: cn("mx-2 w-auto bg-sidebar-border", className), ...props }));
}
/*
 * Indica si un contenedor con scroll tiene contenido oculto arriba o abajo.
 * Mide como mucho una vez por frame (scroll pasivo + ResizeObserver).
 */
function useScrollEdges() {
    const [element, setElement] = React.useState(null);
    const [edges, setEdges] = React.useState({ start: false, end: false });
    React.useEffect(() => {
        if (!element)
            return;
        let frame = 0;
        const measure = () => {
            frame = 0;
            const start = element.scrollTop > 1;
            const end = element.scrollTop + element.clientHeight < element.scrollHeight - 1;
            setEdges((current) => current.start === start && current.end === end
                ? current
                : { start, end });
        };
        const schedule = () => {
            if (!frame)
                frame = window.requestAnimationFrame(measure);
        };
        element.addEventListener("scroll", schedule, { passive: true });
        // El tamaño del contenido cambia al abrir o cerrar submenús.
        const resizeObserver = new ResizeObserver(schedule);
        resizeObserver.observe(element);
        for (const child of Array.from(element.children)) {
            resizeObserver.observe(child);
        }
        const mutationObserver = new MutationObserver(schedule);
        mutationObserver.observe(element, { childList: true });
        return () => {
            element.removeEventListener("scroll", schedule);
            resizeObserver.disconnect();
            mutationObserver.disconnect();
            if (frame)
                window.cancelAnimationFrame(frame);
        };
    }, [element]);
    return [setElement, edges];
}
function SidebarContent({ className, ref, ...props }) {
    const [setScrollElement, edges] = useScrollEdges();
    const mergedRef = React.useCallback((node) => {
        setScrollElement(node);
        if (typeof ref === "function")
            ref(node);
        else if (ref)
            ref.current = node;
    }, [ref, setScrollElement]);
    return (_jsx("div", { "data-slot": "sidebar-content-viewport", "data-scroll-start": edges.start || undefined, "data-scroll-end": edges.end || undefined, className: "group/sidebar-content relative flex min-h-0 flex-1 flex-col", children: _jsx("div", { ref: mergedRef, "data-slot": "sidebar-content", "data-sidebar": "content", className: cn("no-scrollbar flex min-h-0 flex-1 flex-col gap-0 overflow-auto group-data-[collapsible=icon]:overflow-hidden", 
            // Contenido oculto: el propio contenido se desvanece en el borde
            // por el que se puede seguir desplazando (máscara, no una franja
            // encima). No tapa el fondo, la cuadrícula, el header ni el footer.
            // --sidebar-fade-* están registradas con @property en globals.css:
            // el fundido aparece y desaparece con transición.
            "[mask-image:linear-gradient(to_bottom,transparent,#000_var(--sidebar-fade-start),#000_calc(100%-var(--sidebar-fade-end)),transparent)]", "transition-[--sidebar-fade-start,--sidebar-fade-end] duration-(--motion-duration-slow) ease-standard", "group-data-scroll-start/sidebar-content:[--sidebar-fade-start:2rem] group-data-scroll-end/sidebar-content:[--sidebar-fade-end:2rem]", "group-data-[collapsible=icon]:[mask-image:none]", className), ...props }) }));
}
function SidebarGroup({ className, ...props }) {
    return (_jsx("div", { "data-slot": "sidebar-group", "data-sidebar": "group", className: cn("relative flex w-full min-w-0 flex-col p-2", className), ...props }));
}
function SidebarGroupLabel({ className, render, ...props }) {
    return useRender({
        defaultTagName: "div",
        props: mergeProps({
            className: cn("flex h-8 shrink-0 items-center rounded-md px-2 text-[0.6875rem] font-semibold tracking-wider text-sidebar-muted-foreground uppercase outline-hidden transition-[margin,opacity] duration-(--motion-duration-slow) ease-layout group-data-[collapsible=icon]:-mt-8 group-data-[collapsible=icon]:opacity-0 focus-ring-inset [--focus-ring:var(--sidebar-ring)] [&>svg]:size-4.5 [&>svg]:shrink-0", className),
        }, props),
        render,
        state: {
            slot: "sidebar-group-label",
            sidebar: "group-label",
        },
    });
}
function SidebarGroupAction({ className, render, ...props }) {
    return useRender({
        defaultTagName: "button",
        props: mergeProps({
            className: cn("absolute top-3.5 right-3 flex aspect-square w-5 items-center justify-center rounded-md p-0 text-sidebar-foreground outline-hidden group-data-[collapsible=icon]:hidden after:absolute after:-inset-2 transition-interactive hover:bg-sidebar-hover hover:text-sidebar-foreground focus-ring-inset [--focus-ring:var(--sidebar-ring)] md:after:hidden [&>svg]:size-4.5 [&>svg]:shrink-0", className),
        }, props),
        render,
        state: {
            slot: "sidebar-group-action",
            sidebar: "group-action",
        },
    });
}
function SidebarGroupContent({ className, ...props }) {
    return (_jsx("div", { "data-slot": "sidebar-group-content", "data-sidebar": "group-content", className: cn("w-full text-base", className), ...props }));
}
function SidebarMenu({ className, ...props }) {
    return (_jsx("ul", { "data-slot": "sidebar-menu", "data-sidebar": "menu", className: cn("flex w-full min-w-0 flex-col gap-0", className), ...props }));
}
const SidebarMenuItemContext = React.createContext(null);
function SidebarMenuItem({ className, ...props }) {
    const [activeChildren, setActiveChildren] = React.useState(() => new Set());
    const setChildActive = React.useCallback((id, active) => {
        setActiveChildren((current) => {
            if (current.has(id) === active)
                return current;
            const next = new Set(current);
            if (active)
                next.add(id);
            else
                next.delete(id);
            return next;
        });
    }, []);
    const value = React.useMemo(() => ({ hasActiveChild: activeChildren.size > 0, setChildActive }), [activeChildren, setChildActive]);
    return (_jsx(SidebarMenuItemContext.Provider, { value: value, children: _jsx("li", { "data-slot": "sidebar-menu-item", "data-sidebar": "menu-item", className: cn("group/menu-item relative my-1", className), ...props }) }));
}
/*
 * Tooltip automático para textos cortados: al pasar el puntero o enfocar se mide
 * si la etiqueta (último <span>) está truncada y, si lo está, el Tooltip del
 * botón muestra el texto completo. Solo mide en ese momento (sin observers).
 */
function useTruncatedLabel() {
    const [text, setText] = React.useState(null);
    const measure = React.useCallback((event) => {
        const label = event.currentTarget.querySelector(":scope > span:last-child");
        const truncated = !!label &&
            (label.scrollWidth > label.clientWidth + 1 ||
                label.scrollHeight > label.clientHeight + 1);
        const next = truncated ? label.textContent?.trim() || null : null;
        setText((current) => (current === next ? current : next));
    }, []);
    return [text, measure];
}
const SIDEBAR_MENU_BUTTON_ATTRS = {
    "data-slot": "sidebar-menu-button",
    "data-sidebar": "menu-button",
};
const SIDEBAR_MENU_SUB_BUTTON_ATTRS = {
    "data-slot": "sidebar-menu-sub-button",
    "data-sidebar": "menu-sub-button",
};
const sidebarMenuButtonVariants = cva([
    "peer/menu-button group/menu-button relative flex w-full items-center gap-2 overflow-hidden rounded-lg p-2 text-left text-base text-sidebar-foreground outline-hidden",
    "transition-[width,height,padding,background-color,color,box-shadow] duration-(--motion-duration-fast) ease-standard",
    "group-has-data-[sidebar=menu-action]/menu-item:pr-8 group-data-[collapsible=icon]:size-8! group-data-[collapsible=icon]:p-1.75!",
    "focus-ring-inset [--focus-ring:var(--sidebar-ring)] disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50",
    // Hover neutro; activo con fondo claro translúcido y relieve (brillo
    // superior, borde claro y sombra) e icono en rojo.
    "hover:bg-sidebar-hover data-open:hover:bg-sidebar-hover active:bg-(--sidebar-pressed)",
    "data-active:bg-sidebar-active data-active:font-medium data-active:text-sidebar-active-foreground data-active:shadow-[inset_0_1px_0_0_oklch(1_0_0/0.12),inset_0_0_0_1px_var(--sidebar-active-ring),0_6px_16px_-8px_var(--sidebar-active-glow)] data-active:hover:bg-sidebar-active data-active:[&>svg:first-child]:text-sidebar-active-icon",
    // Icono: pequeño desplazamiento al pasar el puntero.
    "[&_svg]:size-4.5 [&_svg]:shrink-0 [&>svg:first-child]:transition-surface hover:[&>svg:first-child]:translate-x-0.5 [&>span:last-child]:truncate",
], {
    variants: {
        variant: {
            default: "",
            outline: "bg-sidebar-hover shadow-[0_0_0_1px_var(--sidebar-border)] hover:shadow-[0_0_0_1px_var(--sidebar-input-border)]",
        },
        size: {
            default: "h-8 text-base",
            sm: "h-7 text-xs",
            lg: "h-12 text-base group-data-[collapsible=icon]:p-0!",
        },
    },
    defaultVariants: {
        variant: "default",
        size: "default",
    },
});
function SidebarMenuButton({ render, isActive = false, variant = "default", size = "default", tooltip, className, ...props }) {
    const { isMobile, state } = useSidebar();
    const item = React.useContext(SidebarMenuItemContext);
    // Activo por sí mismo o porque contiene el subenlace activo.
    const active = isActive || (item?.hasActiveChild ?? false);
    const [truncatedText, measure] = useTruncatedLabel();
    const comp = useRender({
        defaultTagName: "button",
        props: mergeProps({
            className: cn(sidebarMenuButtonVariants({ variant, size }), className),
            onPointerEnter: measure,
            onFocus: measure,
        }, props, 
        // Siempre gana: un render externo (p. ej. Collapsible.Trigger) trae su
        // propio data-slot y los estilos del sidebar dependen de este.
        SIDEBAR_MENU_BUTTON_ATTRS),
        render: _jsx(TooltipTrigger, { render: render }),
        state: {
            slot: "sidebar-menu-button",
            sidebar: "menu-button",
            size,
            active,
        },
    });
    // Colapsado: el tooltip propio. Expandido: el texto completo si está cortado.
    const tooltipProps = typeof tooltip === "string" ? { children: tooltip } : tooltip;
    const content = state === "collapsed"
        ? tooltipProps
        : truncatedText
            ? { children: truncatedText }
            : undefined;
    return (_jsxs(Tooltip, { children: [comp, _jsx(TooltipContent, { side: "right", align: "center", hidden: !content || isMobile, ...content })] }));
}
function SidebarMenuAction({ className, render, showOnHover = false, ...props }) {
    return useRender({
        defaultTagName: "button",
        props: mergeProps({
            className: cn("absolute top-1.5 right-1 flex aspect-square w-5 items-center justify-center rounded-md p-0 text-sidebar-foreground outline-hidden group-data-[collapsible=icon]:hidden peer-data-[size=default]/menu-button:top-1.5 peer-data-[size=lg]/menu-button:top-2.5 peer-data-[size=sm]/menu-button:top-1 peer-data-active/menu-button:text-sidebar-active-foreground after:absolute after:-inset-2 transition-interactive hover:bg-sidebar-hover hover:text-sidebar-foreground focus-ring-inset [--focus-ring:var(--sidebar-ring)] md:after:hidden [&>svg]:size-4.5 [&>svg]:shrink-0", showOnHover &&
                "group-focus-within/menu-item:opacity-100 group-hover/menu-item:opacity-100 aria-expanded:opacity-100 md:opacity-0", className),
        }, props),
        render,
        state: {
            slot: "sidebar-menu-action",
            sidebar: "menu-action",
        },
    });
}
function SidebarMenuBadge({ className, ...props }) {
    return (_jsx("div", { "data-slot": "sidebar-menu-badge", "data-sidebar": "menu-badge", className: cn("pointer-events-none absolute right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-sidebar-badge px-1.5 text-xs font-medium text-sidebar-foreground tabular-nums transition-interactive select-none group-data-[collapsible=icon]:hidden peer-data-[size=default]/menu-button:top-1.5 peer-data-[size=lg]/menu-button:top-3.5 peer-data-[size=sm]/menu-button:top-1 peer-data-active/menu-button:text-sidebar-active-foreground", className), ...props }));
}
function SidebarMenuSkeleton({ className, showIcon = false, ...props }) {
    // Random width between 50 to 90%.
    const [width] = React.useState(() => {
        return `${Math.floor(Math.random() * 40) + 50}%`;
    });
    return (_jsxs("div", { "data-slot": "sidebar-menu-skeleton", "data-sidebar": "menu-skeleton", className: cn("flex h-8 items-center gap-2 rounded-md px-2", className), ...props, children: [showIcon && (_jsx(Skeleton, { className: "size-4.5 rounded-md", "data-sidebar": "menu-skeleton-icon" })), _jsx(Skeleton, { className: "h-4 max-w-(--skeleton-width) flex-1", "data-sidebar": "menu-skeleton-text", style: {
                    "--skeleton-width": width,
                } })] }));
}
function SidebarMenuSub({ className, ...props }) {
    return (_jsx("ul", { "data-slot": "sidebar-menu-sub", "data-sidebar": "menu-sub", className: cn("ml-3.5 flex min-w-0 flex-col gap-1 py-0.5 pl-2.5 group-data-[collapsible=icon]:hidden", className), ...props }));
}
function SidebarMenuSubItem({ className, ...props }) {
    return (_jsx("li", { "data-slot": "sidebar-menu-sub-item", "data-sidebar": "menu-sub-item", className: cn("group/menu-sub-item relative", className), ...props }));
}
function SidebarMenuSubButton({ render, size = "md", isActive = false, className, ...props }) {
    const { isMobile } = useSidebar();
    // Avisa al MenuItem padre para que su botón se marque activo.
    const setChildActive = React.useContext(SidebarMenuItemContext)?.setChildActive;
    const id = React.useId();
    React.useEffect(() => {
        if (!setChildActive)
            return;
        setChildActive(id, isActive);
        return () => setChildActive(id, false);
    }, [setChildActive, id, isActive]);
    const [truncatedText, measure] = useTruncatedLabel();
    const comp = useRender({
        defaultTagName: "a",
        props: mergeProps({
            className: cn(
            // Alto automático: los textos largos pasan a dos líneas en lugar de cortarse.
            "relative flex min-h-7 min-w-0 items-center gap-2 rounded-md px-2 py-1 leading-snug text-sidebar-muted-foreground outline-hidden", "transition-interactive", "group-data-[collapsible=icon]:hidden focus-ring-inset [--focus-ring:var(--sidebar-ring)] disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 data-[size=md]:text-base data-[size=sm]:text-xs", 
            // Hover neutro. Activo: en los temas, indicador de vidrio (globals.css);
            // en alto contraste, estas clases.
            "hover:bg-sidebar-hover hover:text-sidebar-foreground active:bg-(--sidebar-pressed)", "data-active:bg-sidebar-active data-active:font-medium data-active:text-sidebar-active-foreground data-active:shadow-[inset_0_1px_0_0_oklch(1_0_0/0.1),inset_0_0_0_1px_var(--sidebar-active-ring),0_4px_12px_-6px_var(--sidebar-active-glow)] data-active:hover:bg-sidebar-active data-active:hover:text-sidebar-active-foreground data-active:[&>svg:first-child]:text-sidebar-active-icon", 
            // Icono: pequeño desplazamiento al pasar el puntero.
            "[&>span:last-child]:line-clamp-2 [&>svg]:size-4.5 [&>svg]:shrink-0 [&>svg:first-child]:transition-surface hover:[&>svg:first-child]:translate-x-0.5", className),
            onPointerEnter: measure,
            onFocus: measure,
        }, props, SIDEBAR_MENU_SUB_BUTTON_ATTRS),
        render: _jsx(TooltipTrigger, { render: render ?? _jsx("a", {}) }),
        state: {
            slot: "sidebar-menu-sub-button",
            sidebar: "menu-sub-button",
            size,
            active: isActive,
        },
    });
    return (_jsxs(Tooltip, { children: [comp, _jsx(TooltipContent, { side: "right", align: "center", hidden: !truncatedText || isMobile, children: truncatedText })] }));
}
/*
 * Grupo desplegable listo para usar: MenuItem + botón con icono, etiqueta y
 * chevron + subenlaces. El botón se marca activo con `isActive` (p. ej. al
 * pulsarlo, si la app guarda la sección) y siempre que uno de sus subenlaces
 * esté activo. Se abre solo cuando contiene el subenlace activo. Los
 * subenlaces quedan montados aunque esté cerrado (keepMounted), para que el
 * grupo sepa siempre si contiene el activo.
 */
function SidebarMenuCollapsible({ label, icon, tooltip, isActive, open: openProp, defaultOpen = false, onOpenChange, className, children, ...props }) {
    const [uncontrolledOpen, setUncontrolledOpen] = React.useState(defaultOpen);
    const open = openProp ?? uncontrolledOpen;
    const setOpen = React.useCallback((next) => {
        if (openProp === undefined)
            setUncontrolledOpen(next);
        onOpenChange?.(next);
    }, [openProp, onOpenChange]);
    return (_jsx(CollapsibleRoot, { open: open, onOpenChange: (next) => setOpen(next), render: _jsx(SidebarMenuItem, { className: cn("group/collapsible", className) }), children: _jsx(SidebarMenuCollapsibleBody, { label: label, icon: icon, tooltip: tooltip ?? label, isActive: isActive, open: open, setOpen: setOpen, buttonProps: props, children: children }) }));
}
function SidebarMenuCollapsibleBody({ label, icon, tooltip, isActive, open, setOpen, buttonProps, children, }) {
    const hasActiveChild = React.useContext(SidebarMenuItemContext)?.hasActiveChild ?? false;
    // Abre el grupo cuando pasa a contener el subenlace activo.
    React.useEffect(() => {
        if (hasActiveChild && !open)
            setOpen(true);
        // Solo al cambiar hasActiveChild: el usuario puede cerrarlo después.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [hasActiveChild]);
    return (_jsxs(_Fragment, { children: [_jsxs(CollapsibleTrigger, { render: _jsx(SidebarMenuButton, { tooltip: tooltip, isActive: isActive, ...buttonProps }), children: [icon, _jsx(IconChevronRight, { "aria-hidden": "true", "data-slot": "sidebar-menu-collapsible-chevron", className: "order-last ml-auto transition-surface group-data-open/collapsible:rotate-90" }), _jsx("span", { children: label })] }), _jsx(CollapsibleContent, { keepMounted: true, children: _jsx(SidebarMenuSub, { children: children }) })] }));
}
SidebarRoot.displayName = "Sidebar";
SidebarProvider.displayName = "Sidebar.Provider";
SidebarContent.displayName = "Sidebar.Content";
SidebarFooter.displayName = "Sidebar.Footer";
SidebarGroup.displayName = "Sidebar.Group";
SidebarGroupAction.displayName = "Sidebar.GroupAction";
SidebarGroupContent.displayName = "Sidebar.GroupContent";
SidebarGroupLabel.displayName = "Sidebar.GroupLabel";
SidebarHeader.displayName = "Sidebar.Header";
SidebarInput.displayName = "Sidebar.Input";
SidebarInset.displayName = "Sidebar.Inset";
SidebarMenu.displayName = "Sidebar.Menu";
SidebarMenuAction.displayName = "Sidebar.MenuAction";
SidebarMenuBadge.displayName = "Sidebar.MenuBadge";
SidebarMenuButton.displayName = "Sidebar.MenuButton";
SidebarMenuCollapsible.displayName = "Sidebar.MenuCollapsible";
SidebarMenuItem.displayName = "Sidebar.MenuItem";
SidebarMenuSkeleton.displayName = "Sidebar.MenuSkeleton";
SidebarMenuSub.displayName = "Sidebar.MenuSub";
SidebarMenuSubButton.displayName = "Sidebar.MenuSubButton";
SidebarMenuSubItem.displayName = "Sidebar.MenuSubItem";
SidebarRail.displayName = "Sidebar.Rail";
SidebarSeparator.displayName = "Sidebar.Separator";
SidebarTrigger.displayName = "Sidebar.Trigger";
export const Sidebar = Object.assign(SidebarRoot, {
    Root: SidebarRoot,
    Provider: SidebarProvider,
    Content: SidebarContent,
    Footer: SidebarFooter,
    Group: SidebarGroup,
    GroupAction: SidebarGroupAction,
    GroupContent: SidebarGroupContent,
    GroupLabel: SidebarGroupLabel,
    Header: SidebarHeader,
    Input: SidebarInput,
    Inset: SidebarInset,
    Menu: SidebarMenu,
    MenuAction: SidebarMenuAction,
    MenuBadge: SidebarMenuBadge,
    MenuButton: SidebarMenuButton,
    MenuCollapsible: SidebarMenuCollapsible,
    MenuItem: SidebarMenuItem,
    MenuSkeleton: SidebarMenuSkeleton,
    MenuSub: SidebarMenuSub,
    MenuSubButton: SidebarMenuSubButton,
    MenuSubItem: SidebarMenuSubItem,
    Rail: SidebarRail,
    Separator: SidebarSeparator,
    Trigger: SidebarTrigger,
});
export { SidebarRoot, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupAction, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarInput, SidebarInset, SidebarMenu, SidebarMenuAction, SidebarMenuBadge, SidebarMenuButton, SidebarMenuCollapsible, SidebarMenuItem, SidebarMenuSkeleton, SidebarMenuSub, SidebarMenuSubButton, SidebarMenuSubItem, SidebarProvider, SidebarRail, SidebarSeparator, SidebarTrigger, useSidebar, };
