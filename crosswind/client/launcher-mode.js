// Match the private and link-local IPv4 ranges advertised by the LAN server.
// URL.hostname normalizes numeric hosts and excludes the port.
const lanHost = /^(?:10\.\d+|192\.168|172\.(?:1[6-9]|2\d|3[01])|169\.254)\.\d+\.\d+$/

export function launcherMode(location) {
  const explicit = new URLSearchParams(location.search).get('mode')
  if (explicit === 'solo' || explicit === 'lan') return explicit
  return lanHost.test(location.hostname) ? 'lan' : 'solo'
}

export function arenaHref(location, arena, mode) {
  const url = new URL(location.href)
  url.searchParams.set('arena', arena)
  // A map change reloads the app. Carry the selected tab in the URL when
  // needed, so disabling browser storage cannot change the match type.
  if (launcherMode(url) !== mode) url.searchParams.set('mode', mode)
  return url.href
}
