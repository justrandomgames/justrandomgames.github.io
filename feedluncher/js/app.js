// Feed Luncher: screens and animation. Rules live in game.js; this file only renders them.

import { celebrate, stopEffects } from '../../js/shared/effects.js';
import { createShell, preloader, esc, wait, speed, ended, listNames, tile, reducedMotion } from '../../js/shared/ui.js';
import { LUNCHES, TITLE_FOOD, picture } from './lunches.js';
import {
  newMatch, play, startFeeding, launch, next, pick, points, guesses, leaders, activeSeat, currentOrder, backwards, matchOk,
} from './game.js';
import { sphere, bubble, food, DOTS } from './sphere.js';
import { tutorial } from './tutorial.js';

const pictures = preloader();

const shell = createShell({
  game: 'feed-luncher',
  art: LUNCHES.map(picture),
  tutorial,
  onAction,
  start: () => startMatch('title'),
  resume,
  check: matchOk,
  roundLabel: () => (shell.match.stage === 'bonus' ? 'Bonus round' : `${name(activeSeat(shell.match))} is feeding`),
});
const { app } = shell;
const name = (seat) => esc(shell.name(seat));
const names = (seats) => esc(listNames(seats.map(shell.name)));
const $ = (sel) => app.querySelector(sel);

function startMatch(stage) {
  stopEffects();
  const match = newMatch(Math.random, shell.players);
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
        ${TITLE_FOOD.map((lunch, i) => `<img class="food" style="--i:${i}" src="${picture(lunch)}" alt="" draggable="false">`).join('')}
      </div>
      <button class="btn btn-red" data-action="play">Play</button>
    </div>`);
  flipTitle(title);
  pictures.orTimeout(TITLE_FOOD.map(picture)).then(launchTitleFood);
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
async function launchTitleFood() {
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
  if (match.stage === 'bonusReady') {
    shell.cover({
      kicker: 'Bonus round',
      title: 'It’s a tie!',
      text: `${names(match.bonus.seats)}, pick a different food each. The sphere only wants one of them.`,
      button: 'Start',
      action: 'feed',
    });
    return;
  }
  shell.cover({
    player: match.seat,
    title: `${name(match.seat)}, feed your sphere!`,
    text: match.seat === 0 ? 'Guess what it wants to eat.' : '',
    button: 'Start feeding',
    action: 'feed',
  });
}

function showResumeCover() {
  const seat = activeSeat(shell.match);
  shell.cover({ player: seat, kicker: 'Welcome back', title: `${name(seat)}, keep feeding!`, button: 'Keep feeding', action: 'feed' });
}

// ---------- Feeding ----------
/** Everyone's sphere and points. It must never show how many lunches somebody has had. */
function rowHtml() {
  const { match } = shell;
  const score = points(match);
  const active = activeSeat(match);
  const done = (s) => match.stage === 'bonus' || s < match.seat;
  return `<ul class="row" style="--n:${match.players.length}">${match.players.map((p, s) => `
    <li class="p${s} ${s === active ? 'active' : ''}">${sphere(done(s) ? 'full' : '')}<strong>${score[s]}</strong><span>${esc(p.name)}</span></li>`).join('')}</ul>`;
}

/** The sphere and the foods to choose from: a player's turn, or the bonus round. */
function showFeeding() {
  const { match } = shell;
  if (match.stage === 'feeding') pictures.all(match.orders[match.seat].flatMap((o) => o.foods).map(picture));
  shell.setScreen(`
    <div class="screen feed">
      ${rowHtml()}
      <div class="bubble-area" role="status"></div>
      <div class="ball-area">${sphere()}</div>
      <div class="prompt"><p role="status"></p><button class="menu-btn" type="button" data-action="menu" aria-label="Menu">•••</button></div>
      <div class="tray"></div>
    </div>`);
  serve();
}

const say = (html, cls = '') => { $('.bubble-area').innerHTML = bubble(html, cls); };
const prompt = (html) => { $('.prompt p').innerHTML = html; };

/** Typing dots. They're the same whether "I'm hungry" or "I'm full" is coming. */
async function dots() {
  say(DOTS);
  await wait(700);
}

/** The next order: the sphere is hungry, and here are the foods. */
async function serve() {
  shell.busy = true;
  const { foods } = currentOrder(shell.match);
  prompt('');
  $('.tray').className = 'tray waiting';
  $('.tray').style.setProperty('--cols', foods.length > 4 ? 3 : foods.length);
  keepFocus(() => {
    $('.tray').innerHTML = foods.map((f) => `<button class="choice" type="button" data-action="choose" data-food="${f}">${food(f)}</button>`).join('');
  });
  await Promise.all([dots(), pictures.orTimeout(foods.map(picture))]);
  say('yrgnuh m’I');
  $('.tray').classList.remove('waiting');
  if (shell.match.stage === 'bonus') showPicks(); else prompt('What does it want?');
  shell.busy = false;
}

/** Changes the foods without losing a keyboard player's place. */
function keepFocus(change) {
  const had = $('.tray').contains(document.activeElement);
  change();
  if (had) $('.choice:not(:disabled)')?.focus({ preventScroll: true });
}

const choice = (f) => $(`.choice[data-food="${f}"]`);

/** Shows what it wanted: that food stays bright and the rest fade. */
function reveal(wants) {
  say(backwards(wants), 'order');
  $('.tray').classList.add('revealed');
  choice(wants).classList.add('wanted');
}

async function onLaunch(guess) {
  shell.busy = true;
  const { seat } = shell.match;
  const { wants } = currentOrder(shell.match);
  const right = guess === wants;
  shell.setMatch(launch(shell.match, guess)); // saved before anything moves, so a reload can't give a second guess
  await flyFood(guess);
  reveal(wants);
  prompt(`${right ? 'Yes!' : 'Nope!'} It wanted: ${wants}`);
  if (right) $(`.row .p${seat} strong`).textContent = points(shell.match)[seat];
  react(right);
  await wait(1700);
  if (shell.match.stage === 'feeding') { serve(); return; }
  prompt('');
  $('.tray').style.visibility = 'hidden'; // as empty as when another order is coming, or it gives away that it's full
  await dots();
  shell.busy = false;
  showFull();
}

/** The food flies off the tray and into the sphere. */
async function flyFood(f) {
  const img = choice(f).querySelector('img');
  const from = img.getBoundingClientRect();
  const to = $('.ball-area .sphere').getBoundingClientRect();
  const el = img.cloneNode();
  el.className = 'flying';
  Object.assign(el.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px` });
  document.body.append(el);
  img.style.visibility = 'hidden';
  const dx = to.left + to.width / 2 - (from.left + from.width / 2);
  const dy = to.top + to.height / 2 - (from.top + from.height / 2);
  const ms = speed(620);
  await ended(el.animate([
    { transform: 'none', opacity: 1 },
    { transform: `translate(${dx * 0.6}px, ${dy * 0.75}px) rotate(200deg) scale(1.1)`, opacity: 1, offset: 0.65 },
    { transform: `translate(${dx}px, ${dy}px) rotate(330deg) scale(0.15)`, opacity: 0 },
  ], { duration: ms, easing: 'cubic-bezier(.5,0,.7,1)', fill: 'forwards' }), ms);
  el.remove();
}

