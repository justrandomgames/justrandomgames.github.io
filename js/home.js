// The home page: choose the players once, then pick a game. The players are kept on this device and
// used by every game.

import { ICON_NAMES, RANDOM_GLYPH } from './shared/icons.js';
import { MIN_PLAYERS, MAX_PLAYERS } from './shared/match.js';
import { GAMES, NAME_MAX, loadPlayers, savePlayers, namedPlayers, samePlayers, loadGame, saveGame } from './shared/store.js';
import { esc, tile, listNames } from './shared/ui.js';

const TITLES = { 'snack-picker': 'Snack Picker', 'poison-drink': 'Poison Drink', 'meal-survivor': 'Meal Survivor', 'feed-luncher': 'Feed Luncher', 'word-sprayer': 'Word Sprayer' };
const playersEl = document.getElementById('players');
const gamesEl = document.getElementById('games');
const partyEl = document.getElementById('party');

let draft = []; // the players being edited
let open = null; // whose icon list is open

const freeIcons = () => ICON_NAMES.filter((n) => !draft.some((p) => p.icon === n));
const randomIcon = () => { const free = freeIcons(); return free[Math.floor(Math.random() * free.length)]; };
const newPlayer = () => ({ name: '', icon: freeIcons()[0] });

const inProgress = (game) => {
  const match = loadGame(game)?.match;
  return match && !['finished', 'bonusFinished'].includes(match.stage) ? match : null;
};

// ---------- Players ----------
function editPlayers() {
  draft = loadPlayers() ?? [];
  while (draft.length < MIN_PLAYERS) draft.push(newPlayer());
  open = null;
  show(playersEl);
  drawPlayers();
}

function drawPlayers() {
  const rows = draft.map((p, i) => `
    <li class="player p${i}">
      <button class="player__icon" data-action="icons" data-i="${i}" aria-expanded="${open === i}" aria-label="Change player ${i + 1}'s icon">${tile(p.icon)}</button>
      <input class="player__name" data-i="${i}" type="text" maxlength="${NAME_MAX}" autocomplete="off" autocapitalize="words" spellcheck="false"
        placeholder="Player ${i + 1}" aria-label="Player ${i + 1}'s name" value="${esc(p.name)}">
      ${draft.length > MIN_PLAYERS ? `<button class="player__remove" data-action="remove" data-i="${i}" aria-label="Remove player ${i + 1}">×</button>` : ''}
      ${open === i ? `<div class="icons" role="group" aria-label="Player ${i + 1}'s icon">
        <button class="icons__pick icons__random" data-action="random" data-i="${i}" aria-label="Random icon"><span class="tile"><svg viewBox="0 0 256 256" aria-hidden="true">${RANDOM_GLYPH}</svg></span></button>
        ${ICON_NAMES.map((n) => `<button class="icons__pick" data-action="pick-icon" data-i="${i}" data-icon="${n}" aria-pressed="${p.icon === n}"
          aria-label="${n.replace(/-/g, ' ')}" ${draft.some((q, k) => k !== i && q.icon === n) ? 'disabled' : ''}>${tile(n)}</button>`).join('')}
      </div>` : ''}
    </li>`).join('');
  playersEl.querySelector('.player-list').innerHTML = rows;
  playersEl.querySelector('[data-action="add"]').hidden = draft.length >= MAX_PLAYERS;
  drawWarning();
}

/** A match keeps the players it started with, so changing them ends it. Say so before it happens. */
function drawWarning() {
  const ending = GAMES.filter((g) => { const m = inProgress(g); return m && !samePlayers(m.players, namedPlayers(draft)); });
  const el = playersEl.querySelector('.player-warning');
  el.hidden = !ending.length;
  el.textContent = ending.length ? `This will end your ${listNames(ending.map((g) => TITLES[g]))} game${ending.length > 1 ? 's' : ''}.` : '';
}

playersEl.addEventListener('input', (e) => {
  if (!e.target.matches('.player__name')) return;
  draft[Number(e.target.dataset.i)].name = e.target.value.trim();
  drawWarning();
});
playersEl.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || !e.target.matches('.player__name')) return;
  const next = playersEl.querySelector(`.player__name[data-i="${Number(e.target.dataset.i) + 1}"]`);
  if (next) next.focus(); else e.target.blur();
});
playersEl.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const i = Number(btn.dataset.i);
  const focus = (sel) => playersEl.querySelector(sel)?.focus({ preventScroll: true });
  switch (btn.dataset.action) {
    case 'icons': open = open === i ? null : i; drawPlayers(); focus(`[data-action="icons"][data-i="${i}"]`); break;
    case 'pick-icon': draft[i].icon = btn.dataset.icon; open = null; drawPlayers(); focus(`[data-action="icons"][data-i="${i}"]`); break;
    case 'random': draft[i].icon = randomIcon(); drawPlayers(); focus(`[data-action="random"][data-i="${i}"]`); break;
    case 'remove': draft.splice(i, 1); open = null; drawPlayers(); focus('[data-action="done"]'); break;
    case 'add': draft.push(newPlayer()); open = null; drawPlayers(); focus(`.player__name[data-i="${draft.length - 1}"]`); break;
    case 'done': savePlayers(draft); history.replaceState(null, '', './'); showGames(); break;
    default: break;
  }
});

// ---------- Games ----------
function showGames() {
  const players = namedPlayers(loadPlayers());
  partyEl.innerHTML = `
    <ul class="party__list" aria-label="Playing">${players.map((p, i) => `<li class="p${i}">${tile(p.icon)}<span>${esc(p.name)}</span></li>`).join('')}</ul>
    <button class="party__change" type="button">Change players</button>`;
  partyEl.querySelector('.party__change').addEventListener('click', editPlayers);
  for (const game of GAMES) {
    const saved = loadGame(game);
    // A finished game has nothing to come back to: next time, start a new one.
    if (saved?.match && !inProgress(game)) saveGame(game, { ...saved, match: null });
    const match = inProgress(game);
    const on = Boolean(match && samePlayers(match.players, players));
    document.querySelector(`[data-game="${game}"] .card__cta`).firstChild.textContent = on ? 'Keep playing ' : 'Play ';
  }
  show(gamesEl);
}

function show(section) {
  playersEl.hidden = section !== playersEl;
  gamesEl.hidden = section !== gamesEl;
  window.scrollTo(0, 0);
}

function start() {
  if (!loadPlayers() || location.hash === '#players') editPlayers();
  else showGames();
}
start();
window.addEventListener('hashchange', start);
window.addEventListener('pageshow', (e) => { if (e.persisted) start(); }); // back from a game: refresh "Keep playing"

if ('serviceWorker' in navigator && !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
