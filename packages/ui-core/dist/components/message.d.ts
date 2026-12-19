import * as React from "react";
declare function MessageGroup({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace MessageGroup {
    var displayName: string;
}
declare function MessageRoot({ className, align, ...props }: React.ComponentProps<"div"> & {
    align?: "start" | "end";
}): React.JSX.Element;
declare namespace MessageRoot {
    var displayName: string;
}
declare function MessageAvatar({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace MessageAvatar {
    var displayName: string;
}
declare function MessageContent({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace MessageContent {
    var displayName: string;
}
declare function MessageHeader({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace MessageHeader {
    var displayName: string;
}
declare function MessageFooter({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace MessageFooter {
    var displayName: string;
}
export declare const Message: typeof MessageRoot & {
    Root: typeof MessageRoot;
    Group: typeof MessageGroup;
    Avatar: typeof MessageAvatar;
    Content: typeof MessageContent;
    Footer: typeof MessageFooter;
    Header: typeof MessageHeader;
};
export { MessageGroup, MessageRoot, MessageAvatar, MessageContent, MessageFooter, MessageHeader, };
