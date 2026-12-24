// Meal Survivor: screens, input and animation. Rules live in game.js; this file only renders them.

import { LOCK_GLYPH } from '../../js/shared/icons.js';
import { celebrate, stopEffects } from '../../js/shared/effects.js';
import { createShell, preloader, esc, wait, speed, ended, listNames, tile, shake } from '../../js/shared/ui.js';
import { ITEM_NAMES, ALL_ART, itemSrc, lower } from './items.js';
import { OUT, newMatch, picker, ownerOf, pick, knockOut, revealNext, recordRound, nextRound, matchOk } from './game.js';
import { tutorial } from './tutorial.js';

const pictures = preloader();

const shell = createShell({
  game: 'meal-survivor',
  art: ALL_ART,
  tutorial,
  onAction,
  start: startMatch,
  resume,
  check: matchOk,
  roundLabel: () => shell.roundName(),
});
const { app } = shell;
const name = (seat) => esc(shell.name(seat));
const names = (seats) => esc(listNames(seats.map(shell.name)));
const isTwo = () => shell.match.players.length === 2;

/** The round on the board: the one being played, or the one whose result is showing. */
const shownRound = () => (shell.match.stage === 'rounds' ? shell.match.round : shell.match.last);

function startMatch() {
  stopEffects();
  shell.setMatch(newMatch(Math.random, shell.players));
  pictures.all(ALL_ART);
  showGame();
}

function showResumeCover() {
  const r = shell.match.round;
  const p = r.out === null ? picker(r) : null;
  shell.cover({
    player: p,
    kicker: 'Welcome back',
    title: p === null ? 'The knockouts are in…' : `${name(p)}, pick one!`,
    text: `${shell.roundName()}, right where you left off.${p === null ? ' Nothing has changed.' : ''}`,
    button: 'Keep playing',
    action: 'keep-playing',
  });
}

// ---------- Scoreboard ----------
function banner() {
  const { match } = shell;
  if (match.stage === 'finished') return `<div class="banner p${match.winner}">${name(match.winner)} wins!</div>`;
  if (match.stage === 'result') {
    const next = match.round;
    const what = next.kind === 'bonus' ? 'Bonus round' : match.decider ? 'the decider' : `Round ${match.roundNumber}`;
    return `<div class="banner">Next: ${what}${isTwo() ? `, ${name(next.first)} first` : ''}</div>`;
  }
  const p = picker(match.round);
  return p === null ? `<div class="banner">${isTwo() ? 'Here come the knockouts…' : 'Knockout time…'}</div>` : `<div class="banner p${p}">${name(p)}, pick one!</div>`;
}

function hudHtml() {
  const { match } = shell;
  const r = shownRound();
  // Out: anyone who isn't in this play, plus the ones it knocked out, once that has been shown.
  const out = match.players.map((_, i) => i).filter((i) => !r.seats.includes(i) || (match.stage !== 'rounds' && !isTwo() && r.result.safe.length && r.result.lost.includes(i)));
  return shell.hud({ active: match.stage === 'rounds' && r.out === null ? picker(r) : null, out, banner: banner() });
}
const updateHud = () => shell.updateHud(hudHtml());

// ---------- Green bar ----------
const roundLabel = (r) => (r.kind === 'bonus' ? 'Bonus round!' : shell.roundName());

function greenText() {
  const r = shownRound();
  if (shell.match.stage !== 'rounds') return `Out: ${listNames(r.out.map(lower))}`;
  if (r.out !== null && r.shown > 0) return `${ITEM_NAMES[r.out[r.shown - 1]]}, you're out!`;
  return roundLabel(r);
}

function setGreen(text, { flash = false } = {}) {
  const bar = app.querySelector('.greenbar');
  if (!bar) return;
  bar.querySelector('span').textContent = text;
  if (flash) {
    bar.animate(
      [{ transform: 'scale(1)', filter: 'brightness(1)' }, { transform: 'scale(1.06)', filter: 'brightness(1.35)', offset: 0.35 }, { transform: 'scale(1)', filter: 'brightness(1)' }],
      { duration: speed(520), easing: 'ease-out' },
    );
  }
}

// ---------- The board ----------
const LOCK = `<span class="lock" aria-hidden="true"><svg viewBox="0 0 256 256">${LOCK_GLYPH}</svg></span>`;

