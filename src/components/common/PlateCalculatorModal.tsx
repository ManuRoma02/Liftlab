import React, { useState, useEffect, useRef } from "react";
import { X, Disc, Plus, Minus } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { calculatePlatesPerSide } from "../../lib/workoutUtils";
import { triggerHaptic, hapticPress } from "../../lib/haptics";
import { ERROR_SHAKE_TRANSITION, ERROR_SHAKE_X, MODAL_SCALE_VARIANTS, MODAL_TRANSITION } from "../../lib/motion";
import { useLiftMotion } from "../../lib/useLiftMotion";
import { useIsNothingTheme } from "../../lib/theme";
import { useModalDismiss, useModalFocusTrap } from "../../lib/modalStack";
import { createPortal } from "react-dom";
import { useAndroidSwipeBack } from "../../lib/useAndroidSwipeBack";

export interface PlateCalculatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  unit: string;
  initialWeight?: number;
  t?: (key: string) => string;
}

const getPlateStyle = (plateVal: number, isLbs: boolean) => {
  if (isLbs) {
    const lbsMap: Record<number, { bg: string; text: string; height: string }> = {
      45: { bg: "bg-red-600 border-red-400", text: "text-white font-bold", height: "h-28" },
      35: { bg: "bg-amber-500 border-amber-300", text: "text-black font-black", height: "h-22" },
      25: { bg: "bg-emerald-600 border-emerald-400", text: "text-[#041008] font-extrabold", height: "h-18" },
      10: { bg: "bg-zinc-200 border-zinc-400", text: "text-black font-black", height: "h-14" },
      5: { bg: "bg-zinc-700 border-zinc-500", text: "text-white font-bold", height: "h-11" },
      2.5: { bg: "bg-zinc-400 border-zinc-300", text: "text-black font-black", height: "h-9" },
    };
    return lbsMap[plateVal] || { bg: "bg-[#30D158] border-[#30D158]", text: "text-[#041008] font-extrabold", height: "h-16" };
  }
  const kgMap: Record<number, { bg: string; text: string; height: string }> = {
    25: { bg: "bg-red-600 border-red-400", text: "text-white font-bold", height: "h-28" },
    20: { bg: "bg-blue-600 border-blue-400", text: "text-white font-bold", height: "h-24" },
    15: { bg: "bg-amber-500 border-amber-300", text: "text-black font-black", height: "h-20" },
    10: { bg: "bg-emerald-600 border-emerald-400", text: "text-[#041008] font-extrabold", height: "h-16" },
    5: { bg: "bg-zinc-200 border-zinc-400", text: "text-black font-black", height: "h-12" },
    2.5: { bg: "bg-zinc-700 border-zinc-500", text: "text-white font-bold", height: "h-10" },
    1.25: { bg: "bg-zinc-400 border-zinc-300", text: "text-black font-black", height: "h-8" },
  };
  return kgMap[plateVal] || { bg: "bg-[#30D158] border-[#30D158]", text: "text-[#041008] font-extrabold", height: "h-16" };
};

