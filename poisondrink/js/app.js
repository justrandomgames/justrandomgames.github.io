// Poison Drink: screens, input and animation. Rules live in game.js; this file only renders them.

import { celebrate, stopEffects } from '../../js/shared/effects.js';
import { createShell, preloader, esc, wait, speed, listNames, tile, shake } from '../../js/shared/ui.js';
import { DRINK_NAMES, FLAMINGO, MONSTER, ALL_ART, SCENE_FILES, artFor, drinkSrc } from './drinks.js';
import { newMatch, startSipping, drinksLeft, poisonsLeft, sip, recordRound, matchOk } from './game.js';
import { fitScene } from './layout.js';
import { animateSwaps } from './shuffle.js';
import { tutorial } from './tutorial.js';

// Every image a round needs is downloaded and decoded before it starts, so nothing pops in late
// (the poisoned drinks above all).
const pictures = preloader();
const roundArt = () => artFor(shell.match.round.drinks);
const artReady = () => pictures.ready(roundArt());
let layout = null; // the scene's current sceneLayout()
let slotEls = []; // the drink element standing at each position

const shell = createShell({
  game: 'poison-drink',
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
const isTwo = () => shell.match.players.length === 2;
const setRound = (round) => shell.setMatch({ ...shell.match, round });

function loadArt() {
  // The scene's CSS fallbacks stay on until its photos have loaded.
  pictures.all(SCENE_FILES).then(() => document.documentElement.classList.toggle('art-ok', pictures.ready(SCENE_FILES)));
  return pictures.orTimeout(roundArt());
}

function startMatch() {
  shell.setMatch(newMatch(Math.random, shell.players, shell.prefs.lastDrinks));
  showRoundIntro();
}

// ---------- Cover screens ----------
function showRoundIntro() {
  const { match } = shell;
  const { round } = match;
  shell.prefs.lastDrinks = round.drinks; // so the next game starts with different ones, even if you leave first
  shell.persist();
  const poison = isTwo() ? 'a drink' : `${round.poisons.length} of the ${round.drinks.length} drinks`;
  const ready = artReady();
  shell.cover({
    player: round.starter,
    kicker: shell.roundName(),
    title: `${name(round.starter)} sips first`,
    text: `${match.decider ? `${esc(listNames(round.seats.map(shell.name)))} are tied. This round decides it!` : `The sea monster's about to poison ${poison}.`} Get ready to close your eyes!`,
    button: ready ? "Let's go" : 'Mixing the drinks…',
    action: 'go',
    disabled: !ready,
  });
  if (!ready) {
    loadArt().then(() => {
      const btn = app.querySelector('[data-action="go"]');
      if (!btn) return;
      btn.disabled = false;
      btn.textContent = "Let's go";
    });
  }
}

function showResumeCover() {
  const p = shell.match.round.turn;
  shell.cover({
    player: p,
    kicker: 'Welcome back',
    title: `${name(p)}'s turn`,
    text: `${shell.roundName()}, right where you left off. The poisoned ${isTwo() ? "drink hasn't" : "drinks haven't"} moved.`,
    button: 'Keep playing',
    action: 'board',
  });
}

// ---------- Scoreboard ----------
function banner(r) {
  if (r.phase === 'poisoning') return `<div class="banner">${isTwo() ? 'The sea monster is up to something…' : 'The sea monster’s here…'}</div>`;
  if (r.phase === 'over') return `<div class="banner p${r.winner}">${name(r.winner)} wins the round!</div>`;
  const allPoison = drinksLeft(r) === poisonsLeft(r);
  const gulp = isTwo() ? ' Only one drink left… gulp.' : ' Gulp.';
  return `<div class="banner p${r.turn}">${name(r.turn)}'s turn.${allPoison ? gulp : ''}</div>`;
}

function hudHtml() {
  const r = shell.match.round;
  return shell.hud({ active: r.phase === 'sipping' ? r.turn : null, out: r.out, banner: banner(r) });
}

function updateHud() {
  shell.updateHud(hudHtml());
  updatePoisonLeft();
}

function updatePoisonLeft() {
  const left = app.querySelector('.poison-left');
  if (left) left.textContent = poisonText();
}

/** How many poisoned drinks are still on the bar. With two players there's only ever one, so it isn't shown. */
function poisonText() {
  const r = shell.match.round;
  if (isTwo() || r.phase !== 'sipping') return '';
  const left = drinksLeft(r);
  return `${poisonsLeft(r)} poisoned\n${left} drink${left === 1 ? '' : 's'} left`;
}

// ---------- The scene ----------
/** A drink on the bar. A sipped one shows its empty glass, or keeps fizzing if it was poisoned. */
function drinkButton(id, pos) {
  const r = shell.match.round;
  const sipped = r.sipped[pos] !== null;
  const poisoned = sipped && r.poisons.includes(pos);
  return `<button class="drink ${sipped ? (poisoned ? 'poisoned' : 'sipped') : ''}" data-action="drink" data-id="${id}" data-pos="${pos}"
      aria-label="${esc(DRINK_NAMES[id])}${sipped ? (poisoned ? ', poisoned' : ', empty') : ''}">
      <img src="${drinkSrc(id, sipped ? (poisoned ? 'poison' : 'drained') : '')}" alt="" draggable="false"><span class="hit"></span></button>`;
}

/** With `order`, the drinks stand as they were before the shuffle, while the sea monster is about to poison them. */
function showGame(order = shell.match.round.drinks) {
  shell.setScreen(`
    <div class="screen game">
      ${hudHtml()}
      <div class="scene ${artReady() ? '' : 'loading'}">
        <div class="canopy"></div>
        <div class="pole"></div>
        <div class="bar"><div class="bar-top"></div>${order.map(drinkButton).join('')}</div>
        <div class="pool"></div>
        <p class="poison-left">${poisonText()}</p>
        <div class="cloud"></div>
        <img class="floater" id="flamingo" src="${FLAMINGO}" alt="" draggable="false">
        <img class="floater" id="monster" src="${MONSTER.swim}" alt="" draggable="false">
      </div>
    </div>`);
  const scene = app.querySelector('.scene');
  slotEls = [...scene.querySelectorAll('.drink')];
  relayoutNow();
  if (!artReady()) loadArt().then(() => scene.classList.remove('loading'));
}

function placeDrink(el, slot) {
  el.style.left = `${slot.left}px`;
  el.style.top = `${slot.top}px`;
  el.style.width = `${slot.size}px`;
  el.style.height = `${slot.size}px`;
  el.style.setProperty('--row', slot.row);
  const hit = el.querySelector('.hit').style;
  for (const side of ['left', 'top', 'width', 'height']) hit[side] = `${slot.hit[side]}px`;
}

/** The flamingo floats on the right and the sea monster on the left; `bar` is where the monster goes to poison. */
function poolSpots() {
  const L = layout;
  const scene = app.querySelector('.scene').getBoundingClientRect();
  const label = isTwo() ? 0 : 118; // room between them for "drinks left"
  const size = Math.round(Math.max(64, Math.min(L.drink * 1.35, 150, L.pool * 1.25 + 20, (scene.width - 16 - label) / 2)));
  const top = scene.height - size - Math.max(4, (L.pool - size) * 0.35);
  return {
    flamingo: { size, left: scene.width - size - 8, top },
    monster: { size, left: 8, top },
    bar: { size, left: (scene.width - size) / 2, top: L.canopy + L.ellipse.top + L.ellipse.height - size * 0.78 },
  };
}

function placeFloater(el, { size, left, top }) {
  Object.assign(el.style, { width: `${size}px`, height: `${size}px`, left: `${left}px`, top: `${top}px` });
}

let relayoutPending = false;
function relayoutNow() {
  const scene = app.querySelector('.scene');
  if (!scene) return;
  if (shell.busy) { relayoutPending = true; return; }
  layout = fitScene(scene, shell.match.round.drinks.length);
  slotEls.forEach((el, pos) => placeDrink(el, layout.slots[pos]));
  const spots = poolSpots();
  placeFloater(app.querySelector('#flamingo'), spots.flamingo);
  placeFloater(app.querySelector('#monster'), spots.monster);
  // The bigger bars take a lot of sips, so messages go over the pool instead of over the drinks.
  const { top } = scene.getBoundingClientRect();
  document.documentElement.style.setProperty('--toast-top', isTwo() ? '' : `${Math.min(top + layout.canopy + layout.bar + 60, window.innerHeight - 46)}px`);
}

function lock(locked) {
  shell.busy = locked;
  app.querySelector('.scene')?.classList.toggle('locked', locked);
  if (!locked && relayoutPending) { relayoutPending = false; relayoutNow(); }
}

/** Move an element between two { left, top } spots, bobbing like it's swimming. */
function swim(el, from, to, ms) {
  const frames = [];
  const steps = 8;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const ease = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
    frames.push({
      left: `${from.left + (to.left - from.left) * ease}px`,
      top: `${from.top + (to.top - from.top) * ease - Math.sin(t * Math.PI * 4) * 3}px`,
      transform: `rotate(${Math.sin(t * Math.PI * 4) * 5}deg)`,
    });
  }
  return el.animate(frames, { duration: speed(ms), fill: 'forwards' }).finished.then(() => {
    el.style.left = `${to.left}px`;
    el.style.top = `${to.top}px`;
    el.getAnimations().forEach((a) => a.cancel());
  });
}

function sparkles(count, area, ms) {
  const scene = app.querySelector('.scene');
  const out = [];
  for (let i = 0; i < count; i++) {
    const s = document.createElement('span');
    s.className = 'sparkle';
    const size = 10 + Math.random() * 16;
    s.style.width = `${size}px`;
    s.style.height = `${size}px`;
    s.style.left = `${area.left + Math.random() * (area.width - size)}px`;
    s.style.top = `${area.top + Math.random() * (area.height - size)}px`;
    scene.append(s);
    out.push(s.animate(
      [{ opacity: 0, transform: 'scale(0.2) rotate(0)' }, { opacity: 1, transform: 'scale(1) rotate(45deg)', offset: 0.4 }, { opacity: 0, transform: 'scale(0.3) rotate(90deg)' }],
      { duration: speed(ms * (0.5 + Math.random() * 0.5)), delay: speed(Math.random() * ms * 0.5), fill: 'both' },
    ).finished.then(() => s.remove(), () => s.remove()));
  }
  return Promise.all(out);
}

const CLOSED_EYE = `<svg class="eyes-icon" viewBox="0 0 120 60" aria-hidden="true">
  <path d="M12 18 Q60 58 108 18" />
  <path d="M30 34 L22 48 M48 41 L45 56 M72 41 L75 56 M90 34 L98 48" />
</svg>`;
const EYES_READ_MS = 3500; // time to read the screen before the count starts
const EYES_COUNT = 5;

/**
 * Everyone closes their eyes and counts to five out loud; the screen goes dark too, so a peek shows
 * nothing. The counting is the cue to open (there's no sound), and the screen says "Open your eyes!"
 * at five. The count runs in real seconds, even with reduced motion, because it's paced to voices.
 */
function eyesClosed() {
  const el = document.createElement('div');
  el.className = 'eyes';
  el.setAttribute('role', 'status');
  el.innerHTML = `${CLOSED_EYE}
    <p class="eyes-title">Everybody close your eyes.<br>Don't look!</p>
    <p class="eyes-text">Count to five out loud. No peeking!</p>
    <p class="eyes-count" aria-hidden="true"></p>
    <p class="eyes-note">You don't actually have to close your eyes. You can just look at this screen.</p>`;
  app.querySelector('.screen').append(el);
  const count = el.querySelector('.eyes-count');
  const shut = wait(EYES_READ_MS);
  const counted = (async () => {
    await shut;
    for (let n = 1; n <= EYES_COUNT; n++) {
      count.textContent = n;
      count.animate([{ transform: 'scale(1.4)', opacity: 0.4 }, { transform: 'scale(1)', opacity: 1 }], { duration: 300, easing: 'ease-out' });
      await wait(1000);
    }
  })();
  const open = async () => {
    el.classList.add('open');
    el.querySelector('.eyes-title').textContent = 'Open your eyes!';
    count.textContent = '';
    await wait(1100);
    await el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 450, fill: 'forwards' }).finished;
    el.remove();
  };
  return { shut, counted, open };
}

