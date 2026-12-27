// Feed Luncher: screens, typing, the clock and animation. Rules live in game.js; this file only renders them.

import { celebrate, stopEffects } from '../../js/shared/effects.js';
import { createShell, preloader, esc, wait, speed, ended, listNames, tile, shake, reducedMotion } from '../../js/shared/ui.js';
import { TITLE_FOOD } from './lunches.js';
import {
  CLOCK, newMatch, play, startFeeding, answer, next, points, leaders, activeSeat, currentLunch, timeToBeat, inBonus, backwards, clean, matchOk,
} from './game.js';
import { sphere, bubble, DOTS } from './sphere.js';
import { tutorial } from './tutorial.js';

const pictures = preloader();

const shell = createShell({
  game: 'feed-luncher',
  art: TITLE_FOOD,
  tutorial,
  onAction,
  start: () => startMatch('title'),
  resume,
  check: matchOk,
  roundLabel: () => `${name(activeSeat(shell.match))} is feeding`,
  paused: pauseOrder,
  unpaused: resumeOrder,
});
const { app } = shell;
const name = (seat) => esc(shell.name(seat));
const names = (seats) => esc(listNames(seats.map(shell.name)));
const seconds = (ms) => `${(ms / 1000).toFixed(2)} seconds`;
const $ = (sel) => app.querySelector(sel);

function startMatch(stage) {
  stopEffects();
  const match = newMatch(Math.random, shell.players);
  shell.busy = false;
  shell.setMatch(stage === 'title' ? match : play(match));
  if (stage === 'title') showTitle(); else showReady();
}

// ---------- Title ----------
function showTitle() {
  const title = 'Feed Luncher';
  shell.setScreen(`
    <div class="screen title-screen">
      <h1 class="game-title" aria-label="${title}"><span aria-hidden="true">${backwards(title).toLowerCase()}</span></h1>
      <div class="stage">
        ${sphere()}
        ${TITLE_FOOD.map((src, i) => `<img class="food" style="--i:${i}" src="${src}" alt="" draggable="false">`).join('')}
      </div>
      <button class="btn btn-red" data-action="play">Play</button>
    </div>`);
  flipTitle(title);
  pictures.orTimeout(TITLE_FOOD).then(launchFood);
}

async function flipTitle(title) {
  const el = $('.game-title span');
  await wait(reducedMotion() ? 900 : 1500);
  if (!el.isConnected) return;
  const turn = (from, to) => ended(el.animate([{ transform: `rotateY(${from}deg)` }, { transform: `rotateY(${to}deg)` }], { duration: speed(220), easing: 'ease-in-out', fill: 'forwards' }), speed(220));
  await turn(0, 90);
  el.textContent = title;
  await turn(-90, 0);
}

/** One food at a time flies into the sphere, from a different side each time, for as long as the title is up. */
async function launchFood() {
  const stage = $('.stage');
  if (!stage) return;
  if (reducedMotion()) { stage.classList.add('still'); return; }
  const foods = [...stage.querySelectorAll('.food')];
  for (let i = 0; stage.isConnected; i = (i + 1) % foods.length) {
    const angle = (i * 137.5 + 200) * (Math.PI / 180); // the golden angle, so neighbours never come from the same side
    const x = Math.cos(angle) * stage.clientWidth * 0.62;
    const y = Math.sin(angle) * stage.clientHeight * 0.44;
    const anim = foods[i].animate([
      { transform: `translate(-50%, -50%) translate(${x}px, ${y}px) rotate(-50deg) scale(0.9)`, opacity: 0 },
      { opacity: 1, offset: 0.2 },
      { transform: `translate(-50%, -50%) translate(${x * 0.35}px, ${y * 0.35}px) rotate(10deg) scale(0.85)`, opacity: 1, offset: 0.78 },
      { transform: 'translate(-50%, -50%) rotate(30deg) scale(0.1)', opacity: 0 },
    ], { duration: 1300, easing: 'ease-in' });
    await ended(anim, 1300);
    if (document.hidden) await wait(1000);
  }
}

