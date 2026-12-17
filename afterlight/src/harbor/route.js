// Green bands are the two safe gaps through loose mooring chains. The third
// leads through the last tram wires before the arcade. Units are metres.
export const channel = [
  { x:-6.3, z:-35, width:10.6 },
  { x:6.4, z:-95, width:10.4 },
  { x:-5.6, z:-153, width:10.4 },
];
export const dock = -195;
export function newCourse() {
  return { x:0,z:8,vx:0,speed:0,steer:0,met:[],pilot:false };
}
export function stepCourse(course,dt,steer,throttle,time) {
  const i = course.met.length;
  const gate = channel[i];
  const distance = course.z-dock;
  const goal = gate?.x ?? 0;
  const slow = distance < 21;
  const setting = slow ? Math.min(4.1,1.8+distance*.22) : 5.6 + throttle*2.45;
  const current = .32*Math.sin(time*.7)+.17*Math.cos(time*.41);
  const guided = course.pilot || !gate;
  if (guided) steer = Math.max(-1, Math.min(1, (goal-course.x)*.36-course.vx*.24-current*.21));
  course.steer += (steer-course.steer)*(1-Math.exp(-dt*4.5));
  course.speed += (setting-course.speed)*(1-Math.exp(-dt*1.75));
  course.vx += (course.steer*4.6+current-course.vx)*(1-Math.exp(-dt*2.6));
  course.x = Math.min(11,Math.max(-11,course.x+dt*course.vx));
  course.z = Math.max(dock,course.z-course.speed*dt);
  if (gate && course.z-7<gate.z) {
    const passed = Math.abs(course.x-gate.x) < gate.width/2 - .86;
    course.met.push(passed);
    return passed ? 'passed' : 'missed';
  }
  if (course.z <= dock) return course.met.filter(Boolean).length >= 2 ? 'clear' : 'ground';
  return 'running';
}

