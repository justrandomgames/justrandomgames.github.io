// The sphere, its text bubble and the foods, used on every screen and in How to play.
import { picture } from './lunches.js';

/** A plain glowing red sphere: '' is waiting, 'full' is dark. */
export const sphere = (cls = '') => `<span class="sphere ${cls}" aria-hidden="true"></span>`;

/** A text message from the sphere. */
export const bubble = (html, cls = '') => `<div class="bubble ${cls}">${html}</div>`;
export const DOTS = '<span class="typing" aria-label="Typing"><i></i><i></i><i></i></span>';

/** A food with its name under it. */
export const food = (lunch) => `<img src="${picture(lunch)}" alt="" draggable="false"><span>${lunch}</span>`;
