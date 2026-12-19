import * as React from "react";
import { MessageScroller as MessageScrollerPrimitive, useMessageScroller, useMessageScrollerScrollable, useMessageScrollerVisibility } from "@shadcn/react/message-scroller";
import { Button } from "./button.js";
declare function MessageScrollerProvider(props: React.ComponentProps<typeof MessageScrollerPrimitive.Provider>): React.JSX.Element;
declare namespace MessageScrollerProvider {
    var displayName: string;
}
declare function MessageScrollerRoot({ className, ...props }: React.ComponentProps<typeof MessageScrollerPrimitive.Root>): React.JSX.Element;
declare namespace MessageScrollerRoot {
    var displayName: string;
}
declare function MessageScrollerViewport({ className, ...props }: React.ComponentProps<typeof MessageScrollerPrimitive.Viewport>): React.JSX.Element;
declare namespace MessageScrollerViewport {
    var displayName: string;
}
declare function MessageScrollerContent({ className, ...props }: React.ComponentProps<typeof MessageScrollerPrimitive.Content>): React.JSX.Element;
declare namespace MessageScrollerContent {
    var displayName: string;
}
declare function MessageScrollerItem({ className, scrollAnchor, ...props }: React.ComponentProps<typeof MessageScrollerPrimitive.Item>): React.JSX.Element;
declare namespace MessageScrollerItem {
    var displayName: string;
}
declare function MessageScrollerButton({ direction, className, children, render, variant, size, ...props }: React.ComponentProps<typeof MessageScrollerPrimitive.Button> & Pick<React.ComponentProps<typeof Button>, "variant" | "size">): React.JSX.Element;
declare namespace MessageScrollerButton {
    var displayName: string;
}
export declare const MessageScroller: typeof MessageScrollerRoot & {
    Root: typeof MessageScrollerRoot;
    Provider: typeof MessageScrollerProvider;
    Viewport: typeof MessageScrollerViewport;
    Content: typeof MessageScrollerContent;
    Item: typeof MessageScrollerItem;
    Button: typeof MessageScrollerButton;
};
export { MessageScrollerProvider, MessageScrollerRoot, MessageScrollerViewport, MessageScrollerContent, MessageScrollerItem, MessageScrollerButton, useMessageScroller, useMessageScrollerScrollable, useMessageScrollerVisibility, };
