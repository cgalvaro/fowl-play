/** The active screen's keyboard handler (returns true when it used the key). */
export type KeyFn = (e: KeyboardEvent) => boolean;
let fn: KeyFn | null = null;
export function setScreenKeys(f: KeyFn | null) { fn = f; }
export function screenKeys(e: KeyboardEvent): boolean { return fn ? fn(e) : false; }

/** True when the key belongs to a focused control rather than the game. */
export function controlHasKey(e: KeyboardEvent): boolean {
  const t = e.target as HTMLElement | null;
  if (!t || t === document.body) return false;
  const tag = t.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const type = (t as HTMLInputElement).type;
    if (type === 'text' || type === 'search') return true;
    if ((type === 'range' || type === 'radio') && e.key.startsWith('Arrow')) return true;
    if (e.key === ' ' || e.key === 'Enter') return true;
  }
  if ((tag === 'BUTTON' || tag === 'A' || tag === 'LABEL') && (e.key === ' ' || e.key === 'Enter')) return true;
  return false;
}
