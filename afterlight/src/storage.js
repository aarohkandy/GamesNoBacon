const GAME_KEY = 'afterlight.game.v1';

export function loadGame() {
  const raw = localStorage.getItem(GAME_KEY);
  if (raw === null) return null;
  const save = JSON.parse(raw);
  if (!save || typeof save !== 'object' || Array.isArray(save)) {
    throw new Error('Invalid Afterlight save data');
  }
  return save;
}

export function saveGame(save) {
  localStorage.setItem(GAME_KEY, JSON.stringify(save));
}

export function clearGame() {
  localStorage.removeItem(GAME_KEY);
}
