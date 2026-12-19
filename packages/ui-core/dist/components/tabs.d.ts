import { Tabs as TabsPrimitive } from "@base-ui/react/tabs";
import { type VariantProps } from "class-variance-authority";
declare function TabsRoot({ className, orientation, ...props }: TabsPrimitive.Root.Props): import("react").JSX.Element;
declare namespace TabsRoot {
    var displayName: string;
}
declare const tabsListVariants: (props?: ({
    variant?: "line" | "default" | null | undefined;
} & import("class-variance-authority/types").ClassProp) | undefined) => string;
declare function TabsList({ className, variant, ...props }: TabsPrimitive.List.Props & VariantProps<typeof tabsListVariants>): import("react").JSX.Element;
declare namespace TabsList {
    var displayName: string;
}
declare function TabsTrigger({ className, ...props }: TabsPrimitive.Tab.Props): import("react").JSX.Element;
declare namespace TabsTrigger {
    var displayName: string;
}
declare function TabsContent({ className, ...props }: TabsPrimitive.Panel.Props): import("react").JSX.Element;
declare namespace TabsContent {
    var displayName: string;
}
export declare const Tabs: typeof TabsRoot & {
    Root: typeof TabsRoot;
    List: typeof TabsList;
    Trigger: typeof TabsTrigger;
    Content: typeof TabsContent;
};
export { TabsRoot, TabsList, TabsTrigger, TabsContent, tabsListVariants };
