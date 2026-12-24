// Injected into a running game (truth.mjs) before its scripts: watches every three.js renderer through three's own
// devtools hook, so no game needs a loader of its own. window.__truth.dump() writes the scene as it is shown.
(() => {
  const T = window.__truth = { calls: new Map(), freeze: false, cam: null };
  const hub = window.__THREE_DEVTOOLS__ = new EventTarget();
  hub.addEventListener('observe', e => {
    const r = e.detail;
    if (!r?.isWebGLRenderer) return;
    const render = r.render.bind(r);
    r.render = (scene, camera) => {
      if (scene?.isScene && camera?.isPerspectiveCamera && !(camera.fov === 90 && camera.aspect === 1)) {
        const t = r.getRenderTarget();
        if (T.cam) { // a named camera: the game's logic has run, we move the eye just before it draws
          camera.position.set(...T.cam.from); camera.lookAt(...T.cam.to); camera.fov = T.cam.fov;
          camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
        }
        // one entry per scene, so a game that draws many small scenes each frame cannot push the world out
        const area = t ? t.width * t.height : r.domElement.width * r.domElement.height, was = T.calls.get(scene);
        if (!was || area >= was.area || performance.now() - was.at > 500) T.calls.set(scene, { r, render, scene, camera, area, at: performance.now() });
      }
      return render(scene, camera);
    };
  });
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = fn => raf(function tick(t) { if (T.freeze) return raf(tick); fn(t); });

  const main = () => { // the scene with the most meshes among those drawn
    const count = s => { let n = 0; s.traverse(o => o.isMesh && n++); return n; };
    return [...T.calls.values()].map(c => [count(c.scene), c]).filter(([n]) => n).sort((a, b) => b[0] - a[0] || b[1].at - a[1].at)[0]?.[1];
  };

  T.dump = async ({ maxTex = 1024, skyRadius = 100 }) => {
    const call = main();
    if (!call) throw new Error('no three.js render seen');
    const { r, render, scene, camera } = call;
    scene.updateMatrixWorld(true);
    const b64 = buffer => new Promise(done => { const f = new FileReader(); f.onload = () => done(f.result.slice(f.result.indexOf(',') + 1)); f.readAsDataURL(new Blob([buffer])); });
    const out = { geometries: {}, materials: {}, textures: {}, objects: [], lights: [], fill: [], skipped: {}, warnings: {} };
    const note = (bag, what) => bag[what] = (bag[what] ?? 0) + 1;
    const label = o => { const n = []; for (; o && o !== scene; o = o.parent) if (o.name) n.unshift(o.name); return n.join('/') || '(unnamed)'; };
    const jobs = [], paint = new Set();

    let reader = null;
    const decode = (t, w, h) => { // draw it to an off-screen target with a program of our own and read it back
      const gl = r.getContext();
      r.initTexture(t);
      const handle = r.properties.get(t).__webglTexture;
      if (!handle) return null;
      if (!reader) {
        const program = gl.createProgram();
        for (const [kind, code] of [[gl.VERTEX_SHADER, 'out vec2 v; void main() { v = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; gl_Position = vec4(v * 2. - 1., 0., 1.); }'],
          [gl.FRAGMENT_SHADER, 'precision highp float; uniform sampler2D map; uniform bool srgb; in vec2 v; out vec4 o; void main() { o = textureLod(map, v, 0.); if (srgb) o.rgb = mix(o.rgb * 12.92, 1.055 * pow(o.rgb, vec3(1. / 2.4)) - .055, step(.0031308, o.rgb)); }']]) {
          const shader = gl.createShader(kind); gl.shaderSource(shader, '#version 300 es\n' + code); gl.compileShader(shader); gl.attachShader(program, shader);
        }
        gl.linkProgram(program);
        reader = { program, srgb: gl.getUniformLocation(program, 'srgb'), vao: gl.createVertexArray() };
      }
      const k = Math.min(1, maxTex / Math.max(w, h)), W = Math.round(w * k), H = Math.round(h * k);
      const fbo = gl.createFramebuffer(), target = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, target); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, W, H);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target, 0);
      gl.bindTexture(gl.TEXTURE_2D, handle); gl.viewport(0, 0, W, H);
      for (const flag of [gl.BLEND, gl.DEPTH_TEST, gl.CULL_FACE, gl.SCISSOR_TEST]) gl.disable(flag);
      gl.colorMask(true, true, true, true);
      gl.useProgram(reader.program); gl.uniform1i(reader.srgb, t.colorSpace === 'srgb'); gl.bindVertexArray(reader.vao); gl.bindSampler(0, null);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const data = new Uint8ClampedArray(W * H * 4);
      gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, data);
      gl.deleteFramebuffer(fbo); gl.deleteTexture(target); gl.bindVertexArray(null); r.resetState();
      return new ImageData(data, W, H);
    };

    const texture = t => {
      if (!t) return null;
      if (t.uuid in out.textures) return out.textures[t.uuid] ? t.uuid : null;
      const img = t.image, w = img?.videoWidth || img?.width, h = img?.videoHeight || img?.height;
      const canvas = document.createElement('canvas');
      let ok = false;
      if (w && h && t.isCompressedTexture && !t.isCompressedArrayTexture) { // KTX2: only the GPU can read it
        const pixels = decode(t, w, h);
        if (pixels) { canvas.width = pixels.width; canvas.height = pixels.height; canvas.getContext('2d').putImageData(pixels, 0, 0); ok = true; }
      } else if (w && h && !t.isCompressedTexture && !t.isCubeTexture && !t.isRenderTargetTexture) {
        const k = Math.min(1, maxTex / Math.max(w, h));
        canvas.width = Math.max(1, Math.round(w * k)); canvas.height = Math.max(1, Math.round(h * k));
        const g = canvas.getContext('2d');
        try {
          if (img.data) {
            if (img.data instanceof Uint8Array || img.data instanceof Uint8ClampedArray) {
              const n = img.data.length / (w * h), raw = new ImageData(w, h);
              for (let i = 0; i < w * h; i++) for (let c = 0; c < 4; c++) raw.data[i * 4 + c] = c < n ? img.data[i * n + c] : c === 3 ? 255 : img.data[i * n];
              const full = document.createElement('canvas'); full.width = w; full.height = h; full.getContext('2d').putImageData(raw, 0, 0);
              g.drawImage(full, 0, 0, canvas.width, canvas.height); ok = true;
            }
          } else { g.drawImage(img, 0, 0, canvas.width, canvas.height); ok = true; }
        } catch { }
      }
      if (!ok) { out.textures[t.uuid] = null; note(out.warnings, `texture not readable (${t.name || t.constructor.name}), flat colour used`); return null; }
      if (t.matrixAutoUpdate) t.updateMatrix();
      const m = t.matrix.elements;
      out.textures[t.uuid] = { srgb: t.colorSpace === 'srgb', flip: !t.flipY, scale: [m[0], m[4]], offset: [m[6], m[7]] };
      jobs.push(window.__put(t.uuid + '.png', canvas.toDataURL('image/png').split(',')[1]));
      return t.uuid;
    };

    const material = m => {
      if (out.materials[m.uuid]) return m.uuid;
      const basic = !!m.isMeshBasicMaterial;
      const patched = !basic && Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile');
      if (patched) paint.add(m);
      const e = m.emissive && !basic ? m.emissive.toArray().map(v => v * (m.emissiveIntensity ?? 1)) : [0, 0, 0];
      out.materials[m.uuid] = {
        name: m.name, patched, basic, color: m.color?.toArray() ?? [.5, .5, .5], rough: m.roughness ?? 1, metal: m.metalness ?? 0, emissive: e,
        map: texture(m.map), emissiveMap: texture(m.emissiveMap), roughMap: texture(m.roughnessMap), metalMap: texture(m.metalnessMap),
        normalMap: texture(m.normalMap), normalScale: m.normalScale?.x ?? 1, alphaMap: texture(m.alphaMap),
        opacity: m.transparent ? m.opacity : 1, transparent: !!m.transparent, alphaTest: m.alphaTest || 0,
        vertexColors: !!m.vertexColors, front: m.side === 0, transmission: m.transmission || 0, ior: m.ior || 1.5,
      };
      const made = out.materials[m.uuid];
      if (!basic && m.map && !made.map) { made.patched = true; paint.add(m); } // unreadable colour: photograph it
      return m.uuid;
    };

    const geometry = (o, deformed) => {
      const g = o.geometry, key = deformed ? o.uuid : g.uuid;
      if (out.geometries[key]) return key;
      const P = g.attributes.position, n = P.count, arrays = [];
      const pos = new Float32Array(n * 3), v = o.position.clone();
      for (let i = 0; i < n; i++) { if (deformed) o.getVertexPosition(i, v); else v.fromBufferAttribute(P, i); pos.set([v.x, v.y, v.z], i * 3); }
      const info = { n, normal: false, uv: false, color: false };
      arrays.push(pos);
      const take = (a, k) => { const f = new Float32Array(n * k); for (let i = 0; i < n; i++) { f[i * k] = a.getX(i); f[i * k + 1] = a.getY(i); if (k > 2) f[i * k + 2] = a.getZ(i); } arrays.push(f); };
      if (!deformed && g.attributes.normal) { info.normal = true; take(g.attributes.normal, 3); }
      if (g.attributes.uv) { info.uv = true; take(g.attributes.uv, 2); }
      if (g.attributes.color) { info.color = true; take(g.attributes.color, 3); }
      const total = g.index ? g.index.count : n;
      const start = g.drawRange.start, end = Math.min(total, start + g.drawRange.count);
      const index = new Uint32Array(Math.max(0, end - start));
      for (let i = start; i < end; i++) index[i - start] = g.index ? g.index.getX(i) : i;
      arrays.push(index);
      info.index = index.length;
      info.groups = Array.isArray(o.material) ? g.groups.map(q => [q.start - start, q.count, q.materialIndex]) : null;
      out.geometries[key] = info;
      jobs.push(b64(new Blob(arrays)).then(s => window.__put(key + '.bin', s)));
      return key;
    };

    const radius = o => {
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      if (o.isInstancedMesh) { o.computeBoundingSphere(); return o.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis(); }
      return (o.geometry.boundingSphere?.radius ?? 0) * o.matrixWorld.getMaxScaleOnAxis();
    };
    const isSky = o => {
      const m = [].concat(o.material)[0];
      if (!(m?.isShaderMaterial || m?.isMeshBasicMaterial) || radius(o) < skyRadius || /(water|sea|flood|ocean)(?![a-z])/i.test(o.name + ' ' + m.name)) return false;
      if (m.isShaderMaterial && m.blending !== 2 && !/smoke|mist|fog|rain|fire/i.test(o.name)) return true; // a painted backdrop
      return m.depthWrite === false || m.fog === false || /sky|star|moon|cloud|dome|horizon|aurora/i.test(label(o));
    };
    const sky = new Set(), emitters = [];
    const walk = o => {
      if (!o.visible) return;
      if (o.isLight) light(o);
      else if (o.isSprite || o.isPoints || o.isLine) note(out.skipped, o.isSprite ? 'sprites' : o.isPoints ? 'points' : 'lines');
      else if (o.isMesh && camera.layers.test(o.layers)) mesh(o);
      for (const c of o.children) walk(c);
    };
    const light = o => {
      const e = o.matrixWorld.elements, p = [e[12], e[13], e[14]];
      if (!(o.intensity > 0) || o.color && !o.color.toArray().some(c => c > 0)) return;
      const t = o.target?.matrixWorld.elements;
      const l = { type: o.type, name: label(o), color: o.color?.toArray() ?? [1, 1, 1], intensity: o.intensity, distance: o.distance ?? 0, decay: o.decay ?? 2,
        angle: o.angle, penumbra: o.penumbra, p, to: t ? [t[12], t[13], t[14]] : null, shadow: !!o.castShadow, width: o.width, height: o.height, matrix: Array.from(e) };
      // hemisphere, ambient, probes and probe grids are fill: only lights with a place or a direction are lamps
      if (o.isPointLight || o.isSpotLight || o.isDirectionalLight || o.isRectAreaLight) out.lights.push(l); else out.fill.push(l);
    };
    const mesh = o => {
      if (o.isBatchedMesh) return note(out.skipped, 'batched mesh ' + label(o));
      if (isSky(o)) return void sky.add(o);
      const mats = [].concat(o.material);
      const usable = mats.map(m => {
        if (!m.visible || m.colorWrite === false) return null;
        if (m.blending === 2) return note(out.skipped, 'additive glow (a fake of light)'), null;
        if (m.transparent && m.opacity < .02) return null;
        if (m.isShaderMaterial) {
          if (!/(water|sea|flood|ocean)(?![a-z])|puddle/i.test(o.name + ' ' + m.name) || /fire|smoke|vapour|flame/i.test(label(o))) return note(out.skipped, 'custom shader mesh ' + label(o)), null;
          note(out.warnings, 'custom water shader replaced by dark glossy water: ' + label(o));
          out.materials[m.uuid] ??= { name: 'water', basic: false, color: [.012, .018, .022], rough: .12, metal: 0, emissive: [0, 0, 0], opacity: 1, alphaTest: 0, front: false };
          return m.uuid;
        }
        return material(m);
      });
      if (!usable.some(Boolean)) return;
      const deformed = o.isSkinnedMesh || Object.keys(o.geometry.morphAttributes).length > 0;
      const key = geometry(o, deformed), name = label(o);
      const add = (matrix, tint) => out.objects.push({ g: key, m: usable, matrix: Array.from(matrix.elements), tint, name });
      if (o.isInstancedMesh) {
        const own = o.matrixWorld.clone(), world = o.matrixWorld.clone(), c = o.instanceColor;
        for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, own); world.multiplyMatrices(o.matrixWorld, own); add(world, c ? [c.getX(i), c.getY(i), c.getZ(i)] : null); }
      } else add(o.matrixWorld, null);
      const glow = usable.some(id => id && (Math.max(...out.materials[id].emissive) > .2 || out.materials[id].basic && Math.max(...out.materials[id].color) > .3));
      if (glow && !o.isInstancedMesh) {
        o.geometry.computeBoundingBox();
        const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
        emitters.push([b.min.toArray(), b.max.toArray()]);
      } else if (glow) {
        const own = o.matrixWorld.clone(), v = o.position.clone();
        for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, own); v.setFromMatrixPosition(own).applyMatrix4(o.matrixWorld); emitters.push([v.toArray(), v.toArray()]); }
      }
    };
    walk(scene);

    // is there something that visibly glows where each lamp stands?
    for (const l of out.lights) if (/Point|Spot/.test(l.type)) {
      l.source = +Math.min(999, ...emitters.map(([a, b]) => Math.hypot(...l.p.map((v, i) => Math.max(a[i] - v, 0, v - b[i]))))).toFixed(2);
    }
    const fog = scene.fog;
    out.fog = fog ? { color: fog.color.toArray(), density: fog.density ?? null, near: fog.near ?? null, far: fog.far ?? null } : null;
    out.toneMapping = r.toneMapping;
    out.exposure = r.toneMappingExposure;
    out.hadEnvironment = !!scene.environment;
    out.environmentIntensity = scene.environmentIntensity;
    out.camera = { matrix: Array.from(camera.matrixWorld.elements), projection: Array.from(camera.projectionMatrix.elements), near: camera.near, far: camera.far };

    // Materials that paint themselves in a patched shader (soot, wet, wear): photograph the colour the game gives
    // them from this camera (white light from everywhere, minus the same picture with that light off).
    const lamp = [];
    scene.traverse(o => { if (o.isLight && o.visible) lamp.push(o); });
    const white = lamp.find(o => o.isHemisphereLight);
    if (white && Object.values(out.materials).some(m => m.patched)) {
      const was = [white.color.clone(), white.groundColor.clone(), white.intensity, r.toneMapping, r.autoClear, r.getRenderTarget(), scene.environment, scene.background, scene.fog, camera.view];
      const off = [];
      scene.traverse(o => {
        const m = o.material && [].concat(o.material)[0];
        if (o.visible && (o.isLight && o !== white || o.isSprite || o.isPoints || o.isLine || m && (m.isShaderMaterial || m.blending === 2 || m.transparent && !m.alphaTest))) { o.visible = false; off.push(o); }
      });
      const metals = [...paint].map(m => [m, m.metalness]);
      for (const [m] of metals) m.metalness = 0; // a metal has no diffuse colour to photograph
      white.color.setRGB(1, 1, 1); white.groundColor.setRGB(1, 1, 1);
      r.toneMapping = 0; r.autoClear = true; r.setRenderTarget(null); scene.environment = scene.background = scene.fog = null;
      const W = r.domElement.width, H = r.domElement.height, c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d', { willReadFrequently: true });
      const shot = intensity => { white.intensity = intensity; render(scene, camera); g.clearRect(0, 0, W, H); g.drawImage(r.domElement, 0, 0); return g.getImageData(0, 0, W, H); };
      const lit = shot(Math.PI), dark = shot(0), lin = new Float32Array(256);
      for (let i = 0; i < 256; i++) { const v = i / 255; lin[i] = v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }
      for (let i = 0; i < lit.data.length; i++) {
        if (i % 4 === 3) { lit.data[i] = 255; continue; }
        const v = Math.max(0, lin[lit.data[i]] - lin[dark.data[i]]);
        lit.data[i] = 255 * (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055);
      }
      g.putImageData(lit, 0, 0);
      jobs.push(window.__put('albedo.png', c.toDataURL('image/png').split(',')[1]));
      out.albedo = true;
      for (const o of off) o.visible = true;
      for (const [m, v] of metals) m.metalness = v;
      white.color.copy(was[0]); white.groundColor.copy(was[1]); white.intensity = was[2];
      [r.toneMapping, r.autoClear] = [was[3], was[4]]; r.setRenderTarget(was[5]); [scene.environment, scene.background, scene.fog] = [was[6], was[7], was[8]];
    } else if (Object.values(out.materials).some(m => m.patched)) note(out.warnings, 'no hemisphere light to photograph patched colours with: truth uses plain colour and maps');

    // The sky as the game draws it (background and sky meshes only), six faces, no tone mapping.
    const hidden = [];
    scene.traverse(o => { if ((o.isMesh || o.isPoints || o.isSprite || o.isLine) && o.visible && !sky.has(o)) { o.visible = false; hidden.push(o); } });
    const cam = camera.clone(); cam.fov = 90; cam.aspect = 1; cam.near = .1; cam.far = 1e5; cam.clearViewOffset(); cam.updateProjectionMatrix();
    cam.position.setFromMatrixPosition(camera.matrixWorld); cam.scale.set(1, 1, 1); cam.layers.mask = camera.layers.mask;
    const N = Math.min(512, r.domElement.width, r.domElement.height), pr = r.getPixelRatio();
    const keep = [r.toneMapping, r.autoClear, r.getRenderTarget()], fogWas = scene.fog;
    r.toneMapping = 0; r.autoClear = true; scene.fog = null; r.setRenderTarget(null); r.setScissorTest(false); r.setViewport(0, 0, N / pr, N / pr);
    out.sky = { faces: [], meshes: [...sky].map(label),
      linear: [...sky].some(o => [].concat(o.material).some(m => m.isShaderMaterial && !/colorspace_fragment|linearToOutputTexel/.test(m.fragmentShader))) };
    const face = document.createElement('canvas'); face.width = face.height = N;
    for (const [i, d] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].entries()) {
      cam.up.set(0, d[1] ? 0 : 1, d[1] ? d[1] : 0);
      cam.lookAt(cam.position.x + d[0], cam.position.y + d[1], cam.position.z + d[2]);
      cam.updateMatrixWorld(true);
      render(scene, cam);
      face.getContext('2d').drawImage(r.domElement, 0, r.domElement.height - N, N, N, 0, 0, N, N);
      out.sky.faces.push(Array.from(cam.matrixWorld.elements));
      jobs.push(window.__put(`sky${i}.png`, face.toDataURL('image/png').split(',')[1]));
    }
    for (const o of hidden) o.visible = true;
    [r.toneMapping, r.autoClear] = keep; r.setRenderTarget(keep[2]); scene.fog = fogWas; r.setViewport(0, 0, r.domElement.width / pr, r.domElement.height / pr);
    await Promise.all(jobs);
    return out;
  };
})();
