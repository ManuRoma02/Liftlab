/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useState, useEffect, useCallback, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Dumbbell, LayoutDashboard, Database, Scale, Save, LineChart as LucideLineChart, Sparkles, X } from "lucide-react";
import { useWorkoutData } from "./hooks/useWorkoutData";
import { subscribeOtaEvents, reloadOtaApp, type OtaManifest } from "./lib/otaUpdate";
import { useAndroidSwipeBack } from "./lib/useAndroidSwipeBack";

import { Dashboard } from "./components/Dashboard";
import { Workout } from "./components/Workout";
import { ConfirmModal } from "./components/common/ConfirmModal";
import { CookieBanner } from "./components/common/CookieBanner";

const Library = React.lazy(() => import("./components/Library").then(m => ({ default: m.Library })));
const Progress = React.lazy(() => import("./components/Progress").then(m => ({ default: m.Progress })));
const Settings = React.lazy(() => import("./components/Settings").then(m => ({ default: m.Settings })));
const OnboardingTutorial = React.lazy(() => import("./components/OnboardingTutorial").then(m => ({ default: m.OnboardingTutorial })));
const RoutineEditor = React.lazy(() => import("./components/RoutineEditor").then(m => ({ default: m.RoutineEditor })));
const WorkoutSummaryView = React.lazy(() => import("./components/WorkoutSummaryView").then(m => ({ default: m.WorkoutSummaryView })));
const PrivacyPolicyModal = React.lazy(() => import("./components/common/PrivacyPolicyModal").then(m => ({ default: m.PrivacyPolicyModal })));
const TOSModal = React.lazy(() => import("./components/common/TOSModal").then(m => ({ default: m.TOSModal })));
const ShareRoutineModal = React.lazy(() => import("./components/common/ShareRoutineModal").then(m => ({ default: m.ShareRoutineModal })));
const ImportRoutineModal = React.lazy(() => import("./components/common/ImportRoutineModal").then(m => ({ default: m.ImportRoutineModal })));
const ExerciseDetails = React.lazy(() => import("./components/common/ExerciseDetails").then(m => ({ default: m.ExerciseDetails })));
const AddExercise = React.lazy(() => import("./components/common/AddExercise").then(m => ({ default: m.AddExercise })));

import { parseLiftLabRoutineText } from "./lib/routineImport";
import { parseGymNumber } from "./lib/workoutUtils";
import { removeJsonAtomic } from "./lib/storage";
import { showToast } from "./lib/toast";
import type { RoutineData } from "./types/workout";
import { ToastViewport } from "./components/common/ToastViewport";
import { OtaNotesView } from "./components/common/OtaNotesView";
import { LiftLabMark } from "./components/common/LiftLabBrand";
import { LaunchSplash } from "./components/common/LaunchSplash";
import { AnimatePresence, motion } from "motion/react";
import { triggerHaptic, hapticPress } from "./lib/haptics";
import { useModalDismiss, useModalFocusTrap } from "./lib/modalStack";
import {
  APPLE_SPRINGS,
  CURTAIN_TRANSITION,
  ERROR_SHAKE_TRANSITION,
  ERROR_SHAKE_X,
  MODAL_SCALE_VARIANTS,
  MODAL_TRANSITION,
  getCurtainDragElastic,
  getCurtainVariants,
  shouldDismissCurtain,
} from "./lib/motion";
import { useLiftMotion } from "./lib/useLiftMotion";
import { NOTHING_TRANSITIONS, loadOptionalGoogleFonts } from "./lib/theme";

