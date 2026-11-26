import React, { useState, useEffect, useRef } from "react";
import { Dumbbell } from "lucide-react";
import type { ExerciseData } from "../../types/workout";
import { getExerciseMediaCandidates } from "../../lib/workoutUtils";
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
  imageClassName = "w-full h-full object-cover",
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
  const containerRef = useRef<HTMLDivElement>(null);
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
    setIsLoaded(false);
  }, [currentUrl]);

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

  // Auto-advance to next CDN mirror after 4.5 seconds if network hangs
  useEffect(() => {
    if (!isInView || !currentUrl || isLoaded || hasError) return;
    timerRef.current = setTimeout(() => {
      if (candidateIndex + 1 < candidates.length) {
        setIsLoaded(false);
        setCandidateIndex((prev) => prev + 1);
      } else {
        setHasError(true);
      }
    }, 4500);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [isInView, currentUrl, candidateIndex, candidates.length, isLoaded, hasError]);

  if (!currentUrl || hasError) {
    return <ExerciseMuscleVisual exercise={exercise} className={className} />;
  }

  return (
    <div ref={containerRef} className={`relative overflow-hidden flex items-center justify-center bg-black/40 ${className}`}>
      {!isLoaded && (
        <div className="absolute inset-0 flex items-center justify-center bg-white/[0.04] animate-pulse">
          <Dumbbell className="w-5 h-5 text-white/20" />
        </div>
      )}
      <img
        key={currentUrl}
        src={currentUrl}
        alt={alt || exercise.title}
        loading="lazy"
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
        className={`${imageClassName} transition-opacity duration-300 ${isLoaded ? "opacity-100" : "opacity-0"}`}
      />
    </div>
  );
};
