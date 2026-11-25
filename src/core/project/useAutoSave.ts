import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useProject } from './projectStore';
import { saveDraftJson } from '@core/engine/VideoEngine';
import type { Project } from './types';

const DELAY_MS = 800;

/**
 * Draft auto-save while the Editor is open: 800 ms after the last edit, and right away when the
 * Editor closes or the app goes to the background. Empty projects (no clips) are not saved.
 * Every field of the project JSON is saved as-is, so new tools need nothing extra here.
 */
export function useAutoSave() {
  const pending = useRef<Project | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const flush = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      const p = pending.current;
      pending.current = null;
      if (p && p.tracks.video.length > 0) {
        saveDraftJson(JSON.stringify(p)).catch((e) => console.warn('[draft] save failed', e?.message ?? e));
      }
    };
    const unsub = useProject.subscribe((s, prev) => {
      if (s.project === prev.project) return;
      pending.current = s.project;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, DELAY_MS);
    });
    pending.current = useProject.getState().project;
    timer.current = setTimeout(flush, DELAY_MS);
    const app = AppState.addEventListener('change', (st) => st !== 'active' && flush());
    return () => {
      unsub();
      app.remove();
      flush();
    };
  }, []);
}
