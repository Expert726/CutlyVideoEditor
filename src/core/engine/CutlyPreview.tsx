import React, { useImperativeHandle, useMemo, useRef } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import NativePreview, { Commands } from './native/CutlyPreviewNativeComponent';
import type { Project } from '@core/project/types';

export interface PreviewHandle {
  play(): void;
  pause(): void;
  seekTo(ms: number): void;
  /** true while the user drags a scrubber (Media3 optimises for fast repeated seeks). */
  setScrubbing(on: boolean): void;
}

export interface PreviewStatus {
  positionMs: number;
  durationMs: number;
  playing: boolean;
}

interface Props {
  project: Project;
  style?: StyleProp<ViewStyle>;
  onStatus?: (s: PreviewStatus) => void;
  onEnded?: () => void;
  onError?: (message: string) => void;
  ref?: React.Ref<PreviewHandle>;
}

/** Live preview of the project, rendered natively by Media3 CompositionPlayer. */
export default function CutlyPreview({ project, style, onStatus, onEnded, onError, ref }: Props) {
  const native = useRef<React.ComponentRef<typeof NativePreview>>(null);

  useImperativeHandle(
    ref,
    () => ({
      play: () => native.current && Commands.play(native.current),
      pause: () => native.current && Commands.pause(native.current),
      seekTo: (ms) => native.current && Commands.seekTo(native.current, Math.max(0, Math.round(ms))),
      setScrubbing: (on) => native.current && Commands.setScrubbing(native.current, on),
    }),
    [],
  );

  // Only what the engine reads: renaming the project or touching updatedAt doesn't rebuild the preview.
  const { ratio, export: exp, tracks } = project;
  const projectJson = useMemo(() => JSON.stringify({ ratio, export: exp, tracks }), [ratio, exp, tracks]);

  return (
    <NativePreview
      ref={native}
      style={style}
      projectJson={projectJson}
      onPosition={(e) => onStatus?.(e.nativeEvent)}
      onEnded={() => onEnded?.()}
      onPreviewError={(e) => onError?.(e.nativeEvent.message)}
    />
  );
}
