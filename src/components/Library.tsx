import React, { useCallback, useDeferredValue, useState, useEffect, useMemo, useRef } from "react";
import { Database, Plus, Search, ChevronDown, ChevronRight, X, Filter, Check } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { TabHero } from "./common/TabHero";
import { ExerciseMedia } from "./common/ExerciseMedia";
import { getExerciseSearchScore } from "../lib/searchUtils";
import type { ExerciseData } from "../types/workout";
import { triggerHaptic } from "../lib/haptics";
import { useLiftMotion } from "../lib/useLiftMotion";
import { useIsNothingTheme, NOTHING_TRANSITIONS } from "../lib/theme";
import {
  PRESS_TAP,
  CURTAIN_TRANSITION,
  getCurtainVariants,
  getCurtainDragElastic,
  shouldDismissCurtain,
} from "../lib/motion";
import { useModalDismiss } from "../lib/modalStack";

const INITIAL_VISIBLE_EXERCISES = 30;
const VISIBLE_EXERCISE_STEP = 30;

const FEATURED_EXERCISE_TITLES = [
  "Barbell Bench Press",
  "Barbell Full Squat",
  "Barbell Deadlift",
  "Dumbbell Incline Bench Press",
  "Barbell Bent Over Row",
  "Dumbbell Seated Shoulder Press",
  "Pull-up",
  "Barbell Romanian Deadlift",
  "Dumbbell Lunge",
  "Barbell Curl",
  "Cable Triceps Pushdown (v-bar)",
  "Weighted Front Plank",
];

