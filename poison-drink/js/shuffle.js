// Animates a list of swaps on elements standing in slots. Reusable: the main game's shuffle is only
// decoration, but a bonus game (Flamingo Shuffle) could use the same animator for a real one.

/**
 * `els[i]` is the element standing in slot i, and `slots[i]` its box ({ left, top, size }).
 * For each swap [a, b], the two elements hop past each other along arcs (one over, one under).
 * Returns the elements in their new slots, in the same order `applySwaps` in game.js produces.
 * `place(el, slot)` puts an element in a slot without animation.
 */
export async function animateSwaps(els, slots, swaps, { stepMs = 300, lift = 0.45, place }) {
  const order = [...els];
  for (const [a, b] of swaps) {
    const ea = order[a];
    const eb = order[b];
    const sa = slots[a];
    const sb = slots[b];
    const hop = Math.max(sa.size, sb.size) * lift;
    const box = (s) => ({ left: `${s.left}px`, top: `${s.top}px`, width: `${s.size}px`, height: `${s.size}px` });
    const mid = (from, to, dy) => ({
      left: `${(from.left + to.left) / 2}px`,
      top: `${(from.top + to.top) / 2 + dy}px`,
      width: `${(from.size + to.size) / 2}px`,
      height: `${(from.size + to.size) / 2}px`,
    });
    ea.style.zIndex = 6;
    eb.style.zIndex = 5;
    const opts = { duration: stepMs, easing: 'ease-in-out' };
    await Promise.all([
      ea.animate([box(sa), mid(sa, sb, -hop), box(sb)], opts).finished,
      eb.animate([box(sb), mid(sb, sa, hop * 0.35), box(sa)], opts).finished,
    ]);
    place(ea, sb);
    place(eb, sa);
    ea.style.zIndex = '';
    eb.style.zIndex = '';
    order[a] = eb;
    order[b] = ea;
  }
  return order;
}
