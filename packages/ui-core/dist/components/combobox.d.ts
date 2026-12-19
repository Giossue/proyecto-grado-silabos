import * as React from "react";
import { Combobox as ComboboxPrimitive } from "@base-ui/react";
import { type Surface } from "../lib/surface.js";
declare const ComboboxRoot: typeof ComboboxPrimitive.Root;
declare function ComboboxValue({ ...props }: ComboboxPrimitive.Value.Props): React.JSX.Element;
declare namespace ComboboxValue {
    var displayName: string;
}
declare function ComboboxInput({ className, children, disabled, showTrigger, showClear, ...props }: ComboboxPrimitive.Input.Props & {
    showTrigger?: boolean;
    showClear?: boolean;
}): React.JSX.Element;
declare namespace ComboboxInput {
    var displayName: string;
}
declare function ComboboxContent({ surface, className, side, sideOffset, align, alignOffset, anchor, ...props }: ComboboxPrimitive.Popup.Props & Pick<ComboboxPrimitive.Positioner.Props, "side" | "align" | "sideOffset" | "alignOffset" | "anchor"> & {
    surface?: Surface;
}): React.JSX.Element;
declare namespace ComboboxContent {
    var displayName: string;
}
declare function ComboboxList({ className, ...props }: ComboboxPrimitive.List.Props): React.JSX.Element;
declare namespace ComboboxList {
    var displayName: string;
}
declare function ComboboxItem({ className, children, ...props }: ComboboxPrimitive.Item.Props): React.JSX.Element;
declare namespace ComboboxItem {
    var displayName: string;
}
declare function ComboboxGroup({ className, ...props }: ComboboxPrimitive.Group.Props): React.JSX.Element;
declare namespace ComboboxGroup {
    var displayName: string;
}
declare function ComboboxLabel({ className, ...props }: ComboboxPrimitive.GroupLabel.Props): React.JSX.Element;
declare namespace ComboboxLabel {
    var displayName: string;
}
declare function ComboboxCollection({ ...props }: ComboboxPrimitive.Collection.Props): React.JSX.Element;
declare namespace ComboboxCollection {
    var displayName: string;
}
declare function ComboboxEmpty({ className, ...props }: ComboboxPrimitive.Empty.Props): React.JSX.Element;
declare namespace ComboboxEmpty {
    var displayName: string;
}
declare function ComboboxSeparator({ className, ...props }: ComboboxPrimitive.Separator.Props): React.JSX.Element;
declare namespace ComboboxSeparator {
    var displayName: string;
}
declare function ComboboxChips({ className, ...props }: React.ComponentPropsWithRef<typeof ComboboxPrimitive.Chips> & ComboboxPrimitive.Chips.Props): React.JSX.Element;
declare namespace ComboboxChips {
    var displayName: string;
}
declare function ComboboxChip({ className, children, showRemove, ...props }: ComboboxPrimitive.Chip.Props & {
    showRemove?: boolean;
}): React.JSX.Element;
declare namespace ComboboxChip {
    var displayName: string;
}
declare function ComboboxChipsInput({ className, ...props }: ComboboxPrimitive.Input.Props): React.JSX.Element;
declare namespace ComboboxChipsInput {
    var displayName: string;
}
declare function useComboboxAnchor(): React.RefObject<HTMLDivElement | null>;
export declare const Combobox: typeof ComboboxPrimitive.Root & {
    Root: typeof ComboboxRoot;
    Input: typeof ComboboxInput;
    Content: typeof ComboboxContent;
    List: typeof ComboboxList;
    Item: typeof ComboboxItem;
    Group: typeof ComboboxGroup;
    Label: typeof ComboboxLabel;
    Collection: typeof ComboboxCollection;
    Empty: typeof ComboboxEmpty;
    Separator: typeof ComboboxSeparator;
    Chips: typeof ComboboxChips;
    Chip: typeof ComboboxChip;
    ChipsInput: typeof ComboboxChipsInput;
    Value: typeof ComboboxValue;
};
export { ComboboxRoot, ComboboxInput, ComboboxContent, ComboboxList, ComboboxItem, ComboboxGroup, ComboboxLabel, ComboboxCollection, ComboboxEmpty, ComboboxSeparator, ComboboxChips, ComboboxChip, ComboboxChipsInput, ComboboxValue, useComboboxAnchor, };
