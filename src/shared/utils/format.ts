/** "1.2 MB" / "340 KB" ('' when unknown). */
export const formatSize = (bytes?: number) =>
  !bytes ? '' : bytes > 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1e3))} KB`;
