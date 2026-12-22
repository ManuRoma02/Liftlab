import React, { useState, useMemo, useEffect, useRef } from "react";
import { Trophy, X, Search, CheckCircle } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { ACHIEVEMENTS } from "../../lib/achievements";
import { triggerHaptic, hapticPress } from "../../lib/haptics";
import { useLiftMotion } from "../../lib/useLiftMotion";
import { useIsNothingTheme } from "../../lib/theme";
import { MODAL_TRANSITION, MODAL_SCALE_VARIANTS } from "../../lib/motion";
import { useModalDismiss, useModalFocusTrap } from "../../lib/modalStack";
import { createPortal } from "react-dom";
import { useAndroidSwipeBack } from "../../lib/useAndroidSwipeBack";

export interface AchievementsModalProps {
  isOpen: boolean;
  onClose: () => void;
  workoutLogs: any[];
  unit: string;
  t?: (key: string) => string;
}

type FilterLevel = "all" | "bronze" | "silver" | "gold" | "platinum";

const levelStyles: Record<
  string,
  { badge: string; text: string; border: string; glow: string; bg: string }
> = {
  bronze: {
    badge: "bg-amber-700/20 text-amber-500 border-amber-600/30",
    text: "text-amber-500",
    border: "border-amber-500/30",
    glow: "",
    bg: "bg-amber-500/10",
  },
  silver: {
    badge: "bg-slate-400/20 text-slate-300 border-slate-400/30",
    text: "text-slate-300",
    border: "border-slate-400/30",
    glow: "",
    bg: "bg-slate-400/10",
  },
  gold: {
    badge: "bg-yellow-400/20 text-yellow-400 border-yellow-400/30",
    text: "text-yellow-400",
    border: "border-yellow-400/30",
    glow: "",
    bg: "bg-yellow-400/10",
  },
  platinum: {
    badge: "bg-cyan-300/20 text-cyan-300 border-cyan-300/30",
    text: "text-cyan-300",
    border: "border-cyan-300/30",
    glow: "",
    bg: "bg-cyan-300/10",
  },
};

