'use client';

// ---------------------------------------------------------------------------
// Tasto Esc condiviso dalle finestre fuori città (guscio e regioni): chiama
// `handler` quando si preme Esc, purché il fuoco non sia in un campo di testo
// (input, textarea, select o contentEditable), come fa già CityGame.
// ---------------------------------------------------------------------------

import { useEffect } from 'react';

/** Vero se il fuoco è in un campo di testo: lì Esc non chiude la finestra. */
function fieldFocused(): boolean {
  const a = document.activeElement;
  if (a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement || a instanceof HTMLSelectElement) return true;
  return a instanceof HTMLElement && a.isContentEditable;
}

/** Chiama `handler` sul tasto Esc finché `active` è vero. */
export function useEscape(active: boolean, handler: () => void): void {
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.ctrlKey || e.metaKey || e.altKey) return;
      if (fieldFocused()) return;
      e.preventDefault();
      handler();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, handler]);
}
