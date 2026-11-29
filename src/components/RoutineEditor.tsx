import React, { useState, useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  Clock,
  Plus,
  Minus,
  X,
  ChevronDown,
  ChevronUp,
  MoreVertical,
  RefreshCw,
  PlusCircle,
  Check,
  CheckCircle2,
  Trash2,
  Copy,
  Link as LinkIcon,
  Dumbbell,
  Zap,
  HelpCircle,
  ChevronRight,
  Search,
  Disc,
  Flame,
  ListOrdered,
  Sparkles,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { LocalNotifications } from "@capacitor/local-notifications";
import { App as CapacitorApp } from "@capacitor/app";
import consoleIconImg from "../assets/images/liftlab_console_icon.png";

import { ConfirmModal, useBackDismiss } from "./common/ConfirmModal";
import { useModalDismiss, useModalFocusTrap } from "../lib/modalStack";
import { ExerciseMuscleVisual } from "./common/ExerciseMuscleVisual";
import { ExerciseMedia } from "./common/ExerciseMedia";
import { ExerciseFilterBar } from "./common/ExerciseFilterBar";
import { AddExercise } from "./common/AddExercise";
import { PlateCalculatorModal } from "./common/PlateCalculatorModal";
import { ReorderExercisesModal } from "./common/ReorderExercisesModal";
import {
  getExerciseRestPreset,
  buildPreviousSetsMap,
  buildCompletedWorkoutLog,
  getRestTimerLeft,
  isTimedExercise,
  isBodyweightExercise,
  generateWarmupSets,
  shouldRestoreLiveProgress,
  canCompleteSet,
  dissolveSuperset,
  finalizeLiveNumericInput,
  parseGymNumber,
  formatWeightUnit,
  roundToGymWeight,
  getEquipmentBarWeight,
  usesWeightPlates,
} from "../lib/workoutUtils";
import { getExerciseSearchScore } from "../lib/searchUtils";
import { readJson, removeJsonAtomic, writeJsonAtomic, writeJsonSafe } from "../lib/storage";
import { showToast } from "../lib/toast";
import {
  updateLiveWorkoutNotification,
  stopLiveWorkoutNotification,
  addLiveWorkoutActionListener,
  drainPendingLiveWorkoutActions,
  isNativeAndroid,
} from "../lib/liveWorkoutBridge";
import type { RoutineData, ExerciseData, SetData } from "../types/workout";
import { triggerHaptic, hapticPress } from "../lib/haptics";
import { useAndroidSwipeBack } from "../lib/useAndroidSwipeBack";
import { appleSpringDefault } from "../lib/motion";
import { useLiftMotion } from "../lib/useLiftMotion";
import { useIsNothingTheme, NOTHING_TRANSITIONS } from "../lib/theme";

const formatTime = (seconds: number) => {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
};

const LiveStopwatch = React.memo(function LiveStopwatch({
  sessionStartedAt,
  storageKey,
  elapsedRef,
  isNothing = false,
}: {
  sessionStartedAt: number;
  storageKey: string;
  elapsedRef: React.MutableRefObject<number>;
  isNothing?: boolean;
}) {
  const [elapsed, setElapsed] = useState<number>(() =>
    Math.max(0, Math.floor((Date.now() - sessionStartedAt) / 1000))
  );

  useEffect(() => {
    const tick = () => {
      const currentElapsed = Math.max(0, Math.floor((Date.now() - sessionStartedAt) / 1000));
      setElapsed(currentElapsed);
      elapsedRef.current = currentElapsed;
      writeJsonSafe(storageKey, String(currentElapsed));
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [sessionStartedAt, storageKey, elapsedRef]);

  return (
    <span className={isNothing ? "hero-metric text-3xl font-bold text-white tracking-tight mt-0.5 leading-none" : "text-2xl font-black text-white font-mono tracking-tight tabular-nums mt-0.5"}>
      {formatTime(elapsed)}
    </span>
  );
});

export function RoutineEditor({
  t,
  unit,
  exercises,
  routineId,
  initialRoutine,
  onBack,
  onSave,
  mode = "edit",
  onAddCustomExercise,
  onDiscard,
  restTimer = 90,
  setRestTimer,
  onOpenDetail,
  userName,
  workoutLogs = [],
  savedExerciseNotes = {},
  exerciseRestPresets = {},
  onSaveExerciseRestPreset,
  showRpe = false,
  onDraftChange,
}: {
  t: any;
  unit: string;
  exercises: any[];
  routineId?: string;
  initialRoutine?: RoutineData;
  onBack: () => void;
  onSave: (r: RoutineData) => void;
  mode?: "edit" | "live";
  onAddCustomExercise?: (ex?: any) => void;
  onDiscard?: () => void;
  restTimer?: number;
  setRestTimer?: (val: number) => void;
  onOpenDetail?: (ex: ExerciseData) => void;
  userName?: string;
  workoutLogs?: any[];
  savedExerciseNotes?: Record<string, string>;
  exerciseRestPresets?: Record<string, number>;
  onSaveExerciseRestPreset?: (title: string, seconds: number) => void;
  showRpe?: boolean;
  onDraftChange?: (draft: RoutineData) => void;
}) {
  const { reduce, pressTransition, reducedFade } = useLiftMotion();
  const isNothing = useIsNothingTheme();
  const LIVE_PROGRESS_KEY = "liftlab_live_progress";
  const LIVE_ELAPSED_KEY  = "liftlab_live_elapsed";
  const LIVE_REST_TIMER_KEY = "liftlab_live_rest_timer";
  const LIVE_STARTED_AT_KEY = "liftlab_live_started_at";

  // ── Crash recovery: check for saved progress on mount ──────────────────
  const [wasRestored] = useState<boolean>(() => {
    if (mode !== "live") return false;
    const saved = readJson<RoutineData | null>(LIVE_PROGRESS_KEY, null);
    const targetId = initialRoutine?.id || routineId;
    return shouldRestoreLiveProgress(saved, targetId);
  });

  const [sessionStartedAt] = useState<number>(() => {
    if (mode !== "live") return Date.now();
    const saved = localStorage.getItem(LIVE_STARTED_AT_KEY);
    if (saved) {
      const parsed = Number(saved);
      if (Number.isFinite(parsed) && parsed > 0 && parsed <= Date.now()) {
        return parsed;
      }
    }
    const now = Date.now();
    localStorage.setItem(LIVE_STARTED_AT_KEY, String(now));
    return now;
  });

  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);
  const [isGuideDismissed, setIsGuideDismissed] = useState<boolean>(() => {
    return localStorage.getItem("liftlab_workout_guide_dismissed") === "true";
  });

  const handleDismissGuide = () => {
    localStorage.setItem("liftlab_workout_guide_dismissed", "true");
    setIsGuideDismissed(true);
  };
  const activeNotificationRef = useRef<Notification | null>(null);
  const [routine, setRoutine] = useState<RoutineData>(() => {
    // In live mode, restore saved progress if valid and matches target ID or is empty/dynamic session
    if (mode === "live") {
      const saved = readJson<RoutineData | null>(LIVE_PROGRESS_KEY, null);
      const targetId = initialRoutine?.id || routineId;
      if (shouldRestoreLiveProgress(saved, targetId)) {
        return saved!; // ← restore
      }
    }

    let rawExercises = initialRoutine?.exercises || [];
    if (mode === "live") {
      rawExercises = rawExercises.map((ex) => ({
        ...ex,
        sets: ex.sets?.map((s) => ({ ...s, completed: false })) || [],
      }));
    } else {
      rawExercises = JSON.parse(JSON.stringify(rawExercises));
    }

    return {
      id: initialRoutine?.id || routineId || crypto.randomUUID(),
      name: initialRoutine?.name || "",
      duration: initialRoutine?.duration || 60,
      tags: initialRoutine?.tags || [],
      exercises: rawExercises,
      scheduledDay: initialRoutine?.scheduledDay,
    };
  });

  const routineRef = useRef(routine);
  const lastActiveExerciseIdRef = useRef<string | null>(null);
  const [warmupSetsCount, setWarmupSetsCount] = useState<number>(2);
  const unitLabel = formatWeightUnit(unit);

  const readWallClockRestLeft = () => getRestTimerLeft(readJson<any>(LIVE_REST_TIMER_KEY, null));

  const pushNativeLiveState = (
    currentRoutine?: RoutineData | null,
    restLeft?: number | null,
    isRestFinishedOverride?: boolean,
  ) => {
    if (mode !== "live") return;
    const source = currentRoutine || routineRef.current;
    if (!source) return;
    let activeExTitle = source.name || "Live Workout";
    let activeSetInfo = "In corso";
    let setNumber = 1;
    let totalSets = 1;
    let defaultRest = restTimer || 90;
    let weightRepsInfo = "";

    const exercisesList = source.exercises || [];
    let targetEx: ExerciseData | undefined = undefined;

    // 1. Follow the exercise the user last interacted with, if it still has incomplete sets
    if (lastActiveExerciseIdRef.current) {
      const candidate = exercisesList.find((e) => e.id === lastActiveExerciseIdRef.current);
      if (candidate && (candidate.sets || []).some((s) => !s.completed)) {
        targetEx = candidate;
      }
    }

    // 2. Fallback: check if any exercise in the routine is in-progress
    if (!targetEx) {
      targetEx = exercisesList.find(
        (ex) => (ex.sets || []).some((s) => s.completed) && (ex.sets || []).some((s) => !s.completed)
      );
    }

    // 3. Fallback: pick the FIRST unfinished exercise in routine order
    // (If user started & finished Ex 2 before Ex 1, notification offers Ex 1 next, NOT Ex 3)
    if (!targetEx) {
      targetEx = exercisesList.find((ex) => (ex.sets || []).some((s) => !s.completed));
    }

    if (targetEx) {
      const isDrop = (s: SetData, idx: number) => idx > 0 && s.technique === "dropset";
      const incompleteIdx = (targetEx.sets || []).findIndex((s) => !s.completed);
      if (incompleteIdx !== -1) {
        const targetSet = targetEx.sets[incompleteIdx];
        activeExTitle = targetEx.title;

        // Count main sets only so drop sets are not counted as independent sets
        const mainSets = (targetEx.sets || []).filter((s, idx) => !isDrop(s, idx));
        totalSets = Math.max(1, mainSets.length);

        let mainSetNum = 1;
        for (let i = 0; i <= incompleteIdx; i++) {
          if (!isDrop(targetEx.sets[i], i)) {
            mainSetNum = (targetEx.sets || []).slice(0, i + 1).filter((s, idx) => !isDrop(s, idx)).length;
          }
        }
        setNumber = Math.max(1, mainSetNum);
        defaultRest = getExerciseRestPreset(targetEx, exerciseRestPresets, restTimer) || 90;
        const weightText =
          targetSet.weight !== "" && targetSet.weight !== undefined
            ? `${targetSet.weight} ${unitLabel}`
            : "";
        const repsText = targetSet.reps ? `${targetSet.reps} ${isTimedExercise(targetEx) ? "secs" : "reps"}` : "";
        weightRepsInfo = weightText && repsText ? `${weightText} × ${repsText}` : (weightText || repsText);
        activeSetInfo = `Serie ${setNumber} di ${totalSets}${weightRepsInfo ? ` (${weightRepsInfo})` : ""}`;
      }
    }
    const remaining = restLeft !== undefined ? restLeft : readWallClockRestLeft();
    const isResting = Boolean(remaining && remaining > 0);
    const isRestFinished = isRestFinishedOverride !== undefined
      ? isRestFinishedOverride
      : Boolean(!isResting && (remaining === 0 || remaining === null) && activeRestLeft === 0);

    void updateLiveWorkoutNotification({
      currentExercise: activeExTitle,
      currentSetInfo: activeSetInfo,
      restRemainingSeconds: isResting && remaining ? remaining : 0,
      isResting,
      setNumber,
      totalSets,
      defaultRestSeconds: defaultRest,
      weightRepsInfo,
      isRestFinished,
    });
  };

  const pushNativeLiveStateRef = useRef(pushNativeLiveState);
  pushNativeLiveStateRef.current = pushNativeLiveState;

  const elapsedRef = useRef<number>(
    mode === "live" ? Math.max(0, Math.floor((Date.now() - sessionStartedAt) / 1000)) : 0
  );
  const getLiveElapsed = () =>
    mode === "live" ? Math.max(0, Math.floor((Date.now() - sessionStartedAt) / 1000)) : 0;
  const [activeRestLeft, setActiveRestLeft] = useState<number | null>(() => {
    if (mode !== "live") return null;
    return getRestTimerLeft(readJson<any>(LIVE_REST_TIMER_KEY, null));
  });
  const [initialRestDuration, setInitialRestDuration] = useState<number>(() => {
    if (mode !== "live") return 90;
    const parsed = readJson<any>(LIVE_REST_TIMER_KEY, null);
    return parsed?.duration || 90;
  });
  const lastBeepSecondRef = useRef<number | null>(null);

  // Build a map of previous sets for each exercise from the most recent workout log
  const prevSetsMap = useMemo(
    () => buildPreviousSetsMap(workoutLogs, routine?.exercises ?? []),
    [workoutLogs, routine?.exercises],
  );
  const prevSetsMapRef = useRef(prevSetsMap);
  prevSetsMapRef.current = prevSetsMap;

  const normalizeExerciseTitle = (title: string) => title.trim().toLowerCase();

  const isRoutineModified = (current: RoutineData, initial?: RoutineData): boolean => {
    if (!initial) return false;
    const initExs = initial.exercises || [];
    const currExs = current.exercises || [];
    if (initExs.length !== currExs.length) return true;

    for (let i = 0; i < currExs.length; i++) {
      const cEx = currExs[i];
      const iEx = initExs[i];
      if (cEx.id !== iEx.id || cEx.title !== iEx.title) return true;
      if ((cEx.sets?.length || 0) !== (iEx.sets?.length || 0)) return true;
      for (let j = 0; j < (cEx.sets?.length || 0); j++) {
        const cSet = cEx.sets[j];
        const iSet = iEx.sets[j];
        if (!iSet) return true;
        if (cSet.weight !== iSet.weight || cSet.reps !== iSet.reps) return true;
      }
    }
    return false;
  };

  const audioCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    return () => {
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, []);

  // Helper to play tone using Web Audio API
  const playTone = (frequency: number, durationMs: number) => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") {
        void ctx.resume();
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(frequency, ctx.currentTime);
      osc.connect(gain);
      gain.connect(ctx.destination);
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationMs / 1000);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + durationMs / 1000);
    } catch (e) {}
  };

  const startRestTimer = async (
    duration: number,
    nextRoutine?: RoutineData,
    isAdjustment: boolean = false,
  ) => {
    lastBeepSecondRef.current = null;
    const routineToUse = nextRoutine || routineRef.current;
    if (nextRoutine) {
      routineRef.current = nextRoutine;
    }
    if (duration <= 0) {
      localStorage.removeItem(LIVE_REST_TIMER_KEY);
      setActiveRestLeft(null);
      pushNativeLiveState(routineToUse, 0, false);
      if (activeNotificationRef.current) {
        activeNotificationRef.current.close();
        activeNotificationRef.current = null;
      }
      if (!isNativeAndroid()) {
        try {
          await LocalNotifications.cancel({ notifications: [{ id: 1001 }] });
        } catch (e) {}
      }
      return;
    }
    if (!isAdjustment || activeRestLeft === null || duration > initialRestDuration) {
      setInitialRestDuration(duration);
    }
    const state = { duration, startedAt: Date.now() };
    writeJsonSafe(LIVE_REST_TIMER_KEY, state);
    setActiveRestLeft(duration);
    pushNativeLiveState(routineToUse, duration, false);

    if (!isNativeAndroid()) {
      try {
        await LocalNotifications.cancel({ notifications: [{ id: 1001 }] });
        await LocalNotifications.schedule({
          notifications: [
            {
              id: 1001,
              title: "Rest Over!",
              body: "Time for your next set. Tap to resume workout.",
              schedule: { at: new Date(Date.now() + duration * 1000) },
              sound: "beep.wav",
            },
          ],
        });
      } catch (e) {}
    }
  };
  const startRestTimerRef = useRef(startRestTimer);
  startRestTimerRef.current = startRestTimer;

  const showTimerNotification = (seconds: number) => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    if (Notification.permission !== "granted") return;
    if (seconds <= 0) {
      if (activeNotificationRef.current) {
        activeNotificationRef.current.close();
        activeNotificationRef.current = null;
      }
      return;
    }
    const title = `Rest ${formatTime(seconds)}`;
    const body = "LiftLab rest timer running.";
    try {
      if (activeNotificationRef.current) {
        activeNotificationRef.current.close();
      }
      const notification = new Notification(title, {
        body,
        icon: consoleIconImg,
        badge: consoleIconImg,
        tag: "liftlab-rest-timer",
        silent: true,
      });
      activeNotificationRef.current = notification;
    } catch {
      // Browser/WebView can reject notifications in unsupported contexts.
    }
  };

  useEffect(() => {
    if (mode !== "live" || !("Notification" in window)) return;
    if (Notification.permission === "default") {
      Notification.requestPermission().catch(() => undefined);
    }
  }, [mode]);

  useEffect(() => {
    if (activeRestLeft === null) {
      if (activeNotificationRef.current) {
        activeNotificationRef.current.close();
        activeNotificationRef.current = null;
      }
      return;
    }
    const tick = () => {
      const savedState = readJson<any>(LIVE_REST_TIMER_KEY, null);
      let next = getRestTimerLeft(savedState);
      if (next === null) {
        if (savedState) {
          localStorage.removeItem(LIVE_REST_TIMER_KEY);
          showTimerNotification(0);
          const expiredAgoMs = Date.now() - ((savedState.startedAt || 0) + (savedState.duration || 0) * 1000);
          if (lastBeepSecondRef.current !== 0 && expiredAgoMs >= 0 && expiredAgoMs < 10000) {
            lastBeepSecondRef.current = 0;
            playTone(880, 400);
          }
        }
      } else if (next === 0) {
        localStorage.removeItem(LIVE_REST_TIMER_KEY);
        showTimerNotification(0);
        if (lastBeepSecondRef.current !== 0) {
          lastBeepSecondRef.current = 0;
          playTone(880, 400);
        }
        next = null;
      } else if (next === 3 || next === 2 || next === 1) {
        if (lastBeepSecondRef.current !== next) {
          lastBeepSecondRef.current = next;
          playTone(440, 80);
        }
      }
      if (next === null || next === 0) {
        pushNativeLiveState(routineRef.current, 0, true);
      }
      setActiveRestLeft(next);
    };
    const interval = setInterval(tick, 1000);
    tick();
    return () => {
      clearInterval(interval);
      if (activeNotificationRef.current) {
        activeNotificationRef.current.close();
        activeNotificationRef.current = null;
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, activeRestLeft !== null]);

  const hasAppliedPreviousSets = useRef(wasRestored);
  useEffect(() => {
    if (mode !== "live" || hasAppliedPreviousSets.current) return;
    if (Object.keys(prevSetsMap).length === 0) return;
    hasAppliedPreviousSets.current = true;
    setRoutine((current) => ({
      ...current,
      exercises: current.exercises.map((ex) => ({
        ...ex,
        sets: ex.sets.map((set, idx) => {
          const previous = prevSetsMap[ex.id]?.[idx];
          if (!previous) return set;
          return {
            ...set,
            weight: set.weight === "" ? previous.weight : set.weight,
            reps: set.reps === "" ? previous.reps : set.reps,
          };
        }),
      })),
    }));
  }, [mode, prevSetsMap]);

  useEffect(() => {
    routineRef.current = routine;
  }, [routine]);

  const nativeSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastImmediateSyncKeyRef = useRef<string>("");
  const liveSyncStructureKey = useMemo(() => {
    if (mode !== "live" || !routine) return "";
    return (routine.exercises || [])
      .map(
        (ex) =>
          `${ex.id}:${ex.title}:${(ex.sets || [])
            .map((s) => `${s.id}=${s.completed ? 1 : 0}`)
            .join(",")}`
      )
      .join("|");
  }, [mode, routine]);

  // Sync exercise/set text with native Foreground Service. Immediate on set check
  // or exercise structure changes; debounced on weight/reps/note text edits.
  useEffect(() => {
    if (mode !== "live" || !routine) return;
    if (nativeSyncTimerRef.current) {
      clearTimeout(nativeSyncTimerRef.current);
      nativeSyncTimerRef.current = null;
    }
    if (liveSyncStructureKey !== lastImmediateSyncKeyRef.current) {
      lastImmediateSyncKeyRef.current = liveSyncStructureKey;
      pushNativeLiveState(routine);
      return;
    }
    nativeSyncTimerRef.current = setTimeout(() => {
      nativeSyncTimerRef.current = null;
      pushNativeLiveStateRef.current(routineRef.current);
    }, 350);
    return () => {
      if (nativeSyncTimerRef.current) {
        clearTimeout(nativeSyncTimerRef.current);
        nativeSyncTimerRef.current = null;
      }
    };
  }, [mode, routine, liveSyncStructureKey]);

  // Handle native notification action button taps
  useEffect(() => {
    if (mode !== "live") return;

    const handleAction = (action: string) => {
      if (action === "complete_set") {
        const currentRoutine = routineRef.current;
        if (!currentRoutine) return;

        let foundExId: string | null = null;
        let foundSetId: string | null = null;
        let foundExercise: ExerciseData | undefined;
        let foundSet: SetData | undefined;
        let incSetIdx = -1;
        for (const ex of currentRoutine.exercises || []) {
          const idx = (ex.sets || []).findIndex((s) => !s.completed);
          if (idx !== -1) {
            foundExId = ex.id;
            foundSetId = ex.sets[idx].id;
            foundExercise = ex;
            foundSet = ex.sets[idx];
            incSetIdx = idx;
            break;
          }
        }
        if (!foundExId || !foundSetId || !foundExercise || !foundSet) return;

        // Auto-fill fallback weight & reps if missing so completing from notification always succeeds
        let completedWeight = finalizeLiveNumericInput(foundSet.weight);
        let completedReps = finalizeLiveNumericInput(foundSet.reps);

        if (completedReps === "" || completedReps === 0) {
          const prevCompleted = foundExercise.sets.find((s) => s.completed && s.reps);
          const hist = prevSetsMapRef.current[normalizeExerciseTitle(foundExercise.title)]?.[0];
          completedReps = prevCompleted?.reps
            ? finalizeLiveNumericInput(prevCompleted.reps)
            : (hist?.reps ? finalizeLiveNumericInput(hist.reps) : 8);
        }
        if (completedWeight === "") {
          if (isBodyweightExercise(foundExercise)) {
            completedWeight = 0;
          } else {
            const prevCompleted = foundExercise.sets.find((s) => s.completed && s.weight !== "");
            const hist = prevSetsMapRef.current[normalizeExerciseTitle(foundExercise.title)]?.[0];
            completedWeight = prevCompleted?.weight !== undefined && prevCompleted?.weight !== ""
              ? finalizeLiveNumericInput(prevCompleted.weight)
              : (hist?.weight !== undefined && hist?.weight !== "" ? finalizeLiveNumericInput(hist.weight) : 20);
          }
        }

        // Find all attached drop sets belonging to this set
        const attachedDropIndices: number[] = [];
        for (let i = incSetIdx + 1; i < foundExercise.sets.length; i++) {
          if (foundExercise.sets[i]?.technique === "dropset") {
            attachedDropIndices.push(i);
          } else {
            break;
          }
        }
        const setIdsToComplete = new Set([
          foundSetId,
          ...attachedDropIndices.map((i) => foundExercise!.sets[i].id),
        ]);

        const updatedSets = foundExercise.sets.map((s) => {
          if (setIdsToComplete.has(s.id)) {
            let sWeight = finalizeLiveNumericInput(s.weight);
            let sReps = finalizeLiveNumericInput(s.reps);
            if (s.id === foundSetId) {
              sWeight = completedWeight;
              sReps = completedReps;
            } else {
              if (sReps === "" || sReps === 0) sReps = completedReps;
              if (sWeight === "") {
                sWeight = typeof completedWeight === "number" && completedWeight > 0
                  ? Math.max(1, Math.round(completedWeight * 0.75))
                  : completedWeight;
              }
            }
            return {
              ...s,
              completed: true,
              weight: sWeight,
              reps: sReps,
            };
          }
          return s;
        });

        // Auto-carry forward weight and reps to next main set if next set is empty
        const nextMainSetIdx = incSetIdx + attachedDropIndices.length + 1;
        if (nextMainSetIdx < updatedSets.length) {
          const nextSet = updatedSets[nextMainSetIdx];
          const nextHasNoWeight = nextSet.weight === "" || nextSet.weight === undefined || nextSet.weight === null;
          const nextHasNoReps = nextSet.reps === "" || nextSet.reps === undefined || nextSet.reps === null;
          if (nextHasNoWeight && nextHasNoReps) {
            updatedSets[nextMainSetIdx] = {
              ...nextSet,
              weight: completedWeight,
              reps: completedReps,
            };
          }
        }

        const updatedRoutine: RoutineData = {
          ...currentRoutine,
          exercises: currentRoutine.exercises.map((ex) =>
            ex.id === foundExId
              ? {
                  ...ex,
                  sets: updatedSets,
                }
              : ex,
          ),
        };

        setRoutine(updatedRoutine);
        routineRef.current = updatedRoutine;
        writeJsonAtomic(LIVE_PROGRESS_KEY, updatedRoutine);

        const allWorkoutSetsCompleted = updatedRoutine.exercises.every((ex) =>
          ex.sets.every((s) => s.completed),
        );

        if (!allWorkoutSetsCompleted) {
          const timer = foundExercise
            ? getExerciseRestPreset(foundExercise, exerciseRestPresets, restTimer)
            : restTimer;
          if (timer > 0) {
            startRestTimerRef.current(timer, updatedRoutine);
          } else {
            pushNativeLiveStateRef.current(updatedRoutine, 0, false);
          }
        } else {
          startRestTimerRef.current(0, updatedRoutine);
          pushNativeLiveStateRef.current(updatedRoutine, 0, false);
        }
      } else if (action === "add_30s") {
        const current = readWallClockRestLeft() || 0;
        startRestTimerRef.current(current + 30, undefined, true);
      } else if (action === "skip_rest") {
        startRestTimerRef.current(0);
      }
    };

    const listener = addLiveWorkoutActionListener(handleAction);
    return () => {
      listener.remove();
    };
  }, [mode, exerciseRestPresets, restTimer]);

  // ── Listen for exercises added from ExerciseDetails (both live and edit mode) ──
  useEffect(() => {
    const handleAdd = (e: Event) => {
      const customEvent = e as CustomEvent<ExerciseData>;
      if (!customEvent.detail) return;
      const added = customEvent.detail;
      setRoutine((current) => {
        if (!current) return current;
        return {
          ...current,
          exercises: [...(current.exercises || []), added],
        };
      });
    };
    window.addEventListener("liftlab:live-add-exercise", handleAdd);
    window.addEventListener("liftlab:routine-add-exercise", handleAdd);
    return () => {
      window.removeEventListener("liftlab:live-add-exercise", handleAdd);
      window.removeEventListener("liftlab:routine-add-exercise", handleAdd);
    };
  }, []);

  // Sync when switching to a different initialRoutine.id or transitioning mode
  const prevInitialIdRef = useRef<string | undefined>(initialRoutine?.id);
  const prevModeRef = useRef<"edit" | "live">(mode);
  useEffect(() => {
    const nextId = initialRoutine?.id;
    const idChanged = nextId !== prevInitialIdRef.current && nextId !== routineRef.current?.id;
    const modeChanged = mode !== prevModeRef.current;
    prevInitialIdRef.current = nextId;
    prevModeRef.current = mode;

    if (!idChanged && !modeChanged) return;
    if (mode === "live" && !modeChanged) return;
    if (!initialRoutine) return;

    let rawExercises = initialRoutine.exercises || [];
    if (mode === "live") {
      const saved = readJson<RoutineData | null>(LIVE_PROGRESS_KEY, null);
      const targetId = initialRoutine.id || routineId;
      if (shouldRestoreLiveProgress(saved, targetId)) {
        setRoutine(saved!);
        return;
      }
      rawExercises = rawExercises.map((ex) => ({
        ...ex,
        sets: ex.sets?.map((s) => ({ ...s, completed: false })) || [],
      }));
    } else {
      rawExercises = JSON.parse(JSON.stringify(rawExercises));
    }

    setRoutine({
      id: initialRoutine.id || routineId || crypto.randomUUID(),
      name: initialRoutine.name || "",
      duration: initialRoutine.duration || 60,
      tags: initialRoutine.tags || [],
      exercises: rawExercises,
      scheduledDay: initialRoutine.scheduledDay,
    });
  }, [initialRoutine, mode, routineId]);

  // ── Debounced auto-save & synchronous unmount flush ────────────────────────
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isDirtyRef = useRef<boolean>(false);
  const isInitialMount = useRef<boolean>(true);

  const flushPendingSave = () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (!isDirtyRef.current) return;
    const current = routineRef.current;
    if (!current) return;

    if (mode === "live") {
      writeJsonAtomic(LIVE_PROGRESS_KEY, current);
      if (elapsedRef.current != null) {
        writeJsonSafe(LIVE_ELAPSED_KEY, String(elapsedRef.current));
      }
    } else {
      writeJsonAtomic("liftlab_routine_edit_draft", current);
      onDraftChange?.(current);
    }
    isDirtyRef.current = false;
  };
  const flushPendingSaveRef = useRef(flushPendingSave);
  flushPendingSaveRef.current = flushPendingSave;

  useEffect(() => {
    routineRef.current = routine;
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }

    isDirtyRef.current = true;
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      flushPendingSave();
    }, 200);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, [routine, mode]);

  // Synchronous unmount flush: guarantees any pending dirty state is flushed on unmount
  useEffect(() => {
    return () => {
      flushPendingSaveRef.current();
    };
  }, []);

  // Keep screen awake during live workout
  useEffect(() => {
    if (mode !== "live") return;
    let wakeLockSentinel: any = null;

    const requestWakeLock = async () => {
      try {
        if ("wakeLock" in navigator && document.visibilityState === "visible") {
          wakeLockSentinel = await (navigator as any).wakeLock.request("screen");
        }
      } catch {}
    };

    requestWakeLock();

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        requestWakeLock();
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      if (wakeLockSentinel?.release) {
        wakeLockSentinel.release().catch(() => {});
      }
    };
  }, [mode]);

  // Flush live state immediately on backgrounding or pagehide
  useEffect(() => {
    if (mode !== "live") return;
    const flushNow = () => {
      if (routineRef.current) {
        writeJsonAtomic(LIVE_PROGRESS_KEY, routineRef.current);
      }
      writeJsonSafe(LIVE_ELAPSED_KEY, String(elapsedRef.current));
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flushNow();
      } else {
        pushNativeLiveState(routineRef.current, readWallClockRestLeft());
        void drainPendingLiveWorkoutActions();
      }
    };

    window.addEventListener("pagehide", flushNow);
    window.addEventListener("beforeunload", flushNow);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    let cancelled = false;
    let appStateListener: { remove: () => Promise<void> } | null = null;
    CapacitorApp.addListener("appStateChange", (state) => {
      if (!state.isActive) {
        flushNow();
      } else {
        pushNativeLiveState(routineRef.current, readWallClockRestLeft());
        void drainPendingLiveWorkoutActions();
      }
    }).then((listener) => {
      if (cancelled) {
        void listener.remove();
        return;
      }
      appStateListener = listener;
    }).catch(() => undefined);

    return () => {
      cancelled = true;
      window.removeEventListener("pagehide", flushNow);
      window.removeEventListener("beforeunload", flushNow);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      void appStateListener?.remove();
    };
  }, [mode]);

  // ─────────────────────────────────────────────────────────────────────────

  const [isExerciseModalOpen, setIsExerciseModalOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isFinishConfirmOpen, setIsFinishConfirmOpen] = useState(false);
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  const [warmupModalExercise, setWarmupModalExercise] = useState<ExerciseData | null>(null);
  const warmupDialogRef = useRef<HTMLDivElement>(null);
  const exerciseModalDialogRef = useRef<HTMLDivElement>(null);

  const [isCustomExerciseOpen, setIsCustomExerciseOpen] = useState(false);
  const [exerciseSearch, setExerciseSearch] = useState("");
  const [debouncedExerciseSearch, setDebouncedExerciseSearch] = useState("");
  const [exerciseModalLimit, setExerciseModalLimit] = useState(50);
  const [filterMuscle, setFilterMuscle] = useState<string>("All");
  const [filterEquipment, setFilterEquipment] = useState<string>("All");
  const [isEquipmentFilterOpen, setIsEquipmentFilterOpen] = useState(false);
  const [makingSupersetForId, setMakingSupersetForId] = useState<string | null>(
    null,
  );
  const [replacingExerciseId, setReplacingExerciseId] = useState<string | null>(null);

  const [isPlateCalcOpen, setIsPlateCalcOpen] = useState(false);
  const [isReorderModalOpen, setIsReorderModalOpen] = useState(false);

  // Smooth edge swipe back detection (live_editor only; edit mode is handled by App.tsx subviewSwipe)
  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (mode !== "live") return;
    if (
      isExerciseModalOpen ||
      isCustomExerciseOpen ||
      isPlateCalcOpen ||
      isReorderModalOpen ||
      isFinishConfirmOpen ||
      discardConfirmOpen ||
      warmupModalExercise
    ) {
      return;
    }
    if (e.touches.length === 1) {
      const touch = e.touches[0];
      // Only detect if swipe started near left edge (<= 44px)
      if (touch.clientX <= 44) {
        touchStartXRef.current = touch.clientX;
        touchStartYRef.current = touch.clientY;
      } else {
        touchStartXRef.current = null;
        touchStartYRef.current = null;
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (mode !== "live") {
      touchStartXRef.current = null;
      touchStartYRef.current = null;
      return;
    }
    if (touchStartXRef.current !== null && e.changedTouches.length === 1) {
      const touch = e.changedTouches[0];
      const deltaX = touch.clientX - touchStartXRef.current;
      const deltaY = Math.abs(touch.clientY - (touchStartYRef.current ?? touch.clientY));
      // Left-to-right swipe with horizontal dominance
      if (deltaX > 50 && deltaY < 80) {
        triggerHaptic("light");
        onBack?.();
      }
    }
    touchStartXRef.current = null;
    touchStartYRef.current = null;
  };
  const [plateCalcInitialWeight, setPlateCalcInitialWeight] = useState<number | undefined>(undefined);

  const openPlateCalculator = (ex: ExerciseData) => {
    const topWeight = (ex.sets || []).reduce((max: number, s: SetData) => {
      const w = Number(s.weight) || 0;
      return w > max ? w : max;
    }, 0);
    setPlateCalcInitialWeight(topWeight > 0 ? topWeight : undefined);
    setIsPlateCalcOpen(true);
  };

  const handleGenerateWarmup = (exId: string, customCount?: number) => {
    const ex = (routine?.exercises ?? []).find((e) => e.id === exId);
    if (!ex) return;
    const firstSetWeight = Number(ex.sets[0]?.weight);
    const workingWeight = Number.isFinite(firstSetWeight) && firstSetWeight > 0 ? firstSetWeight : 60;
    const barWeight = getEquipmentBarWeight(ex.equipment, ex.title, unit);

    const count = customCount !== undefined ? customCount : warmupSetsCount;
    const generated = generateWarmupSets(workingWeight, barWeight, ex.equipment, undefined, count);
    const warmupSets: SetData[] = generated.map((wSet) => ({
      id: crypto.randomUUID(),
      weight: wSet.weight,
      reps: wSet.reps,
      completed: false,
      technique: "Warmup",
    }));

    updateExercise(exId, {
      sets: [...warmupSets, ...(ex.sets || [])],
    });

    showToast(t("warmup_sets_generated") || "Riscaldamento pronto", "success");
  };

  // Debounce exercise search to avoid lag on large exercise list
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedExerciseSearch(exerciseSearch), 150);
    return () => clearTimeout(timer);
  }, [exerciseSearch]);

  const openExerciseModal = (supersetId?: string, replaceId?: string) => {
    setExerciseSearch("");
    setDebouncedExerciseSearch("");
    setExerciseModalLimit(50);
    if (replaceId) {
      setReplacingExerciseId(replaceId);
      const oldEx = routine.exercises.find((e) => e.id === replaceId);
      if (oldEx && oldEx.category) {
        setFilterMuscle(oldEx.category);
      } else {
        setFilterMuscle("All");
      }
    } else {
      setReplacingExerciseId(null);
      setFilterMuscle("All");
    }
    setFilterEquipment("All");
    setIsEquipmentFilterOpen(false);
    if (supersetId) setMakingSupersetForId(supersetId);
    setIsExerciseModalOpen(true);
  };

  const closeExerciseModal = () => {
    setIsExerciseModalOpen(false);
    setReplacingExerciseId(null);
    setMakingSupersetForId(null);
    setExerciseSearch("");
    setDebouncedExerciseSearch("");
    setExerciseModalLimit(50);
    setFilterMuscle("All");
    setFilterEquipment("All");
  };

  useBackDismiss(isCustomExerciseOpen, () => setIsCustomExerciseOpen(false));
  useBackDismiss(isExerciseModalOpen, closeExerciseModal);
  useBackDismiss(isEquipmentFilterOpen, () => setIsEquipmentFilterOpen(false));
  useModalDismiss(Boolean(warmupModalExercise), () => setWarmupModalExercise(null));
  useModalFocusTrap(Boolean(warmupModalExercise), warmupDialogRef);
  useModalFocusTrap(isExerciseModalOpen, exerciseModalDialogRef);

  const {
    dragX: exerciseModalDragX,
    scrimOpacity: exerciseModalScrimOpacity,
    swipeStyle: exerciseModalSwipeStyle,
    swipeHandlers: exerciseModalSwipeHandlers,
  } = useAndroidSwipeBack({
    onDismiss: closeExerciseModal,
    enabled: isExerciseModalOpen,
    edgeOnly: false,
  });

  const handleCustomExSave = (ex: any) => {
    try {
      if (onAddCustomExercise) {
        onAddCustomExercise(ex); // persist to offline storage/localStorage
      }
      addExercise(ex); // add to current routine
    } catch (error) {
      console.error("Error saving custom exercise:", error);
    } finally {
      setIsCustomExerciseOpen(false);
    }
  };

  const handleRoutineSave = async () => {
    if (isSaving) return;
    if (mode === "live") {
      const completedRoutine = buildCompletedWorkoutLog(routine);
      if (completedRoutine.exercises.length === 0) {
        showToast(t("complete_one_set_first") || "Complete at least one set before finishing.", "error");
        return;
      }
      // If empty freestyle session, proceed to onSave which prompts the Save-as-Routine modal in App
      if (routineId === "empty" || !routineId) {
        setIsSaving(true);
        try {
          await onSave({ ...routine, duration: getLiveElapsed() });
        } finally {
          setIsSaving(false);
        }
        return;
      }
      setIsFinishConfirmOpen(true);
      return;
    }
    if (!routine.name || !routine.name.trim()) {
      showToast(t("routine_name_required") || "Routine name is required.", "error");
      return;
    }
    if (!routine.exercises || routine.exercises.length === 0) {
      showToast(t("add_at_least_one_exercise") || "Add at least one exercise to save the routine.", "error");
      return;
    }
    setIsSaving(true);
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    isDirtyRef.current = false;
    try {
      await onSave(routine);
    } finally {
      setIsSaving(false);
    }
  };

  const updateName = (e: React.ChangeEvent<HTMLInputElement>) => {
    setRoutine({ ...routine, name: e.target.value });
  };

  const updateScheduledDay = (dayIndex: number) => {
    setRoutine({
      ...routine,
      scheduledDay: (routine.scheduledDay != null && Number(routine.scheduledDay) === dayIndex) ? undefined : dayIndex,
    });
  };

  const addExercise = (exDef: any) => {
    const savedNote = savedExerciseNotes[normalizeExerciseTitle(exDef.title || "")] || "";
    const savedRestTimer = getExerciseRestPreset(exDef, exerciseRestPresets, restTimer);
    const newEx: ExerciseData = {
      id: crypto.randomUUID(),
      title: exDef.title,
      category: exDef.category as any,
      type: exDef.type,
      image: exDef.image,
      notes: savedNote,
      restTimer: savedRestTimer,
      sets: [
        { id: crypto.randomUUID(), weight: "", reps: "", completed: false },
      ],
    };
    if (makingSupersetForId) {
      const parentIdx = routine.exercises.findIndex(
        (e) => e.id === makingSupersetForId,
      );
      if (parentIdx !== -1) {
        const newExercises = [...routine.exercises];
        const parent = newExercises[parentIdx];
        const newSupersetId = parent.supersetId || crypto.randomUUID();
        newExercises[parentIdx] = {
          ...parent,
          technique: "superset",
          supersetId: newSupersetId,
        };
        newEx.technique = "superset";
        newEx.supersetId = newSupersetId;
        newExercises.splice(parentIdx + 1, 0, newEx);
        setRoutine({ ...routine, exercises: newExercises });
      }
      setMakingSupersetForId(null);
    } else if (replacingExerciseId) {
      // Replace exercise but keep sets count
      const idx = routine.exercises.findIndex(e => e.id === replacingExerciseId);
      if (idx !== -1) {
        const oldEx = routine.exercises[idx];
        const newExercises = [...routine.exercises];
        newExercises[idx] = {
          ...newEx,
          id: oldEx.id, // keep the same id
          sets: oldEx.sets.map(s => ({ ...s, completed: false })), // reset completion
        };
        setRoutine({ ...routine, exercises: newExercises });
      }
      setReplacingExerciseId(null);
    } else {
      setRoutine({
        ...routine,
        exercises: [...(routine?.exercises ?? []), newEx],
      });
    }
    closeExerciseModal();
  };

  const duplicateExercise = (id: string) => {
    const ex = (routine?.exercises ?? []).find((e) => e.id === id);
    if (!ex) return;
    const duplicated = {
      ...ex,
      id: crypto.randomUUID(),
      technique: "",
      supersetId: undefined,
      sets: ex.sets.map((s) => ({ ...s, id: crypto.randomUUID() })),
    };
    const newExercises = [...(routine?.exercises ?? [])];
    const idx = newExercises.findIndex((e) => e.id === id);
    newExercises.splice(idx + 1, 0, duplicated);
    setRoutine({ ...routine, exercises: newExercises });
    setActiveMenuId(null);
  };

  const deleteExercise = (id: string) => {
    triggerHaptic("warning");
    const updatedExercises = dissolveSuperset(routine?.exercises ?? [], id).filter(
      (e) => e.id !== id,
    );
    setRoutine({
      ...routine,
      exercises: updatedExercises,
    });
    setActiveMenuId(null);
  };

  const moveExercise = (id: string, dir: "up" | "down") => {
    const exs = routine.exercises ?? [];
    const idx = exs.findIndex((e) => e.id === id);
    if (idx === -1) return;
    const newIdx = dir === "up" ? idx - 1 : idx + 1;
    if (newIdx < 0 || newIdx >= exs.length) return;
    const newExs = [...exs];
    [newExs[idx], newExs[newIdx]] = [newExs[newIdx], newExs[idx]];
    setRoutine({ ...routine, exercises: newExs });
    setActiveMenuId(null);
  };

  const removeSuperset = (exId: string) => {
    setRoutine({
      ...routine,
      exercises: dissolveSuperset(routine?.exercises ?? [], exId),
    });
    setActiveMenuId(null);
  };

  const updateExercise = (id: string, updates: Partial<ExerciseData>) => {
    setRoutine({
      ...routine,
      exercises: (routine?.exercises ?? []).map((ex) =>
        ex.id === id ? { ...ex, ...updates } : ex,
      ),
    });
  };

  const addSet = (exId: string, technique?: string) => {
    const newSet: SetData = {
      id: crypto.randomUUID(),
      weight: "",
      reps: "",
      completed: false,
      technique,
    };
    const ex = (routine?.exercises ?? []).find((e) => e.id === exId);
    if (!ex) return;
    updateExercise(exId, { sets: [...ex.sets, newSet] });
  };

  const updateSet = (
    exId: string,
    setId: string,
    updates: Partial<SetData>,
  ) => {
    lastActiveExerciseIdRef.current = exId;
    const ex = (routine?.exercises ?? []).find((e) => e.id === exId);
    if (!ex) return;
    updateExercise(exId, {
      sets: ex.sets.map((s) => (s.id === setId ? { ...s, ...updates } : s)),
    });
  };

  const deleteSet = (exId: string, setId: string) => {
    const ex = (routine?.exercises ?? []).find((e) => e.id === exId);
    if (!ex) return;
    updateExercise(exId, {
      sets: ex.sets.filter((s) => s.id !== setId),
    });
  };

  const toggleSetCompletion = (
    exId: string,
    setId: string,
    currentCompleted: boolean,
  ) => {
    lastActiveExerciseIdRef.current = exId;
    const activeExercise = (routine?.exercises ?? []).find((ex) => ex.id === exId);
    if (!activeExercise) return;
    const targetSetIdx = activeExercise.sets.findIndex((s) => s.id === setId);
    if (targetSetIdx === -1) return;
    const targetSet = activeExercise.sets[targetSetIdx];

    // Find all attached drop sets immediately following this set
    const attachedDropIndices: number[] = [];
    for (let i = targetSetIdx + 1; i < activeExercise.sets.length; i++) {
      if (activeExercise.sets[i]?.technique === "dropset") {
        attachedDropIndices.push(i);
      } else {
        break;
      }
    }

    if (!currentCompleted) {
      if (!canCompleteSet(targetSet, activeExercise)) {
        showToast(t("complete_set_needs_values") || "Enter weight and reps before completing the set.", "error");
        return;
      }
      for (const dropIdx of attachedDropIndices) {
        const dropSet = activeExercise.sets[dropIdx];
        if (!canCompleteSet(dropSet, activeExercise)) {
          showToast(t("complete_dropset_needs_values") || "Inserisci peso e ripetizioni anche per il drop set prima di completare.", "error");
          return;
        }
      }
    }

    const updatedCompleted = !currentCompleted;
    if (updatedCompleted) {
      triggerHaptic("success");
    } else {
      triggerHaptic("light");
    }

    // Set IDs to update together: main set + all attached drops
    const setIdsToUpdate = new Set([
      setId,
      ...attachedDropIndices.map((i) => activeExercise.sets[i].id),
    ]);

    const updatedSets = (activeExercise?.sets ?? []).map((s) => {
      if (setIdsToUpdate.has(s.id)) {
        return {
          ...s,
          completed: updatedCompleted,
          weight: finalizeLiveNumericInput(s.weight),
          reps: finalizeLiveNumericInput(s.reps),
        };
      }
      return s;
    });

    // Auto-carry forward weight and reps to next main set if next set is empty
    if (updatedCompleted) {
      const nextMainSetIdx = targetSetIdx + attachedDropIndices.length + 1;
      if (nextMainSetIdx < updatedSets.length) {
        const nextSet = updatedSets[nextMainSetIdx];
        const currentSet = updatedSets[targetSetIdx];
        const nextHasNoWeight = nextSet.weight === "" || nextSet.weight === undefined || nextSet.weight === null;
        const nextHasNoReps = nextSet.reps === "" || nextSet.reps === undefined || nextSet.reps === null;
        if (nextHasNoWeight && nextHasNoReps) {
          updatedSets[nextMainSetIdx] = {
            ...nextSet,
            weight: currentSet.weight,
            reps: currentSet.reps,
          };
        }
      }
    }

    const updatedRoutine: RoutineData = {
      ...routine,
      exercises: (routine?.exercises ?? []).map((ex) =>
        ex.id === exId
          ? {
              ...ex,
              sets: updatedSets,
            }
          : ex,
      ),
    };
    setRoutine(updatedRoutine);
    routineRef.current = updatedRoutine;
    if (mode === "live") {
      writeJsonAtomic(LIVE_PROGRESS_KEY, updatedRoutine);
    }
    const allWorkoutSetsCompleted = updatedRoutine.exercises.every((ex) =>
      ex.sets.every((s) => s.completed),
    );
    if (!currentCompleted && mode === "live" && !allWorkoutSetsCompleted) {
      const timer = activeExercise
        ? getExerciseRestPreset(activeExercise, exerciseRestPresets, restTimer)
        : restTimer;
      if (timer > 0) {
        startRestTimer(timer, updatedRoutine);
      }
    }
  };

  const totalWorkoutSets = (routine?.exercises ?? []).reduce(
    (sum, ex) => sum + (ex.sets || []).filter((s, idx) => !(idx > 0 && s.technique === "dropset")).length,
    0,
  );
  const completedWorkoutSets = (routine?.exercises ?? []).reduce(
    (sum, ex) => sum + (ex.sets || []).filter((s, idx) => !(idx > 0 && s.technique === "dropset") && s.completed).length,
    0,
  );
  const workoutProgress =
    totalWorkoutSets > 0
      ? Math.round((completedWorkoutSets / totalWorkoutSets) * 100)
      : 0;

  const exerciseCategoryCounts = useMemo(() => {
    const counts: Record<string, number> = { All: exercises.length };
    for (const ex of exercises) {
      const cat = ex.category || "Other";
      counts[cat] = (counts[cat] || 0) + 1;
    }
    return counts;
  }, [exercises]);

  const modalExerciseResults = useMemo(() => {
    const queryStr = debouncedExerciseSearch.trim();
    return exercises
      .map((ex) => {
        return { ex, score: getExerciseSearchScore(queryStr, ex, t) };
      })
      .filter(({ ex, score }) => {
        const matchesSearch = !queryStr || score > 0;
        const matchesMuscle =
          filterMuscle === "All" ||
          ex.category === filterMuscle ||
          (ex.muscleFocus && ex.muscleFocus.includes(filterMuscle));
        const matchesEquipment = filterEquipment === "All" || ex.equipment === filterEquipment;
        return matchesSearch && matchesMuscle && matchesEquipment;
      })
      .sort((a, b) => b.score - a.score || String(a.ex.title).localeCompare(String(b.ex.title)))
      .map(({ ex }) => ex);
  }, [debouncedExerciseSearch, exercises, filterEquipment, filterMuscle, t]);

  if (!routine) return null;

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className={`app-shell bg-background text-on-surface antialiased min-h-[100dvh] flex flex-col font-[var(--font-body-md)] w-full ${mode === "live" ? "pb-44" : "pb-24"}`}
    >
      {/* TopAppBar */}
      <header className="console-topbar safe-topbar flex justify-between items-center w-full px-margin-mobile md:px-margin-desktop sticky top-0 z-50">
        <div className="flex items-center gap-stack-md">
          <button
            onClick={() => {
              if (mode === "edit") {
                if (debounceTimerRef.current) {
                  clearTimeout(debounceTimerRef.current);
                  debounceTimerRef.current = null;
                }
                isDirtyRef.current = false;
              }
              onBack();
            }}
            aria-label="Go back"
            className="w-10 h-10 rounded-full flex items-center justify-center text-on-surface-variant hover:text-primary hover:bg-white/5 transition-all active:scale-95 cursor-pointer"
          >
            <ArrowLeft className="w-6 h-6" />
          </button>
          <div className="flex flex-col justify-center min-w-0 max-w-[180px] sm:max-w-xs truncate">
            {routine.name ? (
              <>
                <span className="text-[10px] uppercase font-bold tracking-wider text-primary truncate flex items-center gap-1.5">
                  {mode === "live" ? (
                    <>
                      <span className="w-2 h-2 rounded-full bg-[#30D158] animate-pulse shrink-0 inline-block" />
                      {t("active_session") || "Sessione Attiva"}
                    </>
                  ) : (
                    t("edit_routine") || "Routine"
                  )}
                </span>
                <span className="text-sm font-semibold text-on-surface truncate">
                  {routine.name}
                </span>
              </>
            ) : (
              <span className="text-sm font-bold text-on-surface truncate flex items-center gap-1.5">
                {mode === "live" ? (
                  <>
                    <span className="w-2 h-2 rounded-full bg-[#30D158] animate-pulse shrink-0 inline-block" />
                    {t("active_session") || "Sessione Attiva"}
                  </>
                ) : (
                  t("edit_routine") || "Routine"
                )}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-stack-md">
          {mode === "live" && onDiscard && (
            <button
              onClick={() => {
                setDiscardConfirmOpen(true);
              }}
              className="text-error font-bold uppercase hover:bg-error/10 active:scale-95 transition-all tracking-wider px-3 py-2 rounded-full text-[11px] cursor-pointer"
            >
              {t("exit_workout") || "Abbandona"}
            </button>
          )}
          <motion.button
            data-testid={mode === "live" ? "finish-workout-btn" : "save-routine-btn"}
            onClick={handleRoutineSave}
            disabled={isSaving}
            whileTap={reduce ? undefined : { scale: 0.97 }}
            transition={reduce ? reducedFade : pressTransition}
            className={`premium-cta font-black rounded-full uppercase hover:brightness-110 transition-all tracking-wider ${mode === "live" ? "px-4 py-2 text-[11px]" : "px-5 py-2.5 text-sm"} ${isSaving ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
          >
            {isSaving ? (
              <div className="flex items-center gap-2" role="status" aria-label={t("saving") || "Saving..."}>
                <span className="relative flex h-3 w-3 items-center justify-center" aria-hidden="true">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-on-primary-container opacity-40" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-on-primary-container" />
                </span>
                {t("saving") || "Saving..."}
              </div>
            ) : mode === "live" ? (
              t("finish_workout")
            ) : (
              t("save_routine")
            )}
          </motion.button>
        </div>
      </header>

      {/* Main Canvas */}
      <main className="flex-grow p-margin-mobile md:p-margin-desktop max-w-[1280px] mx-auto w-full">
        {/* Routine Header */}
        <div className="mb-stack-lg flex flex-col md:flex-row justify-between items-stretch md:items-start gap-4 premium-panel rounded-2xl p-4 md:p-6 overflow-hidden relative">
          {!isNothing && (
            <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-primary-fixed via-secondary to-primary-fixed opacity-80" />
          )}
          <div className="flex-1 min-w-0">
            <input
              className={`w-full bg-transparent border-none ${isNothing ? "font-doto" : "font-[var(--font-headline-lg)]"} text-[24px] sm:text-[32px] md:text-[34px] font-black text-primary focus:ring-0 p-0 mb-stack-sm outline-none placeholder:text-on-surface-variant/50 uppercase tracking-wide truncate`}
              placeholder={t("routine_name")}
              type="text"
              value={routine.name}
              onChange={updateName}
            />
            <p className={isNothing ? "nothing-bracket-label" : "text-on-surface-variant text-[15px] font-semibold"}>
              {mode === "live"
                ? isNothing ? "[LIVE_INSTRUMENT_MODE]" : t("workout_in_progress")
                : isNothing ? "[ROUTINE_BUILDER]" : t("build_routine")}
            </p>
            {mode === "live" && (
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5 w-full">
                {/* 1. Hero Live Stopwatch */}
                <div className={isNothing ? "bg-[#080808] border border-[#333333] rounded-xl p-3 flex items-center justify-between" : "bg-black/40 border border-[#30D158]/35 rounded-2xl p-3 flex items-center justify-between shadow-[0_4px_16px_rgba(48,209,88,0.1)]"}>
                  <div className="flex flex-col">
                    <span className={isNothing ? "nothing-bracket-label flex items-center gap-1.5 mb-1" : "text-[9px] font-bold uppercase tracking-widest text-[#8E8E93] flex items-center gap-1.5"}>
                      <Clock className={`w-3 h-3 ${isNothing ? "text-[#D71921]" : "text-[#30D158]"}`} strokeWidth={isNothing ? 1.5 : 2} />
                      {isNothing ? "[ELAPSED_TIME]" : (t("time_elapsed") || "Tempo Trascorso")}
                    </span>
                    <LiveStopwatch
                      sessionStartedAt={sessionStartedAt}
                      storageKey={LIVE_ELAPSED_KEY}
                      elapsedRef={elapsedRef}
                      isNothing={isNothing}
                    />
                  </div>
                  <span className={`w-2.5 h-2.5 rounded-full ${isNothing ? "bg-[#D71921]" : "bg-[#30D158]"} animate-pulse`} />
                </div>

                {/* 2. Completed Sets Progress */}
                <div className={isNothing ? "bg-[#080808] border border-[#262626] rounded-xl p-3 flex flex-col justify-between" : "bg-black/40 border border-white/10 rounded-2xl p-3 flex flex-col justify-between"}>
                  <div className="flex items-center justify-between">
                    <span className={isNothing ? "nothing-bracket-label" : "text-[9px] font-bold uppercase tracking-widest text-[#8E8E93]"}>
                      {isNothing ? "[SET_LOG]" : (t("set") || "Serie")}
                    </span>
                    <span className={isNothing ? "font-space-mono text-xs font-bold text-[#D71921]" : "text-xs font-black text-[#30D158]"}>
                      {workoutProgress}%
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between mt-0.5">
                    <span className={`${isNothing ? "hero-metric text-2xl font-bold" : "text-xl font-black tabular-nums"} text-white`}>
                      {completedWorkoutSets} <span className="text-xs text-[#8E8E93] font-normal">/ {totalWorkoutSets}</span>
                    </span>
                  </div>
                  {isNothing ? (
                    <div className="nothing-led-bar h-2 mt-2">
                      {Array.from({ length: 10 }).map((_, idx) => {
                        const threshold = (idx + 1) * 10;
                        return (
                          <div
                            key={idx}
                            className={`nothing-led-seg ${
                              workoutProgress >= threshold
                                ? workoutProgress >= 100 ? "is-red" : "is-filled"
                                : ""
                            }`}
                          />
                        );
                      })}
                    </div>
                  ) : (
                    <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden mt-1.5">
                      <div
                        className="h-full bg-[#30D158] rounded-full transition-all duration-300"
                        style={{ width: `${workoutProgress}%` }}
                      />
                    </div>
                  )}
                </div>

                {/* 3. Rest Timer Status & Steppers */}
                <div className={isNothing ? "bg-[#080808] border border-[#262626] rounded-xl p-3 flex items-center justify-between" : "bg-black/40 border border-white/10 rounded-2xl p-3 flex items-center justify-between"}>
                  <div className="flex flex-col">
                    <span className={isNothing ? "nothing-bracket-label mb-1" : "text-[9px] font-bold uppercase tracking-widest text-[#8E8E93]"}>
                      {isNothing ? "[REST_TIMER]" : (t("rest_timer") || "Recupero")}
                    </span>
                    <span className={`${isNothing ? "hero-metric text-2xl font-bold" : "text-xl font-black tabular-nums mt-0.5"} text-white`}>
                      {activeRestLeft !== null ? formatTime(activeRestLeft) : `${restTimer}s`}
                    </span>
                  </div>
                  <div className={isNothing ? "flex items-center gap-1 bg-[#111111] border border-[#333333] rounded-lg p-0.5" : "flex items-center gap-1 bg-black/60 border border-white/10 rounded-full p-0.5"}>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic("light");
                        setRestTimer?.(Math.max(0, restTimer - 15));
                      }}
                      className="w-7 h-7 rounded-full flex items-center justify-center text-[#8E8E93] hover:text-white hover:bg-white/10 active:scale-95 transition-all cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className={isNothing ? "font-space-mono font-bold text-xs min-w-6 text-center text-white tabular-nums" : "font-bold text-xs min-w-6 text-center text-[#30D158] tabular-nums"}>
                      {restTimer}s
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic("light");
                        setRestTimer?.(restTimer + 15);
                      }}
                      className="w-7 h-7 rounded-full flex items-center justify-center text-[#8E8E93] hover:text-white hover:bg-white/10 active:scale-95 transition-all cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            )}
            {mode !== "live" && (
              <div className="flex flex-row flex-wrap gap-stack-lg mt-4">
                <div className="flex flex-col gap-2">
                  <span className="text-[10px] font-bold text-primary uppercase tracking-widest">
                    {t("schedule_day")}
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {["mo", "tu", "we", "th", "fr", "sa", "su"].map(
                      (dayKey, dIdx) => (
                        <button
                          key={dIdx}
                          onClick={() => updateScheduledDay(dIdx)}
                          className={`w-10 h-10 rounded-xl border flex items-center justify-center text-xs font-black transition-all cursor-pointer ${
                            (routine.scheduledDay != null && Number(routine.scheduledDay) === dIdx)
                              ? "premium-cta border-transparent scale-105"
                              : "bg-surface border-surface-variant text-on-surface-variant hover:border-primary-fixed/60 hover:bg-white/5"
                          }`}
                        >
                          {t(dayKey)}
                        </button>
                      ),
                    )}
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <span className="text-[10px] font-bold text-primary uppercase tracking-widest">
                    {t("rest_timer")}
                  </span>
                  <div className="flex items-center gap-3 bg-black/30 border border-white/10 rounded-full h-10 px-1">
                    <button
                      onClick={() =>
                        setRestTimer?.(Math.max(0, restTimer - 15))
                      }
                      className="w-8 h-8 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-white/10 transition-colors cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="font-bold text-sm w-8 text-center text-primary">
                      {restTimer}s
                    </span>
                    <button
                      onClick={() => setRestTimer?.(restTimer + 15)}
                      className="w-8 h-8 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-white/10 transition-colors cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

        </div>

        {/* Exercise List */}
        {wasRestored && (
          <div
            data-testid="recovered-banner"
            className="mx-margin-mobile mb-2 px-4 py-2.5 bg-amber-500/15 border border-amber-500/30 rounded-xl flex items-center gap-2 text-amber-400"
          >
            <RefreshCw className="w-4 h-4 flex-shrink-0" />
            <span className="text-xs font-bold">{t("session_recovered") || "Session recovered after crash — check your sets"}</span>
          </div>
        )}
        {mode === "live" && workoutLogs.length === 0 && !isGuideDismissed && (
          <div className="mx-margin-mobile md:mx-margin-desktop mb-4 p-4 rounded-2xl bg-[#141417] border border-[#30D158]/35 shadow-[0_8px_24px_rgba(48,209,88,0.15),inset_0_1px_0_rgba(255,255,255,0.06)] relative flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#30D158]" />
                <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                  {t("workout_guide_title") || "Come registrare la sessione"}
                </h4>
              </div>
              <button
                onClick={handleDismissGuide}
                className="text-[#8E8E93] hover:text-white text-xs font-semibold px-2.5 py-1 rounded-full bg-white/5 hover:bg-white/10 transition-colors"
              >
                {t("got_it") || "Ho capito"}
              </button>
            </div>
            <ul className="text-xs text-[#8E8E93] space-y-1 pl-1">
              <li>• <strong>{unit}</strong> e <strong>{t("reps_upper") || "RIPET."}</strong>: inserisci i valori per ogni serie completata.</li>
              <li>• <strong>Numero serie (1, 2...)</strong>: tocca per segnarla come completata e avviare il recupero.</li>
              <li>• <strong>{t("previous") || "Prec."}</strong>: mostra i tuoi carichi passati per confrontare i progressi.</li>
            </ul>
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-stack-lg relative">
          {(function () {
            const groups: any[][] = [];
            let currentGroup: any[] = [];
            (routine?.exercises || []).forEach((ex: any) => {
              if (currentGroup.length === 0) {
                currentGroup.push(ex);
              } else {
                const lastEx = currentGroup[currentGroup.length - 1];
                if (ex.supersetId && lastEx.supersetId === ex.supersetId) {
                  currentGroup.push(ex);
                } else {
                  groups.push(currentGroup);
                  currentGroup = [ex];
                }
              }
            });
            if (currentGroup.length > 0) {
              groups.push(currentGroup);
            }
            return groups.map((group, groupIdx) => {
              if (group.length > 1) {
                const maxRounds = Math.max(...group.map((e) => e.sets?.length || 0));
                return (
                  <div
                    key={`superset-group-${groupIdx}`}
                    className="md:col-span-12 relative w-full"
                  >
                    <div className="apple-glass-card rounded-3xl p-4 md:p-6 relative border border-[#30D158]/35 bg-gradient-to-b from-[#1C201D] via-[#16171A] to-[#121315] shadow-[0_16px_50px_rgba(0,0,0,0.5)]">
                      {/* Superset Top Header */}
                      <div className="flex items-center justify-between pb-3 mb-4 border-b border-white/10 flex-wrap gap-2">
                        <div className="flex items-center gap-2">
                          <span className="px-3 py-1 rounded-full bg-[#30D158]/20 border border-[#30D158]/40 text-[#30D158] text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm">
                            <LinkIcon className="w-3.5 h-3.5" />
                            {t("superset")} • {group.map((_, i) => `A${i + 1}`).join(" + ")}
                          </span>
                          <span className="text-xs text-white/80 font-bold truncate max-w-[220px] sm:max-w-md">
                            {group.map((e) => t(e.title) || e.title).join(" + ")}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => removeSuperset(group[0].id)}
                            className="text-xs font-semibold text-[#8E8E93] hover:text-white px-3 py-1.5 rounded-full bg-white/5 hover:bg-white/10 transition-colors cursor-pointer border border-white/5"
                          >
                            {t("remove_from_superset") || "Separa"}
                          </button>
                        </div>
                      </div>

                      {/* Bento Exercise Cards */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 mb-5">
                        {group.map((ex, exIdx) => {
                          const labelLetter = `A${exIdx + 1}`;
                          return (
                            <div
                              key={ex.id}
                              className="bg-black/50 border border-white/10 hover:border-[#30D158]/40 rounded-2xl p-3.5 flex flex-col justify-between gap-3 shadow-inner transition-all"
                            >
                              <div className="flex items-start gap-3">
                                {/* Large GIF / Animation Box */}
                                <button
                                  type="button"
                                  onClick={() => {
                                    triggerHaptic("light");
                                    onOpenDetail?.(ex);
                                  }}
                                  className="w-16 h-16 sm:w-20 sm:h-20 bg-black/70 rounded-2xl overflow-hidden shrink-0 border border-white/15 cursor-pointer hover:border-[#30D158]/60 transition-all shadow-md group relative"
                                  title={t("view_exercise_details") || "Dettagli esercizio"}
                                >
                                  <ExerciseMedia exercise={ex} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                                  <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-lg bg-black/90 text-[#30D158] font-black text-xs border border-[#30D158]/40 shadow-sm">
                                    {labelLetter}
                                  </span>
                                </button>

                                <div className="flex-1 min-w-0">
                                  <h4 className="text-sm sm:text-base font-extrabold text-white leading-tight break-words">
                                    {t(ex.title) || ex.title}
                                  </h4>
                                  <div className="flex items-center gap-1.5 mt-1 text-[11px] font-bold">
                                    <span className="text-[#30D158] uppercase tracking-wider text-[10px]">
                                      {ex.category || "General"}
                                    </span>
                                    {ex.equipment && (
                                      <>
                                        <span className="text-white/20">•</span>
                                        <span className="text-[#8E8E93] text-[10px]">{ex.equipment}</span>
                                      </>
                                    )}
                                  </div>

                                  {/* Quick Toolbar */}
                                  <div className="flex items-center gap-1.5 mt-2.5 flex-wrap">
                                    {usesWeightPlates(ex) && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          triggerHaptic("light");
                                          openPlateCalculator(ex);
                                        }}
                                        className="h-7 px-2.5 rounded-lg bg-white/5 hover:bg-white/10 active:scale-95 text-[#8E8E93] hover:text-white flex items-center gap-1 text-[10px] font-bold border border-white/8 cursor-pointer"
                                      >
                                        <Disc className="w-3 h-3 text-[#30D158]" />
                                        <span>Dischi</span>
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        triggerHaptic("light");
                                        setWarmupModalExercise(ex);
                                      }}
                                      className="h-7 px-2.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 active:scale-95 text-amber-400 flex items-center gap-1 text-[10px] font-bold border border-amber-500/20 cursor-pointer"
                                    >
                                      <Flame className="w-3 h-3" />
                                      <span>Warmup</span>
                                    </button>
                                    <div className="relative">
                                      <button
                                        type="button"
                                        onClick={() => setActiveMenuId(activeMenuId === ex.id ? null : ex.id)}
                                        className="h-7 w-7 rounded-lg bg-white/5 hover:bg-white/10 active:scale-95 text-[#8E8E93] hover:text-white flex items-center justify-center border border-white/8 cursor-pointer transition-colors"
                                        aria-label="Opzioni esercizio superset"
                                        title="Altre opzioni"
                                      >
                                        <MoreVertical className="w-3.5 h-3.5" />
                                      </button>
                                      {activeMenuId === ex.id && (
                                        <>
                                          <div
                                            className="fixed inset-0 z-[100]"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setActiveMenuId(null);
                                            }}
                                          />
                                          <div className="absolute right-0 top-full mt-2 w-56 bg-[#18181b] border border-white/15 rounded-xl shadow-[0_20px_50px_rgba(0,0,0,1)] z-[101] overflow-hidden animate-in fade-in zoom-in duration-150">
                                            <button
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                openExerciseModal(undefined, ex.id);
                                                setActiveMenuId(null);
                                              }}
                                              className="w-full text-left px-4 py-3 text-xs font-bold text-white hover:bg-white/10 flex items-center gap-2.5 cursor-pointer transition-colors"
                                            >
                                              <RefreshCw className="w-4 h-4 text-[#0A84FF]" />
                                              <span>{t("replace_exercise") || "Sostituisci Esercizio"}</span>
                                            </button>
                                            <button
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                triggerHaptic("light");
                                                setIsReorderModalOpen(true);
                                                setActiveMenuId(null);
                                              }}
                                              className="w-full text-left px-4 py-3 text-xs font-bold text-white hover:bg-white/10 flex items-center gap-2.5 cursor-pointer transition-colors border-t border-white/5"
                                            >
                                              <ListOrdered className="w-4 h-4 text-[#30D158]" />
                                              <span>{t("reorder_exercises") || "Riordina / Sposta"}</span>
                                            </button>
                                            <button
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                removeSuperset(ex.id);
                                                setActiveMenuId(null);
                                              }}
                                              className="w-full text-left px-4 py-3 text-xs font-bold text-white hover:bg-white/10 flex items-center gap-2.5 cursor-pointer transition-colors border-t border-white/5"
                                            >
                                              <LinkIcon className="w-4 h-4 text-[#30D158]" />
                                              <span>{t("remove_from_superset") || "Separa da Superset"}</span>
                                            </button>
                                            <button
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                duplicateExercise(ex.id);
                                                setActiveMenuId(null);
                                              }}
                                              className="w-full text-left px-4 py-3 text-xs font-bold text-white hover:bg-white/10 flex items-center gap-2 cursor-pointer transition-colors border-t border-white/5"
                                            >
                                              <Copy className="w-4 h-4 text-[#8E8E93]" />
                                              <span>{t("duplicate") || "Duplica"}</span>
                                            </button>
                                            <button
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                deleteExercise(ex.id);
                                                setActiveMenuId(null);
                                              }}
                                              className="w-full text-left px-4 py-3 text-xs font-bold text-[#FF453A] hover:bg-[#FF453A]/10 flex items-center gap-2.5 cursor-pointer transition-colors border-t border-white/5"
                                            >
                                              <Trash2 className="w-4 h-4" />
                                              <span>{t("delete") || "Elimina Esercizio"}</span>
                                            </button>
                                          </div>
                                        </>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </div>

                              {/* Exercise-specific Note preview/input */}
                              <div className="pt-2 border-t border-white/6">
                                <input
                                  type="text"
                                  value={ex.notes || ""}
                                  onChange={(e) => updateExercise(ex.id, { notes: e.target.value })}
                                  placeholder={`Note per ${labelLetter}...`}
                                  className="w-full bg-white/4 border border-white/8 focus:border-[#30D158]/50 rounded-xl px-2.5 py-1.5 text-xs text-white placeholder:text-[#8E8E93]/50 outline-none transition-all"
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Round by Round Paired Rows */}
                      <div className="space-y-4 mb-4">
                        {Array.from({ length: maxRounds }).map((_, rIdx) => {
                          return (
                            <div
                              key={`round-${rIdx}`}
                              className="bg-black/30 border border-white/8 rounded-2xl p-3 sm:p-4 space-y-2.5 shadow-inner"
                            >
                              <div className="flex items-center justify-between text-xs font-black uppercase tracking-wider text-[#30D158] pb-1 border-b border-white/6">
                                <span>{t("superset_round") || "Giro"} {rIdx + 1}</span>
                                <span className="text-[10px] text-[#8E8E93] font-normal normal-case">
                                  {group.map((_, i) => `A${i + 1}`).join(" ➔ ")}
                                </span>
                              </div>

                              {group.map((ex, exIdx) => {
                                const set = ex.sets[rIdx];
                                if (!set) return null;
                                const labelLetter = `A${exIdx + 1}`;

                                return (
                                  <div
                                    key={set.id}
                                    className={`grid grid-cols-12 gap-2 items-center p-2 rounded-xl transition-all duration-150 border ${
                                      set.completed
                                        ? "bg-[#30D158]/10 border-[#30D158]/40 shadow-sm"
                                        : "bg-black/40 border-white/6"
                                    }`}
                                  >
                                    {/* Set Badge & Ex tag */}
                                    <div className="col-span-3 sm:col-span-2 flex items-center gap-1.5">
                                      <span className="px-1.5 py-0.5 rounded-md bg-[#30D158]/20 text-[#30D158] text-[10px] font-black shrink-0">
                                        {labelLetter}
                                      </span>
                                      {mode === "live" ? (
                                        <motion.button
                                          type="button"
                                          onClick={() => toggleSetCompletion(ex.id, set.id, set.completed)}
                                          whileTap={reduce || isNothing ? undefined : { scale: 0.97 }}
                                          transition={reduce ? reducedFade : isNothing ? NOTHING_TRANSITIONS.micro : pressTransition}
                                          className={`w-8 h-8 ${isNothing ? "rounded-lg" : "rounded-xl"} flex items-center justify-center shrink-0 cursor-pointer select-none transition-all ${
                                            set.completed
                                              ? isNothing
                                                ? "bg-white text-black font-extrabold"
                                                : "bg-[#30D158] text-black font-extrabold shadow-sm"
                                              : isNothing
                                                ? "bg-[#161616] border border-[#333333] text-[#E8E8E8] hover:border-white"
                                                : "bg-white/6 border border-white/10 text-white/80 hover:bg-white/10"
                                          }`}
                                        >
                                          {set.completed ? (
                                            <Check className="w-4 h-4 stroke-[3]" />
                                          ) : (
                                            <span className="text-xs font-bold">{rIdx + 1}</span>
                                          )}
                                        </motion.button>
                                      ) : (
                                        <span className="w-8 h-8 rounded-xl bg-white/5 border border-white/10 text-white text-xs font-bold flex items-center justify-center shrink-0">
                                          {rIdx + 1}
                                        </span>
                                      )}
                                    </div>

                                    {/* Previous Performance */}
                                    <div className="col-span-2 text-center hidden sm:flex flex-col items-center justify-center">
                                      {(() => {
                                        const prev = prevSetsMap[ex.id]?.[rIdx];
                                        if (prev?.weight && prev?.reps) {
                                          return (
                                            <span className="text-[11px] font-bold text-[#8E8E93] tabular-nums">
                                              {prev.weight}×{prev.reps}
                                            </span>
                                          );
                                        }
                                        return <span className="text-[10px] text-[#8E8E93]/60">—</span>;
                                      })()}
                                    </div>

                                    {/* Weight Input */}
                                    <div className="col-span-4 sm:col-span-3 relative flex items-center">
                                      <input
                                        className="w-full bg-[#18191e] border border-white/10 rounded-xl text-white text-center h-10 py-1.5 px-2 text-sm font-extrabold tabular-nums tracking-tight focus:border-[#30D158] focus:outline-none transition-all shadow-inner"
                                        placeholder={isBodyweightExercise(ex) ? "BW" : unit}
                                        type="text"
                                        inputMode="decimal"
                                        value={set.weight === "" || set.weight === undefined ? "" : String(set.weight)}
                                        onFocus={(e) => e.target.select()}
                                        onChange={(e) => updateSet(ex.id, set.id, { weight: e.target.value })}
                                        onBlur={(e) => updateSet(ex.id, set.id, { weight: finalizeLiveNumericInput(e.target.value) })}
                                      />
                                    </div>

                                    {/* Reps Input */}
                                    <div className="col-span-4 sm:col-span-3 relative flex items-center">
                                      <input
                                        className="w-full bg-[#18191e] border border-white/10 rounded-xl text-white text-center h-10 py-1.5 px-2 text-sm font-extrabold tabular-nums tracking-tight focus:border-[#30D158] focus:outline-none transition-all shadow-inner"
                                        placeholder={isTimedExercise(ex) ? "Secs" : (t("reps_upper") || "Ripet.")}
                                        type="text"
                                        inputMode="numeric"
                                        value={set.reps === "" || set.reps === undefined ? "" : String(set.reps)}
                                        onFocus={(e) => e.target.select()}
                                        onChange={(e) => updateSet(ex.id, set.id, { reps: e.target.value })}
                                        onBlur={(e) => updateSet(ex.id, set.id, { reps: finalizeLiveNumericInput(e.target.value) })}
                                      />
                                    </div>

                                    {/* Delete Set */}
                                    <div className="col-span-1 flex justify-center text-error">
                                      <button
                                        type="button"
                                        onClick={() => deleteSet(ex.id, set.id)}
                                        className="p-1.5 hover:bg-error/10 active:scale-90 transition-all rounded-lg cursor-pointer"
                                        title="Delete Set"
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          );
                        })}
                      </div>

                      {/* Superset Bento Controls: Round Rest Timer & Actions */}
                      <div className="mt-4 pt-3 border-t border-white/8 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-black/30 p-3 rounded-2xl border border-white/6">
                        {/* Rest Timer Stepper */}
                        <div className="flex items-center justify-between sm:justify-start gap-2.5">
                          <div className="flex items-center gap-2 text-on-surface-variant">
                            <Clock className="w-4 h-4 text-[#30D158]" />
                            <span className="text-[10px] font-black uppercase tracking-widest text-[#8E8E93]">
                              {t("exercise_rest") || "Recupero tra i giri"}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <motion.button
                              whileTap={reduce ? undefined : { scale: 0.97 }}
                              transition={reduce ? reducedFade : pressTransition}
                              onClick={() => {
                                const currentRest = getExerciseRestPreset(group[0], exerciseRestPresets, restTimer);
                                const next = Math.max(0, currentRest - 15);
                                group.forEach((e) => {
                                  updateExercise(e.id, { restTimer: next });
                                  onSaveExerciseRestPreset?.(e.title, next);
                                });
                              }}
                              className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/10 flex items-center justify-center text-white/80 cursor-pointer border border-white/8"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </motion.button>
                            <span className="w-12 text-center text-[#30D158] font-black text-xs tabular-nums">
                              {getExerciseRestPreset(group[0], exerciseRestPresets, restTimer)}s
                            </span>
                            <motion.button
                              whileTap={reduce ? undefined : { scale: 0.97 }}
                              transition={reduce ? reducedFade : pressTransition}
                              onClick={() => {
                                const currentRest = getExerciseRestPreset(group[0], exerciseRestPresets, restTimer);
                                const next = currentRest + 15;
                                group.forEach((e) => {
                                  updateExercise(e.id, { restTimer: next });
                                  onSaveExerciseRestPreset?.(e.title, next);
                                });
                              }}
                              className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/10 flex items-center justify-center text-white/80 cursor-pointer border border-white/8"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </motion.button>
                          </div>
                        </div>

                        {/* Add Round / Add Set Actions */}
                        <div className="flex items-center gap-2 flex-wrap justify-end">
                          <motion.button
                            whileTap={reduce ? undefined : { scale: 0.97 }}
                            transition={reduce ? reducedFade : pressTransition}
                            onClick={() => {
                              group.forEach((ex) => addSet(ex.id));
                            }}
                            className="text-xs font-bold text-black bg-[#30D158] hover:brightness-110 flex items-center gap-1.5 px-3.5 py-2 rounded-xl cursor-pointer shadow-sm"
                          >
                            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                            {t("add_superset_round") || "Aggiungi Giro"}
                          </motion.button>

                          {group.map((ex, exIdx) => (
                            <button
                              key={ex.id}
                              type="button"
                              onClick={() => addSet(ex.id)}
                              className="text-xs font-semibold text-[#8E8E93] hover:text-white bg-white/5 hover:bg-white/10 px-2.5 py-2 rounded-xl cursor-pointer border border-white/5"
                            >
                              + {t("add_set") || "Serie"} A{exIdx + 1}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={`group-${groupIdx}`}
                  className="md:col-span-12 flex flex-col gap-4 relative"
                >
                  {group.map((ex, idx) => (
                  <motion.div
                    key={ex.id}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.16, ease: "easeOut" }}
                    className="relative z-10 w-full"
                  >
                    <div className="apple-glass-card rounded-3xl p-stack-lg relative transition-all duration-200 hover:border-white/20 hover:shadow-[0_18px_45px_rgba(0,0,0,0.28)]">
                      {/* Exercise Header */}
                      <div className="mb-stack-md flex flex-col gap-3">
                        {/* Row 1: Full-width Exercise Header (NO TRUNCATION) */}
                        <div className="flex items-start gap-3 w-full">
                          <button
                            type="button"
                            onClick={() => {
                              triggerHaptic("light");
                              onOpenDetail?.(ex);
                            }}
                            className="w-14 h-14 bg-black/40 flex items-center justify-center rounded-2xl border border-white/10 shrink-0 overflow-hidden cursor-pointer hover:border-[#30D158]/50 transition-colors active:scale-95 shadow-sm"
                            title={t("view_exercise_details") || "Dettagli esercizio"}
                            aria-label={`Visualizza dettagli per ${ex.title}`}
                          >
                            <ExerciseMedia exercise={ex} className="w-full h-full object-cover" />
                          </button>

                          <div className="flex-1 min-w-0">
                            {mode === "live" ? (
                              <h3 className="font-extrabold text-base sm:text-lg text-white leading-tight break-words tracking-tight">
                                {t(ex.title) || ex.title}
                              </h3>
                            ) : (
                              <input
                                className="font-extrabold text-base sm:text-lg bg-transparent border-b border-transparent focus:border-[#30D158]/60 text-white leading-tight break-words tracking-tight outline-none w-full"
                                value={t(ex.title)}
                                onChange={(e) =>
                                  updateExercise(ex.id, { title: e.target.value })
                                }
                                placeholder={t("exercise_name") || "Exercise Name"}
                              />
                            )}
                            <div className="flex items-center gap-2 mt-1 text-xs font-bold">
                              <span className="text-[#30D158] uppercase tracking-wider text-[11px]">
                                {ex.category || "General"}
                              </span>
                              <span className="text-white/20">•</span>
                              <span className="text-[#8E8E93] text-[11px] font-sans font-semibold tabular-nums">
                                ⏱ {getExerciseRestPreset(ex, exerciseRestPresets, restTimer)}s rest
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Row 2: Dedicated Command Toolbar placed underneath */}
                        <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-white/6 w-full">
                          <div className="flex items-center gap-1.5">
                            {usesWeightPlates(ex) && (
                              <button
                                type="button"
                                onClick={() => {
                                  triggerHaptic("light");
                                  openPlateCalculator(ex);
                                }}
                                className="h-8 px-2.5 rounded-xl bg-white/5 hover:bg-white/10 active:scale-95 transition-all flex items-center gap-1.5 text-xs font-semibold text-white/90 border border-white/8 cursor-pointer"
                                title={t("plate_calculator") || "Calcola dischi"}
                              >
                                <Disc className="w-3.5 h-3.5 text-[#30D158]" />
                                <span className="text-[11px] font-bold">Dischi</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                triggerHaptic("light");
                                setWarmupModalExercise(ex);
                              }}
                              className="h-8 px-2.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 active:scale-95 transition-all flex items-center gap-1.5 text-xs font-semibold text-amber-400 border border-amber-500/20 cursor-pointer"
                              title={t("warmup") || "Riscaldamento"}
                            >
                              <Flame className="w-3.5 h-3.5" />
                              <span className="text-[11px] font-bold">Warmup</span>
                            </button>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openExerciseModal(undefined, ex.id)}
                              className="w-8 h-8 rounded-lg flex items-center justify-center text-[#8E8E93] hover:text-[#0A84FF] hover:bg-white/5 active:scale-90 transition-all cursor-pointer"
                              title="Sostituisci esercizio"
                              aria-label="Replace exercise"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                            </button>
                            <div className="relative">
                              <button
                                type="button"
                                onClick={() =>
                                  setActiveMenuId(activeMenuId === ex.id ? null : ex.id)
                                }
                                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#8E8E93] hover:text-white hover:bg-white/5 active:scale-90 transition-all cursor-pointer"
                                aria-label="Exercise options"
                              >
                                <MoreVertical className="w-4 h-4" />
                              </button>
                              {activeMenuId === ex.id && (
                                <>
                                  <div
                                    className="fixed inset-0 z-[100]"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setActiveMenuId(null);
                                    }}
                                  />
                                  <div className="absolute right-0 top-full mt-2 w-56 bg-[#18181b] border border-white/15 rounded-xl shadow-[0_20px_50px_rgba(0,0,0,1)] z-[101] overflow-hidden animate-in fade-in zoom-in duration-150">
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        triggerHaptic("light");
                                        setIsReorderModalOpen(true);
                                        setActiveMenuId(null);
                                      }}
                                      className="w-full text-left px-4 py-3 text-xs font-bold text-white hover:bg-white/10 flex items-center gap-2.5 cursor-pointer transition-colors"
                                    >
                                      <ListOrdered className="w-4 h-4 text-[#30D158]" />
                                      <span>{t("reorder_exercises") || "Riordina / Sposta"}</span>
                                    </button>
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        if (ex.technique === "superset") {
                                          removeSuperset(ex.id);
                                        } else {
                                          openExerciseModal(ex.id);
                                        }
                                        setActiveMenuId(null);
                                      }}
                                      className="w-full text-left px-4 py-3 text-xs font-bold text-white hover:bg-white/10 flex items-center gap-2.5 cursor-pointer transition-colors border-t border-white/5"
                                    >
                                      <LinkIcon className={`w-4 h-4 ${ex.technique === "superset" ? "text-[#30D158]" : "text-[#8E8E93]"}`} />
                                      <span>{ex.technique === "superset"
                                        ? (t("remove_from_superset") || "Separa da Superset")
                                        : (t("make_superset") || "Crea Superset")}</span>
                                    </button>
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        duplicateExercise(ex.id);
                                        setActiveMenuId(null);
                                      }}
                                      className="w-full text-left px-4 py-3 text-xs font-bold text-white hover:bg-white/10 flex items-center gap-2 cursor-pointer transition-colors border-t border-white/5"
                                    >
                                      <Copy className="w-4 h-4 text-[#8E8E93]" />
                                      {t("duplicate") || "Duplica"}
                                    </button>
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        deleteExercise(ex.id);
                                        setActiveMenuId(null);
                                      }}
                                      className="w-full text-left px-4 py-3 text-xs font-bold text-[#FF453A] hover:bg-[#FF453A]/10 flex items-center gap-2 cursor-pointer transition-colors border-t border-white/5"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                      {t("delete") || "Elimina Esercizio"}
                                    </button>
                                  </div>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Sets Header */}
                      <div className="grid grid-cols-12 gap-2 mb-2 text-on-surface-variant text-[11px] uppercase tracking-wider px-2">
                        <div className="col-span-2 text-center font-bold">
                          {t("set")}
                        </div>
                        <div className="col-span-2 text-center font-bold">
                          {t("previous")}
                        </div>
                        <div className={`${showRpe ? "col-span-3" : "col-span-4"} text-center font-bold`}>
                          {unit}
                        </div>
                        <div className={`${showRpe ? "col-span-2" : "col-span-3"} text-center font-bold`}>
                          {isTimedExercise(ex) ? "Secs" : (t("reps_upper") || t("reps"))}
                        </div>
                        {showRpe && (
                          <div className="col-span-2 text-center font-bold">
                            RPE
                          </div>
                        )}
                        <div className="col-span-1 text-center"></div>
                      </div>

                      {/* Set Rows */}
                      <div className="space-y-2 relative">
                        {(() => {
                          let mainSetCounter = 0;
                          const setNumberMap = ex.sets.map((s: any, idx: number) => {
                            const isAttached = idx > 0 && s.technique === "dropset";
                            if (!isAttached) {
                              mainSetCounter += 1;
                            }
                            return mainSetCounter;
                          });

                          return ex.sets.map((set: any, sIdx: number) => {
                            const isDropSet = set.technique === "dropset";
                            const isCluster = set.technique === "cluster";
                            const isAttachedChild = sIdx > 0 && isDropSet;
                            const nextIsAttachedChild = (sIdx + 1 < ex.sets.length) && ex.sets[sIdx + 1]?.technique === "dropset";
                            const displaySetNumber = setNumberMap[sIdx];

                            return (
                              <div key={set.id} className="relative">
                                {isAttachedChild && (
                                  <div className="absolute -top-3 left-6 z-10 flex flex-col items-center opacity-80 pointer-events-none">
                                    <div className="w-0.5 h-3 bg-primary-fixed" />
                                    <div className="w-2 h-2 border-r-2 border-b-2 border-primary-fixed rotate-45 -translate-y-1" />
                                  </div>
                                )}
                                <div
                                  className={`grid grid-cols-12 gap-2 items-center p-2.5 transition-all duration-150 border gpu-accelerated ${
                                    set.completed
                                      ? isNothing
                                        ? "bg-[#161616] border-[#D71921]"
                                        : "bg-[#30D158]/10 border-[#30D158]/40 shadow-sm"
                                      : isNothing
                                        ? `bg-[#080808] border-[#262626] ${isAttachedChild ? "border-t-[#333333]" : ""}`
                                        : `bg-black/30 border-white/8 ${isAttachedChild ? "bg-white/[0.02] border-t-[#30D158]/20" : ""}`
                                  } ${isAttachedChild ? "-mt-2 rounded-t-none rounded-b-2xl border-t-0" : nextIsAttachedChild ? "rounded-t-2xl rounded-b-none" : "rounded-2xl"}`}
                                >
                                  <div className="col-span-2 flex flex-col items-center justify-center relative">
                                    {isAttachedChild ? (
                                      <div
                                        className={`w-10 h-10 min-w-[40px] min-h-[40px] ${isNothing ? "rounded-lg" : "rounded-2xl"} flex flex-col items-center justify-center relative transition-all duration-150 select-none ${
                                          set.completed
                                            ? isNothing
                                              ? "bg-white text-black border border-white"
                                              : "bg-[#30D158]/20 border border-[#30D158]/50 text-[#30D158] shadow-[0_0_12px_rgba(48,209,88,0.25)]"
                                            : isNothing
                                              ? "bg-[#161616] border border-dashed border-[#333333] text-[#999999]"
                                              : "bg-white/4 border border-dashed border-primary-fixed/30 text-primary-fixed"
                                        }`}
                                        title="Drop set collegato alla serie principale"
                                      >
                                        {set.completed ? (
                                          <Check className={`w-4 h-4 ${isNothing ? "text-black" : "text-[#30D158]"} stroke-[2.5]`} />
                                        ) : (
                                          <span className={`text-xs font-black ${isNothing ? "text-[#999999]" : "text-primary-fixed"} leading-none`}>↳</span>
                                        )}
                                        <span className="text-[7.5px] font-black uppercase tracking-wider leading-none mt-0.5">
                                          DROP
                                        </span>
                                      </div>
                                    ) : mode === "live" ? (
                                      <motion.button
                                        type="button"
                                        onClick={() => toggleSetCompletion(ex.id, set.id, set.completed)}
                                        whileTap={reduce || isNothing ? undefined : { scale: 0.97 }}
                                        transition={reduce ? reducedFade : isNothing ? NOTHING_TRANSITIONS.micro : pressTransition}
                                        className={`w-10 h-10 min-w-[40px] min-h-[40px] ${isNothing ? "rounded-lg" : "rounded-2xl shadow-sm"} flex items-center justify-center relative overflow-hidden cursor-pointer select-none ${
                                          set.completed
                                            ? isNothing
                                              ? "bg-white text-black font-extrabold"
                                              : "bg-[#30D158] text-black font-extrabold shadow-[0_2px_14px_rgba(48,209,88,0.45)]"
                                            : isNothing
                                              ? "bg-[#161616] border border-[#333333] text-[#E8E8E8] hover:border-white"
                                              : "bg-white/6 border border-white/10 text-[#8E8E93] hover:bg-white/10 hover:text-white hover:border-[#30D158]/40"
                                        }`}
                                        aria-label={`Toggle set ${displaySetNumber} completion`}
                                      >
                                        {set.completed ? (
                                          <Check className="w-5 h-5 relative z-10 text-black stroke-[2.8]" />
                                        ) : (
                                          <span className="text-sm font-extrabold text-white/90 tabular-nums">
                                            {displaySetNumber}
                                          </span>
                                        )}
                                      </motion.button>
                                    ) : (
                                      <div className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-2xl bg-white/5 border border-white/10 text-white text-xs font-bold flex items-center justify-center tabular-nums">
                                        {displaySetNumber}
                                      </div>
                                    )}
                                    {isDropSet && !isAttachedChild && (
                                      <span className="text-[7.5px] font-black uppercase tracking-wider text-primary-fixed text-center leading-none mt-1">
                                        DROP
                                      </span>
                                    )}
                                    {isCluster && (
                                      <span className="text-[7.5px] font-black uppercase tracking-wider text-amber-400 text-center leading-none mt-1">
                                        CLUSTER
                                      </span>
                                    )}
                                    {set.technique && !isDropSet && !isCluster && (
                                      <span className="text-[7.5px] font-black uppercase tracking-wider text-on-surface-variant text-center leading-none mt-1">
                                        {set.technique}
                                      </span>
                                    )}
                                  </div>
                                <div className="col-span-2 text-center flex flex-col items-center justify-center gap-0.5">
                                  {(() => {
                                    const prev = prevSetsMap[ex.id]?.[sIdx];
                                    if (prev?.weight && prev?.reps) {
                                      const prevW = Number(roundToGymWeight(Number(prev.weight) || 0)) || 0;
                                      const prevR = Number(prev.reps) || 0;
                                      const targetR = prevR >= 12 ? 8 : prevR + 1;
                                      const targetW = prevR >= 12 ? prevW + (prevW >= 50 ? 2.5 : 1.25) : prevW;

                                      const currW = Number(set.weight) || 0;
                                      const currR = Number(set.reps) || 0;

                                      let isOverload = false;
                                      let deltaBadge = "";
                                      if (currW > 0 && currR > 0) {
                                        if (currW > prevW) {
                                          const diff = Math.round((currW - prevW) * 10) / 10;
                                          deltaBadge = `+${diff}${unitLabel}`;
                                          isOverload = true;
                                        } else if (currW === prevW && currR > prevR) {
                                          deltaBadge = `+${currR - prevR}rep`;
                                          isOverload = true;
                                        } else if (currW === prevW && currR === prevR) {
                                          deltaBadge = "Match";
                                        }
                                      }

                                      return (
                                        <div className="flex flex-col items-center gap-0.5">
                                          <motion.button
                                            type="button"
                                            whileTap={reduce ? undefined : { scale: 0.97 }}
                                            transition={reduce ? reducedFade : pressTransition}
                                            onClick={() => {
                                              updateSet(ex.id, set.id, {
                                                weight: set.weight !== "" ? set.weight : prevW,
                                                reps: set.reps !== "" ? set.reps : targetR,
                                              });
                                            }}
                                            className="group inline-flex items-center gap-0.5 bg-surface-variant/40 hover:bg-primary-fixed/20 text-on-surface px-1.5 py-0.5 rounded text-[11px] font-bold font-sans tabular-nums border border-white/5 hover:border-primary-fixed/40 transition-colors cursor-pointer shadow-inner"
                                            title={`Scorsa volta: ${prevW}×${prevR}. Tocca per compilare target (${targetW}×${targetR})`}
                                          >
                                            <span>{prevW}<span className="text-primary-fixed/80 mx-0.5">×</span>{prevR}</span>
                                          </motion.button>
                                          {deltaBadge && (
                                            <span
                                              className={`text-[8px] font-black uppercase tracking-wider px-1 rounded leading-tight ${
                                                isOverload
                                                  ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 shadow-sm"
                                                  : "bg-white/5 text-on-surface-variant/80"
                                              }`}
                                            >
                                              {isOverload ? `🔥 ${deltaBadge}` : deltaBadge}
                                            </span>
                                          )}
                                        </div>
                                      );
                                    }
                                    return (
                                      <span className="text-[10px] text-[#8E8E93]/60 font-medium uppercase tracking-tight">
                                        {sIdx === 0 ? (t("first_time_badge") || "Nuovo") : "—"}
                                      </span>
                                    );
                                  })()}
                                </div>
                                <div className={`${showRpe ? "col-span-3" : "col-span-4"} relative flex items-center`}>
                                  <input
                                    className="w-full bg-[#18191e] border border-white/10 rounded-xl text-white text-center h-11 py-2 px-2 text-base font-extrabold font-sans tabular-nums tracking-tight focus:border-[#30D158] focus:bg-[#1f2026] caret-[#30D158] focus:ring-1 focus:ring-[#30D158]/50 focus:outline-none transition-all shadow-inner"
                                    placeholder={isBodyweightExercise(ex) ? "BW" : unit}
                                    type="text"
                                    inputMode="decimal"
                                    value={set.weight === "" || set.weight === undefined ? "" : String(set.weight)}
                                    onFocus={(e) => {
                                      e.target.select();
                                    }}
                                    onChange={(e) =>
                                      updateSet(ex.id, set.id, {
                                        weight: e.target.value,
                                      })
                                    }
                                    onBlur={(e) => {
                                      updateSet(ex.id, set.id, {
                                        weight: finalizeLiveNumericInput(e.target.value),
                                      });
                                    }}
                                  />
                                </div>
                                <div className={`${showRpe ? "col-span-2" : "col-span-3"} relative flex items-center`}>
                                  <input
                                    className="w-full bg-[#18191e] border border-white/10 rounded-xl text-white text-center h-11 py-2 px-2 text-base font-extrabold font-sans tabular-nums tracking-tight focus:border-[#30D158] focus:bg-[#1f2026] caret-[#30D158] focus:ring-1 focus:ring-[#30D158]/50 focus:outline-none transition-all shadow-inner"
                                    placeholder={isTimedExercise(ex) ? "Secs" : (t("reps_upper") || "Ripet.")}
                                    type="text"
                                    inputMode="numeric"
                                    value={set.reps === "" || set.reps === undefined ? "" : String(set.reps)}
                                    onFocus={(e) => {
                                      e.target.select();
                                    }}
                                    onChange={(e) =>
                                      updateSet(ex.id, set.id, {
                                        reps: e.target.value,
                                      })
                                    }
                                    onBlur={(e) => {
                                      updateSet(ex.id, set.id, {
                                        reps: finalizeLiveNumericInput(e.target.value),
                                      });
                                    }}
                                  />
                                </div>
                                {showRpe && (
                                  <div className="col-span-2">
                                    <input
                                      className="w-full bg-[#18191e] border border-white/10 rounded-xl text-white text-center h-11 py-2 px-1 text-sm font-extrabold font-sans tabular-nums tracking-tight focus:border-[#30D158] focus:bg-[#1f2026] caret-[#30D158] focus:outline-none transition-all shadow-inner"
                                      placeholder="RPE"
                                      type="text"
                                      inputMode="decimal"
                                      value={set.rpe === "" || set.rpe === undefined ? "" : String(set.rpe)}
                                      onChange={(e) =>
                                        updateSet(ex.id, set.id, {
                                          rpe: e.target.value,
                                        } as Partial<SetData>)
                                      }
                                      onBlur={(e) =>
                                        updateSet(ex.id, set.id, {
                                          rpe: finalizeLiveNumericInput(e.target.value),
                                        } as Partial<SetData>)
                                      }
                                    />
                                  </div>
                                )}
                                <div className="col-span-1 flex justify-center text-error relative z-20">
                                  <button
                                    onClick={() => deleteSet(ex.id, set.id)}
                                    className="p-2 hover:bg-error/10 active:scale-90 transition-all rounded-lg cursor-pointer"
                                    title="Delete Set"
                                  >
                                    <X className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        });
                      })()}
                    </div>

                      {/* Notes */}
                      {idx === group.length - 1 && (
                        <div className="mt-stack-md">
                          <label className="block text-[10px] font-bold tracking-[0.1em] text-on-surface-variant mb-1 uppercase">
                            {group.length > 1
                              ? "Superset Notes"
                              : "Exercise Notes"}
                          </label>
                          <div className="bg-surface-container border border-surface-variant rounded-xl overflow-hidden transition-colors focus-within:border-primary-fixed">
                            <textarea
                              className="w-full bg-transparent border-none focus:ring-0 p-3 text-sm text-on-surface placeholder:text-on-surface-variant/50 outline-none"
                              style={{ resize: "vertical", minHeight: "64px" }}
                              placeholder={t("add_cues_placeholder") || "Add cues, tempo, or modifications..."}
                              rows={3}
                              value={group[0].notes}
                              onChange={(e) =>
                                updateExercise(group[0].id, {
                                  notes: e.target.value,
                                })
                              }
                            />
                          </div>
                        </div>
                      )}

                      <div className="mt-stack-md flex items-center justify-between gap-3 bg-black/25 border border-white/10 rounded-xl px-3 py-2">
                        <div className="flex items-center gap-2 text-on-surface-variant">
                          <Clock className="w-4 h-4 text-primary-fixed" />
                          <span className="text-[10px] font-black uppercase tracking-widest">
                            {t("exercise_rest") || "Exercise Rest"}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <motion.button
                            whileTap={reduce ? undefined : { scale: 0.97 }}
                            transition={reduce ? reducedFade : pressTransition}
                            onClick={() => {
                              const next = Math.max(0, getExerciseRestPreset(ex, exerciseRestPresets, restTimer) - 15);
                              updateExercise(ex.id, { restTimer: next });
                              onSaveExerciseRestPreset?.(ex.title, next);
                            }}
                            className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-on-surface-variant cursor-pointer"
                          >
                            <Minus className="w-4 h-4" />
                          </motion.button>
                          <span className="w-12 text-center text-primary font-black tabular-nums">
                            {getExerciseRestPreset(ex, exerciseRestPresets, restTimer)}s
                          </span>
                          <motion.button
                            whileTap={reduce ? undefined : { scale: 0.97 }}
                            transition={reduce ? reducedFade : pressTransition}
                            onClick={() => {
                              const next = getExerciseRestPreset(ex, exerciseRestPresets, restTimer) + 15;
                              updateExercise(ex.id, { restTimer: next });
                              onSaveExerciseRestPreset?.(ex.title, next);
                            }}
                            className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-on-surface-variant cursor-pointer"
                          >
                            <Plus className="w-4 h-4" />
                          </motion.button>
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="mt-stack-md flex gap-stack-sm items-center flex-wrap">
                        <motion.button
                          whileTap={reduce ? undefined : { scale: 0.97 }}
                          transition={reduce ? reducedFade : pressTransition}
                          onClick={() => addSet(ex.id)}
                          className="text-sm font-bold text-on-surface-variant hover:text-primary-fixed flex items-center gap-1 transition-colors bg-white/5 px-3 py-2 rounded-full hover:bg-white/10 cursor-pointer"
                        >
                          <Plus className="w-4 h-4" /> {t("add_set")}
                        </motion.button>
                        <motion.button
                          whileTap={reduce ? undefined : { scale: 0.97 }}
                          transition={reduce ? reducedFade : pressTransition}
                          onClick={() => setWarmupModalExercise(ex)}
                          className="text-sm font-bold text-amber-400 hover:text-amber-300 flex items-center gap-1 transition-colors bg-amber-500/10 border border-amber-500/20 px-3 py-2 rounded-full hover:bg-amber-500/20 cursor-pointer"
                        >
                          <Flame className="w-4 h-4 text-amber-400" /> {t("warmup") || "Warmup"}
                        </motion.button>
                        <motion.button
                          whileTap={reduce ? undefined : { scale: 0.97 }}
                          transition={reduce ? reducedFade : pressTransition}
                          onClick={() => addSet(ex.id, "dropset")}
                          className="text-sm font-bold text-on-surface-variant hover:text-primary-fixed flex items-center gap-1 transition-colors bg-white/5 px-3 py-2 rounded-full hover:bg-white/10 cursor-pointer"
                        >
                          <Zap className="w-4 h-4" /> {t("add_drop_cluster")}
                        </motion.button>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            );
          });
          })()}

          {/* Add Exercise Button */}
          <div className="md:col-span-12 mt-stack-md flex flex-col gap-3">
            <motion.button
              type="button"
              whileTap={reduce ? undefined : { scale: 0.97 }}
              transition={reduce ? reducedFade : pressTransition}
              onPointerDown={hapticPress("light")}
              onClick={() => openExerciseModal()}
              className="w-full border-2 border-dashed border-white/10 rounded-2xl p-stack-lg flex flex-col items-center justify-center text-on-surface-variant hover:text-primary hover:border-primary-container hover:bg-white/5 transition-all group cursor-pointer"
            >
              <PlusCircle
                className="w-8 h-8 mb-2 group-hover:scale-110 transition-transform"
                strokeWidth={1}
              />
              <span className="font-bold text-[14px] uppercase tracking-widest">
                {t("add_exercise")}
              </span>
            </motion.button>
          </div>
        </div>
      </main>

      {/* Exercise Selection Modal with Portal & Android System Swipe-Back Dismiss */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {isExerciseModalOpen && (
              <motion.div
                key="exercise-modal-scrim"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                style={{ opacity: exerciseModalScrimOpacity }}
                className="fixed inset-0 bg-black/80 z-[9999] flex items-center justify-center p-4"
                onClick={() => closeExerciseModal()}
              >
                <motion.div
                  ref={exerciseModalDialogRef}
                  role="dialog"
                  aria-modal="true"
                  {...exerciseModalSwipeHandlers}
                  initial={{ opacity: 0, scale: 0.95, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: 12 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  style={{
                    ...exerciseModalSwipeStyle,
                    willChange: "transform",
                    transform: exerciseModalDragX > 0 ? `translateX(${exerciseModalDragX}px)` : undefined,
                  }}
                  onClick={(e) => e.stopPropagation()}
                  className="bg-surface-container-high border border-surface-variant rounded-2xl w-full max-w-2xl max-h-[82vh] flex flex-col shadow-2xl will-change-transform transform-gpu overflow-hidden"
                >
            <div className="p-4 border-b border-surface-variant space-y-4 bg-surface sticky top-0 rounded-t-xl z-10">
              <div className="flex justify-between items-center">
                <h2 className="text-xl font-bold text-primary font-[var(--font-headline-md)]">
                  {replacingExerciseId ? (t("replace_exercise") || "Sostituisci Esercizio") : t("select_exercise")}
                </h2>
                <button
                  type="button"
                  onPointerDown={hapticPress("light")}
                  onClick={() => closeExerciseModal()}
                  className="text-on-surface-variant hover:text-primary p-1 rounded-full hover:bg-surface-variant transition-colors cursor-pointer"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              {replacingExerciseId && (() => {
                const oldEx = routine.exercises.find((e) => e.id === replacingExerciseId);
                return (
                  <div className="bg-primary-fixed/10 border border-primary-fixed/30 rounded-xl p-3 flex items-center justify-between gap-3 animate-in fade-in duration-150">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <RefreshCw className="w-4 h-4 text-primary-fixed shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[10px] font-black uppercase tracking-wider text-primary-fixed">
                          {t("replace_exercise") || "Sostituzione Rapida"}
                        </div>
                        <div className="text-xs text-on-surface truncate">
                          Sostituisci <span className="text-primary-fixed font-bold">{oldEx?.title}</span> con un'alternativa:
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setReplacingExerciseId(null);
                        setFilterMuscle("All");
                      }}
                      className="text-[11px] text-on-surface-variant hover:text-white underline cursor-pointer shrink-0 font-bold"
                    >
                      {t("cancel") || "Annulla"}
                    </button>
                  </div>
                );
              })()}
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-variant/50" />
                <input
                  type="text"
                  placeholder={t("search") || "Search exercises..."}
                  value={exerciseSearch}
                  onChange={(e) => {
                    const val = e.target.value;
                    setExerciseSearch(val);
                    if (val === "") {
                      setFilterMuscle("All");
                      setFilterEquipment("All");
                    }
                  }}
                  className="w-full bg-surface-container border border-surface-variant rounded-lg pl-10 pr-10 py-2 text-sm outline-none focus:border-primary-fixed transition-colors"
                />
                {exerciseSearch && (
                  <button
                    type="button"
                    onClick={() => setExerciseSearch("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-on-surface-variant hover:text-white transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Category Filter Pills */}
              <ExerciseFilterBar
                selectedCategory={filterMuscle}
                onSelectCategory={setFilterMuscle}
                counts={exerciseCategoryCounts}
                t={t}
              />

              {/* Equipment Filter & Reset Bar */}
              <div className="flex items-center justify-between gap-3 pt-0.5">
                <div className="relative flex-1 max-w-[200px]">
                  <button
                    onClick={() => {
                      setIsEquipmentFilterOpen(!isEquipmentFilterOpen);
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 bg-surface-container border border-surface-variant rounded-lg text-xs transition-colors hover:border-primary-fixed"
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <span className="text-[10px] font-bold text-on-surface-variant uppercase">
                        {t("equip")}:
                      </span>
                      <span className="font-bold text-primary truncate">
                        {t(filterEquipment.toLowerCase())}
                      </span>
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-on-surface-variant transition-transform shrink-0 ${isEquipmentFilterOpen ? "rotate-180" : ""}`}
                    />
                  </button>
                  {isEquipmentFilterOpen && (
                    <div className="absolute top-full left-0 right-0 mt-1 bg-surface-container-high border border-surface-variant rounded-lg shadow-xl z-[110] py-1 max-h-[200px] overflow-y-auto animate-in fade-in slide-in-from-top-1 duration-200">
                      {[
                        "All",
                        "Barbell",
                        "Dumbbell",
                        "Cable",
                        "Machine",
                        "Multipower",
                        "Bodyweight",
                        "Kettlebell",
                        "Other",
                      ].map((e) => (
                        <button
                          key={e}
                          onClick={() => {
                            setFilterEquipment(e);
                            setIsEquipmentFilterOpen(false);
                          }}
                          className={`w-full text-left px-3 py-1.5 text-xs hover:bg-surface-variant transition-colors ${filterEquipment === e ? "text-primary font-bold" : "text-on-surface"}`}
                        >
                          {t(e.toLowerCase())}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {(filterMuscle !== "All" || filterEquipment !== "All" || exerciseSearch) && (
                  <button
                    type="button"
                    onClick={() => {
                      setFilterMuscle("All");
                      setFilterEquipment("All");
                      setExerciseSearch("");
                    }}
                    className="text-xs text-primary hover:underline font-semibold px-2 py-1"
                  >
                    {t("clear_filters") || "Azzera filtri"}
                  </button>
                )}
              </div>
            </div>
            <div className="p-4 overflow-y-auto flex flex-col gap-4">
              <button
                type="button"
                onPointerDown={hapticPress("light")}
                onClick={() => setIsCustomExerciseOpen(true)}
                className="w-full py-4 border-2 border-dashed border-primary-container text-primary-container rounded-lg flex items-center justify-center gap-2 hover:bg-primary-container/10 transition-colors font-bold uppercase tracking-widest mb-2 cursor-pointer"
              >
                <Plus className="w-5 h-5" />
                {t("add_custom_exercise") || "Add Custom Exercise"}
              </button>
              <div className="grid gap-4 grid-cols-1 sm:grid-cols-2">
                {modalExerciseResults
                  .slice(0, exerciseModalLimit)
                  .map((ex) => (
                    <div key={ex.id} className="relative group">
                      <button
                        type="button"
                        onPointerDown={hapticPress("light")}
                        onClick={() => addExercise(ex)}
                        className="w-full flex items-center gap-4 p-3 rounded-lg border border-surface-variant hover:border-primary-container hover:bg-surface-container transition-all text-left cursor-pointer"
                      >
                        <ExerciseMedia
                          exercise={ex}
                          className="w-16 h-16 shrink-0 rounded-lg"
                        />
                        <div className="flex flex-col">
                          <span className="font-bold text-on-surface group-hover:text-primary transition-colors">
                            {t(ex.title)}
                          </span>
                          <span className="text-xs text-on-surface-variant uppercase tracking-wider">
                            {ex.category} • {ex.type}
                          </span>
                        </div>
                      </button>
                      <button
                        type="button"
                        onPointerDown={hapticPress("light")}
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenDetail?.(ex);
                        }}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-2 text-on-surface-variant hover:text-primary transition-colors z-10 cursor-pointer"
                      >
                        <HelpCircle className="w-5 h-5" />
                      </button>
                    </div>
                  ))}
              </div>
              {modalExerciseResults.length > exerciseModalLimit && (
                <button
                  type="button"
                  onPointerDown={hapticPress("light")}
                  onClick={() => setExerciseModalLimit((prev) => prev + 50)}
                  className="w-full py-3 bg-surface-container border border-surface-variant hover:border-primary-container rounded-xl text-xs font-bold text-primary uppercase tracking-wider transition-colors cursor-pointer"
                >
                  {t("load_more") || "Carica altri"} ({modalExerciseResults.length - exerciseModalLimit})
                </button>
              )}
              {modalExerciseResults.length === 0 && (
                <div className="py-12 text-center flex flex-col items-center gap-2">
                  <Search className="w-8 h-8 text-on-surface-variant opacity-30" />
                  <p className="text-on-surface-variant text-sm">
                    {exerciseSearch
                      ? `No exercises found for "${exerciseSearch}"`
                      : "No exercises in this category"}
                  </p>
                  {(filterMuscle !== "All" || filterEquipment !== "All" || exerciseSearch) && (
                    <button
                      type="button"
                      onClick={() => {
                        setFilterMuscle("All");
                        setFilterEquipment("All");
                        setExerciseSearch("");
                      }}
                      className="text-xs text-primary hover:underline font-semibold pt-1"
                    >
                      {t("clear_filters") || "Azzera filtri"}
                    </button>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  )}

      {isCustomExerciseOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="fixed inset-0 z-[9999] bg-background overflow-y-auto">
            <AddExercise
              t={t}
              unit={unit}
              onBack={() => setIsCustomExerciseOpen(false)}
              onSave={handleCustomExSave}
            />
          </div>,
          document.body
        )}

      <PlateCalculatorModal
        isOpen={isPlateCalcOpen}
        onClose={() => setIsPlateCalcOpen(false)}
        unit={unit}
        initialWeight={plateCalcInitialWeight}
        t={t}
      />

      <ReorderExercisesModal
        isOpen={isReorderModalOpen}
        exercises={routine?.exercises || []}
        onClose={() => setIsReorderModalOpen(false)}
        onApply={(reordered) => {
          setRoutine((curr) => ({
            ...curr,
            exercises: reordered,
          }));
        }}
        t={t}
      />

      {/* Floating Rest Timer */}
      <AnimatePresence>
        {activeRestLeft !== null && (
          <motion.div
            initial={isNothing ? { opacity: 0, y: 12 } : { opacity: 0, y: 32, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={isNothing ? { opacity: 0, y: 12 } : { opacity: 0, y: 24, scale: 0.96 }}
            transition={isNothing ? NOTHING_TRANSITIONS.panel : appleSpringDefault}
            className="fixed bottom-0 left-0 w-full z-[150] px-margin-mobile py-3 pointer-events-auto"
            style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 12px)" }}
          >
            <div className={isNothing ? "bg-[#111111] rounded-2xl px-3.5 py-2.5 sm:px-4 sm:py-3 flex flex-col gap-2 border border-[#D71921]" : "bg-[#18181b]/95 backdrop-blur-md rounded-2xl px-3.5 py-2 sm:px-4 sm:py-2.5 flex flex-row items-center justify-between gap-2 border border-[#30D158]/40 shadow-[0_16px_40px_rgba(0,0,0,0.85),0_0_20px_rgba(48,209,88,0.18)]"}>
              <div className="flex flex-row items-center justify-between gap-2 w-full">
                {/* Single-row Left: Compact Circular Ring + Countdown */}
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className={isNothing ? "w-9 h-9 rounded-lg bg-[#161616] text-[#D71921] border border-[#333333] flex items-center justify-center relative shrink-0" : "w-9 h-9 rounded-xl bg-[#30D158]/15 text-[#30D158] border border-[#30D158]/30 flex items-center justify-center relative shrink-0 shadow-sm"}>
                    <Clock className={`w-4 h-4 absolute ${isNothing ? "text-[#D71921]" : "text-[#30D158]"}`} strokeWidth={isNothing ? 1.5 : 2} />
                    <svg className="w-8 h-8 -rotate-90">
                      <circle cx="16" cy="16" r="13" stroke="currentColor" strokeWidth="2" className={isNothing ? "text-[#222222]" : "text-white/10"} fill="none" />
                      <circle
                        cx="16" cy="16" r="13"
                        stroke="currentColor" strokeWidth="2"
                        className={`${isNothing ? "text-[#D71921]" : "text-[#30D158]"} transition-all duration-1000`}
                        fill="none"
                        strokeDasharray={81.68}
                        strokeDashoffset={81.68 - (81.68 * (activeRestLeft || 0)) / (initialRestDuration || 90)}
                      />
                    </svg>
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className={isNothing ? "nothing-bracket-label text-[#D71921] leading-none mb-0.5" : "text-[9px] font-black uppercase tracking-wider text-[#30D158] leading-none"}>
                      {isNothing ? "[REST_TIMER]" : (t("rest_timer") || "Recupero")}
                    </span>
                    <span className={`${isNothing ? "hero-metric text-2xl font-bold" : "text-lg sm:text-xl font-black tabular-nums font-mono"} tracking-tight text-white leading-tight`}>
                      {formatTime(activeRestLeft)}
                    </span>
                  </div>
                </div>

                {/* Single-row Right: Compact Controls */}
                <div className="flex items-center gap-1.5 font-bold text-xs shrink-0">
                  <motion.button
                    whileTap={reduce || isNothing ? undefined : { scale: 0.97 }}
                    transition={reduce ? reducedFade : isNothing ? NOTHING_TRANSITIONS.micro : pressTransition}
                    onClick={() => {
                      triggerHaptic("light");
                      startRestTimer(Math.max(0, activeRestLeft - 15), undefined, true);
                    }}
                    className={isNothing ? "h-8 px-2.5 bg-[#161616] hover:border-[#666666] text-[#E8E8E8] font-space-mono rounded-lg flex items-center justify-center text-[11px] font-bold cursor-pointer border border-[#333333]" : "h-8 px-2.5 bg-white/8 hover:bg-white/15 text-white/90 rounded-lg flex items-center justify-center transition-all text-[11px] font-bold cursor-pointer border border-white/10"}
                  >
                    -15s
                  </motion.button>
                  <motion.button
                    whileTap={reduce || isNothing ? undefined : { scale: 0.97 }}
                    transition={reduce ? reducedFade : isNothing ? NOTHING_TRANSITIONS.micro : pressTransition}
                    onClick={() => {
                      triggerHaptic("light");
                      startRestTimer(activeRestLeft + 30, undefined, true);
                    }}
                    className={isNothing ? "h-8 px-2.5 bg-[#161616] hover:border-[#666666] text-[#E8E8E8] font-space-mono rounded-lg flex items-center justify-center text-[11px] font-bold cursor-pointer border border-[#333333]" : "h-8 px-2.5 bg-white/8 hover:bg-white/15 text-white/90 rounded-lg flex items-center justify-center transition-all text-[11px] font-bold cursor-pointer border border-white/10"}
                  >
                    +30s
                  </motion.button>
                  <motion.button
                    whileTap={reduce || isNothing ? undefined : { scale: 0.97 }}
                    transition={reduce ? reducedFade : isNothing ? NOTHING_TRANSITIONS.micro : pressTransition}
                    onClick={() => {
                      triggerHaptic("medium");
                      startRestTimer(0);
                    }}
                    className={isNothing ? "h-8 px-3 bg-[#D71921] text-white font-space-mono uppercase tracking-[0.06em] font-bold rounded-full flex items-center gap-1 text-[11px] cursor-pointer" : "h-8 px-3 bg-[#30D158] text-black font-black rounded-lg flex items-center gap-1 transition-all text-[11px] cursor-pointer shadow-[0_2px_10px_rgba(48,209,88,0.35)]"}
                  >
                    <span>Salta</span>
                  </motion.button>
                </div>
              </div>
              {isNothing && (
                <div className="nothing-led-bar h-1.5">
                  {Array.from({ length: 16 }).map((_, idx) => {
                    const pct = Math.max(0, Math.min(1, (activeRestLeft || 0) / (initialRestDuration || 90)));
                    const filledCount = Math.round(pct * 16);
                    return (
                      <div
                        key={idx}
                        className={`nothing-led-seg ${idx < filledCount ? "is-red" : ""}`}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {mode !== "live" && (
        <div className="max-w-[1280px] mx-auto w-full px-margin-mobile md:px-margin-desktop pb-8">
          <button
            type="button"
            data-testid="bottom-save-routine-btn"
            onClick={handleRoutineSave}
            disabled={isSaving}
            className={`w-full bg-surface-variant hover:bg-white/10 border border-white/10 text-on-surface font-black rounded-2xl uppercase tracking-widest active:scale-[0.98] transition-all px-5 py-4 text-sm flex items-center justify-center gap-2 ${isSaving ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
          >
            {isSaving ? (
              <div className="flex items-center gap-2" role="status" aria-label={t("saving") || "Saving..."}>
                <span className="relative flex h-3.5 w-3.5 items-center justify-center" aria-hidden="true">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-current opacity-35" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-current" />
                </span>
                {t("saving") || "Saving..."}
              </div>
            ) : (
              t("save_routine") || "Save Routine"
            )}
          </button>
        </div>
      )}

      

      {/* Apple-style Warmup Confirmation Modal */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
        {warmupModalExercise && (() => {
          const firstSetWeight = Number(warmupModalExercise.sets[0]?.weight);
          const workingWeight = Number.isFinite(firstSetWeight) && firstSetWeight > 0 ? firstSetWeight : 60;
          const barWeight = getEquipmentBarWeight(warmupModalExercise.equipment, warmupModalExercise.title, unit);
          const previewSets = generateWarmupSets(workingWeight, barWeight, warmupModalExercise.equipment, undefined, warmupSetsCount);

          return (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 bg-black/80 z-[200] flex items-end sm:items-center justify-center p-4"
              onClick={() => setWarmupModalExercise(null)}
            >
              <motion.div
                ref={warmupDialogRef}
                role="dialog"
                aria-modal="true"
                initial={{ opacity: 0, scale: 0.94, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.94, y: 15 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                onClick={(e) => e.stopPropagation()}
                className="bg-[#1C1C1E] border border-white/12 rounded-3xl w-full max-w-sm overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.85)] p-6 space-y-4"
              >
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                    <Flame className="w-6 h-6" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-base text-white tracking-tight">
                      {t("warmup_sets") || "Serie di Riscaldamento"}
                    </h3>
                    <p className="text-xs text-[#8E8E93] truncate font-medium">
                      {warmupModalExercise.title}
                    </p>
                  </div>
                </div>

                {/* Warmup Sets Count Selector */}
                <div className="flex items-center justify-between gap-2 bg-black/40 border border-white/8 rounded-2xl px-3.5 py-2.5">
                  <span className="text-xs font-bold text-[#8E8E93]">Quante serie:</span>
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4].map((count) => (
                      <button
                        key={count}
                        type="button"
                        onClick={() => {
                          triggerHaptic("selection");
                          setWarmupSetsCount(count);
                        }}
                        className={`w-8 h-8 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center justify-center ${
                          warmupSetsCount === count
                            ? "bg-amber-400 text-black shadow-md scale-105"
                            : "bg-white/5 text-white/70 hover:bg-white/10"
                        }`}
                      >
                        {count}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="bg-black/40 border border-white/8 rounded-2xl p-3 space-y-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-amber-400 flex justify-between">
                    <span>Target: {workingWeight} {unit}</span>
                    <span>{warmupSetsCount} {warmupSetsCount === 1 ? "Serie" : "Serie Piramidali"}</span>
                  </div>
                  <div className="space-y-1.5 text-xs font-mono">
                    {previewSets.map((s, sIdx) => (
                      <div key={sIdx} className="flex justify-between items-center text-white/90 bg-white/5 px-2.5 py-1.5 rounded-xl">
                        <span className="text-[#8E8E93] text-[11px] font-sans">Set {sIdx + 1} ({s.percent}%)</span>
                        <span className="font-bold">{s.weight} {unit} × {s.reps} reps</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setWarmupModalExercise(null)}
                    className="flex-1 min-h-[44px] py-3 bg-white/10 hover:bg-white/15 text-white rounded-full font-semibold text-xs transition-all cursor-pointer active:scale-95 flex items-center justify-center"
                  >
                    {t("cancel") || "Annulla"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleGenerateWarmup(warmupModalExercise.id, warmupSetsCount);
                      setWarmupModalExercise(null);
                    }}
                    className="flex-1 min-h-[44px] py-3 bg-amber-500 text-black rounded-full font-bold text-xs hover:brightness-105 transition-all cursor-pointer active:scale-95 shadow-sm flex items-center justify-center"
                  >
                    {t("add_warmup_sets") || "Aggiungi serie"}
                  </button>
                </div>
              </motion.div>
            </motion.div>
          );
        })()}
      </AnimatePresence>,
      document.body
    )}
      {/* Confirm Finish Workout Modal */}
      <AnimatePresence>
        {isFinishConfirmOpen && (
          <ConfirmModal
            title={t("finish_workout") || "Finish Workout"}
            message={t("finish_workout_confirm") || "Finish and save this workout?"}
            confirmLabel={t("save_and_finish") || "Termina e Salva"}
            cancelLabel={t("keep_workout_btn") || "Continua Sessione"}
            icon="finish"
            onConfirm={async () => {
              setIsFinishConfirmOpen(false);
              const completedRoutine = buildCompletedWorkoutLog(routine);
              if (completedRoutine.exercises.length === 0) {
                showToast(t("complete_one_set_first") || "Complete at least one set before finishing.", "error");
                return;
              }
              setIsSaving(true);
              try {
                await onSave({ ...routine, duration: getLiveElapsed() });
              } finally {
                setIsSaving(false);
              }
            }}
            onCancel={() => setIsFinishConfirmOpen(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {discardConfirmOpen && (
          <ConfirmModal
            title={t("exit_workout") || "Abbandona allenamento"}
            message={(t("discard_workout_confirm") || "Sei sicuro di voler eliminare questo allenamento? I progressi andranno persi.").replace("{name}", userName || "amico")}
            confirmLabel={t("discard_workout_confirm_btn") || "Elimina allenamento"}
            cancelLabel={t("keep_workout_btn") || "Continua allenamento"}
            destructive
            onConfirm={() => {
              setDiscardConfirmOpen(false);
              removeJsonAtomic(LIVE_PROGRESS_KEY);
              localStorage.removeItem(LIVE_ELAPSED_KEY);
              localStorage.removeItem(LIVE_REST_TIMER_KEY);
              localStorage.removeItem(LIVE_STARTED_AT_KEY);
              startRestTimer(0);
              stopLiveWorkoutNotification();
              onDiscard?.();
            }}
            onCancel={() => setDiscardConfirmOpen(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
