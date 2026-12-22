import React, { useState, useEffect, useRef } from "react";
import { ChevronLeft, Plus } from "lucide-react";
import { motion } from "motion/react";
import { EQUIPMENT } from "../../types/workout";
import { triggerHaptic } from "../../lib/haptics";
import { useIsNothingTheme, NOTHING_TRANSITIONS } from "../../lib/theme";
import { useLiftMotion } from "../../lib/useLiftMotion";
import { ERROR_SHAKE_TRANSITION, ERROR_SHAKE_X, PRESS_TAP } from "../../lib/motion";

export function AddExercise({
  t,
  unit,
  onBack,
  onSave,
  isOpen = true,
  language = "it",
}: {
  t: (key: string) => string;
  unit: string;
  onBack: () => void;
  onSave: (ex: any) => void;
  isOpen?: boolean;
  language?: string;
  exercises?: any[];
}) {
  const isNothing = useIsNothingTheme();
  const { reduce, reducedFade } = useLiftMotion();
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState(false);
  const [isShaking, setIsShaking] = useState(false);
  const [muscleGroup, setMuscleGroup] = useState("Chest");
  const [equipment, setEquipment] = useState("Dumbbell");
  const [notes, setNotes] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const isSavingRef = useRef(false);

  // Auto-reset form fields when opened / mounted
  useEffect(() => {
    if (isOpen) {
      setName("");
      setNameError(false);
      setIsShaking(false);
      setMuscleGroup("Chest");
      setEquipment("Dumbbell");
      setNotes("");
      setIsSaving(false);
      isSavingRef.current = false;
    }
  }, [isOpen]);

  const muscleGroups = ["Chest", "Back", "Legs", "Shoulders", "Arms", "Core"];
  const equipmentTypes = EQUIPMENT;

  const handleSave = () => {
    if (isSavingRef.current) return;
    const trimmedName = name.trim();
    if (!trimmedName) {
      setNameError(true);
      setIsShaking(true);
      return;
    }

    isSavingRef.current = true;
    setIsSaving(true);

    const newEx = {
      id: "e_custom_" + Date.now(),
      title: trimmedName,
      category: muscleGroup,
      type: "Custom",
      equipment: equipment,
      notes: notes.trim(),
      sets: [],
      muscleFocus: [muscleGroup],
      image:
        "https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&q=80&w=200&h=200",
    };
    try {
      onSave(newEx);
    } catch (err) {
      isSavingRef.current = false;
      setIsSaving(false);
      throw err;
    }
  };

  const handleFormSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSavingRef.current) return;
    if (!name.trim()) {
      setNameError(true);
      setIsShaking(true);
      return;
    }
    triggerHaptic("medium");
    handleSave();
  };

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
            : "bg-[var(--surface-bg)]/92 backdrop-blur-md border-b border-white/8"
        }`}
      >
        <button
          type="button"
          onClick={() => {
            triggerHaptic("light");
            onBack();
          }}
          className="min-w-[44px] min-h-[44px] px-2 flex items-center gap-1 font-medium text-base hover:opacity-80 active:opacity-60 transition-opacity cursor-pointer shrink-0 text-[var(--accent-text)]"
          aria-label={t("cancel") || "Annulla"}
        >
          <ChevronLeft className="w-5 h-5 -ml-1" />
          <span>{t("cancel") || "Annulla"}</span>
        </button>

        <h1 className="font-bold text-base text-[var(--text-primary)] truncate max-w-[200px] sm:max-w-md text-center px-2">
          {t("add_exercise_upper") || "Aggiungi Esercizio"}
        </h1>

        <div className="w-11 shrink-0 sm:hidden" aria-hidden="true" />
        <button
          type="submit"
          form="add-exercise-form"
          data-testid="add-exercise-header-save-btn"
          disabled={!name.trim() || isSaving}
          className={`hidden sm:flex min-h-[44px] text-[13px] font-extrabold px-4 py-2 rounded-full items-center gap-1 cursor-pointer shrink-0 btn-caps ${tapFeedbackClass} ${
            name.trim() && !isSaving
              ? isNothing
                ? "bg-[#D71921] text-white"
                : "bg-[var(--accent-primary)] text-black shadow-sm hover:brightness-105"
              : isNothing
                ? "bg-[#161616] text-[var(--text-muted)] opacity-50 border border-[#262626] cursor-not-allowed"
                : "bg-white/10 text-[var(--text-muted)] opacity-50 cursor-not-allowed"
          }`}
        >
          <span>{t("save") || "Salva"}</span>
        </button>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-xl mx-auto px-4 py-6">
        <form id="add-exercise-form" onSubmit={handleFormSubmit} noValidate className="flex flex-col gap-6">
          {/* Exercise Name Input */}
          <div className="space-y-2">
            <label
              htmlFor="add-exercise-name"
              className="block text-[13px] font-semibold text-[var(--text-muted)] ml-2"
            >
              {t("exercise_name") || "Nome Esercizio"}
            </label>
            <motion.div
              animate={isShaking && !reduce ? { x: ERROR_SHAKE_X } : { x: 0 }}
              transition={ERROR_SHAKE_TRANSITION}
              onAnimationComplete={() => {
                if (isShaking) setIsShaking(false);
              }}
              className={`rounded-2xl p-2 transition-colors border ${
                isNothing
                  ? `bg-[#111111] ${nameError ? "border-[#D71921]" : "border-[#262626] focus-within:border-[#D71921]"}`
                  : `bg-[var(--surface-card)] shadow-sm ${nameError ? "border-[#FF453A]" : "border-white/10 focus-within:border-[var(--accent-primary)]/50"}`
              }`}
            >
              <input
                id="add-exercise-name"
                data-testid="exercise-name-input"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (nameError) setNameError(false);
                }}
                onBlur={() => {
                  if (!name.trim()) setNameError(true);
                }}
                aria-invalid={nameError}
                aria-describedby={nameError ? "exercise-name-error" : undefined}
                className="w-full min-h-[44px] rounded-xl bg-transparent px-4 py-2 text-[var(--text-primary)] text-base font-medium placeholder:text-[var(--text-muted)] focus:outline-none"
                placeholder={language === "it" ? "es. Panca Inclinata con Manubri" : "e.g. Incline Bench Press"}
                type="text"
              />
            </motion.div>
            {nameError && (
              <p
                id="exercise-name-error"
                role="alert"
                className="text-[13px] font-medium ml-2 text-[#FF6961]"
              >
                {t("exercise_name_required") || (language === "it" ? "Inserisci un nome per l’esercizio" : "Please enter an exercise name")}
              </p>
            )}
          </div>

          {/* Muscle Group Selection */}
          <div className="space-y-2">
            <span className="block text-[13px] font-semibold text-[var(--text-muted)] ml-2">
              {t("muscle_group") || "Gruppo Muscolare"}
            </span>
            <div
              className={`rounded-2xl p-4 border ${
                isNothing
                  ? "bg-[#111111] border-[#262626]"
                  : "bg-[var(--surface-card)] border-white/10 shadow-sm"
              }`}
            >
              <div className="flex flex-wrap gap-2">
                {muscleGroups.map((group) => {
                  const isSelected = muscleGroup === group;
                  return (
                    <button
                      key={group}
                      type="button"
                      onClick={() => {
                        triggerHaptic("light");
                        setMuscleGroup(group);
                      }}
                      className={`px-4 py-2 rounded-full font-bold text-[13px] cursor-pointer min-h-[44px] flex items-center justify-center ${tapFeedbackClass} ${
                        isSelected
                          ? isNothing
                            ? "bg-[#D71921] text-white"
                            : "bg-[var(--accent-primary)] text-black shadow-sm"
                          : isNothing
                            ? "bg-[#161616] text-[#999999] hover:text-[#E8E8E8] border border-[#262626]"
                            : "bg-[var(--surface-raised)] text-[var(--text-muted)] hover:text-white border border-white/8"
                      }`}
                    >
                      {t(group.toLowerCase()) || group}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Equipment Type Selection */}
          <div className="space-y-2">
            <span className="block text-[13px] font-semibold text-[var(--text-muted)] ml-2">
              {t("equipment_type") || "Tipo di Attrezzatura"}
            </span>
            <div
              className={`rounded-2xl p-4 border ${
                isNothing
                  ? "bg-[#111111] border-[#262626]"
                  : "bg-[var(--surface-card)] border-white/10 shadow-sm"
              }`}
            >
              <div className="flex flex-wrap gap-2">
                {equipmentTypes.map((type) => {
                  const isSelected = equipment === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => {
                        triggerHaptic("light");
                        setEquipment(type);
                      }}
                      className={`px-4 py-2 rounded-full font-bold text-[13px] cursor-pointer min-h-[44px] flex items-center justify-center ${tapFeedbackClass} ${
                        isSelected
                          ? isNothing
                            ? "bg-[#D71921] text-white"
                            : "bg-[var(--accent-primary)] text-black shadow-sm"
                          : isNothing
                            ? "bg-[#161616] text-[#999999] hover:text-[#E8E8E8] border border-[#262626]"
                            : "bg-[var(--surface-raised)] text-[var(--text-muted)] hover:text-white border border-white/8"
                      }`}
                    >
                      {type}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Technical Cues / Notes */}
          <div className="space-y-2">
            <label
              htmlFor="add-exercise-notes"
              className="block text-[13px] font-semibold text-[var(--text-muted)] ml-2"
            >
              {t("notes_long") || "Suggerimenti Tecnici e Note"}
            </label>
            <div
              className={`rounded-2xl p-4 transition-colors border ${
                isNothing
                  ? "bg-[#111111] border-[#262626] focus-within:border-[#D71921]"
                  : "bg-[var(--surface-card)] border-white/10 focus-within:border-[var(--accent-primary)]/50 shadow-sm"
              }`}
            >
              <textarea
                id="add-exercise-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full bg-transparent text-[var(--text-primary)] text-base font-normal placeholder:text-[var(--text-muted)] focus:outline-none resize-none leading-relaxed"
                placeholder={
                  language === "it"
                    ? "es. Retrai le scapole, gomiti a 45 gradi, pausa 1 sec al petto..."
                    : "e.g. Retract scapula, keep elbows at 45 degrees, pause 1s at chest..."
                }
                rows={3}
              />
            </div>
          </div>

          {/* Primary Submit Button (pinned bottom full-width on mobile, above Android gesture bar) */}
          <div className="fixed bottom-0 inset-x-0 z-40 px-4 pt-2 pb-[calc(max(env(safe-area-inset-bottom,0px),24px)+12px)] bg-[var(--surface-bg)]/95 border-t border-white/8 sm:static sm:p-0 sm:pt-2 sm:pb-6 sm:bg-transparent sm:border-0">
            <motion.button
              type="submit"
              data-testid="create-exercise-submit-btn"
              whileTap={reduce ? undefined : isNothing ? { opacity: 0.78 } : { scale: 0.97 }}
              transition={reduce ? reducedFade : isNothing ? NOTHING_TRANSITIONS.micro : PRESS_TAP.transition}
              disabled={!name.trim() || isSaving}
              className={`w-full min-h-[44px] font-extrabold py-4 rounded-2xl text-base transition-[opacity,background-color,border-color] duration-150 flex items-center justify-center gap-2 cursor-pointer btn-caps ${
                !name.trim() || isSaving
                  ? isNothing
                    ? "opacity-50 bg-[#111111] text-[var(--text-muted)] cursor-not-allowed border border-[#262626]"
                    : "opacity-50 bg-[var(--surface-card)] text-[var(--text-muted)] cursor-not-allowed border border-white/10"
                  : isNothing
                    ? "bg-[#D71921] text-white hover:bg-[#B8141B]"
                    : "bg-[var(--accent-primary)] text-black hover:opacity-95"
              }`}
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span className="btn-caps">{t("create_exercise_upper") || "CREA ESERCIZIO"}</span>
            </motion.button>
          </div>
        </form>
      </main>
    </div>
  );
}
