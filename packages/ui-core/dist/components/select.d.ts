import * as React from "react";
import { Select as SelectPrimitive } from "@base-ui/react/select";
import { type Surface } from "../lib/surface.js";
declare function SelectRoot<Value, Multiple extends boolean | undefined = false>({ ...props }: SelectPrimitive.Root.Props<Value, Multiple>): React.JSX.Element;
declare namespace SelectRoot {
    var displayName: string;
}
declare function SelectGroup({ className, ...props }: SelectPrimitive.Group.Props): React.JSX.Element;
declare namespace SelectGroup {
    var displayName: string;
}
declare function SelectValue({ className, ...props }: SelectPrimitive.Value.Props): React.JSX.Element;
declare namespace SelectValue {
    var displayName: string;
}
declare function SelectTrigger({ className, size, children, ...props }: SelectPrimitive.Trigger.Props & {
    size?: "sm" | "default";
}): React.JSX.Element;
declare namespace SelectTrigger {
    var displayName: string;
}
declare function SelectContent({ surface, className, children, side, sideOffset, align, alignOffset, alignItemWithTrigger, ...props }: SelectPrimitive.Popup.Props & Pick<SelectPrimitive.Positioner.Props, "align" | "alignOffset" | "side" | "sideOffset" | "alignItemWithTrigger"> & {
    surface?: Surface;
}): React.JSX.Element;
declare namespace SelectContent {
    var displayName: string;
}
declare function SelectLabel({ className, ...props }: SelectPrimitive.GroupLabel.Props): React.JSX.Element;
declare namespace SelectLabel {
    var displayName: string;
}
declare function SelectItem({ className, children, ...props }: SelectPrimitive.Item.Props): React.JSX.Element;
declare namespace SelectItem {
    var displayName: string;
}
declare function SelectSeparator({ className, ...props }: SelectPrimitive.Separator.Props): React.JSX.Element;
declare namespace SelectSeparator {
    var displayName: string;
}
declare function SelectScrollUpButton({ className, ...props }: React.ComponentProps<typeof SelectPrimitive.ScrollUpArrow>): React.JSX.Element;
declare namespace SelectScrollUpButton {
    var displayName: string;
}
declare function SelectScrollDownButton({ className, ...props }: React.ComponentProps<typeof SelectPrimitive.ScrollDownArrow>): React.JSX.Element;
declare namespace SelectScrollDownButton {
    var displayName: string;
}
export declare const Select: typeof SelectRoot & {
    Root: typeof SelectRoot;
    Content: typeof SelectContent;
    Group: typeof SelectGroup;
    Item: typeof SelectItem;
    Label: typeof SelectLabel;
    ScrollDownButton: typeof SelectScrollDownButton;
    ScrollUpButton: typeof SelectScrollUpButton;
    Separator: typeof SelectSeparator;
    Trigger: typeof SelectTrigger;
    Value: typeof SelectValue;
};
export { SelectRoot, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectScrollDownButton, SelectScrollUpButton, SelectSeparator, SelectTrigger, SelectValue, };
