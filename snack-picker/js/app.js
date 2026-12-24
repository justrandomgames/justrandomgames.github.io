// Snack Picker: screens, input and animation. Rules live in game.js; this file only renders them.

import { RANDOM_GLYPH } from '../../js/shared/icons.js';
import { ROUNDS } from '../../js/shared/match.js';
import { celebrate, stopEffects } from '../../js/shared/effects.js';
import { createShell, preloader, esc, wait, ended, listNames, tile, tileEl, shake } from '../../js/shared/ui.js';
import { MODES, ALL_SNACK_FILES, snackName, snackSrc, modeLabel } from './snacks.js';
import { MIXED, RANDOM, newMatch, hide, pick, hideAgain, spendClock, finishRound, startBonus, matchOk } from './game.js';
import { currentSide, cellPosition, fitBoard } from './layout.js';
import { tutorial } from './tutorial.js';

const ROUND_PAUSE_MS = 4000;
const pictures = preloader();
let autoTimer = null;

const shell = createShell({
  game: 'snack-picker',
  art: ALL_SNACK_FILES,
  tutorial,
  onAction,
  start() { shell.setMatch(null); showModes(); },
  resume,
  check: matchOk,
  roundLabel: () => roundLabel(),
  paused: () => stopClock(),
  unpaused: () => startClock(),
});
const { app } = shell;
const name = (seat) => esc(shell.name(seat));
const names = (seats) => esc(listNames(seats.map(shell.name)));
const isTwo = () => shell.match.players.length === 2;
const setRound = (round) => shell.setMatch({ ...shell.match, round });
const roundLabel = () => (shell.match?.stage === 'bonus' ? 'Bonus game' : shell.match ? shell.roundName() : '');

// ---------- Choosing snacks ----------
function showModes() {
  stopEffects();
  const sample = (m) => snackSrc(`${m.id}/${m.sample}`);
  const cards = MODES.map((m) => `
    <button class="mode-card" data-action="mode" data-mode="${m.id}">
      <img src="${sample(m)}" alt="" draggable="false">${m.label}
    </button>`).join('');
  const mix = ['candy', 'fruit', 'cookies'].map((id) => MODES.find((m) => m.id === id));
  shell.setScreen(`
    <div class="screen modes-screen">
      <h1 class="title">Pick your snacks</h1>
      <p class="subtitle">Used for all ${ROUNDS} rounds. Sampler takes snacks from every kind; Random picks a kind for you.</p>
      <div class="modes">${cards}<span class="modes-break"></span>
        <button class="mode-card" data-action="mode" data-mode="${MIXED}">
          <span class="mix-art">${mix.map((m) => `<img src="${sample(m)}" alt="" draggable="false">`).join('')}</span>Sampler
        </button>
        <button class="mode-card" data-action="mode" data-mode="${RANDOM}">
          <span class="random-art"><svg viewBox="0 0 256 256" aria-hidden="true">${RANDOM_GLYPH}</svg></span>Random
        </button>
      </div>
    </div>`);
}

function startMatch(choice) {
  shell.prefs.mode = choice; // Play again uses the same choice, and re-rolls Random
  shell.setMatch(newMatch(shell.players, choice));
  loadBoard();
  showHideCover();
  if (choice === RANDOM) shell.toast(`Random picked ${modeLabel(shell.match.mode)}!`, 2600);
}

const boardArt = () => shell.match.round.board.map(snackSrc);
const loadBoard = () => pictures.all(boardArt()); // loads while a cover screen is up

// ---------- Cover screens ----------
function showHideCover() {
  const r = shell.match.round;
  const p = r.hider;
  const firstToHide = r.secrets.every((s) => s.length === 0);
  const decider = shell.match.decider && firstToHide && !r.out.length;
  const others = isTwo() ? name(1 - p) : 'Everyone else';
  shell.cover({
    player: p,
    kicker: firstToHide ? roundLabel() : 'Pass the phone',
    title: `${name(p)}, hide ${r.secretsEach > 1 ? `${r.secretsEach} snacks` : 'your snack'}!`,
    text: `${decider ? `${names(r.seats)} are tied. This round decides it! ` : ''}${others}, ${firstToHide ? 'close your eyes!' : 'no peeking!'}`,
    button: "I'm ready",
    action: 'board',
  });
}

