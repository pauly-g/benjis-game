// levels.js — The 5 worlds! 🌴🌋❄️🏜️☁️
//
// Each level is a JS object that describes everything in it:
//   • name          — what shows on the screen
//   • music         — which procedural music loop to play (sound.js)
//   • bgColor       — solid color used as a sky fallback if no gradient is set
//   • skyTop/skyBottom — top + bottom colors of the sky gradient
//   • theme         — Kenney tileset for platforms: grass | castle | snow | sand | cloud
//   • playerStart   — where the raptor begins
//   • platforms     — solid rectangles. Optional flags:
//                       oneWay: true        → jump through from below, land from above
//   • movingPlatforms — platforms that travel along a path. Each:
//                       { x,y,w,h, path: [{x,y}, {x,y}, ...], speed }
//                       Merged into the level's platforms at load time and ticked
//                       by game.js's updateMovingPlatforms().
//   • springs       — bouncepads! {x,y,w,h}; touching launches the raptor (-20 vy)
//   • checkpoints   — mid-level respawn flags. {x,y,w,h}
//   • spikes        — instant-damage tiles. {x,y,w,h}
//   • eggs          — dinosaur eggs (collect for +10 × combo points each)
//   • powerUps      — special pickups: {x,y, kind: 'fire'|'shield'|'speed'}
//   • enemies       — bad guys: meanDino, pterodactyl, lavaBlob, kingRex
//   • goal          — the flag at the end of the level
//
// Canvas size: 960 × 540. Levels may be WIDER than the canvas — set `width`.

