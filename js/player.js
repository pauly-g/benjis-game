// player.js — The Velociraptor! 🦖
//
// The raptor can:
//   • run left and right (Arrow keys)
//   • jump (Up / Space) — press again in the air for a YOSHI-STYLE FLUTTER JUMP 🪶
//     The flutter kicks his legs and lets him HOVER for extra hang time, going way higher!
//   • DASH super fast (Shift)
//   • flash when hit (briefly invincible)
//
// 10/10 PLATFORMER GAME FEEL TRICKS now live here too:
//   • Coyote time   — you can still jump for ~100ms AFTER walking off a ledge
//   • Jump buffer   — if you press jump JUST before landing, we remember it
//                     and jump as soon as you touch the ground
//   • Variable jump — tap = small hop, hold = big jump (release cuts vy in half)
//
// Drawing uses the sprite sheet (raptor.png) loaded by assets.js. If the image
// hasn't loaded yet, we fall back to simple colored shapes so the game still runs.

class Player {
  constructor(x, y) {
    this.startX = x;
    this.startY = y;
    this.w = 36;
    this.h = 44;
    this.reset();
  }

  reset() {
    this.x = this.startX;
    this.y = this.startY;
    this.vx = 0;
    this.vy = 0;
    this.onGround = false;
    this.jumpsLeft = 2;
    this.facing = 'right';
    this.dashFrames = 0;
    this.dashCooldown = 0;
    this.invincibleFrames = 0;
    this.flutterFrames = 0;        // > 0 means we're floating/kicking from a double jump
    // 🚀 After stomping an enemy, the player can hold Space to FLY for 2 seconds.
    // Frames remaining in that flight budget; resets to 120 on each stomp.
    this.megaFloatFrames = 0;
    // 🎯 Game feel timers:
    this.coyoteFrames = 0;       // > 0 = can still do first jump (just left ground)
    this.jumpBufferFrames = 0;   // > 0 = pressed jump recently, do it as soon as we can
    this.knockbackFrames = 0;    // > 0 = controls locked during hit knockback
    // ✨ Animation extras:
    this.squashTimer = 0;        // > 0 = landing squash (wide+short)
    this.stretchTimer = 0;       // > 0 = takeoff stretch (tall+thin)
    this.afterimages = [];       // dash ghost copies — drawn behind the raptor
    this.runDustTimer = 0;       // frames until next run-dust puff
    // For detecting landing this frame
    this._wasOnGround = false;
    this._prevVy = 0;
    this.animState = 'idle';
    this.animTime = 0;
    // Hook game.js can subscribe to for "I just landed" events (used by particles)
    this.onLand = null;
    // 🛡️ Power-up state (set/consumed by game.js)
    this.shieldCharges = 0;
    this.fireBreathFrames = 0;
    this.speedBoostFrames = 0;
  }

  // 💥 Called from game.js when the raptor lands on top of an enemy.
  // Sends him bouncing way up into the air, refills jumps so he can flutter
  // ON TOP of the bounce, and gives him a 2-second flight budget if he holds Space.
  stompBounce() {
    this.vy = -16;
    this.jumpsLeft = 2;
    this.flutterFrames = 0;
    this.megaFloatFrames = 120;
    this.stretchTimer = 4;
  }

  // 💥 Called when an enemy hits the player. Locks input briefly and pushes
  // the raptor backward + up so getting hit has real consequence.
  applyKnockback(fromX) {
    const dir = (this.x + this.w / 2) < fromX ? -1 : 1;  // away from the enemy
    this.vx = dir * 6;
    this.vy = -8;
    this.knockbackFrames = 12;
    this.flutterFrames = 0;
    this.megaFloatFrames = 0;
  }

