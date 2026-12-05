import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";

type Props = {
  visible: boolean;
  onToggle: () => void;
  className?: string;
};

/**
 * Password reveal button with an SVG eye whose pupil tracks the cursor.
 * - Pupil follows pointer position (clamped within the eye).
 * - Occasional idle blink.
 * - On toggle, upper lid closes down to meet the lower lid.
 */
export function EyeToggle({ visible, onToggle, className = "" }: Props) {
  const reduce = useReducedMotion();
  const btnRef = useRef<HTMLButtonElement>(null);
  const pupilRef = useRef<SVGGElement>(null);
  const [blink, setBlink] = useState(false);

  // Cursor tracking
  useEffect(() => {
    if (reduce || visible) return;
    let raf = 0;
    let idleTimer: ReturnType<typeof setTimeout> | null = null;
    const onMove = (e: PointerEvent) => {
      const btn = btnRef.current;
      const pupil = pupilRef.current;
      if (!btn || !pupil) return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = btn.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const dx = e.clientX - cx;
        const dy = e.clientY - cy;
        const dist = Math.hypot(dx, dy) || 1;
        const max = 2.4; // SVG units of travel (viewBox 0-24)
        const scale = Math.min(dist / 180, 1) * max;
        const tx = (dx / dist) * scale;
        const ty = (dy / dist) * scale;
        pupil.style.transform = `translate(${tx}px, ${ty}px)`;
      });
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        if (pupil) pupil.style.transform = "translate(0px, 0px)";
      }, 1600);
    };
    window.addEventListener("pointermove", onMove);
    return () => {
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(raf);
      if (idleTimer) clearTimeout(idleTimer);
    };
  }, [reduce, visible]);

  // Idle blink
  useEffect(() => {
    if (reduce || visible) return;
    let cancelled = false;
    const loop = () => {
      const delay = 2500 + Math.random() * 5000;
      const t = setTimeout(() => {
        if (cancelled) return;
        setBlink(true);
        setTimeout(() => {
          if (cancelled) return;
          setBlink(false);
          loop();
        }, 140);
      }, delay);
      return t;
    };
    const t = loop();
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [reduce, visible]);

  const closed = visible || blink;

  return (
    <button
      ref={btnRef}
      type="button"
      onClick={onToggle}
      aria-label={visible ? "Hide password" : "Show password"}
      aria-pressed={visible}
      className={`text-muted-foreground hover:text-primary transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-md ${className}`}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="size-5"
        aria-hidden="true"
      >
        <defs>
          <clipPath id="eye-clip">
            <path d="M1 12C1 12 5 4 12 4C19 4 23 12 23 12V20H1V12Z" />
          </clipPath>
        </defs>

        {/* Upper lid: morphs from open arc to closed (matching lower) */}
        <path
          d={closed ? "M1 12C1 12 5 20 12 20C19 20 23 12 23 12" : "M1 12C1 12 5 4 12 4C19 4 23 12 23 12"}
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ transition: "d 180ms ease" }}
        />
        {/* Lower lid */}
        <path
          d="M1 12C1 12 5 20 12 20C19 20 23 12 23 12"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Pupil (hidden when closed) */}
        <g clipPath="url(#eye-clip)">
          <g
            ref={pupilRef}
            style={{
              transition: "transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 160ms ease",
              opacity: closed ? 0 : 1,
              transformBox: "fill-box",
            }}
          >
            <circle cx="12" cy="12" r="3.4" fill="currentColor" />
            <circle cx="13.1" cy="11" r="0.9" fill="var(--background, #fff)" />
          </g>
        </g>
      </svg>
    </button>
  );
}