// ---------- Your turn ----------
function showReady() {
  const { match } = shell;
  const p = activeSeat(match);
  if (match.stage === 'bonusReady') { showBonusReady(p); return; }
  shell.cover({
    player: p,
    title: `${name(p)}, feed your sphere!`,
    text: match.seat === 0 ? 'It texts its lunch backwards. Type it forwards!' : '',
    button: 'Start feeding',
    action: 'feed',
  });
}

function showBonusReady(p) {
  const { bonus } = shell.match;
  const beat = timeToBeat(shell.match);
  const tied = `${names(bonus.seats)} are tied.`;
  let text = `${tied} The fastest right answer wins!`;
  if (bonus.answers.length) text = beat === null ? `Nobody has got one right yet.${bonus.answers.length === bonus.seats.length - 1 ? ' Get yours right and you win!' : ''}` : `Time to beat: <strong>${seconds(beat)}</strong>`;
  else if (bonus.again) text = `Still tied! ${text}`;
  shell.cover({ player: p, kicker: 'Bonus round', title: `${name(p)}, one last order!`, text, button: 'Start', action: 'feed' });
}

function showResumeCover() {
  const { match } = shell;
  const p = activeSeat(match);
  shell.cover({
    player: p,
    kicker: 'Welcome back',
    title: `${name(p)}, keep feeding!`,
    text: match.clock < CLOCK ? `Your order is waiting, with ${Math.ceil(match.clock / 1000)} seconds left.` : 'Your next order is on its way.',
    button: 'Keep feeding',
    action: 'keep-feeding',
  });
}

// ---------- Feeding ----------
/** Everyone's sphere and points. It must never show how many lunches somebody has had. */
function rowHtml() {
  const { match } = shell;
  const score = points(match);
  const active = activeSeat(match);
  const done = (s) => inBonus(match) || s < match.seat;
  return `<ul class="row" style="--n:${match.players.length}">${match.players.map((p, s) => `
    <li class="p${s} ${s === active ? 'active' : ''}">${sphere(done(s) ? 'full' : '')}<strong>${score[s]}</strong><span>${esc(p.name)}</span></li>`).join('')}</ul>`;
}

function showFeeding() {
  shell.setScreen(`
    <div class="screen feed p${activeSeat(shell.match)}">
      ${rowHtml()}
      <div class="bubble-area" role="status"></div>
      <div class="ball-area">${sphere()}</div>
      <div class="clock" aria-hidden="true"><span class="clock-num"></span><span class="clock-bar"><i></i></span>
        <button class="menu-btn" type="button" data-action="menu" aria-label="Menu">•••</button></div>
      <form class="entry">
        <input class="entry-box" type="text" name="lunch" maxlength="40" enterkeyhint="send" aria-label="Type the lunch forwards"
          autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" data-1p-ignore data-lpignore="true">
        <button class="btn entry-go" type="submit">Launch</button>
      </form>
    </div>`);
  $('.clock').removeAttribute('aria-hidden');
  $('.clock-num').setAttribute('aria-hidden', 'true');
  drawClock();
  fitToKeyboard();

  const form = $('.entry');
  const box = $('.entry-box');
  // Tapping Launch mustn't take the focus from the box, or the keyboard closes.
  $('.entry-go').addEventListener('mousedown', (e) => e.preventDefault());
  form.addEventListener('submit', (e) => { e.preventDefault(); onLaunch(); });
  // Between orders the box stays focused, to keep the keyboard open, but takes no typing.
  box.addEventListener('beforeinput', (e) => { if (!accepting) e.preventDefault(); });
  box.focus({ preventScroll: true }); // iPhones only open the keyboard during a tap, so this can't wait
}

