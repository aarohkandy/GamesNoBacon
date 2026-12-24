// The ground and the shopfronts see the same low sun and distant planet as
// the dome. Analytic, softened reflections keep the scene to a single pass.
export const waterfrontSky = /* glsl */ `
  vec3 waterfrontSky(vec3 ray) {
    float height = max(0.0,ray.y);
    vec3 sky = mix(vec3(.94,.43,.30),vec3(.41,.304,.417),smoothstep(.04,.23,height));
    sky = mix(sky,vec3(.066,.178,.344),smoothstep(.17,.48,height));
    sky = mix(sky,vec3(.012,.036,.114),smoothstep(.43,.87,height));

    float west = clamp(dot(ray,vec3(-.6308,.202,-.7491)),0.0,1.0);
    sky += vec3(.68,.268,.095)*pow(west,18.0) + vec3(1.55,.83,.28)*pow(west,220.0);
    vec3 axis = normalize(vec3(-.166,.365,-.916));
    float moon = dot(ray,axis);
    if(moon>.93) {
      float latitude = ray.y-axis.y;
      float ribbons = .5+.5*sin(71.*latitude+2.7*ray.x);
      float lit = smoothstep(-.24,.16,-ray.x+latitude-.16);
      vec3 cloud = mix(vec3(.03,.061,.148),vec3(.29,.439,.597),lit);
      cloud += ribbons*vec3(.04,.048,.059);
      sky = mix(sky,cloud,smoothstep(.973,.984,moon));
      sky += vec3(.235,.293,.39)*(1.-smoothstep(.001,.006,abs(moon-.977)));
    }
    return sky;
  }
`
