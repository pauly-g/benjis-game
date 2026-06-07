# Benji's Dinosaur Platformer — Architecture 🦖

> **Living document.** Update this whenever a major piece of the game changes.

## 1. What this game is

A side-scrolling platformer game starring a **Velociraptor** named (TBD by Benji!). The raptor runs and jumps through **5 different worlds**, collecting **dinosaur eggs** for points, dodging **mean dinos, pterodactyls, and lava blobs**, and trying to reach the **goal flag** at the end of each level.

**Game feel:** Bright, cartoony, fast, fun. Mario-meets-dinosaurs.

## 2. Tech stack

- **HTML5 Canvas** — for drawing the game on screen
- **Vanilla JavaScript** — no frameworks, no build tools
- **Web Audio API** — for procedural sound effects (no audio files)
- **Sprite sheets** — `raptor.png` (player), `rex.png` (mean dino), `pterra.png` (pterodactyl). Each 1254×1254, 8×7 grid = 56 frames. Plus `eggs.png` — the collectible egg, 4 frames in a row (each 627×627) used to make the **doomed egg** wobble while the hatch countdown ticks. Plus `fireball.png` — the lava blob, 6 flickering flame frames in a row (each 180×360, transparent background) processed by `scripts/process_fireball.py` from the original `fireball spritesheet.png`.
- **Kenney CC0 art** — platformer tiles (`assets/sprites/tiles/`) for grass / sand / snow / castle / lava platforms, plus background scenery (`assets/sprites/decor/`) for trees, clouds, mountains, sun, and pyramids.
- **Parallax backgrounds** — layered PNGs in `assets/parallax/<world>/` that shift horizontally in response to **camera movement** for a deep-3D backdrop. Every world has its own pack: jungle (Brullov, CC0), volcano (Mars-derived rocky landscape, CC0), iceage (Admurin, CC-BY 4.0), desert (2D Desert Platformer Pack, CC0), sky (Background Clouds & Mountains, CC0). Each pack declares its own source frame dims so `drawParallax` auto-fits ("cover" + bottom-anchor).
- **Canvas shapes** — flag, and the fallbacks for every spritesheet enemy if its PNG fails to load.

**Why this stack?** Benji can double-click `index.html` and play. No install, no terminal. He can also open any `.js` file and read/edit it.

## 3. File map

| File | What it does |
|---|---|
| `index.html` | The web page. Holds the `<canvas>` and loads all the JS files in order. |
| `style.css` | Page background, centers the game, font, instruction text styling. |
| `raptor.png` | The velociraptor sprite sheet (8 cols × 7 rows = 56 frames). |
| `js/input.js` | Listens for arrow keys / Space / Shift / Enter. Stores what's pressed. |
| `js/sound.js` | Web Audio API beep generator — short sound effects for jumping, collecting, etc. |
| `js/assets.js` | Loads `raptor.png` and stores the animation frame mappings (`PLAYER_ANIMATIONS`). |
| `js/physics.js` | Applies gravity, checks for collisions between things. |
| `js/player.js` | The Velociraptor — movement, jump, **flutter double-jump**, dash, sprite animation, drawing. |
| `js/enemies.js` | The three enemy types: mean dino (walks), pterodactyl (flies), lava blob (bounces). |
| `js/levels.js` | The 5 levels: platforms, eggs, enemies, goal, background color, name. |
| `js/ui.js` | Draws the score, hearts, level name, and the title / game over / win screens. |
| `js/game.js` | The main loop. Ties everything together: input → update → draw, every frame. |

## 4. How one frame works

Every frame (~60 times per second):

1. **Read input** — what keys are pressed? (`input.js`)
2. **Update player** — move, jump, dash, apply gravity (`player.js` + `physics.js`)
3. **Update enemies** — patrol, fly, bounce (`enemies.js`)
4. **Check collisions** — player vs. platforms, player vs. eggs, player vs. enemies, player vs. goal (`physics.js`)
5. **Update game state** — score, lives, level number, win/lose flags (`game.js`)
6. **Draw everything** — background → platforms → eggs → enemies → player → UI (`game.js` + `ui.js`)

## 5. Player (the Velociraptor)