/** The glow does the acting: it flares and swells for a right guess, and flickers for a wrong one. */
function react(right) {
  const still = reducedMotion();
  const wrong = still ? [1, 0.5, 1] : [1, 0.45, 1, 0.5, 1.05, 0.6, 1]; // one dip, not a flicker
  const frames = right
    ? [1, 1.9, 1].map((b, i) => ({ filter: `brightness(${b})`, transform: `scale(${i === 1 && !still ? 1.1 : 1})` }))
    : wrong.map((b) => ({ filter: `brightness(${b})` }));
  $('.ball-area .sphere').animate(frames, { duration: speed(right ? 420 : 560), easing: 'ease-out' });
}

// ---------- Bonus round ----------
/** Whose food is whose, and who picks next. */
function showPicks() {
  const { players, bonus } = shell.match;
  bonus.picks.forEach((f, i) => {
    const el = choice(f);
    if (el.disabled) return;
    const seat = bonus.seats[i];
    el.disabled = true;
    el.classList.add('taken', `p${seat}`);
    el.insertAdjacentHTML('beforeend', `${tile(players[seat].icon)}<span class="sr">${name(seat)}’s pick</span>`);
  });
  const seat = bonus.seats[bonus.picks.length];
  prompt(seat === undefined ? '' : `<strong class="p${seat}">${name(seat)}</strong>, pick one!`);
  app.querySelectorAll('.row li').forEach((li, s) => li.classList.toggle('active', s === seat));
}

async function onPick(f) {
  shell.setMatch(pick(shell.match, f));
  keepFocus(showPicks);
  if (shell.match.stage !== 'finished') return;
  shell.busy = true;
  const { wants } = shell.match.bonus;
  await dots();
  reveal(wants);
  await wait(1300); // long enough to read it backwards
  await flyFood(wants);
  react(true);
  await wait(600);
  shell.busy = false;
  showResults(true);
}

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
      <p>${name(p)}, you guessed <strong>${points(match)[p]}</strong> right!</p>
      <button class="btn btn-red" data-action="next">${button}</button>
    </div>`);
}

// ---------- Results ----------
function showResults(party) {
  const { match } = shell;
  const score = points(match);
  const seats = match.players.map((_, s) => s).sort((a, b) => (b === match.winner) - (a === match.winner) || score[b] - score[a] || a - b);
  const lunchHtml = (s) => guesses(match, s).map((right, k) => `<li class="${right ? 'got' : 'missed'}"><span class="sr">${right ? 'Got' : 'Missed'}: </span>${match.orders[s][k].wants}</li>`).join('');
  shell.setScreen(`
    <div class="screen results p${match.winner}">
      <div class="results-list">
        ${tile(match.players[match.winner].icon)}
        <h1>${name(match.winner)} wins!</h1>
        <p>${match.bonus ? `The last sphere wanted: ${match.bonus.wants}` : `${score[match.winner]} right`}</p>
        <ul class="cards">${seats.map((s) => `
          <li class="card p${s}">
            <div class="card-top">${tile(match.players[s].icon)}<strong>${name(s)}</strong><span class="card-score">${score[s]} right</span></div>
            <p class="card-hunger">This sphere ate ${match.hunger[s]} lunches. It wanted:</p>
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
function onAction(action, el) {
  if (shell.busy) return;
  switch (action) {
    case 'play': shell.setMatch(play(shell.match)); showReady(); break;
    case 'feed': shell.setMatch(startFeeding(shell.match)); showFeeding(); break;
    case 'choose': if (shell.match.stage === 'bonus') onPick(el.dataset.food); else onLaunch(el.dataset.food); break;
    case 'next':
      shell.setMatch(next(shell.match, Math.random));
      if (shell.match.stage === 'finished') showResults(true); else showReady();
      break;
    case 'again': startMatch('ready'); break;
    default: break;
  }
}

function resume() {
  switch (shell.match.stage) {
    case 'title': showTitle(); break;
    case 'feeding': case 'bonus': showResumeCover(); break;
    case 'full': showFull(); break;
    case 'finished': showResults(false); break; // without the party
    default: showReady();
  }
}

shell.run();
