import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { cn } from "../lib/utils.js";
import { IconSelector } from "@tabler/icons-react";
function NativeSelectRoot({ className, size = "default", ...props }) {
    return (_jsxs("div", { className: cn("group/native-select relative w-fit has-[select:disabled]:opacity-50", className), "data-slot": "native-select-wrapper", "data-size": size, children: [_jsx("select", { "data-slot": "native-select", "data-size": size, className: "h-8 w-full min-w-0 appearance-none truncate rounded-lg border border-input bg-control py-1 pr-8 pl-2.5 text-base outline-none field-states select-none selection:bg-primary selection:text-primary-foreground placeholder:text-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 data-[size=sm]:h-7 data-[size=sm]:rounded-[min(var(--radius-md),10px)] data-[size=sm]:py-0.5 hover:bg-control-hover dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40", ...props }), _jsx(IconSelector, { className: "pointer-events-none absolute top-1/2 right-2.5 size-4.5 -translate-y-1/2 text-muted-foreground select-none", "aria-hidden": "true", "data-slot": "native-select-icon" })] }));
}
function NativeSelectOption({ className, ...props }) {
    return (_jsx("option", { "data-slot": "native-select-option", className: cn("bg-[Canvas] text-[CanvasText]", className), ...props }));
}
function NativeSelectOptGroup({ className, ...props }) {
    return (_jsx("optgroup", { "data-slot": "native-select-optgroup", className: cn("bg-[Canvas] text-[CanvasText]", className), ...props }));
}
NativeSelectRoot.displayName = "NativeSelect";
NativeSelectOptGroup.displayName = "NativeSelect.OptGroup";
NativeSelectOption.displayName = "NativeSelect.Option";
export const NativeSelect = Object.assign(NativeSelectRoot, {
    Root: NativeSelectRoot,
    OptGroup: NativeSelectOptGroup,
    Option: NativeSelectOption,
});
export { NativeSelectRoot, NativeSelectOptGroup, NativeSelectOption };
