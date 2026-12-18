/** How long the splash stays at least, from page load: lets its intro animation play out. */
const MIN_VISIBLE_MS = 1100;

/**
 * Fades out and removes the static splash from index.html once the app has
 * painted its first frame, never before `minVisibleMs` after page load.
 */
export function hideSplash(minVisibleMs = MIN_VISIBLE_MS, doc: Document = document) {
  const splash = doc.getElementById("splash");
  if (!splash) return;
  const remove = () => splash.remove();
  const fadeOut = () => {
    splash.classList.add("is-done");
    splash.addEventListener("transitionend", remove, { once: true });
    setTimeout(remove, 600); // no transition (reduced motion, hidden tab): remove anyway
  };
  // Two frames: React's first commit is on screen before the splash starts fading.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => setTimeout(fadeOut, Math.max(0, minVisibleMs - performance.now()))),
  );
}
