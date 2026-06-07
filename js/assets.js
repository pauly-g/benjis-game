// assets.js — Loads pictures (sprites) before the game starts 🖼️
//
// We have THREE big sprite sheets, all the same layout: 1254 × 1254 pixels,
// arranged as 8 columns × 7 rows of frames.
//
//   • raptor.png  — the velociraptor (the player)
//   • rex.png     — the mean T-Rex enemy
//   • pterra.png  — the pterodactyl enemy
//
// We ALSO have a small egg sprite sheet:
//
//   • eggs.png    — collectible egg (4 frames in a row, 627 × 627 each)
//
// A sprite sheet is a big picture made of many small pictures in a grid.
// We use parts of it to animate each dinosaur.

const SHEET_LAYOUT = { cols: 8, rows: 7, sheetW: 1254, sheetH: 1254 };
// The rex sheet (rex.png) is a CLEAN re-grid produced by scripts/regrid_rex.py
// from the master source rex3.png. Each frame is centered & bottom-aligned in
// a uniform 180×180 cell, so the rex stays at the same screen position as the
// animation cycles. Master source has irregular cells; never use rex3.png
// directly in-game.
const REX_SHEET_LAYOUT = { cols: 8, rows: 7, sheetW: 1440, sheetH: 1260 };
const EGG_SHEET    = { cols: 4, rows: 1, sheetW: 2508, sheetH: 627, frameW: 627, frameH: 627 };
// Fireball sheet (fireball.png) — 6 frames in a row, each 180×360, transparent BG.
// The fireball sits at the BOTTOM of its cell with flames rising up — when we
// draw it we bottom-align so the flames extend above the enemy hitbox.
const FIREBALL_SHEET = { cols: 6, rows: 1, sheetW: 1080, sheetH: 360, frameW: 180, frameH: 360 };

// Kenney CC0 platformer tiles (one set per world theme) + lava decoration
const TILE_NAMES = [
  'grass', 'grassMid', 'grassLeft', 'grassRight',
  'grassHalf', 'grassHalfMid', 'grassHalfLeft', 'grassHalfRight',
  'sand', 'sandMid', 'sandLeft', 'sandRight',
  'sandHalf', 'sandHalfMid', 'sandHalfLeft', 'sandHalfRight',
  'snow', 'snowMid', 'snowLeft', 'snowRight',
  'snowHalf', 'snowHalfMid', 'snowHalfLeft', 'snowHalfRight',
  'castle', 'castleMid', 'castleLeft', 'castleRight',
  'castleHalf', 'castleHalfMid', 'castleHalfLeft', 'castleHalfRight',
  'liquidLavaTop', 'liquidLavaTop_mid',
];

// Kenney CC0 background scenery (trees, clouds, mountains, sun, pyramid)
const DECOR_NAMES = [
  'tree04', 'tree08', 'tree16', 'tree21', 'tree25',
  'cloud1', 'cloud2', 'cloud3', 'cloud4', 'cloud7',
  'mountain1', 'mountain2', 'mountain3', 'pointy_mountains',
  'sun', 'moon_full', 'piramid',
];

// Parallax background layer packs. Each pack is a self-contained "set" of
// layered PNGs designed for one world theme. `frameW` / `frameH` are the
// source artwork dimensions (used by drawParallax in game.js to pick the
// right scale + anchor). `layers` is ordered back → front.
const PARALLAX_PACKS = {
  // Jungle — Brullov (CC0). Bright daytime forest.
  jungle: {
    frameW: 1280, frameH: 360,
    layers: [
      'forest_background_sky',         // teal sky gradient (deepest)
      'forest_background_sun',         // yellow sun
      'forest_background_clouds',      // drifting white clouds
      'forest_background_mountains_3', // palest distant peaks
      'forest_background_mountains_2', // mid-green mountains
      'forest_background_mountains_1', // dark-green near mountains
      'forest_background_trees',       // pine trees
      'forest_background_rocks',       // foreground rocks (closest)
    ],
  },
  // Volcano — Mars-derived rocky landscape (CC0). Red rocky terrain → reads
  // as fiery/volcanic when paired with the level's lava sea + dark→orange sky.
  volcano: {
    frameW: 1280, frameH: 1280,
    layers: [
      'rocky-far-mountains',  // deepest
      'rocky-nowater-far',
      'rocky-nowater-mid',
      'rocky-nowater-close',  // foreground
    ],
  },
  // Ice Age — Admurin Snowy Mountains (CC-BY 4.0, credit Admurin).
  // Atmospheric snowy peaks + pine trees with snow.
  iceage: {
    frameW: 384, frameH: 216,
    layers: ['0', '1', '2', '3', '4', '5'],  // 0 = back, 5 = front
  },
  // Desert — 2D Desert Platformer Pack (CC0). Orange/pink sunset desert
  // with a big yellow sun and distant city/mountain silhouettes.
  desert: {
    frameW: 2880, frameH: 1800,
    layers: ['background1', 'background2', 'background3', 'background4', 'background5'],
  },
  // Sky — Background Clouds & Mountains (CC0). Sky gradients + drifting
  // clouds + back mountains layered for the cloud level.
  sky: {
    frameW: 270, frameH: 170,
    layers: [
      'Background01',
      'Background02',
      'BackgroundMountain_01',
      'BackgroundMuntain02',   // (sic — typo in source file name)
      'Cloud01',
      'Cloud02',
      'Cloud03',
      'Clouds04',
    ],
  },
};

