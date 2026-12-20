export const defaults = { name: 'Rookie', level: 4, team: 'auto', quality: 'medium', sensitivity: 1, volume: 0 }
export const key = 'parallax.tactical.preferences.v1'
export function loadPreferences() {
  const prefs = { ...defaults, quality:initialQuality(globalThis.navigator) }
  try {
    const saved = JSON.parse(localStorage.getItem(key))
    if (!saved) return prefs
    if (typeof saved.name === 'string') prefs.name = saved.name.slice(0, 16)
    if (['a', 'b', 'auto'].includes(saved.team)) prefs.team = saved.team
    if (['low', 'medium', 'high'].includes(saved.quality)) prefs.quality = saved.quality
    if (Number.isInteger(saved.level) && saved.level >= 1 && saved.level <= 10) prefs.level = saved.level
    if (Number.isFinite(saved.sensitivity) && saved.sensitivity >= .2 && saved.sensitivity <= 2.5) prefs.sensitivity = saved.sensitivity
    // Sound is a per-page choice. Ignore the volume saved by older builds.
  } catch (err) {
    console.warn('Parallax could not read preferences.', err)
  }
  return prefs
}

// Favor the high pass on Apple Silicon workstations. Existing choices win,
// and the frame budget still cuts post-processing under tracking pressure.
export function initialQuality(device) {
  return device?.hardwareConcurrency >= 10 && /Macintosh/.test(device.userAgent || '') ? 'high' : 'medium'
}

export function previousMode() {
  const mode = new URLSearchParams(location.search).get('mode')
  return mode === 'lan' || mode === 'explore' ? mode : 'solo'
}

export function arenaPicker(picker,arenas,id,select) {
  for (const [key,label] of Object.entries(arenas)){
    const option=document.createElement('option')
    option.value=key
    option.textContent=label
    picker.appendChild(option)
  }
  picker.value=id
  picker.addEventListener('change',()=>{if(picker.value!==id)select(picker.value)})
  picker.addEventListener('focus',()=>{
    const title=document.getElementById('map-name')
    title.style.textDecoration='underline'
    title.style.textUnderlineOffset='.12em'
  })
  picker.addEventListener('blur',()=>document.getElementById('map-name').style.removeProperty('text-decoration'))
}
