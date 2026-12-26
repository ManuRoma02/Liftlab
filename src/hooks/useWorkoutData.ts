import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { Capacitor } from "@capacitor/core";
import { App as CapacitorApp } from "@capacitor/app";
import { LocalNotifications } from "@capacitor/local-notifications";
import {
  BASIC_EXERCISES,
  loadExerciseCatalog,
  mergeExerciseCatalog,
} from "../data/exercises";
import { DEFAULT_STARTER_ROUTINES } from "../data/defaultRoutines";
import { translations } from "../data/translations";
import {
  buildPersonalRecords,
  buildPersonalRecordSlots,
  buildCompletedWorkoutLog,
  buildPreviousSetsMap,
  buildRoutineFromWorkoutLog,
  buildSavedExerciseNotes,
  buildTemplateFromLiveWorkout,
  countPlannedSets,
  getExerciseRestPreset,
  getNextScheduledRoutine,
  hasWorkoutLoggedOnDay,
  getRestTimerLeft,
  isTimedExercise,
  calculateOneRepMax,
  convertWeight,
  roundToGymWeight,
  getLogDate,
  hasRoutineTemplateChanged,
  parseGymNumber,
  type OneRepMaxFormula,
} from "../lib/workoutUtils";
import {
  findRoutineCatalogMatch,
  normalizeRoutineImportText,
  parseLiftLabRoutineText,
} from "../lib/routineImport";
import {
  filterLiftLabStorage,
  getSafeStorage,
  DEFAULT_SECURITY_EXCLUDED_KEYS,
  parseGuestObject,
  readJson,
  readJsonArray,
  readJsonRecord,
  removeJsonAtomic,
  restoreRawLocalStorageEntries,
  writeJsonAtomic,
} from "../lib/storage";
import { showToast } from "../lib/toast";
import { applyTheme } from "../lib/theme";
import {
  startLiveWorkoutNotification,
  stopLiveWorkoutNotification,
} from "../lib/liveWorkoutBridge";
import { ROUTINES_IMPORTED_EVENT, WEIGHT_LOGGED_EVENT } from "../lib/webmcp";
import type { RoutineData, ExerciseData, SetData, WeightLog, UserData, AppTheme } from "../types/workout";

export { getLogDate };

export const getSystemDefaultLanguage = (): "it" | "en" | "es" => {
  if (typeof navigator !== "undefined" && navigator.language) {
    const lang = navigator.language.toLowerCase();
    if (lang.startsWith("it")) return "it";
    if (lang.startsWith("es")) return "es";
  }
  return "en";
};

export const getSystemDefaultUnit = (lang?: string): "KG" | "LBS" => {
  if (typeof navigator !== "undefined" && navigator.language) {
    const locale = navigator.language.toLowerCase();
    if (locale === "en-us" || locale === "en_us" || locale.endsWith("-us") || locale.endsWith("_us")) {
      return "LBS";
    }
  }
  if (lang === "en") return "LBS";
  return "KG";
};

