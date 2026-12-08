const FIREFOX_REGEX = /firefox|fxios/i;

/**
 * Helper to detect whether the user is on Firefox (Gecko engine).
 */
export function isFirefox(): boolean {
  if (typeof navigator === "undefined") return false;
  return FIREFOX_REGEX.test(navigator.userAgent);
}
