"use client";

import { useEffect, useRef, useState } from "react";
import {
  animate,
  motion,
  useInView,
  useMotionValue,
  useTransform,
} from "framer-motion";
import { useReducedMotionSafe } from "@/lib/useReducedMotionSafe";

type Props = {
  value: number;
  suffix?: string;
  className?: string;
  duration?: number;
  /** light = softer glow for ice/white sections */
  tone?: "dark" | "light";
};

const SPARKS = [
  { top: "8%", left: "12%", delay: 0, size: 4 },
  { top: "18%", left: "78%", delay: 0.35, size: 3 },
  { top: "42%", left: "6%", delay: 0.7, size: 3.5 },
  { top: "55%", left: "88%", delay: 0.15, size: 4 },
  { top: "72%", left: "22%", delay: 0.55, size: 3 },
  { top: "78%", left: "70%", delay: 0.9, size: 3.5 },
  { top: "30%", left: "92%", delay: 1.1, size: 2.5 },
  { top: "88%", left: "48%", delay: 0.4, size: 3 },
];

export function ExperienceCounter({
  value,
  suffix = "+",
  className = "",
  duration = 1.8,
  tone = "dark",
}: Props) {
  const reduce = useReducedMotionSafe();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-40px" });
  const motionValue = useMotionValue(0);
  const rounded = useTransform(motionValue, (latest) => Math.round(latest));
  const [display, setDisplay] = useState(0);
  const [done, setDone] = useState(false);
  const light = tone === "light";

  useEffect(() => {
    const unsub = rounded.on("change", (v) => setDisplay(v));
    return () => unsub();
  }, [rounded]);

  useEffect(() => {
    if (!inView) return;
    if (reduce) {
      motionValue.set(value);
      return;
    }
    const controls = animate(motionValue, value, {
      duration,
      ease: [0.16, 1, 0.3, 1],
      onComplete: () => setDone(true),
    });
    return () => controls.stop();
  }, [inView, value, duration, motionValue, reduce]);

  return (
    <div ref={ref} className={`relative inline-flex items-end justify-center ${className}`}>
      {/* Soft pulsing glow behind the number */}
      <motion.span
        aria-hidden
        className={`pointer-events-none absolute left-1/2 top-1/2 h-[120%] w-[130%] -translate-x-1/2 -translate-y-1/2 rounded-full blur-2xl ${
          light ? "bg-[#2563eb]/20" : "bg-orange/25"
        }`}
        animate={
          reduce
            ? { opacity: light ? 0.25 : 0.35, scale: 1 }
            : {
                opacity: done
                  ? light
                    ? [0.25, 0.55, 0.25]
                    : [0.35, 0.7, 0.35]
                  : light
                    ? [0.12, 0.35, 0.18]
                    : [0.15, 0.45, 0.25],
                scale: done ? [1, 1.08, 1] : [0.9, 1.05, 1],
              }
        }
        transition={reduce ? { duration: 0 } : { duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
      />

      {/* Spark particles */}
      {!reduce
        ? SPARKS.map((spark, i) => (
            <motion.span
              key={i}
              aria-hidden
              className={`pointer-events-none absolute rounded-full ${
                light
                  ? "bg-[#e11d2e] shadow-[0_0_10px_rgba(225,29,46,0.55)]"
                  : "bg-orange shadow-[0_0_8px_rgba(225,29,46,0.9)]"
              }`}
              style={{
                top: spark.top,
                left: spark.left,
                width: spark.size,
                height: spark.size,
              }}
              initial={{ opacity: 0, scale: 0 }}
              animate={
                inView
                  ? {
                      opacity: [0, 1, 0.2, 1, 0],
                      scale: [0, 1.4, 0.7, 1.2, 0],
                      y: [0, -8, -14, -6, 0],
                    }
                  : { opacity: 0 }
              }
              transition={{
                duration: 2.2,
                delay: spark.delay,
                repeat: Infinity,
                repeatDelay: 0.4,
                ease: "easeInOut",
              }}
            />
          ))
        : null}

      <span className="relative z-[1] tabular-nums">
        {display}
        <motion.span
          className="text-[#e11d2e]"
          initial={{ opacity: 0, scale: 0.6 }}
          animate={
            reduce
              ? { opacity: 1, scale: 1 }
              : inView
              ? {
                  opacity: 1,
                  scale: 1,
                  textShadow: done
                    ? light
                      ? "0 0 14px rgba(225,29,46,0.45)"
                      : "0 0 18px rgba(225,29,46,0.75)"
                    : "none",
                }
              : undefined
          }
          transition={reduce ? { duration: 0 } : { delay: duration * 0.65, duration: 0.35 }}
        >
          {suffix}
        </motion.span>
      </span>

      {/* Tiny sparkle burst when count finishes */}
      {done && !reduce ? (
        <motion.span
          aria-hidden
          className="pointer-events-none absolute -right-1 -top-2 h-3 w-3 rotate-45 bg-orange"
          initial={{ opacity: 0, scale: 0 }}
          animate={{ opacity: [0, 1, 0], scale: [0.4, 1.3, 0], rotate: [45, 90, 135] }}
          transition={{ duration: 0.9, ease: "easeOut" }}
        />
      ) : null}
    </div>
  );
}
