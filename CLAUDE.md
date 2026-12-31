# CLAUDE.md — Just Random Games site

[www.justrandomgames.com](https://www.justrandomgames.com): party games for 2 to 6 players on one phone. Choose the players once, then pick a game.

- **Snack Picker**: hide on a snack, then don't pick anyone else's.
- **Poison Drink**: a sea monster has poisoned some of the drinks. Take turns sipping.
- **Meal Survivor**: pick a food or an animal and hope it isn't knocked out.
- **Feed Luncher**: your sphere won't say what it's hungry for. Launch a food, hope it's the right one, and keep going until it's full.
- **Word Sprayer**: an orange monster drinks from a test tube. Guess what it said, up to 8 times in 30 seconds.

Every game has a How to play guide you can open at any time without losing your place.

Plain HTML, CSS and JavaScript modules. No build step, no dependencies, no tracking. Hosted on GitHub Pages. Players and games in progress are kept on the device only.

## Layout

- `index.html`, `js/home.js`, `assets/site.css`: the home page (players, then the games).
- `<game>/`: each game is its own page, with `js/game.js` (rules, no DOM), `js/app.js` (screens), `js/tutorial.js` (How to play), `game.css` and `art/`.
- `js/shared/`, `css/`: what the games share. `match.js` has rounds, scoring and tie-breaks; `store.js` the saved players and games; `ui.js` the top bar, pop-ups and tutorial.
- `sw.js`: offline support. Raise the version in `CACHE` and update the `CORE` list when files change.
- `assets/share/`: the pictures shown when a link is shared, made by `tools/share/make.py` from `cards.html`. Apps keep them for a long time, so give a changed one a new file name.
- `docs/PLATFORM.md`: rule decisions for 3 to 6 players, and how even the odds are.
- `poisondrink/tools/art/`: makes the drink pictures, and Word Sprayer's monster, on a Mac, with nothing uploaded. Prompts and seeds are in `prompts.json`; `batch.py` makes the pictures, `poison.py` the poisoned versions and `empty.py` the sipped ones, both from the full picture, so a glass never changes shape. `grin.py` makes the laughing sea monster from the calm one. Art is unbranded, with no text or logos.

## Run locally

```bash
python3 -m http.server 8000
```

Rules tests:

```bash
node --test tests/*.test.js
```

## Add a game

1. Make a `<game>/` folder like the others (one word: a folder with the same name as another repo in this GitHub account doesn't work, because GitHub Pages sends that address to the other repo), and use `createShell` from `js/shared/ui.js` for the top bar, scores and tutorial.
2. Add its id to `GAMES` in `js/shared/store.js` and its name to `TITLES` in `js/home.js`.
3. Add a card to `index.html`, with its images in `assets/<game>/`. Make its share picture and copy the `og:` tags from another game.
4. Add its files to `CORE` in `sw.js`, and tests in `tests/`.

Don't delete `CNAME`; it binds the domain.

## Conventions
- This site has its own identity. Don't brand it as awryLabs, and keep personal names off the pages.
- Privacy-first: no analytics, trackers, or third-party requests.
- Deploy = push to `main`.
- Every game supports 2 to 6 players. Keep two-player rules as they are in the original games.
- Keep rules in `game.js` pure (no DOM, timers or storage; pass the random function in), so they can be tested.
