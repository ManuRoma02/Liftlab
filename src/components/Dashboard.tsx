import React, { useState, useEffect, useMemo } from "react";
import {
  Calendar,
  Medal,
  Target,
  X,
  ChevronRight,
  Dumbbell,
  Clock,
  ClipboardList,
  Settings as SettingsIcon,
  Scale,
  Check,
  CheckCircle2,
  Layers,
  TrendingUp,
  TrendingDown,
  Trophy,
  BarChart2,
  LineChart as LucideLineChart,
  Plus,
  Play,
} from "lucide-react";
import { AreaChart, Area, ResponsiveContainer, BarChart, Bar, CartesianGrid } from "recharts";
import { motion, AnimatePresence } from "motion/react";
import { useIsNothingTheme, NOTHING_TRANSITIONS } from "../lib/theme";

const homePress = { duration: 0.12, ease: "easeOut" as const };

import { LiftLabBrand, LiftLabMark } from "./common/LiftLabBrand";
import { triggerHaptic } from "../lib/haptics";

import { PRListModal } from "./common/PRListModal";
import { ConfirmModal } from "./common/ConfirmModal";
import { AppleBottomSheet } from "./common/AppleBottomSheet";
import {
  hasWorkoutLoggedOnDay,
  getNextScheduledRoutine,
  isTimedExercise,
  getWorkoutLogDurationMinutes,
  calculateStreaks,
  calculateSetVolume,
  getLogDate,
  buildPersonalRecords,
  type PersonalRecord,
} from "../lib/workoutUtils";
import type { RoutineData, ExerciseData } from "../types/workout";

interface DetailedActivity {
  id?: string;
  title: string;
  duration: number;
  exercises: any[];
}

