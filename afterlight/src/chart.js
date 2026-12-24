
// The chart only reads recorded paths. Conditional choices that haven't been
// taken stay sealed, including the labels of unavailable outcomes.
import { Game } from './engine.js'

const routes = ['pump', 'spire', 'ferry']
const readableZoom = 1
const controlSpace = 64
const routeOf = (id) => routes.find((key) => id.startsWith(key + '-'))
const num = (value) => String(value).padStart(2, '0')
const clamp = (n, min, max) => Math.max(min, Math.min(max, n))
const byDepth = (a, b) => a.chapter - b.chapter || a.time.localeCompare(b.time)
const symbols = {
  close: '<path d="M5 5l14 14M19 5 5 19"/>',
  plus: '<path d="M12 4v16M4 12h16"/>',
  minus: '<path d="M4 12h16"/>',
  pan: '<path d="M12 2v20M2 12h20M9 5l3-3 3 3M5 9l-3 3 3 3m14-6 3 3-3 3M9 19l3 3 3-3"/>',
  scroll: '<rect x="5" y="2" width="14" height="20" rx="7"/><path d="M12 6v4"/>',
  focus: '<circle cx="12" cy="12" r="7.5"/><path d="M12 1v5m0 12v5M1 12h5m12 0h5"/><circle cx="12" cy="12" r="1"/>',
  fit: '<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>',
  next: '<path d="M3 12h17m-6-6 6 6-6 6"/>',
  replay: '<path d="M4 10a8 8 0 1 1 1 7M4 4v6h6"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="1.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  mark: '<path d="m12 2 10 10-10 10L2 12z"/><path fill="currentColor" d="m12 8 4 4-4 4-4-4z"/>',
  hourglass: '<path d="M5 3h14M5 21h14M7 3v4l10 10v4M17 3v4L7 17v4"/>',
  ending: '<path d="m12 2 9 5v10l-9 5-9-5V7zM12 7v10m-4-5h8"/>',
  harbor: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5"/><path d="M12 1v8.5M12 14.5V23M2.5 6.5l7.3 4.2m4.4 2.6 7.3 4.2m-19 0 7.3-4.2m4.4-2.6 7.3-4.2"/>',
  vault: '<path d="M4 3h16v18H4zM8 3v18m3-13h6m-6 4h6m-6 4h3"/>',
}
const icon = (key) => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">${symbols[key]}</svg>`

function element(parent, tag, cls = '', label = '') {
  const el = document.createElement(tag)
  el.className = 'ac-' + cls
  el.textContent = label
  parent.append(el)
  return el
}

function button(parent, cls, name, act, symbol = '') {
  const el = element(parent, 'button', cls)
  el.type = 'button'
  el.title = name
  el.setAttribute('aria-label', name)
  if (symbol) el.innerHTML = icon(symbol)
  el.addEventListener('click', act)
  return el
}

function edgesFor(nodes) {
  const targets = new Set(nodes.map((node) => node.id))
  const result = []
  for (const node of nodes) {
    const seen = new Set()
    for (const {to} of node.choices) {
      if (targets.has(to) && !seen.has(to)) {
        result.push([node.id, to])
        seen.add(to)
      }
    }
  }
  return result
}

