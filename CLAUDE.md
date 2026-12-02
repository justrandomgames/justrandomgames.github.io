# CLAUDE.md — Just Random Games site

The home page for [www.justrandomgames.com](https://www.justrandomgames.com): a grid of cards, one per game, each linking to the game's own subdomain.

Plain HTML and CSS. No build step, no dependencies, no tracking. Hosted on GitHub Pages.

## Run locally

```bash
python3 -m http.server 8000
```

## Add a game

1. In the game's repo, add a `CNAME` file with `<name>.justrandomgames.com` and turn on GitHub Pages.
2. In Cloudflare, add a `CNAME` record `<name>` → `justrandomgames.github.io` (DNS only, grey cloud).
3. Here, add a card to `index.html` and put its images in `assets/<game>/`.

Don't delete `CNAME`; it binds the domain.

## Conventions
- This site has its own identity. Don't brand it as awryLabs, and keep personal names off the pages.
- Privacy-first: no analytics, trackers, or third-party requests.
- Deploy = push to `main`.
