import React, { useState } from "react";
import {
  ChevronLeft,
  Youtube,
  Plus,
  Check,
  Zap,
  Trophy,
  ClipboardList,
  Dumbbell,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { ExerciseMuscleVisual } from "./ExerciseMuscleVisual";
import { ExerciseMedia } from "./ExerciseMedia";
import { AccordionItem } from "./AccordionItem";
import { ConfirmModal } from "./ConfirmModal";
import {
  isTimedExercise,
  getExerciseMediaCandidates,
  calculateOneRepMax,
  parseGymNumber,
  type OneRepMaxFormula,
} from "../../lib/workoutUtils";
import type { ExerciseData } from "../../types/workout";
import { triggerHaptic } from "../../lib/haptics";
import { useIsNothingTheme } from "../../lib/theme";
import { useLiftMotion } from "../../lib/useLiftMotion";
import { rubberBandOffset } from "../../lib/motion";
import { loadExerciseInstructions } from "../../data/exerciseCatalogCodec";

export function ExerciseDetails({
  ex,
  unit,
  onBack,
  t,
  language = "it",
  exercises = [],
  workoutLogs = [],
  oneRepMaxFormula = "epley",
  onSelectVariation,
  onAddExercise,
  onDeleteCustomExercise,
}: {
  ex: ExerciseData;
  unit: string;
  onBack: () => void;
  t: (key: string) => string;
  language?: string;
  exercises?: ExerciseData[];
  workoutLogs?: any[];
  oneRepMaxFormula?: OneRepMaxFormula;
  onSelectVariation?: (ex: ExerciseData) => void;
  onAddExercise?: (ex: ExerciseData) => void;
  onDeleteCustomExercise?: (id: string) => void;
}) {
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  // Compute live Personal Records from workoutLogs so Library -> Exercise Details is always accurate
  const computedPRs = React.useMemo(() => {
    let bestWeight = Number(ex.prWeight || 0);
    let bestReps = Number(ex.prReps || 0);
    let bestRepsWeight = ex.prRepsWeight ? Number(ex.prRepsWeight) : 0;
    let bestOneRepMax = Number(ex.oneRepMax || 0);

    const targetId = ex.id ? String(ex.id) : "";
    const targetTitle = String(ex.title || "").trim().toLowerCase();
    const targetTranslatedTitle = String(t(ex.title) || "").trim().toLowerCase();

    for (const log of workoutLogs || []) {
      for (const loggedEx of log?.exercises || []) {
        const loggedId = loggedEx?.id ? String(loggedEx.id) : "";
        const loggedTitle = String(loggedEx?.title || "").trim().toLowerCase();
        const isMatch =
          (targetId && loggedId && loggedId === targetId) ||
          (targetTitle && loggedTitle === targetTitle) ||
          (targetTranslatedTitle && loggedTitle === targetTranslatedTitle);
        if (!isMatch) continue;

        for (const set of loggedEx?.sets || []) {
          if (!set?.completed) continue;
          const r = parseGymNumber(set.reps) ?? 0;
          const w = parseGymNumber(set.weight) ?? 0;
          if (r <= 0) continue;

          if (w > bestWeight) bestWeight = w;
          if (r > bestReps || (r === bestReps && w > bestRepsWeight)) {
            bestReps = r;
            bestRepsWeight = w;
          }
          if (w > 0) {
            const e1rm = calculateOneRepMax(w, r, oneRepMaxFormula);
            if (e1rm > bestOneRepMax) bestOneRepMax = e1rm;
          }
        }
      }
    }

    return {
      oneRepMax: Math.round(bestOneRepMax),
      prWeight: bestWeight,
      prReps: bestReps,
      prRepsWeight: bestRepsWeight > 0 ? bestRepsWeight : undefined,
    };
  }, [ex, workoutLogs, oneRepMaxFormula, t]);
  // Static poster candidates (JPG loads instantly, ~20KB)
  const posterCandidates = React.useMemo(() => {
    return ex.image ? getExerciseMediaCandidates(ex.image) : [];
  }, [ex.image]);

  // Animated demo candidates (GIF)
  const gifCandidates = React.useMemo(() => {
    return ex.gifUrl ? getExerciseMediaCandidates(ex.gifUrl) : [];
  }, [ex.gifUrl]);

  const [posterIndex, setPosterIndex] = useState(0);
  const [posterLoaded, setPosterLoaded] = useState(false);
  const [posterFailed, setPosterFailed] = useState(false);

  const [gifIndex, setGifIndex] = useState(0);
  const [gifLoaded, setGifLoaded] = useState(false);
  const [gifFailed, setGifFailed] = useState(false);
  const gifTimerRef = React.useRef<any>(null);

  const isNothing = useIsNothingTheme();
  const { reduce } = useLiftMotion();
  const [visualMode, setVisualMode] = useState<"demo" | "anatomy">("demo");
  const carouselRef = React.useRef<HTMLDivElement>(null);
  const touchStartXRef = React.useRef<number | null>(null);
  const [rubberX, setRubberX] = useState(0);
  const [isDraggingCarousel, setIsDraggingCarousel] = useState(false);

  const inlineInstructions = React.useMemo(() => {
    if (language === "en" && ex.instructionsByLang?.en?.length) {
      return ex.instructionsByLang.en;
    }
    if (ex.instructions && ex.instructions.length > 0) {
      return ex.instructions;
    }
    return null;
  }, [ex.instructions, ex.instructionsByLang, language]);

  const [lazyInstructions, setLazyInstructions] = useState<string[] | null>(null);

  React.useEffect(() => {
    setPosterIndex(0);
    setPosterLoaded(false);
    setPosterFailed(false);
    setGifIndex(0);
    setGifLoaded(false);
    setGifFailed(false);
  }, [ex.id, ex.gifUrl, ex.image]);

  React.useEffect(() => {
    let cancelled = false;
    if (inlineInstructions) {
      setLazyInstructions(null);
      return;
    }
    loadExerciseInstructions(ex.id, language)
      .then((steps) => {
        if (!cancelled) setLazyInstructions(steps);
      })
      .catch(() => {
        if (!cancelled) setLazyInstructions(null);
      });
    return () => {
      cancelled = true;
    };
  }, [ex.id, language, inlineInstructions]);

  const currentPosterUrl = posterCandidates[posterIndex] || null;
  const currentGifUrl = gifCandidates[gifIndex] || null;
  const posterUrlRef = React.useRef<string | null>(currentPosterUrl);
  const gifUrlRef = React.useRef<string | null>(currentGifUrl);
  const posterImgRef = React.useRef<HTMLImageElement>(null);
  const gifImgRef = React.useRef<HTMLImageElement>(null);
  posterUrlRef.current = currentPosterUrl;
  gifUrlRef.current = currentGifUrl;

  React.useEffect(() => {
    const img = posterImgRef.current;
    if (img && img.complete && img.getAttribute("src") === currentPosterUrl && img.naturalWidth > 0) {
      setPosterLoaded(true);
      return;
    }
    setPosterLoaded(false);
  }, [currentPosterUrl]);

  React.useEffect(() => {
    const img = gifImgRef.current;
    if (img && img.complete && img.getAttribute("src") === currentGifUrl) {
      if (img.naturalWidth > 0) {
        if (gifTimerRef.current) clearTimeout(gifTimerRef.current);
        setGifLoaded(true);
        return;
      }
    }
    setGifLoaded(false);
  }, [currentGifUrl]);

  // Auto-advance GIF candidate mirror after 5.5s if network stalls
  React.useEffect(() => {
    if (!currentGifUrl || gifLoaded || gifFailed) return;
    gifTimerRef.current = setTimeout(() => {
      if (gifIndex + 1 < gifCandidates.length) {
        setGifLoaded(false);
        setGifIndex((prev) => prev + 1);
      } else {
        setGifFailed(true);
      }
    }, 5500);

    return () => {
      if (gifTimerRef.current) clearTimeout(gifTimerRef.current);
    };
  }, [currentGifUrl, gifIndex, gifCandidates.length, gifLoaded, gifFailed]);

  const variations = exercises
    .filter(
      (e) =>
        e.id !== ex.id &&
        (e.category === ex.category ||
          e.muscleFocus?.some((m) => ex.muscleFocus?.includes(m))),
    )
    .slice(0, 4);

  const tapFeedbackClass = isNothing
    ? "active:opacity-75 transition-[opacity,background-color,border-color,color] duration-150 ease-out"
    : "active:scale-[0.97] transition-[transform,background-color,border-color,color,filter] duration-150 ease-out";

  return (
    <div className="app-shell bg-[var(--surface-bg)] text-[var(--text-primary)] min-h-[100dvh] pb-24 flex flex-col font-sans antialiased">
      {/* Top Navigation Bar with Safe Area Inset */}
      <header
        style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
        className={`console-topbar sticky top-0 w-full z-40 flex items-center justify-between px-4 min-h-[calc(3.5rem+env(safe-area-inset-top,0px))] ${
          isNothing
            ? "bg-black border-b border-[#262626]"
            : "bg-[var(--surface-bg)]/92 backdrop-blur-md border-b border-white/[0.06]"
        }`}
      >
        <button
          type="button"
          onClick={() => {
            triggerHaptic("light");
            onBack();
          }}
          className="min-w-[44px] min-h-[44px] px-2 flex items-center gap-1 font-medium text-base hover:opacity-80 active:opacity-60 transition-opacity cursor-pointer shrink-0 text-[var(--accent-text)]"
        >
          <ChevronLeft className="w-5 h-5 -ml-1" />
          <span>{t("cancel") || "Back"}</span>
        </button>

        <h1 className="font-bold text-base text-[var(--text-primary)] truncate max-w-[200px] sm:max-w-md text-center px-2">
          {t(ex.title)}
        </h1>

        <div className="flex items-center gap-2 shrink-0">
          {onAddExercise && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic("medium");
                onAddExercise(ex);
              }}
              className={`min-h-[44px] font-bold text-xs px-4 py-2 rounded-full flex items-center gap-1 shadow-sm cursor-pointer ${tapFeedbackClass} ${
                isNothing
                  ? "bg-[#D71921] text-white"
                  : "bg-[#30D158] text-[#041008] font-extrabold hover:brightness-105"
              }`}
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          )}
          {onDeleteCustomExercise && ex.id?.startsWith("e_custom_") && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic("warning");
                setConfirmDeleteOpen(true);
              }}
              className={`min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center cursor-pointer ${tapFeedbackClass} bg-[#FF453A]/12 hover:bg-[#FF453A]/20 border border-[#FF453A]/25 text-[#FF6961]`}
              title={t("delete_custom_exercise") || "Delete Exercise"}
              aria-label={t("delete_custom_exercise") || "Delete Exercise"}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              window.open(
                `https://www.youtube.com/results?search_query=${encodeURIComponent(t(ex.title) + " exercise tutorial")}`,
                "_blank",
                "noopener,noreferrer",
              );
            }}
            className={`min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center cursor-pointer ${tapFeedbackClass} ${
              isNothing
                ? "bg-[#161616] border border-[#333333] text-[#E8E8E8] hover:border-[#666666]"
                : "bg-[var(--surface-raised)] hover:bg-white/[0.10] border border-white/[0.06] text-white"
            }`}
            title="Watch tutorial on YouTube"
            aria-label="Watch tutorial on YouTube"
          >
            <Youtube className="w-4 h-4 text-[var(--accent-text)]" />
          </button>
        </div>
      </header>

      <main className="max-w-[1280px] mx-auto px-4 py-6 w-full flex flex-col gap-6">
        {/* Muscle Group Chips */}
        <section
          ref={carouselRef}
          onTouchStart={(e) => {
            if (reduce) return;
            touchStartXRef.current = e.touches[0]?.clientX ?? null;
            setIsDraggingCarousel(true);
          }}
          onTouchMove={(e) => {
            if (reduce || touchStartXRef.current === null || !carouselRef.current) return;
            const el = carouselRef.current;
            const currentX = e.touches[0]?.clientX ?? touchStartXRef.current;
            const dx = currentX - touchStartXRef.current;
            const atLeft = el.scrollLeft <= 1 && dx > 0;
            const atRight = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1 && dx < 0;
            if (atLeft) {
              setRubberX(rubberBandOffset(dx));
            } else if (atRight) {
              setRubberX(-rubberBandOffset(-dx));
            } else if (rubberX !== 0) {
              setRubberX(0);
            }
          }}
          onTouchEnd={() => {
            touchStartXRef.current = null;
            setIsDraggingCarousel(false);
            if (rubberX !== 0) setRubberX(0);
          }}
          onTouchCancel={() => {
            touchStartXRef.current = null;
            setIsDraggingCarousel(false);
            if (rubberX !== 0) setRubberX(0);
          }}
          className="overflow-x-auto snap-x snap-mandatory whitespace-nowrap pb-1 scrollbar-hide"
        >
          <div
            className="flex gap-2"
            style={{
              transform: rubberX !== 0 ? `translate3d(${rubberX}px, 0, 0)` : undefined,
              transition:
                isDraggingCarousel || reduce
                  ? "none"
                  : "transform 250ms cubic-bezier(0.32, 0.72, 0, 1)",
            }}
          >
            {ex.muscleFocus ? (
              ex.muscleFocus.map((m, i) => (
                <div
                  key={m}
                  className={`snap-start shrink-0 flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold border transition-colors ${
                    i === 0
                      ? isNothing
                        ? "bg-[#D71921]/15 text-[var(--accent-text)] border-[#D71921]/35"
                        : "bg-[#30D158]/14 text-[#30D158] border-[#30D158]/20"
                      : isNothing
                        ? "bg-[#111111] text-[#999999] border-[#262626]"
                        : "bg-[var(--surface-card)] text-[var(--text-muted)] border-white/[0.05]"
                  }`}
                >
                  {i === 0 && <Check className="w-3.5 h-3.5" />}
                  <span>
                    {m} {i === 0 ? "(Primary)" : "(Secondary)"}
                  </span>
                </div>
              ))
            ) : (
              <div
                className={`snap-start shrink-0 flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold border text-[var(--accent-text)] ${
                  isNothing
                    ? "bg-[#D71921]/15 border-[#D71921]/35"
                    : "bg-[#30D158]/14 border-[#30D158]/20"
                }`}
              >
                <Check className="w-3.5 h-3.5" />
                <span>
                  {t((ex.category || "").toLowerCase())} (Primary)
                </span>
              </div>
            )}
          </div>
        </section>

        {/* Bento Layout for Details */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {/* Visual Card (Animated Demo / Muscle Anatomy Toggle) */}
          <div
            className={`md:col-span-1 overflow-hidden flex flex-col min-h-[260px] relative ${
              isNothing
                ? "nothing-card rounded-2xl"
                : "bg-[#0e141b] border border-white/[0.06] rounded-3xl"
            }`}
          >
            <div
              className={`flex items-center justify-between gap-2 p-4 border-b ${
                isNothing
                  ? "border-[#262626] bg-[#161616]"
                  : "border-white/[0.06] bg-[var(--surface-raised)]/40"
              }`}
            >
              <div
                className={`flex p-1 border text-xs font-semibold ${
                  isNothing
                    ? "bg-[#080808] rounded-lg border-[#262626]"
                    : "bg-[var(--surface-bg)]/80 rounded-full border-white/[0.06]"
                }`}
              >
                <button
                  type="button"
                  aria-pressed={visualMode === "demo"}
                  onClick={() => {
                    triggerHaptic("light");
                    setVisualMode("demo");
                  }}
                  className={`min-h-[44px] px-4 py-2 text-[13px] font-bold cursor-pointer ${tapFeedbackClass} ${
                    isNothing ? "rounded" : "rounded-full"
                  } ${
                    visualMode === "demo"
                      ? isNothing
                        ? "bg-[#D71921] text-white"
                        : "bg-[#30D158] text-[#041008] font-extrabold"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  Demo
                </button>
                <button
                  type="button"
                  aria-pressed={visualMode === "anatomy"}
                  onClick={() => {
                    triggerHaptic("light");
                    setVisualMode("anatomy");
                  }}
                  className={`min-h-[44px] px-4 py-2 text-[13px] font-bold cursor-pointer ${tapFeedbackClass} ${
                    isNothing ? "rounded" : "rounded-full"
                  } ${
                    visualMode === "anatomy"
                      ? isNothing
                        ? "bg-[#D71921] text-white"
                        : "bg-[#30D158] text-[#041008] font-extrabold"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  Anatomy
                </button>
              </div>
              {ex.equipment && (
                <span
                  className={`text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] px-2 py-1 rounded-full border truncate ${
                    isNothing ? "bg-[#111111] border-[#262626]" : "bg-white/[0.05] border-white/[0.06]"
                  }`}
                >
                  {ex.equipment}
                </span>
              )}
            </div>

            <div className="flex-1 flex items-center justify-center p-4 relative bg-[var(--surface-raised)]">
              {visualMode === "demo" && (currentPosterUrl || currentGifUrl) && (!gifFailed || posterLoaded) ? (
                <div className={`relative w-full aspect-square max-h-[340px] flex items-center justify-center overflow-hidden rounded-2xl ${posterLoaded || gifLoaded ? "bg-white" : "bg-[var(--surface-raised)]"}`}>
                  {/* Dumbbell placeholder until poster or GIF arrives */}
                  {!posterLoaded && !gifLoaded && (
                    <div
                      className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-xl bg-[var(--surface-raised)] skeleton-shimmer"
                    >
                      <Dumbbell className="w-8 h-8 text-[var(--accent-text)] opacity-60" />
                      <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                        {t("loading_demo") || "Caricamento..."}
                      </span>
                    </div>
                  )}

                  {/* 1. Static Poster Image (loads in <100ms) */}
                  {currentPosterUrl && (
                    <img
                      ref={posterImgRef}
                      key={currentPosterUrl}
                      src={currentPosterUrl}
                      alt={ex.title}
                      loading="eager"
                      onLoad={(event) => {
                        if (event.currentTarget.getAttribute("src") !== posterUrlRef.current) return;
                        setPosterLoaded(true);
                      }}
                      onError={() => {
                        if (posterIndex + 1 < posterCandidates.length) {
                          setPosterLoaded(false);
                          setPosterIndex((prev) => prev + 1);
                        } else {
                          setPosterFailed(true);
                        }
                      }}
                      className={`absolute inset-0 w-full h-full object-contain object-center ${
                        reduce ? "" : "transition-opacity duration-200 ease-out"
                      } ${
                        gifLoaded ? "opacity-0 pointer-events-none" : (posterLoaded ? "opacity-100" : "opacity-0")
                      }`}
                    />
                  )}

                  {/* 2. Looping Animated GIF (fades in as soon as ready) */}
                  {currentGifUrl && !gifFailed && (
                    <img
                      ref={gifImgRef}
                      key={currentGifUrl}
                      src={currentGifUrl}
                      alt={ex.title}
                      loading="eager"
                      onLoad={(event) => {
                        if (event.currentTarget.getAttribute("src") !== gifUrlRef.current) return;
                        if (gifTimerRef.current) clearTimeout(gifTimerRef.current);
                        setGifLoaded(true);
                      }}
                      onError={() => {
                        if (gifTimerRef.current) clearTimeout(gifTimerRef.current);
                        if (gifIndex + 1 < gifCandidates.length) {
                          setGifLoaded(false);
                          setGifIndex((prev) => prev + 1);
                        } else {
                          setGifFailed(true);
                        }
                      }}
                      className={`absolute inset-0 w-full h-full object-contain object-center ${
                        reduce ? "" : "transition-opacity duration-200 ease-out"
                      } ${
                        gifLoaded ? "opacity-100" : "opacity-0 pointer-events-none"
                      }`}
                    />
                  )}

                  {/* Subtle GIF loading pill */}
                  {!gifLoaded && !gifFailed && currentGifUrl && (
                    <div
                      className={`absolute bottom-2 right-2 px-2 py-0.5 rounded-full text-[11px] tabular-nums text-[var(--text-muted)] border flex items-center gap-1 ${
                        isNothing
                          ? "bg-[#111111] border-[#262626]"
                          : "bg-[var(--surface-modal)]/90 backdrop-blur-md border-white/[0.08]"
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isNothing ? "bg-[#D71921]" : "bg-[#30D158]"
                        }`}
                      />
                      <span>GIF</span>
                    </div>
                  )}

                  {/* Retry poster/GIF if all CDN mirrors failed */}
                  {visualMode === "demo" && posterFailed && !posterLoaded && !gifLoaded && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-xl bg-[var(--surface-raised)]">
                      <Dumbbell className="w-8 h-8 text-[var(--text-muted)] opacity-60" />
                      <button
                        type="button"
                        onClick={() => {
                          setPosterFailed(false);
                          setPosterLoaded(false);
                          setPosterIndex(0);
                          setGifFailed(false);
                          setGifLoaded(false);
                          setGifIndex(0);
                        }}
                        className={`min-h-[44px] px-4 py-2 rounded-full text-[13px] font-semibold border flex items-center gap-2 cursor-pointer transition-colors duration-150 ease-out ${
                          isNothing
                            ? "bg-[#161616] hover:bg-[#222222] border-[#333333] text-[#E8E8E8]"
                            : "bg-[var(--surface-modal)] hover:bg-white/[0.10] border-white/[0.08] text-[var(--text-primary)]"
                        }`}
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{t("retry") || "Riprova"}</span>
                      </button>
                    </div>
                  )}

                  {/* Retry GIF if all CDN mirrors failed */}
                  {gifFailed && currentPosterUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setGifFailed(false);
                        setGifIndex(0);
                      }}
                      className={`hit-slop-44 absolute bottom-2 right-2 px-2 py-1 rounded-full text-[11px] tabular-nums text-[var(--text-primary)] border flex items-center gap-1 cursor-pointer transition-colors ${
                        isNothing
                          ? "bg-[#161616] hover:bg-[#222222] border-[#333333]"
                          : "bg-[var(--surface-modal)] hover:bg-black border-white/[0.08]"
                      }`}
                      title="Ricarica GIF animata"
                    >
                      <RotateCcw className="w-2.5 h-2.5" />
                      <span>GIF</span>
                    </button>
                  )}
                </div>
              ) : visualMode === "demo" && (currentPosterUrl || currentGifUrl) && gifFailed && !posterLoaded ? (
                <div className="relative w-full aspect-square max-h-[340px] flex items-center justify-center overflow-hidden rounded-xl">
                  <ExerciseMuscleVisual exercise={ex} className="w-full max-h-[340px]" />
                  <button
                    type="button"
                    onClick={() => {
                      setPosterFailed(false);
                      setPosterLoaded(false);
                      setPosterIndex(0);
                      setGifFailed(false);
                      setGifLoaded(false);
                      setGifIndex(0);
                    }}
                    className={`min-h-[44px] absolute bottom-2 right-2 px-4 py-2 rounded-full text-[13px] font-semibold border flex items-center gap-2 cursor-pointer transition-colors duration-150 ease-out ${
                      isNothing
                        ? "bg-[#161616] hover:bg-[#222222] border-[#333333] text-[#E8E8E8]"
                        : "bg-[var(--surface-modal)] hover:bg-black border-white/[0.08] text-[var(--text-primary)]"
                    }`}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{t("retry") || "Riprova"}</span>
                  </button>
                </div>
              ) : (
                <ExerciseMuscleVisual exercise={ex} className="w-full max-h-[340px]" />
              )}
            </div>
          </div>

          {/* Technical Cues Card */}
          <AccordionItem
            title={t("technical_cues")}
            icon={<Zap className="w-5 h-5 text-[var(--accent-text)]" />}
            className="md:col-span-3"
            defaultOpen={true}
          >
            <ul className="space-y-4 mt-2">
              {(
                ex.cues || [
                  "Maintain controlled movement speed",
                  "Focus on mind-muscle connection",
                  "Ensure proper joint alignment",
                ]
              ).map((cue, i) => (
                <li key={i} className="flex items-start gap-4">
                  <span className="w-6 h-6 shrink-0 rounded-full bg-[var(--surface-raised)] border border-white/[0.06] text-[#30D158] font-semibold tabular-nums text-[11px] flex items-center justify-center">
                    {i + 1}
                  </span>
                  <p className="text-[var(--text-primary)] text-sm leading-relaxed">{cue}</p>
                </li>
              ))}
            </ul>
          </AccordionItem>

          {/* Personal Records Card */}
          <div
            className={`md:col-span-2 p-4 sm:p-6 flex flex-col justify-between ${
              isNothing
                ? "nothing-card rounded-2xl"
                : "bg-[#0e141b] border border-white/[0.06] rounded-3xl"
            }`}
          >
            <div>
              <div className="flex items-center gap-2 mb-4">
                <Trophy className={`w-5 h-5 ${isNothing ? "text-[#D4A843]" : "text-[#30D158]"}`} />
                <h3 className="font-bold text-xs text-[var(--text-primary)] uppercase tracking-wider">
                  {t("personal_records")}
                </h3>
              </div>
              <div className="grid grid-cols-3 gap-2 sm:gap-4">
                <div
                  className={`rounded-2xl p-4 border flex flex-col justify-center text-center ${
                    isNothing
                      ? "bg-[#161616] border-[#262626]"
                      : "bg-[var(--surface-raised)] border-white/[0.05]"
                  }`}
                >
                  <p className="text-[var(--text-muted)] font-bold text-[11px] uppercase tracking-wider mb-1">
                    <abbr title="One-Rep Max" className="no-underline">{t("est_1rm")}</abbr>
                  </p>
                  <p className="text-2xl font-black leading-none tabular-nums text-[var(--accent-text)]">
                    {computedPRs.oneRepMax || 0}
                    <span className="text-[11px] ml-1 font-normal text-[var(--text-muted)]">
                      {unit.toLowerCase()}
                    </span>
                  </p>
                </div>
                <div
                  className={`rounded-2xl p-4 border flex flex-col justify-center text-center ${
                    isNothing
                      ? "bg-[#161616] border-[#262626]"
                      : "bg-[var(--surface-raised)] border-white/[0.05]"
                  }`}
                >
                  <p className="text-[var(--text-muted)] font-bold text-[11px] uppercase tracking-wider mb-1">
                    {t("max_weight")}
                  </p>
                  <p className="text-2xl font-black text-[var(--text-primary)] leading-none tabular-nums">
                    {computedPRs.prWeight || 0}
                    <span className="text-[11px] ml-1 font-normal text-[var(--text-muted)]">
                      {unit.toLowerCase()}
                    </span>
                  </p>
                </div>
                <div
                  className={`rounded-2xl p-4 border flex flex-col justify-center text-center ${
                    isNothing
                      ? "bg-[#161616] border-[#262626]"
                      : "bg-[var(--surface-raised)] border-white/[0.05]"
                  }`}
                >
                  <p className="text-[var(--text-muted)] font-bold text-[11px] uppercase tracking-wider mb-1">
                    {t("best_set")}
                  </p>
                  <p className="text-2xl font-black text-[var(--text-primary)] leading-none tabular-nums">
                    {computedPRs.prReps || 0}
                    <span className="text-[11px] ml-1 font-normal text-[var(--text-muted)]">
                      {isTimedExercise(ex) ? "s" : t("reps_upper")}
                    </span>
                  </p>
                  {computedPRs.prRepsWeight && (
                    <p className="text-[var(--text-muted)] text-[11px] mt-1 tabular-nums">
                      @ {computedPRs.prRepsWeight} {unit.toLowerCase()}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Instructions Section */}
          <AccordionItem
            title={t("instructions")}
            icon={<ClipboardList className={`w-5 h-5 ${isNothing ? "text-[#E8E8E8]" : "text-[#30D158]"}`} />}
            className="md:col-span-4"
          >
            <div className="grid md:grid-cols-2 gap-x-8 gap-y-4 mt-4">
              {(
                inlineInstructions ??
                lazyInstructions ??
                [
                  "Setup the equipment to your height and comfort.",
                  "Ensure proper starting position with neutral spine.",
                  "Execute the concentric phase with explosive control.",
                  "Lower the weight slowly during the eccentric phase.",
                ]
              ).map((step, i) => (
                <div key={i} className="flex gap-4">
                  <div
                    className={`w-8 h-8 shrink-0 rounded-full flex items-center justify-center font-bold text-xs tabular-nums text-[#30D158] ${
                      isNothing
                        ? "bg-[#D71921]/14 border border-[#D71921]/35 font-space-mono"
                        : "bg-[#30D158]/14"
                    }`}
                  >
                    {i + 1}
                  </div>
                  <div>
                    <h4 className="font-bold text-[var(--text-primary)] mb-1 text-xs uppercase tracking-wider tabular-nums">
                      {t("step")} {i + 1}
                    </h4>
                    <p className="text-[var(--text-muted)] text-sm leading-relaxed">
                      {step}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </AccordionItem>
        </div>

        {/* Related Variations section */}
        {variations.length > 0 && (
          <section className="mt-2 mb-8">
            <h3 className="text-[var(--text-primary)] font-bold text-xs uppercase tracking-wider mb-4 flex items-center gap-2">
              <Dumbbell className="w-4 h-4 text-[var(--accent-text)]" />
              Related Variations
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {variations.map((variant) => (
                <button
                  key={variant.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic("light");
                    onSelectVariation?.(variant);
                  }}
                  className={`rounded-2xl p-4 flex flex-col items-center text-center gap-2 group cursor-pointer ${tapFeedbackClass} ${
                    isNothing
                      ? "bg-[#111111] border border-[#262626] hover:border-[#333333]"
                      : "bg-[var(--surface-card)] border border-white/[0.05] hover:border-white/[0.12]"
                  }`}
                >
                  <ExerciseMedia
                    exercise={variant}
                    className="w-14 h-14 rounded-lg"
                  />
                  <span className="text-xs font-bold text-[var(--text-primary)] line-clamp-2 transition-colors group-hover:text-[var(--accent-text)]">
                    {t(variant.title)}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}
      </main>
      {confirmDeleteOpen && onDeleteCustomExercise && (
        <ConfirmModal
          title={t("delete_custom_exercise") || "Elimina esercizio"}
          message={t("delete_custom_exercise_confirm") || "Eliminare questo esercizio personalizzato?"}
          confirmLabel={t("delete") || "Elimina"}
          cancelLabel={t("cancel") || "Annulla"}
          destructive
          onConfirm={() => {
            setConfirmDeleteOpen(false);
            onDeleteCustomExercise(ex.id);
          }}
          onCancel={() => setConfirmDeleteOpen(false)}
        />
      )}
    </div>
  );
}
