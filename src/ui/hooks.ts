import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { clearSlot, setSlot } from '../app/stage';

/** Registers a board slot: the persistent board glides into this element (callback ref + live element). */
export function useSlot() {
  const el = useRef<HTMLDivElement | null>(null);
  const ref = useCallback((node: HTMLDivElement | null) => {
    if (el.current && el.current !== node) clearSlot(el.current);
    el.current = node;
    if (node) setSlot(node);
  }, []);
  useLayoutEffect(() => () => { if (el.current) clearSlot(el.current); }, []);
  return { ref, el };
}

export function useSize(ref: { current: HTMLElement | null }) {
  const [s, setS] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const upd = () => setS((o) => (o.w === el.clientWidth && o.h === el.clientHeight ? o : { w: el.clientWidth, h: el.clientHeight }));
    upd();
    const ro = new ResizeObserver(upd);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return s;
}

export function useNow(ms = 1000) {
  const [n, setN] = useState(Date.now());
  useEffect(() => {
    const iv = setInterval(() => setN(Date.now()), ms);
    return () => clearInterval(iv);
  }, [ms]);
  return n;
}

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
