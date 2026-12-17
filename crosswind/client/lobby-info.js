// A reply from the old match menu must never lock the new lobby to that
// match's arena or promote a waiting guest to the wrong room.
export function createInfoReader(apply, report, request = fetch) {
  let latest = 0, previous = ''
  return async function refresh(reset = false) {
    const number = ++latest
    if (reset) previous = ''
    let info
    try {
      const response = await request('/api/info', { cache: 'no-store' })
      if (!response.ok) throw new Error('HTTP ' + response.status)
      info = await response.json()
      info.urls = info.urls.filter(url => !url.includes('127.0.0.1'))
    } catch (error) {
      if (number === latest) report(error)
      return
    }
    if (number !== latest) return
    const key = JSON.stringify(info)
    if (key !== previous) {
      apply(info)
      previous = key
    }
  }
}
