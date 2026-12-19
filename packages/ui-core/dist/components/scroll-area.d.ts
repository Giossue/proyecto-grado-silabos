import { ScrollArea as ScrollAreaPrimitive } from "@base-ui/react/scroll-area";
declare function ScrollAreaRoot({ className, children, ...props }: ScrollAreaPrimitive.Root.Props): import("react").JSX.Element;
declare namespace ScrollAreaRoot {
    var displayName: string;
}
declare function ScrollBar({ className, orientation, ...props }: ScrollAreaPrimitive.Scrollbar.Props): import("react").JSX.Element;
declare namespace ScrollBar {
    var displayName: string;
}
export declare const ScrollArea: typeof ScrollAreaRoot & {
    Root: typeof ScrollAreaRoot;
    Bar: typeof ScrollBar;
};
export { ScrollAreaRoot, ScrollBar };
