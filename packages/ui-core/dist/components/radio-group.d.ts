import { Radio as RadioPrimitive } from "@base-ui/react/radio";
import { RadioGroup as RadioGroupPrimitive } from "@base-ui/react/radio-group";
declare function RadioGroupRoot({ className, ...props }: RadioGroupPrimitive.Props): import("react").JSX.Element;
declare namespace RadioGroupRoot {
    var displayName: string;
}
declare function RadioGroupItem({ className, ...props }: RadioPrimitive.Root.Props): import("react").JSX.Element;
declare namespace RadioGroupItem {
    var displayName: string;
}
export declare const RadioGroup: typeof RadioGroupRoot & {
    Root: typeof RadioGroupRoot;
    Item: typeof RadioGroupItem;
};
export { RadioGroupRoot, RadioGroupItem };
