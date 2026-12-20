function renderLAN(id, server, ARENAS, mapId, element, together) {
  const host = document.getElementById(id)
  host.replaceChildren()
  if (!server.lan) {
    host.innerHTML = 'In Play Arcade, return to the library and select Host on LAN. If running from source, restart Parallax with <code>npm run lan</code>.'
    return
  }
  if (!together && server.map) {
    const count = server.players === 1 ? '1 player' : server.players + ' players'
    host.append(element('b', ARENAS[server.map] + '  ·  ' + count + '  ·  Level ' + server.level, 'room-info'))
    if (server.map !== mapId) host.append(element('p', 'Switch arenas to join the active match. Your callsign and team will carry over.'))
  }
  // A disconnected interface can have a self-assigned address that
  // the Mac guest cannot join. Prefer a usable Wi-Fi link for the invite.
  const wifi=server.urls.filter(url=>!url.startsWith('http://169.254.'))
  if (wifi.length) {
    host.append(element('p', 'Share on the same Wi-Fi. For camera play, paste the link into Join Parallax.command on the guest Mac. For keyboard play, open it directly.'))
  }
  else if (server.urls.length) host.append(element('p', 'Keyboard only. Connect to a private Wi-Fi network for guest camera play.'))
  for (const base of wifi.length ? wifi : server.urls) {
    const invite = new URL(base)
    invite.searchParams.set('arena', together ? mapId : server.map || mapId)
    invite.searchParams.set('mode', together ? 'trail' : 'lan')
    const url = invite.href
    const row = element('div', '', 'address')
    const address = element('code', url)
    const copy = element('button', 'Copy')
    copy.type = 'button'
    copy.addEventListener('click', async () => {
      // LAN addresses use HTTP. Browsers may only expose clipboard.writeText on localhost.
      try {
        if (!navigator.clipboard) throw new Error('Clipboard unavailable')
        await navigator.clipboard.writeText(url)
        copy.textContent = 'Copied'
      } catch {
        const range = document.createRange()
        range.selectNodeContents(address)
        const selection = window.getSelection()
        selection.removeAllRanges()
        selection.addRange(range)
        copy.textContent = /mac/i.test(navigator.platform) ? 'Press ⌘C' : 'Press Ctrl+C'
      }
      setTimeout(() => { copy.textContent = 'Copy' }, 2250)
    })
    row.append(address, copy)
    host.append(row)
  }
  if (!server.urls.length) host.append(element('p', 'No network address detected. Connect to a local network and refresh this page.'))
}

export function updateParty({mode,explore,crew,together,server,tour,mapId,arenas},{element,button,setText,show}) {
  show('explore-party',explore && (server.lan || together))
  button('explore-alone').setAttribute('aria-pressed',String(!together))
  button('explore-together').setAttribute('aria-pressed',String(together))
  show('expedition-description',!crew)
  setText('expedition-city',tour.name+(crew?' · Up to 4 explorers':' · Free exploration'))
  show('lan-guide',mode==='lan'||crew)
  for(const id of ['lan-guide','pause-lan'])renderLAN(id,server,arenas,mapId,element,crew)
}