function showReadyCover() {
  const r = shell.match.round;
  if (r.phase === 'stuck') return showStuckCover();
  const rule = isTwo() ? "Don't pick the other player's snack!" : "Pick someone else's snack and you're out!";
  return shell.cover({
    kicker: 'All hidden',
    title: `${name(r.turn)} picks first`,
    text: r.bonus ? `${rule} Your clock only runs on your turn.` : `Take turns picking snacks. ${rule}`,
    button: 'Start picking',
    action: 'board',
  });
}

/** Three or more players: the ones still in are only hidden on each other's snack, so nobody can lose. */
function showStuckCover() {
  shell.cover({
    kicker: 'What are the odds?',
    title: 'Nobody left to catch!',
    text: 'Everyone still in gets a new board and hides again.',
    button: 'Hide again',
    action: 'hide-again',
  });
}

function showBonusIntro() {
  shell.cover({
    kicker: `${name(shell.match.winner)} won all ${ROUNDS}!`,
    title: 'Bonus game',
    extra: `<ul class="rules">
      <li>Snacks of every kind</li>
      <li>Hide 2 snacks each</li>
      <li>1:30 each on the clock</li>
      <li>Run out of time and ${isTwo() ? 'you lose' : "you're out"}</li></ul>`,
    button: "Let's go",
    action: 'hide-cover',
  });
}

function showResumeCover() {
  const p = shell.match.round.turn;
  shell.cover({
    player: p,
    kicker: `Welcome back · ${roundLabel()}`,
    title: `${name(p)}'s turn`,
    text: 'Pick up where you left off.',
    button: 'Keep playing',
    action: 'board',
  });
}

// ---------- Board ----------
function banner(r, seat) {
  if (seat === null) return '<div class="banner">Round over</div>';
  const many = !isTwo();
  let text = many ? `${name(seat)}'s turn` : `${name(seat)}'s turn: pick a snack`;
  if (r.phase === 'hiding') {
    const left = r.secretsEach - r.secrets[seat].length;
    if (r.secretsEach > 1) text = `${name(seat)}: hide ${left}${left === r.secretsEach ? (many ? '' : ' snacks') : ' more'}`;
    else text = many ? `${name(seat)}, hide!` : `${name(seat)}: tap a snack to hide`;
  }
  return `<div class="banner p${seat}">${text}</div>`;
}

