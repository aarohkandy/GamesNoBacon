// Each quadrant of the existing hull sheet is one pressed steel panel.
// Use the same coordinates on adjoining slats so one scrape spans the folds.
export function plateUV(tile,left=0,bottom=0,right=1,top=1) {
  const x=(tile&1)*.5,y=(tile&2)*.25
  const u=x+left*.5,v=y+bottom*.5,r=x+right*.5,t=y+top*.5
  return [u,v,r,v,r,t,u,t]
}

const unit=x=>Math.max(0,Math.min(1,x))
const byte=x=>Math.max(0,Math.min(255,x))

// Bake the actual damage into albedo, relief and reflectance together. Edges
// trap dark residue, worn primer is dull, exposed rolled steel is specular.
export function weatherPlates(size,color,orm,height,mottle,rng) {
  const width=size/2
  for(let tile=0;tile<4;tile++){
    const start=(tile&1)*width+(tile>>1)*width*size
    const index=(x,y)=>start+x+y*size
    for(let y=0;y<width;y++)for(let x=0;x<width;x++){
      const u=x/width,v=y/width,dx=Math.min(u,1-u),dy=Math.min(v,1-v)
      const i=index(x,y),k=i*4
      const edge=Math.min(dx,dy)
      const fastener=Math.hypot(dx-.04,dy-.04)
      const seal=unit(1-edge*14)
      const halo=unit(1-fastener*22)
      const trail=tile===2&&u<.5?.42:.16
      const runoff=unit(1-Math.abs(dx-.04-.006*mottle[i])*51)*unit(1-(.938-v)/trail)*Number(v<.938)
      const grime=.67*seal*seal+.63*halo+.51*runoff+.23*unit(1-v*4)
      const dirt=unit(grime*(.78+.25*mottle[i]+rng()*.26))
      color[k]*=1-dirt*.69
      color[k+1]*=1-dirt*.91
      color[k+2]*=1-dirt
      orm[k+1]=byte(orm[k+1]+37+38*dirt)
      orm[k+2]=byte(105+31*mottle[i]-54*dirt)
      // A broken line of exposed alloy inside the black rubber gasket.
      if((Math.abs(edge-.019)<.0045 || Math.abs(fastener-.021)<.005) &&
        rng()+mottle[i]*.6>.39){
        color.set([255,245,218,255],k)
        orm.set([255,88,252,255],k)
        height[i]+=.22
      }
    }

    // The inboard pull rubs an arc into one leaf. Abrasion starts at the
    // heel of the handle and fades into intact paint towards its free end.
    if(tile===1){
      for(let y=Math.floor(width*.25);y<width*.48;y++){
        for(let x=Math.floor(width*.58);x<width*.88;x++){
          const i=index(x,y),k=i*4
          const dx=.86-x/width,dy=(.34-y/width)*1.49
          const angle=Math.atan2(dy,dx)
          const fade=unit((angle+.7)*2.5)*unit((1.42-angle)*2.8)
          const radius=Math.hypot(dx,dy)
          const rub=unit(1-Math.abs(radius-.149)*15)*fade
          if(rub<=0)continue
          const wear=rub+.16*mottle[i]+(rng()-.5)*.27
          color[k]*=1-.51*rub
          color[k+1]*=1-.59*rub
          color[k+2]*=1-.66*rub
          orm[k+1]*=1-.48*rub
          if(wear>.55){
            const alloy=wear>.81
            color.set(alloy?[253,251,229,255]:[192,129,86,255],k)
            orm.set(alloy?[255,98,234,255]:[255,182,107,255],k)
            height[i]-=alloy?.34:.17
          }
        }
      }
    }
    if(tile===1||tile===2)continue

    // A dragged pallet takes out a patch of paint, leaving a few connected
    // scores in the direction of travel. Keep the ends ragged and tapered.
    function scrape(cx,cy,length,depth,slope){
      const left=Math.max(1,Math.floor((cx-length*.5)*width))
      const right=Math.min(width-1,(cx+length*.5)*width)
      for(let x=left;x<right;x++){
        const delta=x/width-cx
        const center=width*(cy+delta*slope)+.52*Math.sin(x*.19)
        const w=Math.max(.64,depth*width)*(1-4*(delta/length)**2)
        const radius=w*(.71+rng()*.52)+.34
        for(let y=Math.ceil(center-radius*2);y<=center+radius*2;y++){
          if(y<1||y>=width-1)continue
          const i=index(x,y),k=i*4
          const cut=Math.abs(y-center)/radius+.3*mottle[i]+rng()*.29
          if(cut>1.6)continue
          if(cut>1){
            color[k]*=.71;color[k+1]*=.64;color[k+2]*=.57
            orm[k+1]=240
            height[i]+=.08
          }else{
            const bare=cut<.68
            color.set(bare?[250,244,226,255]:[199,125,71,255],k)
            orm.set(bare?[255,79,250,255]:[255,217,71,255],k)
            height[i]-=bare?.52:.29
          }
        }
      }
    }
    const cx=tile===0?.28:.69,cy=tile===0?.32:.27
    const slope=tile===0?.09:.13
    scrape(cx,cy,.29,.014,slope)
    for(let j=0;j<14;j++){
      const dx=(rng()-.5)*.39
      scrape(cx+dx,cy+dx*slope+(rng()-.5)*.117,.038+rng()**2*.245,.002+rng()**3*.006,slope+rng()*.066)
    }
    for(let j=0;j<11;j++)scrape(.09+rng()*.82,.035+rng()**2*.14,.02+rng()*.12,.002+rng()*.006,rng()*.24-.12)
  }
}
