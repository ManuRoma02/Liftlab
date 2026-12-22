export type ToastTone = "success" | "error" | "info";

export const TOAST_EVENT = "liftlab:toast";

export type ToastAction = {
  label: string;
  onClick: () => void;
};

export type ToastDetail = {
  message: string;
  tone: ToastTone;
  action?: ToastAction;
  durationMs?: number;
};

export function showToast(
  message: string,
  tone: ToastTone = "info",
  options?: { action?: ToastAction; durationMs?: number },
) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<ToastDetail>(TOAST_EVENT, {
      detail: { message, tone, ...options },
    }),
  );
}