const formatClock = (ms) => {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

function hudHtml() {
  const r = shell.match.round;
  const active = { hiding: r.hider, picking: r.turn }[r.phase] ?? null;
  const stat = (s) => `<span class="chip-score clock ${r.clocks[s] <= 10_000 ? 'low' : ''}" data-clock="${s}">${formatClock(r.clocks[s])}</span>`;
  return shell.hud({ active, out: r.out, banner: banner(r, active), ...(r.clocks ? { stat } : {}) });
}
const updateHud = () => shell.updateHud(hudHtml());

/** A ring in the picker's colour. Two players can both pick a snack: half and half, in seat order. */
function markPicked(cell, r) {
  const by = r.seats.filter((s) => r.picked[s].includes(Number(cell.dataset.index)));
  if (!by.length) return;
  cell.style.setProperty('--h0', `var(--c${by[0]})`);
  cell.style.setProperty('--h1', `var(--c${by.at(-1)})`);
  cell.classList.add('picked');
  cell.classList.toggle('spent', r.shared); // nobody can pick it again
}

function showBoard() {
  const r = shell.match.round;
  shell.setScreen(`
    <div class="screen game">
      ${hudHtml()}
      <div class="board-area"><div class="board">${r.board.map((key, i) => `
        <button class="snack" data-action="snack" data-index="${i}" aria-label="${esc(snackName(key))}">
          <img src="${snackSrc(key)}" alt="" draggable="false">
        </button>`).join('')}</div></div>
    </div>`);
  const board = app.querySelector('.board');
  layoutBoard();
  if (r.phase !== 'hiding') {
    board.querySelectorAll('.snack').forEach((cell) => markPicked(cell, r));
    r.hits.forEach(({ index, owners }) => showOwners(index, owners));
  }
  if (!pictures.ready(boardArt())) {
    board.classList.add('loading');
    pictures.orTimeout(boardArt()).then(() => board.classList.remove('loading'));
  }
  if (r.phase === 'over') showRoundOver();
  startClock();
}

function layoutBoard() {
  const board = app.querySelector('.board');
  if (!board) return;
  const side = currentSide();
  fitBoard(board, app.querySelector('.board-area'), side);
  board.querySelectorAll('.snack').forEach((cell) => {
    const { row, col } = cellPosition(Number(cell.dataset.index), side);
    cell.style.gridRow = row + 1;
    cell.style.gridColumn = col + 1;
  });
}

const cellAt = (i) => app.querySelector(`.snack[data-index="${i}"]`);

function lockBoard(locked) {
  shell.busy = locked;
  app.querySelector('.board')?.classList.toggle('locked', locked);
}

async function dropIcon(index, player) {
  const cell = cellAt(index);
  const t = tileEl(shell.match.players[player].icon, `p${player}`);
  t.style.zIndex = 5;
  cell.append(t);
  await ended(t.animate(
    [
      { transform: 'translateY(-160%) scale(1.15)', opacity: 0 },
      { transform: 'translateY(-160%) scale(1.15)', opacity: 1, offset: 0.15 },
      { transform: 'translateY(0) scale(1)', opacity: 1, offset: 0.6, easing: 'ease-out' },
      { transform: 'translateY(0) scale(1.12, 0.86)', offset: 0.72 },
      { transform: 'translateY(-8%) scale(0.96, 1.04)', offset: 0.85 },
      { transform: 'translateY(0) scale(1)', opacity: 1 },
    ],
    { duration: 950, easing: 'ease-in' },
  ), 950);
  await wait(450);
  await ended(t.animate([{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(0.5)' }], { duration: 380, fill: 'forwards' }), 380);
  t.remove();
}

/** The icons of whoever hid here, in place of the snack. */
function showOwners(index, owners) {
  const cell = cellAt(index);
  cell.classList.add('gone');
  const group = document.createElement('span');
  group.className = `owners n${owners.length}`;
  group.append(...owners.map((seat) => tileEl(shell.match.players[seat].icon, `p${seat}`)));
  cell.append(group);
  return group;
}

/** The snack vanishes and its owner's icon appears in its place. */
async function revealSnack(index, owners) {
  const img = cellAt(index).querySelector('img');
  await ended(img.animate([{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(1.25)', opacity: 0 }], { duration: 380, fill: 'forwards' }), 380);
  const group = showOwners(index, owners);
  await ended(group.animate([{ transform: 'scale(0)' }, { transform: 'scale(1.2)', offset: 0.7 }, { transform: 'scale(1)' }], { duration: 420, easing: 'ease-out' }), 420);
}

function bounce(index) {
  cellAt(index).querySelector('img').animate(
    [{ transform: 'scale(1)' }, { transform: 'scale(0.85)' }, { transform: 'scale(1.08)' }, { transform: 'scale(1)' }],
    { duration: 380, easing: 'ease-out' },
  );
}

async function onSnack(index) {
  if (shell.busy || shell.modalOpen) return;
  const r = shell.match.round;

  if (r.phase === 'hiding') {
    const res = hide(r, index);
    if (res.outcome === 'duplicate') {
      shake(cellAt(index).querySelector('img'));
      shell.toast('You already hid here. Pick a different snack.');
      return;
    }
    setRound(res.round);
    lockBoard(true);
    await dropIcon(index, r.hider);
    lockBoard(false);
    if (res.outcome === 'hidden') updateHud();
    else if (res.outcome === 'handoff') showHideCover();
    else showReadyCover();
    return;
  }
  if (r.phase !== 'picking') return;

  const res = pick(r, index);
  const nope = {
    again: 'You already selected this snack, try another snack',
    taken: 'That snack’s gone. Try another one.',
    own: 'You can’t pick that one. Try another snack.',
  }[res.outcome];
  if (nope) {
    shake(cellAt(index).querySelector('img'));
    shell.toast(nope);
    return;
  }
  setRound(res.round);
  if (res.outcome === 'safe') {
    markPicked(cellAt(index), res.round);
    bounce(index);
    if (res.round.phase === 'stuck') { await stuck(); return; }
    updateHud();
    return;
  }
  stopClock();
  lockBoard(true);
  updateHud();
  await revealSnack(index, res.round.last.owners);
  await afterKnockOut();
}

/** Someone's out: the round is over, or the others carry on. */
async function afterKnockOut() {
  const { round } = shell.match;
  if (round.phase === 'over') {
    lockBoard(false);
    showRoundOver();
    return;
  }
  const { by, reason, owners } = round.last;
  shell.toast(reason === 'timeout'
    ? `Time’s up! ${shell.name(by)} is out!`
    : `That’s ${listNames(owners.map(shell.name))}’s snack! ${shell.name(by)} is out!`, 2600);
  await wait(1200); // nobody taps through the news by accident
  lockBoard(false);
  if (round.phase === 'stuck') { await stuck(); return; }
  startClock();
}

async function stuck() {
  lockBoard(true);
  await wait(1400);
  lockBoard(false);
  showStuckCover();
}

// ---------- Round over ----------
function showRoundOver() {
  const { match } = shell;
  const r = match.round;
  const { by, reason, owners } = r.last;
  const w = r.winner;
  const bonus = match.stage === 'bonus';
  const more = !bonus && finishRound(match).stage === 'rounds';
  const lose = isTwo() ? 'You lose!' : `${name(by)} is out!`;
  shell.openModal(`
    <div class="modal p${w}">
      ${tile(match.players[w].icon)}
      <h2>${reason === 'timeout' ? `Time's up${isTwo() ? `, ${name(by)}` : ''}! ${lose}` : `That's ${names(owners)}'s snack! ${lose}`}</h2>
      <p class="winner">${name(w)} wins the ${bonus ? 'bonus game' : match.decider ? 'decider' : 'round'}!</p>
      ${bonus ? '' : shell.scores(match.score.map((s, i) => s + (i === w)))}
      ${more ? '<div class="progress"><div></div></div>' : ''}
      <button class="btn btn-primary" data-action="next-round">${more ? 'Next round' : 'See results'}</button>
    </div>`);
  if (more) {
    document.querySelector('.progress > div').animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: ROUND_PAUSE_MS, fill: 'forwards' });
    autoNext();
  }
}

/** The next round starts by itself after a pause, but not while someone's reading the tutorial. */
function autoNext() {
  clearTimeout(autoTimer);
  autoTimer = setTimeout(() => (shell.tutorialOpen ? autoNext() : nextRound()), ROUND_PAUSE_MS);
}

function nextRound() {
  clearTimeout(autoTimer);
  if (shell.match?.round.phase !== 'over' || !['rounds', 'bonus'].includes(shell.match.stage)) return;
  shell.setMatch(finishRound(shell.match));
  const { stage } = shell.match;
  if (stage === 'rounds') { loadBoard(); showHideCover(); } else showResults(true);
}

// ---------- Results ----------
function showResults(party) {
  const { match } = shell;
  const bonusDone = match.stage === 'bonusFinished';
  const w = bonusDone ? match.bonusWinner : match.winner;
  shell.setScreen(`
    <div class="screen results p${w}">
      ${tile(match.players[w].icon)}
      <h1>${name(w)} wins${bonusDone ? ' the bonus' : ''}!</h1>
      ${shell.scores()}
      ${match.bonusUnlocked && !bonusDone ? `
        <div class="bonus-callout">
          <strong>All ${ROUNDS} rounds! Bonus game unlocked</strong>
          <button class="btn btn-gold" data-action="bonus">Play the bonus game</button>
        </div>` : ''}
      <div class="btn-row">
        <button class="btn btn-green" data-action="again-same">Play again</button>
        <button class="btn btn-green" data-action="again-new">New snacks</button>
      </div>
      <button class="btn btn-ghost" data-action="other-games">Pick another game</button>
    </div>`);
  if (party) celebrate();
}

// ---------- Bonus clock ----------
let clockTimer = null;
let lastTick = 0;
let lastSave = 0;

function clockShouldRun() {
  const r = shell.match?.round;
  return Boolean(r?.clocks && r.phase === 'picking' && app.querySelector('.board') && !shell.busy && !shell.modalOpen && !document.hidden);
}

function startClock() {
  stopClock();
  if (!clockShouldRun()) return;
  lastTick = performance.now();
  clockTimer = setInterval(tickClock, 200);
}

function stopClock() {
  clearInterval(clockTimer);
  clockTimer = null;
}

function tickClock() {
  if (!clockShouldRun()) { stopClock(); return; }
  const now = performance.now();
  const before = shell.match.round.turn;
  const res = spendClock(shell.match.round, now - lastTick);
  lastTick = now;
  shell.match = { ...shell.match, round: res.round };
  const el = app.querySelector(`[data-clock="${before}"]`);
  if (el) {
    el.textContent = formatClock(res.round.clocks[before]);
    el.classList.toggle('low', res.round.clocks[before] <= 10_000);
  }
  if (now - lastSave > 2000) { shell.persist(); lastSave = now; }
  if (res.outcome === 'timeout') {
    stopClock();
    shell.persist();
    updateHud();
    lockBoard(true);
    afterKnockOut();
  }
}

document.addEventListener('visibilitychange', () => (document.hidden ? stopClock() : startClock()));

// ---------- Events ----------
function onAction(action, el) {
  switch (action) {
    case 'mode': startMatch(el.dataset.mode); break;
    case 'board': showBoard(); break;
    case 'hide-cover': showHideCover(); break;
    case 'hide-again': setRound(hideAgain(shell.match.round, shell.match.mode)); loadBoard(); showHideCover(); break;
    case 'snack': onSnack(Number(el.dataset.index)); break;
    case 'next-round': nextRound(); break;
    case 'bonus': stopEffects(); shell.setMatch(startBonus(shell.match)); loadBoard(); showBonusIntro(); break;
    case 'again-same': stopEffects(); startMatch(shell.prefs.mode ?? shell.match.mode); break;
    case 'again-new': shell.setMatch(null); showModes(); break;
    default: break;
  }
}

let resizeFrame = null;
const relayout = () => {
  cancelAnimationFrame(resizeFrame);
  resizeFrame = requestAnimationFrame(layoutBoard);
};
window.addEventListener('resize', relayout);
window.screen?.orientation?.addEventListener?.('change', relayout);
window.addEventListener('orientationchange', () => setTimeout(relayout, 150));

function resume() {
  loadBoard();
  const { stage, round } = shell.match;
  if (stage === 'finished' || stage === 'bonusFinished') return showResults(false);
  if (round.phase === 'hiding') return showHideCover();
  if (round.phase === 'picking') return showResumeCover();
  if (round.phase === 'stuck') return showStuckCover();
  return showBoard(); // round over: show the result again
}

shell.run();
