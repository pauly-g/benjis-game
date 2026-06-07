// enemies.js — The bad guys! 👹
//
// Enemy types in the game:
//   • Mean Dino 🦖   — walks back and forth on a platform.
//   • Pterodactyl 🦅 — flies horizontally and bobs up and down in a wave.
//   • Lava Blob 🔥   — telegraphed eruption out of lava (3-state FSM).
//   • King Rex 👑    — the BOSS! Lives on Level 5. 3 HP, 3 escalating patterns.
//
// Stompable: meanDino, pterodactyl, kingRex.
// NOT stompable: lavaBlob (it's fire!).
// When a stompable enemy is jumped on with downward velocity, game.js sets
// `e.defeated = true` and then filters it out of the level after a brief
// squash animation. King Rex doesn't despawn — he loses 1 HP per stomp.

const Enemies = {
  meanDino(opts) {
    return {
      type: 'meanDino',
      x: opts.x,
      y: opts.y,
      w: 44,
      h: 44,
      vx: opts.speed || 1.2,
      minX: opts.minX,
      maxX: opts.maxX,
      animTime: 0,
      defeated: false,
      defeatTimer: 0,
      stompable: true,
    };
  },

  pterodactyl(opts) {
    return {
      type: 'pterodactyl',
      x: opts.x,
      y: opts.y,
      w: 56,
      h: 36,
      baseY: opts.y,
      vx: opts.speed || 1.5,
      minX: opts.minX ?? 0,
      maxX: opts.maxX ?? 960,
      t: Math.random() * Math.PI * 2,
      amplitude: opts.amplitude || 22,
      animTime: Math.floor(Math.random() * 32),
      defeated: false,
      defeatTimer: 0,
      stompable: true,
    };
  },

  lavaBlob(opts) {
    const w = 32;
    const phaseOffset = opts.phaseOffset ?? 0;
    return {
      type: 'lavaBlob',
      homeX: opts.x,
      homeY: opts.y,
      spread: opts.spread ?? 18,
      x: opts.x - w / 2,
      y: -400,
      w,
      h: 32,
      vy: 0,
      gravity: 0.32,
      minLaunch: opts.minLaunch || 8,
      maxLaunch: opts.maxLaunch || 11,
      state: 'waiting',
      cooldownTimer: phaseOffset,
      chargeDuration: opts.chargeDuration || 45,
      chargeTimer: 0,
      period: opts.period || 150,
      phaseOffset,
      airtimeSinceLaunch: 0,
      particles: [],
      hitFlash: 0,
      animTime: Math.floor(Math.random() * 30),
      defeated: false,
      stompable: false,
    };
  },

  // 👑 KING REX — the final boss of Level 5!
  //
  //   3 HP. After each successful stomp:
  //     • flashes white for ~30 frames (invincibility window)
  //     • moves faster and shifts to a more aggressive pattern
  //   Patterns:
  //     • Phase 3 (3 HP): paces back and forth slowly; every 2s slams the
  //       ground → shockwave projectile crawls outward in both directions
  //       at ground level. Jump to dodge.
  //     • Phase 2 (2 HP): paces faster; charges across the arena (vx*=2.4)
  //       in a straight line every ~4s. Telegraphs with a 30-frame freeze
  //       + roar.
  //     • Phase 1 (1 HP): charges + spits TWO fireballs (one high, one low)
  //       between charges.
  //   Stomping requires landing on the head with downward velocity. Each
  //   stomp = +500 score + huge particle burst + screen shake.
  kingRex(opts) {
    return {
      type: 'kingRex',
      x: opts.x,
      y: opts.y,
      w: 96,
      h: 96,
      vx: 1.2,
      baseSpeed: 1.2,
      minX: opts.minX,
      maxX: opts.maxX,
      groundY: opts.y + 96,        // remembered for shockwave spawn
      hp: 3,
      maxHp: 3,
      invincibleFrames: 0,
      patternTimer: 120,
      animTime: 0,
      defeated: false,
      stompable: true,
      // Phase-2/3 attacks:
      charging: false,
      chargeTimer: 0,
      shockwaves: [],
      bossFireballs: [],
    };
  },

  // ----- Shockwave projectile spawned by King Rex ground-slam -----
  spawnShockwave(rex, dir, particles) {
    rex.shockwaves.push({
      x: rex.x + rex.w / 2,
      y: rex.groundY - 14,
      vx: dir * 3.2,
      w: 24,
      h: 28,
      life: 120,
      maxLife: 120,
    });
  },

  update(e, platforms) {
    // Defeated enemies just shrink + fall
    if (e.defeated && e.type !== 'kingRex') {
      e.defeatTimer = (e.defeatTimer || 0) + 1;
      e.y += 4;
      return;
    }

    if (e.type === 'meanDino') {
      e.x += e.vx;
      if (e.x <= e.minX) { e.x = e.minX; e.vx = Math.abs(e.vx); }
      if (e.x + e.w >= e.maxX) { e.x = e.maxX - e.w; e.vx = -Math.abs(e.vx); }
      e.animTime++;
    } else if (e.type === 'pterodactyl') {
      e.t += 0.04;
      e.x += e.vx;
      if (e.x <= e.minX) { e.x = e.minX; e.vx = Math.abs(e.vx); }
      if (e.x + e.w >= e.maxX) { e.x = e.maxX - e.w; e.vx = -Math.abs(e.vx); }
      const flapPhase = (e.animTime / 32) * Math.PI * 2;
      e.y = e.baseY + Math.sin(e.t) * e.amplitude - Math.cos(flapPhase) * 2.5;
      e.animTime++;
    } else if (e.type === 'lavaBlob') {
      this._updateLavaBlob(e);
    } else if (e.type === 'kingRex') {
      this._updateKingRex(e);
    }
  },

  _updateLavaBlob(e) {
    e.animTime++;
    if (e.hitFlash > 0) e.hitFlash--;
    this._updateLavaBlobParticles(e);

    if (e.state === 'waiting') {
      e.cooldownTimer--;
      if (e.cooldownTimer <= 0) {
        e.state = 'charging';
        e.chargeTimer = e.chargeDuration;
        Sound.play('fireballCharge');
      }
    } else if (e.state === 'charging') {
      e.chargeTimer--;
      if (e.chargeTimer % 4 === 0) this._spawnTelegraphSpark(e);
      if (e.chargeTimer <= 0) this._launchLavaBlob(e);
    } else { // airborne
      const g = Math.abs(e.vy) < 1.2 ? e.gravity * 0.5 : e.gravity;
      e.vy += g;
      e.y += e.vy;
      e.airtimeSinceLaunch++;
      this._spawnEmber(e);
      if (e.vy > 0 && e.y + e.h >= e.homeY) {
        this._spawnReturnSplash(e);
        Sound.play('fireballSplash');
        e.state = 'waiting';
        e.cooldownTimer = Math.max(8, e.period - e.chargeDuration - e.airtimeSinceLaunch);
        e.y = -400;
        e.vy = 0;
        e.airtimeSinceLaunch = 0;
      }
    }
  },

  _updateKingRex(e) {
    e.animTime++;
    if (e.invincibleFrames > 0) e.invincibleFrames--;

    // Tick fireballs
    for (let i = e.bossFireballs.length - 1; i >= 0; i--) {
      const f = e.bossFireballs[i];
      f.vy += 0.18;
      f.x += f.vx;
      f.y += f.vy;
      f.life--;
      if (f.life <= 0 || f.y > 600) e.bossFireballs.splice(i, 1);
    }
    // Tick shockwaves
    for (let i = e.shockwaves.length - 1; i >= 0; i--) {
      const w = e.shockwaves[i];
      w.x += w.vx;
      w.life--;
      if (w.life <= 0) e.shockwaves.splice(i, 1);
    }

    // Phase-aware speed
    const phaseMult = e.hp === 3 ? 1.0 : e.hp === 2 ? 1.6 : 2.2;
    if (!e.charging) {
      const stepVx = e.baseSpeed * phaseMult * Math.sign(e.vx || 1);
      e.x += stepVx;
      if (e.x <= e.minX) { e.x = e.minX; e.vx = Math.abs(e.baseSpeed); }
      if (e.x + e.w >= e.maxX) { e.x = e.maxX - e.w; e.vx = -Math.abs(e.baseSpeed); }
    }

    e.patternTimer--;
    if (e.patternTimer <= 0) {
      // Pick an attack based on current HP / phase
      if (e.hp === 3) {
        // Ground slam → 2 shockwaves
        this.spawnShockwave(e, -1, null);
        this.spawnShockwave(e, +1, null);
        Sound.play('bossSlam');
        e.patternTimer = 120;
      } else if (e.hp === 2) {
        // 50/50: charge OR slam
        if (Math.random() < 0.6) {
          // Charge to the opposite side
          e.charging = true;
          e.chargeTimer = 60;
          e.vx = (e.x + e.w / 2 < (e.minX + e.maxX) / 2) ? 1 : -1;
          Sound.play('bossRoar');
        } else {
          this.spawnShockwave(e, -1);
          this.spawnShockwave(e, +1);
          Sound.play('bossSlam');
        }
        e.patternTimer = 140;
      } else {
        // Phase 1 — desperate: charge + fireball volley
        if (Math.random() < 0.5) {
          this._spawnBossFireball(e, -2.5, -6);
          this._spawnBossFireball(e, +2.5, -4);
          Sound.play('bossSlam');
        } else {
          e.charging = true;
          e.chargeTimer = 50;
          e.vx = (e.x + e.w / 2 < (e.minX + e.maxX) / 2) ? 1 : -1;
          Sound.play('bossRoar');
        }
        e.patternTimer = 110;
      }
    }
    if (e.charging) {
      const chargeSpeed = 8;
      e.x += e.vx * chargeSpeed;
      e.chargeTimer--;
      if (e.chargeTimer <= 0 || e.x <= e.minX || e.x + e.w >= e.maxX) {
        e.charging = false;
        e.x = Math.max(e.minX, Math.min(e.maxX - e.w, e.x));
      }
    }
  },

  _spawnBossFireball(e, vx, vy) {
    e.bossFireballs.push({
      x: e.x + e.w / 2,
      y: e.y + 20,
      vx,
      vy,
      w: 18, h: 18,
      life: 180,
    });
  },

  draw(ctx, e) {
    if (e.type === 'meanDino') this._drawMeanDino(ctx, e);
    else if (e.type === 'pterodactyl') this._drawPterodactyl(ctx, e);
    else if (e.type === 'lavaBlob') this._drawLavaBlob(ctx, e);
    else if (e.type === 'kingRex') this._drawKingRex(ctx, e);
  },

  _drawSpriteFrame(ctx, sheet, layout, anim, e, dispW, dispH, tilt = 0, defaultsLeft = false) {
    const frameW = layout.sheetW / layout.cols;
    const frameH = layout.sheetH / layout.rows;
    const idx = Math.floor(e.animTime / anim.frameDuration) % anim.frames.length;
    const frameNum = anim.frames[idx];
    const col = frameNum % layout.cols;
    const row = Math.floor(frameNum / layout.cols);
    const sx = col * frameW;
    const sy = row * frameH;

    const dx = e.x + e.w / 2 - dispW / 2;
    const dy = e.y + e.h - dispH;

    const facingRight = e.vx > 0;
    const shouldMirror = defaultsLeft ? facingRight : !facingRight;
    const flip = shouldMirror ? -1 : 1;
    const effectiveTilt = defaultsLeft ? -tilt : tilt;

    // Defeated squash
    let syScale = 1;
    if (e.defeated) {
      const k = Math.max(0, 1 - e.defeatTimer / 14);
      syScale = 0.25 + 0.75 * k;
    }

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(dx + dispW / 2, dy + dispH / 2);
    if (effectiveTilt) ctx.rotate(effectiveTilt * flip);
    ctx.scale(flip, syScale);
    ctx.drawImage(sheet, sx, sy, frameW, frameH, -dispW / 2, -dispH / 2, dispW, dispH);
    ctx.restore();
  },

  _drawMeanDino(ctx, e) {
    if (Assets.rex) {
      this._drawSpriteFrame(ctx, Assets.rex, Assets.REX_SHEET, REX_ANIMATIONS.walk, e, 64, 64);
    } else {
      this._drawMeanDinoShapes(ctx, e);
    }
  },

  _drawPterodactyl(ctx, e) {
    if (Assets.pterra) {
      const tilt = Math.cos(e.t) * 0.18;
      this._drawSpriteFrame(ctx, Assets.pterra, Assets.PTERRA_SHEET, PTERRA_ANIMATIONS.fly, e, 72, 56, tilt, true);
    } else {
      this._drawPterodactylShapes(ctx, e);
    }
  },

  _drawMeanDinoShapes(ctx, e) {
    const right = e.vx > 0;
    ctx.fillStyle = '#c0392b';
    ctx.fillRect(e.x + 2, e.y + 10, e.w - 4, e.h - 14);
    ctx.fillStyle = '#e74c3c';
    ctx.fillRect(e.x + (right ? e.w - 16 : 0), e.y, 16, 16);
    ctx.fillStyle = '#fff';
    ctx.fillRect(e.x + (right ? e.w - 6 : 4), e.y + 12, 3, 4);
    ctx.fillStyle = '#fff';
    ctx.fillRect(e.x + (right ? e.w - 10 : 4), e.y + 4, 5, 5);
    ctx.fillStyle = '#000';
    ctx.fillRect(e.x + (right ? e.w - 8 : 6), e.y + 6, 2, 2);
    ctx.fillStyle = '#7d2114';
    ctx.fillRect(e.x + 6, e.y + e.h - 4, 6, 4);
    ctx.fillRect(e.x + e.w - 12, e.y + e.h - 4, 6, 4);
  },

  _drawPterodactylShapes(ctx, e) {
    const right = e.vx > 0;
    const wingFlap = Math.sin(e.t * 4) * 5;
    ctx.fillStyle = '#8e44ad';
    ctx.beginPath();
    ctx.moveTo(e.x, e.y + 12);
    ctx.lineTo(e.x + 12, e.y + 4 + wingFlap);
    ctx.lineTo(e.x + 12, e.y + 18);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(e.x + e.w, e.y + 12);
    ctx.lineTo(e.x + e.w - 12, e.y + 4 + wingFlap);
    ctx.lineTo(e.x + e.w - 12, e.y + 18);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#9b59b6';
    ctx.fillRect(e.x + 12, e.y + 8, e.w - 24, 12);
    ctx.fillRect(e.x + (right ? e.w - 18 : 6), e.y + 4, 12, 10);
    ctx.fillStyle = '#f39c12';
    ctx.fillRect(e.x + (right ? e.w - 6 : 0), e.y + 8, 6, 4);
    ctx.fillStyle = '#fff';
    ctx.fillRect(e.x + (right ? e.w - 14 : 8), e.y + 6, 3, 3);
    ctx.fillStyle = '#000';
    ctx.fillRect(e.x + (right ? e.w - 13 : 9), e.y + 7, 1, 1);
  },

  _drawLavaBlob(ctx, e) {
    if (e.state === 'charging') this._drawTelegraph(ctx, e);
    this._drawLavaBlobParticles(ctx, e);
    if (e.state === 'airborne') {
      if (Assets.fireball) this._drawFireballSprite(ctx, e);
      else this._drawLavaBlobShapes(ctx, e);
    }
  },

  _drawKingRex(ctx, e) {
    // Shockwaves
    for (const w of e.shockwaves) {
      const a = w.life / w.maxLife;
      ctx.save();
      ctx.fillStyle = `rgba(255, 90, 30, ${a * 0.7})`;
      ctx.fillRect(w.x - w.w / 2, w.y, w.w, w.h);
      ctx.strokeStyle = `rgba(255, 220, 120, ${a})`;
      ctx.lineWidth = 2;
      ctx.strokeRect(w.x - w.w / 2, w.y, w.w, w.h);
      ctx.restore();
    }
    // Boss fireballs
    for (const f of e.bossFireballs) {
      ctx.save();
      ctx.shadowColor = '#ff6020';
      ctx.shadowBlur = 14;
      ctx.fillStyle = '#ffcc40';
      ctx.beginPath();
      ctx.arc(f.x, f.y, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff5a10';
      ctx.beginPath();
      ctx.arc(f.x, f.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // The boss himself — reuse the rex sprite at giant scale + crown
    const flash = e.invincibleFrames > 0 && Math.floor(e.invincibleFrames / 4) % 2 === 0;
    if (Assets.rex && !flash) {
      this._drawSpriteFrame(ctx, Assets.rex, Assets.REX_SHEET, REX_ANIMATIONS.walk, e, 144, 144);
    } else if (Assets.rex) {
      // Hit flash — draw bright white silhouette
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      this._drawSpriteFrame(ctx, Assets.rex, Assets.REX_SHEET, REX_ANIMATIONS.walk, e, 144, 144);
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(e.x - 30, e.y - 30, e.w + 60, e.h + 60);
      ctx.restore();
    } else {
      this._drawMeanDinoShapes(ctx, e);
    }
    // Crown
    ctx.save();
    const cx = e.x + e.w / 2;
    const cy = e.y - 6;
    ctx.shadowColor = '#f1c40f';
    ctx.shadowBlur = 10;
    ctx.font = '36px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('👑', cx, cy);
    ctx.restore();

    // HP bar above the crown
    const barW = 120, barH = 8;
    const bx = e.x + e.w / 2 - barW / 2;
    const by = e.y - 36;
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fillRect(bx - 2, by - 2, barW + 4, barH + 4);
    ctx.fillStyle = '#7a1722';
    ctx.fillRect(bx, by, barW, barH);
    ctx.fillStyle = '#e74c3c';
    ctx.fillRect(bx, by, barW * (e.hp / e.maxHp), barH);
  },

  _drawTelegraph(ctx, e) {
    const progress = 1 - e.chargeTimer / e.chargeDuration;
    const cx = e.homeX;
    const cy = e.homeY - 2;
    const radius = 4 + progress * 10;
    const haloRadius = radius + 4;
    const ringAlpha = 0.3 + progress * 0.5;
    const haloAlpha = ringAlpha * 0.45;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(255, 240, 180, ${(0.2 + progress * 0.3).toFixed(3)})`;
    ctx.fillRect(cx - 30, e.homeY - 4, 60, 8);
    ctx.restore();

    ctx.save();
    ctx.fillStyle = `rgba(243, 156, 18, ${haloAlpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(cx, cy, haloRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(255, 200, 80, ${ringAlpha.toFixed(3)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  },

  _spawnEmber(e) {
    e.particles.push({
      kind: 'ember',
      x: e.x + e.w / 2 + (Math.random() - 0.5) * 6,
      y: e.y + e.h - 4,
      vx: (Math.random() - 0.5) * 0.6,
      vy: 0.5 + Math.random() * 0.5,
      gravity: 0.06,
      life: 28, maxLife: 28,
      size: 1.5 + Math.random() * 1.5,
    });
  },

  _spawnTelegraphSpark(e) {
    e.particles.push({
      kind: 'telegraphSpark',
      x: e.homeX + (Math.random() - 0.5) * 16,
      y: e.homeY - 2,
      vx: (Math.random() - 0.5) * 0.4,
      vy: -0.8 - Math.random() * 0.6,
      gravity: 0.02,
      life: 18, maxLife: 18,
      size: 1.5 + Math.random(),
    });
  },

  _spawnEruptionBurst(e) {
    for (let i = 0; i < 10; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.2;
      const speed = 2.5 + Math.random() * 2.5;
      e.particles.push({
        kind: 'eruption',
        x: e.homeX + (Math.random() - 0.5) * 16,
        y: e.homeY - 4,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        gravity: 0.25,
        life: 20, maxLife: 20,
        size: 2 + Math.random() * 2,
      });
    }
  },

  _spawnReturnSplash(e) {
    for (let i = 0; i < 8; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 0.9;
      const speed = 1.5 + Math.random() * 2;
      e.particles.push({
        kind: 'returnSplash',
        x: e.x + e.w / 2 + (Math.random() - 0.5) * 8,
        y: e.homeY - 2,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        gravity: 0.3,
        life: 18, maxLife: 18,
        size: 1.5 + Math.random() * 1.5,
      });
    }
  },

  _updateLavaBlobParticles(e) {
    for (let i = e.particles.length - 1; i >= 0; i--) {
      const p = e.particles[i];
      p.vy += p.gravity;
      p.x += p.vx;
      p.y += p.vy;
      p.life--;
      if (p.life <= 0) e.particles.splice(i, 1);
    }
  },

  _drawLavaBlobParticles(ctx, e) {
    for (const p of e.particles) {
      const t = p.life / p.maxLife;
      let r, g, b, a;
      if (p.kind === 'ember') {
        r = 255; g = Math.round(150 * t); b = Math.round(40 * t); a = 0.85 * t;
      } else if (p.kind === 'telegraphSpark') {
        r = 255; g = Math.round(220 * t + 35); b = Math.round(100 * t); a = 0.9 * t;
      } else if (p.kind === 'returnSplash') {
        r = 255; g = Math.round(230 * t + 25); b = Math.round(180 * t); a = 0.9 * t;
      } else {
        r = 255; g = Math.round(180 * t + 40); b = Math.round(60 * t); a = 0.9 * t;
      }
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
  },

  _launchLavaBlob(e) {
    e.x = (e.homeX - e.w / 2) + (Math.random() * 2 - 1) * e.spread;
    e.y = e.homeY - e.h;
    e.vy = -(e.minLaunch + Math.random() * (e.maxLaunch - e.minLaunch));
    e.state = 'airborne';
    e.airtimeSinceLaunch = 0;
    this._spawnEruptionBurst(e);
    Sound.play('fireballPop');
  },

  _drawFireballSprite(ctx, e) {
    const layout = Assets.FIREBALL_SHEET;
    const anim = FIREBALL_ANIMATIONS.burn;
    const idx = Math.floor(e.animTime / anim.frameDuration) % anim.frames.length;
    const frameNum = anim.frames[idx];
    const sx = frameNum * layout.frameW;
    const sy = 0;

    const dispH = 64;
    const dispW = dispH / 2;
    const ballX = e.x + e.w / 2;
    const ballY = e.y + e.h;

    const stretch = Math.min(Math.abs(e.vy) / 11, 1);
    const sxScale = 1 - stretch * 0.15;
    const syScale = 1 + stretch * 0.25;

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.translate(ballX, ballY);
    ctx.scale(sxScale, syScale);
    ctx.drawImage(
      Assets.fireball, sx, sy, layout.frameW, layout.frameH,
      -dispW / 2, -dispH, dispW, dispH,
    );
    if (e.hitFlash > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.8;
      ctx.drawImage(
        Assets.fireball, sx, sy, layout.frameW, layout.frameH,
        -dispW / 2, -dispH, dispW, dispH,
      );
    }
    ctx.restore();
  },

  _drawLavaBlobShapes(ctx, e) {
    ctx.fillStyle = 'rgba(243, 156, 18, 0.5)';
    ctx.fillRect(e.x - 4, e.y - 2, e.w + 8, e.h + 4);
    ctx.fillStyle = '#e74c3c';
    ctx.fillRect(e.x + 2, e.y + 2, e.w - 4, e.h - 4);
    ctx.fillStyle = '#f39c12';
    ctx.fillRect(e.x + 6, e.y + 6, e.w - 12, e.h - 14);
    ctx.fillStyle = '#fff8a8';
    ctx.fillRect(e.x + 8, e.y + 8, 4, 4);
    ctx.fillRect(e.x + e.w - 14, e.y + 16, 4, 4);
    ctx.fillStyle = '#000';
    ctx.fillRect(e.x + 10, e.y + 14, 3, 3);
    ctx.fillRect(e.x + e.w - 13, e.y + 14, 3, 3);
  },
};