export function AchievementsModal({
  isOpen,
  onClose,
  workoutLogs,
  unit,
  t,
}: AchievementsModalProps) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterLevel>("all");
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

  const unlockedCount = useMemo(() => {
    return ACHIEVEMENTS.filter((ach) => ach.progress(workoutLogs, unit) >= 1)
      .length;
  }, [workoutLogs, unit]);

  const filteredAchievements = useMemo(() => {
    return ACHIEVEMENTS.filter((ach) => {
      const level = ach.level || "bronze";
      const matchesFilter = filter === "all" || level === filter;

      const q = search.toLowerCase().trim();
      const titleStr = tr(ach.title, ach.title).toLowerCase();
      const descStr = tr(ach.description, ach.description).toLowerCase();
      const matchesSearch = !q || titleStr.includes(q) || descStr.includes(q);

      return matchesFilter && matchesSearch;
    });
  }, [filter, search, workoutLogs, unit, t]);

  const filterTabs: { id: FilterLevel; label: string }[] = [
    { id: "all", label: tr("all", "All") },
    { id: "bronze", label: "Bronze" },
    { id: "silver", label: "Silver" },
    { id: "gold", label: "Gold" },
    { id: "platinum", label: "Platinum" },
  ];

  const modalElement = (
    <AnimatePresence>
      {isOpen && (
          <motion.div
            key="achievements-modal-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={reduce ? reducedFade : { duration: 0.18 }}
            style={{ opacity: dragX > 0 ? scrimOpacity : undefined }}
            className="fixed inset-0 bg-black/80 z-[300] flex items-center justify-center p-4 md:p-6"
            onClick={onClose}
          >
            <motion.div
              ref={dialogRef}
              role="dialog"
              aria-modal="true"
              aria-label={tr("achievements", "Legacy Achievements")}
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
              className={`bg-[var(--surface-modal)] w-full max-w-2xl max-h-[82vh] overflow-hidden flex flex-col will-change-transform transform-gpu select-none ${
                isNothing
                  ? "border border-[#262626] rounded-2xl"
                  : "border border-white/16 rounded-3xl shadow-[0_24px_60px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.14)]"
              }`}
            >
            {/* Header */}
            <div className="p-4 md:p-6 flex justify-between items-center shrink-0">
              <div className="flex items-center gap-4">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center border ${
                    isNothing
                      ? "bg-[#D71921]/15 border-[#D71921]/30 text-[var(--accent-text)]"
                      : "bg-[#FF9F0A]/15 border-[#FF9F0A]/25 text-[#FF9F0A]"
                  }`}
                >
                  <Trophy className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-[var(--text-primary)] tracking-tight">
                    {tr("achievements", "Legacy Achievements")}
                  </h3>
                  <p className="text-[13px] text-[var(--text-muted)] tabular-nums">
                    {unlockedCount} / {ACHIEVEMENTS.length} {tr("unlocked", "Unlocked")}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("light");
                  onClose();
                }}
                className="min-w-[44px] min-h-[44px] w-11 h-11 rounded-full bg-white/10 hover:bg-white/15 active:scale-[0.97] duration-150 ease-out flex items-center justify-center text-[var(--text-muted)] hover:text-white transition-[transform,color,background-color] cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Controls: Search & Filters */}
            <div className="px-4 md:px-6 pb-4 flex flex-col sm:flex-row gap-4 shrink-0">
              {/* Search bar */}
              <form
                className="relative flex-1"
                onSubmit={(e) => {
                  e.preventDefault();
                  (e.currentTarget.querySelector("input") as HTMLInputElement | null)?.blur();
                }}
              >
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)]" />
                <input
                  type="text"
                  enterKeyHint="search"
                  placeholder={tr("search_achievements", "Search achievements...")}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className={`w-full min-h-[44px] bg-[var(--surface-card)] border rounded-xl py-2 pl-10 pr-4 text-base text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none transition-colors duration-150 ${
                    isNothing
                      ? "border-[#262626] focus:border-[#D71921]"
                      : "border-white/10 focus:border-[#30D158]"
                  }`}
                />
              </form>

              {/* Filter tabs */}
              <div
                className={`grid grid-cols-5 gap-1 p-1 rounded-xl border shrink-0 items-center ${
                  isNothing
                    ? "bg-[var(--surface-card)] border-[#262626]"
                    : "bg-[var(--surface-raised)] border-white/10"
                }`}
              >
                {filterTabs.map((tab) => {
                  const isActive = filter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic("light");
                        setFilter(tab.id);
                      }}
                      className={`px-2 py-2 min-h-[44px] rounded-md text-[11px] font-semibold transition-colors duration-150 truncate text-center cursor-pointer flex items-center justify-center ${
                        isActive
                          ? isNothing
                            ? "bg-[#D71921] text-white font-bold"
                            : "bg-[#30D158] text-black shadow-sm font-bold"
                          : "text-[var(--text-muted)] hover:text-white"
                      }`}
                    >
                      <span className="tab-label-reserve" data-text={tab.label}>
                        <span>{tab.label}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Grid content */}
            <div className="p-4 md:p-6 pt-0 flex-1 overflow-y-auto min-h-0 custom-scrollbar overscroll-contain">
              {filteredAchievements.length === 0 ? (
                <div className="py-12 text-center text-[var(--text-muted)]">
                  <Trophy className="w-12 h-12 mx-auto mb-4 opacity-50" />
                  <p className="text-base font-medium">
                    {tr("no_achievements_found", "No achievements found matching your filter.")}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                  {filteredAchievements.map((ach) => {
                    const rawProg = ach.progress(workoutLogs, unit);
                    const progressPercent = Math.min(100, Math.floor(rawProg * 100));
                    const isUnlocked = rawProg >= 1;
                    const levelKey = ach.level || "bronze";
                    const style = levelStyles[levelKey] || levelStyles.bronze;
                    const IconComponent = ach.icon;

                    return (
                      <div
                        key={ach.id}
                        className={`relative flex flex-col justify-between gap-4 p-4 rounded-xl border transition-colors duration-150 ${
                          isUnlocked
                            ? isNothing
                              ? "bg-[var(--surface-raised)] border-[#D71921]/50"
                              : "bg-[var(--surface-raised)] border-[#30D158]/30 shadow-sm"
                            : isNothing
                              ? "bg-[var(--surface-card)] border-[#262626]"
                              : "bg-[var(--surface-card)] border-white/6"
                        }`}
                      >
                        {/* Top Row: Icon & Status / Level Badge */}
                        <div className="flex items-start justify-between gap-2">
                          <div
                            className={`p-2 rounded-lg border ${
                              isUnlocked
                                ? `${style.bg} ${style.border} ${style.text}`
                                : "bg-white/5 border-white/10 text-[var(--text-muted)]"
                            }`}
                          >
                            <IconComponent className="w-5 h-5" />
                          </div>

                          <div className="flex items-center gap-2">
                            <span
                              className={`text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${style.badge}`}
                            >
                              {levelKey}
                            </span>
                            {isUnlocked && (
                              <CheckCircle className="w-4 h-4 shrink-0 text-[var(--accent-text)]" />
                            )}
                          </div>
                        </div>

                        {/* Middle: Title & Description */}
                        <div className="flex-1">
                          <h4
                            className={`text-base font-bold leading-tight mb-1 card-title-clamp ${
                              isUnlocked ? "text-[var(--text-primary)]" : "text-[var(--text-muted)]"
                            }`}
                          >
                            {tr(ach.title, ach.title)}
                          </h4>
                          <p className="text-[13px] text-[var(--text-muted)] leading-relaxed text-pretty">
                            {tr(ach.description, ach.description)}
                          </p>
                        </div>

                        {/* Bottom: Progress Bar (if locked) or Unlocked Label */}
                        <div className="mt-auto pt-2">
                          {isUnlocked ? (
                            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[var(--accent-text)]">
                              <span>{tr("unlocked_caps", "UNLOCKED")}</span>
                              <span className="font-sans tabular-nums font-bold">100%</span>
                            </div>
                          ) : (
                            <div>
                              <div className="flex justify-between items-center text-[11px] text-[var(--text-muted)] mb-1 font-sans tabular-nums">
                                <span>{tr("progress", "Progress")}</span>
                                <span>{progressPercent}%</span>
                              </div>
                              <div className="w-full bg-white/5 h-2 rounded-full overflow-hidden">
                                <div
                                  className={`w-full h-full rounded-full origin-left ${
                                    isNothing ? "bg-[#D71921]" : "bg-[#30D158]"
                                  } ${reduce ? "" : "transition-transform duration-300 ease-out"}`}
                                  style={{ transform: `scaleX(${progressPercent / 100})` }}
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-4 md:p-6 pt-2 flex justify-end shrink-0">
              <button
                type="button"
                onPointerDown={hapticPress("light")}
                onClick={onClose}
                className={`w-full sm:w-auto px-6 py-2 min-h-[44px] font-bold rounded-full hover:brightness-105 active:scale-[0.97] duration-150 ease-out transition-[transform,filter,background-color] text-[13px] cursor-pointer shadow-sm flex items-center justify-center ${
                  isNothing ? "bg-[#D71921] text-white" : "bg-[#30D158] text-black"
                }`}
              >
                {tr("close", "Close")}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return typeof document !== 'undefined' ? createPortal(modalElement, document.body) : modalElement;
}
