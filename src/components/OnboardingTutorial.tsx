import React, { useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { X, Scale, Target, Check, ChevronRight } from "lucide-react";
import { triggerHaptic } from "../lib/haptics";
import { parseGymNumber } from "../lib/workoutUtils";
import { LiftLabMark } from "./common/LiftLabBrand";
import { useIsNothingTheme } from "../lib/theme";
import { useLiftMotion } from "../lib/useLiftMotion";
import { useModalDismiss, useModalFocusTrap } from "../lib/modalStack";
import {
  ERROR_SHAKE_TRANSITION,
  ERROR_SHAKE_X,
  MODAL_SCALE_VARIANTS,
  MODAL_TRANSITION,
  STEPPER_SLIDE_VARIANTS,
  STEPPER_TRANSITION,
} from "../lib/motion";

interface OnboardingProps {
  onFinish: (setupData?: { unit?: "KG" | "LBS"; weight?: number; weeklyGoal?: number }) => void;
  language?: string;
  t?: (key: string) => string;
}

const ONBOARDING_I18N: Record<
  string,
  {
    skip: string;
    next: string;
    finish: string;
    step1Title: string;
    step1Subtitle: string;
    unitKgDesc: string;
    unitLbsDesc: string;
    step2Title: string;
    step2Subtitle: string;
    weightPlaceholder: string;
    step3Title: string;
    step3Subtitle: string;
    daysPerWeek: string;
  }
> = {
  it: {
    skip: "Salta",
    next: "Avanti",
    finish: "Inizia ad Allenarti",
    step1Title: "Benvenuto su LiftLab",
    step1Subtitle: "Configurazione rapida. Con quale unità di misura ti alleni?",
    unitKgDesc: "Chilogrammi (KG)",
    unitLbsDesc: "Libbre (LBS)",
    step2Title: "Peso Corporeo Iniziale",
    step2Subtitle: "Inserisci il tuo peso attuale per seguire i cambiamenti nel tempo (puoi anche saltarlo).",
    weightPlaceholder: "Es. 75.0",
    step3Title: "Obiettivo Settimanale",
    step3Subtitle: "Quanti giorni a settimana vuoi allenarti?",
    daysPerWeek: "giorni a settimana",
  },
  es: {
    skip: "Saltar",
    next: "Siguiente",
    finish: "Empezar a Entrenar",
    step1Title: "Bienvenido a LiftLab",
    step1Subtitle: "Configuración rápida. ¿Qué unidad de peso prefieres?",
    unitKgDesc: "Kilogramos (KG)",
    unitLbsDesc: "Libras (LBS)",
    step2Title: "Peso Corporal Inicial",
    step2Subtitle: "Introduce tu peso actual para seguir tus cambios en el tiempo (puedes omitirlo).",
    weightPlaceholder: "Ej. 75.0",
    step3Title: "Objetivo Semanal",
    step3Subtitle: "¿Cuántos días a la semana quieres entrenar?",
    daysPerWeek: "días por semana",
  },
  en: {
    skip: "Skip",
    next: "Next",
    finish: "Start Lifting",
    step1Title: "Welcome to LiftLab",
    step1Subtitle: "Quick setup. Which weight unit do you lift with?",
    unitKgDesc: "Kilograms (KG)",
    unitLbsDesc: "Pounds (LBS)",
    step2Title: "Starting Body Weight",
    step2Subtitle: "Enter your starting bodyweight if you want to track it (optional, skip if you prefer).",
    weightPlaceholder: "e.g. 165 or 75",
    step3Title: "Weekly Goal",
    step3Subtitle: "How many days a week do you plan to train?",
    daysPerWeek: "days per week",
  },
};

export function OnboardingTutorial({
  onFinish,
  language = "en",
}: OnboardingProps) {
  const isNothing = useIsNothingTheme();
  const { reduce, reducedFade } = useLiftMotion();
  const dialogRef = useRef<HTMLDivElement>(null);
  const [[step, direction], setStepState] = useState<[number, number]>([0, 1]);
  const [selectedUnit, setSelectedUnit] = useState<"KG" | "LBS">(
    language === "en" ? "LBS" : "KG"
  );
  const [weightInput, setWeightInput] = useState("");
  const [weightError, setWeightError] = useState(false);
  const [weightShakeKey, setWeightShakeKey] = useState(0);
  const [weeklyGoal, setWeeklyGoal] = useState(3);

  useModalDismiss(true, () => onFinish());
  useModalFocusTrap(true, dialogRef);

  const goToStep = (nextStep: number) => {
    setStepState(([prev]) => [nextStep, nextStep >= prev ? 1 : -1]);
  };

  const validateWeightAndAdvance = () => {
    const trimmed = weightInput.trim();
    if (trimmed !== "") {
      const parsed = parseGymNumber(trimmed);
      if (!parsed || parsed <= 0 || parsed >= 500) {
        setWeightError(true);
        setWeightShakeKey((k) => k + 1);
        triggerHaptic("error");
        return false;
      }
    }
    setWeightError(false);
    triggerHaptic("light");
    goToStep(2);
    return true;
  };

  const langKey = ONBOARDING_I18N[language] ? language : "en";
  const i18n = ONBOARDING_I18N[langKey];

  const handleComplete = () => {
    triggerHaptic("success");
    const weightNum = parseGymNumber(weightInput);
    onFinish({
      unit: selectedUnit,
      weight: weightNum && weightNum > 0 && weightNum < 500 ? weightNum : undefined,
      weeklyGoal,
    });
  };

  const stepMotionProps = reduce
    ? {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
        transition: reducedFade,
      }
    : {
        custom: direction,
        variants: STEPPER_SLIDE_VARIANTS,
        initial: "initial",
        animate: "animate",
        exit: "exit",
        transition: STEPPER_TRANSITION,
      };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={reduce ? reducedFade : MODAL_TRANSITION}
      className="fixed inset-0 bg-black/85 z-[200] flex items-center justify-center p-4 md:p-6"
    >
      <motion.div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-title"
        variants={reduce ? undefined : MODAL_SCALE_VARIANTS}
        initial={reduce ? { opacity: 0 } : "initial"}
        animate={reduce ? { opacity: 1 } : "animate"}
        exit={reduce ? { opacity: 0 } : "exit"}
        transition={reduce ? reducedFade : MODAL_TRANSITION}
        className={
          isNothing
            ? "bg-[var(--surface-modal)] border border-[#333333] rounded-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain p-6 sm:p-8 flex flex-col gap-6 relative"
            : "bg-[var(--surface-modal)] border border-white/16 rounded-3xl w-full max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain p-6 sm:p-8 shadow-[0_24px_64px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.14)] flex flex-col gap-6 relative will-change-transform transform-gpu"
        }
      >
        {/* Skip Button */}
        <button
          onClick={() => {
            triggerHaptic("light");
            onFinish();
          }}
          type="button"
          className="absolute top-4 right-4 z-20 px-4 min-h-[44px] min-w-[44px] rounded-full bg-white/10 hover:bg-white/15 text-[var(--text-muted)] hover:text-white text-[13px] font-bold tracking-wide transition-[transform,background-color,color] duration-150 ease-out cursor-pointer active:scale-[0.97] flex items-center justify-center gap-2"
          aria-label={i18n.skip}
        >
          <span>{i18n.skip}</span>
          <X className="w-4 h-4" />
        </button>

        <div className="relative w-full overflow-hidden">
          <AnimatePresence mode="wait" custom={direction}>
            {step === 0 && (
              <motion.div
                key="step-unit"
                {...stepMotionProps}
                className="flex flex-col items-center text-center gap-4 relative z-10 pt-2"
              >
                <LiftLabMark sizeClass="w-16 h-16" withBackground={false} className={isNothing ? "mb-2" : "rounded-2xl shadow-xl mb-2"} />

                <h2 id="onboarding-title" className="text-2xl font-black text-white tracking-tight text-balance">
                  {i18n.step1Title}
                </h2>
                <p className="text-[var(--text-muted)] text-[13px] leading-relaxed max-w-xs mb-2 text-pretty">
                  {i18n.step1Subtitle}
                </p>

                <div className="grid grid-cols-2 gap-4 w-full">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      setSelectedUnit("KG");
                    }}
                    className={`p-4 ${isNothing ? "rounded-lg" : "rounded-xl"} border text-left transition-[transform,background-color,border-color,color] duration-150 ease-out cursor-pointer min-h-[64px] active:scale-[0.97] ${
                      selectedUnit === "KG"
                        ? "bg-[var(--accent-primary)]/15 border-[var(--accent-primary)] text-white"
                        : "bg-white/5 border-white/10 text-[var(--text-muted)] hover:bg-white/10"
                    }`}
                  >
                    <div className="flex justify-between items-center mb-1">
                      <span className="text-2xl font-black text-white">KG</span>
                      {selectedUnit === "KG" && (
                        <Check className="w-5 h-5 text-[var(--accent-text)]" />
                      )}
                    </div>
                    <span className="text-[13px] leading-tight block text-[var(--text-muted)]">
                      {i18n.unitKgDesc}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      setSelectedUnit("LBS");
                    }}
                    className={`p-4 ${isNothing ? "rounded-lg" : "rounded-xl"} border text-left transition-[transform,background-color,border-color,color] duration-150 ease-out cursor-pointer min-h-[64px] active:scale-[0.97] ${
                      selectedUnit === "LBS"
                        ? "bg-[var(--accent-primary)]/15 border-[var(--accent-primary)] text-white"
                        : "bg-white/5 border-white/10 text-[var(--text-muted)] hover:bg-white/10"
                    }`}
                  >
                    <div className="flex justify-between items-center mb-1">
                      <span className="text-2xl font-black text-white">LBS</span>
                      {selectedUnit === "LBS" && (
                        <Check className="w-5 h-5 text-[var(--accent-text)]" />
                      )}
                    </div>
                    <span className="text-[13px] leading-tight block text-[var(--text-muted)]">
                      {i18n.unitLbsDesc}
                    </span>
                  </button>
                </div>
              </motion.div>
            )}

            {step === 1 && (
              <motion.div
                key="step-weight"
                {...stepMotionProps}
                className="flex flex-col items-center text-center gap-4 relative z-10 pt-2"
              >
                <div
                  className={
                    isNothing
                      ? "w-16 h-16 rounded-lg bg-[var(--surface-raised)] border border-[#262626] flex items-center justify-center text-[#E8E8E8] mb-2"
                      : "w-16 h-16 rounded-xl bg-[#0A84FF]/15 border border-[#0A84FF]/30 flex items-center justify-center text-[#0A84FF] mb-2"
                  }
                >
                  <Scale className="w-8 h-8 stroke-[2.2]" />
                </div>

                <h2 id="onboarding-title" className="text-2xl font-black text-white tracking-tight text-balance">
                  {i18n.step2Title}
                </h2>
                <p className="text-[var(--text-muted)] text-[13px] leading-relaxed max-w-xs mb-2 text-pretty">
                  {i18n.step2Subtitle}
                </p>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    validateWeightAndAdvance();
                  }}
                  noValidate
                  className="w-full flex flex-col items-center"
                >
                  <motion.div
                    key={weightShakeKey}
                    animate={weightError && !reduce ? { x: ERROR_SHAKE_X } : { x: 0 }}
                    transition={ERROR_SHAKE_TRANSITION}
                    className="relative w-full max-w-[200px] mb-2"
                  >
                    <input
                      type="text"
                      inputMode="decimal"
                      enterKeyHint="next"
                      aria-label={i18n.step2Title}
                      aria-invalid={weightError || undefined}
                      aria-describedby={weightError ? "onboarding-weight-error" : undefined}
                      value={weightInput}
                      onChange={(e) => {
                        setWeightInput(e.target.value);
                        if (weightError) setWeightError(false);
                      }}
                      placeholder={i18n.weightPlaceholder}
                      autoFocus
                      className={`w-full bg-white/5 border ${isNothing ? "rounded-lg" : "rounded-xl"} text-center text-[36px] font-black text-white py-4 px-4 pr-12 outline-none tabular-nums transition-colors focus:bg-white/10 ${
                        weightError
                          ? "border-[#FF453A] focus:border-[#FF453A]"
                          : "border-white/15 focus:border-[var(--accent-primary)]"
                      }`}
                    />
                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[13px] font-bold text-[var(--text-muted)] uppercase pointer-events-none">
                      {selectedUnit}
                    </span>
                  </motion.div>
                  {weightError && (
                    <p
                      id="onboarding-weight-error"
                      role="alert"
                      className="text-[13px] font-semibold text-[#FF6961] mt-1 text-pretty"
                    >
                      {language === "it"
                        ? "Inserisci un peso valido tra 1 e 499."
                        : language === "es"
                          ? "Introduce un peso válido entre 1 y 499."
                          : "Enter a valid weight between 1 and 499."}
                    </p>
                  )}
                </form>
              </motion.div>
            )}

            {step === 2 && (
              <motion.div
                key="step-goal"
                {...stepMotionProps}
                className="flex flex-col items-center text-center gap-4 relative z-10 pt-2"
              >
                <div
                  className={
                    isNothing
                      ? "w-16 h-16 rounded-lg bg-[var(--surface-raised)] border border-[#262626] flex items-center justify-center text-[#E8E8E8] mb-2"
                      : "w-16 h-16 rounded-xl bg-[#FF9F0A]/15 border border-[#FF9F0A]/30 flex items-center justify-center text-[#FF9F0A] mb-2"
                  }
                >
                  <Target className="w-8 h-8 stroke-[2.2]" />
                </div>

                <h2 id="onboarding-title" className="text-2xl font-black text-white tracking-tight text-balance">
                  {i18n.step3Title}
                </h2>
                <p className="text-[var(--text-muted)] text-[13px] leading-relaxed max-w-xs mb-2 text-pretty">
                  {i18n.step3Subtitle}
                </p>

                <div className="flex justify-center gap-2 w-full my-2">
                  {[2, 3, 4, 5, 6].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => {
                        triggerHaptic("light");
                        setWeeklyGoal(num);
                      }}
                      className={`w-12 min-h-[56px] ${isNothing ? "rounded-lg" : "rounded-xl"} font-black text-base transition-[transform,background-color,color,border-color] duration-150 ease-out flex flex-col items-center justify-center cursor-pointer active:scale-[0.97] ${
                        weeklyGoal === num
                          ? isNothing
                            ? "bg-[var(--accent-primary)] text-white"
                            : "bg-[var(--accent-primary)] text-black"
                          : "bg-white/6 text-white border border-white/10 hover:bg-white/12"
                      }`}
                    >
                      <span className="tabular-nums">{num}</span>
                      <span
                        className={`text-[11px] font-bold uppercase ${
                          weeklyGoal === num
                            ? isNothing
                              ? "text-white/90"
                              : "text-black/80"
                            : "text-[var(--text-muted)]"
                        }`}
                      >
                        {language === "it" ? "giorni" : language === "es" ? "días" : "days"}
                      </span>
                    </button>
                  ))}
                </div>
                <p className="text-[13px] font-semibold text-[var(--text-muted)] tabular-nums">
                  {weeklyGoal} {i18n.daysPerWeek}
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Step dots & CTA */}
        <div className="flex justify-between items-center mt-2 relative z-10 pt-2 border-t border-white/5">
          <div className="flex items-center">
            {[0, 1, 2].map((i) => (
              <button
                key={i}
                type="button"
                aria-label={`Go to step ${i + 1}`}
                aria-current={i === step ? "step" : undefined}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center cursor-pointer active:scale-[0.97] transition-transform duration-150 ease-out"
                onClick={() => {
                  triggerHaptic("light");
                  goToStep(i);
                }}
              >
                <span className="w-6 h-2 rounded-full bg-white/15 overflow-hidden relative block">
                  <span
                    className={`block w-full h-full rounded-full transition-transform duration-200 ease-out origin-center ${
                      i === step
                        ? "bg-[var(--accent-primary)] scale-x-100"
                        : "bg-white/30 scale-x-[0.35]"
                    }`}
                  />
                </span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              if (step === 1) {
                validateWeightAndAdvance();
              } else if (step < 2) {
                triggerHaptic("light");
                goToStep(step + 1);
              } else {
                handleComplete();
              }
            }}
            className={`min-h-[44px] pl-3 pr-[9px] py-2 rounded-full font-bold text-[13px] uppercase tracking-wider hover:opacity-92 transition-[transform,opacity,background-color] duration-150 ease-out cursor-pointer active:scale-[0.97] flex items-center justify-center gap-1 btn-caps ${
              isNothing
                ? "bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white font-space-mono tracking-[0.06em]"
                : "bg-[var(--accent-primary)] text-black hover:brightness-105"
            }`}
          >
            <span>{step === 2 ? i18n.finish : i18n.next}</span>
            <ChevronRight className="w-4 h-4 stroke-[2.5]" />
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
