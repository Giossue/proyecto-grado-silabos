import * as React from "react";
import useEmblaCarousel, { type UseEmblaCarouselType } from "embla-carousel-react";
import { Button } from "./button.js";
type CarouselApi = UseEmblaCarouselType[1];
type UseCarouselParameters = Parameters<typeof useEmblaCarousel>;
type CarouselOptions = UseCarouselParameters[0];
type CarouselPlugin = UseCarouselParameters[1];
type CarouselProps = {
    opts?: CarouselOptions;
    plugins?: CarouselPlugin;
    orientation?: "horizontal" | "vertical";
    setApi?: (api: CarouselApi) => void;
};
type CarouselContextProps = {
    carouselRef: ReturnType<typeof useEmblaCarousel>[0];
    api: ReturnType<typeof useEmblaCarousel>[1];
    scrollPrev: () => void;
    scrollNext: () => void;
    canScrollPrev: boolean;
    canScrollNext: boolean;
} & CarouselProps;
declare function useCarousel(): CarouselContextProps;
declare function CarouselRoot({ orientation, opts, setApi, plugins, className, children, ...props }: React.ComponentProps<"div"> & CarouselProps): React.JSX.Element;
declare namespace CarouselRoot {
    var displayName: string;
}
declare function CarouselContent({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace CarouselContent {
    var displayName: string;
}
declare function CarouselItem({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace CarouselItem {
    var displayName: string;
}
declare function CarouselPrevious({ className, variant, size, ...props }: React.ComponentProps<typeof Button>): React.JSX.Element;
declare namespace CarouselPrevious {
    var displayName: string;
}
declare function CarouselNext({ className, variant, size, ...props }: React.ComponentProps<typeof Button>): React.JSX.Element;
declare namespace CarouselNext {
    var displayName: string;
}
export declare const Carousel: typeof CarouselRoot & {
    Root: typeof CarouselRoot;
    Content: typeof CarouselContent;
    Item: typeof CarouselItem;
    Previous: typeof CarouselPrevious;
    Next: typeof CarouselNext;
};
export { type CarouselApi, CarouselRoot, CarouselContent, CarouselItem, CarouselPrevious, CarouselNext, useCarousel, };
