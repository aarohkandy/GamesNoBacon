import * as T from 'three'

// A shared gust moves inland from the water. Wing-shaped palm leaflets
// carry their flex in UVs. Treetop sprays stay attached to their branch.
export function bayWind(materials,low){
  materials.frond=new T.MeshStandardMaterial({vertexColors:true,roughness:.764,side:T.DoubleSide})
  const time={value:0}
  function apply(material,kind,bend){
    material.customProgramCacheKey=()=>'bay-wind-'+kind
    material.onBeforeCompile=program=>{
      program.uniforms.baySeconds=time
      program.vertexShader='uniform float baySeconds;\n'+program.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        float wave=baySeconds*1.93-position.z*.305-position.x*.163;
        float rustle=sin(3.7*wave+position.y*1.71);
        float gust=sin(wave)+sin(wave*.698+1.35)*.29+rustle*.23;
        float bend=${bend};
        transformed.xz+=vec2(.38,1.)*bend*gust;
        transformed.y+=bend*(.39*gust+.16*rustle);`)
    }
  }
  apply(materials.frond,'palm','uv.x*uv.x*.076+uv.y*.019')
  if(!low){
    apply(materials.grove,'grove','.036')
    apply(materials.bloom,'garden','fract(uv.y*4.)*.029')
  }
  return seconds=>{time.value=seconds}
}
