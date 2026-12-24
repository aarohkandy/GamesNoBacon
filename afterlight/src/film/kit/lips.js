// Fetches the face curves of a voice take (assets/lips/<voice id>.json). The kit's face plays them.
const files = new Map();
export function loadTrack(url) {
  const key = String(url);
  if (!files.has(key)) files.set(key, fetch(url).then(r => {
    if (!r.ok) throw new Error('No lip data: ' + key);
    return r.json();
  }).then(data => {
    for (const set of [data.ch, data.mo ?? {}]) for (const name in set) set[name] = Uint8Array.from(atob(set[name]), c => c.charCodeAt(0));
    return data;
  }).catch(error => { files.delete(key); throw error; }));
  return files.get(key);
}