const setBubble = (html, cls = '', size = 12) => {
  const area = $('.bubble-area');
  if (area) area.innerHTML = bubble(html, cls, size);
};

/** Typing dots, then the current order. The dots are the same whether an order or "I'm full" is coming. */
async function dots() {
  setBubble(DOTS, 'dots');
  await wait(1000);
}

function showOrder() {
  const text = backwards(currentLunch(shell.match));
  setBubble(esc(text), 'order', text.length);
}

async function serve() {
  shell.busy = true;
  const screen = $('.feed');
  if (shell.match.clock === CLOCK) await dots(); // not when coming back to an order that was already up
  if (!screen?.isConnected) return;
  shell.busy = false;
  $('.entry-box').value = '';
  if (document.hidden || sideways()) { openPause(); return; }
  showOrder();
  startClock();
}

// ---------- The clock ----------
let ticker = null;
let deadline = 0;
let accepting = false; // the order is up and the clock is running
let savedAt = 0;

function drawClock() {
  const left = shell.match.clock;
  const el = $('.clock');
  if (!el) return;
  el.querySelector('.clock-num').textContent = Math.ceil(left / 1000);
  el.querySelector('.clock-bar i').style.transform = `scaleX(${left / CLOCK})`;
  el.classList.toggle('low', left <= 5000);
}

/** Takes the time from the clock itself, so a slow phone can't stretch it. */
function readClock() {
  if (!accepting) return;
  shell.match = { ...shell.match, clock: Math.max(1, Math.round(deadline - performance.now())) };
}

function startClock() {
  clearInterval(ticker);
  accepting = true;
  deadline = performance.now() + shell.match.clock;
  savedAt = shell.match.clock;
  ticker = setInterval(() => {
    if (!$('.feed')) { stopClock(); return; }
    readClock();
    drawClock();
    if (performance.now() >= deadline) { settle(null); return; }
    // Saved as it runs, so closing the page doesn't win back the time.
    if (savedAt - shell.match.clock >= 500) { savedAt = shell.match.clock; shell.persist(); }
  }, 100);
}

function stopClock() {
  clearInterval(ticker);
  accepting = false;
}

/** A pop-up opened, or the page was hidden: stop the clock and cover the order, so a pause isn't thinking time. */
function pauseOrder() {
  if (!$('.feed') || shell.busy) return;
  if (accepting) { readClock(); stopClock(); shell.persist(); }
  setBubble('Paused', 'note');
  $('.entry-box').blur();
}

function resumeOrder() {
  if (!$('.feed') || shell.busy || accepting) return;
  if (sideways()) { openPause(); return; }
  $('.entry-box').focus({ preventScroll: true });
  showOrder();
  drawClock();
  startClock();
}

/**
 * A phone on its side: the keyboard and the browser's bars leave no room for the order. It asks the
 * phone itself, because an open keyboard can make an upright page wider than it is tall.
 */
const sideways = () => Math.min(screen.width, screen.height) < 500
  && (screen.orientation ? screen.orientation.type.startsWith('landscape') : Math.abs(window.orientation ?? 0) === 90);

function openPause() {
  shell.openModal(`
    <div class="modal">
      <h2>${sideways() ? 'Turn your phone upright' : 'Paused'}</h2>
      <p>${sideways() ? 'There’s no room to type with it on its side.' : `${name(activeSeat(shell.match))}, your order is covered up until you’re ready.`}</p>
      <button class="btn btn-primary" data-action="modal-close">Keep feeding</button>
    </div>`);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden && accepting) openPause();
});
const onTurn = () => { if (accepting && sideways()) openPause(); };
if (screen.orientation) screen.orientation.addEventListener('change', onTurn); else window.addEventListener('orientationchange', onTurn);
window.addEventListener('pagehide', () => { if (accepting) { readClock(); shell.persist(); } });

