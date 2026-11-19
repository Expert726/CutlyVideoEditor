import { create } from 'zustand';
import type { Clip, Project, TextItem } from '../types/project';

const uid = () => Math.random().toString(36).slice(2, 10);

export const newProject = (): Project => ({
  version: 1,
  id: uid(),
  name: 'Untitled',
  ratio: '9:16',
  tracks: { video: [], text: [], audio: [] },
  export: { height: 1080, fps: 30 },
  createdAt: Date.now(),
  updatedAt: Date.now(),
});

interface ProjectState {
  project: Project;
  reset: () => void;
  addClips: (clips: Omit<Clip, 'id'>[]) => void;
  removeClip: (id: string) => void;
  trimClip: (id: string, startMs: number, endMs: number) => void;
  upsertText: (t: Omit<TextItem, 'id'> & { id?: string }) => void;
  setExport: (e: Partial<Project['export']>) => void;
}

const touch = (p: Project): Project => ({ ...p, updatedAt: Date.now() });

export const useProject = create<ProjectState>((set) => ({
  project: newProject(),
  reset: () => set({ project: newProject() }),
  addClips: (clips) =>
    set((s) => ({
      project: touch({
        ...s.project,
        tracks: { ...s.project.tracks, video: [...s.project.tracks.video, ...clips.map((c) => ({ ...c, id: uid() }))] },
      }),
    })),
  removeClip: (id) =>
    set((s) => ({
      project: touch({
        ...s.project,
        tracks: { ...s.project.tracks, video: s.project.tracks.video.filter((c) => c.id !== id) },
      }),
    })),
  trimClip: (id, startMs, endMs) =>
    set((s) => ({
      project: touch({
        ...s.project,
        tracks: {
          ...s.project.tracks,
          video: s.project.tracks.video.map((c) => (c.id === id ? { ...c, startMs, endMs } : c)),
        },
      }),
    })),
  upsertText: (t) =>
    set((s) => {
      const id = t.id ?? uid();
      const others = s.project.tracks.text.filter((x) => x.id !== id);
      return { project: touch({ ...s.project, tracks: { ...s.project.tracks, text: [...others, { ...t, id }] } }) };
    }),
  setExport: (e) => set((s) => ({ project: touch({ ...s.project, export: { ...s.project.export, ...e } }) })),
}));
