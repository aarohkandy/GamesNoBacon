// three writes its light code out once for every lamp, so a street with seven of them makes every lit shader
// carry seven copies and work out every lamp for every pixel. Lamps that cast no shadow need no copies: one loop
// does them all and passes over those out of reach or out (the picture is the same: three's falloff is already
// zero there). Copied from parallax/tactical/client/lamp-loop.js. Must be imported before any other game file.
// kit/bake's ?bake loop (client/baked.js) looks for "i < NUM_POINT_LIGHTS;" and does not reach this loop.
import * as THREE from 'three'

/** @param {string} chunk three's lights_fragment_begin */
export function loopLamps(chunk) {
  const start = chunk.indexOf('#pragma unroll_loop_start\n\tfor ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {')
  const mark = '#pragma unroll_loop_end', end = chunk.indexOf(mark, start)
  if (start < 0 || end < 0) return chunk // another three: slower, never wrong
  const own = chunk.slice(start, end + mark.length)
  const work = own.match(/RE_Direct\([^;]*;/)
  if (!work) return chunk
  // Lamps with a shadow come first and stay written out: a shadow map cannot be picked by a loop's counter.
  return chunk.slice(0, start) + own.replace('i < NUM_POINT_LIGHTS', 'i < NUM_POINT_LIGHT_SHADOWS') + `
	for ( int i = NUM_POINT_LIGHT_SHADOWS; i < NUM_POINT_LIGHTS; i ++ ) {
		pointLight = pointLights[ i ];
		vec3 toLamp = pointLight.position - geometryPosition;
		if ( pointLight.distance > 0.0 && dot( toLamp, toLamp ) >= pointLight.distance * pointLight.distance ) continue;
		getPointLightInfo( pointLight, geometryPosition, directLight );
		if ( ! directLight.visible ) continue;
		${work[0]}
	}` + chunk.slice(end + mark.length)
}

THREE.ShaderChunk.lights_fragment_begin = loopLamps(THREE.ShaderChunk.lights_fragment_begin)
