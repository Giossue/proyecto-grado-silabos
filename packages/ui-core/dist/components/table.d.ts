import * as React from "react";
declare function TableRoot({ className, ...props }: React.ComponentProps<"table">): React.JSX.Element;
declare namespace TableRoot {
    var displayName: string;
}
declare function TableHeader({ className, ...props }: React.ComponentProps<"thead">): React.JSX.Element;
declare namespace TableHeader {
    var displayName: string;
}
declare function TableBody({ className, ...props }: React.ComponentProps<"tbody">): React.JSX.Element;
declare namespace TableBody {
    var displayName: string;
}
declare function TableFooter({ className, ...props }: React.ComponentProps<"tfoot">): React.JSX.Element;
declare namespace TableFooter {
    var displayName: string;
}
declare function TableRow({ className, ...props }: React.ComponentProps<"tr">): React.JSX.Element;
declare namespace TableRow {
    var displayName: string;
}
declare function TableHead({ className, ...props }: React.ComponentProps<"th">): React.JSX.Element;
declare namespace TableHead {
    var displayName: string;
}
declare function TableCell({ className, ...props }: React.ComponentProps<"td">): React.JSX.Element;
declare namespace TableCell {
    var displayName: string;
}
declare function TableCaption({ className, ...props }: React.ComponentProps<"caption">): React.JSX.Element;
declare namespace TableCaption {
    var displayName: string;
}
export declare const Table: typeof TableRoot & {
    Root: typeof TableRoot;
    Header: typeof TableHeader;
    Body: typeof TableBody;
    Footer: typeof TableFooter;
    Head: typeof TableHead;
    Row: typeof TableRow;
    Cell: typeof TableCell;
    Caption: typeof TableCaption;
};
export { TableRoot, TableHeader, TableBody, TableFooter, TableHead, TableRow, TableCell, TableCaption, };
