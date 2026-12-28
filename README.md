# Incremental Ages

An incremental game with a medieval economy. Each site that you work is a site that you must defend.

**Play it: [incrementalages.bogach.es](https://incrementalages.bogach.es)** (in English and Spanish)

![Squads hold two bridges in the north while the next raid arrives](docs/screenshots/raid.webp)

Gather food, wood and gold. Advance through four ages. Place your banners before each raid arrives.
Raise the Wonder of the land for its powers, and defeat the lord of war who leads the tenth raid.
When the town falls, spend the Legacy that you earned in a permanent tree, and go further in the next run.

- **Lands.** Five lands with their own map, rules, enemies, Wonder and boss. The valley is open on all sides, and the steppe has one long front. The north has a river with two bridges, and the desert is a canyon. In the last land, a ring of lava surrounds the castle.
- **The Wonder.** Four stages. Each stage gives a power and calls the horde, and the last one brings the boss before his time.
- **The march.** After a conquest, your decrees and your best troops go with you to the next land. The lands that you own send caravans.
- **New Eras.** Conquer all the lands and start the world again. The crowns buy a king who fights, peoples with their own style, and more.
- **Bosses.** Each boss has his own great attack, and red ground shows where it lands. Move your troops away, or rally on him to break it and stun him.
- **Decrees.** After every second raid you pick one of three. There are 24, from common to epic. Nine pairs join into a legendary decree.
- **Glory.** Each clean raid makes your troops stronger, and an early call counts double. A hit on the castle ends the streak.
- **Feats.** 31 goals pay Legacy once and reward another way to play.

| Title | Start of a run | Legacy tree |
|---|---|---|
| ![Title screen](docs/screenshots/title.webp) | ![Start of a run](docs/screenshots/start.webp) | ![Legacy tree](docs/screenshots/tree.webp) |

| The Great Khan prepares his attack | A legendary decree | The five lands |
|---|---|---|
| ![Red ground marks the attack of the Great Khan at night](docs/screenshots/boss.webp) | ![A decree that completes a legendary pair](docs/screenshots/decree.webp) | ![The five lands of the campaign](docs/screenshots/campaign.webp) |

## On a phone

Hold the phone upright or sideways. You can turn it during a run.
On Android, Start fills the screen. The pause menu can turn this off.
On an iPhone, use Share and then Add to Home Screen to hide the browser bars.
The title offers to install the game, so it opens in full screen.

An installed game on an iPhone starts empty. To move your progress, open How to play and copy your code.
The code also works between a phone and a computer.

- Tap a site to manage its workers and buildings. Hold a control to read its help.
- Drag a banner, or tap its number and then the destination.
- To use the rally, tap Rally and then the map.

The browser saves the run while you play. If the phone closes the page, the title offers to continue.
After the first visit the game also works without a connection.

| Upright | A decree | The lands | Sideways |
|---|---|---|---|
| ![The game on an upright phone](docs/screenshots/phone-upright.webp) | ![The choice of a decree](docs/screenshots/phone-decree.webp) | ![The campaign on a phone](docs/screenshots/phone-map.webp) | ![The game on a phone held sideways](docs/screenshots/phone.webp) |

## Run it

```bash
pnpm install
pnpm dev
```

| Command | Use |
|---|---|
| `pnpm test` | Run the tests of the simulation |
| `pnpm balance [style] [runs]` | Play a campaign with a bot and print each run. The styles are `balanced`, `greedy`, `turtle`, `novice`, `passive` and `rusher` |
| `pnpm build` | Check the types and build to `dist` |

Add `?seed=5` to the address to repeat the same run.

## Structure

- `src/sim`: the rules. It has no graphics, so the tests and the bot use it directly.
- `src/sim/data.ts`: all the content and the balance numbers. Change the difficulty here.
- `src/render`: the PixiJS scene. `pixels.ts` has the drawing tools and the palette. `sprites.ts`, `creatures.ts`, `buildings.ts`, `wonder.ts`, `nature.ts` and `ground.ts` draw all the art in code. `units.ts` moves the fighters, `crowd.ts` keeps them apart, and `light.ts` lights the night.
- `src/ui`: HTML interface and screens. `frames.ts` draws the pixel frames that `style.css` uses.
- `src/language.ts`: Spanish or English, from the browser or from the button in the title. Each text has both languages in one place.
- `public/sw.js`: the offline copy. It asks the server first, so a new version arrives at the next visit.
- `src/audio.ts` and `src/music.ts`: synthesized sound and music. There are no audio files.

The browser keeps the progress in `localStorage`, in the key `incremental-ages.save.2`. The open run is in `incremental-ages.run`.
The game reads the saves of the older versions and does not change them.
If you change the shape of `Game`, change `SAVED_RUN` in `game.ts`, so an old run does not load.

## Deploy

Each pull request runs the checks. Each push to `main` runs the checks and then deploys. See [the deployment guide](docs/VPS_DEPLOYMENT.md).
