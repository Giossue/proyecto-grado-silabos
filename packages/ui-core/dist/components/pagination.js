import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { cn } from "../lib/utils.js";
import { Button } from "./button.js";
import { IconChevronLeft, IconChevronRight, IconDots } from "@tabler/icons-react";
function PaginationRoot({ className, ...props }) {
    return (_jsx("nav", { role: "navigation", "aria-label": "pagination", "data-slot": "pagination", className: cn("mx-auto flex w-full justify-center", className), ...props }));
}
function PaginationContent({ className, ...props }) {
    return (_jsx("ul", { "data-slot": "pagination-content", className: cn("flex items-center gap-0.5", className), ...props }));
}
function PaginationItem({ ...props }) {
    return _jsx("li", { "data-slot": "pagination-item", ...props });
}
function PaginationLink({ className, isActive, size = "icon", href, disabled, ...props }) {
    if (href !== undefined) {
        return (_jsx(Button, { variant: isActive ? "default" : "ghost", size: size, className: cn(className), nativeButton: false, disabled: disabled, render: _jsx("a", { "aria-current": isActive ? "page" : undefined, "data-slot": "pagination-link", "data-active": isActive, href: href, ...props }) }));
    }
    return (_jsx(Button, { variant: isActive ? "default" : "ghost", size: size, "data-slot": "pagination-link", "data-active": isActive, "aria-current": isActive ? "page" : undefined, className: cn(className), disabled: disabled, ...props }));
}
function PaginationPrevious({ className, text = "Previous", size = "default", ...props }) {
    return (_jsxs(PaginationLink, { "aria-label": "Go to previous page", size: size, className: cn("pl-1.5!", className), ...props, children: [_jsx(IconChevronLeft, { "data-icon": "inline-start" }), _jsx("span", { className: "hidden sm:block", children: text })] }));
}
function PaginationNext({ className, text = "Next", size = "default", ...props }) {
    return (_jsxs(PaginationLink, { "aria-label": "Go to next page", size: size, className: cn("pr-1.5!", className), ...props, children: [_jsx("span", { className: "hidden sm:block", children: text }), _jsx(IconChevronRight, { "data-icon": "inline-end" })] }));
}
function PaginationEllipsis({ className, ...props }) {
    return (_jsxs("span", { "aria-hidden": true, "data-slot": "pagination-ellipsis", className: cn("flex size-8 items-center justify-center [&_svg:not([class*='size-'])]:size-4.5", className), ...props, children: [_jsx(IconDots, {}), _jsx("span", { className: "sr-only", children: "More pages" })] }));
}
PaginationRoot.displayName = "Pagination";
PaginationContent.displayName = "Pagination.Content";
PaginationEllipsis.displayName = "Pagination.Ellipsis";
PaginationItem.displayName = "Pagination.Item";
PaginationLink.displayName = "Pagination.Link";
PaginationNext.displayName = "Pagination.Next";
PaginationPrevious.displayName = "Pagination.Previous";
export const Pagination = Object.assign(PaginationRoot, {
    Root: PaginationRoot,
    Content: PaginationContent,
    Ellipsis: PaginationEllipsis,
    Item: PaginationItem,
    Link: PaginationLink,
    Next: PaginationNext,
    Previous: PaginationPrevious,
});
export { PaginationRoot, PaginationContent, PaginationEllipsis, PaginationItem, PaginationLink, PaginationNext, PaginationPrevious, };
