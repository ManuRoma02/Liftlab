import React, { useState, useMemo, useRef } from "react";
import { Trophy, X, Search, Dumbbell } from "lucide-react";
import { motion } from "motion/react";
import { ExerciseFilterBar } from "./ExerciseFilterBar";
import { ExerciseMedia } from "./ExerciseMedia";
import { isTimedExercise } from "../../lib/workoutUtils";
import type { ExerciseData } from "../../types/workout";
import { triggerHaptic, hapticPress } from "../../lib/haptics";
import { MODAL_SCALE_VARIANTS, MODAL_TRANSITION } from "../../lib/motion";
import { useLiftMotion } from "../../lib/useLiftMotion";
import { useIsNothingTheme, NOTHING_TRANSITIONS } from "../../lib/theme";
import { useModalDismiss, useModalFocusTrap } from "../../lib/modalStack";
import { createPortal } from "react-dom";
import { useAndroidSwipeBack } from "../../lib/useAndroidSwipeBack";

export function PRListModal({
  exercises,
  unit,
  onClose,
  t,
}: {
  exercises: ExerciseData[];
  unit: string;
  onClose: () => void;
  t: (key: string) => string;
}) {
  const { reduce, reducedFade } = useLiftMotion();
  const isNothing = useIsNothingTheme();
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalDismiss(true, onClose);
  useModalFocusTrap(true, dialogRef);

  const reducedModalVariants = {
    initial: { opacity: 0 },
    animate: { opacity: 1 },
    exit: { opacity: 0 },
  };

  const {
    dragX,
    scrimOpacity,
    swipeStyle,
    swipeHandlers,
  } = useAndroidSwipeBack({
    onDismiss: onClose,
    enabled: true,
    edgeOnly: true,
    edgeWidth: 50,
  });
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [visibleLimit, setVisibleLimit] = useState(24);

  const prCategoryCounts = useMemo(() => {
    const counts: Record<string, number> = { All: 0 };
    exercises.forEach((ex) => {
      const hasPR = Boolean(ex.prWeight || ex.oneRepMax);
      if (hasPR) {
        counts.All = (counts.All || 0) + 1;
        if (ex.category) {
          counts[ex.category] = (counts[ex.category] || 0) + 1;
        }
      }
    });
    return counts;
  }, [exercises]);

  const allDisplayExercises = useMemo(() => {
    const q = search.trim().toLowerCase();
    return exercises
      .filter((ex) => {
        const hasPR = Boolean(ex.prWeight || ex.oneRepMax);
        if (!hasPR) return false;
        if (
          selectedCategory !== "All" &&
          (ex.category || "").toLowerCase() !== selectedCategory.toLowerCase()
        ) {
          return false;
        }
        if (!q) return true;
        const titleStr = (t(ex.title) || ex.title).toLowerCase();
        return titleStr.includes(q);
      })
      .sort((a, b) => {
        return a.title.localeCompare(b.title);
      });
  }, [exercises, selectedCategory, search, t]);

  const modalElement = (
    <motion.div
      key="pr-list-scrim"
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
          aria-label={t("personal_records")}
          {...swipeHandlers}
          variants={reduce ? reducedModalVariants : MODAL_SCALE_VARIANTS}
          initial="initial"
          animate="animate"
          exit="exit"
          transition={reduce ? reducedFade : isNothing ? NOTHING_TRANSITIONS.panel : MODAL_TRANSITION}
          style={{
            ...swipeStyle,
            willChange: "transform",
            transform: dragX > 0 ? `translateX(${dragX}px)` : undefined,
          }}
          onClick={(e) => e.stopPropagation()}
          className={
            isNothing
              ? "bg-[var(--surface-modal)] border border-[#333333] rounded-2xl w-full max-w-md overflow-hidden flex flex-col max-h-[85vh] will-change-transform transform-gpu select-none"
              : "bg-[var(--surface-modal)] border border-white/[0.06] rounded-3xl w-full max-w-md overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.72)] flex flex-col max-h-[85vh] will-change-transform transform-gpu select-none"
          }
        >
          {/* Header */}
          <div className={`p-4 sm:p-6 border-b ${isNothing ? "border-[#262626]" : "border-white/[0.06]"} flex justify-between items-center bg-[var(--surface-modal)] shrink-0`}>
            <div className="flex items-center gap-4">
              <div className={isNothing ? "w-10 h-10 bg-[#D71921]/15 border border-[#D71921]/30 rounded-lg flex items-center justify-center text-[var(--accent-text)]" : "w-10 h-10 bg-[#30D158]/12 rounded-2xl flex items-center justify-center text-[#30D158]"}>
                <Trophy className="w-5 h-5" />
              </div>
              <div>
                <h3 className={`font-bold text-base text-white tracking-tight ${isNothing ? "font-space-mono uppercase text-[13px] tracking-[0.04em]" : ""}`}>
                  {t("personal_records")}
                </h3>
                <p className="text-[11px] text-[var(--text-muted)] font-medium tabular-nums">
                  {allDisplayExercises.length}{" "}
                  {allDisplayExercises.length === 1
                    ? (t("records_singular") || "record")
                    : (t("records_plural") || "records")}
                </p>
              </div>
            </div>
            <button
              type="button"
              onPointerDown={hapticPress("light")}
              onClick={onClose}
              className="min-w-[44px] min-h-[44px] rounded-full bg-white/[0.06] hover:bg-white/[0.12] active:scale-[0.97] transition-[transform,color,background-color] duration-150 ease-out flex items-center justify-center text-[var(--text-muted)] hover:text-white cursor-pointer"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Search & Category Filter Pills */}
          <div className={`px-4 sm:px-6 pt-4 pb-2 border-b ${isNothing ? "border-[#262626] bg-[var(--surface-raised)]" : "border-white/[0.06] bg-[var(--surface-raised)]"} shrink-0 flex flex-col gap-2`}>
            <form
              className="relative"
              onSubmit={(e) => {
                e.preventDefault();
                (e.currentTarget.querySelector("input") as HTMLInputElement | null)?.blur();
              }}
            >
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)]" />
              <input
                type="text"
                enterKeyHint="search"
                placeholder={t("search_exercise") || "Search exercise..."}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className={`w-full min-h-[44px] bg-[var(--surface-card)] border py-2 pl-10 pr-10 text-base text-white placeholder-[var(--text-muted)] focus:outline-none transition-colors ${
                  isNothing
                    ? "rounded-lg border-[#262626] focus:border-[#D71921]"
                    : "rounded-xl border-white/[0.06] focus:border-[#30D158]/60"
                }`}
              />
              {search.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("light");
                    setSearch("");
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 hit-slop-44 rounded-full bg-white/10 hover:bg-white/20 active:scale-[0.97] transition-[transform,color,background-color] duration-150 ease-out flex items-center justify-center text-[var(--text-muted)] hover:text-white cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </form>

            {/* Reusable Category Filter Bar with Count Badges */}
            <ExerciseFilterBar
              selectedCategory={selectedCategory}
              onSelectCategory={setSelectedCategory}
              counts={prCategoryCounts}
              t={t}
            />
          </div>

          {/* List */}
          <div className="p-4 flex-1 overflow-y-auto overscroll-contain flex flex-col gap-2 min-h-0 custom-scrollbar">
            {allDisplayExercises.length === 0 ? (
              <div className="py-16 text-center text-[var(--text-muted)]">
                <Trophy className="w-10 h-10 mx-auto mb-4 opacity-50" />
                <p className="text-base">
                  {search || selectedCategory !== "All"
                    ? "Nessun record corrisponde ai filtri."
                    : "Nessun record trovato."}
                </p>
                {(search || selectedCategory !== "All") && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      setSearch("");
                      setSelectedCategory("All");
                    }}
                    className="mt-4 min-h-[44px] px-4 py-2 bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.06] text-[13px] font-semibold text-white rounded-full active:scale-[0.97] transition-[transform,color,background-color] duration-150 ease-out cursor-pointer"
                  >
                    {t("clear_search") || "Azzera filtri"}
                  </button>
                )}
              </div>
            ) : (
              <>
                {allDisplayExercises.slice(0, visibleLimit).map((ex) => (
                  <div
                    key={ex.id}
                    className={`bg-[var(--surface-card)] border p-4 flex flex-col gap-2 ${
                      isNothing ? "border-[#262626] rounded-xl" : "border-white/[0.05] rounded-2xl"
                    }`}
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0">
                        <ExerciseMedia
                          exercise={ex}
                          className="w-full h-full"
                          imageClassName="w-full h-full object-cover"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className="text-white font-bold text-base card-title-clamp">
                          {t(ex.title)}
                        </h4>
                        <p className="text-[11px] text-[var(--text-muted)] uppercase font-semibold tracking-wider">
                          {ex.category}
                        </p>
                      </div>
                    </div>

                    <div className={`grid grid-cols-3 gap-2 bg-[var(--surface-raised)] p-2 text-center ${isNothing ? "rounded-lg" : "rounded-lg"}`}>
                      <div>
                        <p className="text-[11px] text-[var(--text-muted)] font-bold uppercase tracking-wider mb-1">
                          <abbr title="One-Rep Max" className="no-underline">{t("est_1rm")}</abbr>
                        </p>
                        <p className="text-base font-extrabold tabular-nums text-[var(--accent-text)]">
                          {ex.oneRepMax ? `${ex.oneRepMax} ${unit}` : "-"}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-[var(--text-muted)] font-bold uppercase tracking-wider mb-1">
                          {t("max_weight")}
                        </p>
                        <p className="text-base font-bold text-white tabular-nums">
                          {ex.prWeight ? `${ex.prWeight} ${unit}` : "-"}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-[var(--text-muted)] font-bold uppercase tracking-wider mb-1">
                          {t("max_reps")}
                        </p>
                        <p className="text-base font-bold text-white tabular-nums">
                          {isTimedExercise(ex)
                            ? ex.prReps
                              ? `${ex.prReps}s`
                              : "-"
                            : ex.prReps
                              ? `${ex.prReps} ${(t("reps") || "reps").toLowerCase()}`
                              : "-"}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
                {allDisplayExercises.length > visibleLimit && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      setVisibleLimit((prev) => prev + 24);
                    }}
                    className="min-h-[44px] py-2 px-4 rounded-xl bg-white/[0.05] hover:bg-white/[0.10] active:scale-[0.97] text-[13px] font-semibold text-white/80 hover:text-white transition-[transform,color,background-color] duration-150 ease-out cursor-pointer text-center tabular-nums"
                  >
                    {t("load_more") || "Carica altri"} ({allDisplayExercises.length - visibleLimit} {t("remaining") || "rimanenti"})
                  </button>
                )}
              </>
            )}
          </div>
        </motion.div>
      </motion.div>
  );

  return typeof document !== 'undefined' ? createPortal(modalElement, document.body) : modalElement;
}
