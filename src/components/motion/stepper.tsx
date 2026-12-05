import { motion, useReducedMotion } from "framer-motion";
import { Check } from "lucide-react";

export type StepDef = { key: string; label: string };

export function CheckoutStepper({
  steps,
  currentIndex,
  onJump,
}: {
  steps: StepDef[];
  currentIndex: number;
  onJump?: (index: number) => void;
}) {
  const reduce = useReducedMotion();
  return (
    <ol className="flex items-center gap-2 sm:gap-3 mb-8" aria-label="Checkout progress">
      {steps.map((s, i) => {
        const state = i < currentIndex ? "done" : i === currentIndex ? "current" : "todo";
        const clickable = onJump && i < currentIndex;
        return (
          <li key={s.key} className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              disabled={!clickable}
              onClick={() => clickable && onJump?.(i)}
              className={`relative flex items-center gap-2 px-3 py-2 rounded-full font-mono text-[10px] uppercase tracking-widest ring-1 transition-colors ${
                state === "current"
                  ? "text-background ring-foreground"
                  : state === "done"
                  ? "text-foreground ring-border hover:ring-primary"
                  : "text-muted-foreground ring-border"
              } ${clickable ? "cursor-pointer" : "cursor-default"}`}
              aria-current={state === "current" ? "step" : undefined}
            >
              {state === "current" && (
                <motion.span
                  layoutId="checkout-step-pill"
                  className="absolute inset-0 rounded-full bg-foreground -z-0"
                  transition={
                    reduce
                      ? { duration: 0 }
                      : { type: "spring", stiffness: 380, damping: 30 }
                  }
                />
              )}
              <span className="relative z-10 flex items-center gap-2">
                <span
                  className={`grid place-items-center size-4 rounded-full text-[9px] ${
                    state === "done" ? "bg-primary text-primary-foreground" : "ring-1 ring-current"
                  }`}
                >
                  {state === "done" ? (
                    <motion.span
                      initial={reduce ? false : { scale: 0, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ duration: 0.18 }}
                    >
                      <Check className="size-2.5" />
                    </motion.span>
                  ) : (
                    i + 1
                  )}
                </span>
                <span className="hidden sm:inline">{s.label}</span>
              </span>
            </button>
            {i < steps.length - 1 && (
              <span className="h-px w-4 sm:w-8 bg-border" aria-hidden="true" />
            )}
          </li>
        );
      })}
    </ol>
  );
}