const LEVELS = [
  // ---------- LEVEL 1 — THE JUNGLE 🌴 ----------
  {
    name: 'Level 1 — The Jungle 🌴',
    music: 'jungle',
    bgColor: '#a8e063',
    skyTop: '#a8e063',
    skyBottom: '#d4f0a8',
    theme: 'grass',
    width: 2880,
    playerStart: { x: 60, y: 440 },
    platforms: [
      { x: 0, y: 500, w: 2880, h: 40, color: '#56ab2f' },
      // Section 1
      { x: 200,  y: 420, w: 100, h: 16, color: '#7a4f2a' },
      { x: 380,  y: 360, w: 100, h: 16, color: '#7a4f2a' },
      { x: 560,  y: 410, w: 100, h: 16, color: '#7a4f2a' },
      { x: 720,  y: 340, w: 100, h: 16, color: '#7a4f2a' },
      // Section 2 — staircase climb
      { x: 1020, y: 410, w: 100, h: 16, color: '#7a4f2a' },
      { x: 1180, y: 350, w: 100, h: 16, color: '#7a4f2a' },
      { x: 1340, y: 290, w: 100, h: 16, color: '#7a4f2a' },
      { x: 1520, y: 360, w: 100, h: 16, color: '#7a4f2a' },
      { x: 1700, y: 410, w: 100, h: 16, color: '#7a4f2a' },
      // Section 3
      { x: 1980, y: 360, w: 100, h: 16, color: '#7a4f2a' },
      { x: 2160, y: 410, w: 100, h: 16, color: '#7a4f2a' },
      { x: 2340, y: 340, w: 100, h: 16, color: '#7a4f2a' },
      { x: 2520, y: 400, w: 100, h: 16, color: '#7a4f2a' },
      { x: 2700, y: 350, w: 100, h: 16, color: '#7a4f2a' },
    ],
    movingPlatforms: [
      {
        x: 1840, y: 320, w: 90, h: 16, color: '#7a4f2a',
        path: [{ x: 1840, y: 320 }, { x: 1840, y: 220 }],
        speed: 1.2,
      },
    ],
    springs: [
      { x: 870, y: 484, w: 32, h: 16 },
    ],
    checkpoints: [
      { x: 960,  y: 460, w: 20, h: 40 },
      { x: 1920, y: 460, w: 20, h: 40 },
    ],
    spikes: [],
    eggs: [
      { x: 240,  y: 396 }, { x: 420,  y: 336 }, { x: 600,  y: 386 },
      { x: 760,  y: 316 }, { x: 870,  y: 476 },
      { x: 1060, y: 386 }, { x: 1220, y: 326 }, { x: 1380, y: 266 },
      { x: 1560, y: 336 }, { x: 1740, y: 386 },
      { x: 2020, y: 336 }, { x: 2200, y: 386 }, { x: 2380, y: 316 },
      { x: 2560, y: 376 }, { x: 2740, y: 326 },
    ],
    powerUps: [
      { x: 1380, y: 230, kind: 'speed' },
    ],
    enemies: [
      { type: 'meanDino', x: 350,  y: 464, minX: 320,  maxX: 600  },
      { type: 'meanDino', x: 1280, y: 464, minX: 1100, maxX: 1500 },
      { type: 'meanDino', x: 2200, y: 464, minX: 2050, maxX: 2400 },
    ],
    goal: { x: 2830, y: 440, w: 32, h: 60 },
  },

  // ---------- LEVEL 2 — THE VOLCANO 🌋 ----------
  {
    name: 'Level 2 — The Volcano 🌋',
    music: 'volcano',
    bgColor: '#ff8c42',
    skyTop: '#5d2a0c',
    skyBottom: '#ff8c42',
    theme: 'castle',
    width: 2880,
    playerStart: { x: 40, y: 440 },
    platforms: [
      // Section 1
      { x: 0,    y: 500, w: 220, h: 40, color: '#5d2a0c' },
      { x: 320,  y: 500, w: 180, h: 40, color: '#5d2a0c' },
      { x: 600,  y: 500, w: 180, h: 40, color: '#5d2a0c' },
      { x: 880,  y: 500, w: 80,  h: 40, color: '#5d2a0c' },
      { x: 240,  y: 420, w: 80,  h: 16, color: '#5d2a0c' },
      { x: 520,  y: 380, w: 80,  h: 16, color: '#5d2a0c' },
      { x: 780,  y: 360, w: 80,  h: 16, color: '#5d2a0c' },
      // Section 2
      { x: 960,  y: 500, w: 220, h: 40, color: '#5d2a0c' },
      { x: 1280, y: 500, w: 180, h: 40, color: '#5d2a0c' },
      { x: 1560, y: 500, w: 180, h: 40, color: '#5d2a0c' },
      { x: 1840, y: 500, w: 80,  h: 40, color: '#5d2a0c' },
      { x: 1200, y: 420, w: 80,  h: 16, color: '#5d2a0c' },
      { x: 1480, y: 380, w: 80,  h: 16, color: '#5d2a0c' },
      { x: 1740, y: 360, w: 80,  h: 16, color: '#5d2a0c' },
      // Section 3
      { x: 1920, y: 500, w: 220, h: 40, color: '#5d2a0c' },
      { x: 2240, y: 500, w: 180, h: 40, color: '#5d2a0c' },
      { x: 2520, y: 500, w: 180, h: 40, color: '#5d2a0c' },
      { x: 2800, y: 500, w: 80,  h: 40, color: '#5d2a0c' },
      { x: 2160, y: 420, w: 80,  h: 16, color: '#5d2a0c' },
      { x: 2440, y: 380, w: 80,  h: 16, color: '#5d2a0c' },
      { x: 2700, y: 360, w: 80,  h: 16, color: '#5d2a0c' },
    ],
    movingPlatforms: [
      {
        x: 420, y: 450, w: 70, h: 16, color: '#5d2a0c',
        path: [{ x: 230, y: 450 }, { x: 510, y: 450 }],
        speed: 1.3,
      },
      {
        x: 2080, y: 440, w: 70, h: 16, color: '#5d2a0c',
        path: [{ x: 1940, y: 440 }, { x: 2230, y: 440 }],
        speed: 1.5,
      },
    ],
    springs: [
      { x: 130, y: 484, w: 32, h: 16 },
      { x: 1080, y: 484, w: 32, h: 16 },
    ],
    checkpoints: [
      { x: 1000, y: 460, w: 20, h: 40 },
      { x: 1960, y: 460, w: 20, h: 40 },
    ],
    spikes: [],
    eggs: [
      { x: 150,  y: 476 }, { x: 270,  y: 396 }, { x: 400,  y: 476 }, { x: 545,  y: 356 }, { x: 800,  y: 336 },
      { x: 1110, y: 476 }, { x: 1230, y: 396 }, { x: 1360, y: 476 }, { x: 1505, y: 356 }, { x: 1760, y: 336 },
      { x: 2070, y: 476 }, { x: 2190, y: 396 }, { x: 2320, y: 476 }, { x: 2465, y: 356 }, { x: 2720, y: 336 },
    ],
    powerUps: [
      { x: 560, y: 460, kind: 'fire' },
    ],
    enemies: [
      // 🌋 Volcano level — Benji wanted NOTHING to hurt you here.
      // All fireballs and mean dinos removed. Just chill jumps + eggs.
    ],
    goal: { x: 2830, y: 440, w: 32, h: 60 },
  },

  // ---------- LEVEL 3 — THE ICE AGE ❄️ ----------
  {
    name: 'Level 3 — The Ice Age ❄️',
    music: 'iceage',
    bgColor: '#a0d8ef',
    skyTop: '#cfe9f5',
    skyBottom: '#a0d8ef',
    theme: 'snow',
    width: 2880,
    playerStart: { x: 40, y: 440 },
    platforms: [
      // Section 1 — wider platforms = easier climb
      { x: 0,    y: 500, w: 220, h: 40, color: '#dfecf7' },
      { x: 270,  y: 440, w: 120, h: 16, color: '#dfecf7' },
      { x: 410,  y: 380, w: 120, h: 16, color: '#dfecf7' },
      { x: 550,  y: 320, w: 120, h: 16, color: '#dfecf7' },
      { x: 690,  y: 260, w: 120, h: 16, color: '#dfecf7' },
      { x: 820,  y: 200, w: 160, h: 16, color: '#dfecf7' },
      // One-way ledges for the climb
      { x: 200,  y: 330, w: 80, h: 12, color: '#dfecf7', oneWay: true },
      { x: 360,  y: 260, w: 80, h: 12, color: '#dfecf7', oneWay: true },
      // Section 2 — wider stepping stones
      { x: 960,  y: 240, w: 140, h: 16, color: '#dfecf7' },
      { x: 1100, y: 300, w: 140, h: 16, color: '#dfecf7' },
      { x: 1240, y: 360, w: 140, h: 16, color: '#dfecf7' },
      { x: 1380, y: 420, w: 140, h: 16, color: '#dfecf7' },
      { x: 1520, y: 500, w: 260, h: 40, color: '#dfecf7' }, // bridged the gap
      { x: 1780, y: 500, w: 140, h: 40, color: '#dfecf7' },
      // Section 3 — wider platforms
      { x: 1960, y: 500, w: 220, h: 40, color: '#dfecf7' },
      { x: 2230, y: 440, w: 120, h: 16, color: '#dfecf7' },
      { x: 2370, y: 380, w: 120, h: 16, color: '#dfecf7' },
      { x: 2510, y: 320, w: 120, h: 16, color: '#dfecf7' },
      { x: 2650, y: 260, w: 120, h: 16, color: '#dfecf7' },
      { x: 2770, y: 200, w: 120, h: 16, color: '#dfecf7' },
    ],
    movingPlatforms: [],
    springs: [
      { x: 100,  y: 484, w: 32, h: 16 },
      { x: 1980, y: 484, w: 32, h: 16 },
    ],
    checkpoints: [
      { x: 980,  y: 200, w: 20, h: 40 },
      { x: 1980, y: 460, w: 20, h: 40 },
    ],
    spikes: [],
    eggs: [
      { x: 80,   y: 476 }, { x: 305,  y: 416 }, { x: 445,  y: 356 }, { x: 585,  y: 296 }, { x: 725, y: 236 }, { x: 870, y: 176 },
      { x: 990,  y: 216 }, { x: 1130, y: 276 }, { x: 1270, y: 336 }, { x: 1410, y: 396 }, { x: 1600, y: 476 }, { x: 1830, y: 476 },
      { x: 2000, y: 476 }, { x: 2265, y: 416 }, { x: 2405, y: 356 }, { x: 2545, y: 296 }, { x: 2685, y: 236 }, { x: 2800, y: 176 },
    ],
    powerUps: [
      { x: 220, y: 290, kind: 'shield' },
    ],
    enemies: [
      { type: 'pterodactyl', x: 300,  y: 200, minX: 280,  maxX: 700,  speed: 1.2 },
      { type: 'pterodactyl', x: 1200, y: 240, minX: 1000, maxX: 1700, speed: 1.2, amplitude: 40 },
      { type: 'meanDino',    x: 1600, y: 456, minX: 1540, maxX: 1700, speed: 0.8 },
      { type: 'pterodactyl', x: 2300, y: 180, minX: 2100, maxX: 2700, speed: 1.2 },
      { type: 'meanDino',    x: 2050, y: 456, minX: 1980, maxX: 2160, speed: 0.8 },
    ],
    goal: { x: 2830, y: 140, w: 32, h: 60 },
  },

  // ---------- LEVEL 4 — THE DESERT 🏜️ ----------
  {
    name: 'Level 4 — The Desert 🏜️',
    music: 'desert',
    bgColor: '#f6d186',
    skyTop: '#fde6a8',
    skyBottom: '#f6b06a',
    theme: 'sand',
    width: 2880,
    playerStart: { x: 40, y: 440 },
    platforms: [
      { x: 0, y: 500, w: 2880, h: 40, color: '#cf9a4d' },
      // Section 1
      { x: 140,  y: 420, w: 80, h: 16, color: '#a87836' },
      { x: 300,  y: 370, w: 80, h: 16, color: '#a87836' },
      { x: 460,  y: 320, w: 80, h: 16, color: '#a87836' },
      { x: 620,  y: 370, w: 80, h: 16, color: '#a87836' },
      { x: 780,  y: 420, w: 80, h: 16, color: '#a87836' },
      // Section 2
      { x: 1100, y: 420, w: 80, h: 16, color: '#a87836' },
      { x: 1260, y: 360, w: 80, h: 16, color: '#a87836' },
      { x: 1420, y: 300, w: 80, h: 16, color: '#a87836' },
      { x: 1580, y: 250, w: 80, h: 16, color: '#a87836' },
      { x: 1740, y: 340, w: 80, h: 16, color: '#a87836' },
      // Section 3
      { x: 2060, y: 420, w: 80, h: 16, color: '#a87836' },
      { x: 2220, y: 370, w: 80, h: 16, color: '#a87836' },
      { x: 2380, y: 320, w: 80, h: 16, color: '#a87836' },
      { x: 2540, y: 370, w: 80, h: 16, color: '#a87836' },
      { x: 2700, y: 420, w: 80, h: 16, color: '#a87836' },
    ],
    movingPlatforms: [
      {
        x: 440, y: 240, w: 80, h: 16, color: '#a87836',
        path: [{ x: 300, y: 240 }, { x: 600, y: 240 }],
        speed: 1.5,
      },
      {
        x: 1600, y: 180, w: 80, h: 16, color: '#a87836',
        path: [{ x: 1400, y: 180 }, { x: 1800, y: 180 }],
        speed: 2.0,
      },
    ],
    springs: [],
    checkpoints: [
      { x: 1080, y: 460, w: 20, h: 40 },
      { x: 2040, y: 460, w: 20, h: 40 },
    ],
    spikes: [],
    eggs: [
      { x: 165,  y: 396 }, { x: 325,  y: 346 }, { x: 485,  y: 296 }, { x: 645,  y: 346 }, { x: 805,  y: 396 }, { x: 50,   y: 476 },
      { x: 1125, y: 396 }, { x: 1285, y: 336 }, { x: 1445, y: 276 }, { x: 1605, y: 226 }, { x: 1765, y: 316 },
      { x: 2085, y: 396 }, { x: 2245, y: 346 }, { x: 2405, y: 296 }, { x: 2565, y: 346 }, { x: 2725, y: 396 },
    ],
    powerUps: [
      { x: 1610, y: 150, kind: 'fire' },
    ],
    enemies: [
      { type: 'pterodactyl', x: 100,  y: 240, minX: 0,    maxX: 480,  speed: 2.5, amplitude: 50 },
      { type: 'pterodactyl', x: 600,  y: 180, minX: 480,  maxX: 960,  speed: 2,   amplitude: 60 },
      { type: 'meanDino',    x: 200,  y: 464, minX: 100,  maxX: 800,  speed: 1.5 },
      { type: 'pterodactyl', x: 1200, y: 240, minX: 960,  maxX: 1440, speed: 2.5, amplitude: 50 },
      { type: 'pterodactyl', x: 1600, y: 180, minX: 1440, maxX: 1920, speed: 2,   amplitude: 60 },
      { type: 'meanDino',    x: 1300, y: 464, minX: 1100, maxX: 1700, speed: 1.5 },
      { type: 'pterodactyl', x: 2100, y: 240, minX: 1920, maxX: 2400, speed: 2.5, amplitude: 50 },
      { type: 'pterodactyl', x: 2600, y: 180, minX: 2400, maxX: 2860, speed: 2,   amplitude: 60 },
      { type: 'meanDino',    x: 2300, y: 464, minX: 2100, maxX: 2700, speed: 1.5 },
    ],
    goal: { x: 2830, y: 440, w: 32, h: 60 },
  },

  // ---------- LEVEL 5 — THE SKY ☁️ (BOSS at the end!) ----------
  {
    name: 'Level 5 — The Sky ☁️',
    music: 'sky',
    bgColor: '#bde0fe',
    skyTop: '#7dc7fa',
    skyBottom: '#e0f1ff',
    theme: 'cloud',
    width: 2880,
    playerStart: { x: 30, y: 440 },
    platforms: [
      // Section 1
      { x: 0,    y: 500, w: 120, h: 16, color: '#ffffff' },
      { x: 180,  y: 460, w: 80,  h: 16, color: '#ffffff' },
      { x: 320,  y: 400, w: 80,  h: 16, color: '#ffffff' },
      { x: 460,  y: 340, w: 80,  h: 16, color: '#ffffff' },
      { x: 320,  y: 260, w: 80,  h: 16, color: '#ffffff' },
      { x: 460,  y: 180, w: 80,  h: 16, color: '#ffffff' },
      { x: 620,  y: 220, w: 80,  h: 16, color: '#ffffff' },
      { x: 760,  y: 280, w: 80,  h: 16, color: '#ffffff' },
      { x: 880,  y: 340, w: 80,  h: 16, color: '#ffffff' },
      // Section 2 — wavy traverse
      { x: 1020, y: 400, w: 80,  h: 16, color: '#ffffff' },
      { x: 1160, y: 460, w: 80,  h: 16, color: '#ffffff' },
      { x: 1300, y: 400, w: 80,  h: 16, color: '#ffffff' },
      { x: 1440, y: 340, w: 80,  h: 16, color: '#ffffff' },
      { x: 1580, y: 280, w: 80,  h: 16, color: '#ffffff' },
      { x: 1720, y: 220, w: 80,  h: 16, color: '#ffffff' },
      { x: 1860, y: 280, w: 80,  h: 16, color: '#ffffff' },
      // Section 3 — descent then climb to the boss arena
      { x: 2000, y: 340, w: 80,  h: 16, color: '#ffffff' },
      { x: 2140, y: 400, w: 80,  h: 16, color: '#ffffff' },
      { x: 2280, y: 460, w: 80,  h: 16, color: '#ffffff' },
      // BOSS ARENA — a wide stable cloud at the end of the level
      { x: 2400, y: 320, w: 480, h: 18, color: '#ffffff' },
    ],
    movingPlatforms: [],
    springs: [],
    checkpoints: [
      { x: 980,  y: 460, w: 20, h: 40 },
      { x: 1980, y: 460, w: 20, h: 40 },
      { x: 2410, y: 280, w: 20, h: 40 },
    ],
    spikes: [],
    eggs: [
      { x: 205,  y: 424 }, { x: 345,  y: 364 }, { x: 485,  y: 304 }, { x: 345, y: 224 }, { x: 485, y: 144 }, { x: 645, y: 184 }, { x: 785, y: 244 },
      { x: 1045, y: 364 }, { x: 1185, y: 424 }, { x: 1325, y: 364 }, { x: 1465, y: 304 }, { x: 1605, y: 244 }, { x: 1745, y: 184 }, { x: 1885, y: 244 },
      { x: 2025, y: 304 }, { x: 2165, y: 364 }, { x: 2305, y: 424 },
    ],
    powerUps: [
      { x: 2320, y: 420, kind: 'shield' },
    ],
    enemies: [
      { type: 'pterodactyl', x: 200,  y: 320, minX: 100,  maxX: 600,  speed: 2.5, amplitude: 40 },
      { type: 'pterodactyl', x: 600,  y: 130, minX: 400,  maxX: 900,  speed: 2,   amplitude: 30 },
      { type: 'pterodactyl', x: 1200, y: 300, minX: 1000, maxX: 1700, speed: 2.5, amplitude: 40 },
      { type: 'pterodactyl', x: 1600, y: 150, minX: 1300, maxX: 1900, speed: 2,   amplitude: 30 },
      { type: 'pterodactyl', x: 2100, y: 280, minX: 1900, maxX: 2300, speed: 2.5, amplitude: 40 },
      // 👑 KING REX — the FINAL BOSS at the end of the level!
      { type: 'kingRex', x: 2580, y: 224, minX: 2410, maxX: 2860 },
    ],
    // Goal flag sits at the far edge of the boss arena; game.js gates winning
    // on the boss being defeated, not just touching the flag.
    goal: { x: 2830, y: 260, w: 32, h: 60 },
  },
];
