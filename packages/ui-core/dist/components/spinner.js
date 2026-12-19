import { jsx as _jsx } from "react/jsx-runtime";
import { cn } from "../lib/utils.js";
import { IconLoader } from "@tabler/icons-react";
function Spinner({ className, ...props }) {
    return (_jsx(IconLoader, { "data-slot": "spinner", role: "status", "aria-label": "Loading", className: cn("size-4.5 animate-spin", className), ...props }));
}
export { Spinner };
