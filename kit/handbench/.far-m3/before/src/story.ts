import type { Pos } from './world'
import type { UIState } from './ui-types'

export type Conversation = NonNullable<UIState['dialogue']>
export type Destination = Pos & {label:string}
const point=(label:string,x:number,z:number,y=0):Destination=>({x,y,z,label})
export const places={
  pilot:point('Iri Vale',0,6),
  market:point('Toma',-26,-16),
  archive:point('Neri',23,-46),
  ferry:point('Morrow relay',-62,-74),
  garden:point('Sky relay',72,-44,8),
  gate:point('North Gate',0,-92),
}
export type Place=keyof typeof places

export const echoes=[
  [point('Lost property',-12.2,-9.3),'A child’s ticket. Three rides left, and a tiny whale drawn over the price.'],
  [point('Shift change',33,-38),'A voice memo from Neri. “If the city asks, I never gave you the key.”'],
  [point('Postcard',-38,36),'The back reads “You can see the rings from my kitchen now.”'],
  [point('A spare hour',16,-62),'An old tide clock. The thirteenth hour is marked in red.'],
  [point('Sunset shift',-25,-51),'An apprentice rehearses the ferry horn on a chipped ocarina.'],
  [point('Last light',-95,26,3),'A keeper’s log. Someone has been polishing the lamp every night for 28 years.'],
  [point('Turn of the wheel',-62,-38),'In a recording of the fair, one passenger laughs a second before the joke.'],
  [point('Deck seven',-65,-85),'A note from Captain Vale. “Iri, leave the kitchen light on.”'],
  [point('Two horizons',54,-48,12),'A sketch of Eos. Two ships trace the same orbit, a heartbeat apart.'],
  [point('Homeward',90,-61,8),'The last sheet of music on a stand. The return passage is in a different key.'],
] as const

export const flights = {
  market:[[-7,0,-6],[-1,0,-11],[-6,0,-17]],
  ferry:[[-40,0,-72],[-49,0,-74],[-55,0,-74]],
  gate:[[9,0,-79],[1,0,-81],[-5,0,-86],[3,0,-89]],
} as const
export type Flight=keyof typeof flights
type Scene={chapter:string; objective:string; destination:Place; flight?:Flight; line?:Conversation}
const scenes:Scene[]=[
  {chapter:'01   /   Landfall',objective:'Meet the pilot in Arrival Plaza',destination:'pilot',
    line:{speaker:'Iri Vale   /   Harbor pilot',text:'That ferry vanished 28 years ago. Tonight it docked with every light on. My mother was the captain. Will you help me find her?',choices:['I’ll find her','What came back?']}},
  {chapter:'02   /   Interference',objective:'Tag the three drifting surveyors',destination:'market',flight:'market'},
  {chapter:'02   /   Interference',objective:'Find Toma inside the market',destination:'market',
    line:{speaker:'Toma   /   Signal trader',text:'The surveyors were playing the Morrow’s distress call backwards. I pulled a date from the noise. Take it to Neri at the archive.',choices:['Take the recording','Listen to the last words']}},
  {chapter:'03   /   Two tides',objective:'Bring the recording to the archive',destination:'archive',
    line:{speaker:'Neri   /   Archivist',text:'This date is tomorrow. The ferry has been circling a fold in time under the harbor. The captain left a way in. Start with the relay aboard the Morrow.',choices:['Head for the ferry','Ask about the fold']}},
  {chapter:'04   /   Ghost ship',objective:'Clear the surveyors from the ferry pier',destination:'ferry',flight:'ferry'},
  {chapter:'04   /   Ghost ship',objective:'Board the ferry and open its relay',destination:'ferry',
    line:{speaker:'Captain Vale   /   Tide recording',text:'I count forty passengers, and forty sets of lights outside the windows. If anyone hears this, we need a new star to steer by. Use the glasshouse above the city.',choices:['Copy the coordinates']}},
  {chapter:'05   /   Parallax',objective:'Climb to the Sky Garden observatory',destination:'garden',
    line:{speaker:'Eos   /   Observatory',text:'Two signals share a single frequency. A narrow beam can guide the Morrow home. A wide beam will open a passage for every ship lost in the fold. Choose a signal.',choices:['Guide the Morrow','Open the passage']}},
  {chapter:'06   /   The crossing',objective:'Tag the last surveyors at North Gate',destination:'gate',flight:'gate'},
  {chapter:'06   /   The crossing',objective:'Transmit the signal at North Gate',destination:'gate',
    line:{speaker:'Iri Vale   /   Open channel',text:'I can see her on the bridge. You’ve got the signal. I’ll light the way from here.',choices:['Send the signal']}},
]
const extras:Record<number,Conversation>={
  0:{speaker:'Iri Vale   /   Harbor pilot',text:'An empty hull. A warm cup of coffee. And a swarm of surveyors copying her voice. Tag them with your glove to tune out the static.',choices:['Track the signal']},
  2:{speaker:'Morrow   /   Deck recorder',text:'“This is Captain Vale. I can see two ports, but only one has a sky. Tell my daughter I’m almost home.”',choices:['Find the archivist']},
  3:{speaker:'Neri   /   Archivist',text:'Stand in the right place and two distant objects line up. It happens with time, too. Tonight the moon, the ferry, and the port are perfectly aligned.',choices:['Board the Morrow']},
}
export class Story {
  stage=0
  wideBeam=false
  extra=false
  readonly found=new Set<number>()
  readonly tags=new Set<string>()
  get scene():Scene {
    return scenes[this.stage]??{chapter:'Afterglow',destination:'gate',objective:'Explore Port Meridian and collect the hidden echoes'}
  }
  get complete(){return this.stage>=scenes.length}
  get canFollowUp(){return !!extras[this.stage]}
  get line(){return this.extra&&this.canFollowUp?extras[this.stage]:this.scene.line}
  get ending(){
    return this.wideBeam
      ? 'Forty lights come through the mist. Then hundreds more. Harbor bells ring until dawn as ships from a century of storms come home.'
      : 'The Morrow eases into her berth. Iri steps aboard. On the far side of a cabin window, her mother is still holding a warm cup of coffee.'
  }
  get target(){return this.complete?null:places[this.scene.destination]}
  get objective(){
    const key=this.scene.flight
    if(!key) return this.scene.objective
    const n=flights[key].filter((_,i)=>this.tags.has(key+i)).length
    return this.scene.objective+'  ·  '+n+'/'+flights[key].length
  }
  tag(flight:Flight,index:number){
    if(this.scene.flight!==flight || !flights[flight][index])return false
    const before=this.tags.size
    this.tags.add(flight+index)
    if(flights[flight].every((_,i)=>this.tags.has(flight+i)))this.stage++
    return this.tags.size>before
  }
  choose(index:number){
    if(!this.line?.choices[index])return false
    if(!this.extra&&index===1&&this.canFollowUp){
      this.extra=true
      return true
    }
    if(this.scene.destination==='garden')this.wideBeam=index===1
    this.extra=false
    this.stage++
    return true
  }
}
