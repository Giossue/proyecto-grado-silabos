import * as React from "react";
import { useRender } from "@base-ui/react/use-render";
declare function BreadcrumbRoot({ className, ...props }: React.ComponentProps<"nav">): React.JSX.Element;
declare namespace BreadcrumbRoot {
    var displayName: string;
}
declare function BreadcrumbList({ className, ...props }: React.ComponentProps<"ol">): React.JSX.Element;
declare namespace BreadcrumbList {
    var displayName: string;
}
declare function BreadcrumbItem({ className, ...props }: React.ComponentProps<"li">): React.JSX.Element;
declare namespace BreadcrumbItem {
    var displayName: string;
}
declare function BreadcrumbLink({ className, render, ...props }: useRender.ComponentProps<"a">): React.ReactElement<unknown, string | React.JSXElementConstructor<any>>;
declare namespace BreadcrumbLink {
    var displayName: string;
}
declare function BreadcrumbPage({ className, ...props }: React.ComponentProps<"span">): React.JSX.Element;
declare namespace BreadcrumbPage {
    var displayName: string;
}
declare function BreadcrumbSeparator({ children, className, ...props }: React.ComponentProps<"li">): React.JSX.Element;
declare namespace BreadcrumbSeparator {
    var displayName: string;
}
declare function BreadcrumbEllipsis({ className, ...props }: React.ComponentProps<"span">): React.JSX.Element;
declare namespace BreadcrumbEllipsis {
    var displayName: string;
}
export declare const Breadcrumb: typeof BreadcrumbRoot & {
    Root: typeof BreadcrumbRoot;
    List: typeof BreadcrumbList;
    Item: typeof BreadcrumbItem;
    Link: typeof BreadcrumbLink;
    Page: typeof BreadcrumbPage;
    Separator: typeof BreadcrumbSeparator;
    Ellipsis: typeof BreadcrumbEllipsis;
};
export { BreadcrumbRoot, BreadcrumbList, BreadcrumbItem, BreadcrumbLink, BreadcrumbPage, BreadcrumbSeparator, BreadcrumbEllipsis, };
