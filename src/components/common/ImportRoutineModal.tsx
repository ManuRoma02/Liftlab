import React, { useState, useRef } from "react";
import { X } from "lucide-react";
import { motion } from "motion/react";
import { triggerHaptic, hapticPress } from "../../lib/haptics";
import { APPLE_SPRINGS } from "../../lib/motion";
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
  const [isImporting, setIsImporting] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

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
      setError(importError instanceof Error ? importError.message : (t("invalid_routine_code") || "Il codice della routine non è valido."));
    } finally {
      setIsImporting(false);
    }
  };

  const modalElement = (
    <motion.div
      key="import-routine-scrim"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      style={{ opacity: dragX > 0 ? scrimOpacity : undefined }}
      className="fixed inset-0 bg-black/75  z-[500] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <motion.div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-routine-title"
        {...swipeHandlers}
        initial={{ opacity: 0, scale: 0.92, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.92, y: 15 }}
        transition={APPLE_SPRINGS.criticallyDamped}
        style={{
          ...swipeStyle,
          willChange: "transform",
          transform: dragX > 0 ? `translateX(${dragX}px)` : undefined,
        }}
        className="bg-[#24252c] border border-white/16 rounded-3xl w-full max-w-sm overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.14)] flex flex-col p-6 gap-4 select-none"
        onClick={(event) => event.stopPropagation()}
        data-mcp-action="import-routine"
        data-mcp-description="Import workout routine from JSON or text format"
        data-mcp-params='{"required": ["routine_code"]}'
      >
        <div className="flex justify-between items-center border-b border-white/8 pb-3">
          <h3 id="import-routine-title" className="font-bold text-base text-white tracking-tight">
            {t("import_routine") || "Importa Scheda"}
          </h3>
          <button
            type="button"
            aria-label="Close import dialog"
            onClick={() => {
              triggerHaptic("light");
              onClose();
            }}
            className="min-w-[44px] min-h-[44px] w-10 h-10 rounded-full bg-white/10 hover:bg-white/15 active:scale-95 flex items-center justify-center text-[#8E8E93] hover:text-white transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-xs text-[#8E8E93]">
          {t("paste_routine_code") || "Incolla il codice o JSON della routine qui sotto:"}
        </p>
        <textarea
          value={codeText}
          onChange={(e) => setCodeText(e.target.value)}
          placeholder='{"schema": "liftlab.routine.v1", ...}'
          aria-label="Routine code or JSON"
          data-mcp-param="routine_code"
          data-mcp-description="LiftLab routine JSON format or encoded routine string"
          aria-describedby={error ? "import-routine-error" : undefined}
          className="w-full h-32 p-3.5 bg-black/40 border border-white/10 rounded-2xl text-xs font-mono text-white focus:border-[#30D158] outline-none resize-none transition-all placeholder:text-[#8E8E93]/60"
        />
        {error && (
          <p id="import-routine-error" role="alert" className="text-xs text-[#FF453A] font-semibold">
            {error}
          </p>
        )}
        <div className="flex gap-2.5 pt-1">
          <button
            type="button"
            onPointerDown={hapticPress("light")}
            onClick={onClose}
            className="flex-1 min-h-[44px] py-3 bg-white/10 hover:bg-white/15 text-white rounded-full font-semibold text-xs transition-all cursor-pointer active:scale-95 flex items-center justify-center"
          >
            {t("cancel") || "Annulla"}
          </button>
          <button
            type="button"
            onClick={handleImport}
            disabled={!codeText.trim() || isImporting}
            className="flex-1 min-h-[44px] py-3 bg-[#30D158] text-black rounded-full font-bold text-xs hover:brightness-105 disabled:opacity-40 transition-all cursor-pointer active:scale-95 shadow-sm flex items-center justify-center"
          >
            {isImporting ? (t("importing") || "Importazione...") : (t("import") || "Importa")}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );

  return typeof document !== 'undefined' ? createPortal(modalElement, document.body) : modalElement;
}