// Put the latest possible merge point in the next column. Ordering by incoming
// edges keeps siblings close even if the script files are loaded out of order.
function arrange(nodes, links) {
  const position = new Map()
  const parents = new Map(nodes.map(({id}) => [id, []]))
  const children = new Map(nodes.map(({id}) => [id, []]))
  for (const [a,b] of links) {
    parents.get(b).push(a)
    children.get(a).push(b)
  }
  const pending = new Set([...nodes].sort(byDepth).map((node) => node.id))
  const columns = []
  const order = new Map()
  while (pending.size) {
    let column = [...pending].filter((id) => parents.get(id).every((p) => !pending.has(p)))
    if (!column.length) column = [pending.values().next().value]
    const center = (id) => {
      const assigned = parents.get(id).filter((p) => order.has(p))
      return assigned.reduce((sum,p) => sum + order.get(p) + children.get(p).indexOf(id) / 100, 0) / (assigned.length || 1)
    }
    column.sort((a,b) => center(a) - center(b))
    column.forEach((id,i) => {
      pending.delete(id)
      order.set(id, i - (column.length - 1) / 2)
    })
    columns.push(column)
  }
  // Spread three-way branches across their children's span, preserving
  // the spacing of adjacent nodes when paths later rejoin.
  for (const col of columns.slice(0,-1).reverse()) {
    const preferred = col.map((id) => {
      const targets = children.get(id)
      return targets.length ? targets.reduce((total,c) => total + order.get(c),0) / targets.length : order.get(id)
    })
    if (preferred.every((position,i) => !i || position - preferred[i-1] >= 1)) {
      col.forEach((id,i) => order.set(id,preferred[i]))
    }
  }
  const height = Math.max(...columns.map((col) => col.length),1) * 128
  columns.forEach((col,x) => {
    col.forEach((id) => position.set(id,{x: 98 + x * 203, y: height / 2 + 4 + order.get(id) * 128}))
  })
  return {position, width: columns.length * 203, height: height + 48}
}

// The last two chapters fan into many independent decisions. Pack each
// decision with its direct descendants. Fall back to the DAG for any merges.
function arrangeGroups(nodes, links) {
  const origins = nodes.filter((node) => links.some(([from]) => from === node.id)).sort(byDepth)
  if (origins.length + links.length !== nodes.length) return arrange(nodes,links)
  const position = new Map()
  let y = 0
  const across = Math.min(3, Math.max(origins.length,1))
  const width = across * 410
  const row = 120
  for (let i = 0; i < origins.length; i += across) {
    let height = 0
    origins.slice(i,i + across).forEach((node,j) => {
      const x = j * 410
      const ends = links.filter(([from]) => from === node.id).map(([,to]) => to)
      position.set(node.id, {x:x + 104, y:y + ends.length * row / 2})
      ends.forEach((to,k) => position.set(to, {x:x + 307, y:y + (k + .5) * row}))
      height = Math.max(height, ends.length * row)
    })
    y += height + 52
  }
  if (position.size !== nodes.length) return arrange(nodes,links)
  return {position,width,height:y}
}

// Keep the surrounding chapter gateways visible without drawing all 81
// outcomes at once. The same projection drives the map and its layout tests.
export function chartChapter(nodes, chapter, route) {
  const group = nodes.filter((node) => node.chapter === chapter)
  const useRoutes = chapter >= 5 && group.some((node) => routeOf(node.id))
  const main = group.filter((node) => !useRoutes || routeOf(node.id) === route)
  const ids = new Set(main.map((node) => node.id))
  const before = nodes.filter((node) => node.chapter < chapter && node.choices.some((choice) => ids.has(choice.to)))
  const after = new Set(main.flatMap((node) => node.choices.map((choice) => choice.to)))
  const outside = nodes.filter((node) => node.chapter > chapter && !node.ending && after.has(node.id))
  const visible = [...before,...main,...outside]
  const links = edgesFor(visible)
  const layout = chapter >= 6 ? arrangeGroups(visible,links) : arrange(visible,links)
  return { useRoutes, main, ids, visible, links, layout }
}

// Open at reading size around the selected branch. Only Fit should shrink the
// entire chapter into view. Reserve a strip below the map for its legend.
export function chartCamera(layout, selected, width, height, fitAll = false) {
  const room = Math.max(1,height - controlSpace)
  const fit = Math.max(.08,Math.min((width - 12) / layout.width, (room - 12) / layout.height, 1.28))
  const zoom = fitAll ? fit : Math.max(readableZoom,fit)
  const p = layout.position.get(selected)
  const place = (size, extent, anchor) => {
    const space = size - extent * zoom
    return space >= 0 ? space / 2 : clamp(size / 2 - anchor * zoom, space, 0)
  }
  return {x:layout.width * zoom - width < 70 ? (width - layout.width * zoom) / 2 : place(width,layout.width,p.x), y:place(room,layout.height,p.y + 10), zoom, fit} // a small overflow is shared by both sides, so no label is cut
}

