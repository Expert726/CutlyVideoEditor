// Codegen spec for the native preview view (Fabric).
// Kotlin side: android/app/src/main/java/com/cutly/engine/preview/
// Use the wrapper in src/engine/CutlyPreview.tsx, not this file directly.
import {
  codegenNativeCommands,
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';

type PositionEvent = Readonly<{ positionMs: CodegenTypes.Int32; durationMs: CodegenTypes.Int32; playing: boolean }>;
type ErrorEvent = Readonly<{ message: string }>;

export interface NativeProps extends ViewProps {
  /** The whole project (src/core/project/types.ts) as JSON. Changing it rebuilds the preview. */
  projectJson: string;
  /** ~every 100 ms while playing, and after every seek. */
  onPosition?: CodegenTypes.DirectEventHandler<PositionEvent>;
  onEnded?: CodegenTypes.DirectEventHandler<PositionEvent>;
  onPreviewError?: CodegenTypes.DirectEventHandler<ErrorEvent>;
}

type ComponentType = HostComponent<NativeProps>;

interface NativeCommands {
  play: (ref: React.ElementRef<ComponentType>) => void;
  pause: (ref: React.ElementRef<ComponentType>) => void;
  seekTo: (ref: React.ElementRef<ComponentType>, positionMs: CodegenTypes.Int32) => void;
  /** true while the user drags a scrubber: Media3 optimises for many fast seeks. */
  setScrubbing: (ref: React.ElementRef<ComponentType>, enabled: boolean) => void;
}

export const Commands: NativeCommands = codegenNativeCommands<NativeCommands>({
  supportedCommands: ['play', 'pause', 'seekTo', 'setScrubbing'],
});

export default codegenNativeComponent<NativeProps>('CutlyPreview') as ComponentType;
