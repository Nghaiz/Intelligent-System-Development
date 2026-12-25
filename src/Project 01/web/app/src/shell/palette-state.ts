import { useSyncExternalStore } from "react";

let open = false;
const listeners = new Set<() => void>();
export const setPalette = (next: boolean) => { open = next; listeners.forEach((fn) => fn()); };
export const openPalette = () => setPalette(true);
export const usePalette = () => useSyncExternalStore((fn) => { listeners.add(fn); return () => { listeners.delete(fn); }; }, () => open);
