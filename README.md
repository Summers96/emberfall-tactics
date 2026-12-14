# Emberfall Tactics

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Summers96/emberfall-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Summers96/emberfall-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

Built for the [make.fun turn-based tactics bounty](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).

A complete, original turn-based tactics game in the browser. Command the
Emberfall Host — knight, cavalry, spearman, archer, pyromancer and cleric —
across three hand-designed grid battles against the Ashen Covenant. Every
pixel is drawn procedurally on a canvas: no images, no fonts, no network
requests.

## How to play

- **Goal:** defeat every Ashen Covenant unit on each map; win all three
  chapters to free the vale.
- **Turn order:** units act one at a time in initiative order, fastest
  first. The queue at top-right shows who acts next.
- **Each activation:** move up to your MOVE (blue tiles, with a path
  preview), then **attack**, **heal** or **wait**.
- **Terrain matters:** forest and tower ruins grant defence and evasion,
  hills extend ranged reach, rivers and ruined walls block movement,
  bridges and shallows are the only crossings.
- **Counterattacks:** a defender still in weapon range strikes back.
- **Critical hits:** faster units crit more often, for 1.8× damage.
- **Forecast panel:** hover a target to see damage, hit chance, crit
  chance and the counter you would eat — before you commit.

### Controls

| Input | Action |
|---|---|
| Mouse | Click a blue tile to move, a red target to strike, buttons to order |
| Arrows / WASD | Move the cursor |
| Enter / Space | Confirm |
| Esc | Cancel / undo a move |
| Tab | Cycle targets |
| E | Wait / end activation |
| M | Mute |
| ? | Help overlay |

## Features

- 3 campaign chapters (The Ember Ford, Ruins of Vael Mor, The Ashen Gate)
  with escalating enemy forces, victory/defeat screens and retry.
- 6 unit classes with distinct silhouettes, weapons and roles; enemy
  variants in opposing colours.
- Painted canvas battlefield: textured meadows, emberwood forests, hills,
  animated river, stone bridges, ruined walls, drifting embers, soft
  shadows and a vignette.
- Full HUD: initiative queue, unit card with stats, damage forecast,
  action menu, combat log, objective banner, floating damage numbers,
  projectiles, particles and screen shake.
- Enemy AI that scores every reachable tile and action with the same
  forecast maths shown to the player — it hunts healers, secures kills
  and prefers defensive ground.
- Seeded RNG (`?seed=42` replays a run exactly) and synthesized WebAudio
  sound effects (mutable, no audio files).
- Deterministic screenshot scenes: `?shot=cover|move|combat|victory&seed=1`.

## Run it

Requires Node 22+ for the helper scripts (the game itself is static).

```sh
node serve.ts          # serves game/ at http://localhost:8123
```

Then open the printed URL in a desktop browser. Any static file server
pointed at `game/` works just as well.

To produce the submission bundle (`game/`, `screenshots/` and
`dossier.json` in `$MAKEFUN_OUTPUT_DIR`, default `/output`):

```sh
node main.ts
```

## Layout

- `game/index.html` + `game/src/*.js` — the game (ES modules, no build).
  `config`/`maps`/`units` hold data, `logic` the pure rules, `ai` the
  enemy planner, `render` the painted canvas + HUD, `main` the state
  machine and input, `audio` the synth, `shots` the screenshot scenes.
- `main.ts` — deterministic bundle builder using `vendor/makefun-game.ts`.
- `serve.ts` — tiny localhost static server (Node standard library only).

## Licence

MIT — see [LICENSE](LICENSE).
