import React, { useEffect } from 'react';
import { flushSync } from 'react-dom';

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function isFinePointer(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(pointer: fine)').matches;
}

/**
 * Shared 3D poster tilt handlers (pointer: fine only, disabled under reduced motion).
 * Rotates .poster-frame up to 7deg on X/Y toward the pointer and positions the soft-light sheen.
 */
export const tiltHandlers = {
  onPointerMove(e: React.PointerEvent<HTMLElement>) {
    if (e.pointerType !== 'mouse' || prefersReducedMotion() || !isFinePointer()) return;
    const frame = e.currentTarget.classList.contains('poster-frame')
      ? e.currentTarget
      : (e.currentTarget.querySelector('.poster-frame') as HTMLElement | null);
    if (!frame) return;

    const rect = frame.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const ry = ((nx - 0.5) * 14).toFixed(2); // -7deg .. +7deg
    const rx = ((0.5 - ny) * 14).toFixed(2); // +7deg .. -7deg

    frame.classList.add('is-tilting');
    frame.style.setProperty('--rx', `${rx}deg`);
    frame.style.setProperty('--ry', `${ry}deg`);
    frame.style.setProperty('--mx', `${(nx * 100).toFixed(1)}%`);
    frame.style.setProperty('--my', `${(ny * 100).toFixed(1)}%`);
    frame.style.setProperty('--sheen-o', '1');
  },

  onPointerLeave(e: React.PointerEvent<HTMLElement>) {
    const frame = e.currentTarget.classList.contains('poster-frame')
      ? e.currentTarget
      : (e.currentTarget.querySelector('.poster-frame') as HTMLElement | null);
    if (!frame) return;

    frame.classList.remove('is-tilting');
    frame.style.setProperty('--rx', '0deg');
    frame.style.setProperty('--ry', '0deg');
    frame.style.setProperty('--sheen-o', '0');
  }
};

type ViewTransitionDoc = Document & {
  startViewTransition?: (cb: () => void) => { finished: Promise<void> };
};

/**
 * Wraps state updates in the View Transitions API with optional shared-element poster morph.
 * Temporarily assigns `view-transition-name: poster-hero` to `posterEl` before capture, then
 * strips it inside the transition callback right after the new view renders to prevent duplicate-name aborts.
 */
export function withTransition(update: () => void, posterEl?: HTMLElement | null): void {
  // Only run View Transitions when a shared poster element is explicitly provided;
  // regular page/tab switches update instantaneously without full-viewport snapshot flicker.
  if (!posterEl || typeof document === 'undefined' || prefersReducedMotion()) {
    update();
    return;
  }
  const doc = document as ViewTransitionDoc;
  if (typeof doc.startViewTransition !== 'function') {
    update();
    return;
  }

  const targetFrame = posterEl
    ? posterEl.classList.contains('poster-frame')
      ? posterEl
      : (posterEl.querySelector('.poster-frame') as HTMLElement | null) || posterEl
    : null;

  if (targetFrame) {
    targetFrame.style.viewTransitionName = 'poster-hero';
  }

  try {
    doc.startViewTransition(() => {
      if (targetFrame) {
        targetFrame.style.viewTransitionName = '';
      }
      flushSync(() => {
        update();
      });
    });
  } catch {
    if (targetFrame) {
      targetFrame.style.viewTransitionName = '';
    }
    update();
  }
}

/**
 * Formats season + episode progress as a film-strip timecode: `S01 · EP 07 / 16`
 */
export function formatTimecode(season: number, watched: number, total: number): string {
  const s = String(Math.max(1, season || 1)).padStart(2, '0');
  const ep = String(Math.max(0, watched || 0)).padStart(2, '0');
  const tot = total > 0 ? String(total).padStart(2, '0') : '--';
  return `S${s} · EP ${ep} / ${tot}`;
}

export function formatCompactEp(watched: number, total: number): string {
  const ep = Math.max(0, watched || 0);
  return total > 0 ? `EP ${ep} / ${total}` : `EP ${ep}`;
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Accessible focus trap + Escape handler + focus restoration for dialogs, sheets, and command palette.
 */
export function useDialogFocusTrap(
  isOpen: boolean,
  containerRef: React.RefObject<HTMLElement | null>,
  onClose?: () => void
): void {
  useEffect(() => {
    if (!isOpen) return;
    const prevFocused = document.activeElement as HTMLElement | null;
    const container = containerRef.current;

    const focusFirst = () => {
      if (!container) return;
      const auto = container.querySelector<HTMLElement>('[autofocus], input, button');
      if (auto) {
        auto.focus({ preventScroll: true });
      } else {
        container.focus({ preventScroll: true });
      }
    };

    const raf = window.requestAnimationFrame(focusFirst);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onClose) {
        e.stopPropagation();
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== 'Tab' || !container) return;
      const nodes = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (el) => el.offsetParent !== null || el === document.activeElement
      );
      if (nodes.length === 0) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKeyDown, true);
      if (prevFocused && typeof prevFocused.focus === 'function') {
        try {
          prevFocused.focus({ preventScroll: true });
        } catch {
          // ignore
        }
      }
    };
  }, [isOpen, containerRef, onClose]);
}