function itemHtml(id) {
  const r = shownRound();
  const owner = ownerOf(r, id); // -1 if nobody picked it
  const picked = owner !== -1;
  const gone = r.out !== null && r.out.slice(0, r.shown).includes(id);
  const locked = picked && shell.match.stage === 'rounds' && r.out === null; // while the others choose
  const cls = ['item', picked ? `picked p${owner}` : '', locked ? 'locked' : '', gone ? 'gone' : ''].join(' ');
  return `
    <button class="${cls}" data-action="item" data-id="${id}" aria-label="${ITEM_NAMES[id]}${picked ? `, ${name(owner)}'s pick` : ''}${gone ? ', knocked out' : ''}">
      <span class="item-body">
        <img src="${itemSrc(id)}" alt="" draggable="false">
        <span class="item-name">${ITEM_NAMES[id]}</span>
      </span>
      ${picked ? `<span class="badge">${tile(shell.match.players[owner].icon)}</span>` : ''}
      ${locked ? LOCK : ''}
    </button>`;
}

function hint(r) {
  const { match } = shell;
  if (r.kind === 'bonus') return `Bonus round: ${OUT.bonus} of these ${r.items.length} get knocked out. ${isTwo() ? `Win it to win round ${match.roundNumber}!` : 'Last one standing wins the round!'}`;
  if (match.decider) return `${names(r.seats)} are tied. This round decides it!`;
  return `${OUT.main} of the 10 get knocked out. Don't pick one of them!`;
}

/** What happened to the picks, in one line. */
function resultLine(r) {
  const { safe, lost } = r.result;
  if (!lost.length) return isTwo() ? 'Both safe!' : 'Everyone’s safe!';
  if (!safe.length) return isTwo() ? 'Both out!' : 'Everyone’s out, so everyone’s back in!';
  if (isTwo()) return `${ITEM_NAMES[r.picks[lost[0]]]}, you're out!`;
  return `${names(lost)} ${lost.length > 1 ? 'are' : 'is'} out!`;
}

function bottomHtml() {
  const { match } = shell;
  if (match.stage === 'rounds') return `<p class="hint">${hint(match.round)}</p>`;
  const r = match.last;
  const w = r.result.winner;
  if (match.stage === 'finished') {
    const score = isTwo() ? `, ${Math.max(...match.score)}–${Math.min(...match.score)}` : '';
    return `
      <div class="result p${match.winner}" role="status">
        <span class="result-line">${resultLine(r)}</span>
        <strong>${name(match.winner)} wins Meal Survivor${score}!</strong>
      </div>
      <div class="btn-row">
        <button class="btn btn-green" data-action="again">Play again</button>
        <button class="btn btn-ghost" data-action="other-games">Pick another game</button>
      </div>`;
  }
  const bonus = match.round.kind === 'bonus';
  let headline = bonus ? 'Bonus round!' : `${name(w)} wins round ${match.history.length}!`;
  if (match.decider && !bonus) headline = `${name(w)} wins the round. It’s a tie!`;
  return `
    <div class="result ${w === null ? 'neutral' : `p${w}`}" role="status">
      <span class="result-line">${resultLine(r)}</span>
      <strong>${headline}</strong>
    </div>
    <button class="btn btn-next" data-action="next-round">${bonus ? 'Start the bonus round' : match.decider ? 'Play the decider' : 'Next round'}</button>`;
}

function showGame() {
  const r = shownRound();
  const ready = pictures.ready(ALL_ART);
  shell.setScreen(`
    <div class="screen game">
      ${hudHtml()}
      <div class="greenbar ${r.kind}" role="status"><span>${greenText()}</span></div>
      <div class="board-wrap">
        <div class="board ${r.kind} ${ready ? '' : 'loading'}" style="--rows:${Math.ceil(r.items.length / 2)}">${r.items.map(itemHtml).join('')}</div>
      </div>
      <footer class="bottom">${bottomHtml()}</footer>
    </div>`);
  if (!ready) pictures.orTimeout(ALL_ART).then(() => app.querySelector('.board')?.classList.remove('loading'));
}

const itemEl = (id) => app.querySelector(`.item[data-id="${id}"]`);

function lock(locked) {
  shell.busy = locked;
  app.querySelector('.board')?.classList.toggle('locked', locked);
}

// ---------- Picking ----------
async function onItem(el) {
  const { match } = shell;
  if (shell.busy || shell.modalOpen || match?.stage !== 'rounds' || match.round.out !== null) return;
  const { id } = el.dataset;
  const res = pick(match.round, picker(match.round), id);
  if (res.outcome === 'taken') {
    shake(el);
    shell.toast(`${ITEM_NAMES[id]}'s taken. Pick another one.`);
    return;
  }
  if (res.outcome !== 'ok') return;
  // Once every pick is in, the knockouts are rolled straight away and saved with the last pick,
  // before the countdown, so a reload can't re-roll the round.
  const done = picker(res.round) === null;
  shell.setMatch({ ...match, round: done ? knockOut(Math.random, res.round) : res.round });
  updateHud();
  app.querySelector('.board').innerHTML = shownRound().items.map(itemHtml).join('');
  // The player's icon lands on the tile.
  itemEl(id).querySelector('.badge').animate(
    [{ transform: 'scale(0.3) translateY(-40%)', opacity: 0 }, { transform: 'scale(1.2)', opacity: 1, offset: 0.65 }, { transform: 'scale(1)' }],
    { duration: speed(380), easing: 'ease-out' },
  );
  if (!done) return;
  lock(true);
  await wait(speed(700));
  await playReveal();
}

