import{Box3 as B,CubeCamera as K,Data3DTexture as Q,FloatType as W,HalfFloatType as X,Light as $,LinearFilter as P,MathUtils as D,Mesh as ee,NearestFilter as N,OrthographicCamera as te,PlaneGeometry as re,RGBAFormat as ie,Scene as oe,ShaderMaterial as k,Vector3 as S,WebGL3DRenderTarget as ce,WebGLCubeRenderTarget as ae,WebGLRenderTarget as ne}from"three";import{replaceSunLights as se,restoreSunLights as le}from"./LightProbeGridUtils.js";let x=null,I=null,F=null,M=null,Z=0,R=null,m=null,A=null,H=0,q=0,V=0,p=null,Y=0;const O=new S,j=new S,G=new B;let b=null;const L=1;class ue extends ${constructor(e=1,r=1,o=1,t,c,i){super(16777215,1),this.isLightProbeGrid=!0,this.type="LightProbeGridWebGL",this.width=e,this.height=r,this.depth=o,this.resolution=new S(t!==void 0?t:Math.max(1,Math.round(e)),c!==void 0?c:Math.max(1,Math.round(r)),i!==void 0?i:Math.max(1,Math.round(o))),this.boundingBox=new B,this.priority=0,this.texture=null,this._renderTarget=null,this._bounceTarget=null,this._bouncePass=-1,this.updateBoundingBox()}getProbePosition(e,r,o,t){const c=this.position,i=this.resolution,a=this.width,u=this.height,n=this.depth;return t.set(c.x-a/2+(e+.5)*a/i.x,c.y-u/2+(r+.5)*u/i.y,c.z-n/2+(o+.5)*n/i.z),t}updateBoundingBox(){j.set(this.width,this.height,this.depth),this.boundingBox.setFromCenterAndSize(this.position,j)}bake(e,r,o={}){const t=this.resolution,c=t.x*t.y*t.z,{bounces:i=0,start:a=0,count:u=c-a,pass:n=0}=o,d=a+u;if(!Number.isInteger(a)||!Number.isInteger(u)||a<0||u<0||d>c)throw new RangeError("THREE.LightProbeGridWebGL: Invalid probe range.");if(!Number.isInteger(n)||n<0||!Number.isInteger(i)||i<0)throw new RangeError("THREE.LightProbeGridWebGL: Pass and bounce counts must be non-negative integers.");if(i>0&&u!==c)throw new RangeError("THREE.LightProbeGridWebGL: For ranged baking, use pass instead of bounces.");if(u===0)return;if(n>0&&a>0&&this._bouncePass!==n)throw new Error("THREE.LightProbeGridWebGL: Start each indirect pass at probe 0.");this._ensureTextures(),this.updateBoundingBox(),fe(o),ge(c),de();const h=e.getRenderTarget(),s=e.getActiveCubeFace(),v=e.getActiveMipmapLevel(),T=e.autoClear,f=e.xr.enabled,C=e.shadowMap.autoUpdate,_=r.matrixWorldAutoUpdate,w=this.visible,y=this.texture,g=this._renderTarget,E=g.viewport.clone();let z=null;try{this.visible=!0,_===!0&&(r.updateMatrixWorld(!0),r.matrixWorldAutoUpdate=!1),z=se(r),e.shadowMap.autoUpdate=!1,e.shadowMap.needsUpdate=!0;for(let U=n;U<=n+i;U++)this._updateBakeTexture(e,U,a),this._captureProbes(e,r,a,d),this._repackProbes(e,a,d)}finally{g.viewport.copy(E),e.setRenderTarget(h,s,v),e.autoClear=T,e.xr.enabled=f,e.shadowMap.autoUpdate=C,z!==null&&le(r,z),r.matrixWorldAutoUpdate=_,this.visible=w,this.texture=y}}_updateBakeTexture(e,r,o){if(r===0){this.texture=b,o===0&&(this._bouncePass=-1);return}if(o===0){const t=this._renderTarget;this._bounceTarget===null&&(this._bounceTarget=t.clone()),e.initRenderTarget(t),e.initRenderTarget(this._bounceTarget),G.min.set(0,0,0),G.max.set(t.width,t.height,t.depth),e.copyTextureToTexture(t.texture,this._bounceTarget.texture,G),this._bouncePass=r}this.texture=this._bounceTarget.texture}_captureProbes(e,r,o,t){const{x:c,y:i,z:a}=this.resolution,u=c*a;F.material=M,M.uniforms.envMap.value=m.texture;for(let n=o;n<t;n++){const d=n%c,h=Math.floor(n/u),s=Math.floor(n/c)%a;this.getProbePosition(d,h,s,O),A.position.copy(O),e.autoClear=!0,A.update(e,r);const v=d+h*c+s*c*i;e.autoClear=!1,p.viewport.set(0,v,9,1),e.setRenderTarget(p),e.render(x,I)}}_repackProbes(e,r,o){const{x:t,y:c,z:i}=this.resolution,a=t*i,u=Math.floor(r/a),n=Math.floor(o/a),d=i+2*L,h=this._renderTarget;for(const s of R)s.uniforms.batchTexture.value=p.texture,s.uniforms.resolution.value.copy(this.resolution);for(let s=0;s<i;s++){const v=u*t+D.clamp(r%a-s*t,0,t),T=n*t+D.clamp(o%a-s*t,0,t);for(let f=v;f<T;){const C=f%t,_=Math.floor(f/t),w=Math.min(t-C,T-f);let y=1;w===t&&(y=Math.min(c-_,Math.floor((T-f)/t))),h.viewport.set(C,_,w,y);for(let g=0;g<7;g++){F.material=R[g],F.material.uniforms.sliceZ.value=s;const E=g*d;e.setRenderTarget(h,E+L+s),e.render(x,I),s===0&&(e.setRenderTarget(h,E),e.render(x,I)),s===i-1&&(e.setRenderTarget(h,E+L+i),e.render(x,I))}f+=w*y}}}_ensureTextures(){if(this._renderTarget!==null)return;const e=this.resolution,r=e.x,o=e.y,c=7*(e.z+2*L),i=new ce(r,o,c,{format:ie,type:W,minFilter:P,magFilter:P,generateMipmaps:!1,depthBuffer:!1});this._renderTarget=i,this.texture=i.texture}dispose(){this._bounceTarget!==null&&(this._bounceTarget.dispose(),this._bounceTarget=null,this._bouncePass=-1),this._renderTarget!==null&&(this._renderTarget.dispose(),this._renderTarget=null,this.texture=null),super.dispose()}}function J(){x===null&&(I=new te(-1,1,1,-1,0,1),F=new ee(new re(2,2)),x=new oe,x.add(F))}function he(l){J(),l!==Z&&(M!==null&&M.dispose(),M=new k({precision:"highp",defines:{CUBEMAP_SIZE:l},uniforms:{envMap:{value:null}},vertexShader:`
				void main() {
					gl_Position = vec4( position.xy, 0.0, 1.0 );
				}
			`,fragmentShader:`
				#include <common>

				uniform samplerCube envMap;

				void main() {

					int coefIndex = int( gl_FragCoord.x );

					vec3 accum0 = vec3( 0.0 );
					vec3 accum1 = vec3( 0.0 );
					vec3 accum2 = vec3( 0.0 );
					vec3 accum3 = vec3( 0.0 );
					vec3 accum4 = vec3( 0.0 );
					vec3 accum5 = vec3( 0.0 );
					vec3 accum6 = vec3( 0.0 );
					vec3 accum7 = vec3( 0.0 );
					vec3 accum8 = vec3( 0.0 );
					float totalWeight = 0.0;
					float pixelSize = 2.0 / float( CUBEMAP_SIZE );

					for ( int face = 0; face < 6; face ++ ) {

						for ( int iy = 0; iy < CUBEMAP_SIZE; iy ++ ) {

							for ( int ix = 0; ix < CUBEMAP_SIZE; ix ++ ) {

								// WebGL cubemaps have a left-handed orientation (flip = -1)
								float col = ( float( ix ) + 0.5 ) * pixelSize - 1.0;
								float row = 1.0 - ( float( iy ) + 0.5 ) * pixelSize;

								vec3 coord;

								if ( face == 0 ) coord = vec3( 1.0, row, -col );
								else if ( face == 1 ) coord = vec3( -1.0, row, col );
								else if ( face == 2 ) coord = vec3( col, 1.0, -row );
								else if ( face == 3 ) coord = vec3( col, -1.0, row );
								else if ( face == 4 ) coord = vec3( col, row, 1.0 );
								else coord = vec3( -col, row, -1.0 );

								float lengthSq = dot( coord, coord );
								float weight = 4.0 / ( sqrt( lengthSq ) * lengthSq );
								totalWeight += weight;

								vec3 dir = normalize( coord );
								vec3 cw = textureCube( envMap, coord ).rgb * weight;

								// band 0
								accum0 += cw * 0.282095;

								// band 1
								accum1 += cw * ( 0.488603 * dir.y );
								accum2 += cw * ( 0.488603 * dir.z );
								accum3 += cw * ( 0.488603 * dir.x );

								// band 2
								accum4 += cw * ( 1.092548 * ( dir.x * dir.y ) );
								accum5 += cw * ( 1.092548 * ( dir.y * dir.z ) );
								accum6 += cw * ( 0.315392 * ( 3.0 * dir.z * dir.z - 1.0 ) );
								accum7 += cw * ( 1.092548 * ( dir.x * dir.z ) );
								accum8 += cw * ( 0.546274 * ( dir.x * dir.x - dir.y * dir.y ) );

							}

						}

					}

					float norm = 4.0 * PI / totalWeight;

					vec3 accum;
					if ( coefIndex == 0 ) accum = accum0;
					else if ( coefIndex == 1 ) accum = accum1;
					else if ( coefIndex == 2 ) accum = accum2;
					else if ( coefIndex == 3 ) accum = accum3;
					else if ( coefIndex == 4 ) accum = accum4;
					else if ( coefIndex == 5 ) accum = accum5;
					else if ( coefIndex == 6 ) accum = accum6;
					else if ( coefIndex == 7 ) accum = accum7;
					else accum = accum8;

					gl_FragColor = vec4( accum * norm, 1.0 );

				}
			`}),Z=l)}function de(){if(R!==null)return;J();const l=`
		void main() {
			gl_Position = vec4( position.xy, 0.0, 1.0 );
		}
	`;R=[];for(let e=0;e<7;e++)R[e]=new k({precision:"highp",defines:{TEXTURE_INDEX:e},uniforms:{batchTexture:{value:null},resolution:{value:new S},sliceZ:{value:0}},vertexShader:l,fragmentShader:`
				uniform sampler2D batchTexture;
				uniform vec3 resolution;
				uniform int sliceZ;

				void main() {

					int ix = int( gl_FragCoord.x );
					int iy = int( gl_FragCoord.y );
					int iz = sliceZ;

					int probeIndex = ix + iy * int( resolution.x ) + iz * int( resolution.x ) * int( resolution.y );

					// Read 9 SH coefficients from the batch texture row
					vec4 c0 = texelFetch( batchTexture, ivec2( 0, probeIndex ), 0 );
					vec4 c1 = texelFetch( batchTexture, ivec2( 1, probeIndex ), 0 );
					vec4 c2 = texelFetch( batchTexture, ivec2( 2, probeIndex ), 0 );
					vec4 c3 = texelFetch( batchTexture, ivec2( 3, probeIndex ), 0 );
					vec4 c4 = texelFetch( batchTexture, ivec2( 4, probeIndex ), 0 );
					vec4 c5 = texelFetch( batchTexture, ivec2( 5, probeIndex ), 0 );
					vec4 c6 = texelFetch( batchTexture, ivec2( 6, probeIndex ), 0 );
					vec4 c7 = texelFetch( batchTexture, ivec2( 7, probeIndex ), 0 );
					vec4 c8 = texelFetch( batchTexture, ivec2( 8, probeIndex ), 0 );

					// Pack into the output format for this texture index
					#if TEXTURE_INDEX == 0
						gl_FragColor = vec4( c0.rgb, c1.r );
					#elif TEXTURE_INDEX == 1
						gl_FragColor = vec4( c1.gb, c2.rg );
					#elif TEXTURE_INDEX == 2
						gl_FragColor = vec4( c2.b, c3.rgb );
					#elif TEXTURE_INDEX == 3
						gl_FragColor = vec4( c4.rgb, c5.r );
					#elif TEXTURE_INDEX == 4
						gl_FragColor = vec4( c5.gb, c6.rg );
					#elif TEXTURE_INDEX == 5
						gl_FragColor = vec4( c6.b, c7.rgb );
					#else
						gl_FragColor = vec4( c8.rgb, 0.0 );
					#endif

				}
			`})}function fe(l){b===null&&(b=new Q(new Uint16Array(4),1,1,1),b.type=X,b.minFilter=P,b.magFilter=P,b.needsUpdate=!0);const{cubemapSize:e=8,near:r=.1,far:o=100}=l;(m===null||e!==H||r!==q||o!==V)&&(m!==null&&m.dispose(),m=new ae(e,{type:X}),A=new K(r,o,m),H=e,q=r,V=o),he(e)}function ge(l){(p===null||Y!==l)&&(p!==null&&p.dispose(),p=new ne(9,l,{type:W,minFilter:N,magFilter:N,depthBuffer:!1}),Y=l)}export{ue as LightProbeGridWebGL};
