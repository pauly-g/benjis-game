// game.js — The main game loop. This is where it all comes together! 🦖
//
// Every frame we:
//   1. update() — read input, move things, check collisions, update state
//   2. draw()   — paint the background, world things, UI overlays
//   3. Input.endFrame()
//   4. requestAnimationFrame(loop)
//
// 10/10 platformer systems live here too:
//   • Stomp detection — landing on enemies = defeat
//   • Combo meter     — chained collects/stomps multiply score
//   • Power-ups       — fire breath, shield, speed feather
//   • Moving platforms / springs
//   • Hitstop         — freeze on impact for weighty hits
//   • Particles       — landing dust, run dust, collect sparkles, hit bursts
//   • Pause menu      — Esc to pause; M to mute; R restart; Q quit
//   • Level intro     — 1.8s card before each level
//   • localStorage    — high score persists across sessions
//   • Per-level music — starts on load, stops on level transition

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const HIGH_SCORE_KEY = 'benji_high_score_v1';

const gameState = {
  scene: 'title',
  level: 0,
  score: 0,
  lives: 3,
  eggTimer: 0,
  combo: 0,
  comboMult: 1,
  comboTimer: 0,
  hitstopFrames: 0,
  introFrame: 999,
  highScore: 0,
  player: null,
};

const EGG_HATCH_FRAMES = 300;
const COMBO_TIMER = 180;

// 🌍 ONE BIG WORLD — at startup we concatenate all 5 levels' content with
// per-world x offsets into a single mega-level. The 5 themes flow into each
// other left → right (Jungle → Volcano → Ice Age → Desert → Sky) and King
// Rex waits at the far right. The camera, parallax, music, and HUD all
// switch worlds based on the player's position.
const WORLD_WIDTH = 2880;

function buildMegaWorld() {
  const mega = {
    name: '🌍 Dinosaur Adventure',
    bgColor: '#a8e063',
    skyTop: '#a8e063',
    skyBottom: '#d4f0a8',
    theme: 'grass',           // first world's theme; drawBackground picks dynamically
    width: WORLD_WIDTH * LEVELS.length,
    music: LEVELS[0].music,
    playerStart: { ...LEVELS[0].playerStart },
    platforms: [],
    movingPlatforms: [],
    springs: [],
    eggs: [],
    powerUps: [],
    enemies: [],
    // The goal flag we keep as a visual "you made it" at the far right of the
    // Sky world. Winning is gated on King Rex being defeated.
    goal: { ...LEVELS[LEVELS.length - 1].goal, x: LEVELS[LEVELS.length - 1].goal.x + (LEVELS.length - 1) * WORLD_WIDTH },
  };
  for (let i = 0; i < LEVELS.length; i++) {
    const lv = LEVELS[i];
    const dx = i * WORLD_WIDTH;
    // Platforms carry their world's theme so drawPlatform tiles them with
    // grass/castle/snow/sand/cloud as appropriate.
    for (const p of lv.platforms) {
      mega.platforms.push({ ...p, x: p.x + dx, _theme: lv.theme });
    }
    for (const mp of (lv.movingPlatforms || [])) {
      mega.movingPlatforms.push({
        ...mp,
        x: mp.x + dx,
        path: mp.path.map(pt => ({ x: pt.x + dx, y: pt.y })),
        _theme: lv.theme,
      });
    }
    for (const s of (lv.springs || [])) mega.springs.push({ ...s, x: s.x + dx });
    for (const e of lv.eggs)            mega.eggs.push({ ...e, x: e.x + dx });
    for (const pu of (lv.powerUps || [])) mega.powerUps.push({ ...pu, x: pu.x + dx });
    for (const en of lv.enemies) {
      const shifted = { ...en, x: en.x + dx };
      if (en.minX !== undefined) shifted.minX = en.minX + dx;
      if (en.maxX !== undefined) shifted.maxX = en.maxX + dx;
      mega.enemies.push(shifted);
    }
  }
  return mega;
}
const MEGA_WORLD = buildMegaWorld();

// Pick which sub-world the camera is currently centered on. Used by
// `drawBackground` (theme + parallax pack) and the music switcher.
function worldIndexAt(cameraX) {
  const center = cameraX + 480;
  return Math.max(0, Math.min(LEVELS.length - 1, Math.floor(center / WORLD_WIDTH)));
}

let player = null;
let currentLevel = null;
let levelEnemies = [];
let levelEggs = [];
let levelMovingPlatforms = [];
let levelSprings = [];
let levelPowerUps = [];
let playerFireballs = [];
let particles = [];
let frameCount = 0;
let _lastMusicWorldIdx = -1;
const camera = { x: 0, y: 0 };

// ---- High score ----
function loadHighScore() {
  try {
    const v = parseInt(localStorage.getItem(HIGH_SCORE_KEY), 10);
    gameState.highScore = Number.isFinite(v) && v > 0 ? v : 0;
  } catch { gameState.highScore = 0; }
}
function saveHighScore() {
  try {
    if (gameState.score > gameState.highScore) {
      gameState.highScore = gameState.score;
      localStorage.setItem(HIGH_SCORE_KEY, String(gameState.highScore));
    }
  } catch {}
}
loadHighScore();

