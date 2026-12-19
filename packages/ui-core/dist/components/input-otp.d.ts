import * as React from "react";
import { OTPInput } from "input-otp";
declare function InputOTPRoot({ className, containerClassName, ...props }: React.ComponentProps<typeof OTPInput> & {
    containerClassName?: string;
}): React.JSX.Element;
declare namespace InputOTPRoot {
    var displayName: string;
}
declare function InputOTPGroup({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace InputOTPGroup {
    var displayName: string;
}
declare function InputOTPSlot({ index, className, ...props }: React.ComponentProps<"div"> & {
    index: number;
}): React.JSX.Element;
declare namespace InputOTPSlot {
    var displayName: string;
}
declare function InputOTPSeparator({ ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace InputOTPSeparator {
    var displayName: string;
}
export declare const InputOTP: typeof InputOTPRoot & {
    Root: typeof InputOTPRoot;
    Group: typeof InputOTPGroup;
    Slot: typeof InputOTPSlot;
    Separator: typeof InputOTPSeparator;
};
export { InputOTPRoot, InputOTPGroup, InputOTPSlot, InputOTPSeparator, };
