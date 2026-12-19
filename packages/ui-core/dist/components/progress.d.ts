import * as React from "react";
import { Progress as ProgressPrimitive } from "@base-ui/react/progress";
import { type VariantProps } from "class-variance-authority";
/** Color de la barra: tokens de estado de la librería. */
declare const progressIndicatorVariants: (props?: ({
    variant?: "default" | "destructive" | "success" | "warning" | "info" | null | undefined;
} & import("class-variance-authority/types").ClassProp) | undefined) => string;
/**
 * Alto de la barra. Para un alto propio, sobrescribe el token:
 * `className="[--progress-height:6px]"` o `style={{ "--progress-height": "6px" }}`.
 */
declare const PROGRESS_SIZES: {
    readonly sm: "[--progress-height:0.125rem]";
    readonly default: "[--progress-height:0.25rem]";
    readonly md: "[--progress-height:0.5rem]";
    readonly lg: "[--progress-height:1rem]";
};
type ProgressVariant = NonNullable<VariantProps<typeof progressIndicatorVariants>["variant"]>;
declare function ProgressRoot({ className, children, value, min, max, variant, size, striped, animated, valueInside, ...props }: ProgressPrimitive.Root.Props & {
    /** Color de la barra. */
    variant?: ProgressVariant;
    /** Alto de la barra: sm (2px), default (4px), md (8px), lg (16px). */
    size?: keyof typeof PROGRESS_SIZES;
    /** Rayas diagonales sobre la barra. */
    striped?: boolean;
    /** Rayas en movimiento (implica `striped`). Se detienen con movimiento reducido. */
    animated?: boolean;
    /** Muestra el porcentaje dentro de la barra. Sube el alto a 16px como mínimo. */
    valueInside?: boolean;
}): React.JSX.Element;
declare namespace ProgressRoot {
    var displayName: string;
}
declare function ProgressTrack({ className, ...props }: ProgressPrimitive.Track.Props): React.JSX.Element;
declare namespace ProgressTrack {
    var displayName: string;
}
declare function ProgressIndicator({ className, ...props }: ProgressPrimitive.Indicator.Props): React.JSX.Element;
declare namespace ProgressIndicator {
    var displayName: string;
}
declare function ProgressLabel({ className, ...props }: ProgressPrimitive.Label.Props): React.JSX.Element;
declare namespace ProgressLabel {
    var displayName: string;
}
declare function ProgressValue({ className, ...props }: ProgressPrimitive.Value.Props): React.JSX.Element;
declare namespace ProgressValue {
    var displayName: string;
}
export declare const Progress: typeof ProgressRoot & {
    Root: typeof ProgressRoot;
    Track: typeof ProgressTrack;
    Indicator: typeof ProgressIndicator;
    Label: typeof ProgressLabel;
    Value: typeof ProgressValue;
};
export { ProgressRoot, ProgressTrack, ProgressIndicator, ProgressLabel, ProgressValue, progressIndicatorVariants, };
