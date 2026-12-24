// Celebration effects: falling confetti on a canvas plus balloons floating up, in the spirit of
// Messages screen effects. No libraries, no sound.

const COLORS = ['#ff4f9a', '#2f8cff', '#ffc531', '#2fbf55', '#ff7a3d', '#a259ff', '#ffffff'];
const BALLOON_COLORS = ['#ff4f9a', '#2f8cff', '#ffc531', '#2fbf55', '#a259ff', '#ff5a4f'];

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let confettiFrame = null;

export function confetti({ count = 160, durationMs = 4200 } = {}) {
  const canvas = document.getElementById('confetti');
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const n = reducedMotion() ? Math.round(count / 4) : count;
  const pieces = Array.from({ length: n }, () => ({
    x: Math.random() * w,
    y: -20 - Math.random() * h * 0.6,
    vx: (Math.random() - 0.5) * 1.6,
    vy: 1.6 + Math.random() * 2.6,
    size: 6 + Math.random() * 7,
    rot: Math.random() * Math.PI,
    spin: (Math.random() - 0.5) * 0.25,
    sway: Math.random() * Math.PI * 2,
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
    shape: Math.random() < 0.7 ? 'rect' : 'circle',
  }));

  cancelAnimationFrame(confettiFrame);
  const start = performance.now();
  const step = (now) => {
    const t = now - start;
    ctx.clearRect(0, 0, w, h);
    const fade = t > durationMs - 800 ? Math.max(0, (durationMs - t) / 800) : 1;
    for (const p of pieces) {
      p.sway += 0.05;
      p.x += p.vx + Math.sin(p.sway) * 0.8;
      p.y += p.vy;
      p.rot += p.spin;
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.shape === 'rect') {
        ctx.scale(1, Math.abs(Math.cos(p.rot * 2)) * 0.8 + 0.2); // flutter
        ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size / 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    if (t < durationMs) confettiFrame = requestAnimationFrame(step);
    else ctx.clearRect(0, 0, w, h);
  };
  confettiFrame = requestAnimationFrame(step);
}

function balloonSvg(color, size) {
  const h = Math.round(size * 1.25);
  return `<svg width="${size}" height="${h + 60}" viewBox="0 0 100 185">
    <defs><radialGradient id="b${color.slice(1)}" cx="35%" cy="30%" r="75%">
      <stop offset="0" stop-color="#fff" stop-opacity=".75"/><stop offset=".25" stop-color="${color}"/>
      <stop offset="1" stop-color="${color}" stop-opacity=".85"/></radialGradient></defs>
    <path d="M50 124 C52 140 44 150 50 165 C55 175 48 180 50 185" stroke="rgba(255,255,255,.7)" stroke-width="1.5" fill="none"/>
    <ellipse cx="50" cy="60" rx="46" ry="58" fill="url(#b${color.slice(1)})"/>
    <path d="M44 117 L56 117 L52 125 L48 125 Z" fill="${color}"/>
  </svg>`;
}

export function balloons({ count = 14 } = {}) {
  if (reducedMotion()) return;
  const layer = document.getElementById('balloons');
  layer.replaceChildren();
  const w = window.innerWidth;
  const h = window.innerHeight;
  for (let i = 0; i < count; i++) {
    const size = 56 + Math.random() * 46;
    const el = document.createElement('div');
    el.className = 'balloon';
    el.style.left = `${Math.random() * (w - size)}px`;
    el.innerHTML = balloonSvg(BALLOON_COLORS[i % BALLOON_COLORS.length], size);
    layer.append(el);
    const drift = (Math.random() - 0.5) * 80;
    const duration = 4200 + Math.random() * 2600;
    el.animate(
      [
        { transform: 'translate(0, 0) rotate(-4deg)' },
        { transform: `translate(${drift}px, ${-(h * 0.55)}px) rotate(4deg)`, offset: 0.5 },
        { transform: `translate(${-drift / 2}px, ${-(h + 360)}px) rotate(-3deg)` },
      ],
      { duration, delay: Math.random() * 1400, easing: 'cubic-bezier(.35,.1,.55,1)', fill: 'both' },
    ).finished.then(() => el.remove(), () => {});
  }
}

export function celebrate() {
  confetti();
  balloons();
}

export function stopEffects() {
  cancelAnimationFrame(confettiFrame);
  const canvas = document.getElementById('confetti');
  canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
  document.getElementById('balloons').replaceChildren();
}
