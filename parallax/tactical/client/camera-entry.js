// Keep the permission request inside a trusted button press. The shortcut
// only opens the same practice setup available from the regular lobby.
export function cameraEntry(motion) {
  const el=id=>document.getElementById(id)
  const button=id=>/** @type {HTMLButtonElement} */ (el(id))
  const form=/** @type {HTMLFormElement} */ (el('match-form'))
  const practice=button('camera-practice')
  const panel=el('camera-entry')
  const start=button('setup-start')
  const query=new URLSearchParams(location.search)
  let side=motion.aimSide

  function choose(value){
    side=value
    for(const hand of ['right','left'])button('setup-'+hand).setAttribute('aria-pressed',String(side===hand))
  }
  function show(){
    choose(motion.aimSide)
    el('setup-label').hidden=panel.hidden=false
    el('rule-label').style.display='none'
    form.hidden=true
    el('setup-name').textContent=el('map-name').textContent
  }
  function dismiss(){
    if(panel.hidden)return
    if(query.has('setup')){
      query.delete('setup')
      const url=new URL(location.href)
      url.searchParams.delete('setup')
      history.replaceState(history.state,'',url)
    }
    el('rule-label').style.removeProperty('display')
    el('setup-label').hidden=panel.hidden=true
    form.hidden=false
  }
  practice.addEventListener('click',event=>{
    event.preventDefault()
    show()
    button('setup-'+side).focus({preventScroll:true})
  })
  button('setup-right').addEventListener('click',()=>choose('right'))
  button('setup-left').addEventListener('click',()=>choose('left'))
  button('setup-back').addEventListener('click',()=>{
    dismiss()
    practice.focus({preventScroll:true})
  })
  start.addEventListener('click',()=>{
    if(practice.disabled||form.inert||panel.hidden)return
    motion.chooseAimSide(side)
    dismiss()
    form.requestSubmit(practice)
  })
  if(query.get('setup')==='1' && window.isSecureContext && query.get('mode')!=='lan' && query.get('mode')!=='trail')show()
  return dismiss
}
