// The parts of the screen every game shares: covers, the scoreboard, pop-ups, the pause menu, the
// how-to-play tutorial, picture loading, saving, and the offline worker.
//
// A game calls createShell() once and draws everything else itself.

import { ICONS } from './icons.js';
import { ROUNDS } from './match.js';
import { stopEffects } from './effects.js';
import { loadPlayers, namedPlayers, samePlayers, loadGame, saveGame } from './store.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const speed = (ms) => (reducedMotion() ? Math.round(ms * 0.3) : ms);

/**
 * An animation's end, or a timer just after it, whichever comes first. A page in the background can
 * pause animations, and a round mustn't stall.
 */
export const ended = (anim, ms) => Promise.race([anim.finished.catch(() => {}), wait(ms + 150)]);

/** "Sam", "Sam and Alex", "Sam, Alex and Jo" */
export const listNames = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0] ?? '');

export const tile = (icon, cls = '') => `<span class="tile ${cls}"><svg viewBox="0 0 256 256" aria-hidden="true">${ICONS[icon] ?? ''}</svg></span>`;

export function tileEl(icon, cls = '') {
  const t = document.createElement('template');
  t.innerHTML = tile(icon, cls);
  return t.content.firstElementChild;
}

export function shake(el) {
  el.animate(
    [{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(0)' }],
    { duration: 320 },
  );
}

/** Downloads and decodes pictures ahead of time, so they never pop in one by one. */
export function preloader() {
  const loads = new Map(); // src -> { img, done, ok }. Holding the Image keeps it in memory.
  const load = (src) => {
    if (!loads.has(src)) {
      const img = new Image();
      img.src = src;
      const entry = { img, ok: false };
      entry.done = img.decode().then(() => { entry.ok = true; }, () => {});
      loads.set(src, entry);
    }
    return loads.get(src).done;
  };
  const all = (srcs) => Promise.all(srcs.map(load));
  return {
    all,
    ready: (srcs) => srcs.every((s) => loads.get(s)?.ok),
    orTimeout: (srcs) => Promise.race([all(srcs), wait(10_000)]), // don't hold a game up on a bad connection
  };
}

/**
 * game: its id. art: every picture, for the offline cache.
 * tutorial(n): the how-to-play steps for n players, [{ art, title, text }].
 * onAction(action, element): taps on anything with data-action that the shell doesn't handle.
 * start(): begin a new game with the current players. resume(): show the saved match again.
 * check(match): throws or returns false if a saved match can't be resumed.
 * paused() / unpaused(): a pop-up opened over the game, or closed (Snack Picker's clocks).
 * roundLabel(): the pause menu's subtitle.
 */
export function createShell({ game, art, tutorial, onAction, start, resume, check, roundLabel, paused = () => {}, unpaused = () => {} }) {
  const app = document.getElementById('app');
  const toastEl = document.getElementById('toast');
  const newGameBtn = document.getElementById('new-game');
  const helpBtn = document.getElementById('help');

  let setup = null; // the players, from the home page
  let toastTimer = null;

  /** Shrinks the banner's text when a long name doesn't fit, without changing the bar's height. */
  function fitBanner() {
    const b = app.querySelector('.banner');
    if (!b || b.scrollWidth <= b.clientWidth) return;
    const css = getComputedStyle(b);
    const pad = 6;
    b.style.paddingInline = `${pad}px`;
    const size = parseFloat(css.fontSize);
    b.style.lineHeight = `${b.clientHeight - parseFloat(css.paddingTop) * 2}px`;
    b.style.fontSize = `${Math.max(10, Math.floor(size * 0.98 * (b.clientWidth - pad * 2) / (b.scrollWidth - pad) * 2) / 2)}px`;
  }

  const shell = {
    app,
    match: null,
    prefs: {}, // anything a game wants kept between matches (Snack Picker's snack choice)
    busy: false, // true while an animation plays; taps are ignored
    get modalOpen() { return document.querySelector('.modal-backdrop') !== null; },
    get players() { return namedPlayers(setup); },
    name: (seat) => shell.match.players[seat].name,

    persist() { saveGame(game, { match: shell.match, prefs: shell.prefs }); },
    setMatch(match) { shell.match = match; shell.persist(); },

    toast(text, ms = 1900) {
      toastEl.textContent = text;
      toastEl.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(shell.hideToast, ms);
    },
    hideToast() { toastEl.classList.remove('show'); },

    setScreen(html) {
      removeModal();
      shell.hideToast();
      app.innerHTML = html;
      app.scrollTop = 0;
      const cover = app.querySelector('.cover'); // Safari's bars take the page's colour, so match the player's
      const color = cover ? getComputedStyle(cover).getPropertyValue('--pc') : '';
      for (const page of [document.documentElement, document.body]) page.style.background = color;
      fitBanner();
      newGameBtn.hidden = !shell.match;
    },

    cover({ player = null, kicker = '', title, text = '', extra = '', button, action, disabled = false }) {
      shell.setScreen(`
        <div class="screen cover ${player === null ? 'neutral' : `p${player}`}">
          ${player === null ? '' : tile(shell.match.players[player].icon)}
          ${kicker ? `<p class="kicker">${kicker}</p>` : ''}
          <h1>${title}</h1>
          ${text ? `<p>${text}</p>` : ''}
          ${extra}
          <button class="btn" data-action="${action}" ${disabled ? 'disabled' : ''}>${button}</button>
        </div>`);
    },

    openModal(html, { low = false } = {}) {
      removeModal();
      const wrap = document.createElement('div');
      wrap.className = `modal-backdrop${low ? ' low' : ''}`;
      wrap.innerHTML = html;
      wrap.addEventListener('click', onClick);
      document.body.append(wrap);
      wrap.querySelector('.btn')?.focus({ preventScroll: true });
      paused();
    },
    closeModal() { removeModal(); unpaused(); },

    // ---- Scoreboard ----
    dots() {
      const m = shell.match;
      const count = Math.max(ROUNDS, m.decider ? m.roundNumber : 0, m.history.length);
      const dots = Array.from({ length: count }, (_, k) => {
        const won = m.history[k];
        if (won !== undefined) return `<span class="dot won p${won}"></span>`;
        return `<span class="dot ${k === m.roundNumber - 1 && m.stage !== 'finished' ? 'now' : ''}"></span>`;
      });
      return `<span class="dots" role="img" aria-label="${esc(shell.roundName())}">${dots.join('')}</span>`;
    },
    roundName: () => (shell.match.decider ? 'Decider' : `Round ${Math.min(shell.match.roundNumber, ROUNDS)} of ${ROUNDS}`),

    /** active: the seat whose turn it is. out: seats knocked out of this round. stat(seat): replaces the score. */
    hud({ active = null, out = [], banner, stat = (s) => `<span class="chip-score">${shell.match.score[s]}</span>` }) {
      const { players, playing } = shell.match;
      const chip = (p, seat) => {
        const gone = out.includes(seat) || !playing.includes(seat);
        return `
        <div class="chip p${seat} ${active === seat ? 'active' : ''} ${gone ? 'out' : ''}">
          ${tile(p.icon)}
          <span class="chip-text"><span class="chip-name">${esc(p.name)}</span>${stat(seat)}</span>
          ${gone ? '<span class="sr">out of this round</span>' : ''}
        </div>`;
      };
      const menu = '<button class="menu-btn" data-action="menu" aria-label="Menu">•••</button>';
      if (players.length === 2) {
        return `<header class="hud">${chip(players[0], 0)}<div class="mid">${shell.dots()}${menu}</div>${chip(players[1], 1)}${banner}</header>`;
      }
      return `<header class="hud many"><div class="chips" style="--n:${players.length}">${players.map(chip).join('')}</div>${shell.dots()}${banner}${menu}</header>`;
    },
    updateHud(html) {
      const hud = app.querySelector('.hud');
      if (hud) hud.outerHTML = html;
      fitBanner();
    },

    /** Everyone's points, best first. */
    scores(score = shell.match.score) {
      const { players } = shell.match;
      const rows = players.map((p, seat) => ({ p, seat })).sort((a, b) => score[b.seat] - score[a.seat] || a.seat - b.seat);
      return `<ul class="scores ${players.length === 2 ? 'two' : ''}">${rows.map(({ p, seat }) => `
        <li class="p${seat}">${tile(p.icon)}<span>${esc(p.name)}</span><strong>${score[seat]}</strong></li>`).join('')}</ul>`;
    },

    // ---- Tutorial ----
    showTutorial(step = 0) {
      if (shell.busy) return;
      shell.hideToast();
      const steps = tutorial(shell.match?.players.length ?? setup.length);
      const { art: pic, title, text } = steps[step];
      const last = step === steps.length - 1;
      // Its own layer, on top of whatever is open, so closing it goes back to exactly where you were.
      closeTutorial();
      const layer = document.createElement('div');
      layer.className = 'modal-backdrop tutorial-layer';
      layer.innerHTML = `
        <div class="modal tutorial" role="dialog" aria-modal="true" aria-label="How to play">
          <button class="tutorial-close" data-action="tutorial-close" aria-label="Close how to play">×</button>
          <p class="tutorial-kicker">How to play · ${step + 1} of ${steps.length}</p>
          <div class="tutorial-art" aria-hidden="true">${pic}</div>
          <h2>${title}</h2>
          <p>${text}</p>
          <div class="tutorial-nav">
            <button class="btn btn-plain" data-action="tutorial" data-step="${step - 1}" ${step === 0 ? 'disabled' : ''}>Back</button>
            <button class="btn btn-primary" data-action="${last ? 'tutorial-close' : 'tutorial'}" data-step="${step + 1}">${last ? 'Got it' : 'Next'}</button>
          </div>
        </div>`;
      layer.addEventListener('click', onClick);
      document.body.append(layer);
      layer.querySelector('.btn-primary').focus({ preventScroll: true });
      paused();
    },
    get tutorialOpen() { return document.querySelector('.tutorial-layer') !== null; },
  };

  function removeModal() {
    document.querySelectorAll('.modal-backdrop').forEach((m) => m.remove());
  }

  function closeTutorial() {
    document.querySelector('.tutorial-layer')?.remove();
  }

  function begin() {
    stopEffects();
    removeModal();
    start();
  }

  function onClick(e) {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    switch (btn.dataset.action) {
      case 'menu':
        if (shell.busy) return;
        shell.openModal(`
          <div class="modal">
            <h2>Paused</h2>
            <p>${roundLabel()}</p>
            <button class="btn btn-primary" data-action="modal-close">Keep playing</button>
            <button class="btn btn-plain" data-action="tutorial" data-step="0">How to play</button>
            <button class="btn btn-plain" data-action="restart">Restart game</button>
            <button class="btn btn-plain" data-action="change-players">Change players</button>
          </div>`);
        break;
      case 'modal-close': shell.closeModal(); break;
      case 'tutorial-close': closeTutorial(); if (!shell.modalOpen) unpaused(); break;
      case 'tutorial': shell.showTutorial(Number(btn.dataset.step)); break;
      case 'restart': begin(); break;
      case 'change-players': location.href = '../#players'; break;
      case 'other-games': location.href = '../'; break;
      default: onAction(btn.dataset.action, btn);
    }
  }

  app.addEventListener('click', onClick);
  document.addEventListener('touchstart', () => {}, { passive: true }); // lets :active press styles work on iOS
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && shell.tutorialOpen) { closeTutorial(); if (!shell.modalOpen) unpaused(); }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && shell.match) shell.persist();
  });

  helpBtn.addEventListener('click', () => shell.showTutorial());
  newGameBtn.addEventListener('click', () => {
    if (shell.busy || shell.modalOpen || !shell.match) return;
    if (['finished', 'bonusFinished'].includes(shell.match.stage)) { begin(); return; }
    shell.openModal(`
      <div class="modal">
        <h2>Start a new game?</h2>
        <p>This game will end.</p>
        <button class="btn btn-primary" data-action="modal-close">Keep playing</button>
        <button class="btn btn-plain" data-action="restart">New game</button>
      </div>`);
  });

  // Coming back with the browser's Back button can show a frozen copy of the page with old players.
  window.addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });

  shell.run = () => {
    setup = loadPlayers();
    if (!setup) { location.replace('../#players'); return; }
    const saved = loadGame(game);
    shell.prefs = saved?.prefs ?? {};
    try {
      if (saved?.match && samePlayers(saved.match.players, shell.players)) {
        if (check(saved.match) === false) throw new Error('Saved match has an unknown shape');
        shell.match = saved.match;
        resume();
      } else {
        begin();
      }
    } catch (err) {
      console.error('Could not resume the saved game', err);
      shell.match = null;
      shell.persist();
      begin();
    }
    if (location.hash === '#how') { // the home page's How to play links
      history.replaceState(null, '', location.pathname);
      shell.showTutorial();
    }
    document.documentElement.dataset.ready = '1';
  };

  if ('serviceWorker' in navigator && !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
    const urls = art.map((src) => new URL(src, location.href).href);
    const precache = (worker) => worker?.postMessage({ type: 'precache', urls });
    navigator.serviceWorker.register('../sw.js').then(() => navigator.serviceWorker.ready).then((reg) => precache(reg.active)).catch(() => {});
    // After an update the new worker deletes the old cache, so ask it to cache the art too.
    navigator.serviceWorker.addEventListener('controllerchange', () => precache(navigator.serviceWorker.controller));
  }

  return shell;
}
