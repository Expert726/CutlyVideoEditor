// Public API of the templates feature. Templates: catalog (built-in + online), preview, fill slots, quick edit.
// Only src/app imports this; other features never do (see docs/ARCHITECTURE.md).

export { default as TemplatesScreen } from './screens/TemplatesScreen';
export { default as TemplatePreviewScreen } from './screens/TemplatePreviewScreen';
export { default as TemplateFeedScreen } from './screens/TemplateFeedScreen';
export { default as TemplateFillScreen } from './screens/TemplateFillScreen';
export { default as TemplateEditScreen } from './screens/TemplateEditScreen';
export { default as QuickTemplateScreen } from './screens/QuickTemplateScreen';
export { BUILT_IN_TEMPLATES } from './data/builtIn';
