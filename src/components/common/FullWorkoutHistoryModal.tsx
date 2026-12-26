import React, { useState, useEffect, useMemo, useRef } from "react";
import { Calendar, Search, X, ChevronDown, Trash2, Dumbbell } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { ConfirmModal } from "./ConfirmModal";
import { getWorkoutLogDurationMinutes, getLogDate } from "../../lib/workoutUtils";
import { triggerHaptic } from "../../lib/haptics";
import { MODAL_TRANSITION, MODAL_SCALE_VARIANTS } from "../../lib/motion";
import { useIsNothingTheme } from "../../lib/theme";
import { useLiftMotion } from "../../lib/useLiftMotion";
import { useModalDismiss, useModalFocusTrap } from "../../lib/modalStack";
import { createPortal } from "react-dom";
import { useAndroidSwipeBack } from "../../lib/useAndroidSwipeBack";

export interface FullWorkoutHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  workoutLogs: any[];
  unit: string;
  t?: (key: string) => string;
  onDeleteWorkoutLog?: (id: string) => void;
}

export function FullWorkoutHistoryModal({
  isOpen,
  onClose,
  workoutLogs = [],
  unit,
  t,
  onDeleteWorkoutLog,
}: FullWorkoutHistoryModalProps) {
  const [search, setSearch] = useState("");
  const [expandedLogIds, setExpandedLogIds] = useState<Record<string, boolean>>({});
  const [pendingDeleteLogId, setPendingDeleteLogId] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const isNothing = useIsNothingTheme();
  const { reduce, reducedFade } = useLiftMotion();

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

  const tr = (key: string, fallback: string) => {
    if (typeof t === "function") {
      const val = t(key);
      if (val && val !== key) return val;
    }
    return fallback;
  };

  const sortedLogsDescending = useMemo(() => {
    return [...workoutLogs]
      .filter((log) => log && log.date)
      .sort((a, b) => getLogDate(b).getTime() - getLogDate(a).getTime());
  }, [workoutLogs]);

  const filteredLogs = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return sortedLogsDescending;

    return sortedLogsDescending.filter((log) => {
      const nameMatch = (log.routineName || log.name || "Workout")
        .toLowerCase()
        .includes(q);
      const exMatch = (log.exercises || []).some((ex: any) => {
        const title = (ex.title || ex.name || "").toLowerCase();
        const translated = (typeof t === "function" ? t(ex.title || "") : "").toLowerCase();
        return title.includes(q) || translated.includes(q);
      });
      return nameMatch || exMatch;
    });
  }, [sortedLogsDescending, search, t]);

  const toggleExpand = (logId: string) => {
    triggerHaptic("light");
    setExpandedLogIds((prev) => ({
      ...prev,
      [logId]: !prev[logId],
    }));
  };

  const modalElement = (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="full-history-scrim"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={reduce ? reducedFade : { duration: 0.18 }}
          style={{ opacity: dragX > 0 ? scrimOpacity : undefined }}
          className="fixed inset-0 bg-black/80 z-[300] flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !pendingDeleteLogId) onClose();
          }}
        >
        <motion.div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label={tr("full_workout_history", "Full Workout History")}
          {...swipeHandlers}
          variants={reduce ? undefined : MODAL_SCALE_VARIANTS}
          initial={reduce ? { opacity: 0 } : "initial"}
          animate={reduce ? { opacity: 1 } : "animate"}
          exit={reduce ? { opacity: 0 } : "exit"}
          transition={reduce ? reducedFade : MODAL_TRANSITION}
          style={{
            ...swipeStyle,
            willChange: "transform",
            transform: dragX > 0 ? `translateX(${dragX}px)` : undefined,
          }}
          onClick={(e) => e.stopPropagation()}
          className={`bg-[var(--surface-modal)] w-full max-w-2xl overflow-hidden flex flex-col max-h-[85vh] will-change-transform transform-gpu select-none ${
            isNothing
              ? "border border-[#262626] rounded-2xl"
              : "border border-white/[0.06] rounded-3xl shadow-[0_24px_60px_rgba(0,0,0,0.72)]"
          }`}
        >
          {/* Header */}
          <div className="p-4 md:p-6 flex justify-between items-center shrink-0">
            <div className="flex items-center gap-4">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                  isNothing
                    ? "bg-[#D71921]/15 border border-[#D71921]/30 text-[var(--accent-text)]"
                    : "bg-[#30D158]/12 text-[#30D158]"
                }`}
              >
                <Calendar className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-base text-[var(--text-primary)] tracking-tight">
                  {tr("full_workout_history", "Full Workout History")}
                </h3>
                <p className="text-[13px] text-[var(--text-muted)] tabular-nums">
                  {filteredLogs.length}{" "}
                  {filteredLogs.length === 1
                    ? tr("workout_logged_singular", "workout logged")
                    : tr("workouts_logged_plural", "workouts logged")}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                onClose();
              }}
              className="min-w-[44px] min-h-[44px] w-11 h-11 rounded-full bg-white/[0.06] hover:bg-white/[0.12] active:scale-[0.97] duration-150 ease-out flex items-center justify-center text-[var(--text-muted)] hover:text-white transition-[transform,color,background-color] cursor-pointer"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Search Bar */}
          <form
            className="px-4 md:px-6 pb-4 shrink-0"
            onSubmit={(e) => {
              e.preventDefault();
              (e.currentTarget.querySelector("input") as HTMLInputElement | null)?.blur();
            }}
          >
            <div className="relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)]" />
              <input
                type="text"
                enterKeyHint="search"
                placeholder={tr("search_workout_or_exercise", "Search workout or exercise...")}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className={`w-full min-h-[44px] bg-[var(--surface-card)] border rounded-xl py-2 pl-10 pr-4 text-base text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none transition-colors duration-150 ${
                  isNothing
                    ? "border-[#262626] focus:border-[#D71921]"
                    : "border-white/[0.06] focus:border-[#30D158]/60"
                }`}
              />
            </div>
          </form>

        {/* Logs List */}
        <div className="p-4 md:p-6 pt-0 overflow-y-auto custom-scrollbar overscroll-contain flex flex-col gap-4 flex-1">
          {filteredLogs.length === 0 ? (
            <div className="py-16 text-center flex flex-col items-center gap-4">
              <Dumbbell className="w-10 h-10 text-[var(--text-muted)] opacity-30" />
              <p className="text-[var(--text-muted)] text-base">
                {search
                  ? tr("no_exercises_found_for", 'No workouts found matching "{query}"').replace("{query}", search)
                  : tr("no_workouts_found", "No workout history found.")}
              </p>
            </div>
          ) : (
            filteredLogs.map((log) => {
              const logId = log.id || String(getLogDate(log).getTime());
              const date = getLogDate(log);
              const dateStr = date.toLocaleDateString(undefined, {
                weekday: "short",
                month: "short",
                day: "numeric",
                year: "numeric",
              });

              const isExpanded = !!expandedLogIds[logId];

              const validExercises = (log.exercises || [])
                .map((ex: any) => ({
                  ...ex,
                  completedSets: (ex.sets || []).filter(
                    (s: any) => s.completed === true || (s.completed === undefined && (s.weight || s.reps))
                  ),
                }))
                .filter((ex: any) => ex.completedSets.length > 0 || (ex.sets && ex.sets.length > 0));

              const totalCompletedSetsInLog = (log.exercises || []).reduce(
                (sum: number, ex: any) => {
                  const completed = (ex.sets || []).filter(
                    (s: any) => s.completed === true || (s.completed === undefined && (s.weight || s.reps))
                  );
                  return sum + (completed.length > 0 ? completed.length : (ex.sets || []).length);
                },
                0
              );

              let logVolume = 0;
              (log.exercises || []).forEach((ex: any) => {
                (ex.sets || []).forEach((s: any) => {
                  const isComp = s.completed === true || (s.completed === undefined && (s.weight || s.reps));
                  if (isComp && s.weight && s.reps) {
                    logVolume += Number(s.weight) * Number(s.reps);
                  }
                });
              });

              const volumeFormatted =
                logVolume >= 1000
                  ? `${(logVolume / 1000).toFixed(1)}k ${unit.toLowerCase()}`
                  : `${logVolume} ${unit.toLowerCase()}`;

              const durationFormatted = getWorkoutLogDurationMinutes(log.duration);

              return (
                <div
                  key={logId}
                  className={`shrink-0 rounded-xl overflow-hidden transition-colors duration-150 ${
                    isNothing
                      ? "bg-[var(--surface-card)] border border-[#262626] hover:border-[#333333]"
                      : "bg-[var(--surface-card)] border border-white/[0.05] hover:border-white/[0.12]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 pr-2">
                    <button
                      type="button"
                      onClick={() => toggleExpand(logId)}
                      aria-expanded={isExpanded}
                      className="flex-1 min-w-0 p-4 flex items-center justify-between gap-4 text-left cursor-pointer active:scale-[0.97] duration-150 ease-out transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] rounded-xl"
                    >
                      <div className="flex-1 min-w-0">
                        <h4 className="font-bold text-base text-[var(--text-primary)] tracking-tight truncate">
                          {log.routineName || log.name || "Workout"}
                        </h4>
                        <p className="text-[13px] text-[var(--text-muted)] flex flex-wrap items-center gap-2 mt-1 tabular-nums">
                          <span>{dateStr}</span>
                          <span>•</span>
                          <span>{durationFormatted} min</span>
                          <span>•</span>
                          <span>{totalCompletedSetsInLog} {tr("sets", "sets").toLowerCase()}</span>
                          <span>•</span>
                          <span className="font-bold text-[var(--accent-text)]">
                            {volumeFormatted}
                          </span>
                        </p>
                      </div>

                      <motion.div
                        animate={{ rotate: isExpanded ? 180 : 0 }}
                        transition={reduce ? reducedFade : { duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                        className="p-1 text-[var(--text-muted)] shrink-0"
                      >
                        <ChevronDown className="w-5 h-5" />
                      </motion.div>
                    </button>

                    {onDeleteWorkoutLog && (
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic("warning");
                          setPendingDeleteLogId(logId);
                        }}
                        className="min-w-[44px] min-h-[44px] p-2 rounded-xl text-[var(--text-muted)] hover:text-[#FF6961] hover:bg-white/5 active:scale-[0.97] duration-150 ease-out transition-[transform,color,background-color] cursor-pointer flex items-center justify-center shrink-0"
                        title="Delete workout log"
                        aria-label="Delete workout log"
                      >
                        <Trash2 className="w-4 h-4 text-[#FF6961]" />
                      </button>
                    )}
                  </div>

                  <div
                    className="accordion-body overflow-clip"
                    data-open={isExpanded && validExercises.length > 0 ? "true" : "false"}
                  >
                    <div className="px-4 pb-4 pt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {validExercises.map((ex: any, exIdx: number) => {
                        const setsToRender = ex.completedSets.length > 0 ? ex.completedSets : (ex.sets || []);
                        return (
                          <div
                            key={exIdx}
                            className={`p-4 rounded-lg border text-[13px] transition-colors bg-[var(--surface-raised)] ${
                              isNothing
                                ? "border-[#262626]"
                                : "border-white/[0.05] hover:border-white/[0.10]"
                            }`}
                          >
                            <p className="font-bold text-[var(--text-primary)] truncate mb-2">
                              {tr(ex.title || ex.name || "", ex.title || ex.name || "Exercise")}
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {setsToRender.map((set: any, setIdx: number) => (
                                <span
                                  key={setIdx}
                                  className={`font-semibold px-2 py-0.5 rounded-md text-[11px] tabular-nums bg-[var(--surface-raised)] border ${
                                    isNothing
                                      ? "border-[#262626] text-white"
                                      : "border-white/[0.06] text-[#30D158]"
                                  }`}
                                >
                                  {set.weight !== undefined && set.weight !== "" ? `${set.weight}${unit}` : ""}
                                  {set.reps !== undefined && set.reps !== "" ? ` × ${set.reps}` : ""}
                                </span>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </motion.div>

      <AnimatePresence>
        {pendingDeleteLogId && onDeleteWorkoutLog && (
          <ConfirmModal
            key="delete-history-confirm"
            message={tr("delete_log_confirm", "Are you sure you want to delete this workout log from your history?")}
            confirmLabel={tr("delete_log_btn", "Elimina sessione")}
            cancelLabel={tr("cancel", "Cancel")}
            destructive
            onConfirm={() => {
              onDeleteWorkoutLog(pendingDeleteLogId);
              setPendingDeleteLogId(null);
            }}
            onCancel={() => setPendingDeleteLogId(null)}
          />
        )}
      </AnimatePresence>
    </motion.div>
    )}
  </AnimatePresence>
  );

  return typeof document !== 'undefined' ? createPortal(modalElement, document.body) : modalElement;
}
