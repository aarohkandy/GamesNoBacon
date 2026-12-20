import * as T from 'three';

// A twenty-centimetre square of waxed cloth. The two fixed texels keep
// skin and hair in the same draw without projecting fabric across them.
const size = 256;
const row = .5/size;
export const skinUV = [1.5/size,row];
export const hairUV = [.5/size,row];
let swatch;

function weave() {
  const data = new Uint8Array(size*size*4);
  let seed = 471;
  function random() {
    seed = (Math.imul(1664525,seed)+1013904223)>>>0;
    return seed/2147483648-1;
  }
  // The dye fades in patches, with the same fibres meeting on either
  // side of the tile. Interpolating across the seam avoids visible bands.
  function dye(n) {
    const grid = Float32Array.from({length:n*n},random);
    return (x,y) => {
      const u=x*n/size, v=y*n/size;
      const i=Math.floor(u), j=Math.floor(v);
      const a=u-i, b=v-j;
      const first=j*n, next=((j+1)%n)*n, k=(i+1)%n;
      return (grid[first+i]*(1-a)+grid[first+k]*a)*(1-b)
        + (grid[next+i]*(1-a)+grid[next+k]*a)*b;
    };
  }
  const wax = dye(5), wear = dye(18), slub = dye(48);
  const thread = Float32Array.from({length:size},random);
  for (let y=0,i=0;y<size;y++) for (let x=0;x<size;x++) {
    const wash = wax(x,y), rub = wear(x,y);
    const warp = Math.PI*x/2+.42*wash, weft = Math.PI*y/2+.31*rub;
    const over = .5+.5*Math.cos((warp-weft)*.5);
    const grain = Math.cos(warp)*over+Math.cos(weft)*(1-over);
    const yarn = thread[x]*over+thread[y]*(1-over);
    const tone = 214+grain*20+yarn*9+slub(x,y)*11+random()*10+wash*11+rub*7;
    data[i++] = Math.min(255,tone);
    data[i++] = Math.min(255,tone+rub);
    data[i++] = Math.min(255,tone-3*wash);
    data[i++] = 255;
  }
  data.set([248,248,248,255,218,218,218,255]);
  return data;
}

export function oilcloth(low) {
  // Share the source bytes. Each actor still owns and disposes its texture.
  const map = new T.DataTexture(swatch ??= weave(),size,size);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.anisotropy=low ? 1 : 2;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return map;
}
