// Template catalog types + categories (shared by the Templates feature and "Save as template").

export const TEMPLATE_CATEGORIES = [
  { id: 'nobg', name: 'Auto Cutout' },
  { id: 'advanced', name: 'Advanced' },
  { id: 'islamic', name: 'Islamic' },
  { id: 'pakistan', name: 'Pakistan' },
  { id: 'celebrations', name: 'Celebrations' },
  { id: 'days', name: 'World Days' },
  { id: 'eid', name: 'Eid' },
  { id: 'wedding', name: 'Wedding' },
  { id: 'birthday', name: 'Birthday' },
  { id: 'travel', name: 'Travel' },
  { id: 'love', name: 'Love' },
  { id: 'trending', name: 'Trending' },
  { id: 'other', name: 'Other' },
] as const;


/** One Firestore `templates` document (also the shape of src/features/templates/data/templates.json). */
export interface TemplateEntry {
  id: string;
  name: string;
  category: string;
  ratio: string;
  durationMs: number;
  slotCount: number;
  premium: boolean;
  coverUrl: string;
  previewUrl: string;
  packageUrl: string;
  sizeBytes: number;
  version: number;
  order: number;
  createdAt?: string;
  published?: boolean;
}
