import React, { useMemo } from "react";
import { Trophy, Clock, Dumbbell, TrendingUp } from "lucide-react";
import { motion } from "motion/react";
import { getVolumeComparison, getWorkoutComparisonMetrics, calculateSetVolume } from "../lib/workoutUtils";
import { triggerHaptic } from "../lib/haptics";
import { MODAL_TRANSITION } from "../lib/motion";
import { useLiftMotion } from "../lib/useLiftMotion";
import { useIsNothingTheme, NOTHING_TRANSITIONS } from "../lib/theme";

const formatDuration = (seconds: number) => {
  const s = Math.max(0, Math.floor(seconds || 0));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}h ${mins}m`;
  }
  return `${mins}:${secs.toString().padStart(2, "0")}`;
};

export function WorkoutSummaryView({
  logData,
  unit,
  language,
  onBack,
  t,
  workoutLogs = [],
}: {
  logData: any;
  unit: string;
  language: string;
  onBack: () => void;
  t: any;
  workoutLogs?: any[];
}) {
  const isNothing = useIsNothingTheme();
  const { reduce, reducedFade } = useLiftMotion();
  const panelTransition = reduce
    ? reducedFade
    : isNothing
      ? NOTHING_TRANSITIONS.panel
      : MODAL_TRANSITION;
  const comparisonMetrics = useMemo(
    () => (logData ? getWorkoutComparisonMetrics(logData, workoutLogs, unit) : null),
    [logData, workoutLogs, unit]
  );

  const summaryStats = useMemo(() => {
    if (!logData) return null;
    let totalVolume = 0;
    let totalReps = 0;
    let totalSets = 0;
    logData.exercises?.forEach((ex: any) => {
      ex.sets?.forEach((s: any) => {
        if (s.completed) {
          totalSets += 1;
          if (s.reps) {
            totalReps += parseInt(s.reps) || 0;
            totalVolume += calculateSetVolume(s);
          }
        }
      });
    });
    const volumeKg =
      String(unit || "").toUpperCase() === "LBS" ? totalVolume * 0.453592 : totalVolume;
    const comparisonSeed = String(logData.id || logData.date || 0)
      .split("")
      .reduce((sum, char) => sum + char.charCodeAt(0), 0);
    const comparison = getVolumeComparison(volumeKg, comparisonSeed);
    return {
      totalVolume,
      totalReps,
      totalSets,
      comparison,
      comparisonText: comparison?.item || "",
    };
  }, [logData, unit]);

  if (!logData || !comparisonMetrics || !summaryStats) return null;

  const { totalVolume, totalReps, totalSets, comparison, comparisonText } = summaryStats;

  return (
    <div
      style={{
        paddingTop: "calc(env(safe-area-inset-top, 0px) + 1rem)",
        paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 1.5rem)",
      }}
      className="app-shell bg-[var(--surface-bg)] text-[var(--text-primary)] min-h-[100dvh] flex flex-col px-4 relative font-sans antialiased overflow-y-auto overscroll-contain"
    >
      <div className="flex-grow flex flex-col items-center justify-center max-w-md mx-auto w-full z-10 text-center gap-6 py-8">
        {/* Award Badge */}
        <motion.div
          initial={reduce || isNothing ? { opacity: 0 } : { scale: 0.97, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={panelTransition}
          className={
            isNothing
              ? "w-20 h-20 rounded-2xl bg-[#111111] border border-[#D71921] flex items-center justify-center text-[var(--accent-text)]"
              : "w-20 h-20 rounded-full bg-[#30D158]/12 border border-[#30D158]/20 flex items-center justify-center text-[#30D158]"
          }
        >
          {isNothing ? (
            <Trophy className="w-10 h-10 text-[var(--accent-text)]" strokeWidth={1.5} />
          ) : (
            <Trophy className="w-11 h-11 text-[var(--accent-text)]" />
          )}
        </motion.div>

        {/* Title */}
        <motion.div
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: isNothing ? 6 : 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={panelTransition}
          className="flex flex-col items-center gap-2"
        >
          <h1 className="text-[clamp(1.5rem,1rem+3vw,2.25rem)] font-black text-[var(--text-primary)] tracking-tight leading-tight text-balance">
            {logData.routineName || "Custom Workout"}
          </h1>
          <p className="text-base text-[var(--text-muted)] text-pretty">
            {t("workout_completed_subtitle") || "Ottimo lavoro! Ecco il riepilogo della tua sessione."}
          </p>
        </motion.div>

        {/* Stat Grid (Duration & Sets) */}
        <motion.div
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: isNothing ? 6 : 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={panelTransition}
          className="grid grid-cols-2 gap-4 w-full"
        >
          <div
            className={
              isNothing
                ? "bg-[#111111] border border-[#262626] rounded-2xl p-6 flex flex-col items-center justify-center relative overflow-hidden gap-1"
                : "bg-[#0e141b] border border-white/[0.06] rounded-3xl p-6 flex flex-col items-center justify-center relative overflow-hidden gap-1"
            }
          >
            <div className="absolute top-4 right-4 text-[var(--text-muted)]">
              <Clock className="w-5 h-5" />
            </div>
            <span className="text-[11px] text-[var(--text-muted)] font-bold uppercase tracking-wider">
              {t("duration") || "Time"}
            </span>
            <p className={`text-[36px] leading-tight font-extrabold text-[var(--text-primary)] tracking-tight tabular-nums ${isNothing ? "hero-metric" : ""}`}>
              {formatDuration(logData.duration)}
            </p>
          </div>

          <div
            className={
              isNothing
                ? "bg-[#111111] border border-[#262626] rounded-2xl p-6 flex flex-col items-center justify-center relative overflow-hidden gap-1"
                : "bg-[#0e141b] border border-white/[0.06] rounded-3xl p-6 flex flex-col items-center justify-center relative overflow-hidden gap-1"
            }
          >
            <div className="absolute top-4 right-4 text-[var(--text-muted)]">
              <Dumbbell className="w-5 h-5" />
            </div>
            <span className="text-[11px] text-[var(--text-muted)] font-bold uppercase tracking-wider">
              {t("sets") || "Sets"}
            </span>
            <p className={`text-[36px] leading-tight font-extrabold text-[var(--text-primary)] tracking-tight tabular-nums ${isNothing ? "hero-metric" : ""}`}>
              {totalSets}
            </p>
          </div>
        </motion.div>

        {/* Comparison Metrics vs Previous Session */}
        <motion.div
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={panelTransition}
          className={
            isNothing
              ? "bg-[#111111] border border-[#262626] rounded-2xl p-6 w-full flex flex-col gap-4"
              : "bg-[#0e141b] border border-white/[0.06] rounded-3xl p-6 w-full flex flex-col gap-4"
          }
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={
                isNothing
                  ? "text-[13px] font-space-mono font-bold uppercase tracking-wider text-[var(--accent-text)] flex items-center gap-2"
                  : "text-[13px] font-bold uppercase tracking-wider text-[var(--accent-text)] flex items-center gap-2"
              }
            >
              <TrendingUp className="w-4 h-4" />
              {t("vs_previous_session") || "Vs Previous Session"}
            </span>
            <span className="text-[11px] text-[var(--text-muted)] uppercase tracking-wider font-semibold">
              {comparisonMetrics.previousLogFound ? (t("previous_session") || "Previous Session") : (t("first_session") || "First Session")}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div
              className={
                isNothing
                  ? "bg-[#161616] border border-[#262626] rounded-xl p-4 flex flex-col items-center justify-center gap-1"
                  : "bg-white/[0.045] rounded-xl p-4 flex flex-col items-center justify-center gap-1"
              }
            >
              <span className="text-[11px] uppercase font-bold text-[var(--text-muted)]">
                {t("volume_diff") || "Volume Diff"}
              </span>
              <span
                className={`text-[13px] font-black tabular-nums ${
                  isNothing
                    ? comparisonMetrics.volumeDiff >= 0 ? "text-[#E8E8E8]" : "text-[var(--accent-text)]"
                    : comparisonMetrics.volumeDiff >= 0 ? "text-[var(--accent-text)]" : "text-[#FF9F0A]"
                }`}
              >
                {comparisonMetrics.volumeDiffFormatted}
              </span>
            </div>

            <div
              className={
                isNothing
                  ? "bg-[#161616] border border-[#262626] rounded-xl p-4 flex flex-col items-center justify-center gap-1"
                  : "bg-white/[0.045] rounded-xl p-4 flex flex-col items-center justify-center gap-1"
              }
            >
              <span className="text-[11px] uppercase font-bold text-[var(--text-muted)]">
                {t("total_sets") || "Total Sets"}
              </span>
              <span className="text-[13px] font-black text-[var(--text-primary)] tabular-nums">
                {totalSets}
                <span className="text-[11px] text-[var(--text-muted)] ml-1 tabular-nums">
                  ({comparisonMetrics.setsDiffFormatted})
                </span>
              </span>
            </div>

            <div
              className={
                isNothing
                  ? "bg-[#161616] border border-[#262626] rounded-xl p-4 flex flex-col items-center justify-center gap-1"
                  : "bg-white/[0.045] rounded-xl p-4 flex flex-col items-center justify-center gap-1"
              }
            >
              <span className="text-[11px] uppercase font-bold text-[var(--text-muted)]">
                {t("prs_earned") || "PRs Earned"}
              </span>
              <span className={`text-[13px] font-black flex items-center justify-center gap-1 tabular-nums ${isNothing ? "text-[var(--accent-text)]" : "text-[#FFD60A]"}`}>
                <Trophy className="w-3.5 h-3.5" />
                {comparisonMetrics.prsEarned}
              </span>
            </div>
          </div>
        </motion.div>

        {/* Total Volume Hero Card */}
        {totalVolume > 0 && (
          <motion.div
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={panelTransition}
            className="w-full relative"
          >
            <div
              className={
                isNothing
                  ? "bg-[#111111] border border-[#262626] rounded-2xl p-6 flex flex-col items-center relative overflow-hidden gap-1"
                  : "bg-[#0e141b] border border-white/[0.06] rounded-3xl p-6 flex flex-col items-center relative overflow-hidden gap-1"
              }
            >
              <span className="text-[11px] text-[var(--text-muted)] font-bold uppercase tracking-wider">
                {t("total_volume") || "Total Volume"}
              </span>
              <div className="flex items-baseline gap-2">
                <p className="text-[36px] leading-tight font-black text-[var(--text-primary)] tracking-tight tabular-nums">
                  {totalVolume.toLocaleString(undefined, {
                    maximumFractionDigits: 1,
                  })}
                </p>
                <span className="text-base font-bold uppercase text-[var(--accent-text)]">
                  {unit}
                </span>
              </div>

              {comparison && comparisonText && (
                <div className="mt-4 w-full text-center flex flex-col items-center gap-1">
                  <p className="text-[13px] text-[var(--text-muted)] leading-relaxed text-pretty">
                    {language === "it"
                      ? "Hai sollevato l’equivalente di"
                      : language === "es"
                        ? "Levantaste el equivalente a"
                        : "You lifted the equivalent of"}
                  </p>
                  <span
                    className={`text-base font-bold uppercase tracking-wider text-balance ${
                      isNothing ? "text-[#E8E8E8] font-space-mono" : "text-[var(--accent-text)]"
                    }`}
                  >
                    {comparisonText}
                  </span>
                </div>
              )}
            </div>
          </motion.div>
        )}

        {/* Total Reps Hero Card (for bodyweight workouts) */}
        {totalVolume === 0 && totalReps > 0 && (
          <motion.div
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={panelTransition}
            className="w-full relative"
          >
            <div
              className={
                isNothing
                  ? "bg-[#111111] border border-[#262626] rounded-2xl p-6 flex flex-col items-center relative overflow-hidden gap-2"
                  : "bg-[#0e141b] border border-white/[0.06] rounded-3xl p-6 flex flex-col items-center relative overflow-hidden gap-2"
              }
            >
              <span className="text-[11px] text-[var(--text-muted)] font-bold uppercase tracking-wider">
                {t("total_reps") || "Total Repetitions"}
              </span>
              <div className="flex items-baseline gap-2">
                <p className="text-[36px] leading-tight font-black text-[var(--text-primary)] tracking-tight tabular-nums">
                  {totalReps.toLocaleString()}
                </p>
                <span className="text-base font-bold uppercase text-[var(--accent-text)]">
                  reps
                </span>
              </div>
              <p className="text-[13px] text-[var(--text-muted)] text-pretty">
                {t("bodyweight_focus") || "Ottima sessione a corpo libero!"}
              </p>
            </div>
          </motion.div>
        )}
      </div>

      {/* Sticky Bottom Finish Button */}
      <motion.div
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={panelTransition}
        className="pb-[calc(max(env(safe-area-inset-bottom,0px),24px)+12px)] pt-2 px-4 w-full max-w-md mx-auto z-10 sticky bottom-0"
      >
        <button
          type="button"
          onClick={() => {
            triggerHaptic("success");
            onBack();
          }}
          className={
            isNothing
              ? "w-full bg-[#D71921] text-white font-space-mono font-bold text-[13px] py-4 rounded-full hover:opacity-90 active:scale-[0.97] transition-[opacity,transform] duration-150 ease-out cursor-pointer uppercase tracking-[0.08em] min-h-[44px] btn-caps"
              : "w-full bg-[#30D158] text-[#041008] font-bold text-base py-4 rounded-full hover:opacity-92 active:scale-[0.97] transition-[opacity,transform] duration-150 ease-out cursor-pointer uppercase tracking-wider min-h-[48px] btn-caps"
          }
        >
          {t("finish_workout") || "Finish"}
        </button>
      </motion.div>
    </div>
  );
}
