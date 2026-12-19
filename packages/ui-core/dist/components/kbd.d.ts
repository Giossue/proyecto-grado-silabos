declare function KbdRoot({ className, ...props }: React.ComponentProps<"kbd">): import("react").JSX.Element;
declare namespace KbdRoot {
    var displayName: string;
}
declare function KbdGroup({ className, ...props }: React.ComponentProps<"div">): import("react").JSX.Element;
declare namespace KbdGroup {
    var displayName: string;
}
export declare const Kbd: typeof KbdRoot & {
    Root: typeof KbdRoot;
    Group: typeof KbdGroup;
};
export { KbdRoot, KbdGroup };
