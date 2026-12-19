import * as ResizablePrimitive from "react-resizable-panels";
declare function ResizablePanelGroupRoot({ className, ...props }: ResizablePrimitive.GroupProps): import("react").JSX.Element;
declare namespace ResizablePanelGroupRoot {
    var displayName: string;
}
declare function ResizablePanel({ ...props }: ResizablePrimitive.PanelProps): import("react").JSX.Element;
declare namespace ResizablePanel {
    var displayName: string;
}
declare function ResizableHandle({ withHandle, className, ...props }: ResizablePrimitive.SeparatorProps & {
    withHandle?: boolean;
}): import("react").JSX.Element;
declare namespace ResizableHandle {
    var displayName: string;
}
export declare const ResizablePanelGroup: typeof ResizablePanelGroupRoot & {
    Root: typeof ResizablePanelGroupRoot;
    Panel: typeof ResizablePanel;
    Handle: typeof ResizableHandle;
};
export { ResizablePanelGroupRoot, ResizableHandle, ResizablePanel, };
