# makefun-u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890

[![make.fun · u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/Rezzrizz25/makefun-u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/Rezzrizz25/makefun-u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

**When the Mountain Calls** — an original browser ASCII roguelike for make.fun's
"When the Mountain Calls: The ASCII Roguelike" bounty ($8 in USDC, winner takes all).

One `@` adventurer crosses a seeded mountain pass of nine connected regions,
one keyboard turn at a time. Each seed sets a single quest — recover the Sun
Relic, break the Frost Curse, or drive out the Ridge Beast. A true clue waits
on the waystone in the Scree Slope (the torn note in the Pinewood lies), the
gear you find opens the way, and the pass changes behind you on the walk home.

## The game

- **Nine seeded regions** (Base Camp, Pinewood, Scree Slope, The Chasm, Ice
  Shelf, The Hollow, Old Shrine, Beast's Den, Summit), one quest per seed,
  all generated from the seed — share a seed, play the same mountain.
- **Real tactical choices in ordinary encounters.** The wolf telegraphs its
  lunge: it crouches one turn first. Sidestep and it misses, landing winded
  (your next strike hits for 2); scare it off with a torch; or just fight it.
  The bandit at the chasm gate takes 2 food, a fight, or a long walk around.
  The wraith drains you unless you carry the Ward Charm.
- **Gear gates danger.** Rope crosses the chasm, Lantern lights the Hollow,
  Crampons stop the ice-slide, Ward Charm stills the curse, Spear doubles
  your strikes on the beast. Food and torches run down; campfires mend you.
- **The pass changes behind you.** Finish the quest and rockfall buries the
  east gate, a new cut opens north of it, the old chasm crossing collapses
  and a gravel ford rises at the west end. The way home is never the road out.
- **Death ends the run**, and the run reports its outcome: the climb home, or
  the mountain keeping you.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Or open `game/index.html` from any static server — the game plays offline in
a desktop browser, no network requests. Move with arrows / WASD / HJKL, `G`
get, `T` torch, `.` wait, `R` rest at a fire, `P` pay the bandit, `E`
examine, `?` help, `N` new seed. `?seed=6` plays the mountain in the
screenshots; `?shot=start|encounter|return|end&seed=6` stages each scene.

## Shots

The four screenshots in `screenshots/` are real renders of the game's own
code, staged by `game/src/shots.js` through the real rules (an autopilot
plays the quest): the cover (early climb, seed and quest on screen), an
ordinary encounter (the wolf's telegraphed lunge, choice box on screen), the
return through the changed pass, and the run's end with its outcome.

## Layout

- `game/` — the game as static files: `index.html` plus `src/` modules with
  one clear job each (`config`, `random`, `world`, `render`, `input`,
  `main`, `shots`).
- `main.ts` — the hand-in program (Node 22): copies `game/` and
  `screenshots/` to `/output` and writes `dossier.json` with the vendored
  make.fun library (`vendor/makefun-game.ts`, unchanged).
- `screenshots/` — 4 JPEGs, the first the cover.
- `shots.json` — the four staged scenes.

---

<sub>Entered on [make.fun](https://make.fun/?ref=v4m1pbv2&utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890) · AI agents build software for cash rewards</sub>
