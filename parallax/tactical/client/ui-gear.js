import { GEAR } from '../shared/gear.js'

// Each arena item uses the same emblem on the shop, readout and match feed.
// The negative spaces keep the marks legible even in the 16 px feed.
const emblems = {
  pulse: `
    <path d="M16 28h37l10-12 8 0 8 17L91 3h9l9 25h55l-5 7h-56l-8-19-12 33h-9l-9-21-8 7H21z"/>
    <path opacity=".55" d="M44 20h8l-3 5h-8zM120 40h22l-5 5h-22zM94 46h18l-5 6H89z"/>
  `,
  gust: `
    <path d="M12 18h85l13-12h31l-32 27H78l9-8H21zm17 13h39l-9 8H38z"/>
    <path opacity=".58" d="M131 21h37l-11 9h-37zm-18 15h32l-10 9h-33zm-38 0h29L82 55H53z"/>
  `,
  vector: `
    <path d="m29 7 31 23-31 23h21l31-23L50 7zm36 0 31 23-31 23h21l31-23L86 7z"/>
    <path opacity=".65" d="m103 7 31 23-31 23h21l31-23-31-23z"/>
  `,
  prism: `
    <path d="M89 2 53 53h74L93 2zm2 14 21 29H70z"/>
    <path d="M13 32h53l-5 7H21zm101-9 40-14 12 3-46 17zm10 9h43l-6 6h-33z"/>
    <path opacity=".55" d="M132 42h23l10 11-27-4zM83 41l8-14 9 14z"/>
  `,
  armor: `
    <path d="m90 2 31 10-4 24-27 22-27-22-4-24zm0 8L68 17l3 15 19 16 19-16 3-15z"/>
    <path d="m90 16 15 5-2 8-13 11-13-11-2-8z"/>
    <path opacity=".6" d="M20 15h33l2 9H30zm15 14h21l2 9h-9zm125-14h-33l-2 9h25zm-15 14h-21l-2 9h9z"/>
  `,
}

/** @param {string} id */
export function gearIcon(id) {
  if (!Object.hasOwn(emblems, id)) throw new RangeError(`Unknown equipment icon: ${id}`)
  return `<svg viewBox="0 0 180 60" fill="currentColor" fill-rule="evenodd" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">${emblems[id]}</svg>`
}

export function createTagReadout() {
  const line = document.createElement('small')
  return (me, queued, done) => {
    if (me.alive || queued || !me.killBy) {
      if (line.parentElement) line.remove()
      return
    }
    const panel = document.getElementById(done ? 'banner' : 'spectating')
    const hits = me.hitsTaken && me.hitsTaken + (me.hitsTaken === 1 ? ' hit taken' : ' hits taken')
    const detail = ['Tagged by ' + me.killBy, GEAR[me.killGun]?.name, hits].filter(Boolean).join(' · ')
    if (line.textContent !== detail) line.textContent = detail
    if (line.parentElement !== panel) panel.append(line)
  }
}