/**
 * Everyone closes their eyes. In the dark, the sea monster swims up, leans over, and a poison cloud
 * covers the whole bar. Eyes open on the sparkling cloud; the drinks shuffle as it clears, and the
 * sea monster swims home. Which drink got the poison is never shown: it's picked in game.js,
 * independently of this animation.
 */
async function poisonSequence() {
  const r = shell.match.round;
  const monster = app.querySelector('#monster');
  const cloud = app.querySelector('.cloud');
  lock(true);
  const eyes = eyesClosed();
  await eyes.shut;
  let spots = poolSpots();
  await swim(monster, spots.monster, spots.bar, 1100);
  await monster.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-8deg) translateY(4%)' }, { transform: 'rotate(0)' }], { duration: speed(500) }).finished;
  cloud.animate([{ opacity: 0 }, { opacity: 1 }], { duration: speed(400), fill: 'forwards' });
  await eyes.counted;

  const sc = app.querySelector('.scene').getBoundingClientRect();
  const area = { left: 0, top: layout.canopy - 10, width: sc.width, height: layout.bar + 20 };
  await eyes.open();

  // The drinks shuffle where everyone can see, while the cloud clears.
  const fade = cloud.animate([{ opacity: 1 }, { opacity: 1, offset: 0.3 }, { opacity: 0 }], { duration: speed(2200), fill: 'forwards' });
  const sparkling = sparkles(28, area, 1500);
  slotEls = await animateSwaps(slotEls, layout.slots, r.shuffle, { stepMs: speed(Math.max(170, 1800 / r.shuffle.length)), place: placeDrink });
  slotEls.forEach((el, pos) => { el.dataset.pos = pos; });
  await Promise.all([fade.finished, sparkling]);

  spots = poolSpots();
  await swim(monster, spots.bar, spots.monster, 900);
  setRound(startSipping(shell.match.round));
  updateHud();
  lock(false);
}

