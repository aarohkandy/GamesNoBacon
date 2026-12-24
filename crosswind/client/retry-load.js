// A place that did not load is asked for again by loading the page afresh, three times, before anybody
// is told. A new page has nothing half-built, no second copy of anything and no failed load kept, and
// it asks again for code as well as files. The count is per address, so that a getting-ready frame
// (kit/first-start.js, same tab) has its own.
const KEY = 'crosswind.reload'
export const TRIES = 3

/** True when the page is being loaded again (say nothing). False when the tries are used up. */
export async function retryLoad(err, { store = () => sessionStorage, page = location, pause = 700 } = {}) {
  const key = KEY + page.search
  try {
    const used = Number(store().getItem(key)) || 0
    if (used >= TRIES) {
      store().removeItem(key)   // "Try again" starts a fresh count
      return false
    }
    store().setItem(key, String(used + 1))
    console.warn(`Load failed, loading again (${used + 1} of ${TRIES}).`, err)
    await new Promise(done => setTimeout(done, pause * (used + 1)))
  } catch {
    return false   // with nowhere to keep the count it could go round for ever
  }
  page.reload()
  return true
}

/** The place is up: the next failure gets all its tries again. */
export function loaded({ store = () => sessionStorage, page = location } = {}) {
  try { store().removeItem(KEY + page.search) } catch { /* nothing was kept */ }
}
