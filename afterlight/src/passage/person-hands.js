import { Color, Vector3 } from 'three';

// Measurements below are millimetres in the hand's own frame. The two
// wrists have different resting orientations, with the thumb on the radial
// side and the fingernails on the back of each hand.
export function hands({joint,vertex,count,join,triangles,bones,pivots,low,armScale}) {
  const gestures = [];
  function hand(look,{wrist,side,elbow}) {
    const raised = side < 0;
    const center = pivots[wrist];
    const reach = raised ? new Vector3(.91,-.23,.34) : new Vector3(.1,-.965,.24);
    reach.normalize();
    const radial = raised ? new Vector3(0,1,0) : new Vector3(0,0,1);
    radial.addScaledVector(reach,-reach.dot(radial)).normalize();
    const back = radial.clone().cross(reach).multiplyScalar(side);
    const size = (look.fitter ? 1.08 : look.skipper ? 1.03 : look.older ? .98 : .96)*.001;
    const nail = new Color(look.skin).lerp(new Color(0xffc9ae),.16).getHex();
    const warm = new Color(look.skin).lerp(new Color(look.blush),.26).getHex();
    const handPoint = (t,u,v) => center.clone().addScaledVector(reach,t*size)
      .addScaledVector(radial,u*size).addScaledVector(back,v*size);
    const put = (bone,color,p,shade,parent,blend) =>
      vertex(bone,color,p.x/armScale,p.y,p.z,shade,parent,blend);

    // Follow the exposed forearm through the cuff. The first two loops
    // share its weight so the wrist can turn without detaching the skin.
    const heel = pivots[elbow].clone().sub(center).normalize();
    const palm = [
      [-38,29,22,0,.76,1],[-13,27,19,0,.82,.78],[0,27,19,0,.91,.48],
      [17,33,20,1,.97,.1],[34,39,20,3,1,0],[54,40,17,1,.99,0],
      [65,39,15,0,1.03,0],[74,38,13,0,.99,0],[82,36,10,0,.94,0],
    ];
    // Teo's rolled sleeves leave the join visible. Keep its two inner
    // sections inside the exposed forearm even when his wrist is bent.
    if (look.fitter) {
      palm[0] = [-38,17,13,0,.91,1];
      palm[1] = [-13,21,16,0,.94,.78];
    }
    const rows = low ? [palm[0],palm[2],palm[4],palm[6],palm[7],palm[8]] : palm;
    // The last palm loop splits into four loops with shared webbing. A
    // finger cannot separate from the hand when its first joint flexes.
    const first = count(), segments = low ? 2 : 3;
    const span = 4*segments, sides = 2*(span+1);
    for (const [t,w,d,u,shade,blend] of rows) {
      for (let i=0; i<sides; i++) {
        const dorsal = i<=span, j = dorsal ? i : sides-1-i;
        const across = side*(2*j/span-1);
        const knuckle = Math.max(0,(t-54)/28);
        const ridge = Math.sin(j*Math.PI/segments)**2;
        const rounded = Math.sqrt(1-.91*across*across);
        const height = rounded + knuckle*(.67+.41*ridge-rounded);
        const thenar = Math.max(0,1-Math.abs(t-35)/31)*Math.max(0,across);
        const at = handPoint(Math.max(0,t)+knuckle*(4*across-7*across*across+ridge),
          u+w*across,(dorsal ? d*height : -d*height-7*thenar)-4*knuckle*across*across);
        if (t<0) at.addScaledVector(heel,-t*size);
        const tone = dorsal ? 1+.09*ridge*knuckle : .94;
        put(wrist,look.skin,at,shade*tone,elbow,blend);
      }
    }
    join(first,sides,rows.length,false);
    for (let i=1;i<sides-1;i++) triangles.push(first,first+i+1,first+i);
    const last = count()-sides;

    // Rounded pads and slightly flattened nail beds. Each finger curls
    // progressively more than its neighbour toward the little finger.
    function digit(name,rows,amplitude,index=-1) {
      const thumb = index<0;
      const base = handPoint(rows[1][0],rows[1][1],rows[1][2]);
      const bone = joint(name+' '+side,wrist,base.x/armScale,base.y,base.z);
      const axis = (thumb ? reach : radial).clone().multiplyScalar(thumb ? -side : side);
      gestures.push({bone:bones[bone],axis,amplitude});
      const samples = low ? [rows[0],rows[2],rows[4],rows[6],rows[7]] : rows;
      const centers = samples.map(([t,u,v])=>handPoint(t,u,v));
      const first = count(), n = 2*(segments+1);
      for (let i=thumb ? 0 : 1; i<samples.length; i++) {
        const [,,,r,shade] = samples[i];
        const tangent = centers[Math.min(i+1,samples.length-1)].clone()
          .sub(centers[Math.max(0,i-1)]).normalize();
        const across = radial.clone().addScaledVector(tangent,-radial.dot(tangent)).normalize();
        const out = across.clone().cross(tangent).multiplyScalar(side);
        const tip = samples.length-1-i;
        for (let j=0; j<n; j++) {
          const angle = (2*j+1)*Math.PI/n-Math.PI/2;
          const dorsal = Math.cos(angle);
          const bed = tip<=2 && dorsal>.65;
          const p = centers[i].clone().addScaledVector(across,side*size*r*Math.sin(angle))
            .addScaledVector(out,size*r*(bed ? .65+.22*dorsal : dorsal*1.05));
          const color = bed && tip>0 ? nail : tip===4 || tip===0 ? warm : look.skin;
          const blend = i===0 ? .88 : i===1 && !low ? .28 : 0;
          put(bone,color,p,shade*(.97+.08*dorsal),wrist,blend);
        }
      }
      if (thumb) {
        join(first,n,samples.length,true);
      } else {
        const start = (raised ? index : 3-index)*segments;
        const root = j => last + (j<=segments ? start+j : sides-1-start-(n-1-j));
        for (let j=0; j<n; j++) {
          const k=(j+1)%n;
          triangles.push(root(j),root(k),first+j,first+j,root(k),first+k);
        }
        join(first,n,samples.length-1,false);
        const tip = count()-n;
        for (let i=1;i<n-1;i++) triangles.push(tip,tip+i,tip+i+1);
      }
    }

    const curl = raised ? (look.bob ? 1.2 : look.older ? .77 : .91) : 1.08;
    const opening = raised ? (look.bob ? .037 : look.older ? .115 : .16) : .043;
    /** @type {Array<[string,number,number,number,number,number]>} */
    const fingers = [
      ['Index',27,82,73,9.3,3],['Middle',8.8,84,79,9.7,0],
      ['Ring',-10,81,74,9.1,-1],['Little',-27,74,60,7.9,-3],
    ];
    for (const [i,[name,u,t,length,r,splay]] of fingers.entries()) {
      const bend = curl*(.77+.14*i);
      const v = -Math.abs(u)*.13;
      const point = (along,depth,scale,shade) => [
        t+length*along,u+splay*along,v-length*depth*bend,r*scale,shade,
      ];
      digit(name,[
        point(0,0,1.07,.8),point(.115,.01,1.02,1.05),point(.25,.037,.96,.94),
        point(.43,.097,1.01,1.05),point(.57,.21,.9,.93),point(.71,.34,.86,.99),
        point(.8,.48,.74,1.01),point(.825,.55,.37,.88),
      ],opening*(1-.13*i),i);
    }
    digit('Thumb',[
      [10,15,-5,15,.86],[26,27,-10,15.7,.98],[44,39,-16,14,.94],
      [57,47,-23,12.9,1.06],[67,50,-29,10.7,.93],[79,52,-36,11.3,1.04],
      [91,50,-42,9.4,1],[96,48,-45,4.7,.9],
    ],opening*.61);
  }
  function gesture(emphasis,breath) {
    for (const {bone,axis,amplitude} of gestures) {
      bone.quaternion.setFromAxisAngle(axis,amplitude*(emphasis+.045*breath));
    }
  }
  return {hand,gesture};
}