export const Dashboard = React.memo(
  ({
    t,
    unit,
    navigateTo,
    onSelectRoutine,
    onStartLiveWorkout,
    routines,
    currentWeight,
    setCurrentWeight,
    onUpdateWeight,
    dashboardStats,
    setDashboardStats,
    exercises,
    workoutLogs,
    weightLogs = [],
    weeklyGoal,
    setWeeklyGoal,
    onDeleteLog,
    userName: userNameProp,
    language,
    isActive = true,
  }: {
    t: any;
    unit: string;
    navigateTo: (tab: string) => void;
    onSelectRoutine: (id: string) => void;
    onStartLiveWorkout: (id: string) => void;
    routines: RoutineData[];
    currentWeight: number;
    setCurrentWeight: (w: number) => void;
    onUpdateWeight: () => void;
    dashboardStats: string[];
    setDashboardStats: (stats: string[]) => void;
    exercises: ExerciseData[];
    workoutLogs: any[];
    weightLogs?: { date: string; weight: number }[];
    weeklyGoal: number;
    setWeeklyGoal: (n: number) => void;
    onDeleteLog?: (id: string) => void;
    userName?: string;
    language?: string;
    isActive?: boolean;
  }) => {
    const isNothing = useIsNothingTheme();
    const pressAnim = isNothing ? NOTHING_TRANSITIONS.micro : homePress;
    const userName =
      userNameProp && userNameProp !== "Guest" && userNameProp !== "User"
        ? userNameProp.trim()
        : undefined;
    const welcomeBase = (t("welcome_title") || "Benvenuto su LiftLab").replace(/[!¡]/g, "").trim();

    const hasUserCreatedRoutines = useMemo(() => {
      return (routines || []).some((r) => r && !r.id?.startsWith("starter_"));
    }, [routines]);

    const [isWelcomeDismissed, setIsWelcomeDismissed] = useState(false);

    const handleDismissWelcome = () => {
      triggerHaptic("light");
      setIsWelcomeDismissed(true);
    };

    const todayIndex = (new Date().getDay() + 6) % 7; // Monday = 0
    const todayFormattedDate = useMemo(() => {
      const now = new Date();
      const locale = language === "it" ? "it-IT" : language === "es" ? "es-ES" : "en-US";
      const formatted = now.toLocaleDateString(locale, {
        weekday: "long",
        day: "numeric",
        month: "long",
      });
      return formatted.charAt(0).toUpperCase() + formatted.slice(1);
    }, [language]);
    const hasTodayWorkout = hasWorkoutLoggedOnDay(workoutLogs, new Date());
    const [isSummaryModalOpen, setIsSummaryModalOpen] = useState(false);
    const [focusedActivity, setFocusedActivity] = useState<DetailedActivity | null>(null);
    const [pendingDeleteLogId, setPendingDeleteLogId] = useState<string | null>(null);
    const [isCustomizeStatsOpen, setIsCustomizeStatsOpen] = useState(false);
    const [selectedChartTab, setSelectedChartTab] = useState<"volume" | "weight">("volume");
    const hasVolumeChart = dashboardStats.includes("volume_chart");
    const hasWeightChart = dashboardStats.includes("weight_chart");
    const effectiveChartTab: "volume" | "weight" =
      selectedChartTab === "volume" && !hasVolumeChart && hasWeightChart
        ? "weight"
        : selectedChartTab === "weight" && !hasWeightChart && hasVolumeChart
          ? "volume"
          : selectedChartTab;

    const latestWeightFromLogs =
      weightLogs && weightLogs.length > 0
        ? weightLogs[weightLogs.length - 1].weight
        : 0;
    const rawWeight = currentWeight || latestWeightFromLogs || 0;
    const displayWeight =
      rawWeight > 0
        ? (rawWeight % 1 === 0 ? rawWeight : Number(rawWeight.toFixed(1)))
        : "-";

    const nextRoutine = useMemo(
      () => getNextScheduledRoutine(routines),
      [routines],
    );
    const [isPRModalOpen, setIsPRModalOpen] = useState(false);

    // Week navigation state
    const [selectedDayIndex, setSelectedDayIndex] = useState(todayIndex);

    const isWelcomeHubVisible =
      workoutLogs.length === 0 &&
      selectedDayIndex === todayIndex &&
      !hasUserCreatedRoutines &&
      !isWelcomeDismissed;

    const weekStartMonday = useMemo(() => {
      const m = new Date();
      m.setHours(0, 0, 0, 0);
      m.setDate(m.getDate() - todayIndex);
      return m;
    }, [todayIndex]);

    const days = [
      { label: "Mo", full: "Monday" },
      { label: "Tu", full: "Tuesday" },
      { label: "We", full: "Wednesday" },
      { label: "Th", full: "Thursday" },
      { label: "Fr", full: "Friday" },
      { label: "Sa", full: "Saturday" },
      { label: "Su", full: "Sunday" },
    ].map((d, idx) => {
      const dayDate = new Date(weekStartMonday);
      dayDate.setDate(weekStartMonday.getDate() + idx);
      return { ...d, dateNumber: dayDate.getDate() };
    });

    const sortedLogs = useMemo(() => {
      return [...workoutLogs]
        .filter((log) => log.date)
        .sort((a, b) => getLogDate(a).getTime() - getLogDate(b).getTime());
    }, [workoutLogs]);

    // Process real workout logs for this week
    const activityData = useMemo(() => {
      const data: Record<number, DetailedActivity[]> = {};
      const now = new Date();
      // Start of "this week" (assume Monday start for consistency with todayIndex)
      const monday = new Date();
      monday.setHours(0, 0, 0, 0);
      monday.setDate(monday.getDate() - todayIndex);

      workoutLogs.forEach((log) => {
        if (!log.date) return;
        const date = getLogDate(log);

        // Check if it's within the current week (from this Monday onwards to Sunday)
        const nextMonday = new Date(monday);
        nextMonday.setDate(monday.getDate() + 7);
        if (date >= monday && date < nextMonday) {
          const dayIdx = (date.getDay() + 6) % 7;
          if (!data[dayIdx]) data[dayIdx] = [];
          data[dayIdx].push({
            id: log.id,
            title: log.routineName || "Workout",
            duration: log.duration || 0,
            exercises: log.exercises || [],
          });
        }
      });
      return data;
    }, [workoutLogs, todayIndex]);

    const selectedActivities = activityData[selectedDayIndex] || [];
    const hasWorkout = selectedActivities.length > 0;

    const { workoutsThisWeek, durationThisWeek } = useMemo(() => {
      let workouts = 0;
      let duration = 0;
      Object.values(activityData).forEach((activities: DetailedActivity[]) => {
        activities.forEach((activity) => {
          if (activity.duration > 0 || (activity.exercises && activity.exercises.length > 0)) {
            workouts++;
            duration += (activity.duration || 0);
          }
        });
      });
      return { workoutsThisWeek: workouts, durationThisWeek: duration };
    }, [activityData]);

    const totalVolume = useMemo(() => {
      let vol = 0;
      workoutLogs.forEach((log) => {
        log.exercises?.forEach((ex: any) => {
          ex.sets?.forEach((s: any) => {
            vol += calculateSetVolume(s);
          });
        });
      });
      return vol;
    }, [workoutLogs]);

    const totalVolumeStr = useMemo(() => {
      return totalVolume >= 1000
        ? (totalVolume / 1000).toFixed(1) + "k"
        : (Math.round(totalVolume * 10) / 10).toString();
    }, [totalVolume]);

    // PR calculation from real workoutLogs
    const personalRecords = useMemo(
      () => buildPersonalRecords(workoutLogs),
      [workoutLogs]
    );

    const totalPRs = personalRecords.length;

    const exercisesWithPRs = useMemo(() => {
      const prMap = new Map<string, PersonalRecord>(
        personalRecords.map((pr: PersonalRecord) => [pr.title.trim().toLowerCase(), pr])
      );
      const matchedKeys = new Set<string>();

      const enriched: ExerciseData[] = exercises.map((ex) => {
        const key = (ex.title || "").trim().toLowerCase();
        const pr = prMap.get(key);
        if (pr) {
          matchedKeys.add(key);
          return {
            ...ex,
            prWeight: pr.bestWeight,
            prReps: pr.bestReps,
            oneRepMax: pr.estimatedOneRepMax,
          };
        }
        return ex;
      });

      for (const pr of personalRecords) {
        const key = pr.title.trim().toLowerCase();
        if (!matchedKeys.has(key)) {
          enriched.push({
            id: `pr-${key}`,
            title: pr.title,
            category: "Other",
            type: "weight_reps",
            sets: [],
            notes: "",
            prWeight: pr.bestWeight,
            prReps: pr.bestReps,
            oneRepMax: pr.estimatedOneRepMax,
          });
        }
      }

      return enriched;
    }, [exercises, personalRecords]);

    const weightChartData = useMemo(() => {
      return [...weightLogs]
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
        .slice(-7)
        .map((log, i) => ({ name: i, weight: log.weight }));
    }, [weightLogs]);

    const volumeChartData = useMemo(() => {
      return sortedLogs.slice(-7).map((log, i) => {
        let vol = 0;
        log.exercises?.forEach((ex: any) => {
          ex.sets?.forEach((s: any) => {
            vol += calculateSetVolume(s);
          });
        });
        return { name: i, volume: vol };
      });
    }, [sortedLogs]);

    // ── Streak & Goals ───────────────────────────────────────────────────
    const { currentStreak, bestStreak } = useMemo(() => {
      return calculateStreaks(workoutLogs);
    }, [workoutLogs]);

    const goalProgress = Math.min(workoutsThisWeek / weeklyGoal, 1);
    const circumference = 2 * Math.PI * 22;

    const [isStreakModalOpen, setIsStreakModalOpen] = useState(false);
    const [isGoalModalOpen, setIsGoalModalOpen] = useState(false);
    const [editableGoal, setEditableGoal] = useState(weeklyGoal);

    useEffect(() => {
      if (!isActive) return;
      const handleBack = (event: Event) => {
        if (!isActive || event.defaultPrevented) return;
        if (isCustomizeStatsOpen) {
          event.preventDefault();
          setIsCustomizeStatsOpen(false);
          return;
        }
        if (isPRModalOpen) {
          event.preventDefault();
          setIsPRModalOpen(false);
          return;
        }
        if (isSummaryModalOpen) {
          event.preventDefault();
          setIsSummaryModalOpen(false);
          setFocusedActivity(null);
          return;
        }
        if (isGoalModalOpen) {
          event.preventDefault();
          setIsGoalModalOpen(false);
          return;
        }
        if (isStreakModalOpen) {
          event.preventDefault();
          setIsStreakModalOpen(false);
        }
      };
      window.addEventListener("liftlab:back", handleBack);
      return () => window.removeEventListener("liftlab:back", handleBack);
    }, [
      isActive,
      isCustomizeStatsOpen,
      isGoalModalOpen,
      isPRModalOpen,
      isStreakModalOpen,
      isSummaryModalOpen,
    ]);

    // ── New stats ─────────────────────────────────────────────────────────
    const totalSetsThisWeek = useMemo(() => {
      let count = 0;
      Object.values(activityData).forEach((activities: DetailedActivity[]) => {
        activities.forEach((a) => {
          a.exercises?.forEach((ex: any) => {
            ex.sets?.forEach((s: any) => { if (s.completed) count++; });
          });
        });
      });
      return count;
    }, [activityData]);

    const avgDurationMin = useMemo(() => {
      if (workoutLogs.length === 0) return 0;
      return Math.round(
        workoutLogs.reduce((sum, log) => sum + getWorkoutLogDurationMinutes(log.duration), 0) / workoutLogs.length
      );
    }, [workoutLogs]);

    const bestVolumeSession = useMemo(() => {
      let best = 0;
      workoutLogs.forEach((log) => {
        let vol = 0;
        log.exercises?.forEach((ex: any) => {
          ex.sets?.forEach((s: any) => {
            vol += calculateSetVolume(s);
          });
        });
        if (vol > best) best = vol;
      });
      return best;
    }, [workoutLogs]);

    // Build workout-date set for calendar
    const workoutDateKeys = useMemo(() => {
      const set = new Set<string>();
      workoutLogs.forEach((log) => {
        if (!log.date) return;
        const d = getLogDate(log);
        set.add(`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`);
      });
      return set;
    }, [workoutLogs]);

    return (
      <main className="px-margin-mobile py-stack-lg pb-6 flex flex-col gap-stack-lg max-w-[1280px] mx-auto w-full">
        {/* Top Header Bar */}
        <header className="flex items-center justify-between px-1 pt-1 pb-1">
          <div className="flex items-center gap-2.5">
            {isNothing ? (
              <div className="flex flex-col justify-center">
                <span className="nothing-bracket-label mb-1">
                  {`[${todayFormattedDate}]`}
                </span>
                <h1 className="font-doto text-3xl sm:text-4xl font-bold text-white uppercase tracking-[0.04em] leading-none">
                  DASHBOARD
                </h1>
              </div>
            ) : (
              <>
                <LiftLabMark sizeClass="w-11 h-11" withBackground={false} />
                <div className="flex flex-col justify-center">
                  <div className="flex items-baseline gap-1">
                    <span className="text-xl font-black tracking-tight text-white leading-none">LIFT</span>
                    <span className="text-xl font-black tracking-tight text-[#30D158] leading-none">LAB</span>
                  </div>
                  <p className="text-xs text-[#8E8E93] font-medium mt-1 leading-none">
                    {todayFormattedDate}
                  </p>
                </div>
              </>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                triggerHaptic("light");
                onUpdateWeight();
              }}
              aria-label={t("log_weight") || "Registra peso"}
              title={t("log_weight") || "Registra peso"}
              className={
                isNothing
                  ? "w-11 h-11 rounded-full bg-[#161616] border border-[#333333] text-[#E8E8E8] hover:text-white hover:border-[#666666] flex items-center justify-center transition-colors cursor-pointer"
                  : "w-11 h-11 rounded-full bg-white/6 hover:bg-white/10 border border-white/10 text-[#30D158] hover:text-white flex items-center justify-center transition-[transform,color,background-color,border-color,opacity] active:scale-95 cursor-pointer shadow-sm"
              }
            >
              <Scale className="w-5 h-5" strokeWidth={isNothing ? 1.5 : 2} />
            </button>
            <button
              onClick={() => {
                triggerHaptic("light");
                navigateTo("settings");
              }}
              aria-label="Settings"
              className={
                isNothing
                  ? "w-11 h-11 rounded-full bg-[#161616] border border-[#333333] text-[#999999] hover:text-white hover:border-[#666666] flex items-center justify-center transition-colors cursor-pointer"
                  : "w-11 h-11 rounded-full bg-white/6 hover:bg-white/10 border border-white/10 text-[#8E8E93] hover:text-white flex items-center justify-center transition-[transform,color,background-color,border-color,opacity] active:scale-95 cursor-pointer"
              }
            >
              <SettingsIcon className="w-5 h-5" strokeWidth={isNothing ? 1.5 : 2} />
            </button>
          </div>
        </header>

        {/* Weekly Training Calendar Card */}
        <section className={isNothing ? "nothing-card rounded-2xl overflow-hidden relative p-4 sm:p-5" : "bg-[#141417] border border-white/[0.08] rounded-3xl overflow-hidden relative shadow-[0_8px_30px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.06)] p-4 sm:p-5"}>
          {!isNothing && (
            <div className="absolute inset-0 pointer-events-none">
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_12%_0%,rgba(48,209,88,0.1),transparent_18rem)]" />
            </div>
          )}

          <div className="relative z-10">
            <div className="flex justify-between items-center mb-3.5">
              <div className="flex items-center gap-2">
                <Calendar className={`w-4 h-4 ${isNothing ? "text-[#999999]" : "text-[#30D158]"}`} strokeWidth={isNothing ? 1.5 : 2} />
                <h2 className={isNothing ? "nothing-bracket-label" : "text-[13px] font-bold text-white tracking-wide"}>
                  {isNothing ? `[${t("this_week")}]` : t("this_week")}
                </h2>
              </div>
              <span className={isNothing ? "font-space-mono text-[11px] uppercase tracking-[0.06em] text-[#E8E8E8]" : "text-xs font-semibold text-[#30D158]"}>
                {selectedActivities.length > 0
                  ? (t("logged_count") || "{count} completati").replace("{count}", String(selectedActivities.length))
                  : (t("no_log_day") || "Nessun allenamento")}
              </span>
            </div>
            <div className="flex justify-between items-center w-full gap-1.5">
              {days.map((day, idx) => {
                const dayActivities = activityData[idx] || [];
                const hasWorkout = dayActivities.length > 0;
                const isToday = idx === todayIndex;
                const isSelected = idx === selectedDayIndex;

                return (
                  <motion.button
                    key={idx}
                    whileTap={isNothing ? undefined : { scale: 0.98 }}
                    transition={pressAnim}
                    onClick={() => {
                      triggerHaptic("light");
                      setSelectedDayIndex(idx);
                    }}
                    className={`flex flex-col items-center gap-1.5 transition-colors duration-200 flex-1 py-2.5 ${
                      isNothing ? "rounded-lg" : "rounded-2xl"
                    } relative cursor-pointer ${
                      isNothing
                        ? isSelected
                          ? "bg-white text-black z-10 font-bold"
                          : isToday
                            ? "bg-[#161616] border border-[#D71921] text-white"
                            : "hover:bg-[#161616] border border-transparent text-[#999999]"
                        : isSelected
                          ? "bg-[#30D158] text-black shadow-[0_4px_16px_rgba(48,209,88,0.35)] z-10 font-bold"
                          : isToday
                            ? "bg-[#30D158]/15 border border-[#30D158]/35 text-[#30D158]"
                            : "hover:bg-white/5 border border-transparent text-[#8E8E93]"
                    } ${!isSelected && !isToday && !hasWorkout ? "opacity-60" : ""}`}
                  >
                    <span
                      className={`text-[11px] font-bold uppercase tracking-tight ${
                        isNothing
                          ? isSelected ? "text-black" : isToday ? "text-white" : "text-[#999999]"
                          : isSelected ? "text-black" : isToday ? "text-[#30D158]" : "text-[#8E8E93]"
                      }`}
                    >
                      {day.label}
                    </span>
                    <div
                      className={`relative w-7 h-7 ${isNothing ? "rounded" : "rounded-xl"} flex items-center justify-center text-xs font-bold tabular-nums transition-colors ${
                        isNothing
                          ? hasWorkout
                            ? isSelected
                              ? "bg-black text-white"
                              : "bg-[#D71921] text-white"
                            : isSelected
                              ? "bg-black/15 text-black"
                              : "bg-[#161616] text-[#999999]"
                          : hasWorkout
                            ? isSelected
                              ? "bg-black text-[#30D158]"
                              : "bg-[#30D158]/20 text-[#30D158]"
                            : isSelected
                              ? "bg-black/20 text-black"
                              : "bg-white/5 text-[#8E8E93]"
                      }`}
                    >
                      {hasWorkout ? <Check className="w-3.5 h-3.5 stroke-[2.5]" /> : day.dateNumber}
                    </div>
                    {isToday && (
                      <span className={`absolute -top-2 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded-full text-[7px] font-black uppercase tracking-wider whitespace-nowrap ${
                        isNothing
                          ? isSelected ? "bg-[#D71921] text-white" : "bg-[#D71921] text-white"
                          : isSelected ? "bg-black text-[#30D158]" : "bg-white/10 text-white"
                      }`}>
                        {t("today")}
                      </span>
                    )}
                  </motion.button>
                );
              })}
            </div>
          </div>
        </section>
        {/* ── UNIFIED BENTO TRAINING COCKPIT (Next Workout + History + Weekly Goal) ── */}
        <section
          data-testid="bento-training-hub"
          className={isNothing ? "nothing-card rounded-2xl p-3.5 sm:p-4.5 flex flex-col gap-3 relative overflow-hidden" : "bg-[#141417] border border-white/[0.08] rounded-3xl p-3.5 sm:p-4.5 flex flex-col gap-3 shadow-[0_12px_36px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.06)] relative overflow-hidden"}
        >
          {/* Subtle ambient lighting */}
          {!isNothing && (
            <div className="absolute top-0 right-0 w-64 h-64 bg-[radial-gradient(circle_at_100%_0%,rgba(48,209,88,0.09),transparent_70%)] pointer-events-none" />
          )}

          {/* 1. UPPER HERO BLOCK: Next Workout / Today Activity / Day View */}
          {selectedActivities.length > 0 ? (
            /* Case A: Workout completed on selected day */
            <div className="relative z-10 flex flex-col gap-2.5">
              {selectedActivities.map((act, idx) => (
                <div
                  key={act.id || `${selectedDayIndex}-${idx}`}
                  className="bg-white/[0.035] border border-white/[0.08] rounded-2xl p-4 sm:p-5 flex flex-col gap-3"
                >
                  <div className="flex justify-between items-center">
                    <span className="w-fit border border-[#30D158]/40 text-[#30D158] text-[10px] sm:text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#30D158]/10 uppercase tracking-wider flex items-center gap-1.5">
                      <Check className="w-3 h-3 stroke-[2.5]" />
                      {selectedDayIndex === todayIndex ? "Allenamento Completato Oggi" : (t("activity_summary") || "Riepilogo Sessione")}
                    </span>
                    <span className="text-xs font-semibold text-[#8E8E93] tabular-nums">
                      {getWorkoutLogDurationMinutes(act.duration)} min
                    </span>
                  </div>

                  <div>
                    <h3 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                      {act.title}
                    </h3>
                    <p className="text-xs text-[#8E8E93] mt-1 font-medium">
                      {Number(act?.exercises?.length ?? 0) === 1
                        ? (t("one_exercise") || "1 esercizio")
                        : `${act?.exercises?.length ?? 0} ${t("exercises") || "esercizi"}`} completati
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-1 border-t border-white/5">
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic("light");
                        setFocusedActivity(act);
                        setIsSummaryModalOpen(true);
                      }}
                      className="text-xs font-bold text-[#30D158] hover:underline flex items-center gap-1 py-1 cursor-pointer"
                    >
                      <span>Visualizza dettagli sessione</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                    {selectedDayIndex === todayIndex && idx === selectedActivities.length - 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic("medium");
                          onStartLiveWorkout("empty");
                        }}
                        className="text-[11px] font-semibold text-[#8E8E93] hover:text-white flex items-center gap-1 py-1 cursor-pointer transition-colors"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Altra sessione</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : selectedDayIndex !== todayIndex ? (
            /* Case B: Past or future day with no workout */
            <div className="relative z-10 bg-white/[0.025] border border-white/[0.06] rounded-2xl p-4 sm:p-5 flex flex-col items-center justify-center text-center gap-2">
              <p className="text-xs text-[#8E8E93]">
                {t("no_activity_logged_day") || "Nessun allenamento registrato in questa data"}
              </p>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("light");
                  navigateTo("workout");
                }}
                className="text-xs font-bold text-[#30D158] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t("start_empty") || "Inizia allenamento"}</span>
              </button>
            </div>
          ) : nextRoutine ? (
            /* Case C: Today, no workout yet, routine scheduled */
            <div className={isNothing ? "relative z-10 bg-[#161616] border border-[#262626] rounded-xl p-4 sm:p-5 flex flex-col gap-3 group" : "relative z-10 bg-gradient-to-br from-[#1b1c23] via-[#15161b] to-[#111215] border border-white/[0.09] rounded-2xl p-4 sm:p-5 flex flex-col gap-3 group"}>
              <div className="flex justify-between items-start gap-2">
                <span className={isNothing ? "nothing-bracket-label px-2 py-0.5 border border-[#333333] rounded flex items-center gap-1.5 text-white" : "w-fit border border-[#30D158]/35 text-[#30D158] text-[10px] sm:text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#30D158]/10 uppercase tracking-wider flex items-center gap-1.5"}>
                  <span className={`w-1.5 h-1.5 rounded-full ${isNothing ? "bg-[#D71921]" : "bg-[#30D158]"}`} />
                  {isNothing ? "[NEXT_WORKOUT]" : (t("next_workout") || "Scheda di Oggi")}
                </span>

                <motion.button
                  whileTap={isNothing ? undefined : { scale: 0.98 }}
                  transition={pressAnim}
                  onClick={() => {
                    triggerHaptic("medium");
                    onStartLiveWorkout(nextRoutine.id);
                  }}
                  className={isNothing ? "bg-[#D71921] text-white font-space-mono uppercase tracking-[0.06em] font-bold text-xs px-4 py-2 rounded-full hover:opacity-90 transition-opacity flex items-center gap-1.5 cursor-pointer shrink-0" : "bg-[#30D158] text-black font-black text-xs px-4 py-2 rounded-full hover:brightness-105 active:scale-95 transition-[transform,color,background-color,border-color,opacity] shadow-[0_4px_14px_rgba(48,209,88,0.35)] flex items-center gap-1.5 cursor-pointer shrink-0"}
                >
                  <Play className={`w-3.5 h-3.5 ${isNothing ? "fill-white" : "fill-black"}`} />
                  <span>Avvia</span>
                </motion.button>
              </div>

              <div
                onClick={() => {
                  triggerHaptic("medium");
                  onStartLiveWorkout(nextRoutine.id);
                }}
                className="cursor-pointer"
              >
                <h3 className="text-xl sm:text-2xl font-black text-white tracking-tight group-hover:text-[#30D158] transition-colors">
                  {nextRoutine.name}
                </h3>
                <div className="flex items-center gap-3 text-xs text-[#8E8E93] mt-1 font-medium">
                  <span className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#30D158]" />
                    {nextRoutine.duration} Min
                  </span>
                  <span>•</span>
                  <span className="flex items-center gap-1.5">
                    <ClipboardList className="w-3.5 h-3.5 text-[#30D158]" />
                    {Number(nextRoutine?.exercises?.length ?? 0) === 1
                      ? (t("one_exercise") || "1 esercizio")
                      : `${nextRoutine?.exercises?.length ?? 0} ${t("exercises") || "esercizi"}`}
                  </span>
                </div>
                {nextRoutine.exercises && nextRoutine.exercises.length > 0 && (
                  <p className="text-[11px] text-[#8E8E93] line-clamp-1 mt-1.5 opacity-75">
                    {nextRoutine.exercises.map((e) => t(e.title) || e.title).slice(0, 4).join(" • ")}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-white/5 text-[11px] text-[#8E8E93]">
                <span>{t("prefer_empty_session") || "Oppure sessione libera:"}</span>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("light");
                    onStartLiveWorkout("empty");
                  }}
                  className="font-bold text-[#30D158] hover:underline flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Plus className="w-3 h-3" />
                  <span>{t("start_empty") || "Allenamento Libero"}</span>
                </button>
              </div>
            </div>
          ) : (
            /* Case D: Today, no routine scheduled */
            <div className={isNothing ? "relative z-10 bg-[#161616] border border-[#262626] rounded-xl p-4 sm:p-5 flex flex-col gap-3" : "relative z-10 bg-gradient-to-br from-[#1b1c23] via-[#15161b] to-[#111215] border border-white/[0.09] rounded-2xl p-4 sm:p-5 flex flex-col gap-3"}>
              <span className={isNothing ? "nothing-bracket-label w-fit px-2 py-0.5 border border-[#333333] rounded text-[#E8E8E8]" : "w-fit text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-[#30D158] bg-[#30D158]/15 px-2.5 py-0.5 rounded-full border border-[#30D158]/30"}>
                {isNothing ? "[QUICK_START]" : (t("quick_start") || "Avvio Rapido")}
              </span>
              <div>
                <h3 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                  {t("ready_to_train") || "Pronto ad allenarti?"}
                </h3>
                <p className="text-xs text-[#8E8E93] mt-1 max-w-md">
                  {t("quick_start_desc") || "Registra le serie al volo o scegli una delle tue schede."}
                </p>
              </div>
              <div className="flex items-center gap-2.5 pt-1">
                <motion.button
                  whileTap={isNothing ? undefined : { scale: 0.98 }}
                  transition={pressAnim}
                  onClick={() => {
                    triggerHaptic("medium");
                    onStartLiveWorkout("empty");
                  }}
                  className={isNothing ? "bg-[#D71921] text-white font-space-mono uppercase tracking-[0.06em] font-bold text-xs px-4 py-2.5 rounded-full hover:opacity-90 transition-opacity flex items-center gap-1.5 cursor-pointer" : "bg-[#30D158] text-black font-black text-xs px-4 py-2.5 rounded-full hover:brightness-105 transition-colors shadow-[0_4px_14px_rgba(48,209,88,0.35)] flex items-center gap-1.5 cursor-pointer"}
                >
                  <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>{t("start_empty") || "Allenamento Libero"}</span>
                </motion.button>
                <motion.button
                  whileTap={isNothing ? undefined : { scale: 0.98 }}
                  transition={pressAnim}
                  onClick={() => {
                    triggerHaptic("light");
                    navigateTo("workout");
                  }}
                  className={isNothing ? "bg-transparent hover:border-[#666666] border border-[#333333] text-[#E8E8E8] font-space-mono uppercase tracking-[0.06em] font-bold text-xs px-4 py-2.5 rounded-full transition-colors flex items-center gap-1.5 cursor-pointer" : "bg-white/8 hover:bg-white/12 border border-white/10 text-white font-bold text-xs px-4 py-2.5 rounded-full transition-colors flex items-center gap-1.5 cursor-pointer"}
                >
                  <Dumbbell className="w-3.5 h-3.5 text-[#8E8E93]" />
                  <span>{t("view_routines") || "Schede"}</span>
                </motion.button>
              </div>
            </div>
          )}

          {/* 2. LOWER BENTO SUB-GRID: Storico & Obiettivo Settimanale */}
          <div
            data-testid="streak-goals-widget"
            className="grid grid-cols-2 gap-2.5 sm:gap-3 relative z-10"
          >
            {/* Cell 1: Storico */}
            <motion.button
              type="button"
              whileTap={isNothing ? undefined : { scale: 0.98 }}
              transition={pressAnim}
              onClick={() => {
                triggerHaptic("light");
                setIsStreakModalOpen(true);
              }}
              data-testid="streak-card"
              className={isNothing ? "bg-[#161616] hover:border-[#333333] border border-[#262626] rounded-xl p-3.5 sm:p-4 flex flex-col justify-between text-left cursor-pointer transition-colors group relative overflow-hidden" : "bg-white/[0.035] hover:bg-white/[0.065] border border-white/[0.07] rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between text-left cursor-pointer transition-[transform,color,background-color,border-color,opacity] active:scale-[0.98] group relative overflow-hidden"}
            >
              <div className="flex items-center justify-between w-full">
                <div className="flex items-center gap-1.5 text-[#8E8E93]">
                  <Calendar className={`w-3.5 h-3.5 ${isNothing ? "text-[#999999]" : "text-[#30D158]"}`} strokeWidth={isNothing ? 1.5 : 2} />
                  <span className={isNothing ? "nothing-bracket-label" : "text-[10px] font-extrabold uppercase tracking-wider"}>
                    {isNothing ? "[HISTORY]" : ((t("history") !== "history" && t("history")) || "Storico")}
                  </span>
                </div>
                <ChevronRight className="w-3.5 h-3.5 text-[#8E8E93] opacity-60 group-hover:translate-x-0.5 transition-transform" />
              </div>

              <div className="my-2">
                <div className="flex items-baseline gap-1.5">
                  <span
                    data-testid="streak-count"
                    className={`text-3xl sm:text-4xl font-black leading-none ${isNothing ? "hero-metric" : "tabular-nums"} ${
                      workoutLogs.length > 0 ? "text-white" : "text-[#8E8E93]"
                    }`}
                  >
                    {workoutLogs.length}
                  </span>
                  <span className="text-xs text-[#8E8E93] font-semibold">
                    {workoutLogs.length === 1
                      ? ((t("workout_singular") !== "workout_singular" && t("workout_singular")) || "allenamento")
                      : ((t("workouts_plural") !== "workouts_plural" && t("workouts_plural")) || "allenamenti")}
                  </span>
                </div>
              </div>

              <span className="text-[10px] text-[#8E8E93] font-medium opacity-75">
                Vedi storico completo →
              </span>
            </motion.button>

            {/* Cell 2: Obiettivo Settimanale */}
            <motion.button
              type="button"
              whileTap={isNothing ? undefined : { scale: 0.98 }}
              transition={pressAnim}
              onClick={() => {
                triggerHaptic("light");
                setEditableGoal(weeklyGoal);
                setIsGoalModalOpen(true);
              }}
              data-testid="weekly-goal-card"
              className={isNothing ? "bg-[#161616] hover:border-[#333333] border border-[#262626] rounded-xl p-3.5 sm:p-4 flex flex-col justify-between text-left cursor-pointer transition-colors group relative overflow-hidden" : "bg-white/[0.035] hover:bg-white/[0.065] border border-white/[0.07] rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between text-left cursor-pointer transition-[transform,color,background-color,border-color,opacity] active:scale-[0.98] group relative overflow-hidden"}
            >
              <div className="flex items-center justify-between w-full">
                <div className="flex items-center gap-1.5 text-[#8E8E93]">
                  <Target className={`w-3.5 h-3.5 ${isNothing ? "text-[#999999]" : "text-[#0A84FF]"}`} strokeWidth={isNothing ? 1.5 : 2} />
                  <span className={isNothing ? "nothing-bracket-label" : "text-[10px] font-extrabold uppercase tracking-wider"}>
                    {isNothing ? "[WEEKLY_GOAL]" : ((t("weekly_goal") !== "weekly_goal" && t("weekly_goal")) || "Obiettivo")}
                  </span>
                </div>
                <ChevronRight className="w-3.5 h-3.5 text-[#8E8E93] opacity-60 group-hover:translate-x-0.5 transition-transform" />
              </div>

              <div className="flex items-center gap-2.5 my-2 w-full">
                {/* SVG Mini Ring */}
                <div className="relative flex-shrink-0 w-10 h-10">
                  <svg className="w-full h-full -rotate-90" viewBox="0 0 56 56">
                    <circle cx="28" cy="28" r="22" fill="none" stroke="currentColor" strokeWidth={isNothing ? "4" : "6"} className={isNothing ? "text-[#222222]" : "text-white/10"} />
                    <circle
                      cx="28" cy="28" r="22" fill="none"
                      stroke={isNothing ? (goalProgress >= 1 ? "#D71921" : "#FFFFFF") : "#30D158"}
                      strokeWidth={isNothing ? "4" : "6"}
                      strokeLinecap={isNothing ? "butt" : "round"}
                      strokeDasharray={circumference}
                      strokeDashoffset={circumference * (1 - goalProgress)}
                      style={{ transition: "stroke-dashoffset 0.2s ease" }}
                      opacity={goalProgress === 0 ? 0.25 : 1}
                    />
                  </svg>
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span data-testid="weekly-goal-progress" className="text-[11px] font-black text-white tabular-nums">
                      {workoutsThisWeek}/{weeklyGoal}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-1 min-w-0 flex-1">
                  <span className="text-xs font-bold text-white truncate">
                    {goalProgress >= 1
                      ? (isNothing ? "[GOAL_MET]" : (t("goal_reached_badge") || "Raggiunto! 🎉"))
                      : (t("workouts_left") || "{count} rimanenti").replace("{count}", String(weeklyGoal - workoutsThisWeek))}
                  </span>
                  {isNothing ? (
                    <div className="nothing-led-bar h-2">
                      {Array.from({ length: Math.max(weeklyGoal, 1) }).map((_, i) => (
                        <div
                          key={i}
                          className={`nothing-led-seg ${
                            i < workoutsThisWeek
                              ? goalProgress >= 1 ? "is-red" : "is-filled"
                              : ""
                          }`}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="flex gap-1 mt-0.5">
                      {Array.from({ length: weeklyGoal }).map((_, i) => (
                        <div
                          key={i}
                          className={`w-2.5 sm:w-3 h-1 rounded-full transition-colors duration-300 ${
                            i < workoutsThisWeek
                              ? "bg-[#30D158] shadow-[0_0_6px_rgba(48,209,88,0.5)]"
                              : "bg-white/10"
                          }`}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <span className="text-[10px] text-[#8E8E93] font-medium opacity-75">
                {(t("percent_this_week") || "{percent}% questa settimana").replace("{percent}", String(Math.round(goalProgress * 100)))}
              </span>
            </motion.button>
          </div>
        </section>

        {/* ── Streak History Modal ─────────────────────────────────────────── */}
        <AppleBottomSheet
          isOpen={isStreakModalOpen}
          onClose={() => setIsStreakModalOpen(false)}
          title={(t("workout_history") !== "workout_history" && t("workout_history")) || (t("history") !== "history" && t("history")) || "Workout History"}
        >
          {(() => {
            const today = new Date();
            const calDays: { date: Date; hasWorkout: boolean; isToday: boolean }[] = [];
            for (let i = 34; i >= 0; i--) {
              const d = new Date(today);
              d.setDate(today.getDate() - i);
              const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
              calDays.push({ date: d, hasWorkout: workoutDateKeys.has(key), isToday: i === 0 });
            }
            const workoutsLast35 = calDays.filter((d) => d.hasWorkout).length;
            return (
              <div className="flex flex-col gap-5 pb-4">
                <div className="grid grid-cols-3 gap-3">
                  {[
                    { label: (t("total") !== "total" && t("total")) || "Total", value: workoutLogs.length, unit: workoutLogs.length === 1 ? ((t("workout_singular") !== "workout_singular" && t("workout_singular")) || "log") : ((t("workouts_plural") !== "workouts_plural" && t("workouts_plural")) || "logs") },
                    { label: (t("last_35_days") !== "last_35_days" && t("last_35_days")) || "Last 35 Days", value: workoutsLast35, unit: "sessions" },
                    { label: t("this_week") || "This Week", value: workoutsThisWeek, unit: "sessions" },
                  ].map((s) => (
                    <div key={s.label} className="apple-glass-card rounded-2xl p-3 text-center">
                      <p className="text-[10px] text-[#8E8E93] uppercase tracking-widest mb-1">{s.label}</p>
                      <p className="text-2xl font-black text-[#30D158] tabular-nums tracking-tight">{s.value}</p>
                      <p className="text-[9px] text-[#8E8E93]">{s.unit}</p>
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {["M","T","W","T","F","S","S"].map((d, i) => (
                    <div key={i} className="text-center text-[10px] text-[#8E8E93] font-bold">{d}</div>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {(() => {
                    const firstDay = calDays[0].date;
                    const startPad = (firstDay.getDay() + 6) % 7;
                    const cells: React.ReactElement[] = [];
                    for (let i = 0; i < startPad; i++) cells.push(<div key={`pad-${i}`} />);
                    calDays.forEach((day, idx) => {
                      cells.push(
                        <div
                          key={idx}
                          className={`aspect-square rounded-xl flex items-center justify-center text-[11px] font-bold transition-colors tabular-nums ${
                            day.isToday
                              ? "ring-2 ring-[#30D158] " + (day.hasWorkout ? "bg-[#30D158] text-black" : "bg-white/10 text-[#30D158]")
                              : day.hasWorkout
                                ? "bg-[#30D158] text-black shadow-[0_0_8px_rgba(48,209,88,0.4)]"
                                : "bg-white/5 text-[#8E8E93] opacity-50"
                          }`}
                        >
                          {day.date.getDate()}
                        </div>
                      );
                    });
                    return cells;
                  })()}
                </div>
                <p className="text-center text-[11px] text-[#8E8E93] mt-2 opacity-70">
                  {t("green_workout_legend") || "Green = workout day • Last 35 days shown"}
                </p>
              </div>
            );
          })()}
        </AppleBottomSheet>

        {/* ── Weekly Goal Modal ────────────────────────────────────────────── */}
        <AppleBottomSheet
          isOpen={isGoalModalOpen}
          onClose={() => setIsGoalModalOpen(false)}
          title={(t("weekly_goal") !== "weekly_goal" && t("weekly_goal")) || "Weekly Goal"}
        >
          {(() => {
            const pastWeeks: number[] = [];
            for (let w = 1; w <= 4; w++) {
              const wStart = new Date();
              wStart.setDate(wStart.getDate() - todayIndex - w * 7);
              wStart.setHours(0, 0, 0, 0);
              const wEnd = new Date(wStart);
              wEnd.setDate(wStart.getDate() + 7);
              const count = workoutLogs.filter((log) => {
                if (!log.date) return false;
                const d = getLogDate(log);
                return d >= wStart && d < wEnd;
              }).length;
              pastWeeks.push(count);
            }
            const avgWeekly = pastWeeks.length > 0
              ? (pastWeeks.reduce((a, b) => a + b, 0) / pastWeeks.length).toFixed(1)
              : "—";
            return (
              <div className="flex flex-col gap-4 pb-4">
                <div className="apple-glass-card rounded-2xl p-4">
                  <p className="text-[10px] text-[#8E8E93] uppercase tracking-widest mb-3">{t("this_week") || "This Week"}</p>
                  <div className="flex items-center gap-3">
                    <div className="relative w-16 h-16 flex-shrink-0">
                      <svg className="w-full h-full -rotate-90" viewBox="0 0 56 56">
                        <circle cx="28" cy="28" r="22" fill="none" stroke="currentColor" strokeWidth="5" className="text-white/10" />
                        <circle
                          cx="28" cy="28" r="22" fill="none"
                          stroke="#30D158" strokeWidth="5" strokeLinecap="round"
                          strokeDasharray={circumference}
                          strokeDashoffset={circumference * (1 - Math.min(workoutsThisWeek / editableGoal, 1))}
                          style={{ transition: "stroke-dashoffset 0.4s ease" }}
                          opacity={workoutsThisWeek === 0 ? 0.25 : 1}
                        />
                      </svg>
                      <div className="absolute inset-0 flex items-center justify-center">
                        <span className="text-[13px] font-black text-[#30D158] tabular-nums">{workoutsThisWeek}/{editableGoal}</span>
                      </div>
                    </div>
                    <div>
                      <p className="font-bold text-white text-base">
                        {workoutsThisWeek >= editableGoal
                          ? `${t("goal_reached_badge") || "Goal reached!"} 🎉`
                          : (t("workouts_left") || "{count} to go").replace("{count}", String(editableGoal - workoutsThisWeek))}
                      </p>
                      <p className="text-xs text-[#8E8E93] mt-0.5">
                        {(t("avg_last_4_weeks") || "Avg last 4 weeks: {count} sessions").replace("{count}", avgWeekly)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="apple-glass-card rounded-2xl p-4">
                  <p className="text-[10px] text-[#8E8E93] uppercase tracking-widest mb-3">{t("past_4_weeks") || "Past 4 Weeks"}</p>
                  <div className="flex items-end gap-2 h-16">
                    {[...pastWeeks].reverse().map((count, i) => {
                      const h = editableGoal > 0 ? Math.min((count / editableGoal) * 100, 100) : 0;
                      return (
                        <div key={i} className="flex-1 flex flex-col items-center gap-1">
                          <span className="text-[10px] text-[#8E8E93] tabular-nums">{count}</span>
                          <div className="w-full rounded-t-sm relative" style={{ height: "40px" }}>
                            <div
                              className="absolute bottom-0 w-full rounded-t bg-[#30D158]/70 transition-[height] duration-500"
                              style={{ height: `${Math.max(h, count > 0 ? 10 : 0)}%` }}
                            />
                            <div className="absolute bottom-0 w-full border-b-2 border-white/10" />
                          </div>
                          <span className="text-[9px] text-[#8E8E93]">-{4-i}w</span>
                        </div>
                      );
                    })}
                    <div className="flex-1 flex flex-col items-center gap-1">
                      <span className="text-[10px] text-[#30D158] font-bold tabular-nums">{workoutsThisWeek}</span>
                      <div className="w-full rounded-t-sm relative" style={{ height: "40px" }}>
                        <div
                          className="absolute bottom-0 w-full rounded-t bg-[#30D158] transition-[height] duration-500"
                          style={{ height: `${Math.min((workoutsThisWeek / editableGoal) * 100, 100)}%` }}
                        />
                        <div className="absolute bottom-0 w-full border-b-2 border-[#30D158]/40" />
                      </div>
                      <span className="text-[9px] text-[#30D158] font-bold">{t("now_label") || "Now"}</span>
                    </div>
                  </div>
                </div>

                <div className="apple-glass-card rounded-2xl p-4">
                  <p className="text-[10px] text-[#8E8E93] uppercase tracking-widest mb-3">{t("set_your_goal") || "Set Your Goal"}</p>
                  <div className="flex gap-2">
                    {[2, 3, 4, 5, 6].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => {
                          triggerHaptic("light");
                          setEditableGoal(n);
                          setWeeklyGoal(n);
                        }}
                        className={`flex-1 min-h-[44px] py-2.5 rounded-xl font-bold text-sm transition-colors cursor-pointer ${editableGoal === n ? "bg-[#30D158] text-black shadow-[0_0_12px_rgba(48,209,88,0.4)]" : "bg-white/8 text-[#8E8E93] hover:text-white hover:bg-white/15"}`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                  <p className="text-[10px] text-[#8E8E93] mt-2 text-center">{t("workouts_per_week") || "workouts per week"}</p>
                </div>
              </div>
            );
          })()}
        </AppleBottomSheet>



        {/* Summary Modal */}
        <AppleBottomSheet
          isOpen={isSummaryModalOpen && Boolean(focusedActivity)}
          onClose={() => {
            setIsSummaryModalOpen(false);
            setFocusedActivity(null);
          }}
          title={focusedActivity?.title || t("activity_summary") || "Activity Summary"}
          subtitle={
            focusedActivity
              ? `${days[selectedDayIndex]?.full || ""} • ${getWorkoutLogDurationMinutes(focusedActivity.duration)} min`
              : undefined
          }
        >
          {focusedActivity && (
            <div className="flex flex-col gap-5 pb-4">
              <div className="flex flex-col gap-4">
                {focusedActivity.exercises?.map((ex: any, exIdx: number) => (
                  <motion.div
                    key={exIdx}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.22, delay: Math.min(exIdx * 0.04, 0.24) }}
                    className="apple-glass-card rounded-2xl p-4 flex flex-col gap-3"
                  >
                    <div className="flex justify-between items-center">
                      <h4 className="font-bold text-white flex items-center gap-2 text-sm sm:text-base">
                        <CheckCircle2 className="w-4 h-4 text-[#30D158]" />
                        {t(ex.title) || ex.title}
                      </h4>
                      <span className="text-xs text-[#8E8E93] font-medium tabular-nums">
                        {ex.sets?.filter((s: any, idx: number) => s.completed && !(idx > 0 && s.technique === "dropset")).length || 0} sets
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {ex.sets?.filter((s: any) => s.completed).map((set: any, setIdx: number) => (
                        <div
                          key={setIdx}
                          className="bg-white/5 p-2 rounded-xl border border-white/8 text-center"
                        >
                          <p className="text-[10px] text-[#8E8E93] uppercase font-bold">
                            {set.technique === "dropset" ? "↳ DROP" : `${t("set")} ${setIdx + 1}`}
                          </p>
                          <p className="text-sm font-extrabold text-[#30D158] tabular-nums tracking-tight">
                            {set.weight}{" "}
                            <span className="text-[10px] font-normal text-[#8E8E93]">
                              {unit}
                            </span>
                          </p>
                          <p className="text-[10px] text-[#8E8E93] tabular-nums">
                            {set.reps} {isTimedExercise(ex) ? "secs" : (t("reps")?.toLowerCase() || "reps")}
                          </p>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                ))}
              </div>

              <div className="flex gap-3 pt-2">
                {onDeleteLog && focusedActivity.id && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("medium");
                      setPendingDeleteLogId(focusedActivity.id!);
                    }}
                    className="flex-1 min-h-[44px] py-3 bg-[#FF453A]/15 text-[#FF453A] border border-[#FF453A]/30 rounded-2xl font-bold text-sm hover:bg-[#FF453A]/25 transition-colors cursor-pointer"
                  >
                    {t("delete") || "Delete"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("light");
                    setIsSummaryModalOpen(false);
                    setFocusedActivity(null);
                  }}
                  className="flex-1 min-h-[44px] py-3 bg-white/10 text-white rounded-2xl font-bold text-sm hover:bg-white/15 transition-colors cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          )}
        </AppleBottomSheet>

        {/* Day One Welcome Hub when workoutLogs.length === 0 and user has NOT created their own routines */}
        {isWelcomeHubVisible && (
          <section className="bg-gradient-to-br from-[#16161a] via-[#141417] to-[#101013] border border-white/[0.09] rounded-3xl p-5 sm:p-7 shadow-[0_8px_30px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.08)] relative overflow-hidden flex flex-col gap-4">
            <div className="absolute top-0 right-0 w-72 h-72 bg-[radial-gradient(circle_at_100%_0%,rgba(48,209,88,0.14),transparent_70%)] pointer-events-none" />
            <div className="relative z-10 flex items-start justify-between gap-3">
              <div className="flex flex-col gap-1.5">
              <span className="w-fit text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#30D158] bg-[#30D158]/15 px-3 py-1 rounded-full border border-[#30D158]/30">
                LiftLab Starter
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                {userName ? `${welcomeBase}, ${userName}!` : (t("welcome_title") || "Benvenuto su LiftLab!")}
              </h2>
              <p className="text-xs sm:text-sm text-[#8E8E93] max-w-xl">
                  {t("welcome_subtitle") || "Pronto ad allenarti? Scegli come iniziare:"}
                </p>
              </div>
              <button
                type="button"
                onClick={handleDismissWelcome}
                className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 text-[#8E8E93] hover:text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                aria-label={t("dismiss") || "Nascondi"}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-2">
              {/* Option A: Scheduled or Default Starter Routine */}
              {nextRoutine ? (
                <div className="bg-white/5 hover:bg-white/8 border border-white/10 rounded-2xl p-4 flex flex-col justify-between gap-3 transition-colors group">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#30D158] bg-[#30D158]/10 px-2 py-0.5 rounded-full">
                        {(t("recommended") !== "recommended" && t("recommended")) || "Consigliata per oggi"}
                      </span>
                      <span className="text-xs text-[#8E8E93] flex items-center gap-1 font-medium">
                        <Clock className="w-3.5 h-3.5" /> {nextRoutine.duration} min
                      </span>
                    </div>
                    <h3 className="text-lg font-bold text-white group-hover:text-[#30D158] transition-colors">
                      {nextRoutine.name}
                    </h3>
                    <p className="text-xs text-[#8E8E93] mt-1 line-clamp-1">
                      {nextRoutine.exercises?.map((e) => t(e.title)).join(" • ")}
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      triggerHaptic("medium");
                      onStartLiveWorkout(nextRoutine.id);
                    }}
                    className="w-full bg-[#30D158] text-black font-extrabold text-sm py-3.5 rounded-2xl hover:brightness-105 active:scale-95 transition-[transform,color,background-color,border-color,opacity] shadow-[0_4px_14px_rgba(48,209,88,0.35)] flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-black" />
                    <span>{t("start_today_routine") || "Avvia Scheda di Oggi"}</span>
                  </button>
                </div>
              ) : null}

              {/* Option B: Freestyle Session */}
              <div className="bg-white/5 hover:bg-white/8 border border-white/10 rounded-2xl p-4 flex flex-col justify-between gap-3 transition-colors">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#0A84FF] bg-[#0A84FF]/10 px-2 py-0.5 rounded-full mb-2 inline-block">
                    {(t("freestyle") !== "freestyle" && t("freestyle")) || "Libero"}
                  </span>
                  <h3 className="text-lg font-bold text-white">
                    {t("freestyle_session") || "Inizia Allenamento Libero"}
                  </h3>
                  <p className="text-xs text-[#8E8E93] mt-1">
                    {t("freestyle_desc") || "Allenati senza scheda e aggiungi gli esercizi mentre ti alleni."}
                  </p>
                </div>
                <button
                  onClick={() => {
                    triggerHaptic("medium");
                    onStartLiveWorkout("empty");
                  }}
                  className="w-full bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-sm py-3.5 rounded-2xl active:scale-95 transition-[transform,color,background-color,border-color,opacity] flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{t("start_empty") || "Allenamento Libero"}</span>
                </button>
              </div>
            </div>

            <div className="relative z-10 pt-1 text-center sm:text-left">
              <button
                onClick={() => {
                  triggerHaptic("light");
                  navigateTo("workout");
                }}
                className="text-xs text-[#8E8E93] hover:text-[#30D158] transition-colors underline-offset-4 hover:underline cursor-pointer"
              >
                {t("or_browse_routines") || "Oppure sfoglia e crea nuove schede nella sezione Allenamento →"}
              </button>
            </div>
          </section>
        )}



        {/* Reorganized Apple Fitness+ Statistics Hub */}
        <section className="flex flex-col gap-4">
          <div className="flex justify-between items-center px-1">
            <div className="flex items-center gap-2">
              <BarChart2 className="w-4 h-4 text-[#30D158]" />
              <h2 className="text-xs font-bold uppercase tracking-widest text-[#8E8E93]">
                {t("quick_stats") || "Attività & Prestazioni"}
              </h2>
            </div>
            {workoutLogs.length > 0 && (
              <button
                onClick={() => {
                  triggerHaptic("light");
                  setIsCustomizeStatsOpen(true);
                }}
                className="text-xs font-semibold text-[#8E8E93] hover:text-white flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/6 hover:bg-white/10 border border-white/8 transition-colors active:scale-95 cursor-pointer"
              >
                <SettingsIcon className="w-3 h-3 text-[#30D158]" />
                <span>{t("customize") || "Personalizza"}</span>
              </button>
            )}
          </div>

          {workoutLogs.length === 0 ? (
            <section className="apple-glass-card rounded-3xl p-6 sm:p-7 flex flex-col sm:flex-row items-center gap-5 shadow-[0_4px_20px_rgba(0,0,0,0.3)]">
              <div className="w-14 h-14 rounded-2xl bg-[#30D158]/12 border border-[#30D158]/25 flex items-center justify-center shrink-0 text-[#30D158]">
                <LucideLineChart className="w-7 h-7" />
              </div>
              <div className="flex-1 text-center sm:text-left">
                <h3 className="text-base sm:text-lg font-bold text-white tracking-tight">
                  {t("progress_preview_title") || "I tuoi progressi appariranno qui"}
                </h3>
                <p className="text-xs sm:text-sm text-[#8E8E93] mt-1 max-w-xl">
                  {t("progress_preview_desc") || "Appena salvi il primo allenamento, qui vedrai volume, serie completate e record personali."}
                </p>
              </div>
              <button
                onClick={() => {
                  triggerHaptic("medium");
                  onStartLiveWorkout(nextRoutine?.id || "empty");
                }}
                className="bg-white/10 hover:bg-white/15 text-white text-xs font-bold px-4 py-3 rounded-xl border border-white/10 shrink-0 cursor-pointer active:scale-95 transition-[transform,color,background-color,border-color,opacity]"
              >
                {(t("start_first_workout_cta") !== "start_first_workout_cta" && t("start_first_workout_cta")) || "Inizia ora"}
              </button>
            </section>
          ) : dashboardStats.length > 0 ? (
            <>
              {/* Core Metric Pods Bento */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-3.5">
                {/* 1. Volume */}
                {dashboardStats.includes("volume") && (
                  <div
                    onClick={() => {
                      triggerHaptic("light");
                      navigateTo("progress");
                    }}
                    className="apple-glass-card p-4 rounded-2xl flex flex-col justify-between gap-3 cursor-pointer hover:border-white/20 active:scale-[0.98] transition-[transform,color,background-color,border-color,opacity] group"
                  >
                    <div className="flex justify-between items-center text-[#8E8E93]">
                      <div className="w-8 h-8 rounded-xl bg-[#30D158]/12 border border-[#30D158]/25 flex items-center justify-center text-[#30D158]">
                        <Dumbbell className="w-4 h-4" />
                      </div>
                      <ChevronRight className="w-3.5 h-3.5 text-[#8E8E93] group-hover:text-white transition-colors" />
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E93]">
                        {t("total_volume") || "Volume Totale"}
                      </p>
                      <p className="text-xl sm:text-2xl font-black text-white tabular-nums tracking-tight mt-0.5">
                        {totalVolumeStr} <span className="text-xs text-[#8E8E93] font-medium">{unit.toLowerCase()}</span>
                      </p>
                    </div>
                  </div>
                )}

                {/* 2. Sets This Week */}
                {dashboardStats.includes("total_sets_week") && (
                  <div
                    onClick={() => {
                      triggerHaptic("light");
                      navigateTo("progress");
                    }}
                    className="apple-glass-card p-4 rounded-2xl flex flex-col justify-between gap-3 cursor-pointer hover:border-white/20 active:scale-[0.98] transition-[transform,color,background-color,border-color,opacity] group"
                  >
                    <div className="flex justify-between items-center text-[#8E8E93]">
                      <div className="w-8 h-8 rounded-xl bg-[#30D158]/12 border border-[#30D158]/25 flex items-center justify-center text-[#30D158]">
                        <Layers className="w-4 h-4" />
                      </div>
                      <ChevronRight className="w-3.5 h-3.5 text-[#8E8E93] group-hover:text-white transition-colors" />
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E93]">
                        {t("sets_done") || "Serie Settimanali"}
                      </p>
                      <p className="text-xl sm:text-2xl font-black text-white tabular-nums tracking-tight mt-0.5">
                        {totalSetsThisWeek} <span className="text-xs text-[#8E8E93] font-medium">{t("this_week") || "settimana"}</span>
                      </p>
                    </div>
                  </div>
                )}

                {/* 3. Personal Records */}
                {dashboardStats.includes("prs") && (
                  <div
                    onClick={() => {
                      triggerHaptic("light");
                      setIsPRModalOpen(true);
                    }}
                    className="apple-glass-card p-4 rounded-2xl flex flex-col justify-between gap-3 cursor-pointer hover:border-white/20 active:scale-[0.98] transition-[transform,color,background-color,border-color,opacity] group"
                  >
                    <div className="flex justify-between items-center text-[#8E8E93]">
                      <div className={isNothing ? "w-8 h-8 rounded-lg bg-[#161616] border border-[#333333] flex items-center justify-center text-[#E8E8E8]" : "w-8 h-8 rounded-xl bg-[#FFD60A]/12 border border-[#FFD60A]/25 flex items-center justify-center text-[#FFD60A]"}>
                        <Trophy className="w-4 h-4" strokeWidth={isNothing ? 1.5 : 2} />
                      </div>
                      <ChevronRight className="w-3.5 h-3.5 text-[#8E8E93] group-hover:text-white transition-colors" />
                    </div>
                    <div>
                      <p className={isNothing ? "nothing-bracket-label" : "text-[10px] font-bold uppercase tracking-wider text-[#8E8E93]"}>
                        {isNothing ? "[PR_COUNT]" : (t("personal_records") || "Record Personali")}
                      </p>
                      <p className={`text-xl sm:text-2xl font-black tracking-tight mt-0.5 ${isNothing ? "hero-metric text-white" : "text-[#FFD60A] tabular-nums"}`}>
                        {totalPRs} <span className="text-xs text-[#8E8E93] font-medium">PR</span>
                      </p>
                    </div>
                  </div>
                )}

                {/* 4. Avg Duration */}
                {dashboardStats.includes("avg_duration") && (
                  <div
                    onClick={() => {
                      triggerHaptic("light");
                      navigateTo("progress");
                    }}
                    className="apple-glass-card p-4 rounded-2xl flex flex-col justify-between gap-3 cursor-pointer hover:border-white/20 active:scale-[0.98] transition-[transform,color,background-color,border-color,opacity] group"
                  >
                    <div className="flex justify-between items-center text-[#8E8E93]">
                      <div className="w-8 h-8 rounded-xl bg-[#0A84FF]/12 border border-[#0A84FF]/25 flex items-center justify-center text-[#0A84FF]">
                        <Clock className="w-4 h-4" />
                      </div>
                      <ChevronRight className="w-3.5 h-3.5 text-[#8E8E93] group-hover:text-white transition-colors" />
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E93]">
                        {t("avg_duration") || "Durata Media"}
                      </p>
                      <p className="text-xl sm:text-2xl font-black text-white tabular-nums tracking-tight mt-0.5">
                        {avgDurationMin} <span className="text-xs text-[#8E8E93] font-medium">min</span>
                      </p>
                    </div>
                  </div>
                )}

                {/* 5. Best Session Volume */}
                {dashboardStats.includes("best_volume") && (
                  <div
                    onClick={() => {
                      triggerHaptic("light");
                      navigateTo("progress");
                    }}
                    className="apple-glass-card p-4 rounded-2xl flex flex-col justify-between gap-3 cursor-pointer hover:border-white/20 active:scale-[0.98] transition-[transform,color,background-color,border-color,opacity] group"
                  >
                    <div className="flex justify-between items-center text-[#8E8E93]">
                      <div className="w-8 h-8 rounded-xl bg-[#30D158]/12 border border-[#30D158]/25 flex items-center justify-center text-[#30D158]">
                        <TrendingUp className="w-4 h-4" />
                      </div>
                      <ChevronRight className="w-3.5 h-3.5 text-[#8E8E93] group-hover:text-white transition-colors" />
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E93]">
                        {t("best_session") || "Miglior Sessione"}
                      </p>
                      <p className="text-xl sm:text-2xl font-black text-white tabular-nums tracking-tight mt-0.5">
                        {bestVolumeSession >= 1000 ? (bestVolumeSession / 1000).toFixed(1) + "k" : Math.round(bestVolumeSession)}{" "}
                        <span className="text-xs text-[#8E8E93] font-medium">{unit.toLowerCase()}</span>
                      </p>
                    </div>
                  </div>
                )}

                {/* 6. Body Weight */}
                {dashboardStats.includes("weight") && (
                  <div
                    onClick={() => {
                      triggerHaptic("light");
                      onUpdateWeight();
                    }}
                    className="apple-glass-card p-4 rounded-2xl flex flex-col justify-between gap-3 cursor-pointer hover:border-white/20 active:scale-[0.98] transition-[transform,color,background-color,border-color,opacity] group"
                  >
                    <div className="flex justify-between items-center text-[#8E8E93]">
                      <div className={isNothing ? "w-8 h-8 rounded-lg bg-[#161616] border border-[#333333] flex items-center justify-center text-[#E8E8E8]" : "w-8 h-8 rounded-xl bg-[#FF9F0A]/12 border border-[#FF9F0A]/25 flex items-center justify-center text-[#FF9F0A]"}>
                        <LucideLineChart className="w-4 h-4" strokeWidth={isNothing ? 1.5 : 2} />
                      </div>
                      <ChevronRight className="w-3.5 h-3.5 text-[#8E8E93] group-hover:text-white transition-colors" />
                    </div>
                    <div>
                      <p className={isNothing ? "nothing-bracket-label" : "text-[10px] font-bold uppercase tracking-wider text-[#8E8E93]"}>
                        {isNothing ? "[BODYWEIGHT]" : (t("body_weight") || "Peso Corporeo")}
                      </p>
                      <p className={`text-xl sm:text-2xl font-black tracking-tight mt-0.5 ${isNothing ? "hero-metric text-white" : "text-[#FF9F0A] tabular-nums"}`}>
                        {displayWeight} <span className="text-xs text-[#8E8E93] font-medium">{unit.toLowerCase()}</span>
                      </p>
                    </div>
                  </div>
                )}

                {/* 7. Workouts This Week */}
                {dashboardStats.includes("workouts_week") && (
                  <div
                    onClick={() => {
                      triggerHaptic("light");
                      navigateTo("progress");
                    }}
                    className="apple-glass-card p-4 rounded-2xl flex flex-col justify-between gap-3 cursor-pointer hover:border-white/20 active:scale-[0.98] transition-[transform,color,background-color,border-color,opacity] group"
                  >
                    <div className="flex justify-between items-center text-[#8E8E93]">
                      <div className="w-8 h-8 rounded-xl bg-[#30D158]/12 border border-[#30D158]/25 flex items-center justify-center text-[#30D158]">
                        <CheckCircle2 className="w-4 h-4" />
                      </div>
                      <ChevronRight className="w-3.5 h-3.5 text-[#8E8E93] group-hover:text-white transition-colors" />
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E93]">
                        {t("workouts") || "Allenamenti"}
                      </p>
                      <p className="text-xl sm:text-2xl font-black text-white tabular-nums tracking-tight mt-0.5">
                        {workoutsThisWeek} <span className="text-xs text-[#8E8E93] font-medium">{t("this_week") || "settimana"}</span>
                      </p>
                    </div>
                  </div>
                )}

                {/* 8. Total Time This Week */}
                {dashboardStats.includes("time_week") && (
                  <div
                    onClick={() => {
                      triggerHaptic("light");
                      navigateTo("progress");
                    }}
                    className="apple-glass-card p-4 rounded-2xl flex flex-col justify-between gap-3 cursor-pointer hover:border-white/20 active:scale-[0.98] transition-[transform,color,background-color,border-color,opacity] group"
                  >
                    <div className="flex justify-between items-center text-[#8E8E93]">
                      <div className="w-8 h-8 rounded-xl bg-[#30D158]/12 border border-[#30D158]/25 flex items-center justify-center text-[#30D158]">
                        <Clock className="w-4 h-4" />
                      </div>
                      <ChevronRight className="w-3.5 h-3.5 text-[#8E8E93] group-hover:text-white transition-colors" />
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#8E8E93]">
                        {t("duration") || "Tempo Allenamento"}
                      </p>
                      <p className="text-xl sm:text-2xl font-black text-white tabular-nums tracking-tight mt-0.5">
                        {Math.floor(durationThisWeek / 60)} <span className="text-xs text-[#8E8E93] font-medium">min</span>
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Interactive Trend Chart Card */}
              {(dashboardStats.includes("volume_chart") || dashboardStats.includes("weight_chart")) && (
                <div className="apple-glass-card rounded-3xl p-5 border border-white/8 relative overflow-hidden flex flex-col gap-4">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                    <div className="flex items-center gap-2">
                      <TrendingUp className={`w-4 h-4 ${isNothing ? "text-[#999999]" : "text-[#30D158]"}`} strokeWidth={isNothing ? 1.5 : 2} />
                      <h3 className={isNothing ? "nothing-bracket-label" : "text-xs font-bold uppercase tracking-wider text-white"}>
                        {isNothing
                          ? effectiveChartTab === "volume"
                            ? `[${t("volume_trend") || "VOLUME_TREND"}]`
                            : `[${t("weight_trend") || "WEIGHT_TREND"}]`
                          : effectiveChartTab === "volume"
                            ? (t("volume_trend") || "Andamento Volume")
                            : (t("weight_trend") || "Andamento Peso")}
                      </h3>
                    </div>
                    <div className={isNothing ? "flex items-center gap-1 bg-[#080808] border border-[#262626] rounded-lg p-0.5 text-xs" : "flex items-center gap-1 bg-black/40 border border-white/10 rounded-full p-1 text-xs"}>
                      {hasVolumeChart && (
                        <button
                          onClick={() => {
                            triggerHaptic("light");
                            setSelectedChartTab("volume");
                          }}
                          className={`px-3 py-1 font-bold transition-colors cursor-pointer ${
                            isNothing
                              ? `rounded-md font-space-mono uppercase text-[11px] tracking-[0.06em] ${
                                  effectiveChartTab === "volume" ? "bg-white text-black" : "text-[#999999] hover:text-white"
                                }`
                              : `rounded-full ${
                                  effectiveChartTab === "volume" ? "bg-[#30D158] text-black shadow-sm" : "text-[#8E8E93] hover:text-white"
                                }`
                          }`}
                        >
                          Volume
                        </button>
                      )}
                      {hasWeightChart && (
                        <button
                          onClick={() => {
                            triggerHaptic("light");
                            setSelectedChartTab("weight");
                          }}
                          className={`px-3 py-1 font-bold transition-colors cursor-pointer ${
                            isNothing
                              ? `rounded-md font-space-mono uppercase text-[11px] tracking-[0.06em] ${
                                  effectiveChartTab === "weight" ? "bg-white text-black" : "text-[#999999] hover:text-white"
                                }`
                              : `rounded-full ${
                                  effectiveChartTab === "weight" ? "bg-[#FF9F0A] text-black shadow-sm" : "text-[#8E8E93] hover:text-white"
                                }`
                          }`}
                        >
                          Peso
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="h-32 sm:h-36 w-full text-[10px] relative z-10 min-w-0 min-h-0">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                      {effectiveChartTab === "volume" ? (
                        <BarChart data={volumeChartData} margin={{ top: 5, right: 0, left: 0, bottom: 0 }}>
                          {isNothing && <CartesianGrid vertical={false} stroke="#222222" />}
                          <Bar
                            dataKey="volume"
                            fill={isNothing ? "#FFFFFF" : "#30D158"}
                            radius={isNothing ? [0, 0, 0, 0] : [4, 4, 0, 0]}
                            isAnimationActive={false}
                          />
                        </BarChart>
                      ) : (
                        <AreaChart data={weightChartData} margin={{ top: 5, right: 0, left: 0, bottom: 0 }}>
                          {isNothing && <CartesianGrid vertical={false} stroke="#222222" />}
                          {!isNothing && (
                            <defs>
                              <linearGradient id="dbWeightGradApple" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#FF9F0A" stopOpacity={0.4} />
                                <stop offset="95%" stopColor="#FF9F0A" stopOpacity={0} />
                              </linearGradient>
                            </defs>
                          )}
                          <Area
                            type="monotone"
                            dataKey="weight"
                            stroke={isNothing ? "#D71921" : "#FF9F0A"}
                            strokeWidth={isNothing ? 2 : 2.5}
                            fill={isNothing ? "none" : "url(#dbWeightGradApple)"}
                            isAnimationActive={false}
                          />
                        </AreaChart>
                      )}
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="apple-glass-card rounded-2xl p-6 flex flex-col items-center justify-center gap-2 text-center">
              <p className="text-xs text-[#8E8E93]">
                {t("no_stats_selected") || "No metrics selected for dashboard."}
              </p>
              <button
                onClick={() => setIsCustomizeStatsOpen(true)}
                className="text-xs font-bold text-[#30D158] hover:underline cursor-pointer"
              >
                {t("customize_stats") || "Customize Stats"}
              </button>
            </div>
          )}
        </section>

        {/* PR Modal */}
        <AnimatePresence>
          {isPRModalOpen && (
            <PRListModal
              exercises={exercisesWithPRs}
              unit={unit}
              onClose={() => setIsPRModalOpen(false)}
              t={t}
            />
          )}
        </AnimatePresence>

        {/* Customize Stats Sheet */}
        <AppleBottomSheet
          isOpen={isCustomizeStatsOpen}
          onClose={() => setIsCustomizeStatsOpen(false)}
          title={t("customize_stats") || "Customize Stats"}
          subtitle={t("customize_stats_subtitle") || "Select the quick stats you want to display on your dashboard."}
        >
          <div className="flex flex-col gap-2.5 pb-4">
            {[
              {
                id: "avg_duration",
                label: t("stat_avg_duration") || "Avg Workout Duration",
                icon: <Clock className="w-5 h-5" />,
              },
              {
                id: "total_sets_week",
                label: t("stat_total_sets_week") || "Sets Done This Week",
                icon: <Layers className="w-5 h-5" />,
              },
              {
                id: "best_volume",
                label: t("stat_best_volume") || "Best Session Volume",
                icon: <TrendingUp className="w-5 h-5" />,
              },
              {
                id: "weight",
                label: t("stat_weight") || "Body Weight",
                icon: <LucideLineChart className="w-5 h-5" />,
              },
              {
                id: "volume",
                label: t("stat_volume") || "Total Volume (All Time)",
                icon: <Dumbbell className="w-5 h-5" />,
              },
              {
                id: "prs",
                label: t("stat_prs") || "Personal Records",
                icon: <Trophy className="w-5 h-5" />,
              },
              {
                id: "workouts_week",
                label: t("stat_workouts_week") || "Workouts This Week",
                icon: <CheckCircle2 className="w-5 h-5" />,
              },
              {
                id: "time_week",
                label: t("stat_time_week") || "Total Time This Week",
                icon: <Clock className="w-5 h-5" />,
              },
              {
                id: "weight_chart",
                label: t("stat_weight_chart") || "Body Weight Trend Chart",
                icon: <TrendingUp className="w-5 h-5" />,
              },
              {
                id: "volume_chart",
                label: t("stat_volume_chart") || "Volume Trend Chart",
                icon: <BarChart2 className="w-5 h-5" />,
              },
            ].map((stat) => {
              const isActive = dashboardStats.includes(stat.id);
              return (
                <label
                  key={stat.id}
                  className={`flex items-center justify-between p-3.5 min-h-[52px] rounded-2xl border cursor-pointer transition-[transform,color,background-color,border-color,opacity] active:scale-[0.99] ${
                    isActive
                      ? "apple-glass-card border-[#30D158]/40 text-white"
                      : "bg-white/5 border-white/8 text-[#8E8E93] hover:bg-white/10"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className={isActive ? "text-[#30D158]" : "text-[#8E8E93]"}>
                      {stat.icon}
                    </div>
                    <span className="font-semibold text-sm tracking-wide">
                      {stat.label}
                    </span>
                  </div>
                  {/* Switch */}
                  <div
                    className={`nothing-switch-track w-12 h-7 rounded-full relative flex items-center shrink-0 transition-colors p-0.5 ${
                      isActive ? "bg-[#30D158] active" : "bg-white/20"
                    }`}
                  >
                    <div
                      className={`nothing-switch-thumb w-6 h-6 rounded-full bg-white shadow-md transition-transform duration-200 ${
                        isActive ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </div>
                  <input
                    type="checkbox"
                    className="hidden"
                    checked={isActive}
                    onChange={() => {
                      triggerHaptic("light");
                      if (isActive) {
                        setDashboardStats(
                          dashboardStats.filter((id) => id !== stat.id),
                        );
                      } else {
                        setDashboardStats([...dashboardStats, stat.id]);
                      }
                    }}
                  />
                </label>
              );
            })}
          </div>
        </AppleBottomSheet>



        <AnimatePresence>
          {pendingDeleteLogId && onDeleteLog && (
            <ConfirmModal
              title={language === "it" ? "Eliminare l'allenamento?" : language === "es" ? "¿Eliminar entrenamiento?" : "Delete workout log?"}
              message={language === "it" ? "La sessione verrà rimossa dallo storico e dai calcoli dei progressi." : "This removes the session from your history and progress calculations."}
              confirmLabel={language === "it" ? "Elimina Sessione" : language === "es" ? "Eliminar Sesión" : "Delete Workout"}
              cancelLabel={t("cancel") || "Cancel"}
              destructive
              onConfirm={() => {
                onDeleteLog(pendingDeleteLogId);
                setPendingDeleteLogId(null);
                setIsSummaryModalOpen(false);
                setFocusedActivity(null);
              }}
              onCancel={() => setPendingDeleteLogId(null)}
            />
          )}
        </AnimatePresence>
      </main>
    );
  }
);
