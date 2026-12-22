import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  Check,
  CheckSquare,
  Share2,
  Dumbbell,
  Plus,
  Upload,
  Link as LinkIcon,
  ClipboardList,
  Star,
  MoreVertical,
  Copy,
  Trash2,
  Clock,
  Search,
  X,
  Sparkles,
  Play,
  Pencil,
  ChevronRight,
  ArrowUpDown,
  ChevronDown,
  Calendar,
} from "lucide-react";
import { TabHero } from "./common/TabHero";
import { ConfirmModal } from "./common/ConfirmModal";
import { AppleBottomSheet } from "./common/AppleBottomSheet";

const ShareRoutineModal = React.lazy(() => import("./common/ShareRoutineModal").then(m => ({ default: m.ShareRoutineModal })));
import { shareRoutinesNative } from "../lib/routineSharing";
import { showToast } from "../lib/toast";
import { getExerciseSearchScore } from "../lib/searchUtils";
import { getLogDate } from "../lib/workoutUtils";
import type { RoutineData } from "../types/workout";
import { motion, AnimatePresence } from "motion/react";
import { triggerHaptic } from "../lib/haptics";
import {
  PRESS_TAP,
  CURTAIN_TRANSITION,
  getCurtainVariants,
  getCurtainDragElastic,
  shouldDismissCurtain,
} from "../lib/motion";
import { useLiftMotion } from "../lib/useLiftMotion";
import { useIsNothingTheme } from "../lib/theme";
import { useModalDismiss } from "../lib/modalStack";

