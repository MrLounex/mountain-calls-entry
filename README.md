# When the Mountain Calls: The ASCII Roguelike

[![make.fun bounty](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/MrLounex/mountain-calls-entry/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/MrLounex/mountain-calls-entry/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

An original seeded browser ASCII roguelike. One `@` adventurer crosses
a mountain pass of **nine connected regions**, one keyboard turn at a
time. Each seed sets exactly one quest: recover the Sun Relic and carry
it home, break a curse with salt, or drive out the great beast. A true
clue points the way and never lies; the gear you find gates the danger;
backtracking through the pass brings a storm that floods tiles, fells
rock and drives wolves down on you. Death ends the run, and every run
reports its outcome.

## Why ordinary encounters are tactical

Every enemy **telegraphs its next strike** ("NEXT TURN: REAR UP — a
4-damage maul is coming"). Then the choice is yours, and it changes how
the fight ends:

- **[F] Strike** — trade blows; kill it before the telegraph lands.
- **[V] Shove** — cancel the telegraphed strike and push it back
  (costs 2 stamina).
- **[B] Brace** — halve the incoming strike.
- **Move away** — dodge it entirely, if you have somewhere to go.
- **[G] Gear counter** — salt dissolves cursed wisps, a brass bell
  scatters ridge-wolves: the right gear ends the fight with no fight.
- **[1] Eat** — heal through it, if you can afford the turn.

Gear is a decision, not a stat: rope crosses rivers `~` and climbs
peaks `^` (the quest site is ringed by peaks), an iron axe chops pines
`T` and bites beasts, a lantern halves wisp curses, a wool cloak
negates storm cold. Stamina and food tie it together: fighting, shoving
and storm cold drain stamina, and exhaustion weakens your swings.

## Play

```sh
node serve.ts        # then open http://localhost:8080
```

Arrows/WASD move (bump an enemy to strike it), `F` strike, `V` shove,
`B` brace, `G` gear counter, `1` eat food, `.` wait, `E` interact,
`N` new run. Same seed = same mountain, same quest, same clue
(xmur3 + mulberry32). `?seed=mountain-38` fixes a seed;
`?shot=start|play|return|end&seed=mountain-38` stages the screenshot
scenes by playing the real rules forward with an autopilot.

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` to the output directory and writes `dossier.json` with
the vendored make.fun library. The game itself is static files with no
build step and no network request.

## Files

- `main.ts` — hand-in program: copies the game + screenshots, writes the dossier
- `serve.ts` — tiny static server for playing locally
- `vendor/makefun-game.ts` — make.fun's dossier library, unchanged
- `game/index.html` — page shell and styles
- `game/src/data.js` — tables: regions, quests, gear, enemies, legend, credits
- `game/src/rng.js` — seeded randomness (same seed, same mountain)
- `game/src/world.js` — generating the nine-region pass, gates, clue, quest site
- `game/src/rules.js` — turn engine: telegraphed combat, gear counters, storm return, outcome
- `game/src/render.js` — coloured ASCII map and the quest/gear/encounter panels
- `game/src/input.js` — keyboard turns and clickable controls
- `game/src/shots.js` — screenshot scenes, played forward by an autopilot
- `game/src/main.js` — boot: seed/shot parameters, wiring input to rules
- `screenshots/` — four real browser renders (cover first); `shots.json` lists their scenes

## Credits

Original code and ASCII art by the maker — no external art packs, no
libraries, no network.

## License

MIT — see [LICENSE](LICENSE).