// ---------- Launching ----------
function onLaunch() {
  if (!accepting || shell.modalOpen) return;
  const box = $('.entry-box');
  if (!clean(box.value)) { shake($('.entry')); return; }
  settle(box.value.trim());
}

/** One order's try is over: `typed`, or null when time ran out. */
async function settle(typed) {
  readClock();
  stopClock();
  shell.busy = true;
  const before = shell.match;
  const seat = activeSeat(before);
  const lunch = currentLunch(before);
  const ms = CLOCK - before.clock;
  // Saved before anything moves, so a reload can't give a second try.
  const after = answer(before, typed, Math.random);
  shell.setMatch(after);
  const { right } = before.stage === 'bonus' ? { right: typed !== null && clean(typed) === clean(lunch) } : after.answers[seat].at(-1);

  const screen = $('.feed');
  const ball = $('.ball-area .sphere');
  if (typed !== null) await flyWord(typed);
  if (!screen.isConnected) return;
  if (right) {
    setBubble(before.stage === 'bonus' ? `Right! ${seconds(ms)}` : 'Right!', 'note right', before.stage === 'bonus' ? 19 : 12);
    const score = $(`.row .p${seat} strong`);
    if (before.stage === 'feeding') score.textContent = points(after)[seat];
    react(ball, [1, 1.9, 1], 420, 1.1);
    await wait(before.stage === 'bonus' ? 1700 : 900);
  } else {
    const text = `${typed === null ? 'Too slow!' : 'Nope!'} It was ${lunch}.`;
    setBubble(esc(text), 'note wrong', 22);
    react(ball, [1, 0.45, 1, 0.5, 1.05, 0.6, 1], 560);
    await wait(2000);
  }
  if (!screen.isConnected) return;
  if (after.stage === 'feeding') { drawClock(); await serve(); return; }
  if (after.stage === 'full') { drawClock(); $('.entry-box').value = ''; await dots(); }
  if (!screen.isConnected) return;
  shell.busy = false;
  $('.entry-box').blur();
  if (after.stage === 'full') showFull();
  else if (after.stage === 'finished') showResults(true);
  else showReady();
}

/** The typed word flies out of the box and into the sphere. */
async function flyWord(word) {
  const box = $('.entry-box');
  const from = box.getBoundingClientRect();
  const to = $('.ball-area .sphere').getBoundingClientRect();
  const el = document.createElement('span');
  el.className = 'flying-word';
  el.textContent = word;
  el.setAttribute('aria-hidden', 'true');
  el.style.left = `${from.left + 16}px`;
  el.style.top = `${from.top + from.height / 2}px`;
  document.body.append(el);
  box.value = '';
  const dx = to.left + to.width / 2 - (from.left + 16 + el.offsetWidth / 2);
  const dy = to.top + to.height / 2 - (from.top + from.height / 2);
  const ms = speed(480);
  await ended(el.animate([
    { transform: 'translate(0, -50%) scale(1)', opacity: 1 },
    { transform: `translate(${dx}px, calc(-50% + ${dy * 0.75}px)) scale(1.1)`, opacity: 1, offset: 0.7 },
    { transform: `translate(${dx}px, calc(-50% + ${dy}px)) scale(0.1)`, opacity: 0 },
  ], { duration: ms, easing: 'cubic-bezier(.5,0,.7,1)', fill: 'forwards' }), ms);
  el.remove();
}

/** The glow does the acting: brightness steps, and an optional pulse in size. It always ends as it began. */
function react(ball, levels, ms, scale = 1) {
  if (reducedMotion() && levels.length > 3) levels = [1, 0.5, 1]; // one dip, not a flicker
  ball.animate(levels.map((b, i) => ({ filter: `brightness(${b})`, transform: `scale(${i === 1 ? scale : 1})` })), { duration: speed(ms), easing: 'ease-out' });
}

