// Word Sprayer: screens and the clock. Rules live in game.js; this file only renders them.

import { celebrate, stopEffects } from '../../js/shared/effects.js';
import { createShell, preloader, esc, wait, listNames, tile } from '../../js/shared/ui.js';
import {
  EIGHTHS, newMatch, start, spend, turnOver, endTurn, guess, next, pick, points, leaders, activeSeat, currentQuestion, matchOk,
} from './game.js';
import { MONSTER, monster, drink, spray } from './monster.js';
import { tutorial } from './tutorial.js';

const shell = createShell({
  game: 'word-sprayer',
  art: [MONSTER],
  tutorial,
  onAction,
  start: startMatch,
  resume,
  check: matchOk,
  paused: stopClock,
  unpaused: startClock,
  roundLabel: () => (shell.match.stage === 'bonus' ? 'Bonus drink' : `${name(activeSeat(shell.match))}’s turn`),
});
const { app } = shell;
const name = (seat) => esc(shell.name(seat));
const $ = (sel) => app.querySelector(sel);
preloader().all([MONSTER]);

function startMatch() {
  stopEffects();
  shell.setMatch(newMatch(Math.random, shell.players));
  showReady();
}

// ---------- Between turns ----------
function showReady() {
  const { match } = shell;
  if (match.stage === 'bonusReady') {
    shell.cover({
      kicker: 'Bonus drink',
      title: 'It’s a tie!',
      text: `${esc(listNames(match.bonus.seats.map(shell.name)))}, pick a different answer each. Only one of them is right.`,
      button: 'Start',
      action: 'go',
    });
    return;
  }
  shell.cover({
    player: match.seat,
    title: `${name(match.seat)}, you’re up!`,
    text: `${match.seat === 0 ? 'The monster drinks, and you guess what it said. ' : ''}You have 30 seconds, unless it sprays first!`,
    button: 'Start',
    action: 'go',
  });
}

function showResumeCover() {
  const seat = activeSeat(shell.match);
  shell.cover({ player: seat, kicker: 'Welcome back', title: `${name(seat)}, keep guessing!`, button: 'Keep playing', action: 'go' });
}

/** Why a turn ended: what the screen says as it sprays, and on the cover after. */
function ending({ guessed, seat, clock }) {
  if (guessed[seat].length === EIGHTHS) return ['All gone!', 'The tube is empty!'];
  return clock === 0 ? ['Time’s up!', 'Time’s up!'] : ['Surprise!', 'It sprayed early!'];
}

function showDone() {
  const { match } = shell;
  const { seat } = match;
  const last = seat === match.players.length - 1;
  const count = match.guessed[seat].length;
  shell.cover({
    player: seat,
    kicker: ending(match)[1],
    title: `${name(seat)}, you got ${points(match)[seat]} right!`,
    text: count === EIGHTHS ? '' : `You guessed ${count === 1 ? 'once' : `${count} times`}.`,
    button: !last ? `Pass to ${name(seat + 1)}` : leaders(match).length > 1 ? 'It’s a tie! Bonus drink' : 'See who won',
    action: 'next',
  });
}

// ---------- A turn, or the bonus drink ----------
const inBonus = () => shell.match.stage === 'bonus';
const waterLeft = () => (inBonus() ? EIGHTHS : EIGHTHS - shell.match.guessed[shell.match.seat].length);

function rowHtml() {
  const { match } = shell;
  const score = points(match);
  return `<ul class="row" style="--n:${match.players.length}">${match.players.map((p, s) => `
    <li class="p${s}">${tile(p.icon)}<strong>${score[s]}</strong><span>${esc(p.name)}</span></li>`).join('')}</ul>`;
}

function showTurn() {
  const { match } = shell;
  shell.setScreen(`
    <div class="screen turn">
      ${rowHtml()}
      <div class="stage">
        ${inBonus() ? '' : '<p class="clock" role="timer" aria-live="off"></p>'}
        ${monster(waterLeft())}
      </div>
      <div class="prompt"><p role="status"></p><button class="menu-btn" type="button" data-action="menu" aria-label="Menu">•••</button></div>
      <div class="options"></div>
    </div>`);
  markActive();
  drawClock();
  nextDrink();
  startClock();
}

const prompt = (html) => { $('.prompt p').innerHTML = html; };
const option = (text) => [...app.querySelectorAll('.option')].find((el) => el.dataset.option === text);
const markActive = (seat = activeSeat(shell.match)) => app.querySelectorAll('.row li').forEach((li, s) => li.classList.toggle('active', s === seat));

/** The monster drinks an eighth, then the question comes up. */
async function nextDrink() {
  shell.busy = true;
  const { options } = currentQuestion(shell.match);
  prompt('');
  $('.options').className = `options waiting ${options.length > 3 ? 'two' : ''}`;
  $('.options').innerHTML = options.map((o) => `<button class="option" type="button" data-action="choose" data-option="${esc(o)}">${esc(o)}</button>`).join('');
  await drink($('.duo'), waterLeft());
  if (turnOver(shell.match)) { finishTurn(); return; }
  $('.options').classList.remove('waiting');
  if (inBonus()) showPicks(); else prompt('What did it say?');
  shell.busy = false;
}

