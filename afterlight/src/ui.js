const paths = {
  map: '<path d="M4 5h5l5 7h6M4 19h5l5-7M4 5v14"/><circle cx="4" cy="5" r="2"/><circle cx="4" cy="19" r="2"/><circle cx="20" cy="12" r="2"/>',
  notes: '<path d="M5 3h14v18H5zM8 3v18m3-13h5m-5 4h5"/>',
  voice: '<path d="M4 10v4m4-8v12M12 3v18m4-15v12m4-8v4"/>',
  silent: '<path d="M4 10v4m4-5v9m4-5v8m4-15v7m4-3v4M3 3l18 18"/>',
  pause: '<path d="M8 5v14m8-14v14" stroke-width="2.7"/>',
  sound: '<path d="M3 9h4l5-4v14l-5-4H3zm13-1a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  mute: '<path d="M3 9h4l5-4v14l-5-4H3zm13 0 6 6m-6 0 6-6"/>',
  full: '<path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/>',
  exit: '<path d="M10 4v6H4m16 0h-6V4m0 16v-6h6M4 14h6v6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  back: '<path d="M20 12H4m7 7-7-7 7-7"/>',
  chevron: '<path d="m8 5 7 7-7 7"/>',
  arrow: '<path d="M3 12h17m-7-7 7 7-7 7"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  up: '<path d="M12 21V4M6 10l6-6 6 6"/>',
  down: '<path d="M12 3v17M6 14l6 6 6-6"/>',
  loop: '<path d="M4 11a8 8 0 1 1 1.5 6M4 4v7h7"/>',
  play: '<path d="M7 4v16l12-8z"/>',
  lantern: '<path d="M4 19h16m-14 0L8 8h8l2 11M6 8l6-5 6 5m-6 3v5M3 12h1m16 0h1"/>',
};
export const icon = name => `<svg class="glyph" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
export const tool = (id, name, label) => `<button class="tool" data-do="${id}" title="${label}" aria-label="${label}">${icon(name)}</button>`;
export const artURL = key => './assets/' + (['crossing','hands','siblings','order','channel'].includes(key) ? 'art' : 'film') + '/' + key + '.jpg';
export const num = n => String(n).padStart(2, '0');
export const dynamic = (value, state) => typeof value === 'function' ? value(state) : value;
export const mark = `<svg class="mark" viewBox="0 0 96 76" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true">
  <path d="M48 1v18m-4-3h8m-10 7 6-5 6 5M41 25h14m-12 1-3 31m13-31 3 31m-18 0h20m-12-2 2-22 2 22M48 62v11"/>
  <path d="M3 39l36-11L9 33m84 6L57 28l30 5M18 50l19-6m-14 9 14-5m41 2-19-6m14 9-14-5M19 58h14m30 0h14M27 62h16m10 0h16M36 66h7m10 0h7"/>
  <path opacity=".65" d="M21 29a28 28 0 0 1 54 0M17 40v5m62-5v5m-70-2h8m62 0h8M36 8 33 2m27 6 3-6M26 15l-6-6m50 6 6-6M18 24l-8-4m68 4 8-4"/>
  <path fill="currentColor" d="m48 23 2 4-2 4-2-4z"/>
</svg>`;
