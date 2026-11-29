import { useEffect, useRef, useState } from "react";
import { Check, AlertTriangle, Info, X } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { TOAST_EVENT, type ToastDetail } from "../../lib/toast";
import { triggerHaptic } from "../../lib/haptics";
import { APPLE_SPRINGS } from "../../lib/motion";
import { useLiftMotion } from "../../lib/useLiftMotion";
import { NOTHING_TRANSITIONS, useIsNothingTheme } from "../../lib/theme";

type ToastItem = ToastDetail & { id: number };

export function ToastViewport() {
  const { reduce, reducedFade } = useLiftMotion();
  const isNothing = useIsNothingTheme();
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(0);
  const timersRef = useRef<Map<number, number>>(new Map());

  const dismissToast = (id: number) => {
    const timerId = timersRef.current.get(id);
    if (timerId !== undefined) {
      window.clearTimeout(timerId);
      timersRef.current.delete(id);
    }
    triggerHaptic("light");
    setToasts((current) => current.filter((item) => item.id !== id));
  };

  useEffect(() => {
    const handleToast = (event: Event) => {
      const { message, tone } = (event as CustomEvent<ToastDetail>).detail;
      const id = nextId.current++;
      triggerHaptic(tone === "error" ? "warning" : tone === "success" ? "success" : "light");
      setToasts((current) => [...current.slice(-1), { id, message, tone }]);
      const timerId = window.setTimeout(() => {
        timersRef.current.delete(id);
        setToasts((current) => current.filter((toast) => toast.id !== id));
      }, tone === "error" ? 4200 : 2800);
      timersRef.current.set(id, timerId);
    };

    window.addEventListener(TOAST_EVENT, handleToast);
    return () => {
      window.removeEventListener(TOAST_EVENT, handleToast);
      timersRef.current.forEach((timerId) => window.clearTimeout(timerId));
      timersRef.current.clear();
    };
  }, []);

  return (
    <div
      className="fixed left-0 right-0 top-[calc(env(safe-area-inset-top,0px)+0.75rem)] z-[10000] flex flex-col items-center gap-2 pointer-events-none px-4"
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
              initial={reduce || isNothing ? { opacity: 0, y: isNothing ? -4 : 0 } : { opacity: 0, y: -8, scale: 0.96 }}
              animate={reduce || isNothing ? { opacity: 1, y: 0 } : { opacity: 1, y: 0, scale: 1 }}
              exit={reduce || isNothing ? { opacity: 0, transition: isNothing ? NOTHING_TRANSITIONS.micro : reducedFade } : { opacity: 0, y: -8, scale: 0.96, transition: { duration: 0.12 } }}
              transition={reduce ? reducedFade : isNothing ? NOTHING_TRANSITIONS.micro : APPLE_SPRINGS.snappy}
              onClick={() => dismissToast(toast.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  dismissToast(toast.id);
                }
              }}
              className={
                isNothing
                  ? "pointer-events-auto flex items-center gap-2.5 px-3.5 py-2 max-w-sm rounded-lg border border-[#333333] bg-[#111111] cursor-pointer select-none active:opacity-75 transition-opacity focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D71921]"
                  : "pointer-events-auto flex items-center gap-2.5 px-4 py-2.5 max-w-sm rounded-full border border-white/12 bg-[#161618]/92 backdrop-blur-md shadow-[0_12px_36px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.12)] cursor-pointer select-none active:scale-95 transition-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              }
            >
              {isNothing ? (
                <>
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      isError ? "bg-[#D71921]" : isSuccess ? "bg-white" : "bg-[#999999]"
                    }`}
                    aria-hidden="true"
                  />
                  <span
                    className={`font-space-mono text-[10px] font-bold uppercase tracking-[0.08em] shrink-0 ${
                      isError ? "text-[#D71921]" : isSuccess ? "text-white" : "text-[#999999]"
                    }`}
                  >
                    {isError ? "[ERROR]" : isSuccess ? "[SAVED]" : "[SYNC]"}
                  </span>
                  <p className="text-xs font-medium text-[#E8E8E8] tracking-tight leading-snug">
                    {toast.message}
                  </p>
                </>
              ) : (
                <>
                  <div
                    className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                      isError
                        ? "bg-[#FF453A]/20 text-[#FF453A] border border-[#FF453A]/30"
                        : isSuccess
                        ? "bg-[#30D158]/20 text-[#30D158] border border-[#30D158]/30"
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
                  <p className="text-xs font-semibold text-white tracking-tight leading-snug">
                    {toast.message}
                  </p>
                </>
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
                    ? "ml-0.5 text-[#999999] hover:text-white p-0.5 font-space-mono text-[10px] focus:outline-none cursor-pointer shrink-0"
                    : "ml-0.5 text-white/55 hover:text-white rounded-full p-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 cursor-pointer shrink-0"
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