// ---------- Countdown and reveal ----------
const RING_R = 52;
const RING_C = 2 * Math.PI * RING_R;

/**
 * The screen goes black: "Here come the knockouts… Don't look!", with a glowing red-to-purple loading ring
 * and a red 1, 2, 3 in the middle, one second each. The knockouts were already picked, so this is
 * only suspense. Runs in real seconds even with reduced motion.
 */
async function countdown() {
  const wrap = app.querySelector('.screen');
  const el = document.createElement('div');
  el.className = 'countdown';
  el.setAttribute('role', 'timer');
  el.innerHTML = `
    <p class="countdown-title">Here come the knockouts…</p>
    <div class="ring">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <defs>
          <linearGradient id="ring-glow" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#ff3b3b"/>
            <stop offset="0.55" stop-color="#ff2a55"/>
            <stop offset="1" stop-color="#b04cff"/>
          </linearGradient>
        </defs>
        <circle class="ring-track" cx="60" cy="60" r="${RING_R}"/>
        <circle class="ring-fill" cx="60" cy="60" r="${RING_R}" stroke-dasharray="${RING_C}" stroke-dashoffset="${RING_C}"/>
      </svg>
      <span class="ring-num"></span>
    </div>
    <p class="countdown-text">Don't look!</p>`;
  wrap.append(el);
  const num = el.querySelector('.ring-num');
  el.querySelector('.ring-fill').animate(
    [{ strokeDashoffset: RING_C }, { strokeDashoffset: 0 }],
    { duration: 3000, easing: 'linear', fill: 'forwards' },
  );
  for (let n = 1; n <= 3; n++) {
    num.textContent = n;
    num.animate([{ transform: 'scale(1.5)', opacity: 0.3 }, { transform: 'scale(1)', opacity: 1 }], { duration: 320, easing: 'ease-out' });
    await wait(1000);
  }
  await ended(el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: speed(250), fill: 'forwards' }), speed(250));
  el.remove();
}

/** The item fades and shrinks, leaving an empty spot. */
function knockTile(id) {
  const el = itemEl(id);
  const body = el.querySelector('.item-body');
  const anim = body.animate(
    [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(1.08)', opacity: 1, offset: 0.2 }, { transform: 'scale(0.2)', opacity: 0 }],
    { duration: speed(520), easing: 'ease-in', fill: 'forwards' },
  );
  return ended(anim, speed(520)).then(() => {
    el.classList.add('gone');
    el.querySelector('.lock')?.remove();
    el.setAttribute('aria-label', `${el.getAttribute('aria-label')}, knocked out`);
    body.getAnimations().forEach((a) => a.cancel());
  });
}

/** Countdown (if it hasn't run yet), then the knockouts one at a time, then the result. */
async function playReveal() {
  shell.hideToast();
  lock(true);
  updateHud();
  let r = shell.match.round;
  if (r.shown === 0) await countdown();
  while (r.shown < r.out.length) {
    const id = r.out[r.shown];
    setGreen(`${ITEM_NAMES[id]}, you're out!`, { flash: true });
    await wait(speed(250));
    await knockTile(id);
    r = revealNext(r);
    shell.setMatch({ ...shell.match, round: r });
    if (r.shown < r.out.length) await wait(speed(750));
  }
  await wait(speed(700));
  shell.setMatch(recordRound(shell.match, Math.random));
  lock(false);
  showResult(true);
}

function showResult(party) {
  showGame();
  const { winner } = shell.match.last.result;
  if (party && winner !== null) {
    app.querySelector(`.chip.p${winner} .chip-score`)?.animate(
      [{ transform: 'scale(1)' }, { transform: 'scale(1.7)', offset: 0.4 }, { transform: 'scale(1)' }],
      { duration: 600, easing: 'ease-out' },
    );
  }
  if (party && shell.match.stage === 'finished') celebrate();
}

function onNextRound() {
  if (shell.match.stage !== 'result') return;
  shell.setMatch(nextRound(shell.match));
  showGame();
  if (shell.match.round.kind === 'bonus') setGreen('Bonus round!', { flash: true });
}

// ---------- Events ----------
function onAction(action, el) {
  switch (action) {
    case 'keep-playing': showGame(); if (shell.match.round.out !== null) playReveal(); break;
    case 'item': onItem(el); break;
    case 'next-round': onNextRound(); break;
    case 'again': startMatch(); break;
    default: break;
  }
}

function resume() {
  pictures.all(ALL_ART);
  // A result or the end of the match shows as it was, without the party.
  if (shell.match.stage !== 'rounds') return showResult(false);
  // Mid-round, mid-countdown or mid-reveal: the picks and knockouts are saved, so carry on from the
  // same step behind "Keep playing". The countdown replays only if no knockout had been shown yet.
  return showResumeCover();
}

shell.run();
