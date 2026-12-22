import React, { useState, useEffect, useMemo, useRef } from "react";
import { X, Copy, Download, Share2, Check } from "lucide-react";
import QRCode from "qrcode";
import { motion } from "motion/react";
import type { RoutineData } from "../../types/workout";
import { triggerHaptic } from "../../lib/haptics";
import { MODAL_SCALE_VARIANTS, MODAL_TRANSITION } from "../../lib/motion";
import { useLiftMotion } from "../../lib/useLiftMotion";
import { useIsNothingTheme, NOTHING_TRANSITIONS } from "../../lib/theme";
import { useModalDismiss, useModalFocusTrap } from "../../lib/modalStack";
import { createPortal } from "react-dom";
import { useAndroidSwipeBack } from "../../lib/useAndroidSwipeBack";
import {
  buildRoutinesExportPayload,
  copyRoutinesJsonToClipboard,
  downloadRoutinesJson,
  shareRoutinesNative,
} from "../../lib/routineSharing";
import { showToast } from "../../lib/toast";

export interface ShareRoutineModalProps {
  routine?: RoutineData;
  routines?: RoutineData[];
  onClose: () => void;
  t?: (key: string) => string;
}

export function ShareRoutineModal({
  routine,
  routines,
  onClose,
  t = (k: string) => k,
}: ShareRoutineModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const { reduce, reducedFade } = useLiftMotion();
  const isNothing = useIsNothingTheme();
  useModalDismiss(true, onClose);
  useModalFocusTrap(true, dialogRef);

  const {
    dragX,
    scrimOpacity,
    swipeStyle,
    swipeHandlers,
  } = useAndroidSwipeBack({
    onDismiss: onClose,
    enabled: true,
    edgeOnly: true,
    edgeWidth: 50,
  });

  const effectiveRoutines = useMemo(() => {
    if (routines && routines.length > 0) return routines;
    if (routine) return [routine];
    return [];
  }, [routine, routines]);

  const [qrCodeUrl, setQrCodeUrl] = useState<string>("");
  const [qrError, setQrError] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isSharing, setIsSharing] = useState(false);

  const exportPayload = useMemo(() => {
    return buildRoutinesExportPayload(effectiveRoutines);
  }, [effectiveRoutines]);

  const shareText = useMemo(() => {
    return JSON.stringify(exportPayload, null, 2);
  }, [exportPayload]);

  const isMultiple = effectiveRoutines.length > 1;
  const singleRoutine = effectiveRoutines[0];

  useEffect(() => {
    let cancelled = false;
    setQrCodeUrl("");
    setQrError(false);

    // Generate QR code only for single routine to keep matrix readable
    if (!isMultiple && singleRoutine) {
      QRCode.toDataURL(shareText, { margin: 2, width: 300 })
        .then((url) => {
          if (!cancelled) setQrCodeUrl(url);
        })
        .catch((err) => {
          console.error("QR Code generation error:", err);
          if (!cancelled) setQrError(true);
        });
    }

    return () => {
      cancelled = true;
    };
  }, [isMultiple, singleRoutine, shareText]);

  const handleCopy = async () => {
    const ok = await copyRoutinesJsonToClipboard(effectiveRoutines, t);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDownload = () => {
    downloadRoutinesJson(effectiveRoutines);
  };

  const handleNativeShare = async () => {
    if (isSharing) return;
    setIsSharing(true);
    try {
      const { success, fallbackNeeded } = await shareRoutinesNative(effectiveRoutines, t);
      if (!success && fallbackNeeded) {
        showToast(
          t("share_fallback_hint") || "Condivisione file non supportata qui. Usa Copia Codice o Scarica JSON.",
          "info"
        );
      }
    } catch (err) {
      console.error("Native share error:", err);
      showToast(t("share_failed") || "Condivisione non riuscita. Usa Copia Codice o Scarica JSON.", "error");
    } finally {
      setIsSharing(false);
    }
  };

  const renderWithQrAbbr = (text: string) =>
    text.split(/\b(QR|JSON)\b/g).map((part, idx) => {
      if (part === "QR") {
        return (
          <abbr key={idx} title="Quick Response">
            QR
          </abbr>
        );
      }
      if (part === "JSON") {
        return (
          <abbr key={idx} title="JavaScript Object Notation">
            JSON
          </abbr>
        );
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });

  if (effectiveRoutines.length === 0) return null;

  const modalElement = (
    <motion.div
      key="share-routine-scrim"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={reduce ? reducedFade : isNothing ? NOTHING_TRANSITIONS.panel : MODAL_TRANSITION}
      style={{ opacity: dragX > 0 ? scrimOpacity : undefined }}
      className="fixed inset-0 bg-black/80 z-[300] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <motion.div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-routine-title"
        {...swipeHandlers}
        initial={reduce ? { opacity: 0 } : MODAL_SCALE_VARIANTS.initial}
        animate={reduce ? { opacity: 1 } : MODAL_SCALE_VARIANTS.animate}
        exit={reduce ? { opacity: 0 } : MODAL_SCALE_VARIANTS.exit}
        transition={reduce ? reducedFade : isNothing ? NOTHING_TRANSITIONS.sheet : MODAL_TRANSITION}
        style={{
          ...swipeStyle,
          willChange: "transform",
          transform: dragX > 0 ? `translateX(${dragX}px)` : undefined,
        }}
        className={
          isNothing
            ? "bg-[var(--surface-modal)] border border-[#333333] rounded-2xl w-full max-w-sm sm:max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain flex flex-col p-6 gap-4 select-none"
            : "bg-[var(--surface-modal)] border border-white/15 rounded-3xl w-full max-w-sm sm:max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain shadow-[0_24px_60px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.14)] flex flex-col p-6 gap-4 select-none"
        }
        onClick={(event) => event.stopPropagation()}
      >
        {/* Header */}
        <div className="flex justify-between items-center gap-4">
          <div className="flex items-center gap-2 min-w-0">
            <div
              className={
                isNothing
                  ? "w-10 h-10 rounded-xl bg-[#D71921]/15 text-[var(--accent-text)] border border-[#D71921]/40 flex items-center justify-center shrink-0"
                  : "w-10 h-10 rounded-xl bg-[var(--accent-primary)]/15 text-[var(--accent-text)] border border-[var(--accent-primary)]/30 flex items-center justify-center shrink-0"
              }
            >
              <Share2 className="w-4 h-4 stroke-[2.5]" />
            </div>
            <div className="min-w-0">
              <h3
                id="share-routine-title"
                className={
                  isNothing
                    ? "font-bold text-base text-[#E8E8E8] tracking-tight text-balance"
                    : "font-bold text-base text-[var(--text-primary)] tracking-tight text-balance"
                }
              >
                {isMultiple
                  ? `${effectiveRoutines.length} Schede Selezionate`
                  : (t("share_routine") || "Condividi Scheda")}
              </h3>
              <p className="text-[11px] text-[var(--text-muted)] text-pretty">
                Note, pesi, ripetizioni e recuperi inclusi
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              onClose();
            }}
            aria-label="Close share dialog"
            className={
              isNothing
                ? "min-w-[44px] min-h-[44px] w-11 h-11 rounded-full bg-[#111111] border border-[#333333] hover:border-[#666666] active:scale-[0.97] duration-150 ease-out flex items-center justify-center text-[var(--text-muted)] hover:text-[#E8E8E8] transition-[transform,color,border-color] cursor-pointer shrink-0"
                : "min-w-[44px] min-h-[44px] w-11 h-11 rounded-full bg-white/10 hover:bg-white/15 active:scale-[0.97] duration-150 ease-out flex items-center justify-center text-[var(--text-muted)] hover:text-white transition-[transform,color,background-color] cursor-pointer shrink-0"
            }
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Selected routines list or QR code */}
        {isMultiple ? (
          <div className="flex flex-col gap-2 max-h-48 overflow-y-auto overscroll-contain pr-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Schede incluse nel pacchetto:
            </div>
            <div className="flex flex-col gap-2">
              {effectiveRoutines.map((r) => (
                <div
                  key={r.id}
                  className={
                    isNothing
                      ? "bg-[#111111] border border-[#262626] rounded-xl p-4 flex items-center justify-between gap-2"
                      : "bg-[var(--surface-card)] border border-white/10 rounded-xl p-4 flex items-center justify-between gap-2"
                  }
                >
                  <div className="min-w-0 pr-2">
                    <h4 className="text-base font-bold text-[var(--text-primary)] card-title-clamp">{r.name}</h4>
                    <p className="text-[13px] text-[var(--text-muted)] tabular-nums mt-1">
                      {r.exercises?.length || 0} esercizi &bull; {r.duration || 60} min
                    </p>
                  </div>
                  <span
                    className={
                      isNothing
                        ? "px-2 py-1 rounded text-[11px] font-bold uppercase bg-[#4A9E5C]/15 text-[#4A9E5C] border border-[#4A9E5C]/30 shrink-0"
                        : "px-2 py-1 rounded-full text-[11px] font-bold bg-[var(--accent-primary)]/15 text-[var(--accent-text)] border border-[var(--accent-primary)]/30 shrink-0"
                    }
                  >
                    Pronta
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <>
            <p className="text-[13px] text-[var(--text-muted)] text-center text-pretty">
              {renderWithQrAbbr(
                (t("scan_qr_desc") || "Inquadra questo QR code da un altro telefono per importare {name} offline.").replace("{name}", singleRoutine?.name || "la scheda")
              )}
            </p>
            {singleRoutine?.id && (
              <div className="flex items-center justify-center min-w-0 text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
                <span className="truncate min-w-0">{singleRoutine.id.length > 10 ? singleRoutine.id.slice(0, -6) : singleRoutine.id}</span>
                {singleRoutine.id.length > 10 && (
                  <span className="shrink-0">{singleRoutine.id.slice(-6)}</span>
                )}
              </div>
            )}
            <div className="flex justify-center mx-auto">
              {qrCodeUrl ? (
                <div className="bg-white p-4 rounded-xl shadow-md">
                  <img src={qrCodeUrl} alt="Routine QR Code" className="w-44 h-44 rounded-lg" />
                </div>
              ) : qrError ? (
                <div
                  className={
                    isNothing
                      ? "w-44 h-44 bg-[#111111] border border-[#262626] rounded-xl flex items-center justify-center p-4 text-center text-[13px] font-medium text-[var(--text-muted)] text-pretty"
                      : "w-44 h-44 bg-[var(--surface-raised)] border border-white/10 rounded-xl flex items-center justify-center p-4 text-center text-[13px] font-medium text-[var(--text-muted)] text-pretty"
                  }
                >
                  {renderWithQrAbbr(
                    t("qr_unavailable") || "QR non disponibile per questa scheda. Usa Copia JSON o Scarica."
                  )}
                </div>
              ) : (
                <div
                  className={
                    isNothing
                      ? "w-44 h-44 bg-[#111111] border border-[#262626] rounded-xl flex items-center justify-center p-4 text-center text-[13px] text-[var(--text-muted)]"
                      : "w-44 h-44 bg-[var(--surface-raised)] border border-white/10 rounded-xl flex items-center justify-center p-4 text-center text-[13px] text-[var(--text-muted)]"
                  }
                >
                  {renderWithQrAbbr(t("generating_qr") || "Generazione QR…")}
                </div>
              )}
            </div>
          </>
        )}

        {/* Action Buttons */}
        <div className="flex flex-col gap-2 pt-2">
          {/* Primary Action: Native Share Sheet (WhatsApp, Telegram, etc.) */}
          {typeof navigator !== "undefined" && typeof navigator.share === "function" && (
            <button
              type="button"
              disabled={isSharing}
              onClick={handleNativeShare}
              className={
                isNothing
                  ? "w-full min-h-[44px] py-2.5 px-4 bg-[#D71921] text-white rounded-full font-bold text-[13px] hover:opacity-90 disabled:opacity-50 active:scale-[0.97] transition-[transform,opacity] duration-150 ease-out flex items-center justify-center gap-2 cursor-pointer"
                  : "w-full min-h-[44px] py-2.5 px-4 bg-[#30D158] text-black rounded-full font-bold text-[13px] hover:brightness-105 disabled:opacity-50 active:scale-[0.97] transition-[transform,filter,opacity] duration-150 ease-out flex items-center justify-center gap-2 cursor-pointer"
              }
            >
              <Share2 className="w-4 h-4 stroke-[2.5]" />
              <span>Condividi con altre app</span>
            </button>
          )}

          {/* Secondary Actions: Download JSON & Copy Code */}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleDownload}
              className={
                isNothing
                  ? "flex-1 min-h-[44px] py-2.5 px-4 bg-[#111111] border border-[#333333] hover:border-[#666666] text-[#E8E8E8] rounded-full font-semibold text-[13px] transition-[transform,border-color] duration-150 ease-out flex items-center justify-center gap-2 cursor-pointer active:scale-[0.97]"
                  : "flex-1 min-h-[44px] py-2.5 px-4 bg-white/8 hover:bg-white/12 text-white rounded-full font-semibold text-[13px] transition-[transform,background-color] duration-150 ease-out flex items-center justify-center gap-2 cursor-pointer border border-white/10 active:scale-[0.97]"
              }
            >
              <Download className="w-3.5 h-3.5 -translate-y-[1px] text-[var(--accent-text)]" />
              <span>
                Scarica <abbr title="JavaScript Object Notation">JSON</abbr>
              </span>
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className={
                isNothing
                  ? "flex-1 min-h-[44px] py-2.5 px-4 bg-[#111111] border border-[#333333] hover:border-[#666666] text-[#E8E8E8] rounded-full font-semibold text-[13px] transition-[transform,border-color] duration-150 ease-out flex items-center justify-center gap-2 cursor-pointer active:scale-[0.97]"
                  : "flex-1 min-h-[44px] py-2.5 px-4 bg-white/8 hover:bg-white/12 text-white rounded-full font-semibold text-[13px] transition-[transform,background-color] duration-150 ease-out flex items-center justify-center gap-2 cursor-pointer border border-white/10 active:scale-[0.97]"
              }
            >
              {copied ? (
                <>
                  <Check className={`w-3.5 h-3.5 ${isNothing ? "text-[#4A9E5C]" : "text-[var(--accent-text)]"}`} />
                  <span className={isNothing ? "text-[#4A9E5C]" : "text-[var(--accent-text)]"}>Copiato!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-white/80" />
                  <span>{t("copy_code") || "Copia Codice"}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );

  return typeof document !== 'undefined' ? createPortal(modalElement, document.body) : modalElement;
}