// ---------- Sipping ----------
function sipAnimation(el) {
  return el.querySelector('img').animate(
    [
      { transform: 'rotate(0) translateY(0)' },
      { transform: 'rotate(-13deg) translateY(-6%)', offset: 0.3 },
      { transform: 'rotate(-9deg) translateY(-6%)', offset: 0.45 },
      { transform: 'rotate(-14deg) translateY(-6%)', offset: 0.6 },
      { transform: 'rotate(-9deg) translateY(-6%)', offset: 0.75 },
      { transform: 'rotate(0) translateY(0)' },
    ],
    { duration: speed(750), easing: 'ease-in-out' },
  ).finished;
}

function bubbles(el, count = 12) {
  const scene = app.querySelector('.scene');
  const box = el.getBoundingClientRect();
  const sc = scene.getBoundingClientRect();
  for (let i = 0; i < count; i++) {
    const b = document.createElement('span');
    b.className = 'bubble';
    const size = 5 + Math.random() * 9;
    b.style.width = `${size}px`;
    b.style.height = `${size}px`;
    b.style.left = `${box.left - sc.left + box.width * (0.3 + Math.random() * 0.4)}px`;
    b.style.top = `${box.top - sc.top + box.height * 0.25}px`;
    scene.append(b);
    b.animate(
      [{ transform: 'translate(0, 0) scale(0.4)', opacity: 0 }, { opacity: 1, offset: 0.2 }, { transform: `translate(${(Math.random() - 0.5) * 50}px, ${-40 - Math.random() * 50}px) scale(1)`, opacity: 0 }],
      { duration: speed(900 + Math.random() * 700), delay: speed(Math.random() * 900), fill: 'both' },
    ).finished.then(() => b.remove(), () => b.remove());
  }
}

