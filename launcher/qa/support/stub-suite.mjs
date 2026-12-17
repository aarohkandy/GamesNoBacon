import http from 'node:http';

const port = Number(process.env.QA_STUB_PORT || 4870);
const host = '127.0.0.1';

const games = new Map([
  ['crosswind', { id: 'crosswind', port: 4781, state: 'stopped', mode: 'solo', error: null, managed: true, available: true }],
  ['afterlight', { id: 'afterlight', port: 4782, state: 'stopped', mode: 'solo', error: null, managed: true, available: true }],
  ['parallax', { id: 'parallax', port: 4783, state: 'stopped', mode: 'solo', error: null, managed: true, available: true }],
]);

function snapshot(game) {
  const supportsLan = game.id === 'crosswind' || game.id === 'parallax';
  return {
    ...game,
    url: game.state === 'running' ? `http://${host}:${port}/game/${game.id}/` : null,
    lanUrls: game.state === 'running' && supportsLan && game.mode === 'lan'
      ? [`http://192.168.1.25:${game.port}`]
      : [],
  };
}

function reply(response, status, type, body) {
  response.writeHead(status, {
    'content-type': type,
    'cache-control': 'no-store',
  });
  response.end(body);
}

function json(response, status, value) {
  reply(response, status, 'application/json; charset=utf-8', JSON.stringify(value));
}

