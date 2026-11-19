import { NativeEventEmitter, NativeModules } from 'react-native';
import type { Project } from '../types/project';

const { VideoEngine } = NativeModules as {
  VideoEngine: {
    export(projectJson: string): Promise<string>; // resolves with output file path
    cancel(): void;
  };
};

if (!VideoEngine) {
  throw new Error('VideoEngine native module not found. Did you add VideoEnginePackage() in MainApplication.kt and rebuild?');
}

const emitter = new NativeEventEmitter(NativeModules.VideoEngine);

/** Renders the project to an .mp4 in the app cache. Returns the file path. */
export async function exportProject(project: Project, onProgress?: (percent: number) => void): Promise<string> {
  const sub = emitter.addListener('VideoEngineProgress', (e: { progress: number }) => onProgress?.(e.progress));
  try {
    return await VideoEngine.export(JSON.stringify(project));
  } finally {
    sub.remove();
  }
}

export const cancelExport = () => VideoEngine.cancel();
