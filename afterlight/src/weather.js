// Coordinates are in the shots’ 1600 × 900 design space. The weather
// follows the same cover crop as the still, including on narrow screens.
const W = 1600;
const H = 900;
const TAU = Math.PI * 2;
const { sin, cos } = Math;
const cycle = x => x - Math.floor(x);

// Each light source, patch of water and drift of dust belongs to a particular
// part of the scene. Keep the character's eyes and the dialogue in clear air.
const scenes = {
  title: { focus: [0.76, 0.35], rain: 0.84, slope: 0.17, lamp: [1056, 613], embers: 15, water: [501, 477, 419, 211], beam: [935, 116] },
  light: { rain: 0.14, lamp: [1112, 235], embers: 4 },
  mara: { focus: [0.78, 0.3], rain: 0.59, slope: 0.17, lamp: [824, 886, 1.18], water: [12, 650, 481, 218] },
  sil: { focus: [0.3, 0.3], rain: 0.78, slope: -0.2, lamp: [1403, 78, 0.64] },
  teo: { focus: [0.48, 0.3], dust: [964, 35, 393, 375], lamp: [1040, 164, 0.4] },
  ines: { focus: [0.78, 0.3], glass: [354, 5, 401, 364], lamp: [299, 357, 0.66] },
  ferry: { rain: 0.87, slope: 0.28, lamp: [1338, 97, 0.94], water: [14, 565, 369, 294] },
  market: { rain: 0.39, slope: 0.07, water: [437, 647, 243, 209], lamp: [669, 144, 0.67] },
  gate: { rain: 0.91, slope: 0.11, beam: [1015, 127], lamp: [1514, 170, 0.51] },
  pump: { dust: [705, 91, 494, 449], lamp: [592, 151, 0.45], water: [552, 707, 254, 155] },
  vault: { dust: [388, 148, 291, 455], lamp: [1183, 299, 0.63], water: [326, 708, 206, 137] },
  spire: { dust: [16, 235, 419, 368], glass: [244, 17, 653, 467], lamp: [74, 144, 0.88] },
  storm: { rain: 1.37, slope: 0.49, beam: [1332, 284], lamp: [212, 404, 0.58] },
  grief: { rain: 0.18, water: [761, 517, 333, 237], beam: [1001, 363], haze: [804, 466, 659] },
  dawn: { water: [729, 580, 421, 103], haze: [750, 354, 481], lamp: [66, 123, 0.59] },
  radio: { glass: [952, 40, 608, 428], dust: [85, 128, 568, 355], lamp: [372, 47, 0.85] },
  channel: { glass: [1274, 26, 302, 493], lamp: [47, 457, 0.48] },
  crossing: { rain: 0.52, slope: 0.06, lamp: [919, 677, 0.64], water: [728, 312, 193, 97] },
  hands: { rain: 0.16, slope: 0.12, water: [729, 19, 384, 131] },
  order: { lamp: [571, 460, 0.74], dust: [445, 508, 271, 184], glass: [543, 7, 457, 247] },
  siblings: { focus: [0.5, 0.15], dust: [595, 88, 348, 536], lamp: [812, 268, 0.6], water: [347, 795, 476, 81] },
  bell: { rain: 0.49, slope: -0.1, lamp: [1561, 275, 0.67], water: [393, 752, 1078, 114] },
  memory: { lamp: [1193, 65, 0.67], glass: [95, 27, 1312, 810], water: [904, 508, 473, 102] },
  oldgate: { lamp: [85, 208, 0.8], glass: [30, 216, 298, 275], water: [892, 619, 210, 251] },
  stations: { dust: [352, 95, 843, 444] },
  'quince-arrival': { focus:[.7,.42],rain:.92,slope:.18,water:[253,725,900,173],lamp:[1439,131,.85] },
  'quince-wake': { focus:[.7,.32],rain:.86,slope:.24,water:[11,561,353,199] },
  'quince-home': { focus:[.55,.36],glass:[3,63,180,370],lamp:[855,55,.46] },
  'sil-helm': { focus: [.34,.27], glass: [964,0,401,362], lamp: [810,74,.52] },
  'sil-rescue': { focus: [.42,.21], rain: 1.08, slope: .27, lamp: [233,78,.75] },
  'sil-morning': { focus: [.45,.3], water: [1030,660,491,191], haze: [1252,552,362] },
  'mara-phone': { focus: [.28,.27], rain:.56, slope:.07, water:[905,633,524,167] },
  'mara-office': { focus: [.67,.19], glass: [1210,24,370,376], lamp: [379,484,.61] },
  'mara-morning': { focus: [.62,.29], water:[65,542,432,183], haze:[250,342,418] },
  'teo-phone': { focus: [.74,.32], dust:[131,160,615,402], lamp:[1369,113,.53] },
  'teo-strain': { focus: [.74,.34], rain:.56, slope:-.2, water:[264,685,381,182] },
  'teo-relief': { focus: [.68,.27], dust:[125,56,448,373] },
  'ines-office': { focus: [.8,.3], glass:[0,0,359,284], lamp:[419,426,.65] },
  'ines-morning': { focus: [.61,.3], glass:[52,34,577,496] },
  'inspect-key': { focus: [.7,.38], rain:.1 },
  'inspect-letters': { focus: [.7,.38], rain:.1 },
  'inspect-lamp': { focus: [.7,.38], rain:.1, lamp:[1303,307,.52] },
  'inspect-pencil': { focus: [.7,.38], rain:.1 },
  'echo-pump-living': { focus:[.42,.4], water:[205,648,1246,212], lamp:[1335,144,.55] },
  'echo-pump-rent': { focus:[.6,.33], dust:[246,47,581,335], water:[381,759,746,92] },
  'echo-pump-empty': { focus:[.52,.35], water:[25,675,1139,179] },
  'echo-pump-receipt': { focus:[.62,.42], lamp:[807,362,.55], dust:[53,88,500,280] },
  'echo-ferry-living': { focus:[.58,.45], rain:.8, slope:.22, water:[707,536,868,301] },
  'echo-ferry-rent': { focus:[.43,.38], rain:.61, slope:.21, water:[392,718,1100,177] },
  'echo-ferry-receipt': { focus:[.56,.37], rain:.73, slope:.17 },
  'echo-ferry-empty': { focus:[.53,.39], rain:.78, slope:.2 },
  'echo-spire-living': { focus:[.54,.4], dust:[596,13,547,327] },
  'echo-spire-rent': { focus:[.54,.33], rain:.32, slope:.18 },
  'echo-spire-receipt': { focus:[.46,.52], dust:[138,65,854,391] },
  'echo-spire-empty': { focus:[.44,.31], rain:.64, slope:.17 },
  'ep-pump-palm': { focus: [.7,.47], dust:[741,66,536,223], lamp:[1312,258,.46] },
};