// ---------- Fitting above the keyboard ----------
// iPhones slide the keyboard over the page instead of resizing it. visualViewport says what can still
// be seen, so the feeding screen takes exactly that space, and the sphere gives up its height first.
function fitToKeyboard() {
  const screen = $('.feed');
  const vv = window.visualViewport;
  if (!screen || !vv) return;
  if (vv.scale > 1.01) return; // zoomed in by the player
  screen.style.height = `${Math.round(vv.height)}px`;
  screen.style.top = `${Math.round(vv.offsetTop)}px`;
  document.documentElement.style.setProperty('--vv-top', `${Math.round(vv.offsetTop)}px`);
  screen.classList.toggle('short', vv.height < 300);
  document.body.classList.toggle('feed-short', vv.height < 300);
}
window.visualViewport?.addEventListener('resize', fitToKeyboard);
window.visualViewport?.addEventListener('scroll', fitToKeyboard);

// ---------- Full ----------
function showFull() {
  const { match } = shell;
  const p = match.seat;
  const last = p === match.players.length - 1;
  const tied = last && leaders(match).length > 1;
  const button = !last ? `Pass to ${name(p + 1)}` : tied ? 'It’s a tie! Bonus round' : 'See who won';
  shell.setScreen(`
    <div class="screen full-screen">
      ${bubble('lluf m’I')}
      ${sphere('full')}
      <h1>Your sphere is full.</h1>
      <p>${name(p)}, you got <strong>${points(match)[p]}</strong>!</p>
      <button class="btn btn-red" data-action="next">${button}</button>
    </div>`);
}

// ---------- Results ----------
function showResults(party) {
  const { match } = shell;
  const score = points(match);
  const seats = match.players.map((_, s) => s).sort((a, b) => (b === match.winner) - (a === match.winner) || score[b] - score[a] || a - b);
  const lunchHtml = (s) => match.answers[s].map((a, k) => `<li class="${a.right ? 'got' : 'missed'}"><span class="sr">${a.right ? 'Got' : 'Missed'}: </span>${match.orders[s][k]}</li>`).join('');
  shell.setScreen(`
    <div class="screen results p${match.winner}">
      <div class="results-list">
        ${tile(match.players[match.winner].icon)}
        <h1>${name(match.winner)} wins!</h1>
        <p>${match.bonus ? `${seconds(timeToBeat(match))} in the bonus round` : `${score[match.winner]} right`}</p>
        <ul class="cards">${seats.map((s) => `
          <li class="card p${s}">
            <div class="card-top">${tile(match.players[s].icon)}<strong>${name(s)}</strong><span class="card-score">${score[s]} right</span></div>
            <p class="card-hunger">Its sphere ate ${match.hunger[s]} lunches.</p>
            <ul class="lunches">${lunchHtml(s)}</ul>
          </li>`).join('')}</ul>
      </div>
      <div class="btn-row">
        <button class="btn btn-red" data-action="again">Play again</button>
        <button class="btn btn-ghost" data-action="other-games">Pick another game</button>
      </div>
    </div>`);
  if (party) celebrate();
}

// ---------- Events ----------
function feed() {
  showFeeding();
  serve();
}

function onAction(action) {
  if (shell.busy) return;
  switch (action) {
    case 'play': shell.setMatch(play(shell.match)); showReady(); break;
    case 'feed': shell.setMatch(startFeeding(shell.match)); feed(); break;
    case 'keep-feeding': feed(); break;
    case 'next': {
      shell.setMatch(next(shell.match, Math.random));
      if (shell.match.stage === 'finished') showResults(true); else showReady();
      break;
    }
    case 'again': startMatch('ready'); break;
    default: break;
  }
}

function resume() {
  switch (shell.match.stage) {
    case 'title': showTitle(); break;
    case 'full': showFull(); break;
    case 'feeding': case 'bonus': showResumeCover(); break;
    case 'finished': showResults(false); break; // without the party
    default: showReady();
  }
}

shell.run();
