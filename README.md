# RetroVerse Studios Website

The website for RetroVerse Studios, an indie game studio in Perth, Australia — built as a multi-mode "CSS Zen Garden": one HTML document, five different ways to see it. The first visit boots into the world map; later visits come back in the mode you last used, and the reboot button rolls a random one.

Live at [retroverse.studio](https://retroverse.studio) (GitHub Pages).

## The five modes

| Mode | Hash | Description |
|------|------|-------------|
| Terminal | `#mode-terminal` | Interactive hacker terminal with commands, matrix rain, and a Doom-style HUD |
| BBS | `#mode-bbs` | 1990s dial-up bulletin board with keyboard menu navigation |
| Map | `#mode-map` | A 16-bit island to walk: each place has a scene, a character and its links (`#mode-retro` still works) |
| Forum | `#mode-forum` | Early-2000s message board with threads and replies |
| Plain | `#mode-plain` | The whole site as a simple readable page, no show |

A boot sequence runs on load (press any key to skip). First visit: the map. After that: the last mode used (stored in `rv_mode`). A URL hash forces a mode, the floating switcher (bottom-right) changes it, and the reboot button picks a random one (map or forum on touch devices; never plain).

## Structure

- `index.html` — single page; all content lives here and is restyled per mode
- `assets/css/base.css` — shared variables, boot screen, mode switcher, reduced-motion support
- `assets/css/{map,terminal,bbs,forum,plain}.css` — one stylesheet per mode, loaded on demand
- `assets/js/app.js` — boot sequence, mode engine, map walker, terminal commands, BBS menus, forum renderer, easter eggs

To add or change a game or tool, edit its `<article class="card">` in `index.html`. The terminal, BBS, forum and plain views read the name, badge, description, feature list, tags and link from that card.

**The map has its own list.** Each `<article class="place">` inside `#map-view` is one place: flag position (`data-x`/`data-y`, percent of the picture), colour, scene, character, greeting and links. A new product needs a line in the right place too. A new place needs an article, a road in `MAP_ROADS` in `app.js`, and its art.

**Search** (the box in map and plain modes, `/` to focus, and `find <word>` in the terminal) reads the same place list, so anything on the map can be found.

## Map art

`scripts/map_art.py` makes the world map, the scenes and the characters with limn (juggernautXL plus the pixel-art-xl LoRA, fixed seeds, RetroVerse's phosphor green and violet palette):

```sh
python3 scripts/map_art.py generate --name library --candidates 3
python3 scripts/map_art.py pick library 2
python3 scripts/map_art.py process      # picks -> assets/images/map/*.webp
```

Candidates and picks stay in `art/` (gitignored). If the world map changes, the flag positions and `MAP_ROADS` have to move with it.

## Newsletter

Currently disabled — there's no mailing list yet. The signup UI is preserved but hidden. To bring it back: set `NEWSLETTER_ENABLED = true` in `assets/js/app.js`, uncomment the newsletter section and nav link in `index.html`, and point the form at a real endpoint (GitHub Pages can't run server code, so use a service like Buttondown or Formspree, or a Cloudflare Worker — optionally paired with Resend for sending).

## Easter eggs

- Konami code (works in every mode)
- Terminal commands: `ascii`, `matrix`, `sudo`, `rm -rf`, `whoami`, and more — type `help`
- Rare boot glitch messages (1 in 8 boots)
- Persistent visitor counter and XP system

## Credits

- Fonts: Press Start 2P and VT323, self-hosted (SIL OFL)
- Map, scenes and characters: made with generative AI models, then reviewed, picked and approved by Michael Borck

## License

MIT — see LICENSE.