export function useWorkoutData() {
  const [userData, setUserData] = useState<any | null>(() => {
    const existing = localStorage.getItem("liftlab_guest_data");
    if (existing) {
      try {
        return JSON.parse(existing);
      } catch {
        // Fallback
      }
    }
    const initialLang = getSystemDefaultLanguage();
    const initialUnit = getSystemDefaultUnit(initialLang);
    const defaultData = {
      displayName: "Guest",
      unit: initialUnit,
      restTimer: 90,
      weeklyGoal: 3,
      dashboardStats: [
        "avg_duration",
        "total_sets_week",
        "best_volume",
        "workouts_week",
        "time_week",
      ],
      language: initialLang,
      hasCompletedTutorial: false,
      updatedAt: new Date().toISOString(),
    };
    writeJsonAtomic("liftlab_guest_data", defaultData);
    return defaultData;
  });

  const isResettingRef = useRef(false);

  const saveUserData = useCallback(async (data: any) => {
    if (isResettingRef.current) return;
    const existing = localStorage.getItem("liftlab_guest_data");
    const merged = parseGuestObject(existing);
    const updated = { ...merged, ...data, updatedAt: new Date().toISOString() };
    writeJsonAtomic("liftlab_guest_data", updated);
    setUserData(updated);
    if (data.language) setLanguage(data.language);
    if (data.unit) setUnit(data.unit);
  }, []);

  const [sharingRoutine, setSharingRoutine] = useState<RoutineData | null>(null);
  const [isImportCodeOpen, setIsImportCodeOpen] = useState(false);
  const [activeTab, setActiveTab] = useState(() => {
    const active = localStorage.getItem("liftlab_is_live_active") === "true";
    return active ? "live_editor" : "dashboard";
  });
  const [prevTab, setPrevTab] = useState("dashboard");
  const [lastWorkoutData, setLastWorkoutData] = useState<any>(null);
  const [isLiveWorkoutActive, setIsLiveWorkoutActive] = useState(() => {
    return localStorage.getItem("liftlab_is_live_active") === "true";
  });
  const [liveWorkoutKey, setLiveWorkoutKey] = useState(0);
  const [isConfirming, setIsConfirming] = useState(false);

  const readCustomExercises = () => {
    const saved = localStorage.getItem("liftlab_custom_exercises");
    if (saved) {
      try {
        const custom = JSON.parse(saved);
        return Array.isArray(custom) ? custom : [];
      } catch {
        return [];
      }
    }
    return [];
  };
  const [exerciseCatalog, setExerciseCatalog] = useState<ExerciseData[]>(BASIC_EXERCISES);
  const [isExerciseCatalogLoading, setIsExerciseCatalogLoading] = useState(true);
  const [exercises, setExercises] = useState<ExerciseData[]>(() =>
    mergeExerciseCatalog(BASIC_EXERCISES, readCustomExercises()),
  );
  const exercisesRef = useRef(exercises);
  exercisesRef.current = exercises;
  const importExerciseCounterRef = useRef(0);

  // Eagerly load full 1,324 exercise catalog on mount without delays or tab gating
  useEffect(() => {
    let cancelled = false;
    loadExerciseCatalog()
      .then((catalog) => {
        if (cancelled) return;
        setExerciseCatalog(catalog);
        setExercises((current) =>
          mergeExerciseCatalog(
            catalog,
            current.filter((exercise) => exercise.id.startsWith("e_custom_")),
          ),
        );
      })
      .catch((error) => console.error("Error loading exercise catalog:", error))
      .finally(() => {
        if (!cancelled) setIsExerciseCatalogLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const [routines, setRoutines] = useState<RoutineData[]>(() => {
    const raw = localStorage.getItem("liftlab_routines");
    if (raw !== null) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
      return [];
    }
    writeJsonAtomic("liftlab_routines", DEFAULT_STARTER_ROUTINES);
    return DEFAULT_STARTER_ROUTINES;
  });

  const [activeRoutineId, setActiveRoutineId] = useState<string | null>(() => {
    const saved = localStorage.getItem("liftlab_active_routine_id");
    if (saved) return saved;
    const raw = localStorage.getItem("liftlab_routines");
    if (raw === null && DEFAULT_STARTER_ROUTINES.length > 0) {
      return DEFAULT_STARTER_ROUTINES[0].id;
    }
    return null;
  });

  const [liveRoutineId, setLiveRoutineId] = useState<string | null>(() => {
    if (localStorage.getItem("liftlab_is_live_active") !== "true") return null;
    return (
      localStorage.getItem("liftlab_live_routine_id") ||
      localStorage.getItem("liftlab_active_routine_id")
    );
  });

  const [activeExercise, setActiveExercise] = useState<ExerciseData | null>(null);
  const [dashboardStats, setDashboardStats] = useState<string[]>([
    "avg_duration",
    "total_sets_week",
    "best_volume",
    "workouts_week",
    "time_week",
  ]);

  const [weeklyGoal, setWeeklyGoalState] = useState<number>(() => {
    const saved = localStorage.getItem("liftlab_weekly_goal");
    return saved ? parseInt(saved, 10) : 3;
  });

  const setWeeklyGoal = useCallback((n: number) => {
    setWeeklyGoalState(n);
    localStorage.setItem("liftlab_weekly_goal", String(n));
    saveUserData({ weeklyGoal: n });
  }, [saveUserData]);

  const [showTutorial, setShowTutorial] = useState(false);
  const [currentWeight, setCurrentWeight] = useState<number>(() => {
    const saved = localStorage.getItem("liftlab_weight_logs");
    if (saved) {
      try {
        const logs = JSON.parse(saved);
        if (logs.length > 0) return logs[logs.length - 1].weight;
      } catch (e) {}
    }
    const guestData = localStorage.getItem("liftlab_guest_data");
    if (guestData) {
      try {
        const data = JSON.parse(guestData);
        if (data.currentWeight) return data.currentWeight;
      } catch (e) {}
    }
    return 0;
  });

  const [weightLogs, setWeightLogs] = useState<{ date: string; weight: number }[]>(() => {
    return readJsonArray<{ date: string; weight: number }>("liftlab_weight_logs");
  });
  const weightLogsRef = useRef(weightLogs);
  weightLogsRef.current = weightLogs;

  const [language, setLanguage] = useState(() => {
    const existing = localStorage.getItem("liftlab_guest_data");
    if (existing) {
      try {
        const data = JSON.parse(existing);
        if (data.language) return data.language;
      } catch {}
    }
    return getSystemDefaultLanguage();
  });

  const [unit, setUnit] = useState(() => {
    const existing = localStorage.getItem("liftlab_guest_data");
    if (existing) {
      try {
        const data = JSON.parse(existing);
        if (data.unit) return data.unit;
      } catch {}
    }
    return getSystemDefaultUnit(getSystemDefaultLanguage());
  });

  const [theme, setTheme] = useState<AppTheme>(() => {
    const existing = localStorage.getItem("liftlab_guest_data");
    if (existing) {
      try {
        const data = JSON.parse(existing);
        if (data.theme === "nothing" || data.theme === "default") return data.theme;
      } catch {}
    }
    const legacy = localStorage.getItem("liftlab_theme") as AppTheme | null;
    if (legacy === "nothing" || legacy === "default") return legacy;
    return "default";
  });

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = language || "it";
    }
  }, [language]);

  const appliedThemeRef = useRef<AppTheme | null>(null);

  useEffect(() => {
    if (appliedThemeRef.current === theme) return;
    appliedThemeRef.current = theme;
    applyTheme(theme, { skipTransitionSuppression: true });
  }, [theme]);

  const setAppTheme = useCallback((newTheme: AppTheme) => {
    appliedThemeRef.current = newTheme;
    applyTheme(newTheme);
    setTheme(newTheme);
    localStorage.setItem("liftlab_theme", newTheme);
    saveUserData({ theme: newTheme });
  }, [saveUserData]);

  const [isEmptyPromptOpen, setIsEmptyPromptOpen] = useState(false);
  const [isUpdateTemplatePromptOpen, setIsUpdateTemplatePromptOpen] = useState(false);
  const [pendingLiveWorkoutToFinish, setPendingLiveWorkoutToFinish] = useState<RoutineData | null>(null);
  const [editingRoutineDraft, setEditingRoutineDraft] = useState<RoutineData | null>(() => {
    return readJson<RoutineData | null>("liftlab_routine_edit_draft", null);
  });
  const [userName, setUserName] = useState("User");
  const [restTimer, setRestTimer] = useState(90);
  const [showRpe, setShowRpe] = useState<boolean>(() => {
    const saved = localStorage.getItem("liftlab_guest_data");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return parsed.showRpe === true; // Default to FALSE for new users unless explicitly true
      } catch {}
    }
    return false;
  });

  const [oneRepMaxFormula, setOneRepMaxFormula] = useState<OneRepMaxFormula>(() => {
    const saved = localStorage.getItem("liftlab_guest_data");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.oneRepMaxFormula === "brzycki") return "brzycki";
      } catch {}
    }
    return "epley";
  });

  const [isDeleteAccountConfirmOpen, setIsDeleteAccountConfirmOpen] = useState(false);
  const [isWeightModalOpen, setIsWeightModalOpen] = useState(false);
  const [weightInput, setWeightInput] = useState("");
  const [isReplaceWorkoutConfirmOpen, setIsReplaceWorkoutConfirmOpen] = useState(false);
  const [pendingStartRoutineId, setPendingStartRoutineId] = useState<string | null>(null);

  const [pendingWorkout, setPendingWorkout] = useState<RoutineData | null>(null);
  
  const [transientLiveRoutine, setTransientLiveRoutineState] = useState<RoutineData | null>(() => {
    return readJson<RoutineData | null>("liftlab_transient_routine", null);
  });

  const setTransientLiveRoutine = (routine: RoutineData | null) => {
    setTransientLiveRoutineState(routine);
    if (routine) {
      writeJsonAtomic("liftlab_transient_routine", routine);
    } else {
      removeJsonAtomic("liftlab_transient_routine");
    }
  };
  
  const [workoutLogs, setWorkoutLogs] = useState<any[]>(() => {
    return readJsonArray<any>("liftlab_workout_logs");
  });

  const [exerciseRestPresets, setExerciseRestPresets] = useState<Record<string, number>>(() => {
    return readJsonRecord<number>("liftlab_exercise_rest_presets");
  });

  const [showPrivacyPolicy, setShowPrivacyPolicy] = useState(false);
  const [showTOS, setShowTOS] = useState(false);
  const [showCookieConsent, setShowCookieConsent] = useState(() => {
    if (Capacitor.isNativePlatform()) return false;
    // LiftLab is an offline-first app without third-party tracking cookies
    return false;
  });

  const [pendingBackupData, setPendingBackupData] = useState<any | null>(null);
  const [isImportBackupConfirmOpen, setIsImportBackupConfirmOpen] = useState(false);

  const clearLiveSessionStorage = () => {
    removeJsonAtomic("liftlab_live_progress");
    localStorage.removeItem("liftlab_live_elapsed");
    localStorage.removeItem("liftlab_live_rest_timer");
    localStorage.removeItem("liftlab_live_started_at");
    localStorage.setItem("liftlab_is_live_active", "false");
    localStorage.removeItem("liftlab_active_routine_id");
    localStorage.removeItem("liftlab_live_routine_id");
  };

  const teardownLiveSession = async () => {
    clearLiveSessionStorage();
    setTransientLiveRoutine(null);
    setIsLiveWorkoutActive(false);
    setActiveRoutineId(null);
    setLiveRoutineId(null);
    const stopped = await stopLiveWorkoutNotification();
    if (!stopped) {
      showToast("Notifica workout non chiusa", "error");
    }
  };

  const handleExportData = () => {
    const data = {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      storage: "offline-local",
      user: userData,
      routines: routines,
      logs: workoutLogs,
      weightLogs,
      exerciseRestPresets,
      customExercises: exercises.filter((e) => e.id.startsWith("e_custom_")),
      localStorageKeys: Object.fromEntries(
        Object.keys(localStorage)
          .filter((key) => key.startsWith("liftlab_") && !DEFAULT_SECURITY_EXCLUDED_KEYS.includes(key))
          .map((key) => [key, localStorage.getItem(key)]),
      ),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `liftlab_data_export_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportData = async (file: File) => {
    try {
      const raw = await file.text();
      const imported = JSON.parse(raw);
      if (!imported || typeof imported !== "object") {
        throw new Error("Invalid LiftLab export.");
      }
      setPendingBackupData(imported);
      setIsImportBackupConfirmOpen(true);
    } catch (error) {
      console.error("Import failed:", error);
      showToast(t("invalid_import_file") || "File non valido", "error");
    }
  };

  const handleCancelImportBackup = () => {
    setIsImportBackupConfirmOpen(false);
    setPendingBackupData(null);
  };

  const handleConfirmImportBackup = async () => {
    if (!pendingBackupData) return;
    const imported = pendingBackupData;
    setIsImportBackupConfirmOpen(false);
    setPendingBackupData(null);

    try {
      // Safety snapshot of current storage before overwrite
      try {
        const currentData = {
          routines,
          workoutLogs,
          weightLogs,
          userData,
          exerciseRestPresets,
          customExercises: exercises.filter((e) => e.id.startsWith("e_custom_")),
        };
        writeJsonAtomic("liftlab_backup_pre_import", currentData);
      } catch {}

      if (imported.localStorageKeys && typeof imported.localStorageKeys === "object") {
        restoreRawLocalStorageEntries(imported.localStorageKeys);
      }

      await teardownLiveSession();

      const importedRoutines = Array.isArray(imported.routines)
        ? imported.routines
        : readJsonArray<RoutineData>("liftlab_routines");
      const importedLogs = Array.isArray(imported.logs)
        ? imported.logs
        : readJsonArray<any>("liftlab_workout_logs");
      const importedWeightLogs = Array.isArray(imported.weightLogs)
        ? imported.weightLogs
        : readJsonArray<WeightLog>("liftlab_weight_logs");
      const importedCustomExercises = Array.isArray(imported.customExercises)
        ? imported.customExercises
        : readJsonArray<ExerciseData>("liftlab_custom_exercises");
      const importedPresets =
        imported.exerciseRestPresets && typeof imported.exerciseRestPresets === "object"
          ? imported.exerciseRestPresets
          : readJsonRecord<number>("liftlab_exercise_rest_presets");

      setRoutines(importedRoutines);
      setWorkoutLogs(importedLogs);
      setWeightLogs(importedWeightLogs);
      setExerciseRestPresets(importedPresets);
      setExercises(mergeExerciseCatalog(exerciseCatalog, importedCustomExercises));

      writeJsonAtomic("liftlab_routines", importedRoutines);
      writeJsonAtomic("liftlab_workout_logs", importedLogs);
      writeJsonAtomic("liftlab_weight_logs", importedWeightLogs);
      writeJsonAtomic("liftlab_custom_exercises", importedCustomExercises);
      writeJsonAtomic("liftlab_exercise_rest_presets", importedPresets);

      if (imported.user && typeof imported.user === "object") {
        const nextUser = {
          ...parseGuestObject(localStorage.getItem("liftlab_guest_data")),
          ...imported.user,
          weightLogs: importedWeightLogs,
        };
        writeJsonAtomic("liftlab_guest_data", nextUser);
        setUserData(nextUser);
        applyUserDataToState(nextUser, { skipWeightLogs: true });
      }

      if (importedWeightLogs.length > 0) {
        setCurrentWeight(importedWeightLogs[importedWeightLogs.length - 1].weight || 0);
      }
      if (imported.user?.unit) setUnit(imported.user.unit);
      if (typeof imported.user?.restTimer === "number") setRestTimer(imported.user.restTimer);
      if (Array.isArray(imported.user?.dashboardStats)) {
        setDashboardStats(imported.user.dashboardStats);
      }
      if (typeof imported.user?.weeklyGoal === "number") {
        setWeeklyGoal(imported.user.weeklyGoal);
      }
      if (imported.user?.oneRepMaxFormula) {
        setOneRepMaxFormula(imported.user.oneRepMaxFormula);
      }

      if (activeTab === "live_editor") {
        setActiveTab("dashboard");
      }

      showToast(language === "it" ? `${importedRoutines.length} schede e ${importedLogs.length} allenamenti importati` : `Imported ${importedRoutines.length} routines, ${importedLogs.length} logs`, "success");
    } catch (error) {
      console.error("Import failed:", error);
      showToast(t("invalid_import_file") || "File non valido", "error");
    }
  };

  const handleRestorePreImportBackup = () => {
    const backup = readJson<any | null>("liftlab_backup_pre_import", null);
    if (!backup) {
      showToast(t("no_safety_backup") || "Nessun backup di sicurezza disponibile.", "error");
      return;
    }
    if (Array.isArray(backup.routines)) {
      setRoutines(backup.routines);
      writeJsonAtomic("liftlab_routines", backup.routines);
    }
    if (Array.isArray(backup.workoutLogs)) {
      setWorkoutLogs(backup.workoutLogs);
      writeJsonAtomic("liftlab_workout_logs", backup.workoutLogs);
    }
    if (Array.isArray(backup.weightLogs)) {
      setWeightLogs(backup.weightLogs);
      writeJsonAtomic("liftlab_weight_logs", backup.weightLogs);
    }
    if (backup.exerciseRestPresets) {
      setExerciseRestPresets(backup.exerciseRestPresets);
      writeJsonAtomic("liftlab_exercise_rest_presets", backup.exerciseRestPresets);
    }
    if (Array.isArray(backup.customExercises)) {
      setExercises(mergeExerciseCatalog(exerciseCatalog, backup.customExercises));
      writeJsonAtomic("liftlab_custom_exercises", backup.customExercises);
    }
    if (backup.userData) {
      writeJsonAtomic("liftlab_guest_data", backup.userData);
      setUserData(backup.userData);
      applyUserDataToState(backup.userData, { skipWeightLogs: Array.isArray(backup.weightLogs) });
    }
    removeJsonAtomic("liftlab_backup_pre_import");
    showToast(t("backup_restored_success") || (language === "it" ? "Snapshot ripristinato" : "Snapshot restored"), "success");
  };

  const handleDeleteAccount = () => {
    setIsDeleteAccountConfirmOpen(true);
  };

  const handleDeleteAccountConfirmed = async () => {
    isResettingRef.current = true;
    setIsDeleteAccountConfirmOpen(false);
    const clearLiftLabKeys = () => {
      try {
        const storage = getSafeStorage();
        const keys: string[] = [];
        for (let i = 0; i < storage.length; i += 1) {
          const key = storage.key(i);
          if (key?.startsWith("liftlab_")) keys.push(key);
        }
        keys.forEach((key) => storage.removeItem(key));
      } catch {
        // ignore storage errors during reset
      }
    };
    clearLiftLabKeys();
    try {
      await stopLiveWorkoutNotification();
    } catch {
      // ignore if native notification plugin is unavailable
    }
    // Clear again right before reload in case any unmount flush or async callback wrote keys
    clearLiftLabKeys();
    window.location.reload();
  };

  const finishTutorial = (setupData?: { unit?: "KG" | "LBS"; weight?: number; weeklyGoal?: number }) => {
    setShowTutorial(false);
    localStorage.setItem("liftlab_tutorial_completed", "true");
    const updates: any = { hasCompletedTutorial: true };
    if (setupData?.unit) {
      updates.unit = setupData.unit;
      setUnit(setupData.unit);
    }
    if (setupData?.weeklyGoal) {
      updates.weeklyGoal = setupData.weeklyGoal;
      setWeeklyGoalState(setupData.weeklyGoal);
      localStorage.setItem("liftlab_weekly_goal", String(setupData.weeklyGoal));
    }
    if (setupData?.weight && setupData.weight > 0) {
      setCurrentWeight(setupData.weight);
      const newLog = { date: new Date().toISOString(), weight: setupData.weight };
      const updated = [...weightLogsRef.current, newLog];
      weightLogsRef.current = updated;
      setWeightLogs(updated);
      updates.currentWeight = setupData.weight;
      updates.weightLogs = updated;
    }
    saveUserData(updates);
    setActiveTab("dashboard");
  };

  const restartTutorial = () => {
    setShowTutorial(true);
    setActiveTab("dashboard");
  };

  // Persistence effects
  useEffect(() => {
    if (isResettingRef.current) return;
    writeJsonAtomic("liftlab_routines", routines);
  }, [routines]);

  useEffect(() => {
    if (isResettingRef.current) return;
    writeJsonAtomic("liftlab_workout_logs", workoutLogs);
  }, [workoutLogs]);

  useEffect(() => {
    if (isResettingRef.current) return;
    writeJsonAtomic("liftlab_exercise_rest_presets", exerciseRestPresets);
  }, [exerciseRestPresets]);

  const savedExerciseNotes = useMemo(
    () => buildSavedExerciseNotes(workoutLogs),
    [workoutLogs],
  );

  useEffect(() => {
    if (isResettingRef.current) return;
    writeJsonAtomic("liftlab_weight_logs", weightLogs);
  }, [weightLogs]);

  useEffect(() => {
    if (isResettingRef.current) return;
    const custom = exercises.filter((ex) => ex.id.startsWith("e_custom_"));
    writeJsonAtomic("liftlab_custom_exercises", custom);
  }, [exercises]);

  // Hydrate state from offline userData on initial mount and explicit import/restore only
  const applyUserDataToState = (
    data: any | null,
    options?: { skipWeightLogs?: boolean },
  ) => {
    if (data) {
      if (data.language) setLanguage(data.language);
      if (data.theme === "nothing" || data.theme === "default") setTheme(data.theme);
      setUnit(data.unit || "LBS");
      setRestTimer(typeof data.restTimer === "number" ? data.restTimer : 90);
      setShowRpe(data.showRpe === true);
      const latestWeightInLogs =
        data.weightLogs && data.weightLogs.length > 0
          ? data.weightLogs[data.weightLogs.length - 1].weight
          : 0;

      const newWeight = data.currentWeight || latestWeightInLogs || 0;
      if (newWeight !== 0) {
        setCurrentWeight(newWeight);
      }

      if (!options?.skipWeightLogs && data.weightLogs) {
        setWeightLogs(data.weightLogs);
      }
      const stats = data.dashboardStats || [];
      if (stats.length === 0)
        setDashboardStats([
          "avg_duration",
          "total_sets_week",
          "best_volume",
          "workouts_week",
          "time_week",
        ]);
      else setDashboardStats(stats);

      if (data.weeklyGoal) {
        setWeeklyGoalState(data.weeklyGoal);
        localStorage.setItem("liftlab_weekly_goal", String(data.weeklyGoal));
      }
      setUserName(data.displayName || "User");

      const localTutorialCompleted =
        localStorage.getItem("liftlab_tutorial_completed") === "true";
      const userTutorialCompleted = data.hasCompletedTutorial === true;

      if (localTutorialCompleted || userTutorialCompleted) {
        setShowTutorial(false);
      } else {
        setShowTutorial(true);
      }
    } else {
      const hasCompleted =
        localStorage.getItem("liftlab_tutorial_completed") === "true";
      setShowTutorial(!hasCompleted);
    }
  };

  const hasHydratedUserDataRef = useRef(false);
  useEffect(() => {
    if (hasHydratedUserDataRef.current) return;
    hasHydratedUserDataRef.current = true;
    applyUserDataToState(userData);
  }, [userData]);

  // Clean ghost live workout on startup if referenced routine no longer exists
  useEffect(() => {
    const isLive = localStorage.getItem("liftlab_is_live_active") === "true";
    const activeId =
      localStorage.getItem("liftlab_live_routine_id") ||
      localStorage.getItem("liftlab_active_routine_id");
    const progress = readJson<RoutineData | null>("liftlab_live_progress", null);

    if (isLive) {
      const isRoutineMatch = Boolean(activeId && activeId !== "empty" && routines.some((r) => r.id === activeId));
      const isTransientMatch = Boolean(activeId && transientLiveRoutine && transientLiveRoutine.id === activeId);
      const isEmptyWithProgress = activeId === "empty" || (!activeId && Boolean(progress && progress.id));

      if (!isRoutineMatch && !isTransientMatch && !isEmptyWithProgress) {
        localStorage.setItem("liftlab_is_live_active", "false");
        localStorage.removeItem("liftlab_active_routine_id");
        localStorage.removeItem("liftlab_live_routine_id");
        removeJsonAtomic("liftlab_live_progress");
        localStorage.removeItem("liftlab_live_elapsed");
        localStorage.removeItem("liftlab_live_rest_timer");
        localStorage.removeItem("liftlab_live_started_at");
        setIsLiveWorkoutActive(false);
        stopLiveWorkoutNotification();
        setActiveRoutineId(null);
        setLiveRoutineId(null);
        if (activeTab === "live_editor") {
          setActiveTab("dashboard");
        }
      }
    }
  }, [routines, transientLiveRoutine, activeTab]);

  useEffect(() => {
    try {
      LocalNotifications.requestPermissions().catch(() => undefined);
    } catch (e) {}
  }, []);

  useEffect(() => {
    const handleStorageError = () => {
      showToast(t("storage_quota_warning") || "Spazio quasi esaurito. Esporta un backup dei dati.", "error");
    };
    const handleWeightLogged = (event: Event) => {
      const detail = (event as CustomEvent<{
        weight?: number;
        weightLogs?: { date: string; weight: number }[];
        userData?: Record<string, unknown>;
      }>).detail;
      if (!detail?.userData) return;
      setUserData(detail.userData);
      if (typeof detail.weight === "number" && detail.weight > 0) {
        setCurrentWeight(detail.weight);
      }
      if (Array.isArray(detail.weightLogs)) {
        setWeightLogs(detail.weightLogs);
      }
    };
    const handleRoutinesImported = (event: Event) => {
      const detail = (event as CustomEvent<{
        routines?: RoutineData[];
        customExercises?: ExerciseData[];
      }>).detail;
      if (Array.isArray(detail?.routines)) setRoutines(detail.routines);
      if (detail?.customExercises?.length) {
        setExercises((prev) => {
          const ids = new Set(prev.map((exercise) => exercise.id));
          const additions = detail.customExercises!.filter((exercise) => !ids.has(exercise.id));
          return additions.length ? [...prev, ...additions] : prev;
        });
      }
    };
    window.addEventListener("liftlab:storage-error", handleStorageError);
    window.addEventListener(WEIGHT_LOGGED_EVENT, handleWeightLogged);
    window.addEventListener(ROUTINES_IMPORTED_EVENT, handleRoutinesImported);
    return () => {
      window.removeEventListener("liftlab:storage-error", handleStorageError);
      window.removeEventListener(WEIGHT_LOGGED_EVENT, handleWeightLogged);
      window.removeEventListener(ROUTINES_IMPORTED_EVENT, handleRoutinesImported);
    };
  }, []);

  const t = useCallback(
    (key: string) => translations[language]?.[key] || translations["en"]?.[key] || key,
    [language],
  );

  const updatePRsFromWorkout = async (_workout: RoutineData) => {
    // PRs are built reactively from workoutLogs in workoutUtils
  };

  const handleSaveRoutine = async (
    updatedRoutine: RoutineData,
    isWorkout: boolean = true,
  ) => {
    if (!isWorkout) {
      setRoutines((prev) => {
        const exists = prev.find((r) => r.id === updatedRoutine.id);
        if (exists)
          return prev.map((r) =>
            r.id === updatedRoutine.id ? updatedRoutine : r,
          );
        return [updatedRoutine, ...prev];
      });
      setEditingRoutineDraft(null);
      removeJsonAtomic("liftlab_routine_edit_draft");
      setActiveTab("workout");
      return;
    }

    const completedLog = buildCompletedWorkoutLog(updatedRoutine);
    if (completedLog.exercises.length === 0) {
      showToast(t("complete_at_least_one_set") || "Completa almeno una serie prima di terminare.", "error");
      return;
    }

    // Freestyle / empty workout -> prompt to save as new routine or log only
    const effectiveLiveRoutineId = liveRoutineId ?? activeRoutineId;
    if (effectiveLiveRoutineId === "empty" || !effectiveLiveRoutineId || updatedRoutine.id === "empty") {
      setPendingWorkout(updatedRoutine);
      setIsEmptyPromptOpen(true);
      return;
    }

    // Routine-based workout: check if template modified
    const baseRoutine = routines.find(
      (r) => r.id === effectiveLiveRoutineId || r.id === updatedRoutine.id,
    );
    if (baseRoutine && hasRoutineTemplateChanged(baseRoutine, updatedRoutine)) {
      setPendingLiveWorkoutToFinish(updatedRoutine);
      setIsUpdateTemplatePromptOpen(true);
      return;
    }

    // Baseline template unchanged: log session directly without mutating routine template
    const newGuestLog = {
      id: crypto.randomUUID(),
      routineId: updatedRoutine.id,
      routineName: updatedRoutine.name || "Workout",
      exercises: completedLog.exercises,
      duration: updatedRoutine.duration,
      plannedSetCount: countPlannedSets(updatedRoutine),
      date: new Date(),
      userId: "guest",
    };
    setWorkoutLogs((prev) => [newGuestLog as any, ...prev]);
    await teardownLiveSession();
    setPendingWorkout(null);
    setIsEmptyPromptOpen(false);
    setLastWorkoutData(newGuestLog);
    setActiveTab("workout_summary");
  };

  const handleConfirmUpdateTemplate = async (updateTemplate: boolean) => {
    if (!pendingLiveWorkoutToFinish || isConfirming) return;
    setIsConfirming(true);

    try {
      const completedLog = buildCompletedWorkoutLog(pendingLiveWorkoutToFinish);
      if (completedLog.exercises.length === 0) {
        showToast(t("complete_at_least_one_set") || "Completa almeno una serie prima di terminare.", "error");
        return;
      }

      if (updateTemplate) {
        const templateToSave = buildTemplateFromLiveWorkout(pendingLiveWorkoutToFinish);
        setRoutines((prev) => {
          const exists = prev.find((r) => r.id === templateToSave.id);
          if (exists) {
            return prev.map((r) =>
              r.id === templateToSave.id ? templateToSave : r,
            );
          }
          return [templateToSave, ...prev];
        });
      }

      const newGuestLog = {
        id: crypto.randomUUID(),
        routineId: pendingLiveWorkoutToFinish.id,
        routineName: pendingLiveWorkoutToFinish.name || "Workout",
        exercises: completedLog.exercises,
        duration: pendingLiveWorkoutToFinish.duration,
        plannedSetCount: countPlannedSets(pendingLiveWorkoutToFinish),
        date: new Date(),
        userId: "guest",
      };
      setWorkoutLogs((prev) => [newGuestLog as any, ...prev]);
      await teardownLiveSession();
      setPendingLiveWorkoutToFinish(null);
      setIsUpdateTemplatePromptOpen(false);
      setLastWorkoutData(newGuestLog);
      setActiveTab("workout_summary");
    } finally {
      setIsConfirming(false);
    }
  };

  const handleConfirmEmptySave = async (saveAsRoutine: boolean) => {
    if (!pendingWorkout || isConfirming) return;
    setIsConfirming(true);

    try {
      const completedLog = buildCompletedWorkoutLog(pendingWorkout);
      if (completedLog.exercises.length === 0) {
        showToast(t("complete_at_least_one_set") || "Completa almeno una serie prima di terminare.", "error");
        return;
      }
      if (saveAsRoutine) {
        const newRoutine: RoutineData = {
          ...buildTemplateFromLiveWorkout(pendingWorkout),
          id: crypto.randomUUID(),
          name: pendingWorkout.name || `Routine ${routines.length + 1}`,
        };
        setRoutines((prev) => [newRoutine, ...prev]);
      }
      const newEmptyLog = {
        id: crypto.randomUUID(),
        routineId: pendingWorkout.id,
        routineName: pendingWorkout.name || "Workout",
        exercises: completedLog.exercises,
        duration: pendingWorkout.duration,
        plannedSetCount: countPlannedSets(pendingWorkout),
        date: new Date(),
        userId: "guest",
      };
      setWorkoutLogs((prev) => [newEmptyLog as any, ...prev]);
      await teardownLiveSession();
      setPendingWorkout(null);
      setIsEmptyPromptOpen(false);
      setLastWorkoutData(newEmptyLog);
      setActiveTab("workout_summary");
    } finally {
      setIsConfirming(false);
    }
  };

  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;
  const prevTabRef = useRef(prevTab);
  prevTabRef.current = prevTab;
  const isLiveWorkoutActiveRef = useRef(isLiveWorkoutActive);
  isLiveWorkoutActiveRef.current = isLiveWorkoutActive;
  const routinesRef = useRef(routines);
  routinesRef.current = routines;
  const workoutLogsRef = useRef(workoutLogs);
  workoutLogsRef.current = workoutLogs;
  const liveRoutineIdRef = useRef(liveRoutineId);
  liveRoutineIdRef.current = liveRoutineId;
  const activeRoutineIdRef = useRef(activeRoutineId);
  activeRoutineIdRef.current = activeRoutineId;
  const overlayBackHandlerRef = useRef<null | (() => boolean)>(null);

  const navigateTo = useCallback((tab: string) => {
    setPrevTab(activeTabRef.current);
    setActiveTab(tab);
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    window.history.pushState({ tab }, "", window.location.href);
  }, []);

  const dismissSubview = (currentTab = activeTabRef.current) => {
    const safePrev =
      prevTabRef.current === "live_editor" && !isLiveWorkoutActiveRef.current
        ? "workout"
        : prevTabRef.current && prevTabRef.current !== currentTab
          ? prevTabRef.current
          : "dashboard";
    if (currentTab === "routine_editor") {
      setEditingRoutineDraft(null);
      removeJsonAtomic("liftlab_routine_edit_draft");
      setActiveTab("workout");
      return;
    }
    if (currentTab === "workout_summary") {
      setActiveTab("workout");
      return;
    }
    if (currentTab === "exercise_details") {
      setActiveExercise(null);
      setActiveTab(safePrev);
      return;
    }
    if (currentTab === "live_editor") {
      setActiveTab("workout");
      return;
    }
    setActiveTab(safePrev);
  };

  useEffect(() => {
    overlayBackHandlerRef.current = () => {
      if (isImportBackupConfirmOpen) {
        setIsImportBackupConfirmOpen(false);
        setPendingBackupData(null);
        return true;
      }
      if (isReplaceWorkoutConfirmOpen) {
        setIsReplaceWorkoutConfirmOpen(false);
        setPendingStartRoutineId(null);
        return true;
      }
      if (showPrivacyPolicy) {
        setShowPrivacyPolicy(false);
        return true;
      }
      if (showTOS) {
        setShowTOS(false);
        return true;
      }
      if (isDeleteAccountConfirmOpen) {
        setIsDeleteAccountConfirmOpen(false);
        return true;
      }
      if (showTutorial) {
        setShowTutorial(false);
        localStorage.setItem("liftlab_tutorial_completed", "true");
        return true;
      }
      return false;
    };
  }, [
    isDeleteAccountConfirmOpen,
    isImportBackupConfirmOpen,
    isReplaceWorkoutConfirmOpen,
    showPrivacyPolicy,
    showTOS,
    showTutorial,
  ]);

  const handleInAppBack = (fromPopState = false) => {
    const current = activeTabRef.current;
    const backEvent = new CustomEvent("liftlab:back", { cancelable: true });
    window.dispatchEvent(backEvent);
    if (backEvent.defaultPrevented) {
      if (fromPopState) {
        window.history.pushState({ tab: current }, "", window.location.href);
      }
      return;
    }
    if (overlayBackHandlerRef.current?.()) {
      if (fromPopState) {
        window.history.pushState({ tab: current }, "", window.location.href);
      }
      return;
    }
    const isMainTab = ["dashboard", "library", "workout", "progress"].includes(current);
    if (!isMainTab) {
      if (fromPopState) {
        window.history.pushState({ tab: current }, "", window.location.href);
      }
      dismissSubview(current);
      return;
    }
    if (current !== "dashboard") {
      if (fromPopState) {
        window.history.pushState({ tab: current }, "", window.location.href);
      }
      setActiveTab("dashboard");
      return;
    }
    if (fromPopState) {
      window.history.pushState({ tab: current }, "", window.location.href);
    }
    // Minimize app to keep process warm in background without cold restarts
    try {
      (CapacitorApp as any).minimizeApp?.();
    } catch {
      try {
        (CapacitorApp as any).exitApp?.();
      } catch {}
    }
  };

  useEffect(() => {
    window.history.pushState({ tab: activeTabRef.current }, "", window.location.href);
    const handlePop = () => handleInAppBack(true);
    window.addEventListener("popstate", handlePop);
    let nativeBack: { remove: () => Promise<void> } | null = null;
    CapacitorApp.addListener("backButton", () => {
      handleInAppBack(false);
    }).then((listener) => {
      nativeBack = listener;
    });
    return () => {
      window.removeEventListener("popstate", handlePop);
      nativeBack?.remove();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Handle launcher shortcuts (e.g. liftlab://workout or liftlab://routines)
  useEffect(() => {
    let urlListener: { remove: () => Promise<void> } | null = null;
    CapacitorApp.addListener("appUrlOpen", (event) => {
      if (!event?.url) return;
      if (event.url.includes("workout")) {
        setActiveTab("workout");
      } else if (event.url.includes("routines")) {
        setActiveTab("library");
      }
    }).then((listener) => {
      urlListener = listener;
    });

    return () => {
      urlListener?.remove();
    };
  }, [setActiveTab]);

  const beginFreshLiveWorkout = useCallback(async (id: string) => {
    await stopLiveWorkoutNotification();
    removeJsonAtomic("liftlab_live_progress");
    localStorage.removeItem("liftlab_live_elapsed");
    localStorage.removeItem("liftlab_live_rest_timer");
    setTransientLiveRoutine(null);
    localStorage.setItem("liftlab_live_started_at", String(Date.now()));
    localStorage.setItem("liftlab_is_live_active", "true");
    localStorage.setItem("liftlab_active_routine_id", id);
    localStorage.setItem("liftlab_live_routine_id", id);
    setActiveRoutineId(id);
    setLiveRoutineId(id);
    setLiveWorkoutKey((prev) => prev + 1);
    setIsLiveWorkoutActive(true);
    const targetRoutine = routinesRef.current.find((r) => r.id === id);
    const firstEx = targetRoutine?.exercises?.[0];
    const startResult = await startLiveWorkoutNotification({
      currentExercise: firstEx?.title || targetRoutine?.name || "Live Workout",
      currentSetInfo: `Serie 1 di ${firstEx?.sets?.length || 1}`,
      restRemainingSeconds: 0,
      isResting: false,
    });
    if (startResult.permissionDenied) {
      showToast("Notifiche disattivate", "info");
    } else if (!startResult.ok) {
      showToast("Notifica workout non avviata", "error");
    }
    navigateTo("live_editor");
  }, [navigateTo]);

  const handleStartLiveWorkout = useCallback((id: string) => {
    if (isLiveWorkoutActiveRef.current) {
      setPendingStartRoutineId(id);
      setIsReplaceWorkoutConfirmOpen(true);
      return;
    }
    void beginFreshLiveWorkout(id);
  }, [beginFreshLiveWorkout]);

  const handleConfirmReplaceWorkout = () => {
    setIsReplaceWorkoutConfirmOpen(false);
    if (!pendingStartRoutineId) return;
    const nextId = pendingStartRoutineId;
    setPendingStartRoutineId(null);
    void beginFreshLiveWorkout(nextId);
  };

  const handleDiscardLiveWorkout = async () => {
    await teardownLiveSession();
    navigateTo("workout");
  };

  const handleRepeatLastWorkout = () => {
    if (!workoutLogs.length) {
      navigateTo("workout");
      return;
    }
    if (isLiveWorkoutActive) {
      showToast(t("finish_or_discard_first") || "Termina prima la sessione attiva", "info");
      return;
    }
    const latest = [...workoutLogs]
      .filter((log) => log?.exercises?.length)
      .sort((a, b) => getLogDate(b).getTime() - getLogDate(a).getTime())[0];
    if (!latest) return;
    const routine = {
      ...buildRoutineFromWorkoutLog(latest),
      sourceLogId: latest.id,
      tags: ["Repeat"],
      scheduledDay: undefined,
    } as RoutineData;
    removeJsonAtomic("liftlab_live_progress");
    localStorage.removeItem("liftlab_live_elapsed");
    localStorage.removeItem("liftlab_live_rest_timer");
    setTransientLiveRoutine(routine);
    localStorage.setItem("liftlab_live_started_at", String(Date.now()));
    localStorage.setItem("liftlab_is_live_active", "true");
    localStorage.setItem("liftlab_active_routine_id", routine.id);
    localStorage.setItem("liftlab_live_routine_id", routine.id);
    setActiveRoutineId(routine.id);
    setLiveRoutineId(routine.id);
    setLiveWorkoutKey((prev) => prev + 1);
    setIsLiveWorkoutActive(true);
    const firstEx = routine?.exercises?.[0];
    void startLiveWorkoutNotification({
      currentExercise: firstEx?.title || routine?.name || "Live Workout",
      currentSetInfo: `Serie 1 di ${firstEx?.sets?.length || 1}`,
      restRemainingSeconds: 0,
      isResting: false,
    }).then((startResult) => {
      if (startResult.permissionDenied) {
        showToast("Notifiche disattivate", "info");
      } else if (!startResult.ok) {
        showToast("Notifica workout non avviata", "error");
      }
    });
    navigateTo("live_editor");
  };

  const handleToggleFavoriteRoutine = useCallback(async (id: string) => {
    setRoutines((prev) =>
      prev.map((r) => (r.id === id ? { ...r, favorite: !r.favorite } : r)),
    );
  }, []);

  const handleSaveExerciseRestPreset = (title: string, seconds: number) => {
    const key = title.trim().toLowerCase();
    if (!key) return;
    setExerciseRestPresets((prev) => ({ ...prev, [key]: seconds }));
  };

  const handleToggleUnit = async (newUnit: string) => {
    const fromUnit = unit || "LBS";
    const toUnit = newUnit;
    if (fromUnit.trim().toUpperCase() !== toUnit.trim().toUpperCase()) {
      const convertAndRound = (val: any) => {
        const converted = convertWeight(val, fromUnit, toUnit);
        return roundToGymWeight(converted, 2);
      };

      // Convert workoutLogs
      const convertedLogs = workoutLogs.map((log) => ({
        ...log,
        exercises: (log.exercises || []).map((ex: any) => ({
          ...ex,
          sets: (ex.sets || []).map((set: any) => ({
            ...set,
            weight: convertAndRound(set.weight),
          })),
        })),
      }));

      const convertRoutineWeights = (routine: RoutineData): RoutineData => ({
        ...routine,
        exercises: (routine.exercises || []).map((ex) => ({
          ...ex,
          sets: (ex.sets || []).map((set) => ({
            ...set,
            weight: convertAndRound(set.weight),
          })),
        })),
      });

      // Convert routines
      const convertedRoutines = routines.map(convertRoutineWeights);

      // Convert weightLogs
      const convertedWeightLogs = weightLogs.map((wl) => ({
        ...wl,
        weight: Number(convertAndRound(wl.weight)) || 0,
      }));

      // Convert currentWeight
      const convertedCurrentWeight = Number(convertAndRound(currentWeight)) || 0;

      // Convert custom exercises
      const convertedExercises = exercises.map((ex) => {
        if (!ex.id.startsWith("e_custom_")) return ex;
        return {
          ...ex,
          prWeight: ex.prWeight ? Number(convertAndRound(ex.prWeight)) : undefined,
          prRepsWeight: ex.prRepsWeight ? Number(convertAndRound(ex.prRepsWeight)) : undefined,
          oneRepMax: ex.oneRepMax ? Number(convertAndRound(ex.oneRepMax)) : undefined,
          sets: (ex.sets || []).map((s) => ({
            ...s,
            weight: convertAndRound(s.weight),
          })),
        };
      });

      // Convert transientLiveRoutine if active
      if (transientLiveRoutine) {
        setTransientLiveRoutine(convertRoutineWeights(transientLiveRoutine));
      }

      // Convert liftlab_live_progress if active
      const savedLiveProgress = readJson<RoutineData | null>("liftlab_live_progress", null);
      if (savedLiveProgress && Array.isArray(savedLiveProgress.exercises)) {
        writeJsonAtomic("liftlab_live_progress", convertRoutineWeights(savedLiveProgress));
      }

      // Convert liftlab_routine_edit_draft if present
      const savedEditDraft = readJson<RoutineData | null>("liftlab_routine_edit_draft", null);
      if (savedEditDraft && Array.isArray(savedEditDraft.exercises)) {
        const convertedDraft = convertRoutineWeights(savedEditDraft);
        writeJsonAtomic("liftlab_routine_edit_draft", convertedDraft);
        setEditingRoutineDraft(convertedDraft);
      } else if (editingRoutineDraft && Array.isArray(editingRoutineDraft.exercises)) {
        setEditingRoutineDraft(convertRoutineWeights(editingRoutineDraft));
      }

      setWorkoutLogs(convertedLogs);
      setRoutines(convertedRoutines);
      setWeightLogs(convertedWeightLogs);
      setCurrentWeight(convertedCurrentWeight);
      setExercises(convertedExercises);

      writeJsonAtomic("liftlab_workout_logs", convertedLogs);
      writeJsonAtomic("liftlab_routines", convertedRoutines);
      writeJsonAtomic("liftlab_weight_logs", convertedWeightLogs);
      writeJsonAtomic(
        "liftlab_custom_exercises",
        convertedExercises.filter((e) => e.id.startsWith("e_custom_")),
      );
      setUnit(newUnit);
      await saveUserData({
        unit: newUnit,
        currentWeight: convertedCurrentWeight,
        weightLogs: convertedWeightLogs,
      });
    } else {
      setUnit(newUnit);
      await saveUserData({ unit: newUnit });
    }
  };

  const handleSetOneRepMaxFormula = async (formula: OneRepMaxFormula) => {
    setOneRepMaxFormula(formula);
    await saveUserData({ oneRepMaxFormula: formula });
  };

  const handleAddExercise = async (newEx: any) => {
    try {
      if (newEx.id.startsWith("e_custom_")) {
        const saved = localStorage.getItem("liftlab_custom_exercises");
        let customList: any[] = [];
        if (saved) {
          try {
            customList = JSON.parse(saved);
          } catch (e) {}
        }
        customList.push(newEx);
        writeJsonAtomic("liftlab_custom_exercises", customList);
        setExercises((prev) => [...prev, newEx]);
      } else {
        setExercises((prev) => [...prev, newEx]);
      }
      if (activeTab !== "routine_editor" && activeTab !== "live_editor") {
        setActiveTab(prevTab);
      }
    } catch (error) {
      console.error("Error adding exercise:", error);
    }
  };

  const handleUpdateWeight = () => {
    const num = parseGymNumber(weightInput);
    if (num === null || num <= 0 || num > 1000) return;
    setAppWeight(num);
    setIsWeightModalOpen(false);
  };

  const getPreviousSetsForImportedExercise = (title: string) => {
    const target = normalizeRoutineImportText(title);
    if (!target) return [];
    const matchesTitle = (candidateTitle?: string) => {
      const candidate = normalizeRoutineImportText(candidateTitle);
      return candidate === target || candidate.includes(target) || target.includes(candidate);
    };

    const sortedLogs = [...workoutLogs].sort((a, b) => {
      const aTime = a?.date ? new Date(a.date).getTime() : 0;
      const bTime = b?.date ? new Date(b.date).getTime() : 0;
      return bTime - aTime;
    });

    for (const log of sortedLogs) {
      const found = log?.exercises?.find((exercise: any) => matchesTitle(exercise?.title));
      const sets = found?.sets
        ?.filter((set: any) => set.weight !== "" && set.weight !== undefined && set.weight !== null)
        .map((set: any) => ({ weight: set.weight, reps: set.reps ?? "" }));
      if (sets?.length) return sets;
    }

    for (const routine of routines) {
      const found = routine.exercises?.find((exercise) => matchesTitle(exercise.title));
      const sets = found?.sets
        ?.filter((set) => set.weight !== "" && set.weight !== undefined && set.weight !== null)
        .map((set) => ({ weight: set.weight, reps: set.reps ?? "" }));
      if (sets?.length) return sets;
    }

    return [];
  };

  const fillImportedRoutineWeights = (routine: RoutineData): RoutineData => ({
    ...routine,
    exercises: routine.exercises.map((exercise) => {
      const previousSets = getPreviousSetsForImportedExercise(exercise.title);
      if (!previousSets.length) return exercise;
      return {
        ...exercise,
        sets: exercise.sets.map((set, index) => {
          const previous = previousSets[index] ?? previousSets[previousSets.length - 1];
          return {
            ...set,
            weight: set.weight === "" ? previous.weight : set.weight,
            reps: set.reps === "" ? previous.reps : set.reps,
          };
        }),
      };
    }),
  });

  const createMissingImportedExercises = async (routine: RoutineData) => {
    const knownExercises = exercisesRef.current;
    const existingTitles = new Set(knownExercises.map((exercise) => normalizeRoutineImportText(exercise.title)));
    const customExercises: ExerciseData[] = [];

    for (const exercise of routine.exercises) {
      const key = normalizeRoutineImportText(exercise.title);
      if (!key || existingTitles.has(key)) continue;
      const matched = findRoutineCatalogMatch(exercise.title, knownExercises);
      if (matched) {
        existingTitles.add(key);
        continue;
      }
      existingTitles.add(key);
      customExercises.push({
        id: `e_custom_import_${Date.now()}_${++importExerciseCounterRef.current}`,
        title: exercise.title,
        category: exercise.category || "Custom",
        type: "Custom",
        equipment: exercise.type || "Custom",
        notes: exercise.notes || "Created automatically from routine import.",
        sets: [],
        muscleFocus: [exercise.category || "Custom"],
        image: exercise.image || "https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&q=80&w=200&h=200",
      });
    }

    if (!customExercises.length) return 0;
    exercisesRef.current = [...knownExercises, ...customExercises];
    setExercises((prev) => [...prev, ...customExercises]);
    return customExercises.length;
  };

  const handleImportRoutine = async (file: File) => {
    try {
      const text = await file.text();
      const parsedRoutines = parseLiftLabRoutineText(text, exercises) as RoutineData[];
      if (parsedRoutines.length === 0) {
        showToast(t("no_routines_found") || "Nessuna scheda trovata da importare.", "error");
        return;
      }

      let totalCustomCreated = 0;
      const importedNames: string[] = [];

      for (const parsedRoutine of parsedRoutines) {
        const customCreated = await createMissingImportedExercises(parsedRoutine);
        totalCustomCreated += customCreated;
        const importedRoutine = fillImportedRoutineWeights(parsedRoutine);
        await handleSaveRoutine(importedRoutine, false);
        setActiveRoutineId(importedRoutine.id);
        importedNames.push(importedRoutine.name);
      }

      const namesStr = importedNames.map((n) => `"${n}"`).join(", ");
      showToast(
        totalCustomCreated > 0
          ? `Imported ${parsedRoutines.length} routine(s): ${namesStr}. Created ${totalCustomCreated} custom exercise(s).`
          : `Imported ${parsedRoutines.length} routine(s): ${namesStr}`,
        "success",
      );
    } catch (error) {
      console.error("Routine import failed:", error);
      showToast(error instanceof Error ? error.message : (t("import_failed_check_file") || "Importazione fallita"), "error");
    }
  };

  const handleDeleteRoutine = useCallback(async (id: string) => {
    if (isLiveWorkoutActiveRef.current && (liveRoutineIdRef.current === id || activeRoutineIdRef.current === id)) {
      showToast(t("cannot_delete_active_routine") || "Scheda in uso", "error");
      return;
    }
    const list = routinesRef.current;
    const idx = list.findIndex((r) => r.id === id);
    const removed = idx >= 0 ? list[idx] : null;
    const prevId = idx > 0 ? list[idx - 1]?.id : null;
    const nextId = idx >= 0 && idx < list.length - 1 ? list[idx + 1]?.id : null;
    const wasActive = activeRoutineIdRef.current === id;
    setRoutines((prev) => prev.filter((r) => r.id !== id));
    if (wasActive) {
      setActiveRoutineId(null);
    }
    if (removed) {
      const undoLabel = language === "it" ? "Annulla" : language === "es" ? "Deshacer" : "Undo";
      const msg =
        language === "it"
          ? `Scheda “${removed.name}” eliminata`
          : language === "es"
            ? `Rutina “${removed.name}” eliminada`
            : `Routine “${removed.name}” deleted`;
      showToast(msg, "info", {
        durationMs: 5000,
        action: {
          label: undoLabel,
          onClick: () => {
            setRoutines((prev) => {
              if (prev.some((r) => r.id === removed.id)) return prev;
              const next = [...prev];
              const afterPrev = prevId ? next.findIndex((r) => r.id === prevId) : -1;
              const beforeNext = nextId ? next.findIndex((r) => r.id === nextId) : -1;
              const insertAt =
                afterPrev >= 0
                  ? afterPrev + 1
                  : beforeNext >= 0
                    ? beforeNext
                    : Math.min(idx, next.length);
              next.splice(insertAt, 0, removed);
              return next;
            });
            if (wasActive && activeRoutineIdRef.current === null) {
              setActiveRoutineId(removed.id);
            }
          },
        },
      });
    }
  }, [language, t]);

  const handleDeleteWorkoutLog = useCallback(async (logId: string) => {
    const getKey = (l: any) => l.id || String(getLogDate(l).getTime());
    const list = workoutLogsRef.current;
    const idx = list.findIndex((l) => getKey(l) === logId);
    const removed = idx >= 0 ? list[idx] : null;
    const prevKey = idx > 0 ? getKey(list[idx - 1]) : null;
    const nextKey = idx >= 0 && idx < list.length - 1 ? getKey(list[idx + 1]) : null;
    setWorkoutLogs((prev) => prev.filter((l) => getKey(l) !== logId));
    if (removed) {
      const undoLabel = language === "it" ? "Annulla" : language === "es" ? "Deshacer" : "Undo";
      const msg =
        language === "it"
          ? "Allenamento eliminato"
          : language === "es"
            ? "Entrenamiento eliminado"
            : "Workout deleted";
      showToast(msg, "info", {
        durationMs: 5000,
        action: {
          label: undoLabel,
          onClick: () => {
            setWorkoutLogs((prev) => {
              const key = getKey(removed);
              if (prev.some((l) => getKey(l) === key)) return prev;
              const next = [...prev];
              const afterPrev = prevKey ? next.findIndex((l) => getKey(l) === prevKey) : -1;
              const beforeNext = nextKey ? next.findIndex((l) => getKey(l) === nextKey) : -1;
              const insertAt =
                afterPrev >= 0
                  ? afterPrev + 1
                  : beforeNext >= 0
                    ? beforeNext
                    : Math.min(idx, next.length);
              next.splice(insertAt, 0, removed);
              return next;
            });
          },
        },
      });
    }
  }, [language]);

  const handleDuplicateRoutine = useCallback(async (routine: RoutineData) => {
    const copyWord = t("copy_suffix") || "Copia";
    const duplicated: RoutineData = {
      ...routine,
      id: crypto.randomUUID(),
      name: `${routine.name} (${copyWord})`,
    };
    setRoutines((prev) => [...prev, duplicated]);
  }, [t]);

  const handleDeleteCustomExercise = useCallback((exerciseId: string) => {
    if (!exerciseId || !exerciseId.startsWith("e_custom_")) return;
    setExercises((prev) => {
      const next = prev.filter((e) => e.id !== exerciseId);
      const customOnly = next.filter((e) => e.id?.startsWith("e_custom_"));
      writeJsonAtomic("liftlab_custom_exercises", customOnly);
      return next;
    });
    setActiveExercise((curr) => (curr?.id === exerciseId ? null : curr));
  }, []);

  const setAppLanguage = useCallback((lang: string) => {
    setLanguage(lang);
    saveUserData({ language: lang });
  }, [saveUserData]);

  const setAppRestTimer = useCallback((time: number) => {
    setRestTimer(time);
    saveUserData({ restTimer: time });
  }, [saveUserData]);

  const handleSetShowRpe = useCallback(async (show: boolean) => {
    setShowRpe(show);
    await saveUserData({ showRpe: show });
  }, [saveUserData]);

  const setAppWeight = useCallback((w: number) => {
    setCurrentWeight(w);
    const newLog = { date: new Date().toISOString(), weight: w };
    const updated = [...weightLogsRef.current, newLog];
    weightLogsRef.current = updated;
    setWeightLogs(updated);
    saveUserData({ currentWeight: w, weightLogs: updated });
  }, [saveUserData]);

  const setAppDashboardStats = useCallback((stats: string[]) => {
    setDashboardStats(stats);
    saveUserData({ dashboardStats: stats });
  }, [saveUserData]);

  const handleCreateRoutine = useCallback(() => {
    const freshDraft: RoutineData = {
      id: crypto.randomUUID(),
      name: "",
      duration: 60,
      tags: [],
      exercises: [],
    };
    setEditingRoutineDraft(freshDraft);
    setActiveRoutineId(freshDraft.id);
    writeJsonAtomic("liftlab_routine_edit_draft", freshDraft);
    navigateTo("routine_editor");
  }, [navigateTo]);

  const handleOpenExerciseDetails = useCallback((ex: ExerciseData) => {
    setActiveExercise(ex);
    navigateTo("exercise_details");
  }, [navigateTo]);

  const handleDetailsAddExercise = (exDef: ExerciseData) => {
    const titleKey = String(exDef.title || "").trim().toLowerCase();
    const newEx: ExerciseData = {
      id: crypto.randomUUID(),
      title: exDef.title,
      category: exDef.category,
      type: exDef.type,
      image: exDef.image,
      equipment: exDef.equipment,
      notes: savedExerciseNotes[titleKey] || "",
      restTimer: getExerciseRestPreset(exDef, exerciseRestPresets, restTimer),
      sets: [
        { id: crypto.randomUUID(), weight: "", reps: "", completed: false },
      ],
    };

    if (prevTab === "routine_editor") {
      setEditingRoutineDraft((prev) => {
        const base =
          (prev && (!activeRoutineId || prev.id === activeRoutineId) ? prev : null) ||
          readJson<RoutineData | null>("liftlab_routine_edit_draft", null) ||
          routines.find((r) => r.id === activeRoutineId) || {
            id: activeRoutineId || crypto.randomUUID(),
            name: "",
            duration: 60,
            tags: [],
            exercises: [],
          };
        const updated: RoutineData = {
          ...base,
          exercises: [...(base.exercises || []), newEx],
        };
        writeJsonAtomic("liftlab_routine_edit_draft", updated);
        return updated;
      });
      window.dispatchEvent(
        new CustomEvent("liftlab:routine-add-exercise", { detail: newEx })
      );
    } else if (prevTab === "live_editor") {
      const live = readJson<RoutineData | null>("liftlab_live_progress", null);
      if (live) {
        const updatedLive = {
          ...live,
          exercises: [...(live.exercises || []), newEx],
        };
        writeJsonAtomic("liftlab_live_progress", updatedLive);
        window.dispatchEvent(
          new CustomEvent("liftlab:live-add-exercise", { detail: newEx })
        );
      }
    } else if (activeRoutineId) {
      setRoutines((prev) =>
        prev.map((r) =>
          r.id === activeRoutineId
            ? { ...r, exercises: [...(r.exercises || []), newEx] }
            : r,
        ),
      );
    }
    setActiveTab(prevTab);
  };

  const loadStarterRoutines = useCallback(() => {
    setRoutines(DEFAULT_STARTER_ROUTINES);
    writeJsonAtomic("liftlab_routines", DEFAULT_STARTER_ROUTINES);
    showToast(language === "it" ? "Schede iniziali caricate" : (t("restore_starter_routines") || "Starter routines loaded"), "success");
  }, [language, t]);

  return {
    userData,
    setUserData,
    saveUserData,
    sharingRoutine,
    setSharingRoutine,
    isImportCodeOpen,
    setIsImportCodeOpen,
    activeTab,
    setActiveTab,
    prevTab,
    setPrevTab,
    lastWorkoutData,
    setLastWorkoutData,
    isLiveWorkoutActive,
    setIsLiveWorkoutActive,
    liveWorkoutKey,
    setLiveWorkoutKey,
    isConfirming,
    setIsConfirming,
    exercises,
    isExerciseCatalogLoading,
    setExercises,
    routines,
    setRoutines,
    activeRoutineId,
    setActiveRoutineId,
    liveRoutineId,
    activeExercise,
    setActiveExercise,
    dashboardStats,
    setDashboardStats,
    weeklyGoal,
    setWeeklyGoal,
    showTutorial,
    setShowTutorial,
    currentWeight,
    setCurrentWeight,
    weightLogs,
    setWeightLogs,
    language,
    setLanguage,
    theme,
    setTheme,
    setAppTheme,
    unit,
    setUnit,
    isEmptyPromptOpen,
    setIsEmptyPromptOpen,
    userName,
    setUserName,
    restTimer,
    setRestTimer,
    showRpe,
    setShowRpe,
    isDeleteAccountConfirmOpen,
    setIsDeleteAccountConfirmOpen,
    isWeightModalOpen,
    setIsWeightModalOpen,
    weightInput,
    setWeightInput,
    isReplaceWorkoutConfirmOpen,
    setIsReplaceWorkoutConfirmOpen,
    pendingStartRoutineId,
    setPendingStartRoutineId,
    pendingWorkout,
    setPendingWorkout,
    transientLiveRoutine,
    setTransientLiveRoutine,
    workoutLogs,
    setWorkoutLogs,
    exerciseRestPresets,
    setExerciseRestPresets,
    showPrivacyPolicy,
    setShowPrivacyPolicy,
    showTOS,
    setShowTOS,
    showCookieConsent,
    setShowCookieConsent,
    savedExerciseNotes,
    t,
    handleExportData,
    handleImportData,
    isImportBackupConfirmOpen,
    setIsImportBackupConfirmOpen,
    pendingBackupData,
    handleConfirmImportBackup,
    handleCancelImportBackup,
    handleRestorePreImportBackup,
    handleDeleteAccount,
    handleDeleteAccountConfirmed,
    finishTutorial,
    updatePRsFromWorkout,
    handleSaveRoutine,
    handleConfirmEmptySave,
    handleConfirmReplaceWorkout,
    handleDiscardLiveWorkout,
    navigateTo,
    dismissSubview,
    handleInAppBack,
    handleStartLiveWorkout,
    handleRepeatLastWorkout,
    handleToggleFavoriteRoutine,
    handleSaveExerciseRestPreset,
    handleToggleUnit,
    handleAddExercise,
    handleDeleteCustomExercise,
    handleUpdateWeight,
    getPreviousSetsForImportedExercise,
    fillImportedRoutineWeights,
    createMissingImportedExercises,
    handleImportRoutine,
    handleDeleteRoutine,
    handleDeleteWorkoutLog,
    handleDuplicateRoutine,
    setAppLanguage,
    setAppRestTimer,
    handleSetShowRpe,
    oneRepMaxFormula,
    setOneRepMaxFormula,
    handleSetOneRepMaxFormula,
    setAppWeight,
    setAppDashboardStats,
    handleCreateRoutine,
    handleOpenExerciseDetails,
    handleDetailsAddExercise,
    isUpdateTemplatePromptOpen,
    setIsUpdateTemplatePromptOpen,
    handleConfirmUpdateTemplate,
    pendingLiveWorkoutToFinish,
    setPendingLiveWorkoutToFinish,
    editingRoutineDraft,
    setEditingRoutineDraft,
    restartTutorial,
    loadStarterRoutines,
  };
}
