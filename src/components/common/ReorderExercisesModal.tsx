import React, { useState, useEffect, useRef } from "react";
import { X, GripVertical, Check, ArrowUp, ArrowDown, ListOrdered } from "lucide-react";
import { motion, AnimatePresence, Reorder } from "motion/react";
import type { ExerciseData } from "../../types/workout";
import { triggerHaptic } from "../../lib/haptics";
import { MODAL_SCALE_VARIANTS, MODAL_TRANSITION } from "../../lib/motion";
import { useLiftMotion } from "../../lib/useLiftMotion";
import { useIsNothingTheme } from "../../lib/theme";
import { useModalDismiss, useModalFocusTrap } from "../../lib/modalStack";
import { createPortal } from "react-dom";
import { useAndroidSwipeBack } from "../../lib/useAndroidSwipeBack";
import { ExerciseMedia } from "./ExerciseMedia";

export interface ReorderExercisesModalProps {
  isOpen: boolean;
  exercises: ExerciseData[];
  onClose: () => void;
  onApply: (reordered: ExerciseData[]) => void;
  t?: (key: string) => string;
}

export function ReorderExercisesModal({
  isOpen,
  exercises,
  onClose,
  onApply,
  t = (k: string) => k,
}: ReorderExercisesModalProps) {
  const { reduce, pressTransition, reducedFade } = useLiftMotion();
  const isNothing = useIsNothingTheme();
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalDismiss(isOpen, onClose);
  useModalFocusTrap(isOpen, dialogRef);

  const {
    dragX,
    scrimOpacity,
    swipeStyle,
    swipeHandlers,
  } = useAndroidSwipeBack({
    onDismiss: onClose,
    enabled: isOpen,
    edgeOnly: true,
    edgeWidth: 50,
  });

  const [items, setItems] = useState<ExerciseData[]>(exercises);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setItems(exercises);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, exercises]);

  const handleNudge = (index: number, direction: "up" | "down") => {
    triggerHaptic("light");
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= items.length) return;
    const newItems = [...items];
    [newItems[index], newItems[targetIndex]] = [newItems[targetIndex], newItems[index]];
    setItems(newItems);
  };

  const handleSave = () => {
    triggerHaptic("success");
    onApply(items);
    onClose();
  };

  const modalElement = (
    <AnimatePresence>
      {isOpen && (
        <motion.div
        key="reorder-exercises-scrim"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={reduce ? reducedFade : MODAL_TRANSITION}
        style={{ opacity: dragX > 0 ? scrimOpacity : undefined }}
        className="fixed inset-0 bg-black/80 z-[300] flex items-center justify-center p-4"
        onClick={onClose}
      >
        <motion.div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="reorder-exercises-title"
          {...swipeHandlers}
          initial={reduce ? { opacity: 0 } : MODAL_SCALE_VARIANTS.initial}
          animate={reduce ? { opacity: 1 } : MODAL_SCALE_VARIANTS.animate}
          exit={reduce ? { opacity: 0 } : MODAL_SCALE_VARIANTS.exit}
          transition={reduce ? reducedFade : MODAL_TRANSITION}
          style={{
            ...swipeStyle,
            willChange: "transform",
            transform: dragX > 0 ? `translateX(${dragX}px)` : undefined,
          }}
          onClick={(e) => e.stopPropagation()}
          className={`bg-[var(--surface-modal)] w-full max-w-md max-h-[85vh] overflow-hidden flex flex-col will-change-transform transform-gpu select-none border ${
            isNothing ? "border-[#333333] rounded-2xl" : "border-white/[0.06] rounded-3xl shadow-[0_24px_60px_rgba(0,0,0,0.72)]"
          }`}
        >
          {/* Header */}
          <div className={`p-4 sm:p-6 border-b flex justify-between items-center bg-[var(--surface-modal)] shrink-0 ${isNothing ? "border-[#333333]" : "border-white/[0.06]"}`}>
            <div className="flex items-center gap-4 min-w-0">
              <div className={`w-10 h-10 flex items-center justify-center shrink-0 ${
                isNothing
                  ? "bg-[var(--surface-raised)] border border-[#333333] rounded-lg text-[var(--accent-text)]"
                  : "bg-[#30D158]/12 rounded-xl text-[#30D158]"
              }`}>
                <ListOrdered className="w-5 h-5 stroke-[2.5]" />
              </div>
              <div className="min-w-0">
                <h3 id="reorder-exercises-title" className={`font-bold text-base text-white tracking-tight text-balance ${isNothing ? "font-doto uppercase tracking-wider" : ""}`}>
                  {t("reorder_exercises") || "Riordina Esercizi"}
                </h3>
                <p className={`text-[13px] text-[var(--text-muted)] truncate ${isNothing ? "font-space-mono" : ""}`}>
                  {t("reorder_exercises_subtitle") || "Tieni premuto e trascina per spostare"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                onClose();
              }}
              aria-label={t("close") || "Chiudi"}
              className={`min-w-[44px] min-h-[44px] w-11 h-11 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-white active:scale-[0.97] transition-transform duration-150 ease-out cursor-pointer shrink-0 ${
                isNothing ? "bg-[#111111] border border-[#333333] hover:border-[#666666]" : "bg-white/[0.06] hover:bg-white/[0.12]"
              }`}
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Reorderable List */}
          <div className="p-4 overflow-y-auto flex-1 overscroll-contain">
            {items.length === 0 ? (
              <div className="py-12 text-center text-[13px] text-[var(--text-muted)]">
                {t("no_exercises_in_routine") || "Nessun esercizio nella routine."}
              </div>
            ) : (
              <Reorder.Group
                axis="y"
                values={items}
                onReorder={(newOrder) => {
                  triggerHaptic("selection");
                  setItems(newOrder);
                }}
                className="flex flex-col gap-2"
              >
                {items.map((ex, index) => {
                  const isFirst = index === 0;
                  const isLast = index === items.length - 1;

                  return (
                    <Reorder.Item
                      key={ex.id}
                      value={ex}
                      whileDrag={{
                        scale: 1.02,
                        boxShadow: "0 12px 30px rgba(0,0,0,0.7)",
                        borderColor: isNothing ? "rgba(215,25,33,0.7)" : "rgba(48,209,88,0.6)",
                        zIndex: 50,
                      }}
                      onDragStart={() => triggerHaptic("medium")}
                      onDragEnd={() => triggerHaptic("light")}
                      className={`border rounded-2xl p-4 flex items-center justify-between gap-2 transition-colors touch-none cursor-grab active:cursor-grabbing ${
                        isNothing
                          ? "bg-[var(--surface-raised)] hover:bg-[#1a1a1a] border-[#262626]"
                          : "bg-[var(--surface-card)] hover:bg-[var(--surface-raised)] border-white/[0.05]"
                      }`}
                    >
                      {/* Left: Drag Handle & Index & Thumbnail */}
                      <div className="flex items-center gap-2 min-w-0 flex-1 pointer-events-none">
                        <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center text-[var(--text-muted)] shrink-0">
                          <GripVertical className="w-4 h-4" />
                        </div>

                        <span className="w-6 h-6 rounded-full bg-white/10 text-white font-mono font-bold text-[13px] tabular-nums flex items-center justify-center shrink-0">
                          {index + 1}
                        </span>

                        <div className="w-10 h-10 rounded-lg overflow-hidden bg-black/60 border border-white/[0.06] shrink-0">
                          <ExerciseMedia exercise={ex} className="w-full h-full object-cover" />
                        </div>

                        <div className="flex flex-col min-w-0 pr-1">
                          <span className="text-base font-bold text-white truncate leading-tight">
                            {t(ex.title) || ex.title}
                          </span>
                          <span className="text-[11px] text-[var(--text-muted)] uppercase font-semibold tracking-wider truncate">
                            {ex.category || "General"} {ex.equipment ? `• ${ex.equipment}` : ""}
                            {ex.technique === "superset" && (
                              <span className="text-[var(--accent-text)] font-bold ml-1">• Superset</span>
                            )}
                          </span>
                        </div>
                      </div>

                      {/* Right: Quick Nudge Steppers (Accessibility fallback) */}
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={isFirst}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleNudge(index, "up");
                          }}
                          aria-label={`Sposta ${ex.title} su`}
                          className={`min-w-[44px] min-h-[44px] w-11 h-11 touch-manipulation rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-white active:scale-[0.97] transition-transform duration-150 ease-out cursor-pointer disabled:opacity-20 disabled:cursor-not-allowed ${
                            isNothing ? "bg-[#1C1C1C] border border-[#333333] hover:border-[#666666]" : "bg-white/[0.05] hover:bg-white/[0.12]"
                          }`}
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={isLast}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleNudge(index, "down");
                          }}
                          aria-label={`Sposta ${ex.title} giù`}
                          className={`min-w-[44px] min-h-[44px] w-11 h-11 touch-manipulation rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-white active:scale-[0.97] transition-transform duration-150 ease-out cursor-pointer disabled:opacity-20 disabled:cursor-not-allowed ${
                            isNothing ? "bg-[#1C1C1C] border border-[#333333] hover:border-[#666666]" : "bg-white/[0.05] hover:bg-white/[0.12]"
                          }`}
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                      </div>
                    </Reorder.Item>
                  );
                })}
              </Reorder.Group>
            )}
          </div>

          {/* Footer Action */}
          <div className={`p-4 border-t bg-[var(--surface-modal)] shrink-0 ${isNothing ? "border-[#333333]" : "border-white/[0.06]"}`}>
            <motion.button
              type="button"
              whileTap={reduce ? undefined : { scale: 0.97 }}
              transition={reduce ? reducedFade : pressTransition}
              onClick={handleSave}
              className={`w-full min-h-[44px] py-2 px-4 rounded-2xl text-base flex items-center justify-center gap-2 cursor-pointer transition-[background-color,opacity] duration-150 ease-out btn-caps ${
                isNothing
                  ? "bg-[#D71921] text-white font-bold font-space-mono uppercase tracking-[0.06em]"
                  : "bg-[#30D158] hover:opacity-92 text-[#041008] font-extrabold"
              }`}
            >
              <Check className="w-4 h-4 stroke-[3]" />
              <span>{t("save_order") || "Salva Ordine"}</span>
            </motion.button>
          </div>
        </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return typeof document !== 'undefined' ? createPortal(modalElement, document.body) : modalElement;
}