/** Shows the right answer: it lights up and the rest fade. */
function reveal(said) {
  $('.options').classList.add('revealed');
  option(said).classList.add('said');
}

async function onGuess(text) {
  shell.busy = true;
  const { seat } = shell.match;
  const { said } = currentQuestion(shell.match);
  shell.setMatch(guess(shell.match, text)); // saved before anything moves, so a reload can't give a second guess
  reveal(said);
  prompt(text === said ? 'Yes!' : 'Nope!');
  if (text === said) $(`.row .p${seat} strong`).textContent = points(shell.match)[seat];
  else option(text).classList.add('wrong');
  await wait(800);
  if (shell.match.stage === 'done' || shell.match.clock === 0) finishTurn(); else nextDrink();
}

/** The tube is empty, time is up, or it's a surprise: it sprays. */
async function finishTurn() {
  shell.busy = true;
  stopClock();
  shell.setMatch(endTurn(shell.match));
  $('.options').classList.add('waiting');
  prompt(ending(shell.match)[0]);
  await spray($('.duo'));
  shell.busy = false;
  showDone();
}

// ---------- Clock ----------
// It runs while the monster drinks too. It stops for pop-ups, How to play, and when the page is hidden.
let ticking = null;
let lastTick = 0;

function drawClock() {
  const el = $('.clock');
  if (!el) return;
  const left = Math.ceil(shell.match.clock / 1000);
  if (el.textContent !== String(left)) el.textContent = left;
  el.classList.toggle('low', left <= 10);
}

function startClock() {
  stopClock();
  if (shell.match?.stage !== 'drinking' || !$('.turn') || shell.modalOpen || document.hidden) return;
  lastTick = performance.now();
  ticking = setInterval(tick, 100);
}

function stopClock() {
  clearInterval(ticking);
  ticking = null;
}

function tick() {
  const now = performance.now();
  shell.match = spend(shell.match, now - lastTick);
  lastTick = now;
  drawClock();
  if (turnOver(shell.match) && !shell.busy) finishTurn(); // while the monster is busy, the turn ends when it finishes
}

document.addEventListener('visibilitychange', () => (document.hidden ? stopClock() : startClock()));

// ---------- Bonus drink ----------
/** Whose answer is whose, and who picks next. */
function showPicks() {
  const { players, bonus } = shell.match;
  bonus.picks.forEach((text, i) => {
    const el = option(text);
    if (el.disabled) return;
    const seat = bonus.seats[i];
    el.disabled = true;
    el.classList.add('taken', `p${seat}`);
    el.insertAdjacentHTML('beforeend', `${tile(players[seat].icon)}<span class="sr">${name(seat)}’s pick</span>`);
  });
  const seat = bonus.seats[bonus.picks.length];
  prompt(seat === undefined ? '' : `What did it say?<br><strong class="p${seat}">${name(seat)}</strong>, pick one!`);
  markActive(seat ?? null); // nobody, once they've all picked
}

async function onPick(text) {
  shell.setMatch(pick(shell.match, text));
  showPicks();
  if (shell.match.stage !== 'finished') return;
  shell.busy = true;
  await wait(700);
  reveal(shell.match.bonus.said);
  await wait(1000);
  await spray($('.duo'));
  shell.busy = false;
  showResults(true);
}

// ---------- Results ----------
function showResults(party) {
  const { match } = shell;
  const { winner, bonus } = match;
  shell.setScreen(`
    <div class="screen results p${winner}">
      ${tile(match.players[winner].icon)}
      <h1>${name(winner)} wins!</h1>
      <p>${bonus ? `It said “${bonus.said}”.` : `${points(match)[winner]} of ${EIGHTHS} right`}</p>
      ${shell.scores(points(match))}
      <img class="results-monster" src="${MONSTER}" alt="">
      <div class="btn-row">
        <button class="btn btn-green" data-action="again">Play again</button>
        <button class="btn btn-ghost" data-action="other-games">Pick another game</button>
      </div>
    </div>`);
  if (party) celebrate();
}

// ---------- Events ----------
function onAction(action, el) {
  if (shell.busy) return;
  switch (action) {
    case 'go': shell.setMatch(start(shell.match)); showTurn(); break;
    case 'choose': if (inBonus()) onPick(el.dataset.option); else onGuess(el.dataset.option); break;
    case 'next':
      shell.setMatch(next(shell.match, Math.random));
      if (shell.match.stage === 'finished') showResults(true); else showReady();
      break;
    case 'again': startMatch(); break;
    default: break;
  }
}

function resume() {
  switch (shell.match.stage) {
    case 'drinking': case 'bonus': showResumeCover(); break;
    case 'done': showDone(); break;
    case 'finished': showResults(false); break; // without the party
    default: showReady();
  }
}

shell.run();