const LibraryExerciseCard = React.memo(function LibraryExerciseCard({
  ex,
  titleLabel,
  onSelect,
  isNothing,
}: {
  ex: ExerciseData;
  titleLabel: string;
  onSelect: (ex: ExerciseData) => void;
  isNothing: boolean;
}) {
  return (
    <button
      type="button"
      onClick={() => {
        triggerHaptic("light");
        onSelect(ex);
      }}
      className={
        isNothing
          ? "w-full text-left nothing-card rounded-2xl overflow-hidden flex items-center p-3 gap-3 hover:border-[#333333] active:opacity-75 transition-[opacity,border-color] duration-150 ease-out group cursor-pointer [content-visibility:auto] [contain-intrinsic-size:auto_104px]"
          : "w-full text-left apple-glass-card rounded-3xl overflow-hidden flex items-center p-3 gap-3 hover:border-white/20 active:scale-[0.97] transition-[transform,border-color] duration-150 ease-out group cursor-pointer shadow-sm [content-visibility:auto] [contain-intrinsic-size:auto_104px]"
      }
    >
      <div className="flex-shrink-0 w-20 h-20 rounded-2xl overflow-hidden bg-white">
        <ExerciseMedia exercise={ex} className="w-full h-full" />
      </div>
      <div className="flex flex-col justify-center flex-grow min-w-0">
        <h3 className="text-base font-bold text-[var(--text-primary)] card-title-clamp tracking-tight">
          {titleLabel}
        </h3>
        <p className="text-[13px] text-[var(--text-muted)] mt-1 truncate">
          {ex.category} • {ex.type}
        </p>
        {ex.equipment && (
          <div className="flex items-center gap-1 mt-2">
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold border text-[var(--text-muted)] tracking-wider uppercase truncate ${
                isNothing ? "border-[#262626]" : "border-white/10"
              }`}
            >
              {ex.equipment}
            </span>
          </div>
        )}
      </div>
      <div className="pl-1 pr-2 flex items-center justify-center shrink-0">
        <ChevronRight className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--text-primary)] transition-colors" />
      </div>
    </button>
  );
});

export const Library = React.memo(function Library({
  t,
  unit,
  exercises,
  onAddExercise,
  onOpenDetail,
  onOpenSettings,
  isCatalogLoading = false,
  isOpen = true,
  isActive = true,
}: {
  t: any;
  unit: string;
  exercises: ExerciseData[];
  onAddExercise: () => void;
  onOpenDetail: (ex: ExerciseData) => void;
  onOpenSettings: () => void;
  isCatalogLoading?: boolean;
  isOpen?: boolean;
  isActive?: boolean;
}) {
  const isNothing = useIsNothingTheme();
  const { reduce, reducedFade } = useLiftMotion();
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [filter, setFilter] = useState("All");
  const [selectedMuscle, setSelectedMuscle] = useState("All");
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  useModalDismiss(isFilterOpen, () => setIsFilterOpen(false));
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_EXERCISES);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  // Auto-reset search query, selected category, and selected muscle filters whenever opened
  useEffect(() => {
    if (isOpen && isActive) {
      setSearch("");
      setFilter("All");
      setSelectedMuscle("All");
      setIsFilterOpen(false);
    }
  }, [isOpen, isActive]);

  const safeExercises = exercises || [];
  const isSearching = deferredSearch.trim().length > 0 || filter !== "All" || selectedMuscle !== "All";

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { All: safeExercises.length };
    for (const ex of safeExercises) {
      const cat = ex.category || "Other";
      counts[cat] = (counts[cat] || 0) + 1;
    }
    return counts;
  }, [safeExercises]);

  const availableCategories = useMemo(() => {
    const defaultOrder = [
      "All",
      "Chest",
      "Back",
      "Legs",
      "Shoulders",
      "Arms",
      "Core",
      "Cardio",
      "Functional",
    ];
    const extras = Object.keys(categoryCounts).filter(
      (cat) => !defaultOrder.includes(cat) && cat !== "All"
    );
    return [...defaultOrder, ...extras];
  }, [categoryCounts]);

  const filteredExercises = useMemo(() => {
    const query = deferredSearch.trim().toLowerCase();
    const hasQuery = query.length > 0;

    const results: { ex: ExerciseData; score: number }[] = [];

    for (let i = 0; i < safeExercises.length; i++) {
      const ex = safeExercises[i];

      if (filter !== "All" && ex.category !== filter) {
        continue;
      }

      if (selectedMuscle !== "All") {
        const matchesMuscle =
          ex.category === selectedMuscle ||
          (ex.muscleFocus && ex.muscleFocus.includes(selectedMuscle));
        if (!matchesMuscle) continue;
      }

      let score = 0;
      if (hasQuery) {
        score = getExerciseSearchScore(query, ex, t);
        if (score <= 0) continue;
      }

      results.push({ ex, score });
    }

    if (hasQuery) {
      results.sort(
        (a, b) =>
          b.score - a.score ||
          String(a.ex.title).localeCompare(String(b.ex.title))
      );
    }

    return results.map(({ ex }) => ex);
  }, [deferredSearch, filter, selectedMuscle, safeExercises, t]);

  const featuredExercises = useMemo(() => {
    const exercisesByTitle = new Map(
      safeExercises.map((exercise) => [(exercise.title || "").trim().toLowerCase(), exercise]),
    );
    return FEATURED_EXERCISE_TITLES
      .map((title) => exercisesByTitle.get(title.toLowerCase()))
      .filter((exercise): exercise is ExerciseData => Boolean(exercise));
  }, [safeExercises]);

  useEffect(() => {
    setVisibleCount(INITIAL_VISIBLE_EXERCISES);
  }, [deferredSearch, filter, selectedMuscle]);

  const displayedExercises = isSearching
    ? filteredExercises.slice(0, visibleCount)
    : featuredExercises;

  useEffect(() => {
    if (!isActive || !isSearching || visibleCount >= filteredExercises.length) return;
    const node = loadMoreRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => Math.min(prev + VISIBLE_EXERCISE_STEP, filteredExercises.length));
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [isActive, isSearching, visibleCount, filteredExercises.length]);

  useEffect(() => {
    if (!isActive) return;
    const handleBack = (event: Event) => {
      if (!isActive || event.defaultPrevented) return;
      if (search || filter !== "All" || selectedMuscle !== "All") {
        event.preventDefault();
        setSearch("");
        setFilter("All");
        setSelectedMuscle("All");
      }
    };
    window.addEventListener("liftlab:back", handleBack);
    return () => window.removeEventListener("liftlab:back", handleBack);
  }, [isActive, search, filter, selectedMuscle]);

  const handleSelectExercise = useCallback(
    (ex: ExerciseData) => {
      onOpenDetail(ex);
    },
    [onOpenDetail],
  );

  return (
    <main className="px-margin-mobile md:px-margin-desktop py-stack-lg flex flex-col w-full max-w-[1280px] mx-auto gap-stack-lg relative">
      <TabHero

        title={t("library")}
        subtitle={isCatalogLoading ? (t("loading_catalog") || "Caricamento catalogo...") : (t("exercises_stored_offline") || "{count} esercizi disponibili offline").replace("{count}", String(safeExercises.length))}
        icon={<Database className="w-7 h-7" />}
        onOpenSettings={onOpenSettings}
        metric={
          <span
            className={`hidden sm:inline-flex text-[13px] font-bold uppercase tracking-wider tabular-nums rounded-full px-4 py-2 border text-[var(--accent-text)] ${
              isNothing
                ? "bg-[#D71921]/14 border-[#D71921]/35 font-space-mono"
                : "bg-[var(--accent-primary)]/12 border-[var(--accent-primary)]/25"
            }`}
          >
            {isSearching ? (t("found_badge") || "{count} trovati").replace("{count}", String(filteredExercises.length)) : (t("featured_badge") || "In evidenza")}
          </span>
        }
        action={
          <div className="flex items-center justify-between w-full gap-2 relative">
            {/* Category Selectable Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("light");
                  setIsFilterOpen((prev) => !prev);
                }}
                className={`min-h-[44px] flex items-center gap-2 pl-3 pr-[9px] py-2 rounded-full text-[13px] font-bold border transition-[background-color,border-color,color,transform] duration-150 ease-out cursor-pointer ${
                  isNothing ? "active:opacity-75" : "active:scale-[0.97]"
                } ${
                  filter !== "All"
                    ? isNothing
                      ? "bg-[#D71921]/15 border-[#D71921]/40 text-[var(--accent-text)]"
                      : "bg-[var(--accent-primary)]/15 border-[var(--accent-primary)]/40 text-[var(--accent-text)]"
                    : isNothing
                      ? "bg-[#111111] hover:bg-[#161616] border-[#262626] text-[#E8E8E8]"
                      : "bg-[var(--surface-card)] hover:bg-[var(--surface-raised)] border-white/10 text-[var(--text-primary)]"
                }`}
                aria-haspopup="listbox"
                aria-expanded={isFilterOpen}
              >
                <Filter className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                <span>{filter === "All" ? (t("all") || "Tutti") : (t(filter.toLowerCase()) || filter)}</span>
                <span
                  className={`text-[11px] tabular-nums px-2 py-0.5 rounded-full text-[var(--text-muted)] ${
                    isNothing ? "bg-[#161616]" : "bg-white/10"
                  }`}
                >
                  {categoryCounts[filter] ?? safeExercises.length}
                </span>
                <ChevronDown className={`w-3.5 h-3.5 text-[var(--text-muted)] transition-transform duration-200 ease-out ${isFilterOpen ? "rotate-180" : ""}`} />
              </button>

              <AnimatePresence>
                {isFilterOpen && (
                  <>
                    <motion.div
                      key="library-filter-backdrop"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={reduce ? reducedFade : { duration: 0.18, ease: "easeOut" }}
                      className="fixed inset-0 z-40"
                      onClick={() => setIsFilterOpen(false)}
                    />
                    <div className="absolute left-0 top-full mt-2 w-56 sm:w-64 z-50 overflow-hidden rounded-2xl pointer-events-none">
                      <motion.div
                        key="library-filter-curtain"
                        role="listbox"
                        aria-label="Filter exercises by category"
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
                            setIsFilterOpen(false);
                          }
                        }}
                        className={`pointer-events-auto w-full rounded-2xl p-2 max-h-72 overflow-y-auto overscroll-contain custom-scrollbar flex flex-col gap-1 border ${
                          isNothing
                            ? "bg-[#161616] border-[#333333]"
                            : "bg-[var(--surface-modal)] border-white/16 shadow-[0_16px_48px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.12)]"
                        }`}
                      >
                        {availableCategories.map((cat) => {
                          const isSelected = filter.toLowerCase() === cat.toLowerCase();
                          const count = categoryCounts[cat];
                          return (
                            <button
                              key={cat}
                              role="option"
                              aria-selected={isSelected}
                              type="button"
                              onClick={() => {
                                triggerHaptic("light");
                                setFilter(cat);
                                setSelectedMuscle("All");
                                setIsFilterOpen(false);
                              }}
                              className={`w-full min-h-[44px] flex items-center justify-between px-4 py-2 rounded-xl text-[13px] font-semibold transition-colors text-left cursor-pointer ${
                                isSelected
                                  ? isNothing
                                    ? "bg-[#D71921] text-white font-bold"
                                    : "bg-[var(--accent-primary)] text-black font-extrabold"
                                  : "text-[var(--text-primary)] hover:bg-white/8"
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                {isSelected ? (
                                  <Check className="w-3.5 h-3.5 shrink-0 stroke-[3]" />
                                ) : (
                                  <span className="w-3.5 h-3.5 shrink-0" />
                                )}
                                <span className="truncate">{cat === "All" ? (t("all") || "Tutti") : (t(cat.toLowerCase()) || cat)}</span>
                              </div>
                              {count !== undefined && (
                                <span
                                  className={`ml-2 text-[11px] tabular-nums px-2 py-0.5 rounded-full shrink-0 ${
                                    isSelected
                                      ? isNothing
                                        ? "bg-black/25 text-white font-bold"
                                        : "bg-black/20 font-extrabold"
                                      : "bg-white/10 text-[var(--text-muted)]"
                                  }`}
                                >
                                  {count}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </motion.div>
                    </div>
                  </>
                )}
              </AnimatePresence>
            </div>

            <motion.button
              type="button"
              data-testid="library-add-exercise-btn"
              whileTap={reduce ? undefined : isNothing ? { opacity: 0.78 } : { scale: 0.97 }}
              transition={reduce ? reducedFade : isNothing ? NOTHING_TRANSITIONS.micro : PRESS_TAP.transition}
              onClick={() => {
                triggerHaptic("light");
                onAddExercise();
              }}
              className={`min-h-[44px] text-[13px] font-extrabold px-4 py-2 rounded-full hover:opacity-90 transition-opacity flex items-center justify-center gap-2 cursor-pointer ml-auto shrink-0 ${
                isNothing
                  ? "bg-[#D71921] text-white"
                  : "bg-[var(--accent-primary)] text-black"
              }`}
            >
              <Plus className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} />
              <span>{t("add_exercise")}</span>
            </motion.button>
          </div>
        }
      />

      {/* Search Bar */}
      <form
        className="relative w-full group"
        onSubmit={(e) => {
          e.preventDefault();
          (e.currentTarget.querySelector("input") as HTMLInputElement | null)?.blur();
        }}
      >
        <Search
          className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)] transition-colors group-focus-within:text-[var(--accent-text)]"
        />
        <input
          data-testid="library-search-input"
          enterKeyHint="search"
          className={`w-full min-h-[44px] rounded-2xl pl-12 pr-12 py-2 text-base text-[var(--text-primary)] focus:outline-none transition-colors placeholder:text-[var(--text-muted)] border ${
            isNothing
              ? "bg-[#111111] border-[#262626] focus:border-[#D71921]"
              : "bg-[var(--surface-card)] border-white/10 focus:border-[var(--accent-primary)]/50"
          }`}
          placeholder={t("search") || "Cerca esercizi..."}
          aria-label={t("search") || "Cerca esercizi"}
          type="text"
          autoComplete="off"
          value={search}
          onChange={(e) => {
            const val = e.target.value;
            setSearch(val);
            if (val === "") {
              setFilter("All");
              setSelectedMuscle("All");
            }
          }}
        />
        {search.length > 0 && (
          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              setSearch("");
              setFilter("All");
              setSelectedMuscle("All");
            }}
            className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            aria-label={t("clear_search") || "Azzera ricerca"}
          >
            <div className="w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center">
              <X className="w-3.5 h-3.5" />
            </div>
          </button>
        )}
      </form>

      {/* Header and Results Count */}
      <div className="w-full flex items-center justify-between px-1">
        <h3 className="text-[13px] font-bold text-[var(--text-muted)] uppercase tracking-[0.06em]">
          {isSearching ? t("all_exercises") : t("featured_exercises")}
          {isSearching && (
            <span className="ml-2 text-[13px] font-semibold tabular-nums text-[var(--accent-text)]">
              ({filteredExercises.length})
            </span>
          )}
        </h3>
        {(filter !== "All" || selectedMuscle !== "All" || search.length > 0) && (
          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              setFilter("All");
              setSelectedMuscle("All");
              setSearch("");
            }}
            className="min-h-[44px] px-2 inline-flex items-center text-[13px] hover:underline font-semibold cursor-pointer text-[var(--accent-text)]"
          >
            {t("clear_filters") || "Azzera filtri"}
          </button>
        )}
      </div>

      {/* Exercise Grid */}
      <div
        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
        aria-busy={search !== deferredSearch || isCatalogLoading}
      >
        {isCatalogLoading ? (
          Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={`skeleton-${idx}`}
              className={`w-full text-left overflow-hidden flex p-4 gap-4 border ${
                isNothing
                  ? "nothing-card rounded-2xl border-[#262626] bg-[#111111]"
                  : "apple-glass-card rounded-3xl border-white/8 bg-[var(--surface-card)] shadow-sm"
              }`}
            >
              <div
                className="w-24 h-24 rounded-xl shrink-0 skeleton-shimmer"
              />
              <div className="flex flex-col justify-center flex-grow min-w-0 gap-2">
                <div className="h-4 rounded-xl w-3/4 skeleton-shimmer" />
                <div className="h-3 rounded-xl w-1/2 skeleton-shimmer" />
                <div className="h-3 rounded-full w-16 mt-1 skeleton-shimmer" />
              </div>
            </div>
          ))
        ) : (
          displayedExercises.map((ex) => (
            <LibraryExerciseCard
              key={ex.id}
              ex={ex}
              titleLabel={t(ex.title)}
              onSelect={handleSelectExercise}
              isNothing={isNothing}
            />
          ))
        )}
        {isSearching && visibleCount < filteredExercises.length && (
          <div
            ref={loadMoreRef}
            className="col-span-full py-4 text-center text-[13px] tabular-nums text-[var(--text-muted)]"
            role="status"
          >
            {`Showing ${displayedExercises.length} of ${filteredExercises.length} matches`}
          </div>
        )}
        {!isCatalogLoading && filteredExercises.length === 0 && (
          <div
            data-testid="library-empty-state"
            className={`col-span-full flex flex-col items-center justify-center gap-4 py-12 px-6 text-center ${
              isNothing
                ? "nothing-card rounded-2xl"
                : "apple-glass-card rounded-3xl"
            }`}
          >
            <div
              className={`w-14 h-14 rounded-2xl border flex items-center justify-center text-[var(--accent-text)] ${
                isNothing
                  ? "bg-[#161616] border-[#262626]"
                  : "bg-[var(--surface-raised)] border-white/10"
              }`}
            >
              <Search className="w-7 h-7" strokeWidth={1.75} />
            </div>
            <div className="max-w-sm">
              <h3 className="text-base font-bold text-[var(--text-primary)] tracking-tight mb-1">
                {t("no_exercises_found") || "Nessun esercizio trovato"}
              </h3>
              <p className="text-[13px] text-[var(--text-muted)] leading-relaxed mb-6">
                {t("no_exercises_search_hint") || "Prova ad azzerare i filtri o crea un nuovo esercizio personalizzato."}
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                {isSearching && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      setSearch("");
                      setFilter("All");
                      setSelectedMuscle("All");
                    }}
                    className={`min-h-[44px] px-6 py-2 rounded-full text-[13px] font-semibold cursor-pointer border transition-[transform,background-color,opacity] duration-150 ease-out ${
                      isNothing
                        ? "bg-[#161616] hover:bg-[#222222] text-[#E8E8E8] border-[#333333] active:opacity-75"
                        : "bg-[var(--surface-raised)] hover:bg-white/15 text-[var(--text-primary)] border-white/10 active:scale-[0.97]"
                    }`}
                  >
                    {t("clear_filters") || "Azzera Filtri"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("medium");
                    onAddExercise();
                  }}
                  className={`min-h-[44px] px-6 py-2 rounded-full text-[13px] font-bold flex items-center justify-center gap-2 cursor-pointer transition-[transform,opacity] duration-150 ease-out ${
                    isNothing
                      ? "bg-[#D71921] text-white active:opacity-75"
                      : "bg-[var(--accent-primary)] text-black active:scale-[0.97]"
                  }`}
                >
                  <Plus className="w-4 h-4" strokeWidth={2.5} />
                  <span>{t("add_custom_exercise") || "Nuovo Esercizio"}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
});