async function requestBody(request) {
  let raw = '';
  for await (const chunk of request) raw += chunk;
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function launcherHtml() {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Arcade Deck QA Fixture</title><link rel="stylesheet" href="/assets/launcher.css"></head>
<body><main><p class="eyebrow">LOCAL ARCADE / QA FIXTURE</p><h1>Choose your world.</h1>
<section class="games">
${[...games.values()].map((game, index) => `<article data-game-id="${game.id}" class="card card-${index + 1}"><img src="/previews/${game.id}.jpg" alt="${game.id} preview"><h2>${game.id}</h2><p>${index === 0 ? 'Tactical team play' : index === 1 ? 'Branching cinematic drama' : 'Body-controlled exploration'}</p><button data-start="${game.id}">Play</button></article>`).join('')}
</section><output id="status" aria-live="polite">Ready</output></main>
<script type="module" src="/assets/launcher.js"></script></body></html>`;
}

function gameHtml(id, surface = 'main') {
  const isStory = id === 'afterlight';
  const isRoam = id === 'parallax' && surface === 'roam';
  const title = id === 'crosswind'
    ? 'Crosswind · Blackwater'
    : isStory
      ? 'Afterlight'
      : isRoam
        ? 'Parallax · Port Meridian'
        : 'Parallax · Tactical 5v5';
  const startLabel = isStory ? 'Begin story' : id === 'parallax' ? 'Play with keyboard' : 'Start match';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} QA Fixture</title><link rel="stylesheet" href="/assets/game.css"></head>
<body data-game-root="${id}" data-surface="${surface}" data-phase="menu"><main><section id="menu"><p class="eyebrow">${title.toUpperCase()}</p><h1>${title}</h1><p>${isStory ? 'Every choice leaves a trace.' : isRoam ? 'A lost signal is calling from beneath the tide.' : id === 'parallax' ? 'Tactical teams at the edge of orbit.' : 'Think. Move. Commit.'}</p><button data-action="start">${startLabel}</button>${id === 'parallax' ? '<button data-action="camera">Start with camera</button>' : ''}<p class="controls">${isStory ? 'Arrow keys choose · Enter confirms' : 'WASD move · Mouse aim · Space interact'}</p></section>
<section id="play" hidden>${isStory ? '<div class="scene"><h2>The glass remembers.</h2><p>A voice reaches you through the rain.</p><button data-choice>Answer the signal</button><button data-choice>Stay silent</button></div>' : '<canvas width="960" height="540"></canvas><div class="hud">LIVE SIMULATION</div>'}</section></main>
<script type="module" src="/assets/game.js" data-game="${id}" data-surface="${surface}"></script></body></html>`;
}

const launcherCss = `*{box-sizing:border-box}body{margin:0;background:radial-gradient(circle at 70% 10%,#24365a,#080b12 55%);color:#f8f5ec;font-family:system-ui,sans-serif;min-height:100vh}main{max-width:1220px;margin:auto;padding:6vh 5vw}.eyebrow{letter-spacing:.2em;color:#87d3ff}h1{font-size:clamp(3rem,8vw,8rem);line-height:.85;margin:.15em 0 .5em}.games{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}.card{background:#111827;border:1px solid #ffffff30;border-radius:18px;overflow:hidden;padding-bottom:18px}.card img{width:100%;aspect-ratio:16/9;object-fit:cover}.card h2,.card p,.card button{margin-left:18px;margin-right:18px}.card h2{text-transform:capitalize;font-size:2rem}.card button{border:0;border-radius:999px;padding:12px 22px;background:#f5c96a;font-weight:800}@media(max-width:850px){.games{grid-template-columns:1fr}.card{display:grid;grid-template-columns:40% 1fr}.card img{grid-row:1/4;height:100%}}`;
const gameCss = `*{box-sizing:border-box}body{margin:0;overflow:hidden;background:#05090e;color:#edf6ff;font-family:system-ui,sans-serif;min-height:100vh}main,section{min-height:100vh}#menu{display:grid;place-content:center;text-align:center;background:radial-gradient(circle,#17345a,#04070b 60%)}h1{font-size:clamp(4rem,12vw,11rem);margin:.05em}.eyebrow{letter-spacing:.3em;color:#7ee7d8}button{padding:15px 28px;border:1px solid #ffffff66;border-radius:99px;background:#f4ca68;font-weight:900}.controls{color:#c7d0d9}canvas{width:100vw;height:100vh;background:#07111d}.hud{position:fixed;top:24px;left:24px;letter-spacing:.2em}.scene{min-height:100vh;padding:15vh 14vw;background:linear-gradient(120deg,#0d1930,#351f3b)}.scene h2{font-size:8vw;max-width:10ch}.scene button{display:block;margin:20px 0}`;

function previewSvg(id) {
  const hue = id === 'crosswind' ? '#f09b5d' : id === 'afterlight' ? '#b488ff' : '#5fe0d0';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"><defs><radialGradient id="g"><stop stop-color="${hue}"/><stop offset="1" stop-color="#07101c"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><text x="70" y="610" font-family="system-ui" font-size="96" font-weight="800" fill="white">${id.toUpperCase()}</text></svg>`;
}

const launcherJs = `const out=document.querySelector('#status');document.querySelectorAll('[data-start]').forEach(button=>button.addEventListener('click',async()=>{const id=button.dataset.start;out.textContent='Starting '+id;const response=await fetch('/api/'+id+'/start',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({mode:'solo'})});const game=await response.json();out.textContent=game.state;}));`;
const gameJs = `const script=document.querySelector('script[data-game]');const id=script.dataset.game,surface=script.dataset.surface;const qa=window.__GAME_QA__={phase:'menu',inputCount:0,frameCount:0,mediaMode:'not-requested',x:0,z:0};if(id==='parallax')Object.defineProperty(window,'__PARALLAX_TEST__',{value:Object.freeze({snapshot:()=>({camera:qa.mediaMode,tracking:'idle',fallbackPlayable:true}),game:()=>({screen:qa.phase==='gameplay'?'play':'title',mode:qa.mediaMode==='camera-stream-active'?'camera':'keyboard',surface,fps:60,roster:surface==='main'?10:undefined,objective:surface==='roam'?'Reach the signal':undefined,x:qa.x,z:qa.z})})});for(const type of ['keydown','pointermove','pointerdown'])addEventListener(type,event=>{qa.inputCount++;if(type==='keydown'&&event.code==='KeyW')qa.z-=1;if(type==='keydown'&&event.code==='KeyS')qa.z+=1;if(type==='keydown'&&event.code==='KeyA')qa.x-=1;if(type==='keydown'&&event.code==='KeyD')qa.x+=1});async function begin(camera){if(camera){qa.mediaMode='fake-device-requested';try{const stream=await navigator.mediaDevices.getUserMedia({video:true,audio:false});qa.mediaMode='camera-stream-active';stream.getTracks().forEach(track=>track.stop())}catch(error){qa.mediaMode='camera-unavailable';}}document.querySelector('#menu').hidden=true;document.querySelector('#play').hidden=false;document.body.dataset.phase='gameplay';qa.phase='gameplay';const canvas=document.querySelector('canvas');if(canvas){const ctx=canvas.getContext('2d');let t=0;function frame(){t++;qa.frameCount++;const g=ctx.createLinearGradient(0,0,canvas.width,canvas.height);g.addColorStop(0,'hsl('+((t/3)%360)+' 70% 20%)');g.addColorStop(1,'#02050a');ctx.fillStyle=g;ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#fff';ctx.fillRect((t*3)%canvas.width,canvas.height/2,8,8);requestAnimationFrame(frame)}requestAnimationFrame(frame)}}document.querySelector('[data-action=start]').addEventListener('click',()=>begin(false));document.querySelector('[data-action=camera]')?.addEventListener('click',()=>begin(true));`;

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url || '/', `http://${host}:${port}`);
  if (request.method === 'GET' && url.pathname === '/') return reply(response, 200, 'text/html; charset=utf-8', launcherHtml());
  if (request.method === 'GET' && url.pathname === '/favicon.ico') return reply(response, 204, 'image/x-icon', '');
  if (request.method === 'GET' && url.pathname === '/api/health') return json(response, 200, { launcher: 'local-game-suite' });
  if (request.method === 'GET' && url.pathname === '/api/status') return json(response, 200, { games: [...games.values()].map(snapshot) });
  if (request.method === 'GET' && url.pathname === '/assets/launcher.css') return reply(response, 200, 'text/css; charset=utf-8', launcherCss);
  if (request.method === 'GET' && url.pathname === '/assets/game.css') return reply(response, 200, 'text/css; charset=utf-8', gameCss);
  if (request.method === 'GET' && url.pathname === '/assets/launcher.js') return reply(response, 200, 'text/javascript; charset=utf-8', launcherJs);
  if (request.method === 'GET' && url.pathname === '/assets/game.js') return reply(response, 200, 'text/javascript; charset=utf-8', gameJs);
  if (request.method === 'GET' && /^\/previews\/(crosswind|afterlight|parallax)\.jpg$/.test(url.pathname)) return reply(response, 200, 'image/svg+xml', previewSvg(url.pathname.split('/').pop().replace('.jpg', '')));
  if (request.method === 'GET' && /^\/game\/(crosswind|afterlight|parallax)\/$/.test(url.pathname)) return reply(response, 200, 'text/html; charset=utf-8', gameHtml(url.pathname.split('/')[2]));
  if (request.method === 'GET' && url.pathname === '/game/parallax/roam.html') return reply(response, 200, 'text/html; charset=utf-8', gameHtml('parallax', 'roam'));

  const action = url.pathname.match(/^\/api\/([^/]+)\/(start|stop)$/);
  if (action && request.method === 'POST') {
    const [, id, operation] = action;
    const game = games.get(id);
    if (!game) return json(response, 404, { error: 'Unknown game' });
    const body = await requestBody(request);
    if (body === null) return json(response, 400, { error: 'Invalid JSON' });
    if (operation === 'start') {
      const mode = body.mode || 'solo';
      if (!['solo', 'lan'].includes(mode)) return json(response, 400, { error: 'Invalid mode' });
      if (mode === 'lan' && !['crosswind', 'parallax'].includes(id)) return json(response, 400, { error: 'LAN mode is supported by Crosswind and Parallax only' });
      game.mode = mode;
      game.state = 'starting';
      game.error = null;
      setTimeout(() => { game.state = 'running'; }, 120);
      return json(response, 202, snapshot(game));
    }
    game.state = 'stopping';
    setTimeout(() => { game.state = 'stopped'; game.mode = 'solo'; }, 80);
    return json(response, 202, snapshot(game));
  }

  return json(response, 404, { error: 'Not found' });
});

server.listen(port, host, () => process.stdout.write(`QA fixture listening on http://${host}:${port}\n`));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit(0)));
