import React, { useRef, useState, useEffect } from "react";
import {
  ChevronLeft,
  Languages,
  Scale,
  Timer,
  Activity,
  TrendingUp,
  Minus,
  Plus,
  Lock,
  FileText,
  Database,
  Upload,
  RotateCcw,
  Trash2,
  ChevronRight,
  Sparkles,
  CloudDownload,
  RefreshCw,
  CheckCircle2,
  Radio,
  Sliders,
} from "lucide-react";
import { triggerHaptic, isHapticsEnabled, setHapticsEnabled } from "../lib/haptics";
import { Vibrate } from "lucide-react";
import { safeGetItem } from "../lib/storage";
import { motion, AnimatePresence } from "motion/react";
import { APPLE_SPRINGS } from "../lib/motion";
import { useLiftMotion } from "../lib/useLiftMotion";
import type { AppTheme } from "../types/workout";
import { APP_VERSION } from "../lib/version";
import { OtaNotesView } from "./common/OtaNotesView";
import { LiftLabBrand, LiftLabMark } from "./common/LiftLabBrand";
import {
  getCurrentOtaVersion,
  checkForOtaUpdate,
  downloadAndApplyOta,
  reloadOtaApp,
  isOtaAutoCheckEnabled,
  setOtaAutoCheckEnabled,
  getOtaManifestUrl,
  setOtaManifestUrl,
  DEFAULT_MANIFEST_URL,
  type OtaManifest,
  type OtaStatus,
} from "../lib/otaUpdate";

function AppleSwitch({
  checked,
}: {
  checked: boolean;
  onChange?: (val: boolean) => void;
}) {
  return (
    <div
      aria-hidden="true"
      className={`nothing-switch-track w-12 h-7 rounded-full p-0.5 transition-colors duration-200 ease-in-out relative shrink-0 pointer-events-none select-none ${
        checked ? "bg-[#30D158] active" : "bg-[#3A3A3C]"
      }`}
    >
      <div
        className={`nothing-switch-thumb w-6 h-6 rounded-full bg-white shadow-md transform transition-transform duration-200 ease-in-out ${
          checked ? "translate-x-5" : "translate-x-0"
        }`}
      />
    </div>
  );
}

