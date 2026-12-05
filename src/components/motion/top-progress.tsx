import { motion, AnimatePresence } from "framer-motion";
import { useIsFetching } from "@tanstack/react-query";
import { useRouter, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";

/**
 * Global top progress bar. Reacts to router transitions AND any in-flight
 * TanStack Query. Shows after 40ms of activity, stays visible at least 250ms
 * so it doesn't flicker on near-instant navs.
 */
export function RouteProgress() {
  const router = useRouter();
  const isFetching = useIsFetching();
  const routerBusy = useRouterState({
    select: (s) => s.isLoading || s.status === "pending",
  });

  const [navTick, setNavTick] = useState(0);
  const navigatingRef = useRef(false);
  useEffect(() => {
    const un1 = router.subscribe("onBeforeNavigate", () => {
      navigatingRef.current = true;
      setNavTick((t) => t + 1);
    });
    const un2 = router.subscribe("onResolved", () => {
      navigatingRef.current = false;
      setNavTick((t) => t + 1);
    });
    return () => {
      un1();
      un2();
    };
  }, [router]);

  const busy = navigatingRef.current || routerBusy || isFetching > 0;

  const [show, setShow] = useState(false);
  const shownAtRef = useRef<number | null>(null);
  useEffect(() => {
    if (busy) {
      const t = setTimeout(() => {
        setShow(true);
        shownAtRef.current = Date.now();
      }, 40);
      return () => clearTimeout(t);
    }
    // enforce 250ms minimum-visible time
    const shownAt = shownAtRef.current;
    if (shownAt) {
      const elapsed = Date.now() - shownAt;
      const remaining = Math.max(0, 250 - elapsed);
      const t = setTimeout(() => {
        setShow(false);
        shownAtRef.current = null;
      }, remaining);
      return () => clearTimeout(t);
    }
    setShow(false);
  }, [busy, navTick]);

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          key="route-progress"
          className="fixed inset-x-0 top-0 z-[200] h-[3px] overflow-hidden pointer-events-none"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
        >
          <motion.div
            className="h-full w-1/3 bg-primary rounded-r-full shadow-[0_0_10px_hsl(var(--primary)/0.7)]"
            style={{ willChange: "transform" }}
            initial={{ x: "-100%" }}
            animate={{ x: "300%" }}
            transition={{ repeat: Infinity, duration: 0.9, ease: "easeInOut" }}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Legacy alias kept in case anything imports it. */
export const TopProgress = RouteProgress;
