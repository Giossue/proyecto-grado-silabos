import * as React from "react";
import { Command as CommandPrimitive } from "cmdk";
import { Dialog } from "./dialog.js";
declare function CommandRoot({ className, ...props }: React.ComponentProps<typeof CommandPrimitive>): React.JSX.Element;
declare namespace CommandRoot {
    var displayName: string;
}
declare function CommandDialog({ title, description, children, className, showCloseButton, ...props }: Omit<React.ComponentProps<typeof Dialog>, "children"> & {
    title?: string;
    description?: string;
    className?: string;
    showCloseButton?: boolean;
    children: React.ReactNode;
}): React.JSX.Element;
declare namespace CommandDialog {
    var displayName: string;
}
declare function CommandInput({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Input>): React.JSX.Element;
declare namespace CommandInput {
    var displayName: string;
}
declare function CommandList({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.List>): React.JSX.Element;
declare namespace CommandList {
    var displayName: string;
}
declare function CommandEmpty({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Empty>): React.JSX.Element;
declare namespace CommandEmpty {
    var displayName: string;
}
declare function CommandGroup({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Group>): React.JSX.Element;
declare namespace CommandGroup {
    var displayName: string;
}
declare function CommandSeparator({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Separator>): React.JSX.Element;
declare namespace CommandSeparator {
    var displayName: string;
}
declare function CommandItem({ className, children, ...props }: React.ComponentProps<typeof CommandPrimitive.Item>): React.JSX.Element;
declare namespace CommandItem {
    var displayName: string;
}
declare function CommandShortcut({ className, ...props }: React.ComponentProps<"span">): React.JSX.Element;
declare namespace CommandShortcut {
    var displayName: string;
}
export declare const Command: typeof CommandRoot & {
    Root: typeof CommandRoot;
    Dialog: typeof CommandDialog;
    Input: typeof CommandInput;
    List: typeof CommandList;
    Empty: typeof CommandEmpty;
    Group: typeof CommandGroup;
    Item: typeof CommandItem;
    Shortcut: typeof CommandShortcut;
    Separator: typeof CommandSeparator;
};
export { CommandRoot, CommandDialog, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem, CommandShortcut, CommandSeparator, };
