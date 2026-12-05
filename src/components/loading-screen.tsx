import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";

/**
 * Shown during route transitions with a slight delay so short loads don't flash.
 */
export function LoadingScreen() {
  const isLoading = useRouterState({ select: (s) => s.isLoading || s.status === "pending" });
  const reduce = useReducedMotion();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!isLoading) {
      setVisible(false);
      return;
    }
    const t = setTimeout(() => setVisible(true), 180);
    return () => clearTimeout(t);
  }, [isLoading]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[60] pointer-events-none grid place-items-center bg-background/70 backdrop-blur-sm"
          aria-hidden="true"
        >
          <motion.div
            animate={reduce ? undefined : { scale: [1, 1.08, 1] }}
            transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
            className="flex flex-col items-center gap-3"
          >
            <div className="size-10 rounded-full bg-gradient-yarn ring-1 ring-primary/30 shadow-tactile" />
            <div className="flex gap-1.5">
              {[0, 1, 2].map((i) => (
                <motion.span
                  key={i}
                  className="size-1.5 rounded-full bg-primary"
                  animate={{ opacity: [0.3, 1, 0.3] }}
                  transition={{ duration: 1, repeat: Infinity, delay: i * 0.15 }}
                />
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Inline three-dot loader for use inside buttons and small surfaces. */
export function InlineLoader({ label, className = "" }: { label?: string; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <span className={`inline-flex items-center gap-2 ${className}`} aria-live="polite">
      <span className="flex gap-1">
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="size-1.5 rounded-full bg-current"
            animate={reduce ? undefined : { opacity: [0.3, 1, 0.3], y: [0, -2, 0] }}
            transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.12, ease: "easeInOut" }}
          />
        ))}
      </span>
      {label ? <span>{label}</span> : null}
    </span>
  );
}
