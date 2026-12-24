// A failed load is never a dead end. The shared people kit remembers a file that failed, so the sure way to
// try again is a fresh page: once by itself, and after that only when the player asks.
const KEY = 'parallax.reloaded'

/** True when the page is now reloading for its one retry by itself. */
export function retryByReload(page) {
  try {
    if (page.sessionStorage.getItem(KEY)) return false
    page.sessionStorage.setItem(KEY, '1')
  } catch {
    // With nowhere to remember it, reloading could go on forever.
    return false
  }
  page.location.reload()
  return true
}

/** Loaded: the next failure gets its own retry. */
export function loadedFine(page) {
  try { page.sessionStorage.removeItem(KEY) } catch { /* nothing was remembered */ }
}
