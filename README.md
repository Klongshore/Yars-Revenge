# Bramblewing

An original arcade game that runs in the browser. Kestra the dragonfly darts through a moonlit garden to bring down the **Rotcap**, a glaring mushroom hiding in a thorny bramble hedge.

Plain HTML and JavaScript. No build step, no downloads, no image or sound files: everything is drawn and synthesized in the browser.

## How to play

- **Nibble the hedge.** Fly into the bramble to bite off thorns, or shoot them away with darts.
- **Call the Sunlance.** Bite 5 thorns, or brush against the Rotcap, and a golden Sunlance appears at the left edge. It follows your height.
- **Fire it, then dodge it.** Press fire to launch the Sunlance across the screen. Line it up with the Rotcap through a gap in the hedge, then get out of its way, because it burns Kestra too.
- **Mind the spore.** A glowing spore drifts after you all the time. Inside the blue **dew band** it can't hurt you, but you can't shoot from there either.
- **Watch the Rotcap.** Every so often it trembles and glows, then spins out of the hedge and flies at you. Touching it while it spins costs a life. Catch it in flight with the Sunlance for a big bonus.

Each level brings a new hedge pattern (still, weaving, or knotted), and everything gets a little faster.

### Controls

| Action | Keyboard | Mouse | Touch | Gamepad |
| --- | --- | --- | --- | --- |
| Move | Arrows or WASD | Kestra flies toward the pointer | Drag anywhere | Left stick or D-pad |
| Fire | Space, Z, J or Ctrl | Left click | FIRE button (bottom right) | A, B, X or right trigger |
| Pause | P or Esc | | Pause button (top right) | Start |
| Mute | M | | | |

### Scoring

| What | Points |
| --- | --- |
| Bite a thorn | 60 |
| Shoot a thorn (dart or Sunlance) | 80 |
| Rotcap resting | 1,000 |
| Rotcap while it trembles | 2,000 |
| Rotcap caught in flight | 6,000 |
| Level bonus | 500 x level |

You start with 3 lives. Extra lives come at 10,000 points and then every 20,000. The top 5 scores are kept in your browser, with your initials.

## Run it

Open `index.html` in a browser. That's it.

If your browser blocks local files, serve the folder instead:

```
npx http-server .
```

Then open the address it prints.

### One-file version

To make a single self-contained HTML file (handy to share or put anywhere):

```
npm run build:single
```

It writes `dist/bramblewing.html`.

## Put it online with GitHub Pages

1. On GitHub, open the repository's **Settings**, then **Pages**.
2. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
3. Pick the **main** branch and the **/ (root)** folder, then **Save**.
4. After a minute or two the game is live at `https://<your-user>.github.io/<repo-name>/` (the repo name is case-sensitive).

## Tests

Needs Node 18 or newer, with no packages to install:

```
npm test
```

The tests cover the game rules (biting, the Sunlance, the spore, the dew band, the spinning Rotcap, lives, levels), the score table, a one-file build, a run of the real page against a fake canvas, and a simple bot that checks level one can be beaten.

## Code layout

- `index.html`, `style.css`: the page.
- `js/game.js`: the game rules, with no browser code, so the tests can run them.
- `js/render.js`: all the drawing.
- `js/audio.js`: sound effects made with the Web Audio API.
- `js/input.js`: keyboard, mouse, touch and gamepad.
- `js/scores.js`: the top 5 table.
- `js/main.js`: ties it together.
- `tools/build-single.js`: makes the one-file version.
