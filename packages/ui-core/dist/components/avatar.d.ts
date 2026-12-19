import * as React from "react";
import { Avatar as AvatarPrimitive } from "@base-ui/react/avatar";
declare function AvatarRoot({ className, size, ...props }: AvatarPrimitive.Root.Props & {
    size?: "default" | "sm" | "lg";
}): React.JSX.Element;
declare namespace AvatarRoot {
    var displayName: string;
}
declare function AvatarImage({ className, ...props }: AvatarPrimitive.Image.Props): React.JSX.Element;
declare namespace AvatarImage {
    var displayName: string;
}
declare function AvatarFallback({ className, ...props }: AvatarPrimitive.Fallback.Props): React.JSX.Element;
declare namespace AvatarFallback {
    var displayName: string;
}
declare function AvatarBadge({ className, ...props }: React.ComponentProps<"span">): React.JSX.Element;
declare namespace AvatarBadge {
    var displayName: string;
}
declare function AvatarGroup({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace AvatarGroup {
    var displayName: string;
}
declare function AvatarGroupCount({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace AvatarGroupCount {
    var displayName: string;
}
export declare const Avatar: typeof AvatarRoot & {
    Root: typeof AvatarRoot;
    Image: typeof AvatarImage;
    Fallback: typeof AvatarFallback;
    Group: typeof AvatarGroup;
    GroupCount: typeof AvatarGroupCount;
    Badge: typeof AvatarBadge;
};
export { AvatarRoot, AvatarImage, AvatarFallback, AvatarGroup, AvatarGroupCount, AvatarBadge, };
