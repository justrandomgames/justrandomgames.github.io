import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const SITE = 'https://www.justrandomgames.com/';
const games = readdirSync(root).filter((d) => existsSync(new URL(`${d}/js/game.js`, root)));

for (const path of ['', ...games.map((g) => `${g}/`)]) {
  test(`sharing a link to /${path} shows its own title and picture`, () => {
    const html = readFileSync(new URL(`${path}index.html`, root), 'utf8');
    const tag = (name) => html.match(new RegExp(`<meta (?:property|name)="${name}" content="([^"]+)">`))?.[1];
    assert.equal(tag('og:url'), SITE + path);
    assert.equal(tag('og:title'), html.match(/<title>(.*?)<\/title>/)[1]);
    assert.equal(tag('og:description'), tag('description'));
    assert.equal(tag('twitter:card'), 'summary_large_image');
    assert.ok(tag('og:image:alt'));
    const image = tag('og:image');
    assert.ok(image.startsWith(`${SITE}assets/share/`));
    assert.ok(existsSync(new URL(image.slice(SITE.length), root)), `${image} is missing`);
  });
}

test('every page has a different share picture', () => {
  const pictures = ['', ...games.map((g) => `${g}/`)].map((p) => readFileSync(new URL(`${p}index.html`, root), 'utf8').match(/og:image" content="([^"]+)/)[1]);
  assert.equal(new Set(pictures).size, games.length + 1);
});
