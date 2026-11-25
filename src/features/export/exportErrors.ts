// Turns engine / save errors into plain words for the user.
// Codes come from ErrorCode in android/.../engine/ExportErrors.kt — keep both in sync.

export type ExportErrorCode =
  | 'FILE_MISSING'
  | 'NO_SPACE'
  | 'CODEC_UNSUPPORTED'
  | 'LOW_MEMORY'
  | 'EXPORT_FAILED'
  | 'EXPORT_SETUP'
  | 'BUSY'
  | 'CANCELLED'
  | 'SAVE_FAILED'
  | 'SAVE_PERMISSION';

export interface FriendlyError {
  code: ExportErrorCode | string;
  title: string;
  message: string;
  details: string; // technical text, for logs / bug reports
}

export function friendlyError(e: unknown): FriendlyError {
  const err = e as { code?: string; message?: string; userInfo?: { clipIndex?: number } } | undefined;
  const code = err?.code ?? 'EXPORT_FAILED';
  const details = String(err?.message ?? e);
  const clip = err?.userInfo?.clipIndex;
  const which = clip != null ? `Clip ${clip + 1}` : 'One of your clips';

  switch (code) {
    case 'FILE_MISSING':
      return { code, details, title: 'A file is missing', message: `${which} can't be found. It may have been deleted or moved. Remove it and add it again.` };
    case 'NO_SPACE':
      return { code, details, title: 'Not enough storage', message: 'Your phone is almost full. Free up some space, or export at 720p, then try again.' };
    case 'CODEC_UNSUPPORTED':
      return { code, details, title: "This phone can't process a clip", message: 'One of your clips uses a format this phone can\'t read or create. Try 720p, or replace clips recorded in 4K / HDR / HEVC.' };
    case 'LOW_MEMORY':
      return { code, details, title: 'Phone ran out of memory', message: 'Close other apps and try again, or export at 720p.' };
    case 'SAVE_PERMISSION':
      return { code, details, title: 'Gallery permission needed', message: 'Allow Cutly to save to your gallery, then try again.' };
    case 'SAVE_FAILED':
      return { code, details, title: "Couldn't save to gallery", message: 'The video was made but could not be saved to your gallery. Check free storage and try again.' };
    case 'BUSY':
      return { code, details, title: 'Export already running', message: 'Wait for the current export to finish.' };
    default:
      return { code, details, title: 'Export failed', message: 'Something went wrong while making your video. Try again, or try 720p.' };
  }
}
