import * as React from "react";
type NativeSelectProps = Omit<React.ComponentProps<"select">, "size"> & {
    size?: "sm" | "default";
};
declare function NativeSelectRoot({ className, size, ...props }: NativeSelectProps): React.JSX.Element;
declare namespace NativeSelectRoot {
    var displayName: string;
}
declare function NativeSelectOption({ className, ...props }: React.ComponentProps<"option">): React.JSX.Element;
declare namespace NativeSelectOption {
    var displayName: string;
}
declare function NativeSelectOptGroup({ className, ...props }: React.ComponentProps<"optgroup">): React.JSX.Element;
declare namespace NativeSelectOptGroup {
    var displayName: string;
}
export declare const NativeSelect: typeof NativeSelectRoot & {
    Root: typeof NativeSelectRoot;
    OptGroup: typeof NativeSelectOptGroup;
    Option: typeof NativeSelectOption;
};
export { NativeSelectRoot, NativeSelectOptGroup, NativeSelectOption };
