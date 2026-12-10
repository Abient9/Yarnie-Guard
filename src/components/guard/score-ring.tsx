import { animate, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";

/**
 * Animated security score ring. The number counts and the arc sweeps
 * together; under reduced motion both snap to the final value.
 */
export function ScoreRing({
  score,
  size = 132,
  label = "Guard score",
}: {
  score: number;
  size?: number;
  label?: string;
}) {
  const reduce = useReducedMotion();
  const [display, setDisplay] = useState(reduce ? score : 0);
  const prev = useRef(reduce ? score : 0);

  useEffect(() => {
    if (reduce) {
      setDisplay(score);
      prev.current = score;
      return;
    }
    const controls = animate(prev.current, score, {
      duration: 0.9,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => setDisplay(Math.round(v)),
    });
    prev.current = score;
    return () => controls.stop();
  }, [score, reduce]);

  const stroke = Math.max(8, size * 0.075);
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const filled = (Math.max(0, Math.min(100, display)) / 100) * circumference;
  const tone =
    display >= 85
      ? "stroke-[oklch(0.62_0.11_150)]"
      : display >= 60
        ? "stroke-[oklch(0.72_0.13_75)]"
        : "stroke-destructive";

  return (
    <div
      className="relative inline-grid place-items-center shrink-0"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${label}: ${score} out of 100`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          className="stroke-border"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${filled} ${circumference}`}
          className={`${tone} transition-[stroke] duration-500`}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <p className="font-display leading-none tabular-nums" style={{ fontSize: size * 0.34 }}>
            {display}
          </p>
          <p className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground mt-1">
            / 100
          </p>
        </div>
      </div>
    </div>
  );
}