const Assets = {
  raptor: null,
  rex: null,
  pterra: null,
  eggs: null,
  fireball: null,
  tiles: {},   // Kenney platform tiles (name → Image)
  decor: {},   // Kenney background scenery (name → Image)
  parallax: {}, // theme key → ordered array of layer Images (back → front)
  ready: false,
  _loadingPromise: null,

  RAPTOR_SHEET: SHEET_LAYOUT,
  REX_SHEET: REX_SHEET_LAYOUT,
  PTERRA_SHEET: SHEET_LAYOUT,
  EGG_SHEET,
  FIREBALL_SHEET,

  load() {
    if (this._loadingPromise) return this._loadingPromise;

    const loadOne = (src) =>
      new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => {
          console.warn(`⚠️ Could not load ${src}`);
          resolve(null);
        };
        img.src = src;
      });

    const loadSheet = (src, key) =>
      loadOne(src).then((img) => {
        if (img) {
          Assets[key] = img;
          console.log(`✓ ${key} sprite sheet loaded:`, img.width, '×', img.height);
        }
      });

    const promises = [
      loadSheet('raptor.png?v=5', 'raptor'),
      loadSheet('rex.png?v=3', 'rex'),
      loadSheet('pterra.png?v=1', 'pterra'),
      loadSheet('eggs.png?v=1', 'eggs'),
      loadSheet('fireball.png?v=1', 'fireball'),
    ];

    for (const name of TILE_NAMES) {
      promises.push(
        loadOne(`assets/sprites/tiles/${name}.png`).then((img) => {
          if (img) Assets.tiles[name] = img;
        })
      );
    }

    for (const name of DECOR_NAMES) {
      promises.push(
        loadOne(`assets/sprites/decor/${name}.png`).then((img) => {
          if (img) Assets.decor[name] = img;
        })
      );
    }

    for (const [theme, pack] of Object.entries(PARALLAX_PACKS)) {
      Assets.parallax[theme] = {
        frameW: pack.frameW,
        frameH: pack.frameH,
        layers: new Array(pack.layers.length).fill(null),
      };
      pack.layers.forEach((name, i) => {
        promises.push(
          loadOne(`assets/parallax/${theme}/${name}.png`).then((img) => {
            if (img) Assets.parallax[theme].layers[i] = img;
          })
        );
      });
    }

    this._loadingPromise = Promise.all(promises).then(() => {
      Assets.ready = true;
      const parallaxCount = Object.values(Assets.parallax).reduce((n, pack) => n + pack.layers.filter(Boolean).length, 0);
      console.log(`✓ Kenney art loaded: ${Object.keys(Assets.tiles).length} tiles, ${Object.keys(Assets.decor).length} scenery pieces, ${parallaxCount} parallax layers`);
    });

    return this._loadingPromise;
  },
};

// Which frames of the sheet to use for each animation.
// Frame numbering: row * 8 + col   (so row 1 col 0 is frame 8)
//
// IMPORTANT: only use SIDE-FACING frames (dino pointing right).
// We mirror to face left in the draw code.
// Avoid the front-facing (rows 3) and back-facing (rows 4) frames — those
// would make the dino look like he's spinning around!
//
// Sprite sheet rows (same layout for raptor, rex, and pterra):
//   Row 0 (frames 0-7):   mixed — fronts + backs + side standing  (skip the fronts/backs)
//   Row 1 (frames 8-15):  side-facing RIGHT — main cycle  ← great for animation
//   Row 2 (frames 16-23): side-facing right (more run / walk)
//   Row 3 (frames 24-31): FRONT facing — don't use
//   Row 4 (frames 32-39): BACK facing — don't use
//   Row 5 (frames 40-47): side-facing standing/walking + airborne pose at 45
//   Row 6 (frames 48-55): side-facing right DASH (with motion lines!)
//
// Change these if a different frame looks better — just edit the numbers!
const PLAYER_ANIMATIONS = {
  idle:    { frames: [40],                              frameDuration: 12 },
  run:     { frames: [8, 9, 10, 11, 12, 13, 14, 15],    frameDuration: 4 },
  jump:    { frames: [45],                              frameDuration: 10 },
  fall:    { frames: [45],                              frameDuration: 10 },
  // Flutter (double-jump) — cycle a few side-view poses FAST for the leg-kick illusion!
  flutter: { frames: [42, 43, 44, 45],                  frameDuration: 4 },
  // Dash — row 6 has motion lines drawn into the sprite already
  dash:    { frames: [48, 49, 50, 51, 52, 53, 54, 55],  frameDuration: 3 },
};

// Mean T-Rex enemy — uses the angry-stomp row (row 6) of the regridded
// rex.png. Frames 48-53 (row 6 cols 0-5) form a clean 6-frame run cycle
// with motion dust. Cols 6-7 of row 6 are skipped because the artist drew
// one wide rex straddling those source cells, so they regrid as fragments.
const REX_ANIMATIONS = {
  walk: { frames: [48, 49, 50, 51, 52, 53], frameDuration: 6 },
};

// Pterodactyl enemy — uses the side-facing flying cycle on row 1
// (wings flap up and down — perfect for a flying baddy).
// Faster cycle (frameDuration 4) so the wings clearly read as flapping,
// and the pterodactyl's body bob in enemies.js is synced to this same cycle.
const PTERRA_ANIMATIONS = {
  fly: { frames: [8, 9, 10, 11, 12, 13, 14, 15], frameDuration: 4 },
};

// Lava Blob (fireball) — 6 frames, cycled at a relaxed pace so the flames
// breathe rather than strobe. Higher frameDuration = slower flicker.
const FIREBALL_ANIMATIONS = {
  burn: { frames: [0, 1, 2, 3, 4, 5], frameDuration: 12 },
};
