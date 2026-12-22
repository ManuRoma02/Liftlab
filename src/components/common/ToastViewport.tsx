import { useCallback, useEffect, useRef, useState } from "react";
import { Check, AlertTriangle, Info, X } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { TOAST_EVENT, type ToastDetail } from "../../lib/toast";
import { triggerHaptic } from "../../lib/haptics";
import {
  CURTAIN_TRANSITION,
  getCurtainDragElastic,
  getCurtainVariants,
  shouldDismissCurtain,
} from "../../lib/motion";
import { useLiftMotion } from "../../lib/useLiftMotion";
import { NOTHING_TRANSITIONS, useIsNothingTheme } from "../../lib/theme";

type ToastItem = ToastDetail & {
  id: number;
  durationMs: number;
  remainingMs: number;
  startedAt: number;
};

export function ToastViewport() {
  const { reduce, reducedFade } = useLiftMotion();
  const isNothing = useIsNothingTheme();
  const curtainVariants = getCurtainVariants(-1);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(0);
  const timersRef = useRef<Map<number, number>>(new Map());

  const clearTimer = useCallback((id: number) => {
    const timerId = timersRef.current.get(id);
    if (timerId !== undefined) {
      window.clearTimeout(timerId);
      timersRef.current.delete(id);
    }
  }, []);

  const scheduleDismiss = useCallback((id: number, delayMs: number) => {
    clearTimer(id);
    const timerId = window.setTimeout(() => {
      timersRef.current.delete(id);
      setToasts((current) => current.filter((toast) => toast.id !== id));
    }, Math.max(400, delayMs));
    timersRef.current.set(id, timerId);
  }, [clearTimer]);

  const dismissToast = useCallback((id: number) => {
    clearTimer(id);
    triggerHaptic("light");
    setToasts((current) => current.filter((item) => item.id !== id));
  }, [clearTimer]);

  const pauseToast = useCallback((id: number) => {
    clearTimer(id);
    setToasts((current) =>
      current.map((item) => {
        if (item.id !== id) return item;
        const elapsed = Date.now() - item.startedAt;
        return { ...item, remainingMs: Math.max(600, item.remainingMs - elapsed) };
      }),
    );
  }, [clearTimer]);

  const resumeToast = useCallback((id: number) => {
    setToasts((current) =>
      current.map((item) => {
        if (item.id !== id) return item;
        scheduleDismiss(id, item.remainingMs);
        return { ...item, startedAt: Date.now() };
      }),
    );
  }, [scheduleDismiss]);

  useEffect(() => {
    const handleToast = (event: Event) => {
      const { message, tone, action, durationMs } = (event as CustomEvent<ToastDetail>).detail;
      const id = nextId.current++;
      const totalMs = durationMs ?? (action ? 5000 : tone === "error" ? 4200 : 2800);
      triggerHaptic(tone === "error" ? "warning" : tone === "success" ? "success" : "light");
      setToasts((current) => [
        ...current.slice(-1),
        { id, message, tone, action, durationMs: totalMs, remainingMs: totalMs, startedAt: Date.now() },
      ]);
      scheduleDismiss(id, totalMs);
    };

    window.addEventListener(TOAST_EVENT, handleToast);
    return () => {
      window.removeEventListener(TOAST_EVENT, handleToast);
      timersRef.current.forEach((timerId) => window.clearTimeout(timerId));
      timersRef.current.clear();
    };
  }, [scheduleDismiss]);

  return (
    <div
      className="fixed left-0 right-0 top-[calc(env(safe-area-inset-top,0px)+16px)] z-[10000] flex flex-col items-center gap-2 pointer-events-none px-4"
      aria-live="polite"
      aria-atomic="false"
    >
      <AnimatePresence>
        {toasts.map((toast) => {
          const isSuccess = toast.tone === "success";
          const isError = toast.tone === "error";

          return (
            <motion.div
              key={toast.id}
              role={isError ? "alert" : "status"}
              tabIndex={0}
              variants={reduce ? undefined : curtainVariants}
              initial={reduce ? { opacity: 0 } : "initial"}
              animate={reduce ? { opacity: 1 } : "animate"}
              exit={
                reduce
                  ? { opacity: 0, transition: isNothing ? NOTHING_TRANSITIONS.micro : reducedFade }
                  : "exit"
              }
              transition={reduce ? reducedFade : CURTAIN_TRANSITION}
              drag={reduce ? false : "y"}
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={getCurtainDragElastic(-1)}
              onDragEnd={(_, info) => {
                if (shouldDismissCurtain(-1, info.offset.y, info.velocity.y)) {
                  dismissToast(toast.id);
                }
              }}
              onMouseEnter={() => pauseToast(toast.id)}
              onMouseLeave={() => resumeToast(toast.id)}
              onFocus={() => pauseToast(toast.id)}
              onBlur={() => resumeToast(toast.id)}
              onClick={() => dismissToast(toast.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  dismissToast(toast.id);
                }
              }}
              className={
                isNothing
                  ? "pointer-events-auto flex items-center gap-2 px-4 py-2 max-w-sm rounded-lg border border-[#333333] bg-[var(--surface-modal)] cursor-pointer select-none active:opacity-75 transition-opacity focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
                  : "pointer-events-auto flex items-center gap-2 px-4 py-2 max-w-sm rounded-full border border-white/14 bg-[var(--surface-modal)] shadow-[0_12px_36px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.12)] cursor-pointer select-none active:scale-[0.97] transition-transform duration-150 ease-out focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              }
            >
              {isNothing ? (
                <>
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      isError ? "bg-[#FF6961]" : isSuccess ? "bg-white" : "bg-[#999999]"
                    }`}
                    aria-hidden="true"
                  />
                  <span
                    className={`text-[11px] font-semibold tracking-tight shrink-0 ${
                      isError ? "text-[#FF6961]" : isSuccess ? "text-white" : "text-[var(--text-muted)]"
                    }`}
                  >
                    {isError ? "Errore" : isSuccess ? "Salvato" : "Info"}
                  </span>
                  <p className="text-[13px] font-medium text-[#E8E8E8] tracking-tight leading-snug">
                    {toast.message}
                  </p>
                </>
              ) : (
                <>
                  <div
                    className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                      isError
                        ? "bg-[#FF453A]/20 text-[#FF6961] border border-[#FF453A]/30"
                        : isSuccess
                        ? "bg-[var(--accent-primary)]/20 text-[var(--accent-text)] border border-[var(--accent-primary)]/30"
                        : "bg-[#0A84FF]/20 text-[#0A84FF] border border-[#0A84FF]/30"
                    }`}
                  >
                    {isError ? (
                      <AlertTriangle className="w-3 h-3 stroke-[2.5]" />
                    ) : isSuccess ? (
                      <Check className="w-3 h-3 stroke-[3]" />
                    ) : (
                      <Info className="w-3 h-3 stroke-[2.5]" />
                    )}
                  </div>
                  <p className="text-[13px] font-semibold text-white tracking-tight leading-snug">
                    {toast.message}
                  </p>
                </>
              )}
              {toast.action && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toast.action?.onClick();
                    dismissToast(toast.id);
                  }}
                  className={
                    isNothing
                      ? "hit-slop-44 shrink-0 px-4 py-2 text-[13px] font-semibold tracking-tight text-[var(--accent-text)] hover:text-white cursor-pointer"
                      : "hit-slop-44 shrink-0 px-4 py-2 rounded-full bg-white/10 hover:bg-white/15 text-[13px] font-semibold text-[var(--accent-text)] cursor-pointer active:scale-[0.97] transition-transform duration-150 ease-out"
                  }
                >
                  {toast.action.label}
                </button>
              )}
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={(e) => {
                  e.stopPropagation();
                  dismissToast(toast.id);
                }}
                className={
                  isNothing
                    ? "hit-slop-44 ml-1 text-[var(--text-muted)] hover:text-white p-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] rounded-full cursor-pointer shrink-0"
                    : "hit-slop-44 ml-1 text-white/70 hover:text-white rounded-full p-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 cursor-pointer shrink-0"
                }
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
