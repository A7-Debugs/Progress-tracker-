import { useEffect } from 'react';

/**
 * Keeps your place while logging sets. On iPhone, closing the keyboard after typing a weight or reps while the
 * card above grows (PR badge, "vs last time", RPE row) can make Safari jump the page. When a field loses focus we
 * remember the scroll position, and for the next moment any jump you didn't cause (no touch or wheel) is undone.
 */
export function useScrollGuard(enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    const el = () => document.scrollingElement ?? document.documentElement;
    let saved: number | null = null;
    let until = 0;
    let userMoving = false;
    let restoring = false;
    const onFocusOut = (e: FocusEvent) => {
      if (!(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) return;
      saved = el().scrollTop;
      until = Date.now() + 900;
      userMoving = false;
    };
    const onUser = () => {
      userMoving = true;
    };
    const onScroll = () => {
      if (saved === null || restoring || userMoving || Date.now() > until) return;
      if (Math.abs(el().scrollTop - saved) > 120) {
        restoring = true;
        const y = saved;
        requestAnimationFrame(() => {
          el().scrollTop = y;
          restoring = false;
        });
      }
    };
    document.addEventListener('focusout', onFocusOut, true);
    window.addEventListener('touchmove', onUser, { passive: true });
    window.addEventListener('wheel', onUser, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      document.removeEventListener('focusout', onFocusOut, true);
      window.removeEventListener('touchmove', onUser);
      window.removeEventListener('wheel', onUser);
      window.removeEventListener('scroll', onScroll);
    };
  }, [enabled]);
}

/** Enter / "Go" on the number keyboard moves to the next box instead of doing nothing. */
export function focusNextInput(e: React.KeyboardEvent<HTMLInputElement>) {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  const inputs = [...document.querySelectorAll<HTMLInputElement>('input[type=number]')];
  const i = inputs.indexOf(e.currentTarget);
  const next = inputs[i + 1];
  if (next) next.focus({ preventScroll: false });
  else e.currentTarget.blur();
}
