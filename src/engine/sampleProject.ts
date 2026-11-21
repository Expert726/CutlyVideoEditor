// Debug only: a project made from sample files bundled in the debug APK
// (android/app/src/debug/assets/samples). Each file covers one hard export case.
import type { Project } from '../types/project';
import { newProject } from '../store/projectStore';

export function sampleProject(): Project {
  const p = newProject();
  return {
    ...p,
    name: 'Test export',
    tracks: {
      video: [
        // 1920x1080 landscape, with audio. Trimmed 0.5s at both ends.
        { id: 's1', kind: 'video', uri: 'asset:///samples/clip1_landscape_audio.mp4', startMs: 500, endMs: 4500, sourceDurationMs: 5000 },
        // 1280x720 with a rotation flag (like a phone video), NO audio track.
        { id: 's2', kind: 'video', uri: 'asset:///samples/clip2_rotated_noaudio.mp4', startMs: 0, endMs: 4000, sourceDurationMs: 4000 },
        // 3024x4032 photo (has to be downsampled), no audio.
        { id: 's3', kind: 'image', uri: 'asset:///samples/photo_portrait.jpg', startMs: 0, endMs: 3000, sourceDurationMs: 3000 },
      ],
      text: [{ id: 't1', text: 'Cutly test export', startMs: 0, endMs: 11000, x: 0, y: 0.6, sizePx: 72, color: '#FFFFFF' }],
      stickers: [],
      audio: [],
    },
  };
}
