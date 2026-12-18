import * as T from 'three';

const {abs,sin,PI}=Math;
const {clamp,lerp}=T.MathUtils;
const turn=PI*2;
const band=(x,center,width)=>Math.max(0,1-abs(x-center)/width);

export function metalMap(pixels,width,height,srgb=false) {
  const texture=new T.DataTexture(pixels,width,height);
  if(srgb)texture.colorSpace=T.SRGBColorSpace;
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.anisotropy=4;
  texture.minFilter=T.LinearMipmapLinearFilter;
  texture.magFilter=T.LinearFilter;
  texture.generateMipmaps=true;
  texture.needsUpdate=true;
  return texture;
}

// Unroll the two-metre rim into the top 60% of a single finish. The bottom
// row contains the hub profile, spokes and turned brown Bakelite handle. All
// use the existing material pass and rotate with the casting.
export function wheelFinish(line,paint,high,spinner) {
  const width=high?1024:512,height=high?160:80;
  const rim=height*.6, hub=width*.5, split=width*.75;
  const color=new Uint8Array(width*height*4);
  const relief=new Uint8Array(color.length);
  const {width:size,data}=paint.map.image;
  const r=line.color>>16,g=line.color>>8&255,b=line.color&255;
  // A hand lands beside the spinner first, then on shorter stretches of
  // the opposite rim as the operator changes grip under load.
  const palm=new Float32Array(width);
  for(let x=0;x<width;x++){
    const a=x/width*turn-spinner;
    palm[x]=Math.max(0, 1-abs(sin(a)) * 2.4, .93-abs(sin(a-.68))*4,
      .95-abs(sin(a+1.25))*3.5);
  }
  for(let y=0;y<height;y++){
    const onRim=y<rim;
    const v=onRim?(y+.5)/rim:(y+.5-rim)/(height-rim);
    const crown=band(v,.19,.19), groove=band(v,.625,.065);
    for(let x=0;x<width;x++){
      const k=4*(y*width+x);
      const handle=!onRim&&x>=split;
      const spoke=!onRim&&x>=hub&&x<split;
      const u=onRim?x/width:handle?(x-split)/(width-split):spoke?(x-hub)/(split-hub):x/hub;
      // Reuse the casting's oxide field at a physical scale suited to
      // the rim. Break up the exposed edges, leaving most paint intact.
      const j=4*((y+line.spokes*23)%size*size+(x+line.spokes*73)%size);
      const grain=(data[j]-197)/67;
      const edge=v+.018*grain+.012*sin(17*turn*u+spinner);
      let polish,chip,oil,salt;
      if(onRim){
        const contact=palm[x];
        polish=crown*(.33+.67*contact);
        const lip=Math.max(band(edge,.134,.06),band(edge,.309,.044));
        chip=clamp((lip*.72+contact*.51+grain*.32-.79)*4,0,1);
        oil=band(edge,.431,.087)*.7;
        salt=band(edge,.367,.047)*clamp(.2-grain,0,1);
      }else if(spoke){
        // Oil collects where a spoke meets the hub. The broad middle is
        // still painted, with a few nicks on the raised casting seam.
        const joint=band(u,.157,.15)+band(u,.94,.16);
        polish=.31*band(u,.52,.34);
        chip=clamp((band(edge,.21,.062)+grain*.47-.86)*2,0,1);
        oil=joint*.64;
        salt=joint*.46*clamp(.18-grain,0,1);
      }else if(handle){
        polish=band(v,.56,.42);
        chip=band(edge,.733,.06)*clamp(.35+grain,0,1);
        oil=band(v,.185,.135);
        salt=0;
      }else{
        // The casting steps in at the fifth lathe ring, against the brass
        // collar. Oil stays there while the proud turned shoulder wears.
        polish=band(v,.5,.18);
        chip=clamp((band(edge,.49,.069)+grain*.31-.42)*2,0,1);
        oil=groove*.81+band(v,.823,.103)*.79;
        salt=band(edge,.581,.042)*clamp(.16-grain,0,1);
      }
      const base=(.84+.144*grain+.12*polish)*(1-oil);
      color[k]=clamp(lerp((handle?67:r)*base,handle?125:195,chip)+73*salt,0,255);
      color[k+1]=clamp(lerp((handle?39:g)*base,handle?73:171,chip)+78*salt,0,255);
      color[k+2]=clamp(lerp((handle?22:b)*base,handle?32:136,chip)+71*salt,0,255);
      color[k+3]=255;
      relief[k]=clamp(134+14*grain-54*chip+38*salt-19*oil,0,255);
      relief[k+1]=clamp(146-76*polish-56*oil-31*chip+53*salt-14*grain,44,204);
      relief[k+2]=handle?48:clamp(104+134*chip+22*polish-75*salt,20,251);
      relief[k+3]=255;
    }
  }
  const wear=metalMap(relief,width,height);
  const finish=new T.MeshStandardMaterial({
    name:line.slug+' contact',map:metalMap(color,width,height,true),
    metalness:1,roughness:1,metalnessMap:wear,roughnessMap:wear,bumpMap:wear,
    bumpScale:high?.0055:.004,
  });
  function region(x,y,w,h){
    return geometry=>{
      const uv=geometry.attributes.uv;
      for(let i=0;i<uv.count;i++){
        uv.setXY(i,(x+1+uv.getX(i)*(w-2))/width,(y+1+uv.getY(i)*(h-2))/height);
      }
      return finish;
    };
  }
  return {
    rim:region(0,0,width,rim),
    hub:region(0,rim,hub,height-rim),
    spoke:i=>region(hub,rim+(i%3)*height*.05,split-hub,height*.3),
    handle:region(split,rim,width-split,height-rim),
  };
}
