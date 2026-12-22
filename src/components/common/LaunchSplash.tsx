import React, { useEffect, useRef } from "react";
import { motion } from "motion/react";
import { useIsNothingTheme } from "../../lib/theme";
import { useLiftMotion } from "../../lib/useLiftMotion";

const SNAPPY_EASE = [0.22, 1, 0.36, 1] as const;

export function LaunchSplash({ onDone }: { onDone: () => void }) {
  const isNothing = useIsNothingTheme();
  const { reduce } = useLiftMotion();
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    const durationMs = reduce ? 260 : 950;
    const timer = window.setTimeout(() => {
      doneRef.current();
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [reduce]);

  return (
    <motion.div
      key="liftlab-launch-splash"
      role="status"
      aria-label="LiftLab loading"
      onClick={() => doneRef.current()}
      initial={{ opacity: 1 }}
      exit={
        reduce
          ? { opacity: 0, transition: { duration: 0.12, ease: "easeOut" } }
          : {
              opacity: 0,
              scale: 1.03,
              transition: { duration: 0.18, ease: SNAPPY_EASE },
            }
      }
      className="fixed inset-0 z-[99999] flex flex-col items-center justify-center select-none cursor-pointer overflow-hidden bg-[var(--surface-bg)]"
      style={
        isNothing
          ? {
              backgroundImage: "radial-gradient(circle, #262626 1px, transparent 1px)",
              backgroundSize: "20px 20px",
            }
          : undefined
      }
    >
      {/* Animated Ceramic / Dot-Matrix Emblem Container */}
      <motion.div
        initial={reduce ? { opacity: 1 } : { opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={reduce ? { duration: 0.12 } : { duration: 0.26, ease: SNAPPY_EASE }}
        className={
          isNothing
            ? "relative w-24 h-24 rounded-2xl bg-[var(--surface-card)] border border-[#333333] flex items-center justify-center overflow-hidden"
            : "relative w-24 h-24 rounded-[28px] bg-[#11131B] border border-white/15 shadow-[0_24px_60px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.22)] flex items-center justify-center overflow-hidden"
        }
      >
        {/* Specular Light Sweep (GPU translateX only) */}
        {!reduce && !isNothing && (
          <motion.div
            aria-hidden="true"
            initial={{ x: "-130%" }}
            animate={{ x: "140%" }}
            transition={{ delay: 0.26, duration: 0.42, ease: SNAPPY_EASE }}
            className="absolute inset-y-0 w-1/2 pointer-events-none"
            style={{
              background:
                "linear-gradient(110deg, transparent 10%, rgba(255,255,255,0.24) 50%, transparent 90%)",
            }}
          />
        )}

        {/* Twin-L Interlocking Assembly SVG */}
        <svg
          viewBox="112 112 288 288"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-16 h-16 relative z-10"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="splash-emGrad" x1="136" y1="136" x2="376" y2="376" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#47F880" />
              <stop offset="40%" stopColor="#30D158" />
              <stop offset="100%" stopColor="#158232" />
            </linearGradient>
            <linearGradient id="splash-emCrest" x1="136" y1="136" x2="224" y2="160" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#B2FFCB" />
              <stop offset="100%" stopColor="#30D158" />
            </linearGradient>
            <linearGradient id="splash-whiteGrad" x1="264" y1="136" x2="376" y2="248" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="65%" stopColor="#F2F5F9" />
              <stop offset="100%" stopColor="#D2D8E4" />
            </linearGradient>
          </defs>

          {/* Outer L (Lift) */}
          <motion.g
            initial={reduce ? false : { opacity: 0, x: -14, y: 14 }}
            animate={{ opacity: 1, x: 0, y: 0 }}
            transition={reduce ? { duration: 0.1 } : { duration: 0.3, ease: SNAPPY_EASE }}
          >
            {isNothing ? (
              <path d="M 144 136 H 216 V 296 H 376 V 376 H 144 Z" fill="#FFFFFF" />
            ) : (
              <>
                <path
                  d="M 154 136 C 144 136 136 144 136 154 L 136 348 C 136 363 148 376 164 376 L 358 376 C 368 376 376 368 376 358 L 376 306 C 376 296 368 288 358 288 L 236 288 C 229 288 224 283 224 276 L 224 154 C 224 144 216 136 206 136 Z"
                  fill="url(#splash-emGrad)"
                />
                <path
                  d="M 154 136 C 144 136 136 144 136 154 L 136 164 L 224 164 L 224 154 C 224 144 216 136 206 136 Z"
                  fill="url(#splash-emCrest)"
                  opacity="0.45"
                />
              </>
            )}
          </motion.g>

          {/* Interlocking Inner L (Lab) */}
          <motion.g
            initial={reduce ? false : { opacity: 0, x: 14, y: -14 }}
            animate={{ opacity: 1, x: 0, y: 0 }}
            transition={
              reduce ? { duration: 0.1 } : { delay: 0.08, duration: 0.28, ease: SNAPPY_EASE }
            }
          >
            {isNothing ? (
              <>
                <path d="M 264 136 H 308 V 204 H 376 V 248 H 264 Z" fill="#D71921" />
                <circle cx="352" cy="160" r="14" fill="#FFFFFF" />
              </>
            ) : (
              <path
                d="M 276 136 C 269 136 264 141 264 148 L 264 232 C 264 241 271 248 280 248 L 364 248 C 371 248 376 243 376 236 L 376 216 C 376 209 371 204 364 204 L 316 204 C 312 204 308 200 308 196 L 308 148 C 308 141 303 136 296 136 Z"
                fill="url(#splash-whiteGrad)"
              />
            )}
          </motion.g>
        </svg>
      </motion.div>

      {/* Wordmark & Precision Progress Line */}
      <motion.div
        initial={reduce ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={reduce ? { duration: 0.1 } : { delay: 0.2, duration: 0.24, ease: SNAPPY_EASE }}
        className="mt-6 flex flex-col items-center gap-4"
      >
        <div
          className={
            isNothing
              ? "font-space-mono font-bold text-base uppercase tracking-[0.18em] text-white flex items-center"
              : "font-sans font-black text-2xl tracking-[0.06em] flex items-center"
          }
        >
          <span className="text-white">LIFT</span>
          <span
            className="inline-block w-1.5 h-1.5 rounded-full mx-2 bg-[var(--accent-primary)]"
            aria-hidden="true"
          />
          <span className={isNothing ? "text-[#E8E8E8]" : "text-[var(--accent-text)]"}>LAB</span>
        </div>

        {/* Sleek GPU-scaled progress line */}
        <div
          className={`w-24 h-0.5 rounded-full overflow-hidden ${
            isNothing ? "bg-[#262626]" : "bg-white/10"
          }`}
        >
          <motion.div
            initial={{ scaleX: reduce ? 1 : 0 }}
            animate={{ scaleX: 1 }}
            transition={reduce ? { duration: 0 } : { delay: 0.12, duration: 0.72, ease: SNAPPY_EASE }}
            style={{ transformOrigin: "left" }}
            className="w-full h-full bg-[var(--accent-primary)]"
          />
        </div>
      </motion.div>
    </motion.div>
  );
}
