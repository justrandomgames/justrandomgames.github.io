// The sphere and its text bubble, used on every screen and in How to play.

/** A plain glowing red sphere: '' is waiting, 'full' is dark. */
export const sphere = (cls = '') => `<span class="sphere ${cls}" aria-hidden="true"></span>`;

/** A text message. `size` is the length the text is sized to fit. */
export const bubble = (html, cls = '', size = 12) => `<div class="bubble ${cls}" style="--len:${Math.max(size, 10)}">${html}</div>`;

export const DOTS = '<span class="typing" aria-label="Typing"><i></i><i></i><i></i></span>';
