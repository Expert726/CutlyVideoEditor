// Public API of the editor feature. The video editor: media picker, preview, timeline and every editing tool.
// Only src/app imports this; other features never do (see docs/ARCHITECTURE.md).

export { default as EditorScreen } from './screens/EditorScreen';
export { default as MediaPickerScreen } from './screens/MediaPickerScreen';
