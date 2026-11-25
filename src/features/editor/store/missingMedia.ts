import { create } from 'zustand';

/** Media files of the open project that can't be opened (deleted / moved). UI state, not saved. */
interface MissingState {
  uris: Set<string>;
  set: (uris: string[]) => void;
  resolve: (uri: string) => void;
}

export const useMissingMedia = create<MissingState>((set) => ({
  uris: new Set(),
  set: (uris) => set({ uris: new Set(uris) }),
  resolve: (uri) => set((s) => {
    const next = new Set(s.uris);
    next.delete(uri);
    return { uris: next };
  }),
}));
