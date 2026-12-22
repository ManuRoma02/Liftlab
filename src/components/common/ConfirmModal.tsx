import React, { useRef } from "react";
import { createPortal } from "react-dom";
import { Trash2, Trophy, CheckCircle2, AlertTriangle } from "lucide-react";
import { motion } from "motion/react";
import { triggerHaptic } from "../../lib/haptics";
import { useLiftMotion } from "../../lib/useLiftMotion";
import { MODAL_SCALE_VARIANTS, MODAL_TRANSITION } from "../../lib/motion";
import { useModalDismiss, useModalFocusTrap } from "../../lib/modalStack";
import { useAndroidSwipeBack } from "../../lib/useAndroidSwipeBack";
import { NOTHING_TRANSITIONS, useIsNothingTheme } from "../../lib/theme";

export interface ConfirmModalProps {
  key?: React.Key;
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  title?: string;
  icon?: "default" | "finish" | "warning";
}

export function ConfirmModal({
  message,
  onConfirm,
  onCancel,
  confirmLabel,
  cancelLabel = "Annulla",
  destructive = false,
  title,
  icon = "default",
}: ConfirmModalProps) {
  const Icon = destructive
    ? Trash2
    : icon === "finish"
    ? Trophy
    : icon === "warning"
    ? AlertTriangle
    : CheckCircle2;

  const { reduce, reducedFade } = useLiftMotion();
  const isNothing = useIsNothingTheme();
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalDismiss(true, onCancel);
  useModalFocusTrap(true, dialogRef);
  const finalConfirmLabel = confirmLabel || (destructive ? "Elimina" : "Salva");

  // Android system horizontal swipe-to-back gesture
  const { dragX, scrimOpacity, swipeStyle, swipeHandlers } = useAndroidSwipeBack({
    onDismiss: onCancel,
    enabled: true,
    edgeOnly: false,
  });

  const modalNode = (
    <motion.div
      key="confirm-modal-scrim"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      style={dragX > 0 ? { opacity: scrimOpacity } : undefined}
      transition={{ duration: 0.14, ease: "easeOut" }}
      onClick={(e) => {
        e.stopPropagation();
        triggerHaptic("light");
        onCancel();
      }}
      className="fixed inset-0 bg-black/80 z-[9999] flex items-center justify-center p-4"
    >
        <motion.div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label={title || (destructive ? "Confirm destructive action" : "Confirm action")}
          aria-describedby="confirm-modal-message"
          onClick={(e) => e.stopPropagation()}
          {...swipeHandlers}
          initial={reduce ? { opacity: 0 } : MODAL_SCALE_VARIANTS.initial}
          animate={reduce ? { opacity: 1 } : MODAL_SCALE_VARIANTS.animate}
          exit={reduce ? { opacity: 0 } : MODAL_SCALE_VARIANTS.exit}
          transition={reduce ? reducedFade : isNothing ? NOTHING_TRANSITIONS.panel : MODAL_TRANSITION}
          style={swipeStyle}
          className={
            isNothing
              ? "bg-[var(--surface-modal)] border border-[#333333] rounded-2xl w-full max-w-sm p-6 flex flex-col items-center text-center gap-4 relative overflow-hidden select-none"
              : "bg-[var(--surface-modal)] border border-white/16 rounded-3xl w-full max-w-sm p-6 shadow-[0_24px_60px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.14)] flex flex-col items-center text-center gap-4 relative overflow-hidden select-none"
          }
        >
          {/* iOS Alert Icon */}
          <div
            className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
              destructive
                ? "bg-[#FF453A]/15 text-[#FF6961] border border-[#FF453A]/25"
                : isNothing
                  ? "bg-white/10 text-white border border-[#333333]"
                  : "bg-[var(--accent-primary)]/15 text-[var(--accent-text)] border border-[var(--accent-primary)]/25"
            }`}
          >
            <Icon className="w-6 h-6" strokeWidth={2.2} />
          </div>

          <div className="flex flex-col gap-2 w-full">
            {title && (
              <h2 className="text-white font-bold text-base tracking-tight text-balance">
                {title}
              </h2>
            )}
            <p id="confirm-modal-message" className="text-[var(--text-muted)] text-base leading-relaxed text-pretty">
              {message}
            </p>
          </div>

          {/* iOS Alert Actions */}
          <div className="flex gap-2 w-full pt-2">
            <button
              type="button"
              autoFocus
              onClick={() => {
                triggerHaptic("light");
                onCancel();
              }}
              className="flex-1 min-h-[44px] py-2.5 px-4 rounded-full font-semibold text-[13px] text-white bg-white/10 hover:bg-white/15 active:scale-[0.97] transition-[background-color,transform] duration-150 ease-out cursor-pointer flex items-center justify-center"
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic(destructive ? "warning" : "success");
                onConfirm();
              }}
              className={`flex-1 min-h-[44px] py-2.5 px-4 rounded-full font-bold text-[13px] active:scale-[0.97] hover:opacity-92 transition-[opacity,transform] duration-150 ease-out cursor-pointer flex items-center justify-center ${
                destructive
                  ? "bg-[#D70015] text-white hover:brightness-105"
                  : isNothing
                    ? "bg-[#D71921] text-white hover:brightness-105"
                    : "bg-[var(--accent-primary)] text-black hover:brightness-105"
              }`}
            >
              {finalConfirmLabel}
            </button>
          </div>
        </motion.div>
      </motion.div>
  );

  if (typeof document === "undefined") return modalNode;
  return createPortal(modalNode, document.body);
}

export { useModalDismiss, useBackDismiss } from "../../lib/modalStack";