/** The poisoned drink swaps to its fizzing image, and the sea monster jumps up laughing. */
async function revealPoison(el) {
  const img = el.querySelector('img');
  img.src = drinkSrc(el.dataset.id, 'poison');
  el.classList.add('poisoned');
  const monster = app.querySelector('#monster');
  monster.src = MONSTER.grin;
  bubbles(el);
  await Promise.all([
    img.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.25)' }, { transform: 'scale(0.95)' }, { transform: 'scale(1.06)' }, { transform: 'scale(1)' }], { duration: speed(650) }).finished,
    monster.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-45%) scale(1.15)' }, { transform: 'translateY(0)' }], { duration: speed(600), easing: 'ease-out' }).finished,
  ]);
  bubbles(el, 8);
}

async function onDrink(el) {
  if (shell.busy || shell.modalOpen) return;
  const r = shell.match.round;
  if (r.phase !== 'sipping') return;
  const pos = Number(el.dataset.pos);
  const res = sip(r, pos);
  if (res.outcome === 'already') {
    shake(el.querySelector('img'));
    shell.toast(`${shell.name(r.sipped[pos])} already sipped that one, try another.`, 1700);
    return;
  }
  setRound(res.round);
  lock(true);
  await sipAnimation(el);
  if (res.outcome === 'safe') {
    // All gone: the glass is empty now.
    el.querySelector('img').src = drinkSrc(el.dataset.id, 'drained');
    el.classList.add('sipped');
    el.setAttribute('aria-label', `${DRINK_NAMES[el.dataset.id]}, empty`);
    shell.toast(`Phew! ${shell.name(r.turn)}'s safe.`, 1700);
    updateHud();
    lock(false);
    return;
  }
  el.setAttribute('aria-label', `${DRINK_NAMES[el.dataset.id]}, poisoned`);
  await revealPoison(el);
  if (res.round.phase === 'over') {
    updateHud();
    await wait(speed(900));
    lock(false);
    showRoundOver(true);
    return;
  }
  // Somebody's out, and the rest sip on.
  updatePoisonLeft();
  shell.toast(`Blech! ${shell.name(r.turn)} got a poisoned drink and is out!`, 2600);
  await wait(1500);
  app.querySelector('#monster').src = MONSTER.swim;
  updateHud();
  lock(false);
}