function updateCamera() {
  const levelWidth = currentLevel.width || 960;
  const maxScroll = Math.max(0, levelWidth - 960);
  const target = player.x + player.w / 2 - 480;
  camera.x = Math.max(0, Math.min(target, maxScroll));
}

function loadLevel(_unused) {
  // 🌍 Always loads the ONE BIG WORLD. The `index` arg is ignored; kept so
  // the rest of the code can call loadLevel() without caring.
  const data = MEGA_WORLD;
  currentLevel = data;
  // Reset music tracker so the world-changer in update() kicks off
  _lastMusicWorldIdx = -1;
  player = new Player(data.playerStart.x, data.playerStart.y);
  gameState.player = player;
  player.onLand = onPlayerLand;

  levelMovingPlatforms = (data.movingPlatforms || []).map(mp => ({
    x: mp.x, y: mp.y, w: mp.w, h: mp.h, color: mp.color,
    path: mp.path.map(p => ({ x: p.x, y: p.y })),
    speed: mp.speed || 1,
    moving: true,
    waypoint: 0,
    dx: 0, dy: 0,
  }));
  // Springs get a per-instance `triggered` flag so they fire ONCE per touch
  // (instead of every frame the player overlaps them — that was the
  //  infinite-bounce bug).
  levelSprings    = (data.springs    || []).map(s => ({ ...s, triggered: false }));
  levelPowerUps   = (data.powerUps   || []).map(p => ({ ...p, w: 28, h: 28, taken: false }));

  levelEggs = data.eggs.map(e => ({
    x: e.x, y: e.y, w: 24, h: 24,
    collected: false,
    wobbleFrame: 0,
    wobbleIdx: -1,
    wobbleCooldown: 60 + Math.floor(Math.random() * 240),
  }));
  levelEnemies = data.enemies.map(e => {
    if (e.type === 'meanDino')    return Enemies.meanDino(e);
    if (e.type === 'pterodactyl') return Enemies.pterodactyl(e);
    if (e.type === 'lavaBlob')    return Enemies.lavaBlob(e);
    if (e.type === 'kingRex')     return Enemies.kingRex(e);
  });

  gameState.eggTimer = 0;
  gameState.combo = 0;
  gameState.comboMult = 1;
  gameState.comboTimer = 0;
  gameState.hitstopFrames = 0;
  gameState.introFrame = 0;
  playerFireballs = [];
  particles = [];

  if (data.music) Sound.startMusic(data.music);
}

function respawnPlayer() {
  player.reset();
  // 🌍 In the one-big-world setup, "level start" would mean Jungle start, which
  // is BRUTAL once you've made it to the Sky. Instead respawn at the start of
  // whichever sub-world the player was most recently in.
  const wi = Math.max(0, _lastMusicWorldIdx);
  player.x = wi * WORLD_WIDTH + LEVELS[wi].playerStart.x;
  player.y = LEVELS[wi].playerStart.y;
  player.invincibleFrames = 60;
  gameState.combo = 0;
  gameState.comboMult = 1;
  gameState.comboTimer = 0;
}

function startGame() {
  gameState.level = 0;
  gameState.score = 0;
  gameState.lives = 3;
  loadLevel(0);
  gameState.scene = 'playing';
  Sound.ensureRunning();
}

function updateMovingPlatforms() {
  for (const mp of levelMovingPlatforms) {
    const target = mp.path[(mp.waypoint + 1) % mp.path.length];
    const dx = target.x - mp.x;
    const dy = target.y - mp.y;
    const dist = Math.hypot(dx, dy);
    if (dist < mp.speed) {
      mp.dx = target.x - mp.x;
      mp.dy = target.y - mp.y;
      mp.x = target.x;
      mp.y = target.y;
      mp.waypoint = (mp.waypoint + 1) % mp.path.length;
    } else {
      const ux = dx / dist;
      const uy = dy / dist;
      mp.dx = ux * mp.speed;
      mp.dy = uy * mp.speed;
      mp.x += mp.dx;
      mp.y += mp.dy;
    }
  }
}

function bumpCombo() {
  gameState.combo++;
  gameState.comboTimer = COMBO_TIMER;
  gameState.comboMult = gameState.combo >= 10 ? 5
                      : gameState.combo >= 6  ? 3
                      : gameState.combo >= 3  ? 2
                      : 1;
}
function resetCombo() {
  gameState.combo = 0;
  gameState.comboMult = 1;
  gameState.comboTimer = 0;
}

function onPlayerLand(prevVy) {
  const intensity = Math.min(1, Math.abs(prevVy) / 14);
  const n = 4 + Math.floor(intensity * 6);
  for (let i = 0; i < n; i++) spawnDust(player.x + player.w / 2, player.y + player.h, 1 + intensity * 0.5);
  if (intensity > 0.4) Sound.play('footstep');
}

