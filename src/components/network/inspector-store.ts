import { createStore, useStore } from "@/lib/store";

/**
 * Whether the request inspector drawer is open under the app (wide screens).
 * On phones the inspector is part of the app sheet's Network view instead
 * (see `app-sheet-store.ts`).
 */
export const inspectorOpenStore = createStore(false);

export function setInspectorOpen(open: boolean) {
  inspectorOpenStore.set(open);
}

export function useIsInspectorOpen(): boolean {
  return useStore(inspectorOpenStore);
}

/**
 * The drawer's height in pixels once someone has resized it, or `null` for
 * the default height. Kept outside the drawer so it survives closing it.
 */
export const inspectorHeightStore = createStore<number | null>(null);

export function setInspectorHeight(height: number | null) {
  inspectorHeightStore.set(height);
}

export function useInspectorHeight(): number | null {
  return useStore(inspectorHeightStore);
}