function formatRelativeDays(timestamp: number, t: (k: string) => string): string {
  const now = Date.now();
  const diffDays = Math.floor((now - timestamp) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return t("done_today") || "Svolta oggi";
  if (diffDays === 1) return t("done_yesterday") || "Svolta ieri";
  if (diffDays < 7) return `${diffDays} ${t("days_ago") || "giorni fa"}`;
  const diffWeeks = Math.floor(diffDays / 7);
  if (diffWeeks === 1) return t("done_one_week_ago") || "1 sett. fa";
  return `${diffWeeks} ${t("weeks_ago") || "sett. fa"}`;
}

type RoutineSortOption = "today" | "recent" | "favorites" | "alpha" | "duration";

export const Workout = React.memo(function Workout({
  t,
  unit,
  routines,
  onDuplicateRoutine,
  onDeleteRoutine,
  navigateTo,
  onSelectRoutine,
  onStartLiveWorkout,
  onToggleFavoriteRoutine,
  onCreate,
  onImportRoutine,
  activeRoutineId,
  onShareRoutine,
  onOpenImportCode,
  onLoadStarterRoutines,
  workoutLogs = [],
  isActive = true,
}: {
  workoutLogs?: any[];
  t: any;
  unit: string;
  routines: RoutineData[];
  onDuplicateRoutine: (routine: RoutineData) => void;
  onDeleteRoutine: (id: string) => void;
  navigateTo: (tab: string) => void;
  onSelectRoutine: (id: string) => void;
  onStartLiveWorkout: (id: string) => void;
  onToggleFavoriteRoutine: (id: string) => void;
  onCreate: () => void;
  onImportRoutine: (file: File) => Promise<void> | void;
  activeRoutineId?: string | null;
  onShareRoutine: (routine: RoutineData) => void;
  onOpenImportCode: () => void;
  onLoadStarterRoutines?: () => void;
  isActive?: boolean;
}) {
  const { reduce, pressTransition, reducedFade } = useLiftMotion();
  const isNothing = useIsNothingTheme();
    const [sortBy, setSortBy] = useState<RoutineSortOption>(() => {
    try {
      return (localStorage.getItem("liftlab_routines_sort") as RoutineSortOption) || "today";
    } catch {
      return "today";
    }
  });

  const handleSortChange = (newSort: RoutineSortOption) => {
    triggerHaptic("selection");
    setSortBy(newSort);
    try {
      localStorage.setItem("liftlab_routines_sort", newSort);
    } catch {}
  };

  const lastDoneMap = useMemo(() => {
    const map = new Map<string, number>();
    (workoutLogs || []).forEach((log) => {
      if (!log || !log.date) return;
      const time = getLogDate(log).getTime();
      if (log.routineId) {
        const existing = map.get(log.routineId) || 0;
        if (time > existing) map.set(log.routineId, time);
      }
      if (log.routineName) {
        const key = log.routineName.trim().toLowerCase();
        const existing = map.get(key) || 0;
        if (time > existing) map.set(key, time);
      }
      if (log.name) {
        const key = log.name.trim().toLowerCase();
        const existing = map.get(key) || 0;
        if (time > existing) map.set(key, time);
      }
    });
    return map;
  }, [workoutLogs]);
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  const [routineToDelete, setRoutineToDelete] = useState<string | null>(null);

  useModalDismiss(isActive && Boolean(activeMenuId), () => setActiveMenuId(null));

  // Multi-selection mode states
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedRoutineIds, setSelectedRoutineIds] = useState<Set<string>>(new Set());
  const [sharingRoutinesList, setSharingRoutinesList] = useState<RoutineData[] | null>(null);
  const [isBulkDeleteConfirmOpen, setIsBulkDeleteConfirmOpen] = useState(false);
  const [isSharing, setIsSharing] = useState(false);

  // Long-press detection refs
  const longPressTimerRef = useRef<NodeJS.Timeout | null>(null);
  const touchStartPosRef = useRef<{ x: number; y: number } | null>(null);
  const longPressTriggeredRef = useRef(false);

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current) {
        clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
    };
  }, []);

  const toggleRoutineSelection = (id: string) => {
    triggerHaptic("selection");
    setSelectedRoutineIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      if (next.size === 0) {
        setIsSelectionMode(false);
      }
      return next;
    });
  };

  const handleSelectAll = () => {
    triggerHaptic("light");
    if (selectedRoutineIds.size === filteredRoutines.length) {
      setSelectedRoutineIds(new Set());
    } else {
      setSelectedRoutineIds(new Set(filteredRoutines.map((r) => r.id)));
    }
  };

  const handleShareSelected = async () => {
    if (isSharing) return;
    const selected = routines.filter((r) => selectedRoutineIds.has(r.id));
    if (selected.length === 0) return;
    setIsSharing(true);
    try {
      const { success, fallbackNeeded } = await shareRoutinesNative(selected, t);
      if (success) {
        setIsSelectionMode(false);
        setSelectedRoutineIds(new Set());
      } else if (fallbackNeeded) {
        setIsSelectionMode(false);
        setSelectedRoutineIds(new Set());
        setSharingRoutinesList(selected);
      }
    } catch (err) {
      console.error("Error sharing routines:", err);
      showToast(t("share_failed") || "Condivisione non riuscita. Riprova.", "error");
      setSharingRoutinesList(selected);
    } finally {
      setIsSharing(false);
    }
  };

  const handleConfirmBulkDelete = () => {
    triggerHaptic("warning");
    selectedRoutineIds.forEach((id) => onDeleteRoutine(id));
    setIsBulkDeleteConfirmOpen(false);
    setIsSelectionMode(false);
    setSelectedRoutineIds(new Set());
  };

  const handleTouchStart = (routineId: string, e: React.TouchEvent) => {
    if (isSelectionMode) return;
    const touch = e.touches[0];
    touchStartPosRef.current = { x: touch.clientX, y: touch.clientY };
    longPressTriggeredRef.current = false;
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = setTimeout(() => {
      longPressTriggeredRef.current = true;
      triggerHaptic("medium");
      setActiveMenuId(null);
      setIsSelectionMode(true);
      setSelectedRoutineIds(new Set([routineId]));
    }, 450);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!touchStartPosRef.current || !longPressTimerRef.current) return;
    const touch = e.touches[0];
    const dx = Math.abs(touch.clientX - touchStartPosRef.current.x);
    const dy = Math.abs(touch.clientY - touchStartPosRef.current.y);
    if (dx > 10 || dy > 10) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleTouchEnd = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleContextMenu = (routineId: string, e: React.MouseEvent) => {
    e.preventDefault();
    if (!isSelectionMode) {
      triggerHaptic("medium");
      setActiveMenuId(null);
      setIsSelectionMode(true);
      setSelectedRoutineIds(new Set([routineId]));
    }
  };
  const [isImportMenuOpen, setIsImportMenuOpen] = useState(false);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isActive) return;
    const handleBack = (event: Event) => {
      if (!isActive || event.defaultPrevented) return;
      if (sharingRoutinesList) {
        event.preventDefault();
        setSharingRoutinesList(null);
        return;
      }
      if (isBulkDeleteConfirmOpen) {
        event.preventDefault();
        setIsBulkDeleteConfirmOpen(false);
        return;
      }
      if (isSelectionMode) {
        event.preventDefault();
        setIsSelectionMode(false);
        setSelectedRoutineIds(new Set());
        return;
      }
      if (routineToDelete) {
        event.preventDefault();
        setRoutineToDelete(null);
        return;
      }
      if (activeMenuId) {
        event.preventDefault();
        setActiveMenuId(null);
      }
    };
    window.addEventListener("liftlab:back", handleBack);
    return () => window.removeEventListener("liftlab:back", handleBack);
  }, [isActive, activeMenuId, routineToDelete, sharingRoutinesList, isBulkDeleteConfirmOpen, isSelectionMode]);

  const duplicateRoutine = (routine: RoutineData) => {
    onDuplicateRoutine(routine);
    setActiveMenuId(null);
  };

  const deleteRoutine = (id: string) => {
    setRoutineToDelete(id);
    setActiveMenuId(null);
  };

  const scheduleLabels = ["mo", "tu", "we", "th", "fr", "sa", "su"];
  const todayIndex = (new Date().getDay() + 6) % 7;
  const routinesToday = routines.filter((routine) => routine.scheduledDay != null && Number(routine.scheduledDay) === todayIndex).length;

  const sortedRoutines = useMemo(() => {
    return [...routines].sort((a, b) => {
      const aToday = a.scheduledDay != null && Number(a.scheduledDay) === todayIndex ? 1 : 0;
      const bToday = b.scheduledDay != null && Number(b.scheduledDay) === todayIndex ? 1 : 0;

      if (sortBy === "today") {
        if (aToday !== bToday) return bToday - aToday;
        if (Boolean(b.favorite) !== Boolean(a.favorite)) return Number(!!b.favorite) - Number(!!a.favorite);
        return (a.name || "").localeCompare(b.name || "");
      }

      if (sortBy === "recent") {
        const aTime = lastDoneMap.get(a.id) || lastDoneMap.get((a.name || "").trim().toLowerCase()) || 0;
        const bTime = lastDoneMap.get(b.id) || lastDoneMap.get((b.name || "").trim().toLowerCase()) || 0;
        if (aTime !== bTime) return bTime - aTime;
        if (aToday !== bToday) return bToday - aToday;
        return (a.name || "").localeCompare(b.name || "");
      }

      if (sortBy === "favorites") {
        if (Boolean(b.favorite) !== Boolean(a.favorite)) return Number(!!b.favorite) - Number(!!a.favorite);
        if (aToday !== bToday) return bToday - aToday;
        return (a.name || "").localeCompare(b.name || "");
      }

      if (sortBy === "alpha") {
        return (a.name || "").localeCompare(b.name || "");
      }

      if (sortBy === "duration") {
        return (Number(a.duration) || 0) - (Number(b.duration) || 0);
      }

      return 0;
    });
  }, [routines, todayIndex, sortBy, lastDoneMap]);

  const filteredRoutines = sortedRoutines;

  return (
    <main className="max-w-[1280px] mx-auto px-margin-mobile md:px-margin-desktop py-stack-lg pb-6 flex flex-col gap-stack-lg w-full">
      <TabHero

        title={t("workout")}
        subtitle={routines.length > 0 ? t("select_program") : (t("no_routines_subtitle") || "Crea la tua prima scheda per iniziare ad allenarti.")}
        icon={<Dumbbell className="w-7 h-7" />}
        onOpenSettings={() => navigateTo("settings")}
        metric={
          <span
            className={
              isNothing
                ? "hidden sm:inline-flex text-[13px] font-space-mono font-bold uppercase tracking-wider text-[var(--accent-text)] bg-[#D71921]/12 border border-[#D71921]/30 rounded px-4 py-2 tabular-nums"
                : "hidden sm:inline-flex text-[13px] font-bold uppercase tracking-wider text-[var(--accent-text)] bg-[#30D158]/12 border border-[#30D158]/25 rounded-full px-4 py-2 tabular-nums"
            }
          >
            {routinesToday > 0 ? `${routinesToday} ${t("today")?.toLowerCase() || "oggi"}` : `${routines.length} ${t("routines")?.toLowerCase() || "schede"}`}
          </span>
        }
        action={
          <div className="flex items-center gap-2 w-full justify-end relative flex-nowrap overflow-x-hidden">
            <motion.button
              type="button"
              data-testid="start-freestyle-workout-btn"
              whileTap={reduce ? undefined : PRESS_TAP}
              onClick={() => {
                triggerHaptic("medium");
                onStartLiveWorkout("empty");
              }}
              className={
                isNothing
                  ? "bg-[#D71921] text-white font-space-mono uppercase tracking-[0.05em] text-[11px] sm:text-[13px] font-bold min-h-[44px] px-4 rounded-full hover:opacity-90 transition-opacity duration-150 ease-out flex items-center justify-center gap-2 cursor-pointer shrink min-w-0 btn-caps touch-manipulation"
                  : "bg-[#30D158] text-black text-[11px] sm:text-[13px] font-bold min-h-[44px] px-4 rounded-full hover:opacity-95 transition-[color,background-color,border-color,opacity] duration-150 ease-out flex items-center justify-center gap-2 cursor-pointer shrink min-w-0 btn-caps touch-manipulation"
              }
            >
              <Plus className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} />
              <span className="truncate whitespace-nowrap">{t("start_empty") || "Allenamento Libero"}</span>
            </motion.button>
            <motion.button
              type="button"
              data-testid="create-routine-btn"
              whileTap={reduce ? undefined : PRESS_TAP}
              onClick={() => {
                triggerHaptic("light");
                onCreate();
              }}
              className={
                isNothing
                  ? "bg-[#111111] text-[#E8E8E8] border border-[#333333] hover:border-[#666666] font-space-mono uppercase tracking-[0.05em] text-[11px] sm:text-[13px] font-bold min-h-[44px] px-4 rounded-full transition-colors duration-150 ease-out flex items-center justify-center gap-2 cursor-pointer shrink min-w-0 btn-caps touch-manipulation"
                  : "bg-white/8 text-white border border-white/10 text-[11px] sm:text-[13px] font-semibold min-h-[44px] px-4 rounded-full hover:bg-white/12 transition-[color,background-color,border-color,opacity] duration-150 ease-out flex items-center justify-center gap-2 cursor-pointer shrink min-w-0 btn-caps touch-manipulation"
              }
            >
              <Plus className={`w-3.5 h-3.5 shrink-0 ${isNothing ? "text-[var(--accent-text)]" : "text-[var(--text-muted)]"}`} strokeWidth={2} />
              <span className="truncate whitespace-nowrap">{t("create_new") || "Nuova Scheda"}</span>
            </motion.button>
            <motion.button
              type="button"
              whileTap={reduce ? undefined : PRESS_TAP}
              onClick={() => {
                triggerHaptic("light");
                setIsImportMenuOpen(true);
              }}
              aria-expanded={isImportMenuOpen}
              aria-haspopup="dialog"
              className={
                isNothing
                  ? "min-w-[44px] min-h-[44px] w-11 h-11 rounded-full bg-[#111111] hover:border-[#666666] border border-[#333333] text-[var(--text-muted)] hover:text-[#E8E8E8] transition-[color,border-color] duration-150 ease-out flex items-center justify-center cursor-pointer shrink-0"
                  : "min-w-[44px] min-h-[44px] w-11 h-11 rounded-full bg-white/6 hover:bg-white/10 border border-white/10 text-[var(--text-muted)] hover:text-white transition-[color,background-color] duration-150 ease-out flex items-center justify-center cursor-pointer shrink-0"
              }
              title={t("upload_routine_file") || "Import"}
              aria-label={t("upload_routine_file") || "Import"}
            >
              <Upload className="w-4 h-4" strokeWidth={2} />
            </motion.button>
            <input
              ref={importInputRef}
              type="file"
              accept=".json,application/json"
              multiple
              className="hidden"
              onChange={async (event) => {
                const files = event.currentTarget.files;
                if (files && files.length > 0) {
                  for (let i = 0; i < files.length; i++) {
                    await onImportRoutine(files[i]);
                  }
                }
                event.currentTarget.value = "";
              }}
            />
          </div>
        }
      />

      {/* Sort Selector Dropdown (Tendina) */}
      {routines.length > 1 && (
        <div className="flex justify-end w-full">
          <div className="relative group shrink-0">
            <div
              className={
                isNothing
                  ? "flex items-center justify-between gap-2 min-h-[44px] px-4 py-2 bg-[#111111] border border-[#262626] rounded-xl text-[13px] font-space-mono font-bold text-[#E8E8E8] pointer-events-none group-focus-within:border-[#D71921] transition-colors"
                  : "flex items-center justify-between gap-2 min-h-[44px] px-4 py-2 bg-[var(--surface-card)] border border-white/10 rounded-2xl text-[13px] font-bold text-[var(--text-primary)] shadow-sm pointer-events-none group-focus-within:border-[#30D158] transition-colors"
              }
            >
              <div className="flex items-center gap-2">
                <ArrowUpDown className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                <span className="truncate max-w-[160px] sm:max-w-none">
                  {sortBy === "today"
                    ? (t("sort_today") || "In programma oggi")
                    : sortBy === "recent"
                    ? (t("sort_recent") || "Più recenti svolte")
                    : sortBy === "favorites"
                    ? (t("sort_favorites") || "Preferite prima")
                    : sortBy === "alpha"
                    ? (t("sort_alpha") || "Alfabetico (A - Z)")
                    : (t("sort_duration") || "Durata stimata")}
                </span>
              </div>
              <ChevronDown className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
            </div>
            <select
              value={sortBy}
              onChange={(e) => handleSortChange(e.target.value as RoutineSortOption)}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer text-base bg-transparent z-10"
              aria-label={t("sort_routines") || "Ordina schede"}
            >
              <option value="today" className="bg-[#1C1C1E] text-white py-1">
                📅 {t("sort_today") || "In programma oggi"}
              </option>
              <option value="recent" className="bg-[#1C1C1E] text-white py-1">
                ⏱ {t("sort_recent") || "Più recenti svolte"}
              </option>
              <option value="favorites" className="bg-[#1C1C1E] text-white py-1">
                ⭐ {t("sort_favorites") || "Preferite prima"}
              </option>
              <option value="alpha" className="bg-[#1C1C1E] text-white py-1">
                🔤 {t("sort_alpha") || "Alfabetico (A - Z)"}
              </option>
              <option value="duration" className="bg-[#1C1C1E] text-white py-1">
                ⏳ {t("sort_duration") || "Durata stimata"}
              </option>
            </select>
          </div>
        </div>
      )}

      {/* Routine library */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 lg:gap-6 overflow-visible">
        {routines.length === 0 ? (
          <div
            data-testid="workout-empty-state"
            className={
              isNothing
                ? "md:col-span-3 flex flex-col items-center justify-center gap-6 py-12 px-6 border border-[#262626] rounded-2xl bg-[#111111]"
                : "md:col-span-3 flex flex-col items-center justify-center gap-6 py-12 px-6 apple-glass-card rounded-3xl"
            }
          >
            <div
              className={
                isNothing
                  ? "w-16 h-16 bg-[#161616] border border-[#333333] rounded-2xl flex items-center justify-center text-[var(--accent-text)]"
                  : "w-16 h-16 bg-[#30D158]/12 border border-[#30D158]/25 rounded-2xl flex items-center justify-center text-[var(--accent-text)]"
              }
            >
              <ClipboardList className="w-8 h-8" />
            </div>
            <div className="text-center max-w-sm px-4 flex flex-col items-center gap-2">
              <h3 className="text-2xl font-bold text-[var(--text-primary)] tracking-tight text-balance">
                {t("no_routines_title") || "No Routines Found"}
              </h3>
              <p className="text-base text-[var(--text-muted)] text-pretty">
                {t("no_routines_subtitle") || "Start right away with a freestyle workout or create your first routine."}
              </p>
              <div className="flex flex-col sm:flex-row gap-2 justify-center pt-4 w-full sm:w-auto">
                <motion.button
                  type="button"
                  whileTap={reduce ? undefined : PRESS_TAP}
                  onClick={() => {
                    triggerHaptic("medium");
                    onStartLiveWorkout("empty");
                  }}
                  className={
                    isNothing
                      ? "bg-[#D71921] text-white font-space-mono uppercase tracking-[0.06em] font-bold min-h-[44px] px-6 py-2 rounded-full hover:opacity-90 transition-opacity duration-150 ease-out text-[13px] flex items-center justify-center gap-2 cursor-pointer btn-caps"
                      : "bg-[#30D158] text-black font-extrabold min-h-[44px] px-6 py-2 rounded-full hover:opacity-90 transition-opacity duration-150 ease-out text-[13px] tracking-tight flex items-center justify-center gap-2 cursor-pointer btn-caps"
                  }
                >
                  <Plus className="w-4 h-4 shrink-0" strokeWidth={2.5} />
                  <span>{t("start_empty") || "Inizia Allenamento Libero"}</span>
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={reduce ? undefined : PRESS_TAP}
                  onClick={() => {
                    triggerHaptic("light");
                    onCreate();
                  }}
                  className={
                    isNothing
                      ? "bg-[#161616] text-[#E8E8E8] border border-[#333333] hover:border-[#666666] font-space-mono uppercase tracking-[0.06em] font-bold min-h-[44px] px-6 py-2 rounded-full transition-colors duration-150 ease-out text-[13px] cursor-pointer flex items-center justify-center btn-caps"
                      : "bg-white/8 text-white border border-white/10 font-bold min-h-[44px] px-6 py-2 rounded-full hover:bg-white/12 transition-colors duration-150 ease-out text-[13px] tracking-tight cursor-pointer flex items-center justify-center"
                  }
                >
                  {t("create_new") || "Crea Nuova Scheda"}
                </motion.button>
                {onLoadStarterRoutines && (
                  <motion.button
                    type="button"
                    whileTap={reduce ? undefined : PRESS_TAP}
                    onClick={() => {
                      triggerHaptic("medium");
                      onLoadStarterRoutines();
                    }}
                    className={
                      isNothing
                        ? "bg-[#161616] text-[#E8E8E8] border border-[#333333] hover:border-[#666666] font-space-mono uppercase tracking-[0.06em] font-bold min-h-[44px] px-6 py-2 rounded-full transition-colors duration-150 ease-out text-[13px] cursor-pointer flex items-center justify-center gap-2 btn-caps"
                        : "bg-white/10 text-white border border-white/15 font-bold min-h-[44px] px-6 py-2 rounded-full hover:bg-white/16 transition-colors duration-150 ease-out text-[13px] tracking-tight cursor-pointer flex items-center justify-center gap-2"
                    }
                  >
                    <Sparkles className="w-4 h-4 text-[var(--accent-text)]" />
                    <span>{t("restore_starter_routines") || "Carica Schede Starter"}</span>
                  </motion.button>
                )}
              </div>
            </div>
          </div>
        ) : (
          filteredRoutines.map((routine) => {
            const isMenuActive = activeMenuId === routine.id;
            const isToday = routine.scheduledDay != null && Number(routine.scheduledDay) === todayIndex;
            const lastDoneTime = lastDoneMap.get(routine.id) || lastDoneMap.get((routine.name || "").trim().toLowerCase()) || 0;
            const isSelected = selectedRoutineIds.has(routine.id);

            return (
              <article
                key={routine.id}
                role={isSelectionMode ? "button" : undefined}
                tabIndex={isSelectionMode ? 0 : undefined}
                aria-pressed={isSelectionMode ? isSelected : undefined}
                onKeyDown={(e) => {
                  if (!isSelectionMode) return;
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    toggleRoutineSelection(routine.id);
                  }
                }}
                onTouchStart={(e) => handleTouchStart(routine.id, e)}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleTouchEnd}
                onContextMenu={(e) => handleContextMenu(routine.id, e)}
                onClick={() => {
                  if (longPressTriggeredRef.current) {
                    longPressTriggeredRef.current = false;
                    return;
                  }
                  if (isSelectionMode) {
                    toggleRoutineSelection(routine.id);
                  }
                }}
                className={`${isNothing ? "rounded-2xl" : "rounded-3xl"} flex flex-col justify-between gap-4 p-6 transition-[transform,border-color,background-color] duration-150 ease-out relative group select-none [content-visibility:auto] [contain-intrinsic-size:auto_190px] ${
                  !isSelectionMode && !isNothing && !reduce ? "interactive-card" : ""
                } ${
                  isNothing
                    ? isSelectionMode
                      ? isSelected
                        ? "border border-[#D71921] bg-[#161616] cursor-pointer"
                        : "bg-[#111111] border border-[#262626] hover:border-[#333333] cursor-pointer"
                      : isToday
                        ? "bg-[#161616] border border-[#D71921]"
                        : activeRoutineId === routine.id
                          ? "bg-[#161616] border border-white"
                          : "bg-[#111111] border border-[#262626] hover:border-[#333333]"
                    : isSelectionMode
                      ? isSelected
                        ? "border border-[#30D158] bg-[var(--surface-raised)] cursor-pointer"
                        : "apple-glass-card hover:border-white/25 cursor-pointer"
                      : isToday
                        ? "bg-[var(--surface-raised)] border border-[#30D158]/70"
                        : activeRoutineId === routine.id
                          ? "apple-glass-card border-[#30D158]"
                          : "apple-glass-card hover:border-white/20"
                } ${isMenuActive ? "z-[60]" : "z-10"}`}
              >
              <div className="flex flex-col gap-2">
                {/* Header: Name, Day Badge, Actions */}
                <div className="flex justify-between items-start gap-4">
                  <div className="flex flex-col gap-1 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-base font-bold text-[var(--text-primary)] tracking-tight card-title-clamp">
                        {routine.name || "Unnamed Routine"}
                      </h3>
                      {isNothing && activeRoutineId === routine.id && !isToday && (
                        <span className="font-space-mono text-[11px] uppercase tracking-[0.06em] px-2 py-1 border border-white/40 text-white rounded shrink-0">
                          {t("active") || "Active"}
                        </span>
                      )}
                      {routine.scheduledDay != null && (
                        isToday ? (
                          <span className={isNothing ? "bg-[#D71921] text-white border border-[#D71921] rounded px-2 py-1 text-[11px] font-space-mono font-bold uppercase tracking-[0.06em] flex items-center gap-2 shrink-0" : "bg-[#30D158] text-black border border-[#30D158] rounded-full px-2 py-1 text-[11px] font-black uppercase tracking-wider flex items-center gap-2 shadow-sm shrink-0"}>
                            <span className={`w-1.5 h-1.5 rounded-full ${isNothing ? "bg-white" : "bg-black"} shrink-0`} />
                            {`${t("today") || "OGGI"} · ${scheduleLabels[Number(routine.scheduledDay)].toUpperCase()}`}
                          </span>
                        ) : (
                          <span className={isNothing ? "bg-[#161616] text-[var(--text-muted)] border border-[#333333] rounded px-2 py-1 text-[11px] font-space-mono uppercase shrink-0" : "bg-[#30D158]/15 text-[var(--accent-text)] border border-[#30D158]/30 rounded-lg px-2 py-1 text-[11px] font-bold uppercase shrink-0"}>
                            {scheduleLabels[Number(routine.scheduledDay)].toUpperCase()}
                          </span>
                        )
                      )}
                    </div>
                    <div className={`flex items-center gap-2 text-[13px] tabular-nums ${isNothing ? "font-space-mono text-[var(--text-muted)]" : "text-[var(--text-muted)] font-medium"} flex-wrap`}>
                      <span>{routine.duration} min</span>
                      <span className="text-white/20">•</span>
                      <span>
                        {Number(routine.exercises?.length ?? 0) === 1
                          ? (t("one_exercise") || "1 exercise")
                          : `${routine.exercises?.length ?? 0} ${t("exercises") || "exercises"}`}
                      </span>
                      {lastDoneTime > 0 && (
                        <>
                          <span className="text-white/20">•</span>
                          <span className={isNothing ? "text-[#E8E8E8]" : "text-[var(--accent-text)] font-semibold"}>
                            {formatRelativeDays(lastDoneTime, t)}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Options Menu & Favorite OR Selection Checkbox */}
                  {isSelectionMode ? (
                    <div className="flex items-center shrink-0">
                      <div
                        className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                          isSelected
                            ? isNothing
                              ? "bg-[#D71921] border-2 border-[#D71921] text-white"
                              : "bg-[#30D158] border-2 border-[#30D158] text-black"
                            : "border-2 border-white/25 bg-black/40 text-transparent hover:border-white/40"
                        }`}
                      >
                        <Check className={`w-4 h-4 stroke-[3] transition-opacity ${isSelected ? "opacity-100" : "opacity-0"}`} />
                      </div>
                    </div>
                  ) : (
                    <div className="relative flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          triggerHaptic("light");
                          onToggleFavoriteRoutine(routine.id);
                        }}
                        className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full active:scale-[0.97] transition-[transform,color,background-color] duration-150 ease-out cursor-pointer ${
                          routine.favorite
                            ? isNothing ? "text-[var(--accent-text)] bg-[#D71921]/15" : "text-[var(--accent-text)] bg-[#30D158]/15"
                            : "text-[var(--text-muted)] hover:text-[var(--accent-text)] hover:bg-white/5"
                        }`}
                        aria-label={routine.favorite ? "Remove favorite" : "Favorite routine"}
                      >
                        <Star className="w-4 h-4" fill={routine.favorite ? "currentColor" : "none"} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          triggerHaptic("light");
                          setActiveMenuId(
                            activeMenuId === routine.id ? null : routine.id,
                          );
                        }}
                        aria-label={`Actions for ${routine.name || "routine"}`}
                        aria-expanded={activeMenuId === routine.id}
                        aria-haspopup="menu"
                        className="min-w-[44px] min-h-[44px] text-[var(--text-muted)] hover:text-white relative z-10 cursor-pointer flex items-center justify-center rounded-full hover:bg-white/5 active:scale-[0.97] transition-[transform,color,background-color] duration-150 ease-out"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>

                      <AnimatePresence>
                        {isMenuActive && (
                          <motion.div
                            key="menu-backdrop"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={reducedFade}
                            className="fixed inset-0 z-[999]"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveMenuId(null);
                            }}
                          />
                        )}
                        {isMenuActive && (
                          <motion.div
                            key="menu-dropdown-clip"
                            initial={{ opacity: 1 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 1 }}
                            transition={{ duration: reduce ? 0.12 : 0.25 }}
                            className={`absolute right-0 top-full mt-1 w-48 z-[1000] origin-top overflow-hidden ${
                              isNothing ? "rounded-xl" : "rounded-2xl"
                            }`}
                          >
                            <motion.div
                              role="menu"
                              initial={reduce ? { opacity: 0 } : getCurtainVariants(-1).initial}
                              animate={reduce ? { opacity: 1 } : getCurtainVariants(-1).animate}
                              exit={reduce ? { opacity: 0 } : getCurtainVariants(-1).exit}
                              transition={reduce ? reducedFade : CURTAIN_TRANSITION}
                              drag={reduce ? false : "y"}
                              dragConstraints={{ top: 0, bottom: 0 }}
                              dragElastic={getCurtainDragElastic(-1)}
                              onDragEnd={(_, info) => {
                                if (shouldDismissCurtain(-1, info.offset.y, info.velocity.y)) {
                                  setActiveMenuId(null);
                                }
                              }}
                              className={
                                isNothing
                                  ? "bg-[#161616] border border-[#333333] rounded-xl p-1 flex flex-col gap-1"
                                  : "bg-[var(--surface-modal)] border border-white/15 rounded-2xl shadow-[0_16px_48px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.12)] p-1 flex flex-col gap-1"
                              }
                            >
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  triggerHaptic("light");
                                  duplicateRoutine(routine);
                                }}
                                className="w-full min-h-[44px] text-left px-4 py-2 rounded-xl text-[13px] font-semibold text-white hover:bg-white/8 active:scale-[0.97] flex items-center gap-2 transition-[transform,background-color] duration-150 ease-out cursor-pointer"
                              >
                                <Copy className="w-4 h-4 text-white/70" />
                                <span>{t("duplicate") || "Duplica"}</span>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  triggerHaptic("light");
                                  onShareRoutine(routine);
                                  setActiveMenuId(null);
                                }}
                                className="w-full min-h-[44px] text-left px-4 py-2 rounded-xl text-[13px] font-semibold text-white hover:bg-white/8 active:scale-[0.97] flex items-center gap-2 transition-[transform,background-color] duration-150 ease-out cursor-pointer"
                              >
                                <LinkIcon className="w-4 h-4 text-white/70" />
                                <span>{t("share_qr_code") || "Condividi Scheda"}</span>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  triggerHaptic("warning");
                                  deleteRoutine(routine.id);
                                }}
                                className="w-full min-h-[44px] text-left px-4 py-2 mt-1 rounded-xl text-[13px] font-semibold text-[#FF6961] hover:bg-[#FF453A]/10 active:scale-[0.97] flex items-center gap-2 transition-[transform,background-color] duration-150 ease-out cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4 text-[#FF6961]" />
                                <span>{t("delete") || "Elimina"}</span>
                              </button>
                            </motion.div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  )}
                </div>
              </div>

              {/* Action Buttons OR Selection Row */}
              {isSelectionMode ? (
                <div className="flex items-center justify-between text-[13px] font-semibold select-none">
                  <span className={isSelected ? "text-[var(--accent-text)] font-bold" : "text-[var(--text-muted)]"}>
                    {isSelected ? "Scheda selezionata" : "Tocca per selezionare"}
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                    {routine.exercises?.length || 0} es. &bull; {routine.duration || 60}m
                  </span>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      triggerHaptic("light");
                      onSelectRoutine(routine.id);
                      navigateTo("routine_editor");
                    }}
                    className={
                      isNothing
                        ? "min-h-[44px] border border-[#333333] bg-transparent hover:border-[#666666] active:scale-[0.97] text-[#E8E8E8] font-space-mono uppercase tracking-[0.06em] text-[13px] font-bold py-2 rounded-full transition-[transform,border-color] duration-150 ease-out cursor-pointer flex items-center justify-center gap-2 btn-caps"
                        : "min-h-[44px] border border-white/10 bg-white/5 hover:bg-white/10 active:scale-[0.97] text-white text-[13px] font-semibold py-2 rounded-full transition-[transform,background-color] duration-150 ease-out cursor-pointer flex items-center justify-center gap-2"
                    }
                  >
                    <Pencil className="w-3.5 h-3.5 text-[var(--text-muted)]" strokeWidth={isNothing ? 1.5 : 2} />
                    <span>{t("edit") || "Modifica"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      triggerHaptic("medium");
                      onStartLiveWorkout(routine.id);
                    }}
                    className={
                      isNothing
                        ? `min-h-[44px] font-space-mono uppercase tracking-[0.06em] text-[13px] font-bold py-2 rounded-full transition-[transform,opacity] duration-150 ease-out hover:opacity-90 active:scale-[0.97] cursor-pointer flex items-center justify-center gap-2 btn-caps ${
                            isToday ? "bg-[#D71921] text-white" : "bg-white text-black"
                          }`
                        : `min-h-[44px] text-black text-[13px] font-bold py-2 rounded-full hover:opacity-90 active:scale-[0.97] transition-[transform,opacity] duration-150 ease-out cursor-pointer flex items-center justify-center gap-2 ${
                            isToday
                              ? "bg-[#30D158] font-black"
                              : "bg-[#30D158]"
                          }`
                    }
                  >
                    <Play className={`w-3.5 h-3.5 translate-x-[1px] ${isNothing ? (isToday ? "fill-white" : "fill-black") : "fill-black"}`} />
                    <span>{isToday ? (t("start_today_routine") || "Avvia Oggi") : (t("start") || "Inizia")}</span>
                  </button>
                </div>
              )}
            </article>
          );
        })
        )}
      </div>

      {/* Bulk Delete Confirmation Modal */}
      <AnimatePresence>
        {isBulkDeleteConfirmOpen && (
          <ConfirmModal
            title="Elimina Schede"
            message={`Eliminare le ${selectedRoutineIds.size} schede selezionate?`}
            confirmLabel={`Elimina ${selectedRoutineIds.size} Schede`}
            cancelLabel={t("cancel") || "Annulla"}
            destructive
            onConfirm={handleConfirmBulkDelete}
            onCancel={() => setIsBulkDeleteConfirmOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* Multi-routine Share Modal */}
      <React.Suspense fallback={null}>
        <AnimatePresence>
          {sharingRoutinesList && (
            <ShareRoutineModal
              routines={sharingRoutinesList}
              onClose={() => setSharingRoutinesList(null)}
              t={t}
            />
          )}
        </AnimatePresence>
      </React.Suspense>

      {/* Floating Multi-Selection Action Bar (Top Header) */}
      <AnimatePresence>
        {isSelectionMode && (
          <motion.div
            key="selection-action-bar"
            initial={reduce ? { opacity: 0 } : getCurtainVariants(-1).initial}
            animate={reduce ? { opacity: 1 } : getCurtainVariants(-1).animate}
            exit={reduce ? { opacity: 0 } : getCurtainVariants(-1).exit}
            transition={reduce ? reducedFade : CURTAIN_TRANSITION}
            drag={reduce ? false : "y"}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={getCurtainDragElastic(-1)}
            onDragEnd={(_, info) => {
              if (shouldDismissCurtain(-1, info.offset.y, info.velocity.y)) {
                triggerHaptic("light");
                setIsSelectionMode(false);
                setSelectedRoutineIds(new Set());
              }
            }}
            className="fixed top-0 left-0 right-0 z-[160] px-4 pointer-events-auto touch-pan-x"
            style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 10px)" }}
          >
            <div
              className={
                isNothing
                  ? "max-w-[640px] mx-auto bg-[#161616] rounded-2xl p-4 flex items-center justify-between gap-2 border border-[#333333]"
                  : "max-w-[640px] mx-auto bg-[var(--surface-raised)]/95 backdrop-blur-md rounded-3xl p-4 sm:px-6 flex items-center justify-between gap-2 border border-white/15 shadow-[0_20px_60px_rgba(0,0,0,0.85)]"
              }
            >
              {/* Left: Close & Count */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("light");
                    setIsSelectionMode(false);
                    setSelectedRoutineIds(new Set());
                  }}
                  aria-label="Annulla selezione"
                  className={
                    isNothing
                      ? "min-w-[44px] min-h-[44px] w-11 h-11 rounded-full bg-[#111111] border border-[#333333] hover:border-[#666666] active:scale-[0.97] flex items-center justify-center text-[#E8E8E8] transition-[transform,border-color] duration-150 ease-out cursor-pointer"
                      : "min-w-[44px] min-h-[44px] w-11 h-11 rounded-full bg-white/10 hover:bg-white/15 active:scale-[0.97] flex items-center justify-center text-white/80 hover:text-white transition-[transform,color,background-color] duration-150 ease-out cursor-pointer"
                  }
                  title="Annulla selezione"
                >
                  <X className="w-4 h-4" />
                </button>
                <div className="flex flex-col">
                  <span className="text-[13px] font-black text-[var(--text-primary)] tabular-nums">
                    {selectedRoutineIds.size === 0
                      ? "Nessuna selezionata"
                      : selectedRoutineIds.size === 1
                      ? "1 scheda"
                      : `${selectedRoutineIds.size} schede`}
                  </span>
                  <button
                    type="button"
                    onClick={handleSelectAll}
                    className={`hit-slop-44 min-h-[24px] min-w-[24px] flex items-center touch-manipulation text-[11px] hover:underline font-bold self-start cursor-pointer text-[var(--accent-text)] ${
                      isNothing ? "font-space-mono" : ""
                    }`}
                  >
                    {selectedRoutineIds.size === filteredRoutines.length ? "Deseleziona tutte" : "Seleziona tutte"}
                  </button>
                </div>
              </div>

              {/* Right: Actions */}
              <div className="flex items-center gap-2">
                <motion.button
                  type="button"
                  whileTap={reduce ? undefined : PRESS_TAP}
                  transition={reduce ? reducedFade : pressTransition}
                  disabled={selectedRoutineIds.size === 0}
                  onClick={() => setIsBulkDeleteConfirmOpen(true)}
                  className="min-h-[44px] px-4 rounded-full bg-[#FF453A]/15 hover:bg-[#FF453A]/25 border border-[#FF453A]/30 text-[#FF6961] font-bold text-[13px] flex items-center gap-2 transition-colors duration-150 ease-out cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Elimina</span>
                </motion.button>

                <motion.button
                  type="button"
                  whileTap={reduce ? undefined : PRESS_TAP}
                  transition={reduce ? reducedFade : pressTransition}
                  disabled={selectedRoutineIds.size === 0 || isSharing}
                  onClick={handleShareSelected}
                  className={
                    isNothing
                      ? "min-h-[44px] px-4 sm:px-6 rounded-full bg-[#D71921] hover:opacity-90 text-white font-space-mono uppercase font-bold text-[13px] flex items-center gap-2 transition-opacity duration-150 ease-out cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed tabular-nums btn-caps"
                      : "min-h-[44px] px-4 sm:px-6 rounded-full bg-[#30D158] hover:brightness-105 text-black font-extrabold text-[13px] flex items-center gap-2 transition-[filter,opacity] duration-150 ease-out cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed tabular-nums"
                  }
                >
                  <Share2 className="w-4 h-4 stroke-[2.5]" />
                  <span>Condividi ({selectedRoutineIds.size})</span>
                </motion.button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {routineToDelete && (
          <ConfirmModal
            title={t("delete_routine_btn") || "Elimina Scheda"}
            message={`Eliminare “${routines.find(r => r.id === routineToDelete)?.name?.trim() || "questa scheda"}”?`}
            confirmLabel={t("delete_routine_btn") || "Elimina Scheda"}
            cancelLabel={t("cancel") || "Annulla"}
            destructive
            onConfirm={() => { onDeleteRoutine(routineToDelete); setRoutineToDelete(null); }}
            onCancel={() => setRoutineToDelete(null)}
          />
        )}
      </AnimatePresence>

      {/* Apple HIG Action Sheet for Routine Import */}
      <AppleBottomSheet
        isOpen={isImportMenuOpen}
        onClose={() => setIsImportMenuOpen(false)}
        title={t("import_routine_title") || "Importa Scheda"}
        subtitle={t("import_routine_subtitle") || "Seleziona la modalità di importazione"}
        maxWidth="max-w-md"
      >
        <div className="flex flex-col gap-4 py-2 pb-4">
          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              setIsImportMenuOpen(false);
              importInputRef.current?.click();
            }}
            className={
              isNothing
                ? "w-full min-h-[44px] flex items-center gap-4 p-4 rounded-lg bg-[#161616] hover:border-[#666666] active:scale-[0.97] transition-[transform,border-color] duration-150 ease-out text-left border border-[#262626] cursor-pointer group"
                : "w-full min-h-[44px] flex items-center gap-4 p-4 rounded-2xl bg-white/6 hover:bg-white/10 active:scale-[0.97] transition-[transform,color,background-color,border-color,opacity] duration-150 ease-out text-left border border-white/8 cursor-pointer group"
            }
          >
            <div
              className={
                isNothing
                  ? "w-12 h-12 rounded-lg bg-[#D71921]/15 border border-[#D71921]/30 flex items-center justify-center text-[var(--accent-text)] shrink-0"
                  : "w-12 h-12 rounded-lg bg-[#30D158]/15 border border-[#30D158]/30 flex items-center justify-center text-[var(--accent-text)] shrink-0 shadow-sm"
              }
            >
              <Upload className="w-6 h-6 stroke-[2.2]" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-base font-bold text-[var(--text-primary)] transition-colors group-hover:text-[var(--accent-text)]">
                {t("upload_routine_file") || "Carica File Scheda"}
              </div>
              <div className="text-[13px] text-[var(--text-muted)] mt-1 truncate">
                {t("upload_routine_file_desc") || "Importa file .json esportato in precedenza"}
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-[var(--text-muted)] group-hover:text-white group-hover:translate-x-0.5 transition-[transform,color] duration-150 ease-out shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              setIsImportMenuOpen(false);
              onOpenImportCode();
            }}
            className={
              isNothing
                ? "w-full min-h-[44px] flex items-center gap-4 p-4 rounded-lg bg-[#161616] hover:border-[#666666] active:scale-[0.97] transition-[transform,border-color] duration-150 ease-out text-left border border-[#262626] cursor-pointer group"
                : "w-full min-h-[44px] flex items-center gap-4 p-4 rounded-2xl bg-white/6 hover:bg-white/10 active:scale-[0.97] transition-[transform,color,background-color,border-color,opacity] duration-150 ease-out text-left border border-white/8 cursor-pointer group"
            }
          >
            <div
              className={
                isNothing
                  ? "w-12 h-12 rounded-lg bg-[#262626]/60 border border-[#333333] flex items-center justify-center text-[#E8E8E8] shrink-0"
                  : "w-12 h-12 rounded-lg bg-[#0A84FF]/15 border border-[#0A84FF]/30 flex items-center justify-center text-[#0A84FF] shrink-0 shadow-sm"
              }
            >
              <LinkIcon className="w-6 h-6 stroke-[2.2]" />
            </div>
            <div className="flex-1 min-w-0">
              <div
                className={
                  isNothing
                    ? "text-base font-bold text-[var(--text-primary)] group-hover:text-white transition-colors"
                    : "text-base font-bold text-[var(--text-primary)] group-hover:text-[#0A84FF] transition-colors"
                }
              >
                {t("import_routine_code") || "Incolla Testo o Codice"}
              </div>
              <div className="text-[13px] text-[var(--text-muted)] mt-1 truncate">
                {t("import_routine_code_desc") || "Incolla testo formattato o codice JSON"}
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-[var(--text-muted)] group-hover:text-white group-hover:translate-x-0.5 transition-[transform,color] duration-150 ease-out shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              setIsImportMenuOpen(false);
            }}
            className={
              isNothing
                ? "w-full mt-2 min-h-[48px] rounded-full bg-[#161616] border border-[#333333] hover:border-[#666666] active:scale-[0.97] transition-[transform,border-color] duration-150 ease-out text-[#E8E8E8] font-space-mono uppercase font-bold text-[13px] flex items-center justify-center cursor-pointer btn-caps"
                : "w-full mt-2 min-h-[48px] rounded-2xl bg-white/8 hover:bg-white/12 active:scale-[0.97] transition-[transform,background-color] duration-150 ease-out text-white font-semibold text-base flex items-center justify-center cursor-pointer"
            }
          >
            {t("cancel") || "Annulla"}
          </button>
        </div>
      </AppleBottomSheet>
    </main>
  );
});
