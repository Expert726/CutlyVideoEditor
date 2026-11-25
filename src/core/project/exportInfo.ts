/** One line about the chosen export size. */
export function resolutionNote(h: number): string {
  if (h >= 1440) return 'Very sharp. Needs a phone that can record this size; otherwise Cutly saves the largest size your phone supports.';
  if (h === 1080) return 'Full HD: sharp, good for every app';
  if (h === 720) return 'HD: smaller file, faster export';
  return 'Small file for quick sharing';
}
