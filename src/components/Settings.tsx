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
  AlertCircle,
  Radio,
  Sliders,
} from "lucide-react";
import { triggerHaptic, isHapticsEnabled, setHapticsEnabled } from "../lib/haptics";
import { Vibrate } from "lucide-react";
import { safeGetItem } from "../lib/storage";
import { motion, AnimatePresence } from "motion/react";
import {
  APPLE_SPRINGS,
  ERROR_SHAKE_X,
  ERROR_SHAKE_TRANSITION,
} from "../lib/motion";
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
  isValidManifestUrl,
  DEFAULT_MANIFEST_URL,
  type OtaManifest,
  type OtaStatus,
} from "../lib/otaUpdate";

function renderWithAbbr(text: string) {
  return text.split(/\b(RPE|1RM|OTA)\b/g).map((part, idx) => {
    if (part === "RPE") {
      return (
        <abbr key={idx} title="Rate of Perceived Exertion">
          RPE
        </abbr>
      );
    }
    if (part === "1RM") {
      return (
        <abbr key={idx} title="One-Repetition Maximum">
          1RM
        </abbr>
      );
    }
    if (part === "OTA") {
      return (
        <abbr key={idx} title="Over-The-Air">
          OTA
        </abbr>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function AppleSwitch({
  checked,
}: {
  checked: boolean;
  onChange?: (val: boolean) => void;
}) {
  return (
    <div
      aria-hidden="true"
      className={`nothing-switch-track w-12 h-7 rounded-full p-1 transition-colors duration-200 ease-out relative shrink-0 pointer-events-none select-none ${
        checked ? "bg-[var(--accent-primary)] active" : "bg-[#3A3A3C]"
      }`}
    >
      <div
        className={`nothing-switch-thumb w-5 h-5 rounded-full bg-white shadow-md transform transition-transform duration-200 ease-out ${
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
  const [otaUrlError, setOtaUrlError] = useState<string | null>(null);
  const [isUrlShaking, setIsUrlShaking] = useState(false);
  const [otaCheckError, setOtaCheckError] = useState<string | null>(null);
  const [hapticsOn, setHapticsOn] = useState<boolean>(() => isHapticsEnabled());

  useEffect(() => {
    getCurrentOtaVersion().then(setOtaStatus).catch(() => {});
  }, []);

  const validateManifestUrlInput = (rawUrl: string): boolean => {
    const trimmed = rawUrl.trim();
    if (trimmed === "" || isValidManifestUrl(trimmed)) {
      setOtaUrlError(null);
      return true;
    }
    setOtaUrlError(
      t("ota_invalid_url") || "Inserisci un URL HTTPS valido (es. https://...)"
    );
    setIsUrlShaking(true);
    return false;
  };

  const handleCheckOta = async (overrideUrl?: string) => {
    triggerHaptic("light");
    const targetUrl = overrideUrl ?? manifestUrlInput;
    if (targetUrl.trim() !== "" && !isValidManifestUrl(targetUrl)) {
      validateManifestUrlInput(targetUrl);
      return;
    }
    setIsCheckingOta(true);
    setOtaCheckError(null);
    setOtaUpdate(null);
    try {
      const res = await checkForOtaUpdate({
        silent: false,
        customUrl: targetUrl.trim() || DEFAULT_MANIFEST_URL,
      });
      if (res.error) {
        setOtaCheckError(res.error);
      } else if (res.available && res.manifest) {
        setOtaUpdate(res.manifest);
      }
    } catch (err: any) {
      setOtaCheckError(
        err?.message || t("ota_check_failed") || "Controllo aggiornamenti non riuscito."
      );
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
      } else if (res.error) {
        setOtaCheckError(res.error);
      }
    } catch (err: any) {
      setOtaCheckError(
        err?.message || t("ota_download_failed") || "Download dell’aggiornamento non riuscito."
      );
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

  const rawBundleId = otaStatus?.bundleId || "live";
  const bundleDotIdx = rawBundleId.lastIndexOf(".");
  const bundleSplitPoint =
    bundleDotIdx > 0 && rawBundleId.length - bundleDotIdx <= 8
      ? bundleDotIdx
      : Math.max(0, rawBundleId.length - 6);
  const bundleStem =
    bundleSplitPoint > 0 ? rawBundleId.slice(0, bundleSplitPoint) : rawBundleId;
  const bundleSuffix =
    bundleSplitPoint > 0 ? rawBundleId.slice(bundleSplitPoint) : "";

  const sectionCardClass = isNothing
    ? "bg-[var(--surface-card)] border border-[#262626] rounded-2xl p-2 flex flex-col gap-2 overflow-hidden"
    : "bg-[var(--surface-card)] border border-white/[0.08] rounded-2xl p-2 flex flex-col gap-2 overflow-hidden shadow-[0_6px_24px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.06)]";

  return (
    <div className="app-shell bg-[var(--surface-bg)] text-white min-h-[100dvh] antialiased flex flex-col w-full pb-24">
      {/* Top Navigation Bar with Safe Area Inset */}
      <header
        style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
        className={
          isNothing
            ? "sticky top-0 z-40 bg-black border-b border-[#262626] min-h-[calc(3.5rem+env(safe-area-inset-top,0px))] px-4 flex items-center justify-between"
            : "sticky top-0 z-40 bg-[var(--surface-bg)]/95 backdrop-blur-md border-b border-white/5 min-h-[calc(3.5rem+env(safe-area-inset-top,0px))] px-4 flex items-center justify-between"
        }
      >
        <button
          type="button"
          onClick={() => {
            triggerHaptic("light");
            onBack();
          }}
          className={
            isNothing
              ? "min-w-[44px] min-h-[44px] px-2 flex items-center gap-1 text-white uppercase text-xs tracking-[0.06em] hover:opacity-75 transition-[opacity,transform] duration-150 ease-out active:scale-[0.97] cursor-pointer"
              : "min-w-[44px] min-h-[44px] px-2 flex items-center gap-1 text-[var(--accent-text)] font-medium text-base hover:opacity-80 active:opacity-60 active:scale-[0.97] transition-[opacity,transform] duration-150 ease-out cursor-pointer"
          }
          aria-label={t("go_back") || "Go back"}
        >
          <ChevronLeft className="w-5 h-5 -ml-1" />
          <span>{t("go_back") || "Back"}</span>
        </button>

        <div className="h-7 flex items-center">

        </div>

        <div className="w-12" />
      </header>

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-[768px] mx-auto px-4 py-6 flex flex-col gap-8">
        {/* Large Title */}
        <div className="px-1 flex items-center justify-between gap-4">
          <div>
            <h1 className="text-[clamp(1.5rem,1rem+3vw,2.25rem)] font-black text-white tracking-tight text-balance">
              {t("settings")}
            </h1>
          </div>
          <LiftLabMark sizeClass="w-10 h-10" withBackground={false} />
        </div>

        {/* Section 1: PREFERENCES */}
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] ml-4 mb-2">
            {t("preferences")}
          </div>

          <div className={sectionCardClass}>
            {/* Preference Item: Appearance & Theme */}
            {setTheme && (
              <div className="flex flex-col gap-4 p-4 rounded-lg">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-white/[0.06] border border-white/[0.08] flex items-center justify-center text-white/80 shrink-0">
                      <Sparkles className="w-4 h-4" />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="text-sm font-semibold text-white">
                        {t("appearance") || "Aspetto & Tema"}
                      </span>
                      <span className="text-xs text-[var(--text-muted)] truncate">
                        {t("appearance_desc") || "Scegli l’esperienza visiva e la tipografia dell’app"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Theme Selector Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                  {/* Option 1: LiftLab Classic */}
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("selection");
                      setTheme("default");
                    }}
                    className={`relative p-4 min-h-[44px] rounded-lg border text-left flex flex-col gap-2 transition-[transform,color,background-color,border-color,opacity] duration-150 ease-out active:scale-[0.97] cursor-pointer ${
                      theme !== "nothing"
                        ? "bg-[var(--surface-raised)] border-[var(--accent-primary)]"
                        : "bg-[var(--surface-raised)] border-[#262626] hover:border-[#333333]"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#30D158]" />
                      <span className="text-xs font-bold text-white tracking-tight">LiftLab Classic</span>
                    </div>
                    <p className="text-xs text-[var(--text-muted)] leading-snug text-pretty">
                      {t("theme_classic_desc") || "Design scuro con accenti verde smeraldo e curve morbide"}
                    </p>
                  </button>

                  {/* Option 2: Nothing OS */}
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("selection");
                      setTheme("nothing");
                    }}
                    className={`relative p-4 min-h-[44px] rounded-lg border text-left flex flex-col gap-2 transition-[transform,color,background-color,border-color,opacity] duration-150 ease-out active:scale-[0.97] cursor-pointer ${
                      theme === "nothing"
                        ? "bg-[var(--surface-raised)] border-[#D71921]"
                        : "bg-[var(--surface-raised)] border-white/10 hover:border-white/20"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#D71921]" />
                      <span className="text-xs font-bold text-white tracking-tight">Nothing OS</span>
                    </div>
                    <p className="text-xs text-[var(--text-muted)] leading-snug text-pretty">
                      {t("theme_nothing_desc") || "Estetica industriale con tipografia Dot-Matrix e accento Signal Red"}
                    </p>
                  </button>
                </div>
              </div>
            )}

            {/* Preference Item: Language */}
            {setLanguage && (
              <div className="flex items-center justify-between gap-4 p-4 rounded-lg">
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-white/[0.06] border border-white/[0.08] flex items-center justify-center text-white/80 shrink-0">
                    <Languages className="w-4 h-4" />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-sm font-semibold text-white">
                      {t("language") || "Language"}
                    </span>
                    <span className="text-xs text-[var(--text-muted)] truncate">
                      {t("language_desc") || "Select your preferred application language"}
                    </span>
                  </div>
                </div>

                <div className={isNothing ? "flex p-1 bg-[var(--surface-raised)] rounded-lg border border-[#262626] text-xs shrink-0" : "flex p-1 bg-[var(--surface-raised)] rounded-full border border-white/10 text-xs shrink-0"}>
                  {[
                    { code: "en", label: "EN" },
                    { code: "it", label: "IT" },
                    { code: "es", label: "ES" },
                  ].map(({ code, label }) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => {
                        triggerHaptic("light");
                        setLanguage(code);
                      }}
                      className={`min-h-[44px] min-w-[44px] px-4 py-2 flex items-center justify-center font-bold text-xs uppercase transition-[transform,color,background-color,border-color,opacity] duration-150 ease-out active:scale-[0.97] cursor-pointer ${
                        isNothing
                          ? `rounded-lg ${
                              language === code ? "bg-white text-black" : "text-[var(--text-muted)] hover:text-white"
                            }`
                          : `rounded-full ${
                              language === code ? "bg-[#30D158] text-black shadow-sm" : "text-[var(--text-muted)] hover:text-white"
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
            <div className="flex items-center justify-between gap-4 p-4 rounded-lg">
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-white/[0.06] border border-white/[0.08] flex items-center justify-center text-white/80 shrink-0">
                  <Scale className="w-4 h-4" />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-sm font-semibold text-white">
                    {t("weight_unit")}
                  </span>
                  <span className="text-xs text-[var(--text-muted)] truncate">
                    {t("weight_unit_desc") || "Global measurement standard"}
                  </span>
                </div>
              </div>

              <div className={isNothing ? "flex p-1 bg-[var(--surface-raised)] rounded-lg border border-[#262626] text-xs shrink-0" : "flex p-1 bg-[var(--surface-raised)] rounded-full border border-white/10 text-xs shrink-0"}>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("light");
                    setUnit("KG");
                  }}
                  className={`min-h-[44px] min-w-[44px] px-4 py-2 flex items-center justify-center font-bold text-xs transition-[transform,color,background-color,border-color,opacity] duration-150 ease-out active:scale-[0.97] uppercase cursor-pointer ${
                    isNothing
                      ? `rounded-lg ${
                          unit.toUpperCase() === "KG" ? "bg-white text-black" : "text-[var(--text-muted)] hover:text-white"
                        }`
                      : `rounded-full ${
                          unit.toUpperCase() === "KG" ? "bg-[#30D158] text-black shadow-sm" : "text-[var(--text-muted)] hover:text-white"
                        }`
                  }`}
                >
                  KG
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("light");
                    setUnit("LBS");
                  }}
                  className={`min-h-[44px] min-w-[44px] px-4 py-2 flex items-center justify-center font-bold text-xs transition-[transform,color,background-color,border-color,opacity] duration-150 ease-out active:scale-[0.97] uppercase cursor-pointer ${
                    isNothing
                      ? `rounded-lg ${
                          unit.toUpperCase() === "LBS" ? "bg-white text-black" : "text-[var(--text-muted)] hover:text-white"
                        }`
                      : `rounded-full ${
                          unit.toUpperCase() === "LBS" ? "bg-[#30D158] text-black shadow-sm" : "text-[var(--text-muted)] hover:text-white"
                        }`
                  }`}
                >
                  LBS
                </button>
              </div>
            </div>

            {/* Preference Item: Rest Timer */}
            <div className="flex items-center justify-between gap-4 p-4 rounded-lg">
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-white/[0.06] border border-white/[0.08] flex items-center justify-center text-white/80 shrink-0">
                  <Timer className="w-4 h-4" />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-sm font-semibold text-white">
                    {t("default_rest_timer") || "Default Rest Timer"}
                  </span>
                  <span className="text-xs text-[var(--text-muted)] truncate">
                    {t("auto_start_rest") || "Auto-start between sets"}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1 bg-[var(--surface-raised)] border border-white/10 rounded-full p-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("light");
                    setRestTimer(Math.max(0, restTimer - 15));
                  }}
                  aria-label="Decrease rest timer by 15 seconds"
                  className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-white hover:bg-white/10 active:scale-[0.97] transition-[transform,color,background-color,border-color,opacity] duration-150 ease-out cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="text-sm font-bold text-white min-w-10 text-center tabular-nums">
                  {restTimer}s
                </span>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("light");
                    setRestTimer(restTimer + 15);
                  }}
                  aria-label="Increase rest timer by 15 seconds"
                  className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-white hover:bg-white/10 active:scale-[0.97] transition-[transform,color,background-color,border-color,opacity] duration-150 ease-out cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Preference Item: Show RPE (Whole row taps) */}
            <button
              type="button"
              role="switch"
              aria-checked={showRpe}
              onClick={() => {
                triggerHaptic("light");
                setShowRpe(!showRpe);
              }}
              className="w-full min-h-[44px] text-left flex items-center justify-between gap-4 p-4 rounded-lg hover:bg-white/5 active:bg-white/10 active:scale-[0.97] transition-[transform,color,background-color,border-color,opacity] duration-150 ease-out cursor-pointer select-none"
            >
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-white/[0.06] border border-white/[0.08] flex items-center justify-center text-white/80 shrink-0">
                  <Activity className="w-4 h-4" />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-sm font-semibold text-white">
                    {renderWithAbbr(t("show_rpe"))}
                  </span>
                  <span className="text-xs text-[var(--text-muted)] truncate">
                    {renderWithAbbr(t("show_rpe_desc"))}
                  </span>
                </div>
              </div>

              <AppleSwitch checked={showRpe} />
            </button>

            {/* Preference Item: Haptic Feedback (Whole row taps) */}
            <button
              type="button"
              role="switch"
              aria-checked={hapticsOn}
              onClick={() => {
                const next = !hapticsOn;
                setHapticsEnabled(next);
                setHapticsOn(next);
                if (next) triggerHaptic("medium");
                else triggerHaptic("light");
              }}
              className="w-full min-h-[44px] text-left flex items-center justify-between gap-4 p-4 rounded-lg hover:bg-white/5 active:bg-white/10 active:scale-[0.97] transition-[transform,color,background-color] duration-150 ease-out cursor-pointer select-none"
            >
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-white/[0.06] border border-white/[0.08] flex items-center justify-center text-white/80 shrink-0">
                  <Vibrate className="w-4 h-4" />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-sm font-semibold text-white">
                    {t("haptic_feedback") || "Feedback Aptico"}
                  </span>
                  <span className="text-xs text-[var(--text-muted)] truncate">
                    {t("haptic_feedback_desc") || "Vibrazioni tattili sui pulsanti e azioni"}
                  </span>
                </div>
              </div>

              <AppleSwitch checked={hapticsOn} />
            </button>

            {/* Preference Item: 1RM Formula */}
            <div className="flex items-center justify-between gap-4 p-4 rounded-lg">
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-white/[0.06] border border-white/[0.08] flex items-center justify-center text-white/80 shrink-0">
                  <TrendingUp className="w-4 h-4" />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-sm font-semibold text-white">
                    {renderWithAbbr(t("formula_1rm") || "1RM Formula")}
                  </span>
                  <span className="text-xs text-[var(--text-muted)] truncate">
                    {t("formula_1rm_desc") || "Epley (standard) or Brzycki"}
                  </span>
                </div>
              </div>

              <div className={isNothing ? "flex p-1 bg-[var(--surface-raised)] rounded-lg border border-[#262626] text-xs shrink-0" : "flex p-1 bg-[var(--surface-raised)] rounded-full border border-white/10 text-xs shrink-0"}>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("light");
                    setOneRepMaxFormula?.("epley");
                  }}
                  className={`min-h-[44px] min-w-[44px] px-4 py-2 flex items-center justify-center font-bold text-xs transition-[transform,color,background-color,border-color,opacity] duration-150 ease-out active:scale-[0.97] cursor-pointer ${
                    isNothing
                      ? `rounded-lg uppercase ${
                          oneRepMaxFormula === "epley" ? "bg-white text-black" : "text-[var(--text-muted)] hover:text-white"
                        }`
                      : `rounded-full ${
                          oneRepMaxFormula === "epley" ? "bg-[#30D158] text-black shadow-sm" : "text-[var(--text-muted)] hover:text-white"
                        }`
                  }`}
                >
                  Epley
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("light");
                    setOneRepMaxFormula?.("brzycki");
                  }}
                  className={`min-h-[44px] min-w-[44px] px-4 py-2 flex items-center justify-center font-bold text-xs transition-[transform,color,background-color,border-color,opacity] duration-150 ease-out active:scale-[0.97] cursor-pointer ${
                    isNothing
                      ? `rounded-lg uppercase ${
                          oneRepMaxFormula === "brzycki" ? "bg-white text-black" : "text-[var(--text-muted)] hover:text-white"
                        }`
                      : `rounded-full ${
                          oneRepMaxFormula === "brzycki" ? "bg-[#30D158] text-black shadow-sm" : "text-[var(--text-muted)] hover:text-white"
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
                className="w-full min-h-[44px] flex justify-between items-center p-4 rounded-lg hover:bg-white/5 active:bg-white/10 active:scale-[0.97] transition-[transform,color,background-color,border-color,opacity] duration-150 ease-out text-left cursor-pointer group"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-white/[0.06] border border-white/[0.08] flex items-center justify-center text-white/80 shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-sm font-semibold text-white">
                      {t("replay_tutorial") || "Replay Setup Guide"}
                    </span>
                    <span className="text-xs text-[var(--text-muted)] truncate">
                      {t("unit") || "Units"}, {t("weekly_goal") || "Goal"}, {t("weight") || "Weight"}
                    </span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[var(--text-muted)] group-hover:text-white group-hover:translate-x-0.5 transition-[transform,color] shrink-0" />
              </button>
            )}
          </div>
        </div>

        {/* Section 2: DATA & PRIVACY */}
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] ml-4 mb-2">
            {t("privacyData")}
          </div>

          <div className={sectionCardClass}>
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                onOpenPrivacy();
              }}
              className="w-full min-h-[44px] flex justify-between items-center p-4 rounded-lg hover:bg-white/5 active:bg-white/10 active:scale-[0.97] transition-[transform,color,background-color,border-color,opacity] duration-150 ease-out text-left cursor-pointer group"
            >
              <div className="flex items-center gap-4">
                <div className="w-8 h-8 rounded-lg bg-white/[0.06] border border-white/[0.08] flex items-center justify-center text-white/80 shrink-0">
                  <Lock className="w-4 h-4" />
                </div>
                <span className="text-sm font-semibold text-white">
                  {t("privacyPolicy")}
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-[var(--text-muted)] group-hover:text-white group-hover:translate-x-0.5 transition-[transform,color]" />
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                onOpenTOS();
              }}
              className="w-full min-h-[44px] flex justify-between items-center p-4 rounded-lg hover:bg-white/5 active:bg-white/10 active:scale-[0.97] transition-[transform,color,background-color,border-color,opacity] duration-150 ease-out text-left cursor-pointer group"
            >
              <div className="flex items-center gap-4">
                <div className="w-8 h-8 rounded-lg bg-white/[0.06] border border-white/[0.08] flex items-center justify-center text-white/80 shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <span className="text-sm font-semibold text-white">
                  {t("termsOfService")}
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-[var(--text-muted)] group-hover:text-white group-hover:translate-x-0.5 transition-[transform,color]" />
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                onExportData();
              }}
              className="w-full min-h-[44px] flex justify-between items-center p-4 rounded-lg hover:bg-white/5 active:bg-white/10 active:scale-[0.97] transition-[transform,color,background-color,border-color,opacity] duration-150 ease-out text-left cursor-pointer group"
            >
              <div className="flex items-center gap-4">
                <div className="w-8 h-8 rounded-lg bg-white/[0.06] border border-white/[0.08] flex items-center justify-center text-white/80 shrink-0">
                  <Database className="w-4 h-4" />
                </div>
                <span className="text-sm font-semibold text-white">
                  {t("exportData")}
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-[var(--text-muted)] group-hover:text-white group-hover:translate-x-0.5 transition-[transform,color]" />
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                importInputRef.current?.click();
              }}
              className="w-full min-h-[44px] flex justify-between items-center p-4 rounded-lg hover:bg-white/5 active:bg-white/10 active:scale-[0.97] transition-[transform,color,background-color,border-color,opacity] duration-150 ease-out text-left cursor-pointer group"
            >
              <div className="flex items-center gap-4">
                <div className="w-8 h-8 rounded-lg bg-white/[0.06] border border-white/[0.08] flex items-center justify-center text-white/80 shrink-0">
                  <Upload className="w-4 h-4" />
                </div>
                <span className="text-sm font-semibold text-white">
                  {t("import_local_data") || "Import Local Data"}
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-[var(--text-muted)] group-hover:text-white group-hover:translate-x-0.5 transition-[transform,color]" />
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
                type="button"
                onClick={() => {
                  triggerHaptic("light");
                  onRestoreBackup();
                }}
                className="w-full min-h-[44px] flex justify-between items-center p-4 rounded-lg hover:bg-white/5 active:bg-white/10 active:scale-[0.97] transition-[transform,color,background-color,border-color,opacity] duration-150 ease-out text-left cursor-pointer group"
              >
                <div className="flex items-center gap-4">
                  <div className="w-8 h-8 rounded-lg bg-white/[0.06] border border-white/[0.08] flex items-center justify-center text-[#FF9F0A] shrink-0">
                    <RotateCcw className="w-4 h-4" />
                  </div>
                  <span className="text-sm font-semibold text-[#FF9F0A]">
                    {t("restore_pre_import") || "Undo Last Import (Restore Snapshot)"}
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-[var(--text-muted)] group-hover:text-white group-hover:translate-x-0.5 transition-[transform,color]" />
              </button>
            )}
          </div>
        </div>

        {/* Section: IN-APP LIVE UPDATES (OTA) */}
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] ml-4 mb-2">
            {renderWithAbbr(t("ota_updates") || "Aggiornamenti In-App (OTA)")}
          </div>

          <div className={sectionCardClass}>
            {/* Version & Status */}
            <div className="p-4 flex items-center justify-between gap-4 rounded-lg">
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-white/[0.06] border border-white/[0.08] flex items-center justify-center text-white/80 shrink-0">
                  <Radio className="w-4 h-4" />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-sm font-semibold text-white">
                    {t("ota_current_version") || "Versione Corrente"}
                  </span>
                  {otaStatus?.isBuiltin ? (
                    <span className="text-xs text-[var(--text-muted)]">
                      APK Base (Builtin)
                    </span>
                  ) : (
                    <span className="flex items-center min-w-0 max-w-[220px] sm:max-w-[320px] text-xs text-[var(--text-muted)]">
                      <span className="shrink-0 mr-1">Bundle Live (</span>
                      <span className="truncate min-w-0 font-mono">{bundleStem}</span>
                      {bundleSuffix && <span className="shrink-0 font-mono">{bundleSuffix}</span>}
                      <span className="shrink-0">)</span>
                    </span>
                  )}
                </div>
              </div>
              <span className="px-4 py-1 rounded-full text-xs font-bold bg-[var(--accent-primary)]/15 text-[var(--accent-text)] border border-[var(--accent-primary)]/30 tabular-nums shrink-0">
                v{otaStatus?.version || "1.0.0"}
              </span>
            </div>

            {/* Auto-check switch (Whole row taps) */}
            <button
              type="button"
              role="switch"
              aria-checked={autoCheckOta}
              onClick={() => {
                triggerHaptic("light");
                const next = !autoCheckOta;
                setAutoCheckOta(next);
                setOtaAutoCheckEnabled(next);
              }}
              className="w-full min-h-[44px] text-left p-4 rounded-lg flex items-center justify-between gap-4 hover:bg-white/5 active:bg-white/10 active:scale-[0.97] transition-[transform,color,background-color,border-color,opacity] duration-150 ease-out cursor-pointer select-none"
            >
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-white/[0.06] border border-white/[0.08] flex items-center justify-center text-white/80 shrink-0">
                  <CloudDownload className="w-4 h-4" />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-sm font-semibold text-white">
                    {t("ota_autocheck") || "Controllo automatico all’avvio"}
                  </span>
                  <span className="text-xs text-[var(--text-muted)] truncate">
                    {renderWithAbbr(t("ota_autocheck_desc") || "Cerca aggiornamenti OTA in background")}
                  </span>
                </div>
              </div>
              <AppleSwitch checked={autoCheckOta} />
            </button>

            {/* Check for updates CTA */}
            <div className="p-4 flex flex-col gap-4">
              <motion.button
                type="button"
                whileTap={reduce ? undefined : { scale: 0.97 }}
                transition={reduce ? reducedFade : pressTransition}
                disabled={isCheckingOta || isDownloadingOta}
                onClick={() => handleCheckOta()}
                className="w-full min-h-[44px] bg-white/10 hover:bg-white/15 text-white font-bold text-xs py-2 px-4 rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer border border-white/10 disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${!reduce && isCheckingOta ? "animate-spin text-[var(--accent-text)]" : "text-[var(--accent-text)]"}`} />
                <span>
                  {isCheckingOta
                    ? (t("ota_checking") || "Verifica in corso...")
                    : (t("ota_check_updates") || "Verifica Aggiornamenti")}
                </span>
              </motion.button>

              {otaCheckError && (
                <div
                  role="alert"
                  className="p-4 bg-[#FF453A]/10 border border-[#FF453A]/35 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <AlertCircle className="w-4 h-4 text-[#FF6961] shrink-0 mt-1" />
                    <p className="text-xs text-[#FF6961] leading-relaxed text-pretty">
                      {otaCheckError}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCheckOta()}
                    disabled={isCheckingOta}
                    className="min-h-[44px] px-4 py-2 rounded-lg bg-[#FF453A]/20 hover:bg-[#FF453A]/30 text-white text-xs font-bold shrink-0 cursor-pointer active:scale-[0.97] transition-[transform,background-color] duration-150 ease-out disabled:opacity-50"
                  >
                    {t("retry") || "Riprova"}
                  </button>
                </div>
              )}

              {/* Update available banner */}
              <AnimatePresence>
                {otaUpdate && (
                  <motion.div
                    initial={reduce ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.97 }}
                    animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
                    exit={reduce ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.97 }}
                    transition={reduce ? reducedFade : APPLE_SPRINGS.snappy}
                    className="p-4 bg-[var(--accent-primary)]/10 border border-[var(--accent-primary)]/30 rounded-lg flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-[var(--accent-text)]">
                        <Sparkles className="w-4 h-4 shrink-0" />
                        <span className="text-xs font-bold">
                          {t("ota_update_available") || "Nuovo aggiornamento disponibile!"}
                        </span>
                      </div>
                      <span
                        className={`text-xs font-bold px-2 py-0.5 rounded-full tabular-nums ${
                          isNothing ? "bg-[#D71921] text-white" : "bg-[#30D158] text-black"
                        }`}
                      >
                        v{otaUpdate.version}
                      </span>
                    </div>

                    {otaUpdate.notes && (
                      <div className="p-4 bg-[var(--surface-raised)] rounded-lg border border-white/5">
                        <span className="text-[11px] uppercase font-bold tracking-wider text-[var(--text-muted)] mb-2 block">
                          Novità della Versione
                        </span>
                        <OtaNotesView notes={otaUpdate.notes} />
                      </div>
                    )}

                    {!otaReady ? (
                      isDownloadingOta ? (
                        <div className="flex flex-col gap-2 p-4 bg-[var(--surface-raised)] border border-[var(--accent-primary)]/30 rounded-lg">
                          <div className="flex items-center justify-between text-xs font-semibold">
                            <span className="flex items-center gap-2 text-white">
                              <CloudDownload className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                              <span>{t("ota_downloading") || "Download pacchetto..."}</span>
                            </span>
                            <span className="text-[var(--accent-text)] font-mono font-bold tabular-nums">
                              {downloadProgress}%
                            </span>
                          </div>
                          {/* Determinate progress track */}
                          {isNothing ? (
                            <div className="nothing-led-bar h-2">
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
                                className="w-full h-full bg-[var(--accent-primary)] rounded-full"
                                style={{ transformOrigin: "left" }}
                                initial={false}
                                animate={{ scaleX: Math.max(0, Math.min(1, downloadProgress / 100)) }}
                                transition={{ ease: "easeOut", duration: 0.16 }}
                              />
                            </div>
                          )}
                          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                            <span className="tabular-nums">Tempo stimato: ~{downloadTimeLeft}s</span>
                            <span className="text-[11px] font-medium text-[var(--accent-text)]">
                              Download in corso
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
                              ? "min-h-[44px] bg-[#D71921] text-white font-bold text-xs py-2 px-4 rounded-full flex items-center justify-center gap-2 cursor-pointer btn-caps"
                              : "min-h-[44px] bg-[#30D158] text-black font-bold text-xs py-2 px-4 rounded-lg flex items-center justify-center gap-2 cursor-pointer btn-caps"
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
                            ? "min-h-[44px] bg-[#D71921] text-white font-bold text-xs py-2 px-4 rounded-full flex items-center justify-center gap-2 cursor-pointer btn-caps"
                            : "min-h-[44px] bg-[#30D158] text-black font-bold text-xs py-2 px-4 rounded-lg flex items-center justify-center gap-2 cursor-pointer btn-caps"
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
              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  aria-expanded={showAdvancedOta}
                  aria-controls="ota-advanced-panel"
                  onClick={() => setShowAdvancedOta(!showAdvancedOta)}
                  className="min-h-[44px] px-4 text-xs text-[var(--text-muted)] hover:text-white flex items-center gap-2 self-center cursor-pointer transition-colors"
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>{renderWithAbbr(showAdvancedOta ? "Nascondi impostazioni avanzate" : "Server OTA avanzato")}</span>
                </button>

                <div
                  id="ota-advanced-panel"
                  className="accordion-body"
                  data-open={showAdvancedOta}
                >
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!validateManifestUrlInput(manifestUrlInput)) return;
                      setOtaManifestUrl(manifestUrlInput);
                      handleCheckOta(manifestUrlInput.trim() || DEFAULT_MANIFEST_URL);
                    }}
                    className="flex flex-col gap-2 p-4 bg-[var(--surface-raised)] rounded-lg border border-white/10 text-xs"
                  >
                    <label
                      htmlFor="ota-manifest-url-input"
                      className="text-xs uppercase font-bold text-[var(--text-muted)]"
                    >
                      {renderWithAbbr(t("ota_manifest_url") || "URL Manifest OTA")}
                    </label>
                    <motion.div
                      animate={
                        !reduce && isUrlShaking
                          ? { x: ERROR_SHAKE_X }
                          : { x: 0 }
                      }
                      transition={ERROR_SHAKE_TRANSITION}
                      onAnimationComplete={() => {
                        if (isUrlShaking) setIsUrlShaking(false);
                      }}
                    >
                      <input
                        id="ota-manifest-url-input"
                        type="url"
                        value={manifestUrlInput}
                        disabled={isCheckingOta}
                        aria-invalid={Boolean(otaUrlError)}
                        onChange={(e) => {
                          setManifestUrlInput(e.target.value);
                          if (otaUrlError) setOtaUrlError(null);
                        }}
                        onBlur={() => {
                          if (validateManifestUrlInput(manifestUrlInput)) {
                            setOtaManifestUrl(manifestUrlInput);
                          }
                        }}
                        placeholder={DEFAULT_MANIFEST_URL}
                        className={`w-full min-h-[44px] bg-[var(--surface-bg)] border rounded-md px-4 py-2 text-white font-mono text-base focus:outline-none disabled:opacity-50 ${
                          otaUrlError
                            ? "border-[#FF453A] focus:border-[#FF6961]"
                            : "border-white/15 focus:border-[var(--accent-primary)]"
                        }`}
                      />
                    </motion.div>
                    {otaUrlError && (
                      <p role="alert" className="text-xs text-[#FF6961]">
                        {otaUrlError}
                      </p>
                    )}
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="submit"
                        disabled={isCheckingOta}
                        className="min-h-[44px] px-4 py-2 rounded-md bg-white/10 hover:bg-white/15 text-white font-semibold text-xs cursor-pointer active:scale-[0.97] transition-[transform,background-color] duration-150 ease-out disabled:opacity-50"
                      >
                        {t("save_and_check") || "Applica e verifica"}
                      </button>
                      <button
                        type="button"
                        disabled={isCheckingOta}
                        onClick={() => {
                          setManifestUrlInput(DEFAULT_MANIFEST_URL);
                          setOtaManifestUrl(null);
                          setOtaUrlError(null);
                        }}
                        className="min-h-[44px] px-2 text-xs text-[var(--accent-text)] hover:underline cursor-pointer disabled:opacity-50"
                      >
                        Ripristina default GitHub
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Section 3: DANGER ZONE */}
        {onDeleteAccount && (
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[#FF6961] ml-4 mb-2">
              {t("danger_zone") || "Danger Zone"}
            </div>

            <div
              className={
                isNothing
                  ? "bg-[var(--surface-card)] border border-[#FF453A]/40 rounded-2xl p-2 overflow-hidden"
                  : "bg-[var(--surface-card)] border border-[#FF453A]/30 rounded-2xl p-2 overflow-hidden shadow-[0_6px_24px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.06)]"
              }
            >
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("warning");
                  onDeleteAccount();
                }}
                className="w-full min-h-[44px] flex justify-between items-center p-4 rounded-lg hover:bg-[#FF453A]/10 active:bg-[#FF453A]/20 active:scale-[0.97] transition-[transform,color,background-color,border-color,opacity] duration-150 ease-out text-left cursor-pointer group"
              >
                <div className="flex items-center gap-4">
                  <div className="w-8 h-8 rounded-lg bg-[#FF453A]/15 border border-[#FF453A]/25 flex items-center justify-center text-[#FF6961] shrink-0">
                    <Trash2 className="w-4 h-4" />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-sm font-bold text-[#FF6961]">
                      {t("deleteAccount") || "Delete All Local Data"}
                    </span>
                    <span className="text-xs text-[#FF6961]">
                      {t("delete_account_hint") || "Permanently erase all workouts, routines, and records."}
                    </span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#FF6961] group-hover:translate-x-0.5 transition-[transform,color]" />
              </button>
            </div>
          </div>
        )}
        {/* Brand Footer */}
        <div className="flex flex-col items-center justify-center pt-6 pb-12 gap-2 text-center select-none">
          <LiftLabBrand variant="lockup" size="md" withBackground={false} />
          <p className="text-xs text-[var(--text-muted)] font-medium mt-1 tabular-nums">
            LiftLab v{otaStatus?.version || APP_VERSION} &bull; 100% Offline &amp; Private
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            Allenamento privato, offline-first e senza tracciamento.
          </p>
        </div>
      </main>
    </div>
  );
});