export function PlateCalculatorModal({
  isOpen,
  onClose,
  unit,
  initialWeight,
  t = (k: string) => k,
}: PlateCalculatorModalProps) {
  const { reduce, reducedFade } = useLiftMotion();
  const isNothing = useIsNothingTheme();
  const isLbs = unit.toUpperCase() === "LBS";
  const defaultBarWeight = isLbs ? 45 : 20;
  const defaultTargetWeight = initialWeight ?? (isLbs ? 135 : 60);

  const [targetWeight, setTargetWeight] = useState<number>(defaultTargetWeight);
  const [targetInput, setTargetInput] = useState(String(defaultTargetWeight));
  const [barWeight, setBarWeight] = useState<number>(defaultBarWeight);
  const [isShaking, setIsShaking] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setBarWeight(isLbs ? 45 : 20);
      const nextTarget = initialWeight ?? (isLbs ? 135 : 60);
      setTargetWeight(nextTarget);
      setTargetInput(String(nextTarget));
    }
  }, [isOpen, initialWeight, isLbs]);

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

  const plateResult = calculatePlatesPerSide(targetWeight, barWeight, unit);

  // Expand plates array into individual plate values for side sleeve representation
  const flattenedPlates: number[] = [];
  for (const item of plateResult.plates) {
    for (let i = 0; i < item.count; i++) {
      flattenedPlates.push(item.plate);
    }
  }

  const perSide = targetWeight > barWeight ? (targetWeight - barWeight) / 2 : 0;
  const plateSummaries = plateResult.plates
    .map((p) => `${p.count}x ${p.plate}${unit}`)
    .join(", ");

  const barPresets = isLbs ? [45, 35, 25, 0] : [20, 15, 10, 0];

  const modalElement = (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="plate-calculator-scrim"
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
          aria-label={t("plate_calculator") || "Plate Calculator"}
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
          className={`bg-[var(--surface-modal)] w-full max-w-lg overflow-hidden flex flex-col select-none border ${
            isNothing
              ? "border-[#333333] rounded-2xl"
              : "border-white/[0.06] rounded-3xl shadow-[0_24px_60px_rgba(0,0,0,0.72)]"
          }`}
        >
          {/* Header */}
          <div className={`p-6 border-b flex justify-between items-center bg-[var(--surface-modal)] ${isNothing ? "border-[#333333]" : "border-white/[0.06]"}`}>
            <div className="flex items-center gap-4">
              <div className={`w-10 h-10 flex items-center justify-center ${
                isNothing
                  ? "bg-[var(--surface-raised)] border border-[#333333] rounded-lg text-[var(--accent-text)]"
                  : "bg-[#30D158]/12 rounded-xl text-[#30D158]"
              }`}>
                <Disc className="w-5 h-5" />
              </div>
              <div>
                <h3 className={`text-base font-bold text-white tracking-tight ${isNothing ? "font-doto uppercase tracking-wider" : ""}`}>
                  {t("plate_calculator") || "Plate Calculator"}
                </h3>
                <p className={`text-[13px] text-[var(--text-muted)] ${isNothing ? "font-space-mono" : ""}`}>
                  {t("calculate_plates_per_side") || "Calculate plates per side"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                onClose();
              }}
              className={`min-w-[44px] min-h-[44px] w-11 h-11 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-white active:scale-[0.97] transition-transform duration-150 ease-out cursor-pointer ${
                isNothing ? "bg-[var(--surface-raised)] border border-[#333333] hover:border-[#666666]" : "bg-white/[0.06] hover:bg-white/[0.12]"
              }`}
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Body */}
          <div className="p-6 space-y-4 overflow-y-auto overscroll-contain max-h-[75vh]">
            {/* Controls: Target weight & Bar weight */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Target Weight */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const parsed = Number(targetInput.replace(",", "."));
                  if (targetInput.trim() === "" || !Number.isFinite(parsed) || parsed < 0) {
                    setIsShaking(true);
                    triggerHaptic("error");
                    setTargetInput(String(targetWeight));
                    return;
                  }
                  setTargetWeight(parsed);
                  setTargetInput(String(parsed));
                  (document.activeElement as HTMLElement | null)?.blur?.();
                }}
                noValidate
                className="flex flex-col gap-2"
              >
                <label htmlFor="plate-calc-target-weight" className={`text-[13px] font-semibold text-[var(--text-muted)] ${isNothing ? "font-space-mono uppercase" : ""}`}>
                  {t("target_weight") || "Target Weight"} ({unit})
                </label>
                <motion.div
                  animate={isShaking && !reduce ? { x: ERROR_SHAKE_X } : { x: 0 }}
                  transition={ERROR_SHAKE_TRANSITION}
                  onAnimationComplete={() => {
                    if (isShaking) setIsShaking(false);
                  }}
                  className={`flex items-center gap-2 p-2 border ${
                    isNothing
                      ? "bg-[var(--surface-raised)] border-[#333333] focus-within:border-[#D71921] rounded-lg"
                      : "bg-[var(--surface-card)] border-white/[0.06] focus-within:border-[#30D158]/60 rounded-xl"
                  }`}
                >
                  <button
                    type="button"
                    aria-label={t("decrease_weight") || "Decrease weight"}
                    onClick={() => {
                      triggerHaptic("selection");
                      const next = Math.max(0, targetWeight - (isLbs ? 5 : 2.5));
                      setTargetWeight(next);
                      setTargetInput(String(next));
                    }}
                    className={`min-w-[44px] min-h-[44px] touch-manipulation rounded-full flex items-center justify-center text-white active:scale-[0.97] transition-transform duration-150 ease-out cursor-pointer ${
                      isNothing ? "bg-[#1C1C1C] border border-[#333333] hover:border-[#666666]" : "bg-white/[0.06] hover:bg-white/[0.12]"
                    }`}
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <input
                    id="plate-calc-target-weight"
                    type="text"
                    inputMode="decimal"
                    enterKeyHint="done"
                    aria-label={`${t("target_weight") || "Target Weight"} (${unit})`}
                    value={targetInput}
                    onChange={(e) => {
                      setTargetInput(e.target.value);
                      const parsed = Number(e.target.value.replace(",", "."));
                      if (e.target.value !== "" && Number.isFinite(parsed) && parsed >= 0) setTargetWeight(parsed);
                    }}
                    onBlur={() => {
                      const parsed = Number(targetInput.replace(",", "."));
                      if (targetInput.trim() !== "" && Number.isFinite(parsed) && parsed >= 0) {
                        setTargetWeight(parsed);
                        setTargetInput(String(parsed));
                      } else {
                        setTargetInput(String(targetWeight));
                      }
                    }}
                    className={`w-full select-text bg-transparent text-center font-black text-base text-white tabular-nums outline-none ${isNothing ? "font-space-mono" : ""}`}
                  />
                  <button
                    type="button"
                    aria-label={t("increase_weight") || "Increase weight"}
                    onClick={() => {
                      triggerHaptic("selection");
                      const next = targetWeight + (isLbs ? 5 : 2.5);
                      setTargetWeight(next);
                      setTargetInput(String(next));
                    }}
                    className={`min-w-[44px] min-h-[44px] touch-manipulation rounded-full flex items-center justify-center text-white active:scale-[0.97] transition-transform duration-150 ease-out cursor-pointer ${
                      isNothing ? "bg-[#1C1C1C] border border-[#333333] hover:border-[#666666]" : "bg-white/[0.06] hover:bg-white/[0.12]"
                    }`}
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </motion.div>
              </form>

              {/* Bar Weight */}
              <div className="flex flex-col gap-2">
                <label className={`text-[13px] font-semibold text-[var(--text-muted)] ${isNothing ? "font-space-mono uppercase" : ""}`}>
                  {t("bar_weight") || "Bar Weight"} ({unit})
                </label>
                <div className="flex items-center gap-2 flex-wrap">
                  {barPresets.map((b) => (
                    <button
                      type="button"
                      key={b}
                      onClick={() => {
                        triggerHaptic("light");
                        setBarWeight(b);
                      }}
                      className={`px-4 py-2 min-h-[44px] min-w-[44px] rounded-full text-[13px] font-bold tabular-nums active:scale-[0.97] transition-[transform,background-color,border-color,color] duration-150 ease-out border cursor-pointer flex items-center justify-center ${
                        barWeight === b
                          ? isNothing
                            ? "bg-[#D71921] text-white border-[#D71921] font-space-mono shadow-sm"
                            : "bg-[#30D158] text-[#041008] font-extrabold border-[#30D158]"
                          : isNothing
                            ? "bg-[var(--surface-raised)] border-[#333333] text-[var(--text-muted)] hover:text-white font-space-mono"
                            : "bg-[var(--surface-card)] border-white/[0.06] text-[var(--text-muted)] hover:text-white"
                      }`}
                    >
                      {b} {unit}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Barbell Graphic Representation */}
            <div className="flex flex-col gap-2">
              <span className={`text-[13px] font-semibold text-[var(--text-muted)] ${isNothing ? "font-space-mono uppercase" : ""}`}>
                {t("barbell_rack_view") || "Barbell Rack View (Per Side)"}
              </span>
              <div className={`relative w-full py-6 px-4 flex items-center justify-center overflow-x-auto overscroll-x-contain min-h-[140px] border ${
                isNothing ? "bg-[var(--surface-raised)] border-[#262626] rounded-lg" : "bg-[var(--surface-card)] border-white/[0.06] rounded-xl"
              }`}>
                <div className="flex items-center">
                  {/* Bar Inner Stopper */}
                  <div className="w-4 h-20 bg-zinc-600 rounded-l-md border-r border-zinc-500 shadow-md flex-shrink-0" />

                  {/* Sleeve holding plates */}
                  <div className="relative flex items-center h-8 bg-zinc-800 border-y border-zinc-600 flex-shrink-0 px-2 gap-2 min-w-[200px] justify-start">
                    {flattenedPlates.length === 0 ? (
                      <span className="text-[13px] font-bold text-[var(--text-muted)] uppercase tracking-widest px-4 select-none">
                        {targetWeight <= barWeight ? (t("no_plates_needed") || "No plates needed") : (t("empty_bar") || "Empty Bar")}
                      </span>
                    ) : (
                      flattenedPlates.map((plateVal, idx) => {
                        const style = getPlateStyle(plateVal, isLbs);
                        return (
                          <div
                            key={idx}
                            className={`w-9 ${style.height} ${style.bg} ${style.text} rounded-lg border flex flex-col items-center justify-center shadow-lg interactive-card shrink-0 select-none tabular-nums`}
                          >
                            <span className="text-[11px] leading-none font-bold uppercase tabular-nums">{plateVal}</span>
                            <span className="text-[11px] leading-none uppercase">{unit}</span>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Sleeve Cap */}
                  <div className="w-3 h-8 bg-zinc-600 rounded-r-md border-l border-zinc-500 flex-shrink-0" />
                </div>
              </div>
            </div>

            {/* Summary Text */}
            <div className={`p-4 text-center border ${
              isNothing ? "bg-[var(--surface-raised)] border-[#262626] rounded-lg" : "bg-[var(--surface-card)] border-white/[0.06] rounded-xl"
            }`}>
              <p className={`text-base font-semibold text-white tabular-nums ${isNothing ? "font-space-mono" : ""}`}>
                {t("per_side") || "Per side:"}{" "}
                <span className="text-[var(--accent-text)] font-bold tabular-nums">
                  {perSide} {unit}
                </span>
                {plateSummaries ? (
                  <span className="text-[var(--text-muted)] font-normal ml-1 tabular-nums">
                    ({plateSummaries})
                  </span>
                ) : null}
              </p>
              {plateResult.remainderPerSide > 0 && (
                <p className="text-[13px] text-[#FF9F0A] font-medium mt-1 tabular-nums">
                  + {plateResult.remainderPerSide} {unit} {t("remainder_per_side") || "remainder per side"}
                </p>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className={`p-4 border-t bg-[var(--surface-modal)] flex justify-end ${isNothing ? "border-[#333333]" : "border-white/[0.06]"}`}>
            <button
              type="button"
              onPointerDown={hapticPress("light")}
              onClick={onClose}
              className={`w-full sm:w-auto px-6 py-2 min-h-[44px] rounded-full hover:opacity-92 active:scale-[0.97] transition-[transform,opacity] duration-150 ease-out text-base cursor-pointer flex items-center justify-center btn-caps ${
                isNothing
                  ? "bg-[#D71921] text-white font-bold font-space-mono uppercase tracking-[0.06em]"
                  : "bg-[#30D158] text-[#041008] font-extrabold"
              }`}
            >
              {t("close") || "Close"}
            </button>
          </div>
        </motion.div>
      </motion.div>
      )}
    </AnimatePresence>
  );

  return typeof document !== 'undefined' ? createPortal(modalElement, document.body) : modalElement;
}