export const Settings = React.memo(function Settings({
  t,
  unit,
  setUnit,
  language,
  setLanguage,
  theme = "default",
  setTheme,
  onBack,
  restTimer,
  setRestTimer,
  onExportData,
  onImportData,
  onRestoreBackup,
  onOpenPrivacy,
  onOpenTOS,
  showRpe,
  setShowRpe,
  oneRepMaxFormula = "epley",
  setOneRepMaxFormula,
  onDeleteAccount,
  onReplayTutorial,
}: {
  t: any;
  unit: string;
  setUnit: any;
  language?: string;
  setLanguage?: (lang: string) => void;
  theme?: AppTheme;
  setTheme?: (theme: AppTheme) => void;
  onBack: () => void;
  restTimer: number;
  setRestTimer: (val: number) => void;
  onExportData: () => void;
  onImportData: (file: File) => void;
  onRestoreBackup?: () => void;
  onOpenPrivacy: () => void;
  onOpenTOS: () => void;
  showRpe: boolean;
  setShowRpe: (val: boolean) => void;
  oneRepMaxFormula?: "epley" | "brzycki";
  setOneRepMaxFormula?: (val: "epley" | "brzycki") => void;
  onDeleteAccount?: () => void;
  onReplayTutorial?: () => void;
}) {
  const { reduce, pressTransition, reducedFade } = useLiftMotion();
  const importInputRef = useRef<HTMLInputElement | null>(null);

  // OTA Updates state
  const [otaStatus, setOtaStatus] = useState<OtaStatus | null>(null);
  const [isCheckingOta, setIsCheckingOta] = useState(false);
  const [isDownloadingOta, setIsDownloadingOta] = useState(false);
  const [otaUpdate, setOtaUpdate] = useState<OtaManifest | null>(null);
  const [otaReady, setOtaReady] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [downloadTimeLeft, setDownloadTimeLeft] = useState(10);
  const [autoCheckOta, setAutoCheckOta] = useState<boolean>(() => isOtaAutoCheckEnabled());
  const [showAdvancedOta, setShowAdvancedOta] = useState(false);
  const [manifestUrlInput, setManifestUrlInput] = useState<string>(() => getOtaManifestUrl());
  const [hapticsOn, setHapticsOn] = useState<boolean>(() => isHapticsEnabled());

  useEffect(() => {
    getCurrentOtaVersion().then(setOtaStatus).catch(() => {});
  }, []);

  const handleCheckOta = async () => {
    triggerHaptic("light");
    setIsCheckingOta(true);
    setOtaUpdate(null);
    try {
      const res = await checkForOtaUpdate({ silent: false, customUrl: manifestUrlInput });
      if (res.available && res.manifest) {
        setOtaUpdate(res.manifest);
      }
    } finally {
      setIsCheckingOta(false);
    }
  };

  const progressIntervalRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (progressIntervalRef.current !== null) {
        window.clearInterval(progressIntervalRef.current);
        progressIntervalRef.current = null;
      }
    };
  }, []);

  const handleDownloadOta = async () => {
    if (!otaUpdate) return;
    setIsDownloadingOta(true);
    setDownloadProgress(12);
    setDownloadTimeLeft(10);

    if (progressIntervalRef.current !== null) {
      window.clearInterval(progressIntervalRef.current);
    }
    progressIntervalRef.current = window.setInterval(() => {
      setDownloadProgress((prev) => {
        if (prev >= 90) return 90;
        return prev + Math.floor(Math.random() * 12) + 5;
      });
      setDownloadTimeLeft((prev) => Math.max(1, prev - 1));
    }, 600);

    try {
      const res = await downloadAndApplyOta(otaUpdate);
      if (res.success) {
        setDownloadProgress(100);
        setDownloadTimeLeft(0);
        setOtaReady(true);
      }
    } finally {
      if (progressIntervalRef.current !== null) {
        window.clearInterval(progressIntervalRef.current);
        progressIntervalRef.current = null;
      }
      setIsDownloadingOta(false);
    }
  };

  const handleRestartApp = async () => {
    triggerHaptic("success");
    await reloadOtaApp();
  };

  const isNothing = theme === "nothing";

  return (
    <div className="app-shell bg-black text-white min-h-[100dvh] antialiased flex flex-col w-full pb-24">
      {/* Top Navigation Bar with Safe Area Inset */}
      <header
        style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
        className={
          isNothing
            ? "sticky top-0 z-40 bg-black border-b border-[#262626] min-h-[calc(3.5rem+env(safe-area-inset-top,0px))] px-4 flex items-center justify-between"
            : "sticky top-0 z-40 bg-black/80 backdrop-blur-xl border-b border-white/5 min-h-[calc(3.5rem+env(safe-area-inset-top,0px))] px-4 flex items-center justify-between"
        }
      >
        <button
          onClick={() => {
            triggerHaptic("light");
            onBack();
          }}
          className={
            isNothing
              ? "min-w-[44px] min-h-[44px] px-2 flex items-center gap-1 text-white font-space-mono uppercase text-xs tracking-[0.06em] hover:opacity-75 transition-opacity cursor-pointer"
              : "min-w-[44px] min-h-[44px] px-2 flex items-center gap-1 text-[#30D158] font-medium text-base hover:opacity-80 active:opacity-60 transition-opacity cursor-pointer"
          }
          aria-label={t("go_back") || "Go back"}
        >
          <ChevronLeft className="w-5 h-5 -ml-1.5" />
          <span>{t("go_back") || "Back"}</span>
        </button>

        <div className="h-7 flex items-center">

        </div>

        <div className="w-14" />
      </header>

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-[768px] mx-auto px-4 py-6 flex flex-col gap-7">
        {/* Large Title */}
        <div className="px-1 flex items-center justify-between">
          <div>
            <h1 className="text-3xl sm:text-4xl font-black text-white tracking-tight">
              {t("settings")}
            </h1>
          </div>
          <LiftLabMark sizeClass="w-10 h-10" withBackground={false} />
        </div>

        {/* Section 1: PREFERENCES */}
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-[#8E8E93] ml-4 mb-2">
            {t("preferences")}
          </div>

          <div className="bg-[#141417] border border-white/[0.08] rounded-2xl divide-y divide-white/[0.06] overflow-hidden shadow-[0_6px_24px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.06)]">
            {/* Preference Item: Appearance & Theme */}
            {setTheme && (
              <div className="flex flex-col gap-3.5 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-neutral-800 to-neutral-900 border border-white/10 flex items-center justify-center text-white shrink-0">
                      <Sparkles className="w-4 h-4 text-[#30D158]" />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-white">
                          {t("appearance") || "Aspetto & Tema"}
                        </span>
                        <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-white/10 text-white/90 font-bold border border-white/10">
                          {theme === "nothing" ? "NOTHING OS" : "CLASSIC"}
                        </span>
                      </div>
                      <span className="text-xs text-[#8E8E93] truncate">
                        {t("appearance_desc") || "Scegli l'esperienza visiva e la tipografia dell'app"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Theme Selector Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  {/* Option 1: LiftLab Classic */}
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("selection");
                      setTheme("default");
                    }}
                    className={`relative p-3.5 ${isNothing ? "rounded-xl" : "rounded-2xl"} border text-left flex flex-col gap-2 transition-colors cursor-pointer ${
                      theme !== "nothing"
                        ? "bg-[#1f2026] border-[#30D158] shadow-[0_0_20px_rgba(48,209,88,0.18)]"
                        : "bg-[#080808] border-[#262626] hover:border-[#333333] opacity-75"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className={`w-3.5 h-3.5 rounded-full bg-[#30D158] ${isNothing ? "" : "shadow-[0_0_8px_rgba(48,209,88,0.6)]"}`} />
                        <span className="text-xs font-bold text-white tracking-tight">LiftLab Classic</span>
                      </div>
                      <span className="text-[9.5px] uppercase font-mono px-2 py-0.5 rounded-full bg-white/10 text-[#8E8E93]">
                        iOS Glass
                      </span>
                    </div>
                    <p className="text-[11px] text-[#8E8E93] leading-snug">
                      {t("theme_classic_desc") || "Design iOS Glass con accenti verde smeraldo e curve morbide"}
                    </p>
                    <div className="flex items-center gap-1.5 pt-1">
                      <span className="h-1.5 w-6 rounded-full bg-[#30D158]" />
                      <span className="h-1.5 w-4 rounded-full bg-[#0A84FF]" />
                      <span className="h-1.5 w-4 rounded-full bg-white/20" />
                    </div>
                  </button>

                  {/* Option 2: Nothing OS */}
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("selection");
                      setTheme("nothing");
                    }}
                    className={`relative p-3.5 ${isNothing ? "rounded-xl" : "rounded-2xl"} border text-left flex flex-col gap-2 transition-colors cursor-pointer ${
                      theme === "nothing"
                        ? "bg-[#111111] border-[#D71921]"
                        : "bg-black/30 border-white/10 hover:border-white/20 opacity-70"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-3.5 h-3.5 rounded-full bg-[#D71921]" />
                        <span className="text-xs font-bold text-white font-mono tracking-wider">[ NOTHING OS ]</span>
                      </div>
                      <span className="text-[9.5px] uppercase font-mono px-2 py-0.5 rounded-full bg-[#D71921]/15 text-[#D71921] border border-[#D71921]/30 font-bold">
                        (R) DOT-MATRIX
                      </span>
                    </div>
                    <p className="text-[11px] text-[#8E8E93] leading-snug font-sans">
                      {t("theme_nothing_desc") || "Estetica industriale con tipografia Dot-Matrix (Doto) e accento Signal Red"}
                    </p>
                    <div className="flex items-center gap-1.5 pt-1 font-mono text-[10px] text-white/90">
                      <span className="px-1.5 py-0.5 rounded bg-white/10 border border-white/20 text-[9px]">DOTO</span>
                      <span className="px-1.5 py-0.5 rounded bg-white/10 border border-white/20 text-[9px]">SPACE MONO</span>
                      <span className="w-2 h-2 rounded-full bg-[#D71921] ml-auto animate-pulse" />
                    </div>
                  </button>
                </div>
              </div>
            )}

            {/* Preference Item: Language */}
            {setLanguage && (
              <div className="flex items-center justify-between gap-3 p-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#0A84FF] flex items-center justify-center text-white shrink-0">
                    <Languages className="w-4 h-4" />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-sm font-semibold text-white">
                      {t("language") || "Language"}
                    </span>
                    <span className="text-xs text-[#8E8E93] truncate">
                      {t("language_desc") || "Select your preferred application language"}
                    </span>
                  </div>
                </div>

                <div className={isNothing ? "flex p-0.5 bg-[#080808] rounded-lg border border-[#262626] text-xs shrink-0" : "flex p-0.5 bg-black/40 rounded-full border border-white/10 text-xs shrink-0"}>
                  {[
                    { code: "en", label: "EN" },
                    { code: "it", label: "IT" },
                    { code: "es", label: "ES" },
                  ].map(({ code, label }) => (
                    <button
                      key={code}
                      onClick={() => {
                        triggerHaptic("light");
                        setLanguage(code);
                      }}
                      className={`px-3 py-1.5 font-bold text-xs uppercase transition-colors cursor-pointer ${
                        isNothing
                          ? `rounded-md font-space-mono ${
                              language === code ? "bg-white text-black" : "text-[#999999] hover:text-white"
                            }`
                          : `rounded-full ${
                              language === code ? "bg-[#30D158] text-black shadow-sm" : "text-[#8E8E93] hover:text-white"
                            }`
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Preference Item: Weight Unit */}
            <div className="flex items-center justify-between gap-3 p-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[#FF9F0A] flex items-center justify-center text-white shrink-0">
                  <Scale className="w-4 h-4" />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-sm font-semibold text-white">
                    {t("weight_unit")}
                  </span>
                  <span className="text-xs text-[#8E8E93] truncate">
                    {t("weight_unit_desc") || "Global measurement standard"}
                  </span>
                </div>
              </div>

              <div className={isNothing ? "flex p-0.5 bg-[#080808] rounded-lg border border-[#262626] text-xs shrink-0" : "flex p-0.5 bg-black/40 rounded-full border border-white/10 text-xs shrink-0"}>
                <button
                  onClick={() => {
                    triggerHaptic("light");
                    setUnit("KG");
                  }}
                  className={`px-3.5 py-1.5 font-bold text-xs transition-colors uppercase cursor-pointer ${
                    isNothing
                      ? `rounded-md font-space-mono ${
                          unit.toUpperCase() === "KG" ? "bg-white text-black" : "text-[#999999] hover:text-white"
                        }`
                      : `rounded-full ${
                          unit.toUpperCase() === "KG" ? "bg-[#30D158] text-black shadow-sm" : "text-[#8E8E93] hover:text-white"
                        }`
                  }`}
                >
                  KG
                </button>
                <button
                  onClick={() => {
                    triggerHaptic("light");
                    setUnit("LBS");
                  }}
                  className={`px-3.5 py-1.5 font-bold text-xs transition-colors uppercase cursor-pointer ${
                    isNothing
                      ? `rounded-md font-space-mono ${
                          unit.toUpperCase() === "LBS" ? "bg-white text-black" : "text-[#999999] hover:text-white"
                        }`
                      : `rounded-full ${
                          unit.toUpperCase() === "LBS" ? "bg-[#30D158] text-black shadow-sm" : "text-[#8E8E93] hover:text-white"
                        }`
                  }`}
                >
                  LBS
                </button>
              </div>
            </div>

            {/* Preference Item: Rest Timer */}
            <div className="flex items-center justify-between gap-3 p-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[#30D158] flex items-center justify-center text-black shrink-0">
                  <Timer className="w-4 h-4" />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-sm font-semibold text-white">
                    {t("default_rest_timer") || "Default Rest Timer"}
                  </span>
                  <span className="text-xs text-[#8E8E93] truncate">
                    {t("auto_start_rest") || "Auto-start between sets"}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1 bg-black/40 border border-white/10 rounded-full p-0.5 shrink-0">
                <button
                  onClick={() => {
                    triggerHaptic("light");
                    setRestTimer(Math.max(0, restTimer - 15));
                  }}
                  aria-label="Decrease rest timer by 15 seconds"
                  className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-[#8E8E93] hover:text-white hover:bg-white/10 active:scale-95 transition-[transform,color,background-color,border-color,opacity] cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="text-sm font-bold text-white min-w-10 text-center tabular-nums">
                  {restTimer}s
                </span>
                <button
                  onClick={() => {
                    triggerHaptic("light");
                    setRestTimer(restTimer + 15);
                  }}
                  aria-label="Increase rest timer by 15 seconds"
                  className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-[#8E8E93] hover:text-white hover:bg-white/10 active:scale-95 transition-[transform,color,background-color,border-color,opacity] cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Preference Item: Show RPE (Whole row taps) */}
            <div
              role="switch"
              aria-checked={showRpe}
              tabIndex={0}
              onClick={() => {
                triggerHaptic("light");
                setShowRpe(!showRpe);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  triggerHaptic("light");
                  setShowRpe(!showRpe);
                }
              }}
              className="flex items-center justify-between gap-3 p-4 hover:bg-white/5 active:bg-white/10 active:scale-[0.99] transition-[transform,color,background-color,border-color,opacity] cursor-pointer select-none"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[#BF5AF2] flex items-center justify-center text-white shrink-0">
                  <Activity className="w-4 h-4" />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-sm font-semibold text-white">
                    {t("show_rpe")}
                  </span>
                  <span className="text-xs text-[#8E8E93] truncate">
                    {t("show_rpe_desc")}
                  </span>
                </div>
              </div>

              <AppleSwitch checked={showRpe} />
            </div>

            {/* Preference Item: Haptic Feedback (Whole row taps) */}
            <div
              role="switch"
              aria-checked={hapticsOn}
              tabIndex={0}
              onClick={() => {
                const next = !hapticsOn;
                setHapticsEnabled(next);
                setHapticsOn(next);
                if (next) triggerHaptic("medium");
                else triggerHaptic("light");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  const next = !hapticsOn;
                  setHapticsEnabled(next);
                  setHapticsOn(next);
                  if (next) triggerHaptic("medium");
                }
              }}
              className="flex items-center justify-between gap-3 p-4 hover:bg-white/5 active:bg-white/10 transition-colors cursor-pointer select-none"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[#30D158]/20 flex items-center justify-center text-[#30D158] shrink-0">
                  <Vibrate className="w-4 h-4" />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-sm font-semibold text-white">
                    {t("haptic_feedback") || "Feedback Aptico"}
                  </span>
                  <span className="text-xs text-[#8E8E93] truncate">
                    {t("haptic_feedback_desc") || "Vibrazioni tattili sui pulsanti e azioni"}
                  </span>
                </div>
              </div>

              <AppleSwitch checked={hapticsOn} />
            </div>

            {/* Preference Item: 1RM Formula */}
            <div className="flex items-center justify-between gap-3 p-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[#64D2FF] flex items-center justify-center text-black shrink-0">
                  <TrendingUp className="w-4 h-4" />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-sm font-semibold text-white">
                    {t("formula_1rm") || "1RM Formula"}
                  </span>
                  <span className="text-xs text-[#8E8E93] truncate">
                    {t("formula_1rm_desc") || "Epley (standard) or Brzycki"}
                  </span>
                </div>
              </div>

              <div className={isNothing ? "flex p-0.5 bg-[#080808] rounded-lg border border-[#262626] text-xs shrink-0" : "flex p-0.5 bg-black/40 rounded-full border border-white/10 text-xs shrink-0"}>
                <button
                  onClick={() => {
                    triggerHaptic("light");
                    setOneRepMaxFormula?.("epley");
                  }}
                  className={`px-3 py-1.5 font-bold text-xs transition-colors cursor-pointer ${
                    isNothing
                      ? `rounded-md font-space-mono uppercase ${
                          oneRepMaxFormula === "epley" ? "bg-white text-black" : "text-[#999999] hover:text-white"
                        }`
                      : `rounded-full ${
                          oneRepMaxFormula === "epley" ? "bg-[#30D158] text-black shadow-sm" : "text-[#8E8E93] hover:text-white"
                        }`
                  }`}
                >
                  Epley
                </button>
                <button
                  onClick={() => {
                    triggerHaptic("light");
                    setOneRepMaxFormula?.("brzycki");
                  }}
                  className={`px-3 py-1.5 font-bold text-xs transition-colors cursor-pointer ${
                    isNothing
                      ? `rounded-md font-space-mono uppercase ${
                          oneRepMaxFormula === "brzycki" ? "bg-white text-black" : "text-[#999999] hover:text-white"
                        }`
                      : `rounded-full ${
                          oneRepMaxFormula === "brzycki" ? "bg-[#30D158] text-black shadow-sm" : "text-[#8E8E93] hover:text-white"
                        }`
                  }`}
                >
                  Brzycki
                </button>
              </div>
            </div>

            {/* Preference Item: Replay Setup Guide */}
            {onReplayTutorial && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("light");
                  onReplayTutorial();
                }}
                className="w-full flex justify-between items-center p-4 hover:bg-white/5 active:bg-white/10 transition-colors text-left cursor-pointer group"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-8 h-8 rounded-lg bg-[#30D158] flex items-center justify-center text-black shrink-0">
                    <Sparkles className="w-4 h-4 stroke-[2.5]" />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-sm font-semibold text-white">
                      {t("replay_tutorial") || "Replay Setup Guide"}
                    </span>
                    <span className="text-xs text-[#8E8E93] truncate">
                      {t("unit") || "Units"}, {t("weekly_goal") || "Goal"}, {t("weight") || "Weight"}
                    </span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#8E8E93] group-hover:text-white group-hover:translate-x-0.5 transition-[transform,color,background-color,border-color,opacity]" />
              </button>
            )}
          </div>
        </div>

        {/* Section 2: DATA & PRIVACY */}
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-[#8E8E93] ml-4 mb-2">
            {t("privacyData")}
          </div>

          <div className="bg-[#141417] border border-white/[0.08] rounded-2xl divide-y divide-white/[0.06] overflow-hidden shadow-[0_6px_24px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.06)]">
            <button
              onClick={() => {
                triggerHaptic("light");
                onOpenPrivacy();
              }}
              className="w-full flex justify-between items-center p-4 hover:bg-white/5 active:bg-white/10 transition-colors text-left cursor-pointer group"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-8 h-8 rounded-lg bg-[#5E5CE6] flex items-center justify-center text-white shrink-0">
                  <Lock className="w-4 h-4" />
                </div>
                <span className="text-sm font-semibold text-white">
                  {t("privacyPolicy")}
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-[#8E8E93] group-hover:text-white group-hover:translate-x-0.5 transition-[transform,color,background-color,border-color,opacity]" />
            </button>

            <button
              onClick={() => {
                triggerHaptic("light");
                onOpenTOS();
              }}
              className="w-full flex justify-between items-center p-4 hover:bg-white/5 active:bg-white/10 transition-colors text-left cursor-pointer group"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-8 h-8 rounded-lg bg-[#8E8E93] flex items-center justify-center text-white shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <span className="text-sm font-semibold text-white">
                  {t("termsOfService")}
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-[#8E8E93] group-hover:text-white group-hover:translate-x-0.5 transition-[transform,color,background-color,border-color,opacity]" />
            </button>

            <button
              onClick={() => {
                triggerHaptic("light");
                onExportData();
              }}
              className="w-full flex justify-between items-center p-4 hover:bg-white/5 active:bg-white/10 transition-colors text-left cursor-pointer group"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-8 h-8 rounded-lg bg-[#30D158] flex items-center justify-center text-black shrink-0">
                  <Database className="w-4 h-4" />
                </div>
                <span className="text-sm font-semibold text-white">
                  {t("exportData")}
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-[#8E8E93] group-hover:text-white group-hover:translate-x-0.5 transition-[transform,color,background-color,border-color,opacity]" />
            </button>

            <button
              onClick={() => {
                triggerHaptic("light");
                importInputRef.current?.click();
              }}
              className="w-full flex justify-between items-center p-4 hover:bg-white/5 active:bg-white/10 transition-colors text-left cursor-pointer group"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-8 h-8 rounded-lg bg-[#0A84FF] flex items-center justify-center text-white shrink-0">
                  <Upload className="w-4 h-4" />
                </div>
                <span className="text-sm font-semibold text-white">
                  {t("import_local_data") || "Import Local Data"}
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-[#8E8E93] group-hover:text-white group-hover:translate-x-0.5 transition-[transform,color,background-color,border-color,opacity]" />
            </button>
            <input
              ref={importInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) {
                  triggerHaptic("medium");
                  onImportData(file);
                }
                event.currentTarget.value = "";
              }}
            />

            {Boolean(safeGetItem<unknown>("liftlab_backup_pre_import", null)) && onRestoreBackup && (
              <button
                onClick={() => {
                  triggerHaptic("light");
                  onRestoreBackup();
                }}
                className="w-full flex justify-between items-center p-4 hover:bg-white/5 active:bg-white/10 transition-colors text-left cursor-pointer group"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-8 h-8 rounded-lg bg-[#FF9F0A] flex items-center justify-center text-black shrink-0">
                    <RotateCcw className="w-4 h-4" />
                  </div>
                  <span className="text-sm font-semibold text-[#FF9F0A]">
                    {t("restore_pre_import") || "Undo Last Import (Restore Snapshot)"}
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-[#8E8E93] group-hover:text-white group-hover:translate-x-0.5 transition-[transform,color,background-color,border-color,opacity]" />
              </button>
            )}
          </div>
        </div>

        {/* Section: IN-APP LIVE UPDATES (OTA) */}
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-[#8E8E93] ml-4 mb-2">
            {t("ota_updates") || "Aggiornamenti In-App (OTA)"}
          </div>

          <div className="bg-[#141417] border border-white/[0.08] rounded-2xl overflow-hidden divide-y divide-white/[0.06] shadow-[0_6px_24px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.06)]">
            {/* Version & Status */}
            <div className="p-4 flex items-center justify-between">
              <div className="flex items-center gap-3.5">
                <div className="w-8 h-8 rounded-lg bg-[#30D158]/20 flex items-center justify-center text-[#30D158] shrink-0 border border-[#30D158]/30">
                  <Radio className="w-4 h-4" />
                </div>
                <div className="flex flex-col">
                  <span className="text-sm font-semibold text-white">
                    {t("ota_current_version") || "Versione Corrente"}
                  </span>
                  <span className="text-xs text-[#8E8E93]">
                    {otaStatus?.isBuiltin ? "APK Base (Builtin)" : `Bundle Live (${otaStatus?.bundleId?.slice(0, 8)})`}
                  </span>
                </div>
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-black bg-[#30D158]/15 text-[#30D158] border border-[#30D158]/30 tabular-nums">
                v{otaStatus?.version || "1.0.0"}
              </span>
            </div>

            {/* Auto-check switch (Whole row taps) */}
            <div
              role="switch"
              aria-checked={autoCheckOta}
              tabIndex={0}
              onClick={() => {
                triggerHaptic("light");
                const next = !autoCheckOta;
                setAutoCheckOta(next);
                setOtaAutoCheckEnabled(next);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  triggerHaptic("light");
                  const next = !autoCheckOta;
                  setAutoCheckOta(next);
                  setOtaAutoCheckEnabled(next);
                }
              }}
              className="p-4 flex items-center justify-between hover:bg-white/5 active:bg-white/10 transition-colors cursor-pointer select-none"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center text-white shrink-0">
                  <CloudDownload className="w-4 h-4" />
                </div>
                <div className="flex flex-col">
                  <span className="text-sm font-semibold text-white">
                    {t("ota_autocheck") || "Controllo automatico all'avvio"}
                  </span>
                  <span className="text-xs text-[#8E8E93]">
                    {t("ota_autocheck_desc") || "Cerca aggiornamenti OTA in background"}
                  </span>
                </div>
              </div>
              <AppleSwitch checked={autoCheckOta} />
            </div>

            {/* Check for updates CTA */}
            <div className="p-4 flex flex-col gap-3">
              <motion.button
                type="button"
                whileTap={reduce ? undefined : { scale: 0.97 }}
                transition={reduce ? reducedFade : pressTransition}
                disabled={isCheckingOta || isDownloadingOta}
                onClick={handleCheckOta}
                className="w-full bg-white/10 hover:bg-white/15 text-white font-bold text-xs py-3 px-4 rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer border border-white/10 disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${isCheckingOta ? "animate-spin text-[#30D158]" : "text-[#30D158]"}`} />
                <span>
                  {isCheckingOta
                    ? (t("ota_checking") || "Verifica in corso...")
                    : (t("ota_check_updates") || "Verifica Aggiornamenti")}
                </span>
              </motion.button>

              {/* Update available banner */}
              <AnimatePresence>
                {otaUpdate && (
                  <motion.div
                    initial={reduce ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.96 }}
                    animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
                    exit={reduce ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.96 }}
                    transition={reduce ? reducedFade : APPLE_SPRINGS.snappy}
                    className="p-3.5 bg-[#30D158]/10 border border-[#30D158]/30 rounded-xl flex flex-col gap-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-[#30D158]">
                        <Sparkles className="w-4 h-4 shrink-0" />
                        <span className="text-xs font-bold">
                          {t("ota_update_available") || "Nuovo aggiornamento disponibile!"}
                        </span>
                      </div>
                      <span className="text-xs font-black px-2 py-0.5 rounded-full bg-[#30D158] text-black">
                        v{otaUpdate.version}
                      </span>
                    </div>

                    {otaUpdate.notes && (
                      <div className="p-3 bg-black/40 rounded-xl border border-white/5">
                        <span className="text-[10px] uppercase font-bold tracking-wider text-[#8E8E93] mb-1.5 block">
                          Novità della Versione
                        </span>
                        <OtaNotesView notes={otaUpdate.notes} />
                      </div>
                    )}

                    {!otaReady ? (
                      isDownloadingOta ? (
                        <div className="flex flex-col gap-2 p-3 bg-black/60 border border-[#30D158]/30 rounded-xl">
                          <div className="flex items-center justify-between text-xs font-semibold">
                            <span className="flex items-center gap-1.5 text-white">
                              <CloudDownload className="w-3.5 h-3.5 text-[#30D158] animate-bounce" />
                              <span>{t("ota_downloading") || "Download pacchetto..."}</span>
                            </span>
                            <span className="text-[#30D158] font-mono font-bold tabular-nums">
                              {downloadProgress}%
                            </span>
                          </div>
                          {/* Determinate progress track */}
                          {isNothing ? (
                            <div className="nothing-led-bar h-2.5">
                              {Array.from({ length: 12 }).map((_, idx) => {
                                const threshold = ((idx + 1) / 12) * 100;
                                return (
                                  <div
                                    key={idx}
                                    className={`nothing-led-seg ${downloadProgress >= threshold ? "is-red" : ""}`}
                                  />
                                );
                              })}
                            </div>
                          ) : (
                            <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden relative">
                              <motion.div
                                className="w-full h-full bg-gradient-to-r from-[#30D158] to-[#64D2FF] rounded-full shadow-[0_0_8px_rgba(48,209,88,0.5)]"
                                style={{ transformOrigin: "left" }}
                                initial={false}
                                animate={{ scaleX: Math.max(0, Math.min(1, downloadProgress / 100)) }}
                                transition={{ ease: "easeOut", duration: 0.16 }}
                              />
                            </div>
                          )}
                          <div className="flex items-center justify-between text-[11px] text-[#8E8E93]">
                            <span>Tempo stimato: ~{downloadTimeLeft}s</span>
                            <span className={isNothing ? "font-space-mono uppercase text-[10px] text-[#D71921]" : "text-[#30D158] font-medium"}>
                              {isNothing ? "[DOWNLOADING]" : "Download in corso"}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <motion.button
                          type="button"
                          whileTap={reduce || isNothing ? undefined : { scale: 0.97 }}
                          transition={reduce ? reducedFade : pressTransition}
                          onClick={handleDownloadOta}
                          className={
                            isNothing
                              ? "bg-[#D71921] text-white font-space-mono uppercase tracking-[0.06em] font-bold text-xs py-2.5 px-3 rounded-full flex items-center justify-center gap-2 cursor-pointer"
                              : "bg-[#30D158] text-black font-extrabold text-xs py-2.5 px-3 rounded-lg flex items-center justify-center gap-2 cursor-pointer shadow-[0_2px_12px_rgba(48,209,88,0.3)]"
                          }
                        >
                          <CloudDownload className="w-4 h-4" />
                          <span>{t("ota_download_install") || "Scarica e Installa"}</span>
                        </motion.button>
                      )
                    ) : (
                      <motion.button
                        type="button"
                        whileTap={reduce || isNothing ? undefined : { scale: 0.97 }}
                        transition={reduce ? reducedFade : pressTransition}
                        onClick={handleRestartApp}
                        className={
                          isNothing
                            ? "bg-[#D71921] text-white font-space-mono uppercase tracking-[0.06em] font-bold text-xs py-2.5 px-3 rounded-full flex items-center justify-center gap-2 cursor-pointer"
                            : "bg-[#0A84FF] text-white font-extrabold text-xs py-2.5 px-3 rounded-lg flex items-center justify-center gap-2 cursor-pointer shadow-[0_2px_12px_rgba(10,132,255,0.3)]"
                        }
                      >
                        <RefreshCw className="w-4 h-4" />
                        <span>{t("ota_restart_now") || "Riavvia Ora"}</span>
                      </motion.button>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Advanced Server Configuration toggle */}
              <button
                type="button"
                onClick={() => setShowAdvancedOta(!showAdvancedOta)}
                className="text-[11px] text-[#8E8E93] hover:text-white flex items-center gap-1.5 self-center cursor-pointer transition-colors"
              >
                <Sliders className="w-3 h-3" />
                <span>{showAdvancedOta ? "Nascondi impostazioni avanzate" : "Server OTA avanzato"}</span>
              </button>

              {showAdvancedOta && (
                <div className="flex flex-col gap-2 p-3 bg-black/40 rounded-xl border border-white/5 text-xs">
                  <label className="text-[10px] uppercase font-bold text-[#8E8E93]">
                    {t("ota_manifest_url") || "URL Manifest OTA"}
                  </label>
                  <input
                    type="url"
                    value={manifestUrlInput}
                    onChange={(e) => setManifestUrlInput(e.target.value)}
                    onBlur={() => setOtaManifestUrl(manifestUrlInput)}
                    placeholder={DEFAULT_MANIFEST_URL}
                    className="bg-black/60 border border-white/10 rounded-lg px-2.5 py-2 text-white font-mono text-[11px] focus:outline-none focus:border-[#30D158]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setManifestUrlInput(DEFAULT_MANIFEST_URL);
                      setOtaManifestUrl(null);
                    }}
                    className="text-[10px] text-[#30D158] hover:underline self-end cursor-pointer"
                  >
                    Ripristina default GitHub
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Section 3: DANGER ZONE */}
        {onDeleteAccount && (
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[#FF453A] ml-4 mb-2">
              {t("danger_zone") || "Danger Zone"}
            </div>

            <div className="bg-[#141417] border border-[#FF453A]/30 rounded-2xl overflow-hidden shadow-[0_6px_24px_rgba(255,69,58,0.1),inset_0_1px_0_rgba(255,255,255,0.06)]">
              <button
                onClick={() => {
                  triggerHaptic("warning");
                  onDeleteAccount();
                }}
                className="w-full flex justify-between items-center p-4 hover:bg-[#FF453A]/10 active:bg-[#FF453A]/20 transition-colors text-left cursor-pointer group"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-8 h-8 rounded-lg bg-[#FF453A]/20 flex items-center justify-center text-[#FF453A] shrink-0">
                    <Trash2 className="w-4 h-4" />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-sm font-bold text-[#FF453A]">
                      {t("deleteAccount") || "Delete All Local Data"}
                    </span>
                    <span className="text-xs text-[#FF453A]/70">
                      {t("delete_account_hint") || "Permanently erase all workouts, routines, and records."}
                    </span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#FF453A] group-hover:translate-x-0.5 transition-[transform,color,background-color,border-color,opacity]" />
              </button>
            </div>
          </div>
        )}
        {/* Brand Footer */}
        <div className="flex flex-col items-center justify-center pt-6 pb-12 gap-2 text-center select-none">
          <LiftLabBrand variant="lockup" size="md" withBackground={false} />
          <p className="text-xs text-[#8E8E93] font-medium mt-1">
            LiftLab v{otaStatus?.version || APP_VERSION} &bull; 100% Offline & Private
          </p>
          <p className={isNothing ? "font-space-mono text-[10px] uppercase tracking-[0.08em] text-[#666666]" : "text-[11px] text-[#8E8E93]/60"}>
            {isNothing ? "NOTHING OS // INDUSTRIAL DESIGN SYSTEM" : "Designed with Apple Human Interface Guidelines"}
          </p>
        </div>
      </main>
    </div>
  );
});
