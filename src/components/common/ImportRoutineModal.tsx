import React, { useState, useRef } from "react";
import { X } from "lucide-react";
import { motion } from "motion/react";
import { triggerHaptic, hapticPress } from "../../lib/haptics";
import {
  MODAL_SCALE_VARIANTS,
  MODAL_TRANSITION,
  ERROR_SHAKE_X,
  ERROR_SHAKE_TRANSITION,
} from "../../lib/motion";
import { useLiftMotion } from "../../lib/useLiftMotion";
import { useIsNothingTheme, NOTHING_TRANSITIONS } from "../../lib/theme";
import { useModalDismiss, useModalFocusTrap } from "../../lib/modalStack";
import { createPortal } from "react-dom";
import { useAndroidSwipeBack } from "../../lib/useAndroidSwipeBack";

export function ImportRoutineModal({
  onImport,
  onClose,
  exercises,
  t = (k: string) => k,
}: {
  onImport: (text: string) => Promise<void> | void;
  onClose: () => void;
  exercises: any[];
  t?: (key: string) => string;
}) {
  const [codeText, setCodeText] = useState("");
  const [error, setError] = useState("");
  const [isShaking, setIsShaking] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const { reduce, reducedFade } = useLiftMotion();
  const isNothing = useIsNothingTheme();

  useModalDismiss(true, onClose);
  useModalFocusTrap(true, dialogRef);

  const {
    dragX,
    scrimOpacity,
    swipeStyle,
    swipeHandlers,
  } = useAndroidSwipeBack({
    onDismiss: onClose,
    enabled: true,
    edgeOnly: false,
    threshold: 64,
  });

  const handleImport = async () => {
    const trimmed = codeText.trim();
    if (!trimmed || isImporting) return;
    setError("");
    setIsImporting(true);
    try {
      await onImport(trimmed);
      triggerHaptic("success");
      onClose();
    } catch (importError) {
      triggerHaptic("warning");
      const raw = importError instanceof Error ? importError.message : "";
      const localized =
        raw.startsWith("Import failed.")
          ? (t("invalid_routine_code") || "Il codice della routine non è valido.")
          : (raw || t("invalid_routine_code") || "Il codice della routine non è valido.");
      setError(localized);
      setIsShaking(true);
    } finally {
      setIsImporting(false);
    }
  };

  const trimmedCode = codeText.trim();
  const showCodePreview = trimmedCode.length > 24 && !trimmedCode.startsWith("{");
  const codePrefix = showCodePreview ? trimmedCode.slice(0, -8) : "";
  const codeSuffix = showCodePreview ? trimmedCode.slice(-8) : "";

  const modalElement = (
    <motion.div
      key="import-routine-scrim"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={reduce ? reducedFade : isNothing ? NOTHING_TRANSITIONS.panel : MODAL_TRANSITION}
      style={{ opacity: dragX > 0 ? scrimOpacity : undefined }}
      className="fixed inset-0 bg-black/75 z-[500] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <motion.div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-routine-title"
        {...swipeHandlers}
        initial={reduce ? { opacity: 0 } : MODAL_SCALE_VARIANTS.initial}
        animate={reduce ? { opacity: 1 } : MODAL_SCALE_VARIANTS.animate}
        exit={reduce ? { opacity: 0 } : MODAL_SCALE_VARIANTS.exit}
        transition={reduce ? reducedFade : isNothing ? NOTHING_TRANSITIONS.sheet : MODAL_TRANSITION}
        style={{
          ...swipeStyle,
          willChange: "transform",
          transform: dragX > 0 ? `translateX(${dragX}px)` : undefined,
        }}
        className={
          isNothing
            ? "bg-[var(--surface-modal)] border border-[#333333] rounded-2xl w-full max-w-sm max-h-[90dvh] overflow-y-auto overscroll-contain flex flex-col p-6 gap-4 select-none"
            : "bg-[var(--surface-modal)] border border-white/[0.06] rounded-3xl w-full max-w-sm max-h-[90dvh] overflow-y-auto overscroll-contain shadow-[0_24px_60px_rgba(0,0,0,0.72)] flex flex-col p-6 gap-4 select-none"
        }
        onClick={(event) => event.stopPropagation()}
        data-mcp-action="import-routine"
        data-mcp-description="Import workout routine from JSON or text format"
        data-mcp-params='{"required": ["routine_code"]}'
      >
        <div className="flex justify-between items-center gap-4">
          <h3
            id="import-routine-title"
            className={
              isNothing
                ? "font-bold text-base text-[#E8E8E8] tracking-tight text-balance"
                : "font-bold text-base text-[var(--text-primary)] tracking-tight text-balance"
            }
          >
            {t("import_routine") || "Importa Scheda"}
          </h3>
          <button
            type="button"
            aria-label="Close import dialog"
            onClick={() => {
              triggerHaptic("light");
              onClose();
            }}
            className={
              isNothing
                ? "min-w-[44px] min-h-[44px] w-11 h-11 rounded-full bg-[#111111] border border-[#333333] hover:border-[#666666] active:scale-[0.97] duration-150 ease-out flex items-center justify-center text-[var(--text-muted)] hover:text-[#E8E8E8] transition-[transform,color,border-color] cursor-pointer shrink-0"
                : "min-w-[44px] min-h-[44px] w-11 h-11 rounded-full bg-white/[0.06] hover:bg-white/[0.12] active:scale-[0.97] duration-150 ease-out flex items-center justify-center text-[var(--text-muted)] hover:text-white transition-[transform,color,background-color] cursor-pointer shrink-0"
            }
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleImport();
          }}
          className="flex flex-col gap-4"
        >
          <p className="text-[13px] text-[var(--text-muted)] text-pretty">
            {t("paste_routine_code") || "Incolla il codice o JSON della routine qui sotto:"}
          </p>
          <motion.div
            animate={isShaking && !reduce ? { x: ERROR_SHAKE_X } : { x: 0 }}
            transition={ERROR_SHAKE_TRANSITION}
            onAnimationComplete={() => {
              if (isShaking) setIsShaking(false);
            }}
            className="flex flex-col gap-2"
          >
            <textarea
              value={codeText}
              onChange={(e) => {
                setCodeText(e.target.value);
                if (error) setError("");
              }}
              placeholder="Incolla il JSON o codice scheda (es. “liftlab.routine.v1”)…"
              aria-label="Routine code or JSON"
              data-mcp-param="routine_code"
              data-mcp-description="LiftLab routine JSON format or encoded routine string"
              aria-describedby={error ? "import-routine-error" : undefined}
              className={
                isNothing
                  ? "w-full h-32 p-4 select-text bg-[var(--surface-raised)] border border-[#262626] rounded-xl text-base font-mono text-[#E8E8E8] focus:border-[var(--accent-primary)] outline-none resize-none transition-colors placeholder:text-[var(--text-muted)] overscroll-contain"
                  : "w-full h-32 p-4 select-text bg-[var(--surface-card)] border border-white/[0.06] rounded-2xl text-base font-mono text-[var(--text-primary)] focus:border-[#30D158]/60 outline-none resize-none transition-colors placeholder:text-[var(--text-muted)] overscroll-contain"
              }
            />
            {showCodePreview && (
              <div className="flex items-center min-w-0 px-2 text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
                <span className="truncate min-w-0">{codePrefix}</span>
                <span className="shrink-0">{codeSuffix}</span>
              </div>
            )}
            {error && (
              <p
                id="import-routine-error"
                role="alert"
                className="text-[13px] text-[#FF6961] font-semibold text-pretty"
              >
                {error}
              </p>
            )}
          </motion.div>
          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onPointerDown={hapticPress("light")}
              onClick={onClose}
              className={
                isNothing
                  ? "flex-1 min-h-[44px] py-2.5 px-4 bg-[#111111] border border-[#333333] hover:border-[#666666] text-[#E8E8E8] rounded-full font-semibold text-[13px] transition-[transform,border-color] duration-150 ease-out cursor-pointer active:scale-[0.97] flex items-center justify-center"
                  : "flex-1 min-h-[44px] py-2.5 px-4 bg-white/[0.06] hover:bg-white/[0.12] text-white rounded-full font-semibold text-[13px] transition-[transform,background-color] duration-150 ease-out cursor-pointer active:scale-[0.97] flex items-center justify-center"
              }
            >
              {t("cancel") || "Annulla"}
            </button>
            <button
              type="submit"
              disabled={!trimmedCode || isImporting}
              className={
                isNothing
                  ? "flex-1 min-h-[44px] py-2.5 px-4 bg-[#D71921] text-white rounded-full font-bold text-[13px] hover:opacity-90 disabled:opacity-40 transition-[transform,opacity] duration-150 ease-out cursor-pointer active:scale-[0.97] flex items-center justify-center"
                  : "flex-1 min-h-[44px] py-2.5 px-4 bg-[#30D158] text-[#041008] rounded-full font-extrabold text-[13px] hover:opacity-92 disabled:opacity-40 transition-[transform,opacity] duration-150 ease-out cursor-pointer active:scale-[0.97] flex items-center justify-center"
              }
            >
              {isImporting ? (t("importing") || "Importazione…") : (t("import") || "Importa")}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );

  return typeof document !== 'undefined' ? createPortal(modalElement, document.body) : modalElement;
}
