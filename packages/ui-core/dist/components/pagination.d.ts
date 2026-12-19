import * as React from "react";
import { Button } from "./button.js";
declare function PaginationRoot({ className, ...props }: React.ComponentProps<"nav">): React.JSX.Element;
declare namespace PaginationRoot {
    var displayName: string;
}
declare function PaginationContent({ className, ...props }: React.ComponentProps<"ul">): React.JSX.Element;
declare namespace PaginationContent {
    var displayName: string;
}
declare function PaginationItem({ ...props }: React.ComponentProps<"li">): React.JSX.Element;
declare namespace PaginationItem {
    var displayName: string;
}
type PaginationLinkProps = {
    isActive?: boolean;
    /** Con `href` renderiza un enlace; sin `href` un botón nativo (p. ej. DataTable). */
    href?: string;
    disabled?: boolean;
} & Pick<React.ComponentProps<typeof Button>, "size"> & React.HTMLAttributes<HTMLElement>;
declare function PaginationLink({ className, isActive, size, href, disabled, ...props }: PaginationLinkProps): React.JSX.Element;
declare namespace PaginationLink {
    var displayName: string;
}
declare function PaginationPrevious({ className, text, size, ...props }: React.ComponentProps<typeof PaginationLink> & {
    text?: string;
}): React.JSX.Element;
declare namespace PaginationPrevious {
    var displayName: string;
}
declare function PaginationNext({ className, text, size, ...props }: React.ComponentProps<typeof PaginationLink> & {
    text?: string;
}): React.JSX.Element;
declare namespace PaginationNext {
    var displayName: string;
}
declare function PaginationEllipsis({ className, ...props }: React.ComponentProps<"span">): React.JSX.Element;
declare namespace PaginationEllipsis {
    var displayName: string;
}
export declare const Pagination: typeof PaginationRoot & {
    Root: typeof PaginationRoot;
    Content: typeof PaginationContent;
    Ellipsis: typeof PaginationEllipsis;
    Item: typeof PaginationItem;
    Link: typeof PaginationLink;
    Next: typeof PaginationNext;
    Previous: typeof PaginationPrevious;
};
export { PaginationRoot, PaginationContent, PaginationEllipsis, PaginationItem, PaginationLink, PaginationNext, PaginationPrevious, };
