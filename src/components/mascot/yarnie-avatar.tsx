import { useEffect, useId, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";

export type YarnieVisualState = "idle" | "listening" | "thinking" | "speaking" | "offline";

interface YarnieAvatarProps {
  state?: YarnieVisualState;
  size?: number;
  className?: string;
  trackCursor?: boolean;
  showPaws?: boolean;
}

/**
 * Boutique handcrafted Yarnie crochet mascot SVG with knit beanie,
 * expressive glossy eyes, cursor eye-tracking, poke reaction, and peeking paws.
 */
export function YarnieAvatar({
  state = "idle",
  size = 44,
  className = "",
  trackCursor = true,
  showPaws = false,
}: YarnieAvatarProps) {
  const uid = useId().replace(/:/g, "");
  const reduceMotion = useReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const [blinking, setBlinking] = useState(false);
  const [poked, setPoked] = useState(false);
  const [gaze, setGaze] = useState({ x: 0, y: 0 });

  useEffect(() => {
    if (reduceMotion) return;
    let blinkTimeout: ReturnType<typeof setTimeout> | undefined;
    const interval = setInterval(() => {
      setBlinking(true);
      blinkTimeout = setTimeout(() => setBlinking(false), 150);
    }, 4000);

    return () => {
      clearInterval(interval);
      if (blinkTimeout) clearTimeout(blinkTimeout);
    };
  }, [reduceMotion]);

  useEffect(() => {
    if (reduceMotion || !trackCursor || typeof window === "undefined") {
      setGaze({ x: 0, y: 0 });
      return;
    }

    let rafId: number | null = null;
    const onPointerMove = (e: PointerEvent) => {
      if (rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;
        const el = containerRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = e.clientX - cx;
        const dy = e.clientY - cy;
        const dist = Math.hypot(dx, dy) || 1;
        const maxOffset = 1.9;
        const factor = Math.min(1, dist / 220) * maxOffset;
        setGaze({
          x: (dx / dist) * factor,
          y: (dy / dist) * factor,
        });
      });
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [reduceMotion, trackCursor]);

  const handlePoke = () => {
    if (reduceMotion) return;
    setPoked(true);
    setTimeout(() => setPoked(false), 450);
  };

  const bobAnimate = reduceMotion
    ? undefined
    : poked
      ? { scale: [1, 1.15, 0.93, 1], rotate: [0, -6, 6, 0] }
      : state === "speaking"
        ? { y: [0, -3, 0], scale: [1, 1.03, 1] }
        : { y: [0, -2, 0] };

  const bobTransition = reduceMotion
    ? undefined
    : poked
      ? { duration: 0.42, ease: "easeOut" as const }
      : {
          duration: state === "speaking" ? 0.65 : 2.8,
          repeat: Infinity,
          ease: "easeInOut" as const,
        };

  const faceGrad = `y-face-${uid}`;
  const beanieGrad = `y-beanie-${uid}`;
  const cheekGrad = `y-cheek-${uid}`;

  return (
    <motion.div
      ref={containerRef}
      onClick={handlePoke}
      className={`relative inline-flex items-center justify-center select-none ${className}`}
      style={{ width: size, height: size }}
      animate={bobAnimate}
      transition={bobTransition}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 80 80"
        width={size}
        height={size}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="overflow-visible drop-shadow-sm"
      >
        <defs>
          <radialGradient id={faceGrad} cx="35%" cy="30%" r="72%">
            <stop offset="0%" stopColor="#FFFBF8" />
            <stop offset="65%" stopColor="#FBECE8" />
            <stop offset="100%" stopColor="#F2D2D4" />
          </radialGradient>
          <linearGradient id={beanieGrad} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#DF7A8E" />
            <stop offset="100%" stopColor="#B84B63" />
          </linearGradient>
          <radialGradient id={cheekGrad} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#EE7C93" stopOpacity={poked ? "0.65" : "0.42"} />
            <stop offset="100%" stopColor="#EE7C93" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Pom-pom on top of knit beanie */}
        <circle cx="40" cy="9.5" r="6" fill="#FFF7F4" stroke="#B84B63" strokeWidth="2" />
        <path d="M37 8C38.5 6.5 41.5 6.5 43 8" stroke="#DF7A8E" strokeWidth="1.4" strokeLinecap="round" />

        {/* Cozy Knit Beanie Dome */}
        <path
          d="M17 31C18 16 28 11 40 11C52 11 62 16 63 31Z"
          fill={`url(#${beanieGrad})`}
          stroke="#8E3349"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        {/* Knit Ribbing Lines on Beanie */}
        <path d="M27 16C26 21 25.5 25 25.5 28" stroke="#FFF4F4" strokeOpacity="0.35" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M40 12.5V27" stroke="#FFF4F4" strokeOpacity="0.35" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M53 16C54 21 54.5 25 54.5 28" stroke="#FFF4F4" strokeOpacity="0.35" strokeWidth="1.6" strokeLinecap="round" />

        {/* Beanie Folded Cuff */}
        <rect
          x="14.5"
          y="26.5"
          width="51"
          height="9"
          rx="4.5"
          fill="#E893A4"
          stroke="#8E3349"
          strokeWidth="2.2"
        />

        {/* Wooden Crochet Hook tucked at side */}
        <path d="M61 48L72 30" stroke="#9C6B4E" strokeWidth="3.2" strokeLinecap="round" />
        <path d="M72 30C73.5 27.8 75.5 28.5 74.5 31" stroke="#9C6B4E" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="69.5" cy="33.5" r="2.2" fill="#A5C9B0" />

        {/* Warm Amigurumi Face */}
        <ellipse
          cx="40"
          cy="48.5"
          rx="23.5"
          ry="20.5"
          fill={`url(#${faceGrad})`}
          stroke="#8E3349"
          strokeWidth="2.3"
        />

        {/* Expressive Eyebrows */}
        <path
          d={poked ? "M24 38.5Q29 35.5 33.5 38" : "M24.5 38.8Q29 36.8 33.5 38.5"}
          stroke="#5C3631"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <path
          d={poked ? "M46.5 38Q51 35.5 56 38.5" : "M46.5 38.5Q51 36.8 55.5 38.8"}
          stroke="#5C3631"
          strokeWidth="1.8"
          strokeLinecap="round"
        />

        {/* Rosy Gradient Cheeks */}
        <ellipse cx="23.5" cy="52" rx="5.8" ry="3.6" fill={`url(#${cheekGrad})`} />
        <ellipse cx="56.5" cy="52" rx="5.8" ry="3.6" fill={`url(#${cheekGrad})`} />

        {/* Glossy Expressive Eyes */}
        {poked && !reduceMotion ? (
          <>
            <path d="M25.5 47.5C27.5 43.8 31.5 43.8 33.5 47.5" stroke="#3D2622" strokeWidth="2.6" strokeLinecap="round" />
            <path d="M46.5 47.5C48.5 43.8 52.5 43.8 54.5 47.5" stroke="#3D2622" strokeWidth="2.6" strokeLinecap="round" />
          </>
        ) : blinking && !reduceMotion ? (
          <>
            <path d="M25.5 47C27.5 48.6 31.5 48.6 33.5 47" stroke="#3D2622" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M46.5 47C48.5 48.6 52.5 48.6 54.5 47" stroke="#3D2622" strokeWidth="2.4" strokeLinecap="round" />
          </>
        ) : (
          <>
            <circle cx="29.5" cy="46.5" r="5" fill="#FFFFFF" stroke="#5C3631" strokeOpacity="0.18" strokeWidth="0.9" />
            <circle cx="50.5" cy="46.5" r="5" fill="#FFFFFF" stroke="#5C3631" strokeOpacity="0.18" strokeWidth="0.9" />
            {/* Dark iris + cursor-tracking pupil */}
            <circle cx={29.5 + gaze.x} cy={46.5 + gaze.y} r="3.4" fill="#3A221E" />
            <circle cx={50.5 + gaze.x} cy={46.5 + gaze.y} r="3.4" fill="#3A221E" />
            {/* Warm amber lower reflection */}
            <ellipse cx={29.5 + gaze.x} cy={48 + gaze.y} rx="2" ry="0.9" fill="#9E624D" fillOpacity="0.55" />
            <ellipse cx={50.5 + gaze.x} cy={48 + gaze.y} rx="2" ry="0.9" fill="#9E624D" fillOpacity="0.55" />
            {/* Crisp specular catchlights */}
            <circle cx={30.8 + gaze.x * 0.7} cy={45 + gaze.y * 0.7} r="1.35" fill="#FFFFFF" />
            <circle cx={28.3 + gaze.x * 0.7} cy={47.8 + gaze.y * 0.7} r="0.6" fill="#FFFFFF" />
            <circle cx={51.8 + gaze.x * 0.7} cy={45 + gaze.y * 0.7} r="1.35" fill="#FFFFFF" />
            <circle cx={49.3 + gaze.x * 0.7} cy={47.8 + gaze.y * 0.7} r="0.6" fill="#FFFFFF" />
          </>
        )}

        {/* Stitched Nose & Smile */}
        <path d="M38.5 50.8L40 52.5L41.5 50.8Z" fill="#B84B63" />
        <path
          d={
            state === "speaking" || poked
              ? "M35.5 54.5C37.5 58.8 42.5 58.8 44.5 54.5"
              : "M35.5 54.2C37.2 56.2 39.2 56 40 54.2C40.8 56 42.8 56.2 44.5 54.2"
          }
          stroke="#3A221E"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Sage Crochet Scarf */}
        <path
          d="M27 67.5C34 69.8 46 69.8 53 67.5L51 72C44 73.5 36 73.5 29 72Z"
          fill="#A5C9B0"
          stroke="#5B8568"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />

        {/* Peeking Crochet Paws */}
        {showPaws && (
          <>
            <ellipse cx="22" cy="68.5" rx="5.5" ry="3.5" fill={`url(#${faceGrad})`} stroke="#8E3349" strokeWidth="2" />
            <ellipse cx="58" cy="68.5" rx="5.5" ry="3.5" fill={`url(#${faceGrad})`} stroke="#8E3349" strokeWidth="2" />
          </>
        )}
      </svg>
    </motion.div>
  );
}