  update(platforms) {
    const baseSpeed = this.speedBoostFrames > 0 ? 6 : 4;
    const SPEED = baseSpeed;
    const DASH_SPEED = 12;
    const JUMP_STRENGTH = -12;       // first jump — bigger
    const FLUTTER_JUMP_STRENGTH = -7; // double jump starts with a smaller pop...
    const FLUTTER_DURATION = 32;     // ...then floats for this many frames (~0.5s)
    const FLUTTER_LIFT = 0.55;       // each flutter frame, undo MOST of gravity (0.7)
    const COYOTE_FRAMES = 6;         // ~100ms of "just left a ledge" grace
    const JUMP_BUFFER_FRAMES = 6;    // ~100ms of "I pressed jump early" memory

    // Save state for landing-detection AFTER physics runs
    this._wasOnGround = this.onGround;
    this._prevVy = this.vy;

    // 1. Left/right input (locked during knockback)
    let dir = 0;
    if (this.knockbackFrames === 0) {
      if (Input.keys['ArrowLeft']) dir = -1;
      if (Input.keys['ArrowRight']) dir = 1;
      if (dir !== 0) this.facing = dir > 0 ? 'right' : 'left';
    }

    // 2. Dash trigger (Shift)
    const shiftPressed =
      Input.pressedThisFrame['ShiftLeft'] || Input.pressedThisFrame['ShiftRight'];
    if (shiftPressed && this.dashCooldown === 0 && this.dashFrames === 0 && this.knockbackFrames === 0) {
      this.dashFrames = 10;
      this.dashCooldown = 40;
      Sound.play('dash');
    }

    if (this.dashFrames > 0) {
      this.vx = (this.facing === 'right' ? 1 : -1) * DASH_SPEED;
      this.dashFrames--;
      // Spawn afterimage every other frame during dash
      if (this.dashFrames % 2 === 0) this._spawnAfterimage();
    } else if (this.knockbackFrames > 0) {
      // Knockback: keep the knockback vx, just decay it slightly
      this.knockbackFrames--;
      this.vx *= 0.9;
    } else {
      this.vx = dir * SPEED;
    }
    if (this.dashCooldown > 0) this.dashCooldown--;

    // 3. Jump input — BUFFER it so an early press still works on landing.
    const jumpPressed =
      Input.pressedThisFrame['Space'] || Input.pressedThisFrame['ArrowUp'];
    if (jumpPressed) this.jumpBufferFrames = JUMP_BUFFER_FRAMES;
    if (this.jumpBufferFrames > 0) this.jumpBufferFrames--;

    // 4. Try to consume a buffered jump.
    //    Coyote time: even if we just walked off, treat as having a first jump
    //    available for COYOTE_FRAMES more frames.
    const canCoyoteJump = !this.onGround && this.coyoteFrames > 0 && this.jumpsLeft === 2;
    if (this.jumpBufferFrames > 0 && this.knockbackFrames === 0 && (this.onGround || canCoyoteJump || this.jumpsLeft > 0)) {
      if (this.jumpsLeft === 2 || canCoyoteJump) {
        // First jump — strong pop. Same whether we're grounded or coyote-jumping.
        this.vy = JUMP_STRENGTH;
        this.jumpsLeft = 1;
        this.coyoteFrames = 0;
        this.jumpBufferFrames = 0;
        this.stretchTimer = 3;
        Sound.play('jump');
      } else if (this.jumpsLeft === 1) {
        // 🪶 Yoshi-style flutter! Smaller initial bump + long hang time
        this.vy = FLUTTER_JUMP_STRENGTH;
        this.flutterFrames = FLUTTER_DURATION;
        this.jumpsLeft = 0;
        this.jumpBufferFrames = 0;
        Sound.play('doubleJump');
      }
    }

    // 5. Variable jump height — release Space mid-jump = cut vy in half.
    //    Only applies to upward velocity from the FIRST jump (flutter is its own thing).
    const jumpHeld = Input.keys['Space'] || Input.keys['ArrowUp'];
    if (!jumpHeld && this.vy < -2 && this.flutterFrames === 0 && this.megaFloatFrames === 0) {
      this.vy *= 0.5;
    }

    // 6. Apply flutter LIFT each frame while fluttering — only while Space is held
    if (this.flutterFrames > 0) {
      if (jumpHeld) {
        this.vy -= FLUTTER_LIFT;
        this.flutterFrames--;
      } else {
        this.flutterFrames = 0;
      }
    }

    // 6b. Mega-float: hold Space mid-air after a stomp to FLY for up to 2s.
    const floatingNow =
      Input.keys['Space'] && !this.onGround && this.megaFloatFrames > 0;
    if (floatingNow) {
      this.vy = -2;
      this.megaFloatFrames--;
    }

    // 7. Physics: gravity + collisions
    Physics.movePlayerWithCollisions(this, platforms);

    // 8. Inherit moving platform velocity (so we ride it like a real platformer)
    if (this.onGround && this.ridingPlatform && this.ridingPlatform.moving) {
      const rp = this.ridingPlatform;
      this.x += rp.dx || 0;
      this.y += rp.dy || 0;
    }

    // 9. Landing — refill jumps + tick squash + fire onLand callback
    if (this.onGround && !this._wasOnGround) {
      this.jumpsLeft = 2;
      this.flutterFrames = 0;
      this.megaFloatFrames = 0;
      this.squashTimer = 5;
      if (typeof this.onLand === 'function') this.onLand(this._prevVy);
    } else if (this.onGround) {
      this.jumpsLeft = 2;
    }

    // 10. Coyote time — if we WERE on the ground last frame but aren't now,
    //     start the grace counter so the first jump still works.
    if (!this.onGround && this._wasOnGround && this.jumpsLeft === 2) {
      this.coyoteFrames = COYOTE_FRAMES;
    }
    if (this.coyoteFrames > 0 && !this.onGround) this.coyoteFrames--;
    if (this.onGround) this.coyoteFrames = 0;

    // 11. Tick invincibility timer
    if (this.invincibleFrames > 0) this.invincibleFrames--;

    // 12. Power-up timers
    if (this.fireBreathFrames > 0) this.fireBreathFrames--;
    if (this.speedBoostFrames > 0) this.speedBoostFrames--;

    // 13. Tick squash / stretch timers
    if (this.squashTimer > 0) this.squashTimer--;
    if (this.stretchTimer > 0) this.stretchTimer--;

    // 14. Update afterimage fade
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].life--;
      if (this.afterimages[i].life <= 0) this.afterimages.splice(i, 1);
    }

    // 15. Update animation state
    const newState = this._computeAnimState();
    if (newState !== this.animState) {
      this.animState = newState;
      this.animTime = 0;
    } else {
      this.animTime++;
    }

    // 16. Run-dust timer (consumed by game.js particle system)
    if (this.onGround && Math.abs(this.vx) > 0.5 && this.runDustTimer > 0) {
      this.runDustTimer--;
    }
  }

  _spawnAfterimage() {
    this.afterimages.push({
      x: this.x,
      y: this.y,
      facing: this.facing,
      animState: this.animState,
      animTime: this.animTime,
      life: 8,
      maxLife: 8,
    });
  }

  _computeAnimState() {
    if (this.dashFrames > 0) return 'dash';
    if (this.flutterFrames > 0) return 'flutter';
    if (this.megaFloatFrames > 0 && Input.keys['Space'] && !this.onGround) return 'flutter';
    if (!this.onGround) return this.vy < 0 ? 'jump' : 'fall';
    if (Math.abs(this.vx) > 0.1) return 'run';
    return 'idle';
  }

  // Returns true if the hit "counted" (false if we were invincible OR the shield ate it)
  hit() {
    if (this.invincibleFrames > 0) return false;
    if (this.shieldCharges > 0) {
      this.shieldCharges--;
      this.invincibleFrames = 60;
      Sound.play('shieldBreak');
      return false;
    }
    this.invincibleFrames = 90;
    Sound.play('hit');
    return true;
  }

  draw(ctx) {
    // Draw afterimages BEHIND the raptor first
    this._drawAfterimages(ctx);

    // Flicker while invincible
    if (this.invincibleFrames > 0 && Math.floor(this.invincibleFrames / 6) % 2 === 0) return;

    if (Assets.raptor) this._drawSprite(ctx);
    else this._drawShapes(ctx);

    // 🛡️ Shield bubble — drawn on top if active
    if (this.shieldCharges > 0) this._drawShield(ctx);
  }

  _drawAfterimages(ctx) {
    if (this.afterimages.length === 0 || !Assets.raptor) return;
    const { cols, rows, sheetW, sheetH } = Assets.RAPTOR_SHEET;
    const frameW = sheetW / cols;
    const frameH = sheetH / rows;
    const dispW = 72, dispH = 80;
    for (const a of this.afterimages) {
      const anim = PLAYER_ANIMATIONS[a.animState] || PLAYER_ANIMATIONS.idle;
      const idx = Math.floor(a.animTime / anim.frameDuration) % anim.frames.length;
      const frameNum = anim.frames[idx];
      const col = frameNum % cols;
      const row = Math.floor(frameNum / cols);
      const dx = a.x + this.w / 2 - dispW / 2;
      const dy = a.y + this.h - dispH + 4;
      const alpha = (a.life / a.maxLife) * 0.45;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.globalCompositeOperation = 'lighter';
      ctx.imageSmoothingEnabled = false;
      if (a.facing === 'left') {
        ctx.translate(dx + dispW, dy);
        ctx.scale(-1, 1);
        ctx.drawImage(Assets.raptor, col * frameW, row * frameH, frameW, frameH, 0, 0, dispW, dispH);
      } else {
        ctx.drawImage(Assets.raptor, col * frameW, row * frameH, frameW, frameH, dx, dy, dispW, dispH);
      }
      ctx.restore();
    }
  }

  _drawShield(ctx) {
    const cx = this.x + this.w / 2;
    const cy = this.y + this.h / 2;
    const t = (typeof frameCount === 'number' ? frameCount : 0) * 0.12;
    const pulse = 28 + Math.sin(t) * 2;
    ctx.save();
    ctx.strokeStyle = 'rgba(120, 220, 255, 0.85)';
    ctx.lineWidth = 2;
    ctx.shadowColor = '#7fdcff';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(cx, cy, pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(120, 220, 255, 0.12)';
    ctx.beginPath();
    ctx.arc(cx, cy, pulse - 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawSprite(ctx) {
    const { cols, rows, sheetW, sheetH } = Assets.RAPTOR_SHEET;
    const frameW = sheetW / cols;
    const frameH = sheetH / rows;

    const anim = PLAYER_ANIMATIONS[this.animState] || PLAYER_ANIMATIONS.idle;
    const idx = Math.floor(this.animTime / anim.frameDuration) % anim.frames.length;
    const frameNum = anim.frames[idx];
    const col = frameNum % cols;
    const row = Math.floor(frameNum / cols);

    const sx = col * frameW;
    const sy = row * frameH;

    // Display size — bigger than the hitbox so the raptor looks chunky and clear.
    const dispW = 72;
    const dispH = 80;
    const dx = this.x + this.w / 2 - dispW / 2;
    const dy = this.y + this.h - dispH + 4;

    // ✨ Squash & stretch — scale based on landing / takeoff timers.
    //    Squash on landing = wide+short. Stretch on takeoff = tall+thin.
    let sxScale = 1, syScale = 1;
    if (this.squashTimer > 0) {
      const k = this.squashTimer / 5;        // 1 → 0
      sxScale = 1 + 0.15 * k;
      syScale = 1 - 0.15 * k;
    } else if (this.stretchTimer > 0) {
      const k = this.stretchTimer / 4;       // 1 → 0
      sxScale = 1 - 0.10 * k;
      syScale = 1 + 0.15 * k;
    }
    // Sprite tilt — lean into horizontal motion for personality
    const tilt = Math.max(-0.14, Math.min(0.14, this.vx * 0.012));

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // Pivot at the FEET so squash sinks into the ground instead of floating
    const pivotX = dx + dispW / 2;
    const pivotY = dy + dispH;
    ctx.translate(pivotX, pivotY);
    if (tilt) ctx.rotate(tilt);
    ctx.scale(sxScale, syScale);
    if (this.facing === 'left') ctx.scale(-1, 1);
    ctx.drawImage(Assets.raptor, sx, sy, frameW, frameH, -dispW / 2, -dispH, dispW, dispH);
    ctx.restore();

    // Extra dash motion lines on top
    if (this.dashFrames > 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      const right = this.facing === 'right';
      for (let i = 1; i <= 3; i++) {
        const tx = this.x + (right ? -i * 10 : this.w + (i - 1) * 10);
        ctx.fillRect(tx, this.y + 18, 8, 3);
      }
    }

    // Flutter sparkle dust under the raptor — also lit while flying off a stomp
    const sparkling =
      this.flutterFrames > 0 ||
      (this.megaFloatFrames > 0 && Input.keys['Space'] && !this.onGround);
    if (sparkling) {
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      const cx = this.x + this.w / 2;
      const cy = this.y + this.h + 4;
      for (let i = 0; i < 3; i++) {
        const ox = (Math.random() - 0.5) * 20;
        const oy = Math.random() * 8;
        ctx.fillRect(cx + ox, cy + oy, 2, 2);
      }
    }

    // 🔥 Fire breath aura — orange glow around the raptor while active
    if (this.fireBreathFrames > 0) {
      const a = 0.3 + 0.2 * Math.sin(this.fireBreathFrames * 0.4);
      ctx.fillStyle = `rgba(255, 120, 30, ${a})`;
      ctx.beginPath();
      ctx.arc(this.x + this.w / 2, this.y + this.h / 2, 32, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Fallback drawing if the sprite sheet didn't load
  _drawShapes(ctx) {
    const { x, y, w, h, facing } = this;
    const right = facing === 'right';
    ctx.fillStyle = '#2b8c3e';
    ctx.fillRect(x + (right ? 0 : w - 8), y + 24, 8, 8);
    ctx.fillStyle = '#3ec55a';
    ctx.fillRect(x + 4, y + 14, w - 8, h - 18);
    ctx.fillStyle = '#46d967';
    ctx.fillRect(x + (right ? w - 20 : 0), y + 2, 20, 20);
    ctx.fillStyle = '#fff';
    ctx.fillRect(x + (right ? w - 10 : 4), y + 6, 5, 5);
    ctx.fillStyle = '#000';
    ctx.fillRect(x + (right ? w - 8 : 6), y + 8, 2, 2);
    ctx.fillStyle = '#2b8c3e';
    ctx.fillRect(x + 8, y + h - 6, 6, 6);
    ctx.fillRect(x + w - 14, y + h - 6, 6, 6);
  }
}
