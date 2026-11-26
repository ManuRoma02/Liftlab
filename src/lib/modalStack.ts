/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, type RefObject } from "react";

export type ModalDismissHandler = () => void;

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

const focusTrapStack: HTMLElement[] = [];

/**
 * In-memory LIFO stack of active modal dismiss handlers.
 * The topmost modal is at the end of the array (stack.length - 1).
 */
const modalStack: ModalDismissHandler[] = [];

/**
 * Registers a modal dismiss handler onto the LIFO stack.
 * Returns an unregister cleanup function.
 */
export function pushModal(handler: ModalDismissHandler): () => void {
  modalStack.push(handler);
  return () => {
    const idx = modalStack.lastIndexOf(handler);
    if (idx !== -1) {
      modalStack.splice(idx, 1);
    }
  };
}

/**
 * Pops and executes the topmost modal dismiss handler.
 * Returns true if a modal was dismissed, false if stack was empty.
 */
export function popAndDismiss(): boolean {
  if (modalStack.length === 0) return false;
  const topHandler = modalStack.pop();
  if (topHandler) {
    topHandler();
    return true;
  }
  return false;
}

/**
 * Returns current depth of the modal stack (useful for assertions and debug).
 */
export function getModalStackDepth(): number {
  return modalStack.length;
}

/**
 * Clears the modal stack. Strictly for testing teardown.
 */
export function _resetModalStackForTesting(): void {
  modalStack.length = 0;
}

// Global Event Listeners (Registered once at module initialization)
if (typeof window !== "undefined") {
  // Coordinated Keyboard Escape Listener
  window.addEventListener(
    "keydown",
    (event: KeyboardEvent) => {
      if (event.key === "Escape" && modalStack.length > 0) {
        event.preventDefault();
        event.stopPropagation();
        popAndDismiss();
      }
    },
    { capture: true } // Capture phase ensures topmost modal intercepts before child event handlers
  );

  // Coordinated Capacitor / Android Hardware Back Button Listener
  window.addEventListener("liftlab:back", (event: Event) => {
    if (event.defaultPrevented) return;
    if (modalStack.length > 0) {
      event.preventDefault();
      event.stopPropagation();
      popAndDismiss();
    }
  });
}

/**
 * React Hook for declarative modal registration with the unified LIFO stack.
 *
 * @param isActive Whether the modal is currently open and active
 * @param onDismiss Callback invoked when Escape or hardware back dismisses this modal
 */
export function useModalDismiss(isActive: boolean, onDismiss: () => void) {
  const onDismissRef = useRef(onDismiss);

  useEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => {
    if (!isActive) return;
    return pushModal(() => onDismissRef.current());
  }, [isActive]);
}

/**
 * Alias for backward compatibility with existing code importing useBackDismiss.
 */
export const useBackDismiss = useModalDismiss;

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => !el.hasAttribute("disabled") && el.getAttribute("aria-hidden") !== "true"
  );
}

/**
 * Traps keyboard Tab focus inside an open modal dialog and restores prior focus on close.
 */
export function useModalFocusTrap(
  isOpen: boolean,
  dialogRef: RefObject<HTMLElement | null>
) {
  useEffect(() => {
    if (!isOpen || typeof document === "undefined") return;
    const dialog = dialogRef.current;
    if (!dialog) return;

    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    focusTrapStack.push(dialog);

    if (!dialog.contains(document.activeElement)) {
      const focusables = getFocusableElements(dialog);
      if (focusables.length > 0) {
        focusables[0].focus({ preventScroll: true });
      } else {
        if (!dialog.hasAttribute("tabindex")) {
          dialog.setAttribute("tabindex", "-1");
        }
        dialog.focus({ preventScroll: true });
      }
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      if (focusTrapStack[focusTrapStack.length - 1] !== dialog) return;

      const focusables = getFocusableElements(dialog);
      if (focusables.length === 0) {
        event.preventDefault();
        dialog.focus({ preventScroll: true });
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;

      if (event.shiftKey) {
        if (active === first || !dialog.contains(active)) {
          event.preventDefault();
          last.focus({ preventScroll: true });
        }
      } else if (active === last || !dialog.contains(active)) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      const idx = focusTrapStack.lastIndexOf(dialog);
      if (idx !== -1) {
        focusTrapStack.splice(idx, 1);
      }
      if (previousFocus && previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, [isOpen, dialogRef]);
}
