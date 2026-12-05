// screen.orientation.lock only works in fullscreen on Android Chrome; elsewhere the CSS layouts + overlay are the fallback.
export async function applyOrientation(mode) {
  const o = screen.orientation;
  if (!o || !o.lock) return false;
  try {
    if (mode === 'auto') { o.unlock(); return true; }
    await o.lock(mode === 'landscape' ? 'landscape' : 'portrait');
    return true;
  } catch { return false; }
}
export const isPortrait = () => matchMedia('(orientation: portrait)').matches;