// ---------- Round over ----------
function showRoundOver(party) {
  const { match } = shell;
  const r = match.round;
  const w = r.winner;
  const loser = r.out.at(-1);
  const more = recordRound(match, Math.random).stage === 'rounds';
  shell.openModal(`
    <div class="modal p${w}">
      ${tile(match.players[w].icon)}
      <h2>${name(loser)} got ${isTwo() ? 'the' : 'a'} poisoned drink! Blech!</h2>
      <p class="winner">${name(w)} wins the ${match.decider ? 'decider' : 'round'}!</p>
      ${shell.scores(match.score.map((s, i) => s + (i === w)))}
      <button class="btn btn-primary" data-action="next-round">${more ? 'Next round' : 'See results'}</button>
    </div>`, { low: true }); // low on the screen, so the fizzing drink stays in view
  if (party) celebrate();
}

function nextRound() {
  if (shell.match.stage !== 'rounds' || shell.match.round.phase !== 'over') return;
  stopEffects();
  shell.setMatch(recordRound(shell.match, Math.random));
  if (shell.match.stage === 'rounds') showRoundIntro();
  else showResults(true);
}

// ---------- Results ----------
function showResults(party) {
  const { match } = shell;
  const w = match.winner;
  shell.setScreen(`
    <div class="screen results p${w}">
      ${tile(match.players[w].icon)}
      <h1>${name(w)} wins!</h1>
      ${shell.scores()}
      <div class="results-pool"><img src="${MONSTER.grin}" alt=""><img src="${FLAMINGO}" alt=""></div>
      <div class="btn-row"><button class="btn btn-green" data-action="again">Play again</button></div>
      <button class="btn btn-ghost" data-action="other-games">Pick another game</button>
    </div>`);
  if (party) celebrate();
}

// ---------- Events ----------
function onAction(action, el) {
  switch (action) {
    case 'go': showGame(shell.match.round.from); poisonSequence(); break;
    case 'board': showGame(); break;
    case 'drink': onDrink(el); break;
    case 'next-round': nextRound(); break;
    case 'again': stopEffects(); startMatch(); break;
    default: break;
  }
}

let resizeFrame = null;
window.addEventListener('resize', () => {
  cancelAnimationFrame(resizeFrame);
  resizeFrame = requestAnimationFrame(relayoutNow);
});

function resume() {
  loadArt();
  const { stage, round } = shell.match;
  if (stage === 'finished') return showResults(false);
  if (round.phase === 'over') {
    showGame();
    app.querySelector('#monster').src = MONSTER.grin;
    return showRoundOver(false);
  }
  // Mid-round, or the page closed during the sea monster's animation: the poison was already picked, so
  // skip the animation and go straight to sipping.
  if (round.phase === 'poisoning') setRound(startSipping(round));
  return showResumeCover();
}

shell.run();
