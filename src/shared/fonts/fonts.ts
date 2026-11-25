import type { FontId } from '@core/project/types';

// Fonts bundled in android/app/src/main/assets/fonts (same files the engine draws with).
// The RN font family name is the file name, so preview text matches the export.

export const FONTS: { id: FontId; label: string }[] = [
  { id: 'default', label: 'Default' },
  { id: 'Sora', label: 'Sora' },
  { id: 'PlayfairDisplay', label: 'Playfair' },
  { id: 'Inter', label: 'Inter' },
  { id: 'Montserrat', label: 'Montserrat' },
  { id: 'DancingScript', label: 'Dancing Script' },
  { id: 'Amiri-Regular', label: 'أميري' },
  { id: 'NotoNastaliqUrdu', label: 'نستعلیق' },
  { id: 'Poppins-Bold', label: 'Poppins' },
  { id: 'Anton-Regular', label: 'Anton' },
  { id: 'BebasNeue-Regular', label: 'Bebas' },
  { id: 'Pacifico-Regular', label: 'Pacifico' },
  { id: 'Lobster-Regular', label: 'Lobster' },
  { id: 'Righteous-Regular', label: 'Righteous' },
  { id: 'AbrilFatface-Regular', label: 'Abril' },
  { id: 'Bungee-Regular', label: 'Bungee' },
  { id: 'GreatVibes-Regular', label: 'Great Vibes' },
  { id: 'PressStart2P-Regular', label: 'Pixel' },
  { id: 'Lalezar-Regular', label: 'لاله‌زار' },
  { id: 'NotoNaskhArabic', label: 'نسخ' },
];

/** RN fontFamily for a FontId ('default' = system font). */
export const fontFamily = (id: FontId | undefined) => (!id || id === 'default' ? undefined : id);