// A direct route can bypass an entire column (e.g. walk past the vault).
// Route the line through free space between the adjacent labels and clocks.
function connector(start, end, position) {
  const mid = (start.x + end.x) / 2
  const move = `M${start.x} ${start.y}`
  if (end.x - start.x <= 210) return move + ` C${mid} ${start.y}, ${mid} ${end.y}, ${end.x} ${end.y}`
  const rows = [...position.values()].filter(p => p.x > start.x && p.x < end.x).map(p => p.y)
  const preferred = (start.y + end.y) / 2
  const clear = y => rows.every(r => y <= r - 48 || y >= r + 72)
  const lanes = [preferred, ...rows.flatMap(y => [y - 48, y + 72])].filter(clear)
  lanes.sort((a,b) => Math.abs(a - preferred) - Math.abs(b - preferred))
  const y = lanes[0]
  return move + ` C${start.x + 70} ${start.y},${start.x + 65} ${y},${start.x + 120} ${y}` +
    ` H${end.x - 120} C${end.x - 65} ${y},${end.x - 70} ${end.y},${end.x} ${end.y}`
}

function drawLines(stage, layout, links, edgeState) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.style.width = layout.width + 'px'
  svg.style.height = layout.height + 'px'
  svg.setAttribute('aria-hidden','true')
  for (const [from,to] of links) {
    const start = layout.position.get(from)
    const end = layout.position.get(to)
    const path = document.createElementNS(svg.namespaceURI, 'path')
    path.setAttribute('d',connector(start,end,layout.position))
    path.setAttribute('class','ac-line ' + edgeState(from,to))
    svg.append(path)
  }
  stage.append(svg)
}

// Arriving at an ending discovers the scene before its final line is read.
// Only the host can confirm completion and resolve that run's bespoke coda.
export function readEnding(node, nodes, completedDecisions, summaryForNode) {
  if (!node.ending || !Object.hasOwn(completedDecisions,node.id)) return null
  const last = completedDecisions[node.id]
  const source = nodes.find(n => n.id === last.id)
  const choice = source?.choices.find(c => c.id === last.choice && c.to === node.id)
  if (!choice) throw new Error('Invalid completed decision for ' + node.id)
  return {summary:summaryForNode(node.id), from:source.id, choice}
}

/** Render the active save's branching record. Returns an idempotent disposer. */
// The forks of a chapter just played: what was taken, what was offered beside it, and why to go back.
export function chapterForks(nodes, history, chapter, known) {
  const index = new Map(nodes.map((node) => [node.id,node]))
  const reader = new Game(nodes)
  const names = {sil:'Sil', teo:'Teo', ines:'Voss'}
  // scenes of this chapter, not yet seen, that lie down one way
  const unseen = (id, found = new Set()) => {
    const node = index.get(id)
    if (node.chapter !== chapter || found.has(id)) return found
    if (!known(id)) found.add(id)
    for (const choice of node.choices) unseen(choice.to,found)
    return found
  }
  const forks = []
  for (const {id, choice} of history) {
    if (!choice) break
    const node = index.get(id)
    const offered = reader.choices.filter((c) => !c.timeout)
    const took = node.choices.find((c) => c.id === choice)
    const left = offered.filter((c) => c.id !== choice)
    if (node.chapter === chapter && left.length) {
      forks.push({id, title:node.title, took:took.timeout ? 'Time ran out' : took.label, left:left.map((c) => {
        const count = unseen(c.to).size
        const who = Object.keys(names).find((name) => (c.bond?.[name] || 0) !== (took.bond?.[name] || 0))
        return {label:c.label, why:count ? `${count} ${count === 1 ? 'scene' : 'scenes'} you have not seen`
          : who ? `${names[who]} would remember it differently` : 'Still there to take'}
      })})
    }
    while (reader.line < reader.node.lines.length) reader.advance()
    reader.choose(choice)
  }
  return forks
}

