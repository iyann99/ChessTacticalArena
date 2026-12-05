export function vibrate(on, pattern) {
  if (on && typeof navigator !== 'undefined' && navigator.vibrate) { try { navigator.vibrate(pattern); } catch { /* unsupported */ } }
}
