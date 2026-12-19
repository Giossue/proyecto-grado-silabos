import * as React from "react";
import { useRender } from "@base-ui/react/use-render";
import { type VariantProps } from "class-variance-authority";
declare const navbarVariants: (props?: ({
    variant?: "default" | "glass" | "transparent" | null | undefined;
} & import("class-variance-authority/types").ClassProp) | undefined) => string;
declare function NavbarRoot({ className, variant, mode, position, children, ...props }: React.ComponentProps<"header"> & VariantProps<typeof navbarVariants> & {
    mode?: "full" | "floating";
    position?: "static" | "fixed" | "sticky";
}): React.JSX.Element;
declare namespace NavbarRoot {
    var displayName: string;
}
declare function NavbarStart({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace NavbarStart {
    var displayName: string;
}
declare function NavbarCenter({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace NavbarCenter {
    var displayName: string;
}
declare function NavbarEnd({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace NavbarEnd {
    var displayName: string;
}
/** Logo y nombre del sistema. Con `render={<a href="/" />}` enlaza al inicio. */
declare function NavbarBrand({ className, render, ...props }: useRender.ComponentProps<"div">): React.ReactElement<unknown, string | React.JSXElementConstructor<any>>;
declare namespace NavbarBrand {
    var displayName: string;
}
/** Navegación principal: `<nav>` con la lista de `Navbar.Link`. */
declare function NavbarNav({ className, children, "aria-label": ariaLabel, ...props }: React.ComponentProps<"nav">): React.JSX.Element;
declare namespace NavbarNav {
    var displayName: string;
}
declare const navbarLinkVariants: (props?: import("class-variance-authority/types").ClassProp | undefined) => string;
/**
 * Enlace de la navegación principal. `isActive` marca la página actual
 * (`aria-current="page"`). Con `render` se usa el Link del router.
 */
declare function NavbarLink({ className, render, isActive, ...props }: useRender.ComponentProps<"a"> & {
    isActive?: boolean;
}): React.ReactElement<unknown, string | React.JSXElementConstructor<any>>;
declare namespace NavbarLink {
    var displayName: string;
}
declare const navbarActionVariants: (props?: import("class-variance-authority/types").ClassProp | undefined) => string;
/**
 * Botón de icono para el navbar (búsqueda, notificaciones, menú). Requiere
 * `aria-label`. `badge` muestra un contador o, con `true`, un punto.
 */
declare function NavbarAction({ className, render, badge, children, ...props }: useRender.ComponentProps<"button"> & {
    badge?: React.ReactNode;
}): React.ReactElement<unknown, string | React.JSXElementConstructor<any>>;
declare namespace NavbarAction {
    var displayName: string;
}
export declare const Navbar: typeof NavbarRoot & {
    Root: typeof NavbarRoot;
    Start: typeof NavbarStart;
    Center: typeof NavbarCenter;
    End: typeof NavbarEnd;
    Brand: typeof NavbarBrand;
    Nav: typeof NavbarNav;
    Link: typeof NavbarLink;
    Action: typeof NavbarAction;
};
export { NavbarRoot, NavbarCenter, NavbarEnd, NavbarStart, NavbarBrand, NavbarNav, NavbarLink, NavbarAction, navbarVariants, navbarLinkVariants, navbarActionVariants, };