- **Sprite:** animated from `raptor.png` (with shape fallback if image fails)
- **Hitbox:** 36×44 pixels (the sprite is drawn at 72×80 around it for visual punch)
- **Controls:**
  - **← →** — run left / right
  - **↑ / Space** — jump (press AGAIN in the air for the 🪶 **flutter double-jump**!)
  - **Shift** — dash (super-fast burst in the direction you're facing)
  - **💥 Stomp** — land on a mean dino or pterodactyl from above to squash it and MEGA-bounce
  - **🚀 Fly** — right after a stomp, HOLD Space to fly upward for 2 seconds
- **Stats:**
  - Speed: 4 px/frame (dash: 12)
  - First-jump velocity: -12
  - Flutter (double-jump) velocity: -7 initial pop, then **floats for 32 frames** with most of gravity cancelled — Yoshi-style! Raptor kicks his legs and goes way higher.
  - Dash: 3× speed for 10 frames, cools down for 30 frames
  - Stomp bounce: -16 velocity, refills jumps to 2 (so you can flutter ON TOP of the bounce), grants 120 frames of fly budget
  - Fly: while airborne with budget remaining and Space held, vy is forced to -2 each frame (gentle rise after gravity adds 0.7)
- **Animation states** (see `PLAYER_ANIMATIONS` in `js/assets.js`):
  - `idle` — frames 0–3 (slow bob)
  - `run` — frames 8–15 (8-frame run cycle)
  - `jump` — frame 44
  - `fall` — frame 45
  - `flutter` — frames 40–45 cycled FAST (leg kicking)
  - `dash` — frames 48–55 (built-in motion lines)
- **Sprite sheet layout:** 1254×1254 px, 8 cols × 7 rows. Frame index = `row * 8 + col`.
- **Hit feedback:** when hit, raptor flashes for ~90 frames (invincible while flashing).

## 6. Enemies

| Enemy | Behavior |
|---|---|
| 🦖 **Mean dino** | Walks back and forth on a platform. Turns around at edges or when it hits a wall. |
| 🦅 **Pterodactyl** | Flies horizontally in a gentle sine-wave (up-and-down). |
| 🔥 **Lava blob (fireball)** | A best-in-class platformer hazard. **3-state FSM**: `waiting` (cooldown) → `charging` (45-frame telegraph: growing orange ring + lava-surface brightening + upward ember sparks) → `airborne` (ballistic arc with apex hang, continuous ember trail, squash-and-stretch, splashes back into the lava on return). Each blob has a **deterministic rhythm** — `period` frames between consecutive launches, with hand-picked `phaseOffset`s so multiple blobs roll in a learnable 1-2-3 wave. NO platform collision: the spread is tight (±18) so it stays inside the lava-pit gap. Drawn from `fireball.png` + per-enemy inline particle system (ember trail, eruption burst, telegraph sparks, return splash). White-flash + screen-shake on player contact. Only hurts the player during `airborne`. |

All enemies cost **1 heart** on contact (during non-invincible frames). **Exception:** mean dinos and pterodactyls can be **stomped** — if the raptor is falling AND his feet are within 20px of the enemy's top, the enemy dies (`e.dead = true`, skipped in update + draw + collision loops) and the raptor mega-bounces (see Player §5). Lava blobs/fireballs can NOT be stomped (too hot to land on).

## 7. Levels

Each level is a JS object with: `name`, `bgColor`, `skyTop`/`skyBottom` (gradient), `theme` (tile set name), `platforms[]`, `eggs[]`, `enemies[]`, `goal{x,y}`, `playerStart{x,y}`, and an optional `width` (defaults to 960 — the canvas width). Wider levels scroll horizontally via a camera in `game.js`.

All 5 worlds are now **3× canvas width (2880px)** with a dedicated parallax pack each.

| # | World (width 2880) | Sky gradient | `theme` → Kenney tiles | Parallax pack (back → front) |
|---|---|---|---|---|
| 1 | Jungle 🌴 | green | `grass` (green grass + dirt) | **Bright daytime forest** — 8 layers (Brullov, CC0) |
| 2 | Volcano 🌋 | dark → orange | `castle` (gray stone) + lava sea | **Red rocky landscape** — 4 layers (CC0, Mars-derived) |
| 3 | Ice Age ❄️ | pale cyan | `snow` (white/blue snow) | **Snowy mountains** — 6 layers (Admurin, CC-BY 4.0) |
| 4 | Desert 🏜️ | cream → orange | `sand` (tan dunes) | **Sunset desert** — 5 layers (2D Desert Platformer Pack, CC0) |
| 5 | Sky ☁️ | blue → white | `cloud` (cloud sprites as platforms) | **Clouds + back mountains** — 8 layers (CC0) |

Reaching the **goal flag** ends the level. After level 5 = **You Win!**

Platform drawing: `drawPlatform()` in `game.js` picks `{theme}Left`, `{theme}Mid`, `{theme}Right` tiles (or the `Half` variants for thin floating platforms) and tiles them across the platform's width. The `cloud` theme is a special case that stretches `cloud3.png` to fit the platform.

## 8. Game state

Stored in a single `gameState` object in `game.js`:

```js
{
  scene: 'title' | 'playing' | 'levelComplete' | 'gameOver' | 'win',
  level: 0,            // index into levels array
  score: 0,
  lives: 3,
  invincibleFrames: 0, // counts down after a hit
  eggTimer: 0,         // hatch countdown (frames). 0 = not running.
}
```

### 🥚⏰ Egg hatch timer

Once you grab your FIRST egg of a level, `gameState.eggTimer` starts at
`EGG_HATCH_FRAMES` (300 = 5 sec @ 60fps). Every following egg RESETS it back
to 5 seconds. **Stomping an enemy ALSO counts as collecting an egg** for
timer purposes — it resets the clock the same way. (Doubly useful when the
enemy you're stomping is itself a hatched T-rex chasing you.) If the clock
ever hits 0 while uncollected eggs remain, the SINGLE egg closest to the
raptor (the "next" one — the one you were running for) HATCHES into a mean
T-rex (`Enemies.meanDino`) right where it was sitting, patrolling a ±60px
strip around the spawn point. After a hatch, if more eggs remain, the timer
**restarts** to 5 seconds for the next next-egg — so keep failing and they
keep hatching one at a time. A "hatch" growl plays on each hatch, and a soft
"tick" plays every whole second the timer crosses. The countdown shows as a
compact pulsing red pill in the top-right HUD, just left of the hearts
(`UI.drawHatchTimer`), that grows + pulses faster in the last 2 seconds.
Timer resets to 0 on every `loadLevel` (and once the last egg is grabbed,
since there's nothing left to hatch).

**Wobble gating** — the "about to hatch" shake animation (`EGG_WOBBLE_SEQ`
in `game.js`) ONLY runs on the **doomed egg** (the one `findDoomedEgg()`
returns — same lookup `hatchNextEgg()` uses) AND ONLY while
`gameState.eggTimer > 0`. All other eggs sit perfectly still on frame 0.
When the player moves and a different egg becomes the closest, the previous
doomed egg's wobble state is reset and the new one starts shaking. The
wobble loops continuously through `EGG_WOBBLE_SEQ` (no idle cooldown between
bursts) so the urgency stays visible the entire countdown.

## 9. Sound

`sound.js` exports a `playSound(name)` function. Under the hood it creates a tiny `OscillatorNode` with a pitch envelope to make a beep — no audio files needed.

Available sounds: `jump`, `doubleJump`, `dash`, `collect`, `hit`, `levelComplete`, `win`, `gameOver`, `hatch` (scary growl when eggs turn into T-rexes), `tick` (each whole second of the hatch countdown).

## 10. Ideas for later 🌟

(Benji's wishlist for future versions)

- A name for the raptor 🦖 (ask Benji!)
- Mobile touch controls
- 2-player mode (Benji + a friend on the same keyboard)
- A second boss for one of the earlier worlds
- More levels!

*(✅ shipped in the 10/10 upgrade:* power-ups, high-score save, real sprites for all enemies, a boss fight)*

## 11. The 10/10 Upgrade (Phases 20-26) — what changed at-a-glance

| Phase | Big change | Where |
|---|---|---|
| **20 Game feel** | Coyote time (6f), jump buffer (6f), variable jump (release-to-cut), apex hang time (½ gravity at peak), corner correction (8px ledge nudge) | `player.js`, `physics.js` |
| **21 Stomp + impact** | Jump on enemies to STOMP them; stomp combo + popups; hitstop (6f damage / 4f stomp); knockback on damage; screen shake on every hit | `game.js`, `player.js`, `enemies.js` |
| **22 Level toolkit** | Moving platforms (rideable), springs (-20 vy bouncepad), checkpoints (mid-level respawn), one-way platforms (jump through from below), spike hazards | `levels.js` schema, `physics.js`, `game.js` |
| **23 Juice** | Landing dust + run dust, collect sparkles, hit explosion bursts, squash & stretch on raptor (land/take-off), dash afterimages, sprite tilt by velocity, floating "+N" popups | `player.js`, `game.js`, `ui.js` |
| **24 Power-ups + combos** | Combo meter HUD (x1→x5), Fire breath 🔥 (X to spit), Shield 🛡️ (absorbs 1 hit), Speed feather 🪶 (+50% speed, 8s) | `game.js`, `ui.js`, `levels.js` |
| **25 Boss fight** | 👑 KING REX at end of Level 5. 3 HP, 3 escalating patterns (slam → shockwaves, charge attack, charge + fireballs). Stomp the head to damage. | `enemies.js`, `levels.js`, `game.js` |
| **26 Music + meta** | Per-level procedural Web Audio music loops, jump pitch jitter, footstep tick, localStorage high score, pause menu (Esc / M / R / Q), level intro card, mute (M) | `sound.js`, `game.js`, `ui.js`, `index.html` |

### Combo meter (`gameState.combo / .comboMult / .comboTimer`)
- Builds with every egg collect AND every enemy stomp.
- Multiplier tiers: 3 hits → x2, 6 hits → x3, 10 hits → x5.
- Resets on damage taken, on respawn, or after 3 seconds idle (`COMBO_TIMER`).

### Power-ups (`Player.fireBreathFrames / .shieldCharges / .speedBoostFrames`)
- Spawned by the level's `powerUps[]` array.
- Fire breath 🔥 — 10 seconds; press X to shoot a fireball (`playerFireballs`).
- Shield 🛡️ — absorbs one hit (stackable up to 2).
- Speed feather 🪶 — 8 seconds of 1.5× run speed.

### Boss state machine (`Enemies.kingRex`)
- 3 HP, 3 phases tied to remaining HP (3 / 2 / 1).
- Each phase patrols faster + adds a new attack type.
- Stomping the boss = +500 score, 60-frame invincibility window.
- Boss defeated → +1000 score, level 5 win flag, flow to win screen.

### Particle system (`game.js: particles[]`)
- 3 spawn helpers: `spawnDust`, `spawnSparkle`, `spawnBurst`.
- Generic shape: `{x,y,vx,vy,g,life,maxLife,size,color}`.
- Drawn inside the camera transform, so they scroll with the world.

### Music (`Sound.startMusic / .stopMusic`)
- Each `LEVELS[i].music` keys into a `PATTERNS` table in `sound.js`.
- A bar of 16th notes is scheduled ~250ms ahead on the audio clock, looping.
- Master gain ramps in over 1.5s on start, out over 0.4s on stop.

### Pause / mute hotkeys
- `Esc` — toggle pause (`gameState.scene = 'paused'`)
- `M`   — toggle mute (`Sound.toggleMute()`)
- `R`   — restart current level (from pause menu)
- `Q`   — quit to title (from pause menu)

---

## Changelog of major architecture decisions

- **Phase 1 (Foundation)** — Set up vanilla JS + Canvas project with placeholder game loop.
- **Phase 2-3 (Player + physics)** — Added input, physics (gravity + AABB collision), and the Velociraptor with jump/double-jump/dash.
- **Phase 4-6 (Platforms, eggs, lives)** — Platforms with top-collision, collectible eggs with score, 3 hearts with respawn.
- **Phase 7 (Enemies)** — Added mean dino, pterodactyl, lava blob behaviors.
- **Phase 8-9 (All 5 levels)** — Built `levels.js` with all 5 worlds and the level-progression flow.
- **Phase 10 (Sound)** — Added procedural Web Audio sound effects.
- **Phase 11 (Polish)** — Title screen, game-over screen, win screen, restart flow.
- **Phase 12 (Sprite + Flutter)** — Added `assets.js` with `raptor.png` sprite sheet and `PLAYER_ANIMATIONS` map. Replaced shape-drawn raptor with full sprite animation. Re-tuned double-jump into a Yoshi-style **flutter jump**: smaller initial pop (-7), then 32 frames of mostly-cancelled-gravity hover for big extra height + hang time.
- **Phase 13 (Enemy sprites)** — Added `rex.png` (mean dino) and `pterra.png` (pterodactyl) sprite sheets using the same 8×7 layout. `enemies.js` now animates them from the sheets when loaded (with shape fallback).
- **Phase 14 (Kenney scenery)** — Added Kenney CC0 platformer tiles + background scenery (`assets/sprites/tiles/`, `assets/sprites/decor/`). Each level gets a `theme` field (`grass`/`castle`/`snow`/`sand`/`cloud`) that picks which tile set draws the platforms. `drawBackground()` switches to a sky gradient + per-theme decor (trees, mountains, clouds, sun, pyramid, lava sea). Sky level uses cloud sprites as platforms.
- **Phase 15 (Egg sprite + wobble)** — Replaced the canvas-shape egg with `eggs.png`, a 4-frame sprite (2508×627, four 627×627 frames). White background stripped by `scripts/make_transparent.py`. Each egg in `loadLevel` gets its own random `wobbleCooldown`; `updateEggWobble()` (in `game.js`) holds the egg on frame 0 until the cooldown expires, then plays a short 12-step burst through `EGG_WOBBLE_SEQ` to make it shake like it's about to hatch 🥚 — each egg fires on its own schedule, so the wobble looks sporadic, not synced.
- **Phase 16 (Fireball sprite)** — Replaced the shape-drawn lava blob with `fireball.png`, a 6-frame flame cycle (1080×360, six 180×360 frames). `scripts/process_fireball.py` slices the original `fireball spritesheet.png` (2172×724), unmultiplies white out of every pixel (so the orange/yellow flames stay vivid while the background becomes fully transparent), trims and re-packs the frames bottom-aligned in a uniform cell. `_drawFireballSprite()` in `enemies.js` bottom-aligns the cell on the lava-blob hitbox so the flame plume rises up above the ball, and `FIREBALL_ANIMATIONS.burn` (frames 0-5 @ duration 12) cycles the flicker. Each blob's `animTime` starts at a random offset so a row of blobs flickers out of sync.
- **Phase 17 (Erupting fireballs)** — Rewrote the lava blob into a real **volcano eruption**: each one is a ballistic projectile that shoots UP from a lava pit, arcs under gravity, and falls back down. Two-state mini-FSM: `waiting` (parked off-screen for a random 0.75–3.25s cooldown) → `airborne` (gravity-driven arc from `homeY` with launch speed in [`minLaunch`, `maxLaunch`]). On the way down it collides with platform TOPS only (top-only collision so it can rise past floating rocks from below); if it doesn't hit a platform it falls off the bottom; either way it goes back to `waiting`. `_drawFireballSprite()` flips the sprite vertically while `vy < 0` so the flame plume trails BELOW the rising ball, and draws normally while falling so flames trail above — the flip happens once per arc at the apex (when motion is slowest) so it doesn't pop. `Enemies.update` now takes the level's platforms as a 2nd arg, threaded through from `game.js`. Volcano level 2 has 3 eruption columns above lava pits at x=270, x=555, x=830 (spread ±30 to keep them inside the pit gaps).
- **Phase 18 (Parallax jungle background)** — Added external art back into the project (rule change in `CLAUDE.md`). Level 1's flat scenery was replaced by a real **8-layer bright daytime parallax**: `assets/parallax/jungle/forest_background_{sky,sun,clouds,mountains_3,mountains_2,mountains_1,trees,rocks}.png` (CC0 by Brullov, downloaded from OpenGameArt — first try was ansimuz's gloomy night forest which got rejected as "too gloomy for level 1"). `assets.js` loads them into `Assets.parallax.jungle` (back → front). `game.js` provides a `drawParallax(ctx, layers, factors, cameraX)` helper: each 1280×360 layer is scaled 1.5× to 1920×540, tiled twice side-by-side, and shifted by `cameraX * factor` so layers only move when the **camera** moves (which only happens when the raptor moves — no time-based drift). When `Assets.parallax.jungle` isn't loaded the old Kenney decor still draws as a fallback.
- **Phase 19 (Camera + 3× wider Level 1)** — Levels can now be WIDER than the canvas. Added an optional `width` field on each level (default 960) and a module-level `camera = { x, y }` in `game.js`. `updateCamera()` runs after `player.update()` each frame: it centers the player horizontally (`player.x + player.w/2 - 480`) and clamps to `[0, levelWidth - 960]` so the camera never scrolls past either end. In `draw()`, everything world-space (platforms, eggs, goal, enemies, player) is wrapped in `ctx.save(); ctx.translate(-camera.x, 0); …; ctx.restore();` while the parallax background + HUD + overlay screens stay in screen space. The jungle parallax now reads `camera.x` instead of `player.x`, and factors were re-tuned to `[0, 0.003, 0.006, 0.005, 0.008, 0.014, 0.022, 0.030]` — even more subtle, partly because the camera now travels up to 1920px on Level 1 (so the same factor produces a much bigger shift than it used to). Level 1's content was tripled: width 2880, ground extended, 4 → 14 floating platforms, 5 → 15 eggs, 1 → 3 mean dinos, goal moved to x=2830. Other levels are unaffected — their `width` is still implicitly 960, so camera.x stays clamped at 0.
- **Phase 20 (🥚⏰ Egg hatch timer)** — Added a brand-new "go fast or else" mechanic: once you grab your first egg of a level, you have **5 seconds** to grab the next one. Each new egg resets the clock; **stomping an enemy ALSO counts as collecting an egg** for the purposes of the timer (so kill-streaks extend the deadline). If the clock runs out, ONE egg HATCHES — the one CLOSEST to the raptor (the one you were running for). It turns into a mean T-rex (`Enemies.meanDino`) right where it was sitting, patrolling a small ±60px strip. After a hatch the timer restarts (if eggs remain) so the pressure keeps going — miss again, another hatches. New `gameState.eggTimer` (frames remaining, `EGG_HATCH_FRAMES = 300`) is decremented in `update()` while playing and triggers `hatchNextEgg()` at 0. Two new sounds: `hatch` (low sawtooth growl) and `tick` (short square blip once per whole second crossed). `UI.drawHatchTimer()` shows a compact pulsing red pill in the top-right HUD, just left of the hearts, that grows + pulses faster in the last 2 seconds. Resets to 0 on `loadLevel`.
- **Phase 23 (🥚 Wobble gated to doomed egg)** — Egg wobble was running on every uncollected egg from level load on a random `wobbleCooldown`, which made every egg look "about to hatch" even when nothing was. Now: extracted the nearest-egg search into a shared `findDoomedEgg()` helper used by BOTH the wobble code and `hatchNextEgg()` — guaranteeing the egg shaking on screen is exactly the egg that will pop. The egg-update loop only calls `updateEggWobble()` on that doomed egg, and only while `gameState.eggTimer > 0`; all other eggs get their wobble state reset to idle (frame 0, `wobbleIdx = -1`). `updateEggWobble()` was simplified to loop through `EGG_WOBBLE_SEQ` continuously (the urgency reads as ongoing, no awkward "calm" gaps). Removed the per-egg `wobbleCooldown` field from `loadLevel`. Touched: `js/game.js`.
- **Phase 22 (💥 Stomp + 🚀 Fly)** — Mean dinos and pterodactyls can now be **stomped**: if the raptor is falling (`vy > 0`) and his feet are within 20px of the enemy's top, the enemy is marked `dead = true` (skipped in update + draw + collision loops) and the raptor MEGA-bounces. New `Player.stompBounce()` sets `vy = -16`, refills `jumpsLeft = 2` (so you can flutter ON TOP of the bounce for crazy height), and grants 120 frames of **fly budget** in a new `megaFloatFrames` field. While airborne with `megaFloatFrames > 0` and Space HELD, the player's vy is forced to -2 each frame — after physics adds GRAVITY (0.7) the net is -1.3, so the raptor gently flies upward for up to 2 seconds. The flutter animation is reused while flying (leg kicks read as "beating gravity"), and the sparkle-dust draw effect lights up too. Stomp plays the `doubleJump` sound and adds 25 to the score. Lava blobs/fireballs are explicitly NOT stompable. Touched: `js/player.js`, `js/game.js` (enemy contact loop branches on `isStomp`; update + draw loops skip dead enemies).
- **Phase 21 (🔥 Fireball polish pass — best-in-class platformer hazard)** — Took the lava blob from "functional ballistic projectile" to "feels like a Mario/DKC/Celeste hazard." The blob is now a **3-state FSM** (`waiting` → `charging` → `airborne`) on a **deterministic rhythm** (per-blob `period` + hand-picked `phaseOffset`s in `levels.js` give the three Volcano fireballs a learnable rolling-wave 1-2-3 cadence at offsets 0/50/100, every 2.5s). The `charging` state is a 45-frame **telegraph**: a growing orange ring + lava-surface brightening (`globalCompositeOperation = 'lighter'`) + upward yellow ember sparks that fizz out of the pit. On launch, an **eruption burst** of 10 splash particles + `fireballPop` sound. Mid-flight, the fireball has **squash-and-stretch** scaled by `|vy|/11` around the ball pivot (stretches taller at full speed, neutral at apex), an **apex hang** that cuts gravity in half when `|vy| < 1.2`, and a **continuous ember trail** — 1 ember per frame that falls straight down with gravity, so the trail is always physically left BEHIND the fireball's motion (no sprite flip needed). On return, the ball hitting `y >= homeY` triggers a **splash burst** + `fireballSplash` sound and schedules the next launch deterministically so the period stays exact. Each blob owns its own inline `particles[]` array; `Enemies` got new helpers `_spawnEmber`, `_spawnTelegraphSpark`, `_spawnEruptionBurst`, `_spawnReturnSplash`, `_updateLavaBlobParticles`, `_drawLavaBlobParticles`, `_drawTelegraph`, `_launchLavaBlob`. Lifted `UI.shake(frames, amp)` + `UI.consumeShake()` out of `drawGameOver` into a reusable global screen-shake (applied just outside the camera transform in `game.js`); fireball-vs-player contact now also flashes the sprite white-hot for 6 frames (`globalCompositeOperation = 'lighter'` overlay) and shakes the camera. Lava blobs only hurt the player while `state === 'airborne'`. Three new sound recipes in `sound.js`: `fireballCharge`, `fireballPop`, `fireballSplash` — all at low volume so three blobs don't dominate. Reverted `spread` from 30 → 18 to keep eruptions inside the lava-pit gaps.
- **Phase 22 (Parallax + 3× length for ALL worlds)** — Extended Phase 18-19 to the rest of the game. `PARALLAX_PACKS` in `assets.js` is now an object-of-objects: each entry has `{ frameW, frameH, layers[] }` so a pack can declare its own source dims. `drawParallax(ctx, pack, factors, cameraX)` was rewritten to auto-fit any pack — `scale = max(W/frameW, H/frameH)` ("cover" behavior) + bottom-anchor — so layers fill the canvas regardless of native size. New `loadedPack(name)` helper guards each theme branch. 4 new CC0/CC-BY packs were added under `assets/parallax/<world>/`: **volcano** (Mars-derived rocky landscape, 4 layers, 1280×1280), **iceage** (Admurin snowy mountains, CC-BY 4.0, 6 layers, 384×216), **desert** (2D Desert Platformer Pack, 5 layers, 2880×1800 — orange/pink sunset), **sky** (Background Clouds & Mountains, 8 layers, 270×170). Each level's `width` was bumped to **2880** with sections + content tripled to match: Volcano 9 lava-pit columns + 3 mean dinos, Ice Age 2 staircase climbs + middle ground sprint with 3 pterodactyls + 3 mean dinos, Desert continuous ground with 9 floating sand platforms + 6 pterodactyls + 3 mean dinos, Sky 23 cloud platforms with 6 pterodactyls (spacing tuned so flutter-jumps stay reachable). Level 1's parallax factors slowed one more notch (`[0, 0.002, 0.004, 0.003, 0.005, 0.009, 0.014, 0.020]`) per user request. The Phase 19 grass-only branch is now mirrored as castle/snow/sand/cloud branches in `drawBackground`, each falling back to the original Kenney decor if its parallax pack fails to load.
- **Phase 23 (🎯 Game Feel Foundation)** — The "big three" of every 10/10 platformer + two more. Added coyote time (6 frames of grace after walking off a ledge — `Player.coyoteFrames`), jump buffering (6-frame memory of an early jump press so the next valid landing auto-jumps — `Player.jumpBufferFrames`), variable jump height (release Space mid-jump and `vy *= 0.5` — tap = small hop, hold = big jump), apex hang (in `Physics.movePlayerWithCollisions`, gravity is halved when `|vy| < 1.5` and `!onGround` for that signature Mario hang at the peak), and corner correction (in head-bonk collision resolution, an 8-px ledge nudge sideways instead of bonking — no more "I cleared it, why did I stop?!"). One-way platforms also landed here: `Physics._isPlatformSolid()` reads `platform.oneWay` and only treats it as solid for the player when falling AND the player's previous bottom was at/above the platform top. Touched: `js/player.js`, `js/physics.js`.
- **Phase 24 (💥 Stomp + Hit Impact)** — Wired up the stomp detection that `Player.stompBounce()` was waiting for. `game.js` enemy-collision loop now branches on `isStomp = e.stompable && player.vy > 1 && playerBottom <= enemyMidY + 8`. Stomps trigger `defeatEnemy()` (sets `e.defeated = true`, scores `50 × comboMult`, spawns a burst + popup, shakes the screen 4f/8px, hitstops for 4 frames, plays `stomp` + `enemyDefeat` SFX). Damage now goes through `tryDamagePlayer(fromX)` which calls `Player.hit()`, `Player.applyKnockback(fromX)`, shakes 14f/6px, hitstops 6 frames, and resets the combo. New `gameState.hitstopFrames` — when > 0, `update()` returns early so the world freezes. Defeated enemies (except King Rex) shrink + fall via the new defeated branch in `Enemies.update`. Touched: `js/game.js`, `js/player.js` (new `applyKnockback`, knockback state machine in input handling), `js/enemies.js` (defeated branch).
- **Phase 25 (🧱 Level Design Toolkit)** — Levels now ship with five new content arrays alongside `platforms`/`eggs`/`enemies`/`goal`. Added: `movingPlatforms[]` (path-following, player rides via `Player.ridingPlatform` inheriting `mp.dx/dy`), `springs[]` (touching with `vy >= 0` launches the raptor at `vy = -20` and refills jumps), `checkpoints[]` (touch flips `c.hit = true` and updates `activeCheckpoint` so `respawnPlayer()` spawns there instead of `playerStart`), `spikes[]` (instant damage via `tryDamagePlayer`), and one-way `platforms[]` (`oneWay: true`). All five levels were updated to include thoughtful examples (springs in Jungle/Volcano/Ice Age, checkpoints in every level, spikes in Volcano/Desert, moving platforms in Jungle/Volcano/Desert, one-way ledges in Ice Age). Touched: `js/levels.js` (schema), `js/physics.js` (one-way logic), `js/game.js` (`updateMovingPlatforms`, all five collision loops + drawing).
- **Phase 26 (✨ Visual Juice)** — Generic particle system in `game.js` (`particles[]` + `spawnDust`/`spawnSparkle`/`spawnBurst` helpers, `updateParticles` + `drawParticles`). Landing dust spawned via `Player.onLand` callback (intensity scales with fall velocity). Run-dust trail every 6 frames while moving on the ground. Collect sparkles + floating "+10" popups on every egg pickup (`UI.popup(text, x, y, color)` + `UI.popups[]` world-space drift-up text manager). Hit explosions on stomps and damage. On `Player` itself: `squashTimer` (landing scales sprite to 1.15×/0.85×), `stretchTimer` (takeoff 0.9×/1.1×), `afterimages[]` (4 fading ghost copies during dash), velocity-driven sprite tilt up to ±8°, shield bubble draw. Touched: `js/player.js`, `js/game.js`, `js/ui.js`.
- **Phase 27 (🎁 Power-Ups + Combo Meter)** — `gameState.combo / .comboMult / .comboTimer`. Builds with every collect AND stomp. Multiplier tiers: 3 → x2, 6 → x3, 10 → x5. Resets on damage/respawn/3s idle. HUD shows under the score panel via `UI.drawCombo()` with color-coded tiers + ticking timer bar. Three power-ups land via `level.powerUps[]`: **Fire breath 🔥** (10 sec; press X to spit a player-fireball that defeats stompable enemies on hit), **Shield 🛡️** (absorbs 1 hit, stackable to 2, drawn as a bubble around the raptor), **Speed feather 🪶** (8 sec of 1.5× run speed). Active status shown in the bottom-left HUD strip (`UI.drawPowerUpStatus`). Touched: `js/game.js`, `js/ui.js`, `js/player.js` (power-up state on Player), `js/levels.js` (placed one power-up per level).
- **Phase 28 (👑 KING REX Boss)** — Final boss at the end of Level 5 (Sky). `Enemies.kingRex` factory + `_updateKingRex` state machine: 3 HP, 3 escalating phases. **Phase 3** (3 HP) — paces slowly, every 2s slams the ground spawning two `shockwaves` that crawl outward; jump to dodge. **Phase 2** (2 HP) — faster pacing, 60% chance to charge across the arena (`charging` flag, `vx * 8` per frame for 60f); 40% slam. **Phase 1** (1 HP) — fast charging + 2-fireball volley (`bossFireballs`, gravity-arced projectiles). Stomp detection routes to a separate code path that decrements HP, gives 60f invincibility, +500 score, hitstop 8f, screen shake 18f/8px. Boss-HP-zero awards +1000, triggers screen shake 40f/10px, plays `bossDefeat`, sets scene to `levelComplete`. Level 5's `enemies[]` got the boss; goal flag is gated by `levelEnemies.some(e => e.type==='kingRex' && !e.defeated)` so you literally cannot leave the level alive without beating the boss. King Rex is drawn at 144×144 (1.5× the rex sprite) with a 👑 crown emoji and an HP bar floating above. Touched: `js/enemies.js` (new type), `js/levels.js` (boss in L5), `js/game.js` (collision branches, boss-fireball + shockwave damage).
- **Phase 29 (🎵 Music + Meta Polish)** — Per-level procedural music: `Sound.startMusic(kind)` arms a 16th-note bar pattern in `PATTERNS` on the Web Audio clock with a 250ms lookahead loop, looping forever. Five worlds = five themes: jungle bouncy mallets + bassline, volcano minor march, ice age twinkles, desert lazy minor pent, sky airy ascending arpeggio. Jump SFX now jitters its base pitch ±8% so it doesn't sound robotic. Footstep tick on every harder landing. `localStorage.benji_high_score_v1` persists best score across reloads; displayed on title + game-over + win screens. New `gameState.scene = 'paused'` toggled by Esc with `UI.drawPause()` overlay listing Resume/Mute/Restart/Quit (`Esc`/`M`/`R`/`Q`). New `UI.drawLevelIntro(level, frame)` fade-in/hold/fade-out title card overlays the first 110 frames of every level. Master gain (`Sound.masterGain`) supports smooth mute toggle (`M`) without popping; mute status shown bottom-right in HUD. Touched: `js/sound.js` (music engine + new SFX recipes + master gain), `js/game.js` (hotkeys, intro frame, high-score), `js/ui.js` (combo/power-up/mute/intro/pause overlays), `index.html` (control hint row), `style.css` (`.hint2`).
