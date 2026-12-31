// The players and each game's match in progress, on this device only. Nothing leaves the browser.
// All the games share one origin, so they share one list of players.

import { MIN_PLAYERS, MAX_PLAYERS } from './match.js';
import { ICON_NAMES } from './icons.js';

export const GAMES = ['snack-picker', 'poison-drink', 'meal-survivor', 'feed-luncher', 'word-sprayer'];
export const NAME_MAX = 12;

const PLAYERS = 'jrg:players:v1';
const gameKey = (game) => `jrg:${game}:v1`;

function read(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

function write(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private browsing or storage full: the games still work, they just won't resume.
  }
}

/** The saved players, or null if nobody has been set up yet. */
export function loadPlayers() {
  const list = read(PLAYERS);
  if (!Array.isArray(list) || list.length < MIN_PLAYERS || list.length > MAX_PLAYERS) return null;
  if (!list.every((p) => typeof p?.name === 'string' && ICON_NAMES.includes(p.icon))) return null;
  return list.map(({ name, icon }) => ({ name: name.slice(0, NAME_MAX), icon }));
}

export const savePlayers = (players) => write(PLAYERS, players);

/** Players as a match uses them: a blank name becomes "Player 3". */
export const namedPlayers = (players) => players.map((p, i) => ({ name: p.name.trim() || `Player ${i + 1}`, icon: p.icon }));

export const samePlayers = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export const loadGame = (game) => read(gameKey(game));
export const saveGame = (game, data) => write(gameKey(game), data);
