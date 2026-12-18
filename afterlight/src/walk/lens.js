import * as T from 'three';

// One scene draw, with an actual depth attachment. The short focal range
// follows the actor's eyes. A reduced colour mip behind the subject lets us
// gather a broad aperture without a full-resolution blur chain.
const vertexShader=`
  varying vec2 point;
  void main() {
    point=uv;
    gl_Position=vec4(position.xy,0.,1.);
  }
`;
const fragmentShader=`
  varying vec2 point;
  #define AFTERLIGHT_PORTRAIT 1
  uniform sampler2D image;
  uniform sampler2D depthMap;
  uniform vec2 clipping;
  uniform vec2 pixel;
  uniform float focus;
  float distanceAt(vec2 uv) {
    return clipping.x*clipping.y / mix(clipping.y,clipping.x,texture2D(depthMap,uv).x);
  }
  vec3 portrait(vec3 source) {
    float z=distanceAt(point);
    float unfocused=smoothstep(.15,1.7,z-focus);
    vec3 color=source;
    if(unfocused>.01) {
      // Ignore taps that cross toward the performer, keeping hair and
      // collars in front of the defocused light behind them.
      vec2 stepUV=pixel * clamp(.0069/pixel.y,2.,9.) * unfocused;
      vec3 sum=source*.45;
      float weight=.45;
      vec2 direction=vec2(.9563,.2924);
      for(int i=0;i<11;i++){
        float radius=sqrt((float(i)+.7)/11.);
        vec2 sampleUV=point+direction*stepUV*radius;
        float w=smoothstep(.14,.65,distanceAt(sampleUV)-focus);
        sum+=w*textureLod(image,sampleUV,1.92*unfocused).rgb;
        weight+=w;
        direction=mat2(-.73737,.67549,-.67549,-.73737)*direction;
      }
      color=mix(source,sum/weight,unfocused);
    }
    vec2 xy=point-.5;
    color*=mix(.82,.64,unfocused)*(1.-.65*dot(xy,xy));
    // Cool skylight in the shadows, with the warmth of the lamps kept
    // in highlights and a gentle toe on the black point.
    float shade=1.-smoothstep(.025,.34,dot(color,vec3(.2126,.7152,.0722)));
    color*=mix(vec3(1.,1.,1.),vec3(.83,.93,1.07),shade);
    color=max(vec3(0.),color-.0045);
    color=mix(color,vec3(dot(color,vec3(.2126,.7152,.0722))),.075);
    return color;
  }
  void main() {
    vec3 source=textureLod(image,point,0.).rgb;
    gl_FragColor=vec4(focus>0. ? portrait(source) : source,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createLens(renderer) {
  const size=new T.Vector2();
  const target=new T.WebGLRenderTarget(1,1,{
    type:T.HalfFloatType,samples:2,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,
    depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType),
  });
  const uniforms={
    image:{value:target.texture},depthMap:{value:target.depthTexture},
    clipping:{value:new T.Vector2()},pixel:{value:new T.Vector2()},focus:{value:1},
  };
  const screen=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms,vertexShader,fragmentShader,depthTest:false,depthWrite:false,
  }));
  screen.frustumCulled=false;
  const lens=new T.OrthographicCamera(-1,1,1,-1,0,1);
  let checked=false;
  function draw(scene,camera,focus) {
    renderer.getDrawingBufferSize(size);
    if(target.width!==size.x || target.height!==size.y)checked=false;
    target.setSize(size.x,size.y);
    // Wide shots read level zero directly. Only the portrait blur needs
    // a fresh mip chain, which is built from this frame's colour buffer.
    target.texture.mipmapsAutoUpdate=focus>0;
    uniforms.pixel.value.set(1/size.x,1/size.y);
    uniforms.clipping.value.set(camera.near,camera.far);
    uniforms.focus.value=focus;
    const previous=renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(target);
      if(!checked) {
        const gl=renderer.getContext();
        if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) {
          throw new Error('Depth attachment unavailable');
        }
        checked=true;
      }
      renderer.render(scene,camera);
    } finally {renderer.setRenderTarget(previous);}
    renderer.render(screen,lens);
  }
  function dispose() {
    target.dispose();
    screen.geometry.dispose();
    screen.material.dispose();
  }
  return {draw,dispose};
}
