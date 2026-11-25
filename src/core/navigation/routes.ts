import type { ExportedVideo } from '@core/exports/library';
import type { TemplateEntry } from '@core/templates/types';

// Every screen of the app and its params. Features navigate by these names only, so no
// feature has to import another feature's screens.

/** Which locked feature opened the Paywall (highlighted there). */
export type PaywallReason = 'export4k' | 'filters' | 'template' | undefined;

export type RootStackParamList = {
  Tabs: undefined;
  MediaPicker: undefined;
  Editor: undefined;
  Export: undefined;
  /** Cutly Pro; `reason` highlights the locked feature the user tapped. */
  Paywall: { reason?: PaywallReason } | undefined;
  /** Templates: T2 preview (catalog entry) → T3 add media → T4 quick edit. */
  TemplatePreview: { entry: TemplateEntry };
  TemplateFill: undefined;
  TemplateEdit: undefined;
  Settings: undefined;
  Drafts: undefined;
  Onboarding: undefined;
  SignIn: undefined;
  Exports: undefined;
  ExportPlayer: { video: ExportedVideo; videos?: ExportedVideo[] };
};