// New inserts can inherit the scene's air without inventing a light source.
const moods = {
  title: { rain: 0.48 },
  rain: { rain: 0.69 },
  storm: { rain: 1.22, slope: 0.42 },
  grief: { rain: 0.21 },
  warm: { dust: [199, 110, 743, 581] },
  machine: { dust: [88, 91, 1111, 521] },
  tension: { rain: 0.25 },
  hush: { dust: [141, 139, 987, 381] },
  dawn: { haze: [832, 405, 520] },
};

function halo(context, x, y, radius, color, opacity) {
  const tint = context.createRadialGradient(x, y, 0, x, y, radius);
  tint.addColorStop(0, `rgba(${color}, ${opacity})`);
  tint.addColorStop(0.42, `rgba(${color}, ${opacity * 0.32})`);
  tint.addColorStop(1, `rgba(${color}, 0)`);
  context.fillStyle = tint;
  context.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
}

function streaks(ctx, seeds, time, strength, slope, detail) {
  const gust = 19 * sin(0.94 * time) + 6 * sin(time * 2.11);
  ctx.strokeStyle = '#b4dfed';
  // A longer exposure in the foreground, with the wind carrying the entire
  // sheet of rain together. Wrap in the direction of travel, beyond frame.
  for (let layer = 0; layer < 3; layer++) {
    const n = Math.floor([168, 75, 18][layer] * strength * detail);
    const speed = [441, 732, 1190][layer] * (0.94 + strength * 0.13);
    ctx.lineWidth = [0.68, 0.96, 1.35][layer];
    ctx.globalAlpha = [0.105, 0.139, 0.112][layer];
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const [u, v, z] = seeds[i + 300 * layer];
      const fall = time * speed * (0.88 + z * 0.27);
      const y = cycle(v + fall / 1040) * 1040 - 70;
      const x = cycle(u - (fall * slope + gust * (layer + 1)) / 1740) * 1740 - 70;
      const length = speed * (0.014 + 0.017 * z);
      ctx.moveTo(x, y);
      ctx.lineTo(x - length * slope, y + length);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function condensation(ctx, seeds, time, [x, y, w, h], count) {
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = '#dcf2f2';
  for (let i = 0; i < count; i++) {
    const [u, v, z, phase] = seeds[i + 137];
    const life = cycle(phase + time / (7 + z * 10));
    const slide = Math.pow(life, 3) * (23 + 91 * z);
    const cx = x + u * w + 1.1 * sin(slide * 0.15);
    const cy = y + (h - 105) * v + slide;
    const size = (1 + z * 2.1) * Math.min(1, life * 5);
    ctx.globalAlpha = sin(life * Math.PI) * 0.15;
    ctx.beginPath();
    ctx.ellipse(cx, cy, size, size * 1.21, 0, 0.72, 2.82);
    ctx.stroke();
    ctx.globalAlpha *= 0.44;
    ctx.beginPath();
    ctx.moveTo(cx + 0.2, cy - 2);
    ctx.lineTo(cx - 0.7, cy - Math.min(28, slide));
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function ripples(ctx, seeds, time, [x, y, w, h], count, dawn) {
  ctx.strokeStyle = dawn ? '#ffe3aa' : '#a4ddde';
  for (let i = 0; i < count; i++) {
    const [u, v, z, phase] = seeds[i + 74];
    const age = cycle(time / (1.68 + z * 1.19) + phase);
    const radius = (1 + age * 20) * (0.6 + v);
    const cx = x + u * w;
    const cy = y + v * h;
    ctx.lineWidth = 0.5 + v * 0.76;
    ctx.globalAlpha = (0.12 + 0.13 * z) * sin(age * Math.PI) * (1 - age);
    ctx.beginPath();
    if (dawn) {
      ctx.moveTo(cx - radius, cy);
      ctx.quadraticCurveTo(cx, cy + 1.5, cx + radius, cy);
    } else {
      ctx.ellipse(cx, cy, radius, radius * 0.19, 0, 0.24, 2.7);
      ctx.moveTo(cx - radius * 0.82, cy - radius * 0.11);
      ctx.ellipse(cx, cy, radius, radius * 0.19, 0, 3.75, 5.17);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function driftingDust(ctx, seeds, time, [x, y, w, h], count) {
  ctx.fillStyle = '#ffdf9d';
  for (let i = 0; i < count; i++) {
    const [u, v, z, phase] = seeds[i + 208];
    const life = cycle(time / (11 + 12 * z) + phase);
    const cx = x + u * w + 25 * sin(v * 18 + time * 0.31) + 59 * life;
    const cy = y + v * h + 10 * cos(u * 19 + time * 0.52) - 56 * life;
    ctx.globalAlpha = sin(life * Math.PI) * (0.1 + 0.22 * z);
    ctx.beginPath();
    ctx.ellipse(cx, cy, 0.5 + z, 0.6 + z, time * 0.3 + phase * TAU, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function flame(ctx, seeds, time, [x, y, size = 1], count) {
  // The glow breathes at three different rates, far below a flashing light.
  const pulse = 0.72 + 0.14 * sin(time * 2.35) + 0.07 * sin(time * 5.1) + 0.05 * sin(time * 9.4);
  halo(ctx, x, y, size * 206, '255,130,53', pulse * 0.18);
  halo(ctx, x, y, size * 84, '255,210,132', pulse * 0.26);
  ctx.strokeStyle = '#ff9c46';
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const [u, v, z, phase] = seeds[i + 32];
    const age = cycle(time / (3.3 + 2.6 * z) + phase);
    const eddy = age * 8 + 4 * v;
    const cx = x + (u - 0.5) * 112 - age * (66 + 162 * v) + sin(eddy) * 19;
    const cy = y - 65 - age * (183 + 188 * z) + 4 * cos(eddy);
    ctx.globalAlpha = sin(age * Math.PI) * (0.46 + 0.52 * v) * (0.83 + 0.17 * cos(eddy * 4));
    ctx.lineWidth = 0.78 + 1.46 * z;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx - v * 1.6, cy - z * 3.55);
    ctx.stroke();
    if (z > 0.48) halo(ctx, cx, cy, 7, '255,99,0', 0.5);
  }
  ctx.lineCap = 'butt';
  ctx.globalAlpha = 1;
}

export class Weather {
  /** @param {HTMLCanvasElement} canvas */
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: true });
    if (!this.ctx) throw new Error('Canvas 2D is unavailable for the weather layer.');
    this.art = 'title';
    this.mood = 'title';
    this.quality = 'high';
    this.paused = false;
    this.destroyed = false;
    this.time = 0;
    this.lastFrame = 0;
    this.raf = 0;
    this.seeds = Array.from({ length: 640 }, () => Array.from({ length: 4 }, () => Math.random()));
    this.resize = this.resize.bind(this);
    this.tick = this.tick.bind(this);
    this.sync = this.sync.bind(this);
    this.observer = new ResizeObserver(this.resize);
    this.observer.observe(canvas);
    document.addEventListener('visibilitychange', this.sync);
    this.resize();
  }

  setScene(art, mood) {
    if (this.destroyed || (this.art === art && this.mood === mood)) return;
    this.art = art;
    this.mood = mood;
    if (this.quality !== 'off' && !document.hidden) this.render();
  }

  setQuality(quality) {
    if (!['high', 'low', 'off'].includes(quality)) throw new Error('Unknown weather quality: ' + quality);
    if (this.destroyed || quality === this.quality) return;
    this.quality = quality;
    this.resize();
  }

  setPaused(paused) {
    this.paused = paused;
    this.sync();
  }

  resize() {
    if (this.destroyed) return;
    const { clientWidth: width, clientHeight: height } = this.canvas;
    const budget = this.quality === 'high' ? 2130000 : 630000;
    const scale = Math.min(window.devicePixelRatio, Math.sqrt(budget / Math.max(1, width * height)));
    this.canvas.width = this.quality === 'off' ? 1 : Math.round(width * scale);
    this.canvas.height = this.quality === 'off' ? 1 : Math.round(height * scale);
    if (this.quality !== 'off' && !document.hidden) this.render();
    this.sync();
  }

  sync() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.lastFrame = 0;
    if (this.destroyed || document.hidden || this.paused || this.quality === 'off') return;
    if (this.canvas.width && this.canvas.height) this.raf = requestAnimationFrame(this.tick);
  }

  tick(now) {
    const interval = this.quality === 'high' ? 1000 / 30 : 1000 / 20;
    const elapsed = now - this.lastFrame;
    if (!this.lastFrame || elapsed >= interval - 0.5) {
      if (this.lastFrame) this.time += Math.min(elapsed, 100) / 1000;
      this.lastFrame = now;
      this.render();
    }
    this.raf = requestAnimationFrame(this.tick);
  }

  render() {
    const { ctx, art, mood, seeds, time, canvas } = this;
    const { width, height } = canvas;
    if (!width || !height) return;
    const scene = scenes[art] ?? moods[mood] ?? moods.hush;
    const detail = this.quality === 'high' ? 1 : 0.5;
    const wet = (scene.rain || 0) * (mood === 'storm' ? 1.15 : 1);
    const scale = Math.max(width / W, height / H);
    ctx.resetTransform();
    ctx.clearRect(0, 0, width, height);
    const [fx, fy] = scene.focus ?? [0.5, 0.5];
    ctx.setTransform(scale, 0, 0, scale, (width - W * scale) * fx, (height - H * scale) * fy);

    if (scene.beam) {
      const [x, y] = scene.beam;
      halo(ctx, x, y, 87, '255,179,84', 0.18 + 0.13 * cos(time * 1.08));
    }
    if (scene.haze) {
      const [x, y, radius] = scene.haze;
      ctx.save();
      ctx.scale(1, 0.32);
      const cool = art === 'grief';
      halo(ctx, x + sin(time * 0.23) * 69, y / 0.32, radius,
        cool ? '168,194,193' : '255,222,171', 0.112 + sin(time * 0.45) * 0.027);
      ctx.restore();
    }
    if (scene.water) ripples(ctx, seeds, time, scene.water, 30 * detail, art === 'dawn');
    if (scene.dust) driftingDust(ctx, seeds, time, scene.dust, 28 * detail);
    if (scene.lamp) flame(ctx, seeds, time, scene.lamp, (scene.embers || 0) * detail);
    if (wet) streaks(ctx, seeds, time, wet, scene.slope || 0.23, detail);
    if (scene.glass) condensation(ctx, seeds, time, scene.glass, 61 * detail);
    if (wet && detail === 1) condensation(ctx, seeds, time, [8, 0, 1580, 874], 20);
  }

  destroy() {
    this.destroyed = true;
    this.sync();
    this.observer.disconnect();
    document.removeEventListener('visibilitychange', this.sync);
    this.canvas.width = 1;
    this.canvas.height = 1;
  }
}
