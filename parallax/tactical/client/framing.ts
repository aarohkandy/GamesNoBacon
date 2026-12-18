import type { TrackingState } from '../../src/tracking'

// The game and the mirror share the same left/right coordinates.
export function framingCue(state:TrackingState) {
  if(state.status==='ambiguous')return ['One player at a time', 'Keep only yourself in the center of the mirror.']
  switch(state.framing){
    case 'right': return ['Move a little right', 'Shift your shoulders toward the outline. Keep facing the screen.']
    case 'left': return ['Move a little left', 'Shift your shoulders toward the outline. Keep facing the screen.']
    case 'closer': return ['Come a little closer', 'Keep your face and both shoulders in the mirror.']
    case 'back': return ['Move back a little', 'Fit your head and both shoulders into the mirror.']
    case 'low': return ['Tilt the camera down', 'Bring your shoulders closer to the middle of the mirror.']
    case 'rest': return ['Lower your hands', 'Let your arms rest at your sides or in your lap.']
    case 'hold': return ['Hold still', 'Look at the center of the screen for one second.']
    default: return ['Center yourself', 'Face the screen with your head and both shoulders in the mirror.']
  }
}
