"use client";
import { jsx as _jsx } from "react/jsx-runtime";
import { PreviewCard as PreviewCardPrimitive } from "@base-ui/react/preview-card";
import { cn } from "../lib/utils.js";
import { surfaceClassName } from "../lib/surface.js";
function HoverCardRoot({ ...props }) {
    return _jsx(PreviewCardPrimitive.Root, { "data-slot": "hover-card", ...props });
}
function HoverCardTrigger({ ...props }) {
    return (_jsx(PreviewCardPrimitive.Trigger, { "data-slot": "hover-card-trigger", ...props }));
}
function HoverCardContent({ surface = "glass", className, side = "bottom", sideOffset = 4, align = "center", alignOffset = 4, ...props }) {
    return (_jsx(PreviewCardPrimitive.Portal, { "data-slot": "hover-card-portal", children: _jsx(PreviewCardPrimitive.Positioner, { align: align, alignOffset: alignOffset, side: side, sideOffset: sideOffset, className: "isolate z-50", children: _jsx(PreviewCardPrimitive.Popup, { "data-slot": "hover-card-content", "data-surface": surface, className: cn("z-50 w-64 origin-(--transform-origin) rounded-xl p-2.5 text-base text-popover-foreground outline-hidden duration-(--motion-duration-instant) data-[side=bottom]:slide-in-from-top-2 data-[side=inline-end]:slide-in-from-left-2 data-[side=inline-start]:slide-in-from-right-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95", surfaceClassName(surface, 2), className), ...props }) }) }));
}
HoverCardRoot.displayName = "HoverCard";
HoverCardTrigger.displayName = "HoverCard.Trigger";
HoverCardContent.displayName = "HoverCard.Content";
export const HoverCard = Object.assign(HoverCardRoot, {
    Root: HoverCardRoot,
    Trigger: HoverCardTrigger,
    Content: HoverCardContent,
});
export { HoverCardRoot, HoverCardTrigger, HoverCardContent };
