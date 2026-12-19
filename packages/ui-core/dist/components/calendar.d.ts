import * as React from "react";
import { DayPicker } from "react-day-picker";
import { Button } from "./button.js";
declare function CalendarRoot({ className, classNames, showOutsideDays, captionLayout, buttonVariant, locale, formatters, components, ...props }: React.ComponentProps<typeof DayPicker> & {
    buttonVariant?: React.ComponentProps<typeof Button>["variant"];
}): React.JSX.Element;
declare namespace CalendarRoot {
    var displayName: string;
}
export declare const Calendar: typeof CalendarRoot & {
    Root: typeof CalendarRoot;
};
export { CalendarRoot };
