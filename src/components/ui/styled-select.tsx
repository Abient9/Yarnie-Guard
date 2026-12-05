import { ChevronDown } from "lucide-react";
import { forwardRef, type SelectHTMLAttributes } from "react";

type Props = SelectHTMLAttributes<HTMLSelectElement> & {
  wrapperClassName?: string;
};

/**
 * Native <select> styled to match the app's rounded/ring aesthetic.
 * Hides the browser chevron and renders a custom ChevronDown on the right.
 */
export const StyledSelect = forwardRef<HTMLSelectElement, Props>(
  ({ className = "", wrapperClassName = "", children, ...props }, ref) => {
    return (
      <div className={`relative inline-block ${wrapperClassName}`}>
        <select
          ref={ref}
          {...props}
          className={`appearance-none bg-transparent ring-1 ring-border rounded-full pl-3 pr-9 py-2 focus:outline-none focus:ring-primary transition-shadow cursor-pointer ${className}`}
        >
          {children}
        </select>
        <ChevronDown
          aria-hidden
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground"
        />
      </div>
    );
  }
);
StyledSelect.displayName = "StyledSelect";