export default function App() {
  const { reduce, pressTransition, reducedFade } = useLiftMotion();
  const [showLaunchSplash, setShowLaunchSplash] = useState(true);
  const {
    userData,
    sharingRoutine,
    setSharingRoutine,
    isImportCodeOpen,
    setIsImportCodeOpen,
    activeTab,
    setActiveTab,
    prevTab,
    lastWorkoutData,
    isLiveWorkoutActive,
    liveWorkoutKey,
    isConfirming,
    exercises,
    isExerciseCatalogLoading,
    routines,
    activeRoutineId,
    setActiveRoutineId,
    liveRoutineId,
    activeExercise,
    setActiveExercise,
    dashboardStats,
    weeklyGoal,
    setWeeklyGoal,
    showTutorial,
    currentWeight,
    weightLogs,
    language,
    unit,
    isEmptyPromptOpen,
    setIsEmptyPromptOpen,
    isUpdateTemplatePromptOpen,
    setIsUpdateTemplatePromptOpen,
    handleConfirmUpdateTemplate,
    setPendingLiveWorkoutToFinish,
    editingRoutineDraft,
    setEditingRoutineDraft,
    userName,
    restTimer,
    showRpe,
    isDeleteAccountConfirmOpen,
    setIsDeleteAccountConfirmOpen,
    isWeightModalOpen,
    setIsWeightModalOpen,
    weightInput,
    setWeightInput,
    isReplaceWorkoutConfirmOpen,
    setIsReplaceWorkoutConfirmOpen,
    pendingWorkout,
    setPendingWorkout,
    transientLiveRoutine,
    workoutLogs,
    exerciseRestPresets,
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
    handleSaveRoutine,
    handleConfirmEmptySave,
    handleConfirmReplaceWorkout,
    handleDiscardLiveWorkout,
    navigateTo,
    dismissSubview,
    handleStartLiveWorkout,
    handleRepeatLastWorkout,
    handleToggleFavoriteRoutine,
    handleSaveExerciseRestPreset,
    handleToggleUnit,
    handleAddExercise,
    handleUpdateWeight,
    handleImportRoutine,
    handleDeleteRoutine,
    handleDeleteWorkoutLog,
    handleDuplicateRoutine,
    setAppLanguage,
    setAppRestTimer,
    handleSetShowRpe,
    oneRepMaxFormula,
    handleSetOneRepMaxFormula,
    setAppWeight,
    setAppDashboardStats,
    handleCreateRoutine,
    handleOpenExerciseDetails,
    handleDetailsAddExercise,
    createMissingImportedExercises,
    fillImportedRoutineWeights,
    theme,
    setAppTheme,
    restartTutorial,
    loadStarterRoutines,
  } = useWorkoutData();

  const isMainTab = ["dashboard", "library", "workout", "progress"].includes(activeTab);
  const SUBVIEW_TABS = ["exercise_details", "routine_editor", "workout_summary", "settings", "add_exercise"] as const;
  const isSubview =
    SUBVIEW_TABS.includes(activeTab as any) &&
    (activeTab !== "exercise_details" || Boolean(activeExercise));
  const effectiveTab = isMainTab
    ? activeTab
    : ["dashboard", "library", "workout", "progress"].includes(prevTab)
      ? prevTab
      : "dashboard";
  const lastSubviewRef = useRef<ReactNode>(null);

  const safePrevTab = prevTab === "live_editor" && !isLiveWorkoutActive ? "workout" : prevTab;
  const handleDismissSubview = () => {
    dismissSubview(activeTab);
  };

  useEffect(() => {
    if (activeTab === "exercise_details" && !activeExercise) {
      setActiveTab(safePrevTab);
    }
  }, [activeTab, activeExercise, safePrevTab, setActiveTab]);

  const weightDialogRef = useRef<HTMLDivElement>(null);
  const emptyPromptDialogRef = useRef<HTMLDivElement>(null);
  const updateTemplateDialogRef = useRef<HTMLDivElement>(null);
  const [weightError, setWeightError] = useState(false);
  const [weightShakeKey, setWeightShakeKey] = useState(0);

  useModalDismiss(isWeightModalOpen, () => setIsWeightModalOpen(false));
  useModalFocusTrap(isWeightModalOpen, weightDialogRef);
  useModalDismiss(isEmptyPromptOpen, () => {
    if (isConfirming) return;
    setIsEmptyPromptOpen(false);
    setPendingWorkout(null);
  });
  useModalFocusTrap(isEmptyPromptOpen, emptyPromptDialogRef);
  useModalDismiss(isUpdateTemplatePromptOpen, () => {
    if (isConfirming) return;
    setIsUpdateTemplatePromptOpen(false);
    setPendingLiveWorkoutToFinish(null);
  });
  useModalFocusTrap(isUpdateTemplatePromptOpen, updateTemplateDialogRef);

  const subviewSwipe = useAndroidSwipeBack({
    onDismiss: handleDismissSubview,
    enabled: isSubview,
    threshold: 80,
    edgeOnly: true,
    edgeWidth: 54,
  });

  const weightSwipe = useAndroidSwipeBack({
    onDismiss: () => setIsWeightModalOpen(false),
    enabled: isWeightModalOpen,
    edgeOnly: false,
    threshold: 64,
  });

  const emptyPromptSwipe = useAndroidSwipeBack({
    onDismiss: () => {
      if (isConfirming) return;
      setIsEmptyPromptOpen(false);
      setPendingWorkout(null);
    },
    enabled: isEmptyPromptOpen && !isConfirming,
    edgeOnly: false,
    threshold: 64,
  });

  const updateTemplateSwipe = useAndroidSwipeBack({
    onDismiss: () => {
      if (isConfirming) return;
      setIsUpdateTemplatePromptOpen(false);
      setPendingLiveWorkoutToFinish(null);
    },
    enabled: isUpdateTemplatePromptOpen && !isConfirming,
    edgeOnly: false,
    threshold: 64,
  });

  const subviewBackProgress = typeof window !== "undefined" && window.innerWidth > 0
    ? Math.min(1, subviewSwipe.dragX / (window.innerWidth * 0.75))
    : 0;

  const handleOpenWeightModal = useCallback(() => {
    setWeightError(false);
    setWeightInput(currentWeight > 0 ? currentWeight.toString() : "");
    setIsWeightModalOpen(true);
  }, [currentWeight, setWeightInput, setIsWeightModalOpen]);

  const handleWeightSubmit = useCallback((e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const num = parseGymNumber(weightInput);
    if (!weightInput.trim() || num === null || num <= 0 || num > 1000) {
      setWeightError(true);
      setWeightShakeKey((k) => k + 1);
      triggerHaptic("error");
      return;
    }
    setWeightError(false);
    triggerHaptic("success");
    handleUpdateWeight();
  }, [weightInput, handleUpdateWeight]);

  const mainContentStyle: React.CSSProperties = isSubview
    ? reduce
      ? {
          pointerEvents: "none",
          userSelect: "none",
        }
      : {
          transform: `scale(${0.94 + subviewBackProgress * 0.06}) translateX(${-24 + subviewBackProgress * 24}px)`,
          transformOrigin: "center center",
          opacity: 0.7 + subviewBackProgress * 0.3,
          transition: subviewSwipe.isDragging ? "none" : "transform 0.16s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.16s",
          willChange: subviewSwipe.isDragging ? "transform, opacity" : "auto",
          pointerEvents: "none",
          userSelect: "none",
        }
    : {};
  const MAIN_NAV_TABS = ["dashboard", "library", "workout", "progress"] as const;
  const [visitedTabs, setVisitedTabs] = useState<Set<string>>(() => new Set([effectiveTab]));
  const [navMeta, setNavMeta] = useState<{ tab: string; dir: number; switched: boolean }>({
    tab: effectiveTab,
    dir: 0,
    switched: false,
  });
  if (navMeta.tab !== effectiveTab) {
    const oldIdx = MAIN_NAV_TABS.indexOf(navMeta.tab as any);
    const newIdx = MAIN_NAV_TABS.indexOf(effectiveTab as any);
    const dir = oldIdx !== -1 && newIdx !== -1 && oldIdx !== newIdx ? (newIdx > oldIdx ? 1 : -1) : 0;
    setNavMeta({ tab: effectiveTab, dir, switched: true });
  }
  const isTabMounted = (tab: string) => effectiveTab === tab || visitedTabs.has(tab);
  const tabAnimClass = !navMeta.switched
    ? ""
    : reduce || theme === "nothing" || navMeta.dir === 0
      ? "tab-enter-fade"
      : navMeta.dir > 0
        ? "tab-enter-right"
        : "tab-enter-left";

  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const weightInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setVisitedTabs((prev) => {
      if (prev.has(effectiveTab)) return prev;
      const next = new Set(prev);
      next.add(effectiveTab);
      return next;
    });
  }, [effectiveTab]);

  useEffect(() => {
    const preload = () => {
      void import("./components/Library");
      void import("./components/Progress");
      void import("./components/Settings");
      void import("./components/RoutineEditor");
      void import("./components/common/ExerciseDetails");
      void import("./components/common/AddExercise");
      void import("./components/WorkoutSummaryView");
    };
    if (typeof window !== "undefined" && "requestIdleCallback" in window) {
      const idleId = (window as any).requestIdleCallback(preload, { timeout: 1200 });
      return () => (window as any).cancelIdleCallback?.(idleId);
    }
    const timer = setTimeout(preload, 1200);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (isWeightModalOpen) {
      const timer = setTimeout(() => {
        weightInputRef.current?.focus();
      }, 240);
      return () => clearTimeout(timer);
    }
  }, [isWeightModalOpen]);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (!isMainTab || isSubview) return;
    if (e.touches.length !== 1) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest("input, textarea, select, [data-no-swipe], .overflow-x-auto, canvas, [role='slider']")) {
      return;
    }
    touchStartXRef.current = e.touches[0].clientX;
    touchStartYRef.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null || touchStartYRef.current === null || !isMainTab || isSubview) return;
    const touchEndX = e.changedTouches[0].clientX;
    const touchEndY = e.changedTouches[0].clientY;
    const deltaX = touchEndX - touchStartXRef.current;
    const deltaY = touchEndY - touchStartYRef.current;

    touchStartXRef.current = null;
    touchStartYRef.current = null;

    if (Math.abs(deltaX) >= 48 && Math.abs(deltaX) > Math.abs(deltaY) * 1.4) {
      const currentIndex = MAIN_NAV_TABS.indexOf(effectiveTab as any);
      if (currentIndex === -1) return;

      if (deltaX < 0) {
        if (currentIndex < MAIN_NAV_TABS.length - 1) {
          triggerHaptic("selection");
          navigateTo(MAIN_NAV_TABS[currentIndex + 1]);
        }
      } else {
        if (currentIndex > 0) {
          triggerHaptic("selection");
          navigateTo(MAIN_NAV_TABS[currentIndex - 1]);
        }
      }
    }
  };

  const [pendingOtaUpdate, setPendingOtaUpdate] = useState<OtaManifest | null>(null);
  const [isOtaRestartConfirmOpen, setIsOtaRestartConfirmOpen] = useState(false);

  useEffect(() => {
    const unsubscribe = subscribeOtaEvents((event) => {
      if (event.state === "ready" && event.manifest) {
        setPendingOtaUpdate(event.manifest);
      }
    });
    return unsubscribe;
  }, []);

  const handleApplyOtaNow = async () => {
    if (isLiveWorkoutActive) {
      setIsOtaRestartConfirmOpen(true);
      return;
    }
    triggerHaptic("success");
    await reloadOtaApp();
  };

  const renderSubview = () => {
    if (activeTab === "exercise_details" && activeExercise) {
      const canAdd = prevTab === "routine_editor" || prevTab === "live_editor";
      return (
        <ExerciseDetails
          ex={activeExercise}
          unit={unit}
          onBack={() => {
            setActiveExercise(null);
            setActiveTab(safePrevTab);
          }}
          t={t}
          language={language}
          exercises={exercises}
          onSelectVariation={setActiveExercise}
          onAddExercise={canAdd ? handleDetailsAddExercise : undefined}
        />
      );
    }
    if (activeTab === "routine_editor") {
      const r = activeRoutineId
        ? routines.find((x) => x.id === activeRoutineId)
        : undefined;
      const initial =
        (editingRoutineDraft && (!activeRoutineId || editingRoutineDraft.id === activeRoutineId))
          ? editingRoutineDraft
          : (r || editingRoutineDraft || undefined);
      return (
        <RoutineEditor
          unit={unit}
          t={t}
          exercises={exercises}
          initialRoutine={initial}
          onBack={() => {
            setEditingRoutineDraft(null);
            removeJsonAtomic("liftlab_routine_edit_draft");
            setActiveTab("workout");
          }}
          onSave={(updated) => handleSaveRoutine(updated, false)}
          mode="edit"
          onAddCustomExercise={handleAddExercise}
          restTimer={restTimer}
          setRestTimer={setAppRestTimer}
          onOpenDetail={handleOpenExerciseDetails}
          userName={userName}
          workoutLogs={workoutLogs}
          showRpe={showRpe}
          onDraftChange={setEditingRoutineDraft}
        />
      );
    }
    if (activeTab === "workout_summary") {
      return (
        <WorkoutSummaryView
          logData={lastWorkoutData}
          unit={unit}
          language={language}
          onBack={() => setActiveTab("workout")}
          t={t}
          workoutLogs={workoutLogs}
        />
      );
    }
    if (activeTab === "settings") {
      return (
        <Settings
          t={t}
          unit={unit}
          setUnit={handleToggleUnit}
          language={language}
          setLanguage={setAppLanguage}
          theme={theme}
          setTheme={setAppTheme}
          onBack={() => setActiveTab(safePrevTab)}
          restTimer={restTimer}
          setRestTimer={setAppRestTimer}
          onExportData={handleExportData}
          onImportData={handleImportData}
          onRestoreBackup={handleRestorePreImportBackup}
          onOpenPrivacy={() => setShowPrivacyPolicy(true)}
          onOpenTOS={() => setShowTOS(true)}
          showRpe={showRpe}
          setShowRpe={handleSetShowRpe}
          oneRepMaxFormula={oneRepMaxFormula}
          setOneRepMaxFormula={handleSetOneRepMaxFormula}
          onDeleteAccount={handleDeleteAccount}
          onReplayTutorial={restartTutorial}
        />
      );
    }
    if (activeTab === "add_exercise") {
      return (
        <AddExercise
          t={t}
          unit={unit}
          language={language}
          onBack={() => setActiveTab(safePrevTab)}
          onSave={handleAddExercise}
        />
      );
    }
    return null;
  };

  const currentSubview = renderSubview();
  if (currentSubview) {
    lastSubviewRef.current = currentSubview;
  }

  const renderAppContent = () => {

    return (
      <div
        className="app-shell bg-[var(--surface-bg)] text-on-background min-h-[100dvh] pb-24 sm:pb-24 lg:pb-0 lg:pl-24 overflow-x-hidden selection:bg-primary-container selection:text-on-primary-container"
        style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 8px)" }}
      >
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[600] focus:rounded-xl focus:bg-primary-fixed focus:px-4 focus:py-3 focus:font-bold focus:text-black"
        >
          Skip to main content
        </a>
        <div id="main-content" tabIndex={-1} style={mainContentStyle}>
        {theme === "nothing" && (
          <header className="lg:hidden max-w-6xl mx-auto px-4 pt-2 pb-2 flex items-center justify-between border-b border-[#262626]">
            <div className="flex items-center gap-2">
              <LiftLabMark sizeClass="w-5 h-5" withBackground={false} />
              <span className="font-space-mono text-[11px] font-bold uppercase tracking-[0.14em] text-white flex items-center">
                LIFT<span className="inline-block w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)] mx-2" aria-hidden="true" />LAB
              </span>
            </div>
            {isLiveWorkoutActive && (
              <div className="flex items-center gap-2 px-2 py-1 rounded border border-[#262626] bg-[var(--surface-card)]">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)]" aria-hidden="true" />
                <span className="font-space-mono text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--accent-text)]">
                  LIVE
                </span>
              </div>
            )}
          </header>
        )}
        {/* Main Content Area — Keep-Alive Tabs + Pure CSS GPU Compositor Switch */}
        <div className="w-full touch-pan-y" onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
          {isTabMounted("dashboard") && (
            <div
              className={effectiveTab === "dashboard" && tabAnimClass ? `w-full ${tabAnimClass}` : "w-full"}
              style={{ display: effectiveTab === "dashboard" ? "block" : "none" }}
              aria-hidden={effectiveTab !== "dashboard"}
            >
              <Dashboard
                isActive={effectiveTab === "dashboard"}
                userName={userName}
                language={language}
                t={t}
                unit={unit}
                navigateTo={navigateTo}
                onSelectRoutine={setActiveRoutineId}
                onStartLiveWorkout={handleStartLiveWorkout}
                routines={routines}
                currentWeight={currentWeight}
                setCurrentWeight={setAppWeight}
                onUpdateWeight={handleOpenWeightModal}
                dashboardStats={dashboardStats}
                setDashboardStats={setAppDashboardStats}
                exercises={exercises}
                workoutLogs={workoutLogs}
                weightLogs={weightLogs}
                weeklyGoal={weeklyGoal}
                setWeeklyGoal={setWeeklyGoal}
                onDeleteLog={handleDeleteWorkoutLog}
              />
            </div>
          )}
          {isTabMounted("library") && (
            <div
              className={effectiveTab === "library" && tabAnimClass ? `w-full ${tabAnimClass}` : "w-full"}
              style={{ display: effectiveTab === "library" ? "block" : "none" }}
              aria-hidden={effectiveTab !== "library"}
            >
              <React.Suspense fallback={null}>
                <Library
                  isActive={effectiveTab === "library"}
                  t={t}
                  unit={unit}
                  exercises={exercises}
                  isCatalogLoading={isExerciseCatalogLoading}
                  onAddExercise={() => navigateTo("add_exercise")}
                  onOpenDetail={handleOpenExerciseDetails}
                  onOpenSettings={() => navigateTo("settings")}
                />
              </React.Suspense>
            </div>
          )}
          {isTabMounted("workout") && (
            <div
              className={effectiveTab === "workout" && tabAnimClass ? `w-full ${tabAnimClass}` : "w-full"}
              style={{ display: effectiveTab === "workout" ? "block" : "none" }}
              aria-hidden={effectiveTab !== "workout"}
            >
              <Workout
                isActive={effectiveTab === "workout"}
                t={t}
                unit={unit}
                routines={routines}
                workoutLogs={workoutLogs}
                onDuplicateRoutine={handleDuplicateRoutine}
                onDeleteRoutine={handleDeleteRoutine}
                navigateTo={navigateTo}
                onSelectRoutine={setActiveRoutineId}
                onStartLiveWorkout={handleStartLiveWorkout}
                onToggleFavoriteRoutine={handleToggleFavoriteRoutine}
                onCreate={handleCreateRoutine}
                onImportRoutine={handleImportRoutine}
                activeRoutineId={activeRoutineId}
                onShareRoutine={setSharingRoutine}
                onOpenImportCode={() => setIsImportCodeOpen(true)}
                onLoadStarterRoutines={loadStarterRoutines}
              />
            </div>
          )}
          {isTabMounted("progress") && (
            <div
              className={effectiveTab === "progress" && tabAnimClass ? `w-full ${tabAnimClass}` : "w-full"}
              style={{ display: effectiveTab === "progress" ? "block" : "none" }}
              aria-hidden={effectiveTab !== "progress"}
            >
              <React.Suspense fallback={null}>
                <Progress
                  isActive={effectiveTab === "progress"}
                  t={t}
                  unit={unit}
                  exercises={exercises}
                  workoutLogs={workoutLogs}
                  weightLogs={weightLogs}
                  navigateTo={navigateTo}
                  onUpdateWeight={handleOpenWeightModal}
                  userData={userData}
                  onDeleteWorkoutLog={handleDeleteWorkoutLog}
                  oneRepMaxFormula={oneRepMaxFormula}
                />
              </React.Suspense>
            </div>
          )}

        <React.Suspense fallback={null}>
          <AnimatePresence>
            {sharingRoutine && (
              <ShareRoutineModal
                routine={sharingRoutine}
                onClose={() => setSharingRoutine(null)}
                t={t}
              />
            )}
          </AnimatePresence>
          <AnimatePresence>
            {isImportCodeOpen && (
              <ImportRoutineModal
                exercises={exercises}
                onClose={() => setIsImportCodeOpen(false)}
                t={t}
                onImport={async (text) => {
                  const parsedRoutines = parseLiftLabRoutineText(text, exercises) as RoutineData[];
                  if (parsedRoutines.length === 0) {
                    throw new Error(t("no_routines_found") || "Nessuna routine trovata nel codice.");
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
                      ? `${t("routine_imported") || "Scheda importata"}: ${namesStr} (+${totalCustomCreated})`
                      : `${t("routine_imported") || "Scheda importata"}: ${namesStr}`,
                    "success",
                  );
                }}
              />
            )}
          </AnimatePresence>
        </React.Suspense>


        </div>
        </div>

        {/* Weight Modal */}
        {typeof document !== "undefined" &&
          createPortal(
            <AnimatePresence>
              {isWeightModalOpen && (
                <motion.div
                  key="weight-modal-scrim"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={reduce ? reducedFade : { duration: 0.18 }}
                  style={{ opacity: weightSwipe.scrimOpacity }}
                  className="fixed inset-0 bg-black/80 z-[200] flex items-center justify-center p-4"
                  onClick={() => setIsWeightModalOpen(false)}
                >
              <motion.div
                    ref={weightDialogRef}
                    key="weight-modal-dialog"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="weight-dialog-title"
                    {...weightSwipe.swipeHandlers}
                    initial={reduce ? { opacity: 0 } : theme === "nothing" ? { opacity: 0, y: 8 } : MODAL_SCALE_VARIANTS.initial}
                    animate={reduce ? { opacity: 1 } : theme === "nothing" ? { opacity: 1, y: 0 } : MODAL_SCALE_VARIANTS.animate}
                    exit={reduce ? { opacity: 0 } : theme === "nothing" ? { opacity: 0, y: 8 } : MODAL_SCALE_VARIANTS.exit}
                    transition={reduce ? reducedFade : theme === "nothing" ? NOTHING_TRANSITIONS.panel : MODAL_TRANSITION}
                    style={{
                      ...weightSwipe.swipeStyle,
                      transform: weightSwipe.dragX > 0 ? `translateX(${weightSwipe.dragX}px)` : undefined,
                    }}
                    className={
                      theme === "nothing"
                        ? "bg-[var(--surface-modal)] border border-[#333333] rounded-2xl w-full max-w-sm max-h-[90dvh] overflow-y-auto overscroll-contain flex flex-col relative select-none"
                        : "bg-[var(--surface-modal)] border border-white/16 rounded-3xl w-full max-w-sm max-h-[90dvh] overflow-y-auto overscroll-contain flex flex-col shadow-[0_24px_60px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.14)] relative select-none"
                    }
                    onClick={(e) => e.stopPropagation()}
                    data-mcp-action="log-weight"
                    data-mcp-description="Record daily morning body weight in kg or lbs"
                    data-mcp-params='{"required": ["weight"], "optional": ["unit"]}'
                  >
                    <form onSubmit={handleWeightSubmit} noValidate className="p-6 flex flex-col items-center text-center">
                      <div className={theme === "nothing" ? "w-12 h-12 bg-[var(--surface-raised)] rounded-xl flex items-center justify-center mb-4 border border-[#333333] text-white" : "w-14 h-14 bg-[var(--accent-primary)]/15 rounded-full flex items-center justify-center mb-4 border border-[var(--accent-primary)]/25 text-[var(--accent-text)]"}>
                        <Scale className="w-6 h-6" strokeWidth={theme === "nothing" ? 1.5 : 2} />
                      </div>

                      <h2 id="weight-dialog-title" className="text-xl font-bold text-white tracking-tight mb-1">
                        {t("morning_weigh_in") || "Morning Weigh-In"}
                      </h2>
                      <p className="text-xs text-[var(--text-muted)] mb-6">
                        {t("track") || "Consistency is key to tracking your progress."}
                      </p>

                      <motion.div
                        key={weightShakeKey}
                        animate={weightError && !reduce ? { x: ERROR_SHAKE_X } : { x: 0 }}
                        transition={ERROR_SHAKE_TRANSITION}
                        className="relative w-full mb-6"
                      >
                        <input
                          ref={weightInputRef}
                          type="text"
                          inputMode="decimal"
                          enterKeyHint="done"
                          aria-label={`Body weight in ${unit}`}
                          aria-invalid={weightError || undefined}
                          data-mcp-param="weight"
                          data-mcp-description="Body weight numeric value"
                          value={weightInput}
                          onChange={(e) => {
                            setWeightInput(e.target.value.replace(",", "."));
                            if (weightError) setWeightError(false);
                          }}
                          className={`w-full select-text bg-transparent text-center text-6xl font-extrabold text-white tracking-tight focus:outline-none placeholder:text-neutral-700 tabular-nums border-b-2 transition-colors ${
                            weightError ? "border-[#FF453A]" : "border-transparent"
                          } ${theme === "nothing" ? "hero-metric" : ""}`}
                          placeholder="00.0"
                        />
                        <div className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider mt-2">
                          {unit}
                        </div>
                      </motion.div>

                      <div className="grid grid-cols-2 gap-4 w-full">
                        <button
                          type="button"
                          onClick={() => setIsWeightModalOpen(false)}
                          className={theme === "nothing" ? `min-h-[44px] py-2 px-4 rounded-full bg-transparent border border-[#333333] hover:border-[#666666] text-[#E8E8E8] font-space-mono uppercase text-xs tracking-[0.06em] btn-caps flex items-center justify-center cursor-pointer ${reduce ? "" : "active:scale-[0.97] transition-transform duration-150 ease-out"}` : `min-h-[44px] py-2 px-4 rounded-full bg-white/10 hover:bg-white/15 text-white font-semibold text-sm flex items-center justify-center cursor-pointer ${reduce ? "" : "active:scale-[0.97] transition-transform duration-150 ease-out"}`}
                        >
                          {t("cancel") || "Skip"}
                        </button>
                        <button
                          type="submit"
                          disabled={(() => {
                            const parsed = parseGymNumber(weightInput);
                            return parsed === null || parsed <= 0 || parsed > 1000;
                          })()}
                          className={theme === "nothing" ? `min-h-[44px] py-2 px-4 bg-[var(--accent-primary)] text-white rounded-full font-space-mono uppercase text-xs font-bold tracking-[0.06em] btn-caps hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center cursor-pointer ${reduce ? "" : "active:scale-[0.97] transition-transform duration-150 ease-out"}` : `min-h-[44px] py-2 px-4 bg-[var(--accent-primary)] text-black rounded-full font-bold text-sm tracking-tight hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center cursor-pointer ${reduce ? "" : "active:scale-[0.97] transition-transform duration-150 ease-out"}`}
                        >
                          {t("save") || "Save"}
                        </button>
                      </div>
                    </form>

                    <div className={theme === "nothing" ? "bg-[var(--surface-raised)] px-6 py-3 border-t border-[#262626] flex justify-center" : "bg-[var(--surface-raised)] px-6 py-3 border-t border-white/8 flex justify-center"}>
                      <p className="text-[11px] text-[var(--text-muted)] font-medium tracking-wide tabular-nums">
                        {currentWeight > 0 ? `Current: ${currentWeight} ${unit}` : "No weight logged yet"}
                      </p>
                    </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>,
            document.body
          )}

        {showTutorial && (
          <React.Suspense fallback={null}>
            <OnboardingTutorial onFinish={finishTutorial} language={language} t={t} />
          </React.Suspense>
        )}

        {/* Apple-Style Floating Navigation Dock */}
        <div
          className="fixed bottom-0 inset-x-0 z-50 flex justify-center pointer-events-none px-4 pb-[calc(env(safe-area-inset-bottom,0px)+8px)] lg:top-0 lg:bottom-0 lg:left-0 lg:right-auto lg:h-[100dvh] lg:w-24 lg:p-0 lg:pointer-events-auto"
        >
          <nav
            aria-label="Primary navigation"
            className="apple-floating-dock pointer-events-auto w-full max-w-[390px] sm:max-w-md min-h-[64px] px-2 py-2 rounded-[28px] sm:rounded-full flex items-center justify-around gap-1 lg:max-w-none lg:w-full lg:h-full lg:rounded-none lg:flex-col lg:justify-center lg:gap-4 lg:px-4 lg:py-4 gpu-accelerated"
          >
            <div className="absolute top-6 hidden flex-col items-center gap-2 lg:flex" aria-hidden="true">
              <LiftLabMark sizeClass="w-11 h-11" withBackground={false} className={theme === "nothing" ? "" : "rounded-2xl shadow-md"} />
              <span className={`text-[11px] font-bold uppercase tracking-[0.12em] flex items-center ${theme === "nothing" ? "font-space-mono text-white" : "text-[var(--text-muted)]"}`}>
                {theme === "nothing" ? (
                  <>LIFT<span className="inline-block w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)] mx-1" />LAB</>
                ) : (
                  "LiftLab"
                )}
              </span>
              {theme === "nothing" && isLiveWorkoutActive && (
                <span className="font-space-mono text-[11px] uppercase tracking-[0.08em] px-2 py-0.5 border border-[var(--accent-primary)]/40 rounded text-[var(--accent-text)]">
                  LIVE
                </span>
              )}
            </div>

            {[
              { id: "dashboard", label: t("dashboard"), icon: LayoutDashboard },
              { id: "library", label: t("library"), icon: Database },
              { id: "workout", label: t("workout"), icon: Dumbbell },
              { id: "progress", label: t("progress"), icon: LucideLineChart },
            ].map((tab) => {
              const isActive = (isMainTab ? activeTab : effectiveTab) === tab.id;
              const Icon = tab.icon;
              return (
                <button
                  type="button"
                  key={tab.id}
                  data-testid={`tab-${tab.id}`}
                  onPointerDown={hapticPress("light")}
                  onClick={() => navigateTo(tab.id)}
                  aria-current={isActive ? "page" : undefined}
                  aria-label={tab.label}
                  className="group relative flex-1 min-h-[48px] flex flex-col items-center justify-center px-2 py-1 rounded-[19px] sm:rounded-full cursor-pointer select-none lg:min-h-[72px] lg:w-full lg:flex-initial transition-colors"
                >
                  {/* Active capsule backdrop (pure CSS, zero layout projection) */}
                  <span
                    aria-hidden="true"
                    className={
                      theme === "nothing"
                        ? `pointer-events-none absolute inset-1 rounded-full bg-[var(--surface-raised)] border border-[#333333] transition-opacity duration-[120ms] ease-out ${
                            isActive ? "opacity-100" : "opacity-0"
                          }`
                        : `pointer-events-none absolute inset-1 rounded-[19px] sm:rounded-full bg-[var(--accent-primary)]/14 border border-[var(--accent-primary)]/35 transition-[transform,opacity] duration-[120ms] ease-out ${
                            isActive ? "opacity-100 scale-100" : "opacity-0 scale-95"
                          }`
                    }
                  />
                  <div
                    className={`relative z-10 flex flex-col items-center justify-center pointer-events-none ${
                      reduce || theme === "nothing"
                        ? ""
                        : "transition-transform duration-100 ease-out group-active:scale-[0.97]"
                    }`}
                  >
                    <div>
                      <Icon
                        className={`w-5 h-5 transition-colors duration-150 ${
                          theme === "nothing"
                            ? isActive ? "text-white" : "text-[#999999]"
                            : isActive ? "text-[var(--accent-text)]" : "text-[var(--text-muted)] group-hover:text-white"
                        }`}
                        fill={theme === "nothing" ? "none" : (isActive ? "currentColor" : "none")}
                        strokeWidth={1.5}
                      />
                    </div>
                    <span
                      data-text={tab.label}
                      className={`tab-label-reserve text-[11px] mt-1 transition-colors duration-150 ${
                        theme === "nothing"
                          ? `font-space-mono uppercase tracking-[0.08em] ${isActive ? "font-bold text-white" : "text-[#999999]"}`
                          : `tracking-tight ${isActive ? "font-bold text-[var(--accent-text)]" : "font-medium text-[var(--text-muted)]"}`
                      }`}
                    >
                      <span>{tab.label}</span>
                    </span>
                    {theme === "nothing" && isActive && (
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)] mt-1" />
                    )}
                  </div>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Full-Screen Sliding Subviews with Native Android Predictive Back & Window Reveal */}
        <AnimatePresence>
          {isSubview && (
            <motion.div
              key={activeTab}
              initial={reduce ? { opacity: 0 } : { x: "100%" }}
              animate={reduce ? { opacity: 1 } : { x: 0 }}
              exit={
                reduce
                  ? { opacity: 0, transition: { duration: 0.08 } }
                  : {
                      x: "100%",
                      transition: { duration: 0.11, ease: [0.22, 1, 0.36, 1] },
                    }
              }
              transition={
                reduce
                  ? { duration: 0.09 }
                  : {
                      duration: 0.13,
                      ease: [0.22, 1, 0.36, 1],
                    }
              }
              className="fixed inset-0 z-[120] bg-[var(--surface-bg)] overflow-y-auto overscroll-contain"
              style={{
                ...subviewSwipe.swipeStyle,
                willChange: subviewSwipe.isDragging ? "transform" : "auto",
                WebkitOverflowScrolling: "touch",
                pointerEvents: isSubview ? "auto" : "none",
              }}
              {...subviewSwipe.swipeHandlers}
            >
              <React.Suspense fallback={null}>
                {currentSubview || lastSubviewRef.current}
              </React.Suspense>
            </motion.div>
          )}
        </AnimatePresence>

        <CookieBanner
          t={t}
          isOpen={showCookieConsent}
          onAccept={() => {
            localStorage.setItem("liftlab_cookie_consent", "true");
            loadOptionalGoogleFonts();
            setShowCookieConsent(false);
          }}
          onDecline={() => {
            localStorage.setItem("liftlab_cookie_consent", "essential");
            setShowCookieConsent(false);
          }}
          onOpenPrivacy={() => setShowPrivacyPolicy(true)}
        />

        <React.Suspense fallback={null}>
          <AnimatePresence>
            {showPrivacyPolicy && (
              <PrivacyPolicyModal onClose={() => setShowPrivacyPolicy(false)} />
            )}
          </AnimatePresence>

          <AnimatePresence>
            {showTOS && (
              <TOSModal onClose={() => setShowTOS(false)} />
            )}
          </AnimatePresence>
        </React.Suspense>

        <AnimatePresence>
          {isDeleteAccountConfirmOpen && (
            <ConfirmModal
              title={language === "it" ? "Elimina Dati Locali" : language === "es" ? "Eliminar Datos" : "Delete Local Data"}
              message={t("deleteAccountConfirm") || "Eliminare tutti i dati locali?"}
              confirmLabel={language === "it" ? "Elimina Dati" : language === "es" ? "Eliminar Datos" : "Delete Data"}
              cancelLabel={t("cancel") || "Annulla"}
              destructive
              onConfirm={handleDeleteAccountConfirmed}
              onCancel={() => setIsDeleteAccountConfirmOpen(false)}
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {isImportBackupConfirmOpen && (
            <ConfirmModal
              title={language === "it" ? "Ripristina Backup" : language === "es" ? "Restaurar Copia" : "Restore Backup"}
              message={
                language === "it"
                  ? `Sovrascrivere i dati con questo backup (${pendingBackupData?.routines?.length || 0} schede, ${pendingBackupData?.logs?.length || 0} allenamenti)? Copia di sicurezza automatica salvata.`
                  : language === "es"
                    ? `¿Sobrescribir datos con esta copia (${pendingBackupData?.routines?.length || 0} rutinas, ${pendingBackupData?.logs?.length || 0} entrenamientos)?`
                    : `Overwrite data with this backup (${pendingBackupData?.routines?.length || 0} routines, ${pendingBackupData?.logs?.length || 0} workouts)?`
              }
              confirmLabel={language === "it" ? "Ripristina Backup" : language === "es" ? "Restaurar Copia" : "Restore Backup"}
              cancelLabel={t("cancel") || "Annulla"}
              destructive
              onConfirm={handleConfirmImportBackup}
              onCancel={handleCancelImportBackup}
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {isReplaceWorkoutConfirmOpen && (
            <ConfirmModal
              title={language === "it" ? "Sessione in Corso" : language === "es" ? "Sesión Activa" : "Active Workout"}
              message={
                language === "it"
                  ? "C'è un allenamento in corso. Annullarlo e iniziarne uno nuovo?"
                  : language === "es"
                    ? "Hay un entrenamiento activo. ¿Descartarlo y empezar uno nuevo?"
                    : "An active workout is in progress. Discard it and start a new one?"
              }
              confirmLabel={language === "it" ? "Annulla e Avvia" : language === "es" ? "Descartar e Iniciar" : "Discard and Start"}
              cancelLabel={language === "it" ? "Continua Sessione" : language === "es" ? "Mantener Sesión" : "Keep Session"}
              destructive
              onConfirm={handleConfirmReplaceWorkout}
              onCancel={() => {
                setIsReplaceWorkoutConfirmOpen(false);
                navigateTo("live_editor");
              }}
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {isOtaRestartConfirmOpen && (
            <ConfirmModal
              message={
                language === "it"
                  ? "Hai un allenamento attivo in corso. Riavviando l’app verrà applicato il nuovo aggiornamento. Vuoi riavviare comunque o al termine dell’allenamento?"
                  : language === "es"
                    ? "Tienes un entrenamiento activo. Al reiniciar la app se aplicará la nueva versión. ¿Quieres reiniciar de todos modos o al terminar?"
                    : "You have an active workout in progress. Restarting the app will apply the update. Restart now or after finishing?"
              }
              confirmLabel={language === "it" ? "Riavvia Comunque" : language === "es" ? "Reiniciar Ahora" : "Restart Anyway"}
              cancelLabel={language === "it" ? "Al Termine" : language === "es" ? "Al Terminar" : "Later"}
              onConfirm={async () => {
                setIsOtaRestartConfirmOpen(false);
                triggerHaptic("success");
                await reloadOtaApp();
              }}
              onCancel={() => {
                setIsOtaRestartConfirmOpen(false);
                showToast(
                  language === "it"
                    ? "L’aggiornamento verrà applicato al prossimo riavvio."
                    : "The update will be applied on the next launch.",
                  "info"
                );
              }}
            />
          )}
        </AnimatePresence>
      </div>
    );
  };

  return (
      <>
      <AnimatePresence>
        {showLaunchSplash && (
          <LaunchSplash onDone={() => setShowLaunchSplash(false)} />
        )}
      </AnimatePresence>
      <ToastViewport />

      {/* In-App Live Update Notification Banner (Top Curtain, dir = -1) */}
      <AnimatePresence>
        {pendingOtaUpdate && (
          <motion.div
            key="ota-ready-banner"
            role="status"
            aria-live="polite"
            variants={reduce ? undefined : getCurtainVariants(-1)}
            initial={reduce ? { opacity: 0 } : "initial"}
            animate={reduce ? { opacity: 1 } : "animate"}
            exit={reduce ? { opacity: 0 } : "exit"}
            transition={reduce ? reducedFade : CURTAIN_TRANSITION}
            drag={reduce ? false : "y"}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={getCurtainDragElastic(-1)}
            onDragEnd={(_, info) => {
              if (shouldDismissCurtain(-1, info.offset.y, info.velocity.y)) {
                setPendingOtaUpdate(null);
              }
            }}
            className="fixed top-2 inset-x-3 sm:inset-x-auto sm:right-4 sm:max-w-md z-[500] p-4 bg-[var(--surface-modal)]/95 backdrop-blur-md border border-white/12 shadow-[0_16px_48px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.12)] rounded-2xl flex items-center justify-between gap-4 text-white touch-none"
            style={{ marginTop: "env(safe-area-inset-top, 0px)" }}
          >
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-[var(--accent-primary)]/15 flex items-center justify-center shrink-0 text-[var(--accent-text)]">
                <Sparkles className="w-5 h-5" />
              </div>
              <div className="flex flex-col min-w-0 flex-1">
                <span className="text-[13px] font-bold text-white mb-1">
                  LiftLab v{pendingOtaUpdate.version}
                </span>
                <div className="max-h-20 overflow-y-auto overscroll-contain pr-1">
                  <OtaNotesView
                    notes={pendingOtaUpdate.notes || "• **Aggiornamento pronto**: tocca Riavvia per applicare le novità."}
                  />
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <motion.button
                type="button"
                whileTap={reduce ? undefined : { scale: 0.97 }}
                transition={reduce ? reducedFade : pressTransition}
                onClick={handleApplyOtaNow}
                className="min-h-[44px] px-4 py-2 bg-[var(--accent-primary)] text-black text-[13px] font-black rounded-lg cursor-pointer flex items-center justify-center"
              >
                Riavvia
              </motion.button>
              <button
                type="button"
                onClick={() => setPendingOtaUpdate(null)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--text-muted)] hover:text-white rounded-lg cursor-pointer"
                aria-label="Chiudi notifica aggiornamento"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <div style={{ display: activeTab === "live_editor" ? "block" : "none" }}>
        {isLiveWorkoutActive && (() => {
          const liveTargetRoutineId = liveRoutineId ?? activeRoutineId;
          return (
            <div key={`live_${liveWorkoutKey}`}>
              <React.Suspense fallback={null}>
                <RoutineEditor
                  mode="live"
                  unit={unit}
                  t={t}
                  exercises={exercises}
                  initialRoutine={
                    transientLiveRoutine && liveTargetRoutineId === transientLiveRoutine.id
                      ? transientLiveRoutine
                      : liveTargetRoutineId
                        ? routines.find((x) => x.id === liveTargetRoutineId)
                        : undefined
                  }
                  routineId={liveTargetRoutineId || undefined}
                  onBack={() => setActiveTab("workout")}
                  onDiscard={() => {
                    void handleDiscardLiveWorkout();
                  }}
                  onSave={(updated) => handleSaveRoutine(updated, true)}
                  onAddCustomExercise={handleAddExercise}
                  restTimer={restTimer}
                  setRestTimer={setAppRestTimer}
                  onOpenDetail={handleOpenExerciseDetails}
                  userName={userName}
                  workoutLogs={workoutLogs}
                  savedExerciseNotes={savedExerciseNotes}
                  exerciseRestPresets={exerciseRestPresets}
                  onSaveExerciseRestPreset={handleSaveExerciseRestPreset}
                  showRpe={showRpe}
                />
              </React.Suspense>
            </div>
          );
        })()}
      </div>

      <div style={{ display: activeTab !== "live_editor" ? "block" : "none" }}>{renderAppContent()}</div>

      <AnimatePresence>
        {isLiveWorkoutActive && activeTab !== "live_editor" && (
          <motion.button
            type="button"
            key="live-session-pill"
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 8 }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 8 }}
            whileTap={reduce ? undefined : { scale: 0.97 }}
            transition={reduce ? reducedFade : APPLE_SPRINGS.snappy}
            onClick={() => {
              triggerHaptic("medium");
              setActiveTab("live_editor");
            }}
            aria-label="Return to active workout"
            className="fixed bottom-[calc(max(env(safe-area-inset-bottom,0px),24px)+72px)] right-4 z-[100] min-h-[44px] bg-[var(--surface-modal)]/95 backdrop-blur-md border border-[var(--accent-primary)]/50 text-white px-4 py-2 rounded-full shadow-[0_12px_36px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.12)] flex items-center gap-2 transition-transform duration-150 ease-out cursor-pointer group lg:bottom-6 lg:right-6"
          >
            <div className="relative flex items-center justify-center">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--accent-primary)]"></span>
            </div>
            <div className="flex flex-col text-left">
              <span className="text-[11px] font-black uppercase tracking-wider text-[var(--accent-text)] leading-none">
                {t("live_session") || "Live Session"}
              </span>
              <span className="text-[13px] font-bold text-white leading-tight">
                {t("in_progress") || "In Progress"}
              </span>
            </div>
            <Dumbbell className="w-4 h-4 text-white/70 ml-1 [@media(hover:hover)]:group-hover:scale-[1.02] transition-transform duration-150 ease-out" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Save as Routine Modal */}
      <AnimatePresence>
        {isEmptyPromptOpen && (
          <motion.div
            key="save-routine-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={reduce ? reducedFade : { duration: 0.18 }}
            className="fixed inset-0 bg-black/80 z-[200] flex items-center justify-center p-4"
          >
            <motion.div
              ref={emptyPromptDialogRef}
              key="save-routine-card"
              role="dialog"
              aria-modal="true"
              aria-labelledby="save-routine-title"
              initial={reduce ? { opacity: 0 } : theme === "nothing" ? { opacity: 0, y: 8 } : MODAL_SCALE_VARIANTS.initial}
              animate={reduce ? { opacity: 1 } : theme === "nothing" ? { opacity: 1, y: 0 } : MODAL_SCALE_VARIANTS.animate}
              exit={reduce ? { opacity: 0 } : theme === "nothing" ? { opacity: 0, y: 8 } : MODAL_SCALE_VARIANTS.exit}
              transition={reduce ? reducedFade : theme === "nothing" ? NOTHING_TRANSITIONS.panel : MODAL_TRANSITION}
              style={emptyPromptSwipe.swipeStyle}
              {...emptyPromptSwipe.swipeHandlers}
              className={theme === "nothing" ? "bg-[var(--surface-modal)] border border-[#333333] rounded-2xl w-full max-w-sm max-h-[90dvh] overflow-y-auto overscroll-contain" : "bg-[var(--surface-modal)] border border-white/10 rounded-3xl w-full max-w-sm max-h-[90dvh] overflow-y-auto overscroll-contain shadow-[0_24px_64px_rgba(0,0,0,0.8)]"}
            >
              <div className="p-6 text-center">
                <div className="w-14 h-14 bg-[var(--accent-primary)]/15 rounded-full flex items-center justify-center text-[var(--accent-text)] mx-auto mb-4 border border-[var(--accent-primary)]/25">
                  <Save className="w-7 h-7" />
                </div>
                <h2 id="save-routine-title" className="text-2xl font-bold text-white tracking-tight mb-1">
                  {t("workout_completed")}
                </h2>
                <p className="text-[13px] text-[var(--text-muted)] mb-6">
                  {language === "it"
                    ? "Vuoi salvare questa sessione come scheda abituale per il futuro?"
                    : language === "es"
                      ? "¿Deseas guardar esta sesión como una rutina habitual para el futuro?"
                      : "Would you like to save this session as a regular routine for future use?"}
                </p>

                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    data-testid="modal-save-routine-btn"
                    onClick={() => {
                      triggerHaptic("success");
                      handleConfirmEmptySave(true);
                    }}
                    disabled={isConfirming}
                    className={`w-full min-h-[44px] bg-[var(--accent-primary)] ${theme === "nothing" ? "text-white" : "text-black"} font-bold py-2 px-4 rounded-full hover:opacity-90 text-[13px] tracking-tight flex items-center justify-center gap-2 cursor-pointer ${reduce ? "" : "active:scale-[0.97] transition-transform duration-150 ease-out"} ${isConfirming ? "opacity-50 cursor-not-allowed" : ""}`}
                  >
                    {isConfirming ? (
                      <div className="flex items-center gap-2" role="status" aria-label={t("saving") || "Saving..."}>
                        {reduce ? (
                          <span className="inline-flex h-2 w-2 rounded-full bg-black" aria-hidden="true" />
                        ) : (
                          <span className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" aria-hidden="true" />
                        )}
                        {t("saving") || "Saving..."}
                      </div>
                    ) : (
                      t("save_as_routine")
                    )}
                  </button>
                  <button
                    type="button"
                    data-testid="modal-log-only-btn"
                    onClick={() => {
                      triggerHaptic("light");
                      handleConfirmEmptySave(false);
                    }}
                    disabled={isConfirming}
                    className={`w-full min-h-[44px] bg-white/10 text-white font-semibold py-2 rounded-full hover:bg-white/15 text-[13px] tracking-tight cursor-pointer flex items-center justify-center ${reduce ? "" : "active:scale-[0.97] transition-transform duration-150 ease-out"} ${isConfirming ? "opacity-50 cursor-not-allowed" : ""}`}
                  >
                    {t("log_only")}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Update Routine Template Modal */}
      <AnimatePresence>
        {isUpdateTemplatePromptOpen && (
          <motion.div
            key="update-template-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={reduce ? reducedFade : { duration: 0.18 }}
            className="fixed inset-0 bg-black/80 z-[200] flex items-center justify-center p-4"
          >
            <motion.div
              ref={updateTemplateDialogRef}
              key="update-template-card"
              role="dialog"
              aria-modal="true"
              aria-labelledby="update-template-title"
              initial={reduce ? { opacity: 0 } : theme === "nothing" ? { opacity: 0, y: 8 } : MODAL_SCALE_VARIANTS.initial}
              animate={reduce ? { opacity: 1 } : theme === "nothing" ? { opacity: 1, y: 0 } : MODAL_SCALE_VARIANTS.animate}
              exit={reduce ? { opacity: 0 } : theme === "nothing" ? { opacity: 0, y: 8 } : MODAL_SCALE_VARIANTS.exit}
              transition={reduce ? reducedFade : theme === "nothing" ? NOTHING_TRANSITIONS.panel : MODAL_TRANSITION}
              style={updateTemplateSwipe.swipeStyle}
              {...updateTemplateSwipe.swipeHandlers}
              className={theme === "nothing" ? "bg-[var(--surface-modal)] border border-[#333333] rounded-2xl w-full max-w-sm max-h-[90dvh] overflow-y-auto overscroll-contain" : "bg-[var(--surface-modal)] border border-white/10 rounded-3xl w-full max-w-sm max-h-[90dvh] overflow-y-auto overscroll-contain shadow-[0_24px_64px_rgba(0,0,0,0.8)]"}
            >
              <div className="p-6 text-center">
                <div className="w-14 h-14 bg-[var(--accent-primary)]/15 rounded-full flex items-center justify-center text-[var(--accent-text)] mx-auto mb-4 border border-[var(--accent-primary)]/25">
                  <Save className="w-7 h-7" />
                </div>
                <h2 id="update-template-title" className="text-2xl font-bold text-white tracking-tight mb-1">
                  {t("workout_completed")}
                </h2>
                <p className="text-[13px] text-[var(--text-muted)] mb-6">
                  {language === "it"
                    ? "Hai modificato serie o esercizi. Vuoi aggiornare la scheda abituale con queste modifiche?"
                    : language === "es"
                      ? "¿Deseas actualizar la rutina habitual con estos cambios?"
                      : "You modified sets or exercises. Would you like to update the routine template with these changes?"}
                </p>

                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    data-testid="modal-update-template-btn"
                    onClick={() => {
                      triggerHaptic("success");
                      handleConfirmUpdateTemplate(true);
                    }}
                    disabled={isConfirming}
                    className={`w-full min-h-[44px] bg-[var(--accent-primary)] ${theme === "nothing" ? "text-white" : "text-black"} font-bold py-2 px-4 rounded-full hover:opacity-90 text-[13px] tracking-tight flex items-center justify-center gap-2 cursor-pointer ${reduce ? "" : "active:scale-[0.97] transition-transform duration-150 ease-out"} ${isConfirming ? "opacity-50 cursor-not-allowed" : ""}`}
                  >
                    {isConfirming ? (
                      <div className="flex items-center gap-2" role="status" aria-label={t("saving") || "Saving..."}>
                        {reduce ? (
                          <span className="inline-flex h-2 w-2 rounded-full bg-black" aria-hidden="true" />
                        ) : (
                          <span className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" aria-hidden="true" />
                        )}
                        {t("saving") || "Saving..."}
                      </div>
                    ) : (
                      language === "it" ? "Aggiorna Scheda" : language === "es" ? "Actualizar Rutina" : "Update Routine"
                    )}
                  </button>
                  <button
                    type="button"
                    data-testid="modal-log-only-template-btn"
                    onClick={() => {
                      triggerHaptic("light");
                      handleConfirmUpdateTemplate(false);
                    }}
                    disabled={isConfirming}
                    className={`w-full min-h-[44px] bg-white/10 text-white font-semibold py-2 rounded-full hover:bg-white/15 text-[13px] tracking-tight cursor-pointer flex items-center justify-center ${reduce ? "" : "active:scale-[0.97] transition-transform duration-150 ease-out"} ${isConfirming ? "opacity-50 cursor-not-allowed" : ""}`}
                  >
                    {t("log_only")}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      </>
  );
}
