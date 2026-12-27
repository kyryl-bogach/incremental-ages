# Incremental Ages

An incremental game with a medieval economy. Each site that you work is a site that you must defend.

**Play it: [incrementalages.bogach.es](https://incrementalages.bogach.es)** (in English and Spanish)

![A raid: the troops defend the gold vein inside the circle of the rally](docs/screenshots/raid.webp)

Gather food, wood and gold. Advance through four ages. Place your banners before each raid arrives.
When the town falls, spend the Legacy that you earned in a permanent tree, and go further in the next run.

| Title | Start of a run | Legacy tree |
|---|---|---|
| ![Title screen](docs/screenshots/title.webp) | ![Start of a run](docs/screenshots/start.webp) | ![Legacy tree](docs/screenshots/tree.webp) |

## Touch controls

On Android, Start fills the screen and turns it sideways. The pause menu can turn this off.
On an iPhone, use Share and then Add to Home Screen to hide the browser bars.
Turn the phone sideways to play. Turn it upright to pause.
Tap a site to manage its workers and buildings. Hold a control to read its help.
Drag a banner or tap its number and then the destination.
To use the rally, tap Rally and then the map.

![The touch layout on a phone](docs/screenshots/phone.webp)

## Run it

```bash
pnpm install
pnpm dev
```

| Command | Use |
|---|---|
| `pnpm test` | Run the tests of the simulation |
| `pnpm balance` | Play full campaigns with a bot and print each run |
| `pnpm build` | Check the types and build to `dist` |

Add `?seed=5` to the address to repeat the same run.

## Structure

- `src/sim`: the rules. It has no graphics, so the tests and the bot use it directly.
- `src/sim/data.ts`: all the content and the balance numbers. Change the difficulty here.
- `src/render`: the PixiJS scene. `pixels.ts` has the drawing tools and the palette. `sprites.ts` and `ground.ts` draw all the art in code.
- `src/ui`: HTML interface and screens. `frames.ts` draws the pixel frames that `style.css` uses.
- `src/language.ts`: Spanish or English, from the preferences of the browser. Each text has both languages in one place.
- `src/audio.ts` and `src/music.ts`: synthesized sound and music. There are no audio files.

The browser keeps the progress in `localStorage`, in the key `incremental-ages.save`.

## Deploy

Each push to `main` runs the checks and then deploys. See [the deployment guide](docs/VPS_DEPLOYMENT.md).
