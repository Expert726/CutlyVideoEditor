import { showAlert } from '@shared/ui/AppAlert';

// Online features (AI tools, template / music downloads) call requireOnline() first.
// Offline features never touch this. No library: a tiny request with a short timeout.

const PROBE_URL = 'https://clients3.google.com/generate_204'; // empty 204 reply, no data sent
const TIMEOUT_MS = 4000;

/** True when the internet is reachable (not just "Wi-Fi connected"). */
export async function isOnline(): Promise<boolean> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(PROBE_URL, { method: 'HEAD', headers: { 'Cache-Control': 'no-cache' }, signal: ctrl.signal });
    return res.status === 204 || res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(t);
  }
}

/** Runs `run` only when online; otherwise tells the user which feature needs internet. */
export async function requireOnline(feature: string, run: () => void): Promise<void> {
  if (await isOnline()) {
    run();
    return;
  }
  showAlert('No internet connection', `${feature} needs internet. Connect to Wi-Fi or mobile data and try again.`);
}