function spawnDust(x, y, scale = 1) {
  particles.push({
    kind: 'dust',
    x: x + (Math.random() - 0.5) * 14,
    y, vx: (Math.random() - 0.5) * 1.4,
    vy: -0.4 - Math.random() * 0.5,
    g: 0.05,
    life: 20, maxLife: 20,
    size: (2 + Math.random() * 2) * scale,
    color: '210, 195, 160',
  });
}
function spawnSparkle(x, y, n = 8, color = '255, 230, 100') {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const s = 2 + Math.random() * 2;
    particles.push({
      kind: 'sparkle',
      x, y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s - 1,
      g: 0.18,
      life: 28, maxLife: 28,
      size: 2 + Math.random() * 2,
      color,
    });
  }
}
function spawnBurst(x, y, n = 14, color = '255, 90, 30') {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 1.5 + Math.random() * 3.5;
    particles.push({
      kind: 'burst',
      x, y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      g: 0.18,
      life: 22, maxLife: 22,
      size: 2 + Math.random() * 3,
      color,
    });
  }
}
function updateParticles() {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.vy += p.g;
    p.x += p.vx;
    p.y += p.vy;
    p.life--;
    if (p.life <= 0) particles.splice(i, 1);
  }
}
function drawParticles(ctx) {
  for (const p of particles) {
    const t = p.life / p.maxLife;
    const a = t * 0.95;
    ctx.fillStyle = `rgba(${p.color}, ${a.toFixed(3)})`;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
}

function update() {
  frameCount++;

  if (gameState.scene === 'title') {
    if (Input.pressedThisFrame['Enter']) startGame();
    if (Input.pressedThisFrame['KeyM']) Sound.toggleMute();
    return;
  }
  if (gameState.scene === 'paused') {
    if (Input.pressedThisFrame['Escape']) {
      gameState.scene = 'playing';
      Sound.play('pause');
    } else if (Input.pressedThisFrame['KeyM']) {
      Sound.toggleMute();
    } else if (Input.pressedThisFrame['KeyR']) {
      loadLevel(gameState.level);
      gameState.scene = 'playing';
    } else if (Input.pressedThisFrame['KeyQ']) {
      Sound.stopMusic();
      gameState.scene = 'title';
    }
    return;
  }
  if (gameState.scene === 'levelComplete') {
    if (Input.pressedThisFrame['Enter']) {
      gameState.level++;
      if (gameState.level >= LEVELS.length) {
        gameState.scene = 'win';
        Sound.stopMusic();
        Sound.play('win');
        saveHighScore();
      } else {
        loadLevel(gameState.level);
        gameState.scene = 'playing';
      }
    }
    return;
  }
  if (gameState.scene === 'gameOver' || gameState.scene === 'win') {
    if (Input.pressedThisFrame['Enter']) {
      Sound.stopMusic();
      gameState.scene = 'title';
    }
    if (Input.pressedThisFrame['KeyM']) Sound.toggleMute();
    return;
  }

  // Playing —
  if (Input.pressedThisFrame['KeyM']) Sound.toggleMute();
  if (Input.pressedThisFrame['Escape']) {
    gameState.scene = 'paused';
    Sound.play('pause');
    return;
  }

  if (gameState.hitstopFrames > 0) {
    gameState.hitstopFrames--;
    return;
  }

  if (gameState.introFrame < 200) gameState.introFrame++;

  if (gameState.comboTimer > 0) {
    gameState.comboTimer--;
    if (gameState.comboTimer === 0) resetCombo();
  }

  updateMovingPlatforms();
  const allPlatforms = currentLevel.platforms.concat(levelMovingPlatforms);
  player.update(allPlatforms);
  updateCamera();
  // 🎵 Switch the music + pop a welcome message when the player crosses into
  // a new sub-world. First call after loadLevel skips the popup (no "welcome"
  // when you respawn into the jungle from scratch).
  const wIdx = worldIndexAt(camera.x);
  if (wIdx !== _lastMusicWorldIdx) {
    const isFirstSwitch = _lastMusicWorldIdx === -1;
    _lastMusicWorldIdx = wIdx;
    if (LEVELS[wIdx].music) Sound.startMusic(LEVELS[wIdx].music);
    if (!isFirstSwitch) {
      UI.popup(`✨ ${LEVELS[wIdx].name}`, player.x + player.w / 2, player.y - 30, '#7fffd4');
    }
  }
  for (const e of levelEnemies) Enemies.update(e, allPlatforms);

  if (player.onGround && Math.abs(player.vx) > 1.5 && frameCount % 6 === 0) {
    spawnDust(player.x + player.w / 2, player.y + player.h, 0.8);
  }

  if (player.y > 600) {
    loseLife('hit');
    return;
  }

  // 🥚 Wobble ONLY the egg about to hatch (the one closest to the raptor),
  // and ONLY while the hatch timer is ticking. Every other egg sits still.
  const doomed = gameState.eggTimer > 0 ? findDoomedEgg() : null;
  for (const egg of levelEggs) {
    if (egg.collected) continue;
    if (egg === doomed) {
      updateEggWobble(egg);
    } else if (egg.wobbleIdx >= 0) {
      egg.wobbleIdx = -1;
      egg.wobbleFrame = 0;
    }
    if (Physics.rectsOverlap(player, egg)) {
      egg.collected = true;
      bumpCombo();
      const pts = 10 * gameState.comboMult;
      gameState.score += pts;
      Sound.play('collect');
      spawnSparkle(egg.x + egg.w / 2, egg.y + egg.h / 2, 10, '255, 220, 90');
      UI.popup(`+${pts}`, egg.x + egg.w / 2, egg.y, '#f1c40f');
      const eggsLeft = levelEggs.some(e => !e.collected);
      const isScary = eggsLeft && Math.random() < 0.33;
      gameState.eggTimer = isScary ? EGG_HATCH_FRAMES : 0;
    }
  }

  for (const p of levelPowerUps) {
    if (p.taken) continue;
    if (Physics.rectsOverlap(player, p)) {
      p.taken = true;
      Sound.play('powerUp');
      spawnSparkle(p.x + p.w / 2, p.y + p.h / 2, 16, '255, 255, 200');
      if (p.kind === 'fire')   { player.fireBreathFrames = 600; UI.popup('🔥 FIRE BREATH!', p.x + p.w / 2, p.y, '#ff8030'); }
      if (p.kind === 'shield') { player.shieldCharges = Math.min(2, player.shieldCharges + 1); UI.popup('🛡️ SHIELD!', p.x + p.w / 2, p.y, '#7fdcff'); }
      if (p.kind === 'speed')  { player.speedBoostFrames = 480; UI.popup('🪶 SPEED!', p.x + p.w / 2, p.y, '#a8e063'); }
    }
  }

  for (const sp of levelSprings) {
    const overlap = Physics.rectsOverlap(player, sp);
    if (!overlap) {
      // Re-arm once the player has fully left the spring
      sp.triggered = false;
      continue;
    }
    // Only fire if not already triggered this touch. This stops the
    // "infinite bounce while standing on it" bug — the spring fires once,
    // and won't fire again until the player has stepped off.
    if (sp.triggered) continue;
    sp.triggered = true;
    player.vy = -20;
    player.jumpsLeft = 2;
    player.stretchTimer = 4;
    Sound.play('spring');
    spawnSparkle(sp.x + sp.w / 2, sp.y, 8, '180, 220, 255');
  }

  if (gameState.eggTimer > 0) {
    gameState.eggTimer--;
    if (gameState.eggTimer === 0) hatchNextEgg();
  }

  if (player.fireBreathFrames > 0 && Input.pressedThisFrame['KeyX']) {
    const dir = player.facing === 'right' ? 1 : -1;
    playerFireballs.push({
      x: player.x + player.w / 2, y: player.y + player.h / 2 - 4,
      vx: dir * 9, vy: -1,
      w: 14, h: 14,
      life: 80,
    });
    Sound.play('fireShoot');
  }
  for (let i = playerFireballs.length - 1; i >= 0; i--) {
    const f = playerFireballs[i];
    f.vy += 0.04;
    f.x += f.vx;
    f.y += f.vy;
    f.life--;
    let hit = false;
    for (const e of levelEnemies) {
      if (e.defeated || !e.stompable) continue;
      if (e.type === 'kingRex') continue;
      if (Physics.rectsOverlap(f, e)) {
        defeatEnemy(e, e.x + e.w / 2, '255, 130, 50');
        hit = true; break;
      }
    }
    if (hit || f.life <= 0) playerFireballs.splice(i, 1);
  }

  for (const e of levelEnemies) {
    if (e.defeated && e.type !== 'kingRex') continue;
    if (e.type === 'lavaBlob' && e.state !== 'airborne') continue;

    if (e.type === 'kingRex') {
      for (const sw of e.shockwaves) {
        const swBox = { x: sw.x - sw.w / 2, y: sw.y, w: sw.w, h: sw.h };
        if (Physics.rectsOverlap(player, swBox)) tryDamagePlayer(sw.x);
      }
      for (const bf of e.bossFireballs) {
        const bfBox = { x: bf.x - bf.w / 2, y: bf.y - bf.h / 2, w: bf.w, h: bf.h };
        if (Physics.rectsOverlap(player, bfBox)) tryDamagePlayer(bf.x);
      }
    }

    if (!Physics.rectsOverlap(player, e)) continue;

    const playerBottom = player.y + player.h;
    const enemyMidY = e.y + e.h * 0.45;
    const isStomp = e.stompable && player.vy > 1 && playerBottom <= enemyMidY + 8;

    if (isStomp) {
      if (e.type === 'kingRex') {
        if (e.invincibleFrames > 0) continue;
        e.hp--;
        e.invincibleFrames = 60;
        gameState.score += 500;
        bumpCombo(); bumpCombo();
        UI.popup('+500 BOSS HIT!', e.x + e.w / 2, e.y - 20, '#f1c40f');
        spawnBurst(e.x + e.w / 2, e.y + 30, 24, '255, 230, 90');
        UI.shake(18, 8);
        gameState.hitstopFrames = 8;
        player.stompBounce();
        Sound.play('bossHit');
        if (e.hp <= 0) {
          e.defeated = true;
          gameState.score += 1000;
          UI.popup('+1000 VICTORY!', e.x + e.w / 2, e.y - 40, '#ff6ec7');
          spawnBurst(e.x + e.w / 2, e.y + 30, 60, '255, 110, 200');
          UI.shake(40, 10);
          Sound.play('bossDefeat');
          awardLifeIfPerfect();
          // Boss is the FINAL fight — go straight to the win screen 🏆
          gameState.scene = 'win';
          Sound.stopMusic();
          Sound.play('win');
          saveHighScore();
        }
      } else {
        defeatEnemy(e, e.x + e.w / 2);
        player.stompBounce();
      }
      continue;
    }

    tryDamagePlayer(e.x + e.w / 2);
    if (e.type === 'lavaBlob') {
      e.hitFlash = 6;
      UI.shake(10, 7);
    }
  }

  UI.updatePopups();
  updateParticles();

  // 🏁 Touching the final goal flag with King Rex defeated = the game ends.
  // (Without one big world the boss-stomp branch already flips scene='win',
  // so by the time the player ever reaches the goal flag, this check is
  // mostly a safety net.)
  if (Physics.rectsOverlap(player, currentLevel.goal)) {
    const hasBoss = levelEnemies.some(e => e.type === 'kingRex' && !e.defeated);
    if (!hasBoss && gameState.scene === 'playing') {
      gameState.score += 200;
      awardLifeIfPerfect();
      gameState.scene = 'win';
      Sound.stopMusic();
      Sound.play('win');
      saveHighScore();
    }
  }

}

// 🦖 Extra life on a PERFECT clear (every egg collected) — capped at 5.
// Hard enough that you don't stockpile lives, easy enough to chase as a goal.
// Also fires on the King Rex defeat path (gameState.scene jumped to
// levelComplete from the boss-stomp branch).
function awardLifeIfPerfect() {
  const total = levelEggs.length;
  const collected = levelEggs.filter(e => e.collected).length;
  const perfect = total > 0 && collected === total;
  if (perfect && gameState.lives < 5) {
    gameState.lives++;
    gameState.earnedLifeThisLevel = true;
    Sound.play('powerUp');
  } else {
    gameState.earnedLifeThisLevel = false;
  }
}

function tryDamagePlayer(fromX) {
  if (player.hit()) {
    gameState.lives--;
    player.applyKnockback(fromX);
    UI.shake(14, 6);
    gameState.hitstopFrames = 6;
    resetCombo();
    spawnBurst(player.x + player.w / 2, player.y + player.h / 2, 18, '255, 70, 50');
    if (gameState.lives <= 0) {
      gameState.scene = 'gameOver';
      Sound.stopMusic();
      Sound.play('gameOver');
      saveHighScore();
    }
  }
}

function defeatEnemy(e, atX, color = '255, 90, 30') {
  e.defeated = true;
  e.defeatTimer = 0;
  bumpCombo();
  const pts = 50 * gameState.comboMult;
  gameState.score += pts;
  UI.popup(`+${pts}`, atX, e.y, '#fff');
  spawnBurst(atX, e.y + e.h / 2, 14, color);
  UI.shake(8, 4);
  gameState.hitstopFrames = 4;
  Sound.play('stomp');
  Sound.play('enemyDefeat');
  // 🥚⏰ Stomping counts as a "collect" for the hatch timer — clear it
  gameState.eggTimer = 0;
}

// Find the egg closest to the raptor — used by BOTH the wobble code
// (so the visible "shake" is the egg that will actually hatch) and by
// hatchNextEgg() to pick the victim when the timer runs out.
function findDoomedEgg() {
  let nearest = null;
  let nearestDist = Infinity;
  const px = player.x + player.w / 2;
  const py = player.y + player.h / 2;
  for (const egg of levelEggs) {
    if (egg.collected) continue;
    const dx = (egg.x + egg.w / 2) - px;
    const dy = (egg.y + egg.h / 2) - py;
    const d = dx * dx + dy * dy;
    if (d < nearestDist) { nearestDist = d; nearest = egg; }
  }
  return nearest;
}

function hatchNextEgg() {
  const nearest = findDoomedEgg();
  if (!nearest) return;

  const dinoX = nearest.x + nearest.w / 2 - 22;
  const dinoY = nearest.y + nearest.h - 44;
  levelEnemies.push(Enemies.meanDino({
    x: dinoX, y: dinoY,
    minX: dinoX - 60, maxX: dinoX + 44 + 60,
    speed: 1.4,
  }));
  nearest.collected = true;
  Sound.play('hatch');
}

function loseLife(soundName) {
  gameState.lives--;
  resetCombo();
  if (gameState.lives <= 0) {
    gameState.scene = 'gameOver';
    Sound.stopMusic();
    Sound.play('gameOver');
    saveHighScore();
  } else {
    Sound.play(soundName);
    respawnPlayer();
  }
}

function drawParallax(ctx, pack, factors, cameraX) {
  const W = 960, H = 540;
  if (!pack || !pack.layers) return;
  const { frameW, frameH, layers } = pack;
  const scale  = Math.max(W / frameW, H / frameH);
  const layerW = frameW * scale;
  const layerH = frameH * scale;
  const yOff   = H - layerH;
  for (let i = 0; i < layers.length; i++) {
    const img = layers[i];
    if (!img) continue;
    const shift = cameraX * factors[i];
    const offset = ((shift % layerW) + layerW) % layerW;
    ctx.drawImage(img, -offset,          yOff, layerW, layerH);
    ctx.drawImage(img, -offset + layerW, yOff, layerW, layerH);
  }
}

// 🌍 ONE BIG WORLD background. Picks the current sub-world by camera position
// and CROSSFADES into the next world's background near the boundary, so the
// 5 themes flow into each other instead of hard-cutting.
function drawBackground(ctx /*, level */) {
  const TRANSITION = 600;  // px of overlap on each side of a world boundary
  const cx = camera.x + 480;
  const idx = worldIndexAt(camera.x);
  const localX = cx - idx * WORLD_WIDTH;
  // Current world always renders at full alpha
  drawWorldBackground(ctx, LEVELS[idx], camera.x - idx * WORLD_WIDTH, 1);
  // Fade IN the next world near the right edge of the current world
  if (idx < LEVELS.length - 1 && localX > WORLD_WIDTH - TRANSITION) {
    const t = (localX - (WORLD_WIDTH - TRANSITION)) / TRANSITION;
    drawWorldBackground(ctx, LEVELS[idx + 1], camera.x - (idx + 1) * WORLD_WIDTH, t);
  }
  // Fade IN the previous world near the left edge of the current world
  if (idx > 0 && localX < TRANSITION) {
    const t = 1 - localX / TRANSITION;
    drawWorldBackground(ctx, LEVELS[idx - 1], camera.x - (idx - 1) * WORLD_WIDTH, t);
  }
}

// Draws ONE sub-world's sky + parallax + decor scaled by `alpha`.
// `localCameraX` is the camera's x relative to that world's origin so the
// parallax shift is correct for that world's pack.
function drawWorldBackground(ctx, level, localCameraX, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;

  if (level.skyTop && level.skyBottom) {
    const g = ctx.createLinearGradient(0, 0, 0, 540);
    g.addColorStop(0, level.skyTop);
    g.addColorStop(1, level.skyBottom);
    ctx.fillStyle = g;
  } else {
    ctx.fillStyle = level.bgColor;
  }
  ctx.fillRect(0, 0, 960, 540);

  const theme = level.theme;
  const d = Assets.decor;

  if (theme === 'grass') {
    const jungle = Assets.parallax.jungle;
    if (jungle && jungle.layers && jungle.layers.some(Boolean)) {
      const factors = [0, 0.003, 0.006, 0.005, 0.008, 0.014, 0.022, 0.030];
      drawParallax(ctx, jungle, factors, localCameraX);
    } else {
      if (d.mountain1) ctx.drawImage(d.mountain1, 60,  280, 280, 200);
      if (d.mountain2) ctx.drawImage(d.mountain2, 380, 270, 320, 210);
      if (d.mountain3) ctx.drawImage(d.mountain3, 660, 290, 280, 190);
      if (d.cloud1)    ctx.drawImage(d.cloud1,    80,  60, 130, 80);
      if (d.cloud2)    ctx.drawImage(d.cloud2,    580, 40, 140, 80);
      if (d.tree08)    ctx.drawImage(d.tree08,    30,  360, 80, 150);
      if (d.tree16)    ctx.drawImage(d.tree16,    860, 350, 80, 150);
      if (d.tree04)    ctx.drawImage(d.tree04,    470, 380, 60, 130);
    }
  } else if (theme === 'castle') {
    if (d.pointy_mountains) {
      ctx.save();
      ctx.globalAlpha = 0.7;
      ctx.drawImage(d.pointy_mountains, 100, 200, 380, 320);
      ctx.drawImage(d.pointy_mountains, 480, 180, 420, 340);
      ctx.restore();
    }
    if (d.tree25) {
      ctx.drawImage(d.tree25, 40,  380, 70, 130);
      ctx.drawImage(d.tree25, 870, 380, 60, 130);
    }
    ctx.fillStyle = '#ff5a00';
    ctx.fillRect(0, 510, 960, 30);
    const lavaTop = Assets.tiles.liquidLavaTop_mid || Assets.tiles.liquidLavaTop;
    if (lavaTop) {
      for (let x = 0; x < 960; x += 70) {
        ctx.drawImage(lavaTop, x, 500, 70, 30);
      }
    }
  } else if (theme === 'snow') {
    if (d.mountain1) {
      ctx.save();
      ctx.globalAlpha = 0.75;
      ctx.drawImage(d.mountain1, 20,  220, 340, 290);
      ctx.drawImage(d.mountain2, 360, 200, 380, 310);
      ctx.drawImage(d.mountain3, 720, 240, 260, 270);
      ctx.restore();
    }
    if (d.cloud3) ctx.drawImage(d.cloud3, 150, 50, 130, 85);
    if (d.cloud4) ctx.drawImage(d.cloud4, 600, 30, 150, 90);
    if (d.tree25) ctx.drawImage(d.tree25, 880, 380, 50, 120);
  } else if (theme === 'sand') {
    if (d.sun) ctx.drawImage(d.sun, 770, 50, 100, 100);
    if (d.piramid) {
      ctx.drawImage(d.piramid, 70,  320, 280, 200);
      ctx.drawImage(d.piramid, 450, 300, 320, 230);
    }
  } else if (theme === 'cloud') {
    if (d.cloud1) ctx.drawImage(d.cloud1, 40,  80,  140, 95);
    if (d.cloud2) ctx.drawImage(d.cloud2, 280, 30,  160, 95);
    if (d.cloud3) ctx.drawImage(d.cloud3, 540, 60,  140, 95);
    if (d.cloud4) ctx.drawImage(d.cloud4, 760, 90,  170, 95);
    if (d.cloud7) ctx.drawImage(d.cloud7, 180, 380, 140, 80);
    if (d.cloud1) ctx.drawImage(d.cloud1, 700, 420, 120, 70);
  }

  ctx.restore();
}

function drawPlatform(ctx, p, theme) {
  if (theme === 'cloud') {
    const cloud = Assets.decor.cloud3 || Assets.decor.cloud2 || Assets.decor.cloud1;
    if (cloud) {
      const padX = 12;
      const padY = 10;
      const drawH = Math.max(48, p.h + 28);
      ctx.drawImage(cloud, p.x - padX, p.y - padY, p.w + padX * 2, drawH);
      // dotted one-way indicator overlay
      if (p.oneWay) {
        ctx.fillStyle = 'rgba(120, 220, 255, 0.6)';
        for (let i = 0; i < p.w; i += 8) ctx.fillRect(p.x + i, p.y - 2, 4, 2);
      }
      return;
    }
  }

  const isThin = p.h <= 30;
  const suffix = isThin ? 'Half' : '';
  const left  = Assets.tiles[theme + suffix + 'Left'];
  const mid   = Assets.tiles[theme + suffix + 'Mid'];
  const right = Assets.tiles[theme + suffix + 'Right'];

  if (!left || !mid || !right) {
    ctx.fillStyle = p.color || '#56ab2f';
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(p.x, p.y, p.w, 3);
    return;
  }

  const displayH = isThin ? 36 : Math.max(p.h, 60);
  const targetTileW = displayH;
  const numTiles = Math.max(2, Math.round(p.w / targetTileW));
  const tileW = p.w / numTiles;

  for (let i = 0; i < numTiles; i++) {
    let img;
    if (i === 0)                 img = left;
    else if (i === numTiles - 1) img = right;
    else                         img = mid;
    ctx.drawImage(img, p.x + i * tileW, p.y, tileW, displayH);
  }

  if (p.oneWay) {
    ctx.fillStyle = 'rgba(120, 220, 255, 0.6)';
    for (let i = 0; i < p.w; i += 8) ctx.fillRect(p.x + i, p.y - 2, 4, 2);
  }
}

function drawMovingPlatform(ctx, mp, theme) {
  drawPlatform(ctx, mp, theme);
  ctx.fillStyle = 'rgba(255, 230, 120, 0.55)';
  ctx.fillRect(mp.x, mp.y - 3, mp.w, 2);
}

function drawSpring(ctx, s) {
  ctx.fillStyle = '#7f8c8d';
  ctx.fillRect(s.x + 2, s.y + s.h - 6, s.w - 4, 6);
  ctx.strokeStyle = '#e74c3c';
  ctx.lineWidth = 2;
  for (let y = s.y + 2; y < s.y + s.h - 4; y += 4) {
    ctx.beginPath();
    ctx.moveTo(s.x + 4, y);
    ctx.lineTo(s.x + s.w - 4, y);
    ctx.stroke();
  }
  ctx.fillStyle = '#f39c12';
  ctx.fillRect(s.x, s.y, s.w, 4);
  ctx.fillStyle = '#fff';
  ctx.fillRect(s.x + 2, s.y + 1, 4, 1);
}

function drawPowerUp(ctx, p) {
  if (p.taken) return;
  const bob = Math.sin(frameCount * 0.08 + p.x * 0.01) * 4;
  const cx = p.x + p.w / 2;
  const cy = p.y + p.h / 2 + bob;
  const color = p.kind === 'fire' ? '#ff8030' : p.kind === 'shield' ? '#7fdcff' : '#a8e063';
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 20;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(cx, cy, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.font = '20px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const icon = p.kind === 'fire' ? '🔥' : p.kind === 'shield' ? '🛡️' : '🪶';
  ctx.fillText(icon, cx, cy);
}

function drawPlayerFireballs(ctx) {
  for (const f of playerFireballs) {
    ctx.save();
    ctx.shadowColor = '#ff8030';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#ffe040';
    ctx.beginPath();
    ctx.arc(f.x, f.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff5020';
    ctx.beginPath();
    ctx.arc(f.x, f.y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

const EGG_WOBBLE_SEQ  = [1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1, 0];
const EGG_WOBBLE_STEP = 3;
const EGG_DISPLAY     = 48;
const EGG_BOTTOM_NUDGE = Math.round(EGG_DISPLAY * 109 / 627);

function updateEggWobble(egg) {
  if (egg.wobbleIdx >= 0) {
    egg.wobbleIdx++;
    const step = Math.floor(egg.wobbleIdx / EGG_WOBBLE_STEP);
    if (step >= EGG_WOBBLE_SEQ.length) {
      egg.wobbleIdx = -1;
      egg.wobbleFrame = 0;
      egg.wobbleCooldown = 60 + Math.floor(Math.random() * 240);
    } else {
      egg.wobbleFrame = EGG_WOBBLE_SEQ[step];
    }
    return;
  }
  egg.wobbleCooldown--;
  if (egg.wobbleCooldown <= 0) egg.wobbleIdx = 0;
}

function drawEgg(ctx, egg) {
  if (egg.collected) return;
  const sheet = Assets.eggs;
  if (sheet) {
    const { frameW, frameH } = Assets.EGG_SHEET;
    const sx = egg.wobbleFrame * frameW;
    const drawX = egg.x + egg.w / 2 - EGG_DISPLAY / 2;
    const drawY = egg.y + egg.h     - EGG_DISPLAY + EGG_BOTTOM_NUDGE;
    ctx.drawImage(sheet, sx, 0, frameW, frameH, drawX, drawY, EGG_DISPLAY, EGG_DISPLAY);
    return;
  }
  const { x, y } = egg;
  ctx.fillStyle = '#fdf2c5';
  ctx.fillRect(x + 4, y, 16, 24);
  ctx.fillRect(x + 2, y + 4, 20, 16);
  ctx.fillRect(x, y + 8, 24, 8);
  ctx.fillStyle = '#c9b079';
  ctx.fillRect(x + 6,  y + 4,  3, 3);
  ctx.fillRect(x + 14, y + 10, 4, 4);
  ctx.fillRect(x + 8,  y + 16, 3, 3);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x + 4, y + 6, 2, 2);
}

function drawGoal(ctx, goal) {
  ctx.fillStyle = '#7f8c8d';
  ctx.fillRect(goal.x + goal.w / 2 - 2, goal.y, 4, goal.h);
  ctx.fillStyle = '#f1c40f';
  ctx.beginPath();
  ctx.moveTo(goal.x + goal.w / 2 + 2, goal.y);
  ctx.lineTo(goal.x + goal.w / 2 + 26, goal.y + 10);
  ctx.lineTo(goal.x + goal.w / 2 + 2, goal.y + 20);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(goal.x + goal.w / 2 + 10, goal.y + 6, 3, 3);
}

function draw() {
  if (gameState.scene === 'title') {
    UI.drawTitle(ctx, gameState.highScore);
    return;
  }

  drawBackground(ctx, currentLevel);

  const shake = UI.consumeShake();
  ctx.save();
  ctx.translate(shake.x, shake.y);
  ctx.translate(-camera.x, 0);

  for (const p of currentLevel.platforms) {
    drawPlatform(ctx, p, p._theme || currentLevel.theme);
  }
  for (const mp of levelMovingPlatforms) {
    drawMovingPlatform(ctx, mp, mp._theme || currentLevel.theme);
  }
  for (const s of levelSprings) drawSpring(ctx, s);
  for (const p of levelPowerUps) drawPowerUp(ctx, p);

  for (const egg of levelEggs) drawEgg(ctx, egg);
  drawGoal(ctx, currentLevel.goal);

  for (const e of levelEnemies) Enemies.draw(ctx, e);
  drawPlayerFireballs(ctx);
  player.draw(ctx);

  drawParticles(ctx);
  UI.drawPopups(ctx);

  ctx.restore();

  // 🌍 HUD shows the CURRENT sub-world's name (Jungle / Volcano / …) so the
  // player always knows where they are in the big map.
  const hudWorldIdx = worldIndexAt(camera.x);
  const hudLevel = { ...currentLevel, name: LEVELS[hudWorldIdx].name };
  UI.drawHUD(ctx, gameState, hudLevel);

  if (gameState.scene === 'playing' && gameState.introFrame <= 110) {
    UI.drawLevelIntro(ctx, hudLevel, gameState.introFrame);
  }

  if (gameState.scene === 'levelComplete') {
    const totalEggs = levelEggs.length;
    const collectedEggs = levelEggs.filter(e => e.collected).length;
    const pct = totalEggs === 0 ? 1 : collectedEggs / totalEggs;
    const stars = pct >= 1 ? 3 : pct >= 0.75 ? 2 : 1;
    UI.drawLevelComplete(ctx, currentLevel, gameState.score, stars, collectedEggs, totalEggs, gameState.earnedLifeThisLevel);
  }
  else if (gameState.scene === 'gameOver') UI.drawGameOver(ctx, gameState.score, gameState.highScore);
  else if (gameState.scene === 'win')      UI.drawWin(ctx, gameState.score, gameState.highScore);
  else if (gameState.scene === 'paused')   UI.drawPause(ctx);
}

function loop() {
  update();
  draw();
  Input.endFrame();
  requestAnimationFrame(loop);
}

Assets.load().then(loop);