export function mountChart(container, {
  nodes, history, discoveries, chapters, onClose, onReturnToStory = onClose,
  onReplay, sound, completedDecisions = {}, summaryForNode, finished = 0,
}) {
  const index = new Map(nodes.map((node) => [node.id,node]))
  const passed = new Map(history.map(({id,choice}) => [id,choice]))
  function known(id) {
    if (!Object.hasOwn(discoveries,id) && !passed.has(id)) return false
    return !index.get(id).ending || Object.hasOwn(completedDecisions,id)
  }
  const taken = (id,choice) => discoveries[id]?.includes(choice) || passed.get(id) === choice
  const current = history.at(-1)?.id || 'returns'
  const validChapters = [...new Set(nodes.map((node) => node.chapter))].sort((a,b) => a-b)
  const currentChapter = finished || index.get(current).chapter
  const routeNames = {pump:'Pumps', spire:'Tower', ferry:'Ferry'}
  const existingRoutes = routes.filter((key) => nodes.some(({id}) => routeOf(id) === key))
  const previousFocus = document.activeElement
  const cue = (name) => sound?.cue(name)
  let chapter = currentChapter
  let route = routeOf(current) || existingRoutes.find((key) => known(key + '-entry')) || existingRoutes[0]
  // at a chapter's end the panel opens on its forks; picking a scene on the map turns it back to that scene
  let recapping = Boolean(finished)
  let selected = current
  let layout
  let frameId = 0
  let fitRequested = false
  let x = 0, y = 0, zoom = 1, fit = 1
  let blockClick = false
  const pointers = new Map()
  const targets = new Map()

  const host = element(container,'section','root')
  host.setAttribute('role','dialog')
  host.setAttribute('aria-modal','true')
  host.setAttribute('aria-label',finished ? `End of chapter ${finished}` : 'Story chart')
  if (finished) host.classList.add('ac-finished')
  const head = element(host,'header','head')
  const hgroup = element(head,'div','hgroup')
  const kicker = element(hgroup,'div','kicker')
  const heading = element(hgroup,'h1','heading')
  const routeBar = element(head,'div','routes')
  const done = button(head,'done',finished ? 'Continue' : 'Close story chart',onClose,finished ? 'next' : 'close')
  element(done,'span','esc','Esc')
  const viewport = element(host,'div','viewport')
  const field = element(viewport,'div','field')
  const stage = element(field,'div','stage')
  stage.setAttribute('role','group')
  stage.setAttribute('aria-label','Scene map. Arrow keys move between scenes. Plus and minus zoom. Zero fits the chapter.')
  const legend = element(viewport,'div','legend')
  for (const [style, label] of [['on','This run'],['seen','Discovered'],['lost','Unseen']]) {
    element(legend,'span',style,label)
  }
  const guide = element(viewport,'div','guide')
  const touch = window.matchMedia('(pointer: coarse)').matches
  for (const [key,label] of [['pan','Drag to pan'],[touch ? 'plus' : 'scroll',touch ? 'Pinch to zoom' : 'Scroll to zoom']]) {
    element(guide,'span','gesture',label).insertAdjacentHTML('afterbegin',icon(key))
  }
  const tools = element(viewport,'div','tools')
  button(tools,'icon','Zoom out (−)',() => scale(zoom / 1.24),'minus')
  button(tools,'icon','Zoom in (+)',() => scale(zoom * 1.24),'plus')
  button(tools,'icon','Fit chapter (0)',() => center(true),'fit')
  button(tools,'icon','Return to current scene (Home)',() => visit(current),'focus')
  const detail = element(host,'aside','detail')
  detail.setAttribute('aria-live','polite')
  const tabs = element(host,'nav','tabs')
  tabs.setAttribute('aria-label','Chapters')

  function renderCamera() {
    const limit = 62
    x = clamp(x,limit - layout.width * zoom,field.clientWidth - limit)
    y = clamp(y,limit - layout.height * zoom,field.clientHeight - limit)
    stage.style.transform = `translate3d(${x}px,${y}px,0) scale(${zoom})`
    stage.style.setProperty('--ac-zoom',String(zoom))
    stage.classList.toggle('ac-overview',zoom < .82)
    stage.classList.toggle('ac-distant',zoom < .42)
    field.style.backgroundPosition = `${x}px ${y}px`
    field.style.backgroundSize = `${Math.max(24, 42 * zoom)}px ${Math.max(24, 42 * zoom)}px`
  }
  function scale(value, ax = field.clientWidth / 2, ay = field.clientHeight / 2) {
    fitRequested = false
    const ratio = clamp(value, Math.min(.45,fit), 2.3) / zoom
    x = ax + (x - ax) * ratio
    y = ay + (y - ay) * ratio
    zoom *= ratio
    renderCamera()
  }
  function center(fitAll = false) {
    fitRequested = fitAll
    const w = field.clientWidth, h = field.clientHeight
    if (!w || !h) return
    ;({x,y,zoom,fit} = chartCamera(layout,selected,w,h,fitAll))
    renderCamera()
  }
  function edgeState(a,b) {
    const choices = index.get(a).choices.filter((choice) => choice.to === b)
    if (choices.some((choice) => choice.id === passed.get(a))) return 'ac-active'
    if (choices.some((choice) => taken(a,choice.id))) return 'ac-discovered'
    return ''
  }

  function visit(id) {
    const next = index.get(id)
    const change = next.chapter !== chapter || (next.chapter >= 5 && routeOf(id) !== route)
    if (change || !targets.has(id)) {
      chapter = next.chapter
      route = routeOf(id) || route
      draw(id)
    } else {
      select(id, true)
    }
  }
  function keepMarkerVisible(id) {
    const p = layout.position.get(id)
    const w = field.clientWidth
    const h = field.clientHeight - controlSpace
    if (x + p.x * zoom < 88 * zoom || x + p.x * zoom > w - 88 * zoom ||
        y + p.y * zoom < 44 * zoom || y + p.y * zoom > h - 67 * zoom) {
      x = w / 2 - p.x * zoom
      y = h / 2 - (p.y + 12) * zoom
      renderCamera()
    }
  }
  // Native Tab focus cannot scroll an overflow-clipped, transformed map.
  // Leave pointer focus alone so pressing a marker never moves a drag target.
  stage.addEventListener('focusin', event => {
    const marker = targets.get(selected)
    if (event.target === marker && marker.matches(':focus-visible')) keepMarkerVisible(selected)
  })
  function select(id, reveal = false) {
    const old = targets.get(selected)
    if (old) {
      old.setAttribute('aria-pressed','false')
      old.tabIndex = -1
    }
    selected = id
    const target = targets.get(id)
    target.setAttribute('aria-pressed','true')
    target.tabIndex = 0
    if (reveal) {
      if (zoom < readableZoom) center()
      else keepMarkerVisible(id)
      target.focus({preventScroll:true})
    }
    const node = index.get(id)
    const visible = known(id)
    detail.replaceChildren()
    detail.scrollTop = 0
    detail.classList.remove('ac-more')
    if (recapping) { recap(); more(); return }
    // an enamel plate, never a picture: the scene's name, hour and place
    const shot = element(detail,'div','shot')
    if (visible) {
      shot.classList.add('ac-plate')
      element(shot,'h2','title',node.title)
      element(shot,'div','place',`${node.time}  ·  ${node.place}`)
    } else {
      shot.classList.add('ac-sealed')
      shot.innerHTML = icon('lock')
    }
    const info = element(detail,'div','info')
    const isHere = id === current
    const tag = node.ending && visible ? 'Last completed'
      : isHere ? 'Current scene' : !visible ? 'Unseen' : passed.has(id) ? 'This run' : 'Discovered'
    element(info,'div','meta', `${tag}  /  ${node.ending ? 'Ending' : 'Ch. ' + num(node.chapter)}`)
    if (!visible) element(info,'h2','title',node.ending ? 'Unknown ending' : 'Unknown scene')
    if (visible) {
      if (node.ending) {
        const {summary, from, choice} = readEnding(node,nodes,completedDecisions,summaryForNode)
        element(info,'p','synopsis',summary)
        const choices = element(info,'div','decisions')
        element(choices,'h3','list-title','Final decision')
        const label = choice.timeout ? 'Time ran out · ' + choice.label : choice.label
        const next = button(choices,'choice',label,() => visit(from),choice.timeout ? 'hourglass' : 'mark')
        next.title = 'Review ' + index.get(from).title
        if (passed.get(from) === choice.id) next.classList.add('ac-traveled')
        element(next,'span','choice-name',label)
        next.insertAdjacentHTML('beforeend',icon('next'))
      }
      if (node.choices.length) {
        const explored = node.choices.filter((c) => taken(id,c.id))
        const untried = node.choices.length - explored.length
        const group = element(info,'div','decisions')
        element(group,'h3','list-title','Choices made')
        if (!explored.length) element(group,'p','note','No choice recorded yet.')
        for (const choice of explored) {
          const active = choice.id === passed.get(id)
          const label = choice.timeout ? 'Time ran out' : choice.label
          // A given choice can have different results on different runs.
          const destination = index.get(choice.to)
          const sameLabel = explored.some((c) => c !== choice && c.label === choice.label)
          const result = sameLabel && known(choice.to) ? destination.title : ''
          const name = result ? label + ' · ' + result : label
          const next = button(group,'choice',name,() => visit(choice.to),choice.timeout ? 'hourglass' : 'mark')
          if (active) next.classList.add('ac-traveled')
          const text = element(next,'span','choice-name',label)
          if (result) element(text,'span','result',result)
          next.insertAdjacentHTML('beforeend',icon('next'))
        }
        if (untried) element(group,'p','unseen', `${untried} unexplored ${untried === 1 ? 'path' : 'paths'}`)
      }
    } else {
      const unfinished = node.ending && (isHere || Object.hasOwn(discoveries,id))
      element(info,'p','note',unfinished ? 'Finish reading this ending to reveal its record.'
        : 'Follow another path to uncover this part of the story.')
    }
    const actions = element(detail,'div','actions')
    if (finished) onward(actions)
    if (node.chapter !== chapter) {
      const view = button(actions,'goto','View chapter ' + num(node.chapter),() => visit(id),'next')
      element(view,'span','cta-label','View chapter ' + num(node.chapter))
    }
    if (visible && !(finished && isHere) || isHere && !finished || (node.ending && Object.hasOwn(discoveries,id))) {
      const play = button(actions,'play', isHere ? 'Return to story' : 'Replay scene', isHere ? onReturnToStory : () => onReplay(id), isHere ? 'next' : 'replay')
      element(play,'span','cta-label',isHere ? 'Return to story' : 'Replay scene')
    }
    more()
  }
  // at a chapter's end the panel says so while there is still something under the fold
  function more() {
    const info = finished && detail.querySelector('.ac-info')
    if (info) detail.classList.toggle('ac-more', info.scrollHeight - info.clientHeight - info.scrollTop > 4)
  }
  function onward(actions) {
    const go = button(actions,'play','Continue',onClose,'next')
    go.classList.add('ac-onward')
    element(go,'span','cta-label','Continue')
  }
  function recap() {
    const shot = element(detail,'div','shot')
    shot.classList.add('ac-plate')
    element(shot,'h2','title',chapters[finished])
    element(shot,'div','place',`End of chapter ${finished}`)
    const info = element(detail,'div','info')
    const forks = chapterForks(nodes,history,finished,known)
    if (!forks.length) element(info,'p','note','Nothing in this chapter was yours to decide.')
    for (const fork of forks) {
      const group = element(info,'div','fork')
      element(group,'h3','list-title',fork.title)
      element(group,'p','took',fork.took)
      for (const other of fork.left) {
        const back = button(group,'left',`Go back to ${fork.title}. Not taken: ${other.label}. ${other.why}`,() => onReplay(fork.id),'replay')
        const text = element(back,'span','choice-name',other.label)
        element(text,'span','result',other.why)
      }
    }
    onward(element(detail,'div','actions'))
  }
  function draw(preferred = '') {
    const returnFocus = document.activeElement
    const focusTab = tabs.contains(returnFocus)
    const focusRoute = routeBar.contains(returnFocus)
    const projection = chartChapter(nodes,chapter,route)
    const { useRoutes, main, ids, visible, links } = projection
    layout = projection.layout
    kicker.textContent = `Story chart   /   ${num(chapter)}   ·   ${main.filter((node) => known(node.id)).length} of ${main.length} ${chapter === 7 ? 'endings' : 'scenes'}`
    heading.textContent = main.some((node) => known(node.id)) ? chapters[chapter] : chapter === 7 ? 'Endings' : 'Chapter ' + num(chapter)
    tabs.replaceChildren()
    for (const n of validChapters) {
      const chapterNodes = nodes.filter((node) => node.chapter === n)
      const count = chapterNodes.filter((node) => known(node.id)).length
      const name = count ? chapters[n] : n === 7 ? 'Endings' : 'Unseen'
      const tab = button(tabs,'tab',`Chapter ${n} · ${name} (${count}/${chapterNodes.length})`,() => { chapter = n; draw() })
      tab.setAttribute('aria-current',chapter === n ? 'step' : 'false')
      tab.classList.toggle('ac-visited',count > 0)
      element(tab,'span','number',num(n))
      element(tab,'span','chapter',name)
      tab.style.setProperty('--ac-progress', (count / chapterNodes.length * 100) + '%')
    }
    routeBar.replaceChildren()
    routeBar.hidden = !useRoutes
    if (useRoutes) existingRoutes.forEach((key,i) => {
      const label = known(key + '-entry') ? routeNames[key] : 'Route ' + (i + 1)
      const el = button(routeBar,'route',label,() => { route = key; draw() })
      el.setAttribute('aria-pressed',String(route === key))
      el.textContent = label
    })
    stage.replaceChildren()
    targets.clear()
    drawLines(stage,layout,links,edgeState)
    for (const node of visible) {
      const {id} = node
      const p = layout.position.get(id)
      const seen = known(id)
      const label = seen ? node.title : node.ending ? 'Unknown ending' : 'Unknown scene'
      const marker = button(stage,'node',label,() => { recapping = false; select(id) })
      targets.set(id,marker)
      marker.tabIndex = -1
      marker.setAttribute('aria-pressed','false')
      marker.classList.add(passed.has(id) ? 'ac-run' : seen ? 'ac-known' : 'ac-unknown')
      if (current === id) marker.classList.add('ac-current')
      marker.style.left = p.x + 'px'
      marker.style.top = p.y + 'px'
      const meta = node.chapter !== chapter ? 'CH. ' + num(node.chapter) : seen && node.time
      if (meta) element(marker,'span','node-time',meta)
      const source = element(marker,'span','glyph')
      const landmark = ['harbor','vault'].includes(node.interaction) ? node.interaction : 'mark'
      source.innerHTML = icon(!seen ? 'lock' : node.ending ? 'ending' : node.seconds ? 'hourglass' : landmark)
      if (seen) element(marker,'span','node-label',node.title)
    }
    const best = [...history].reverse().find((entry) => ids.has(entry.id))
    const fallback = main.find((node) => known(node.id)) || main[0]
    select(preferred || best?.id || fallback.id)
    center()
    if (focusTab) tabs.querySelector('[aria-current="step"]').focus({preventScroll:true})
    if (focusRoute) routeBar.querySelector('[aria-pressed="true"]').focus({preventScroll:true})
    if (!focusRoute && !focusTab && returnFocus && !returnFocus.isConnected) targets.get(selected).focus({preventScroll:true})
  }

  function onKey(event) {
    event.stopPropagation()
    if (event.ctrlKey || event.altKey || event.metaKey) return
    const key = event.key
    // at a chapter's end these read the list, unless the player has gone over to the map
    const list = finished && !viewport.contains(document.activeElement) && detail.querySelector('.ac-info')
    const step = list && {ArrowDown:64, ArrowUp:-64, PageDown:list.clientHeight * .8, PageUp:-list.clientHeight * .8,
      End:list.scrollHeight, Home:-list.scrollHeight}[key]
    if (key === 'Escape') onClose()
    else if (step) list.scrollBy({top:step})
    else if (key === '0') center(true)
    else if (key === 'Home') visit(current)
    else if (key === '+' || key === '=') scale(zoom * 1.2)
    else if (key === '-') scale(zoom / 1.2)
    else if (key === 'Tab') {
      const buttons = host.querySelectorAll('button:not([disabled])')
      const first = buttons[0], last = buttons[buttons.length - 1]
      if (event.shiftKey && document.activeElement === first) last.focus()
      else if (!event.shiftKey && document.activeElement === last) first.focus()
      else return
    } else if (key.startsWith('Arrow')) {
      const {x:cx,y:cy} = layout.position.get(selected)
      const horizontal = key === 'ArrowRight' || key === 'ArrowLeft'
      const sign = key === 'ArrowRight' || key === 'ArrowDown' ? 1 : -1
      let best, limit = Infinity
      for (const [id,p] of layout.position) {
        const delta = (horizontal ? p.x - cx : p.y - cy) * sign
        if (delta <= 0) continue
        const cost = delta + 2 * Math.abs(horizontal ? p.y - cy : p.x - cx)
        if (cost < limit) { limit = cost; best = id }
      }
      if (best) select(best,true)
    } else return
    event.preventDefault()
  }

  // Capture drags on the original target so taps retain button semantics.
  const pointerSpan = () => {
    const [a,b] = pointers.values()
    return Math.hypot(a.x - b.x,a.y - b.y)
  }
  field.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return
    const {clientX:x,clientY:y,pointerId:id} = event
    if (!pointers.size) blockClick = false
    pointers.set(id, {x,y,firstX:x,firstY:y})
    event.target.setPointerCapture(id)
    field.classList.add('ac-grabbing')
  })
  field.addEventListener('pointermove', (event) => {
    const prev = pointers.get(event.pointerId)
    if (!prev) return
    const span = pointers.size === 2 && pointerSpan()
    const dx = event.clientX - prev.x
    const dy = event.clientY - prev.y
    prev.x = event.clientX
    prev.y = event.clientY
    if (Math.hypot(prev.x - prev.firstX,prev.y - prev.firstY) > 5) blockClick = true
    if (span) {
      const rect = field.getBoundingClientRect()
      const [a,b] = pointers.values()
      scale(zoom * pointerSpan() / span, (a.x + b.x) / 2 - rect.left,(a.y + b.y) / 2 - rect.top)
      blockClick = true
    } else if (blockClick) {
      x += dx
      y += dy
      renderCamera()
    }
  })
  const release = (event) => {
    pointers.delete(event.pointerId)
    if (!pointers.size) field.classList.remove('ac-grabbing')
  }
  field.addEventListener('pointerup',release)
  field.addEventListener('pointercancel',release)
  field.addEventListener('lostpointercapture',release)
  field.addEventListener('click',(event) => {
    if (blockClick && event.detail) {
      event.preventDefault()
      event.stopPropagation()
    }
    blockClick = false
  },true)
  field.addEventListener('wheel',(event) => {
    event.preventDefault()
    const rect = field.getBoundingClientRect()
    if (event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
      x -= event.deltaX || event.deltaY
      renderCamera()
    } else {
      const speed = event.deltaMode === 1 ? .06 : .0026
      scale(zoom * Math.exp(-event.deltaY * speed),event.clientX - rect.left,event.clientY - rect.top)
    }
  },{passive:false})
  host.addEventListener('pointerover',(event) => {
    const button = event.target.closest('button')
    if (button && !pointers.size && !button.contains(event.relatedTarget)) cue('hover')
  })
  host.addEventListener('click',(event) => {
    event.stopPropagation()
    if (event.target.closest('button')) cue('select')
  })
  detail.addEventListener('scroll',more,{capture:true,passive:true})
  const observer = new ResizeObserver(() => {
    cancelAnimationFrame(frameId)
    frameId = requestAnimationFrame(() => { center(fitRequested); more() })
  })
  // the chapter just ended, not the first scene of the next one
  draw(finished ? [...history].reverse().find(({id}) => index.get(id).chapter === finished)?.id : current)
  observer.observe(field)
  window.addEventListener('keydown',onKey,true)
  ;(detail.querySelector('.ac-onward') || done).focus({preventScroll:true})
  return () => {
    cancelAnimationFrame(frameId)
    observer.disconnect()
    window.removeEventListener('keydown',onKey,true)
    host.remove()
    if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({preventScroll:true})
  }
}
