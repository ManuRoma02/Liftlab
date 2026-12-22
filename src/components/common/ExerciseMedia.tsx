import React, { useState, useEffect, useRef } from "react";
import { Dumbbell, RotateCcw } from "lucide-react";
import type { ExerciseData } from "../../types/workout";
import { getExerciseMediaCandidates } from "../../lib/workoutUtils";
import { useIsNothingTheme } from "../../lib/theme";
import { useLiftMotion } from "../../lib/useLiftMotion";
import { ExerciseMuscleVisual } from "./ExerciseMuscleVisual";

export interface ExerciseMediaProps {
  exercise: ExerciseData;
  className?: string;
  imageClassName?: string;
  preferGif?: boolean;
  alt?: string;
}

export const ExerciseMedia: React.FC<ExerciseMediaProps> = ({
  exercise,
  className = "w-full h-full",
  imageClassName = "w-full h-full object-contain object-center",
  preferGif = false,
  alt,
}) => {
  // If preferGif is true, we want gifUrl first, but we still prepare static image candidates for instant poster
  const primarySource = preferGif
    ? exercise.gifUrl || exercise.image
    : exercise.image || exercise.gifUrl;
  const fallbackSource = preferGif ? exercise.image : exercise.gifUrl;

  const candidates = React.useMemo(() => {
    const list: string[] = [];
    if (primarySource) list.push(...getExerciseMediaCandidates(primarySource));
    if (fallbackSource && fallbackSource !== primarySource) {
      list.push(...getExerciseMediaCandidates(fallbackSource));
    }
    return list;
  }, [primarySource, fallbackSource]);

  const [candidateIndex, setCandidateIndex] = useState(0);
  const [hasError, setHasError] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [isInView, setIsInView] = useState(false);
  const isNothing = useIsNothingTheme();
  const { reduce } = useLiftMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const expectedUrlRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    setCandidateIndex(0);
    setHasError(false);
    setIsLoaded(false);
  }, [exercise.id, primarySource]);

  const currentUrl = candidates[candidateIndex];
  expectedUrlRef.current = currentUrl;

  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.getAttribute("src") === currentUrl) {
      if (img.naturalWidth > 0) {
        if (timerRef.current) clearTimeout(timerRef.current);
        setIsLoaded(true);
        return;
      }
      if (candidateIndex + 1 < candidates.length) {
        setIsLoaded(false);
        setCandidateIndex((prev) => prev + 1);
      } else {
        setHasError(true);
      }
      return;
    }
    setIsLoaded(false);
  }, [currentUrl, candidateIndex, candidates.length]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      setIsInView(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      setIsInView(entry.isIntersecting);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [currentUrl, hasError]);

  // Auto-advance to next CDN mirror after 8 seconds if network hangs
  useEffect(() => {
    if (!isInView || !currentUrl || isLoaded || hasError) return;
    timerRef.current = setTimeout(() => {
      if (candidateIndex + 1 < candidates.length) {
        setIsLoaded(false);
        setCandidateIndex((prev) => prev + 1);
      } else {
        setHasError(true);
      }
    }, 8000);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [isInView, currentUrl, candidateIndex, candidates.length, isLoaded, hasError]);

  if (!currentUrl) {
    return <ExerciseMuscleVisual exercise={exercise} className={className} />;
  }

  if (hasError) {
    return (
      <div className={`relative overflow-hidden bg-gradient-to-br from-[var(--surface-raised)] via-[var(--surface-card)] to-[var(--surface-raised)] ${className}`}>
        <ExerciseMuscleVisual exercise={exercise} className="w-full h-full" />
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setHasError(false);
            setIsLoaded(false);
            setCandidateIndex(0);
          }}
          aria-label="Retry loading exercise media"
          title="Riprova"
          className={`hit-slop-44 absolute bottom-1.5 right-1.5 w-6 h-6 rounded-full flex items-center justify-center border backdrop-blur-sm transition-colors duration-150 ease-out cursor-pointer ${
            isNothing
              ? "bg-[#161616]/90 border-[#333333] text-[#E8E8E8] hover:bg-[#222222]"
              : "bg-[var(--surface-modal)]/85 border-white/15 text-[var(--text-primary)] hover:bg-[var(--surface-modal)]"
          }`}
        >
          <RotateCcw className="w-3 h-3" />
        </button>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`relative aspect-square overflow-hidden flex items-center justify-center ${isLoaded ? "bg-white" : "bg-[var(--surface-raised)]"} ${className}`}
    >
      {!isLoaded && (
        <div
          className="absolute inset-0 flex items-center justify-center bg-[var(--surface-raised)] skeleton-shimmer"
        >
          <Dumbbell className="w-5 h-5 text-[var(--text-muted)]" />
        </div>
      )}
      <img
        ref={imgRef}
        key={currentUrl}
        src={currentUrl}
        alt={alt || exercise.title}
        loading="lazy"
        decoding="async"
        onLoad={(event) => {
          if (event.currentTarget.getAttribute("src") !== expectedUrlRef.current) return;
          if (timerRef.current) clearTimeout(timerRef.current);
          setIsLoaded(true);
        }}
        onError={() => {
          if (timerRef.current) clearTimeout(timerRef.current);
          if (candidateIndex + 1 < candidates.length) {
            setIsLoaded(false);
            setCandidateIndex((prev) => prev + 1);
          } else {
            setHasError(true);
          }
        }}
        className={`${imageClassName} ${reduce ? "" : "transition-opacity duration-200 ease-out"} ${isLoaded ? "opacity-100" : "opacity-0"}`}
      />
    </div>
  );
};
