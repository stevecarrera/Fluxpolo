import * as React from "react";

import { cn, isIPadPWA } from "@/lib/utils";

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    const handleTouchStart = (e: React.TouchEvent<HTMLInputElement>) => {
      if (isIPadPWA()) {
        e.currentTarget.focus();
      }
    };

    const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
      // On iOS, scroll input into view when keyboard appears
      const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
      if (isIOS) {
        setTimeout(() => {
          e.target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 300);
      }
      props.onFocus?.(e);
    };

    // Determine inputMode based on type
    const getInputMode = () => {
      if (props.inputMode) return props.inputMode;
      if (type === 'number') return 'numeric';
      if (type === 'email') return 'email';
      if (type === 'tel') return 'tel';
      return 'text';
    };

    return (
      <input
        type={type}
        inputMode={getInputMode()}
        pattern={type === 'number' ? '[0-9]*' : undefined}
        onTouchStart={handleTouchStart}
        onFocus={handleFocus}
        className={cn(
          "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm [touch-action:manipulation]",
          className,
        )}
        ref={ref}
        {...props}
      />
    );
  },
);
Input.displayName = "Input";

export { Input };
