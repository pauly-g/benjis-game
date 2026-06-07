// ui.js — Everything you see on top of the game 📋
//
// HUD (score, hearts, level name, combo meter, power-ups, mute button)
// + popups (floating "+10!" score text)
// + the BIG screens (Title, Game Over, Level Complete, You Win!, Pause, Level Intro)

const UI = {
  frame: 0,
  particles: [],      // confetti
  popups: [],         // floating "+N" score popups in WORLD space
  stars: null,
  lastScene: null,

  shakeFrames: 0,
  shakeAmp: 0,
  shake(frames, amp) {
    if (frames > this.shakeFrames) this.shakeFrames = frames;
    if (amp > this.shakeAmp) this.shakeAmp = amp;
  },
  consumeShake() {
    if (this.shakeFrames <= 0) return { x: 0, y: 0 };
    const a = this.shakeAmp;
    const x = (Math.random() - 0.5) * a;
    const y = (Math.random() - 0.5) * a;
    this.shakeFrames--;
    if (this.shakeFrames <= 0) this.shakeAmp = 0;
    return { x, y };
  },

  // ✨ Floating "+10!" score popup that drifts up and fades out.
  // x/y are WORLD coords (drawn inside the camera transform).
  popup(text, x, y, color = '#f1c40f') {
    this.popups.push({
      text, x, y, color,
      vy: -1.4,
      life: 50, maxLife: 50,
    });
  },
  updatePopups() {
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.y += p.vy;
      p.vy *= 0.96;
      p.life--;
      if (p.life <= 0) this.popups.splice(i, 1);
    }
  },
  drawPopups(ctx) {
    for (const p of this.popups) {
      const a = Math.min(1, p.life / 20);
      const scale = 1 + (1 - p.life / p.maxLife) * 0.3;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = `bold ${Math.round(18 * scale)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 3;
      ctx.strokeText(p.text, p.x, p.y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
      ctx.restore();
    }
  },

  // ---- Helpers ----
  roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  },

  drawPanel(ctx, x, y, w, h, top, bottom, border) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 10;
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, top);
    g.addColorStop(1, bottom);
    ctx.fillStyle = g;
    this.roundRect(ctx, x, y, w, h, 24);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = border;
    ctx.lineWidth = 4;
    this.roundRect(ctx, x, y, w, h, 24);
    ctx.stroke();
    ctx.restore();
  },

  drawGlowText(ctx, text, x, y, size, color, glow) {
    ctx.save();
    ctx.font = `bold ${size}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = glow || color;
    ctx.shadowBlur = 28;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.fillText(text, x, y);
    ctx.shadowBlur = 0;
    ctx.fillText(text, x, y);
    ctx.restore();
  },

  drawPulseButton(ctx, text, x, y, color1 = '#27ae60', color2 = '#16a085', glow = '#2ecc71') {
    const pulse = 1 + 0.04 * Math.sin(this.frame * 0.12);
    const w = 380 * pulse;
    const h = 56 * pulse;
    ctx.save();
    ctx.translate(x, y);
    ctx.shadowColor = glow;
    ctx.shadowBlur = 28 * pulse;
    const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    g.addColorStop(0, color1);
    g.addColorStop(1, color2);
    ctx.fillStyle = g;
    this.roundRect(ctx, -w / 2, -h / 2, w, h, 18);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
    this.roundRect(ctx, -w / 2, -h / 2, w, h, 18);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = `bold ${22 * pulse}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 0);
    ctx.restore();
  },

  initStars() {
    if (this.stars) return;
    this.stars = [];
    for (let i = 0; i < 90; i++) {
      this.stars.push({
        x: Math.random() * 960,
        y: Math.random() * 360,
        r: Math.random() * 1.6 + 0.4,
        t: Math.random() * Math.PI * 2,
      });
    }
  },

  drawStarfield(ctx) {
    this.initStars();
    for (const s of this.stars) {
      const a = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(this.frame * 0.06 + s.t));
      ctx.fillStyle = `rgba(255,255,255,${a})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  },

  spawnConfetti(n) {
    const colors = ['#f1c40f', '#e74c3c', '#2ecc71', '#3498db', '#9b59b6', '#e67e22', '#1abc9c', '#ff6ec7'];
    for (let i = 0; i < n; i++) {
      this.particles.push({
        x: Math.random() * 960,
        y: -20 - Math.random() * 200,
        vx: (Math.random() - 0.5) * 2.5,
        vy: 2 + Math.random() * 3,
        size: 6 + Math.random() * 8,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.4,
        color: colors[(Math.random() * colors.length) | 0],
        life: 220 + Math.random() * 120,
      });
    }
  },

  updateAndDrawConfetti(ctx) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.04;
      p.rot += p.vr;
      p.life--;
      if (p.life <= 0 || p.y > 580) {
        this.particles.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.4);
      ctx.restore();
    }
  },

  enterScene(name) {
    if (this.lastScene !== name) {
      this.lastScene = name;
      this.frame = 0;
      this.particles = [];
      return true;
    }
    return false;
  },

  // ---- HUD (always visible while playing) ----
  drawHUD(ctx, state, level) {
    // SCORE panel (top-left)
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.4)';
    ctx.shadowBlur = 8;
    const sg = ctx.createLinearGradient(0, 10, 0, 54);
    sg.addColorStop(0, 'rgba(30,40,80,0.85)');
    sg.addColorStop(1, 'rgba(15,20,40,0.85)');
    ctx.fillStyle = sg;
    this.roundRect(ctx, 10, 10, 190, 44, 12);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = '#f1c40f';
    ctx.lineWidth = 2;
    this.roundRect(ctx, 10, 10, 190, 44, 12);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#f1c40f';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('SCORE', 22, 22);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(state.score.toString(), 22, 40);

    // 🔥 COMBO meter (top-left, just under the score panel)
    if (state.combo > 0) this.drawCombo(ctx, state);

    // LEVEL pill (top-center)
    if (level) {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.4)';
      ctx.shadowBlur = 8;
      const lg = ctx.createLinearGradient(0, 10, 0, 54);
      lg.addColorStop(0, 'rgba(30,40,80,0.85)');
      lg.addColorStop(1, 'rgba(15,20,40,0.85)');
      ctx.fillStyle = lg;
      this.roundRect(ctx, 330, 10, 300, 44, 22);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = '#3498db';
      ctx.lineWidth = 2;
      this.roundRect(ctx, 330, 10, 300, 44, 22);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🌍 ' + level.name, 480, 32);
    }

    // HEARTS (top-right). Slots grow if you've earned bonus lives, capped at 5.
    const slots = Math.max(3, Math.min(5, state.lives));
    for (let i = 0; i < slots; i++) {
      const filled = i < state.lives;
      this.drawHeart(ctx, 920 - i * 40, 14, filled);
    }

    // 🔇 Mute button bottom-right (status only — toggled via M key)
    this.drawMuteIndicator(ctx);

    // 🛡️🔥🪶 Active power-up indicators bottom-left
    this.drawPowerUpStatus(ctx, state);

    // 🥚⏰ Hatch countdown banner
    if (state.eggTimer > 0) this.drawHatchTimer(ctx, state.eggTimer);
  },

  drawCombo(ctx, state) {
    const tier = state.combo >= 10 ? 4 : state.combo >= 6 ? 3 : state.combo >= 3 ? 2 : 1;
    const color = tier === 4 ? '#ff6ec7' : tier === 3 ? '#e74c3c' : tier === 2 ? '#f39c12' : '#3498db';
    const pulse = 1 + 0.04 * Math.sin(this.frame * 0.3);
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 12 * pulse;
    const g = ctx.createLinearGradient(0, 60, 0, 96);
    g.addColorStop(0, 'rgba(30,40,80,0.92)');
    g.addColorStop(1, 'rgba(15,20,40,0.92)');
    ctx.fillStyle = g;
    this.roundRect(ctx, 10, 60, 190 * pulse, 36, 10);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    this.roundRect(ctx, 10, 60, 190 * pulse, 36, 10);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`COMBO  x${state.comboMult}`, 22, 73);
    ctx.fillStyle = color;
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(`${state.combo} 🔥`, 22, 89);
    // Tick bar (time left)
    const bw = 80;
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(110, 80, bw, 6);
    ctx.fillStyle = color;
    ctx.fillRect(110, 80, bw * (state.comboTimer / 180), 6);
    ctx.restore();
  },

  drawPowerUpStatus(ctx, state) {
    const items = [];
    if (state.player && state.player.shieldCharges > 0) items.push({ icon: '🛡️', text: 'SHIELD', color: '#7fdcff' });
    if (state.player && state.player.fireBreathFrames > 0) items.push({ icon: '🔥', text: `${Math.ceil(state.player.fireBreathFrames / 60)}s`, color: '#ff8030' });
    if (state.player && state.player.speedBoostFrames > 0) items.push({ icon: '🪶', text: `${Math.ceil(state.player.speedBoostFrames / 60)}s`, color: '#a8e063' });
    if (items.length === 0) return;
    let y = 480;
    for (const it of items) {
      ctx.save();
      ctx.shadowColor = it.color;
      ctx.shadowBlur = 10;
      ctx.fillStyle = 'rgba(20,25,50,0.85)';
      this.roundRect(ctx, 10, y, 130, 36, 10);
      ctx.fill();
      ctx.strokeStyle = it.color;
      ctx.lineWidth = 2;
      this.roundRect(ctx, 10, y, 130, 36, 10);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.font = '22px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(it.icon, 18, y + 18);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText(it.text, 52, y + 18);
      ctx.restore();
      y -= 42;
    }
  },

  drawMuteIndicator(ctx) {
    const muted = Sound && Sound.muted;
    ctx.save();
    ctx.fillStyle = muted ? 'rgba(120,30,30,0.7)' : 'rgba(30,40,80,0.7)';
    this.roundRect(ctx, 920, 500, 30, 30, 8);
    ctx.fill();
    ctx.strokeStyle = muted ? '#e74c3c' : '#7fdcff';
    ctx.lineWidth = 2;
    this.roundRect(ctx, 920, 500, 30, 30, 8);
    ctx.stroke();
    ctx.font = '16px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.fillText(muted ? '🔇' : '🔊', 935, 515);
    // Tiny "M" hint
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = 'bold 9px sans-serif';
    ctx.fillText('M', 935, 528);
    ctx.restore();
  },

  drawHatchTimer(ctx, framesLeft) {
    this.frame++;
    const seconds = framesLeft / 60;
    const urgent = seconds <= 2;
    const pulseSpeed = urgent ? 0.45 : 0.2;
    const pulse = 1 + 0.06 * Math.sin(this.frame * pulseSpeed);

    const pillW = 220, pillH = 44;
    const rightEdge = 830;
    const cx = rightEdge - pillW / 2;
    const cy = 10 + pillH / 2;
    const drawW = pillW * pulse;
    const drawH = pillH * pulse;

    ctx.save();
    ctx.shadowColor = urgent ? '#ff2030' : '#e74c3c';
    ctx.shadowBlur = 14 * pulse;
    const g = ctx.createLinearGradient(0, cy - drawH / 2, 0, cy + drawH / 2);
    g.addColorStop(0, '#7a1722');
    g.addColorStop(1, '#c0392b');
    ctx.fillStyle = g;
    this.roundRect(ctx, cx - drawW / 2, cy - drawH / 2, drawW, drawH, 14);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    this.roundRect(ctx, cx - drawW / 2, cy - drawH / 2, drawW, drawH, 14);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = `bold ${(urgent ? 18 : 16) * pulse}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`🥚 HATCH ${seconds.toFixed(1)}s 🦖`, cx, cy);
    ctx.restore();
  },

  drawHeart(ctx, x, y, filled) {
    ctx.save();
    if (filled) {
      ctx.shadowColor = '#e74c3c';
      ctx.shadowBlur = 10;
    }
    ctx.fillStyle = filled ? '#e74c3c' : 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.arc(x + 9, y + 11, 8, 0, Math.PI * 2);
    ctx.arc(x + 23, y + 11, 8, 0, Math.PI * 2);
    ctx.moveTo(x + 1, y + 14);
    ctx.lineTo(x + 16, y + 32);
    ctx.lineTo(x + 31, y + 14);
    ctx.closePath();
    ctx.fill();
    if (filled) {
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath();
      ctx.arc(x + 7, y + 8, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  },

  // ---- LEVEL INTRO CARD 🎬 ----
  // Fades in over 30 frames, holds for 50 frames, fades out over 30 frames.
  // Total = 110 frames (~1.8s).
  drawLevelIntro(ctx, level, frame) {
    const totalDur = 110;
    if (frame > totalDur) return false;
    let alpha;
    if (frame < 30) alpha = frame / 30;
    else if (frame < 80) alpha = 1;
    else alpha = (totalDur - frame) / 30;

    ctx.save();
    ctx.globalAlpha = alpha;
    // Dim
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, 0, 960, 540);
    // Card
    this.drawPanel(ctx, 180, 200, 600, 140, 'rgba(25,30,60,0.95)', 'rgba(45,30,80,0.95)', '#f1c40f');
    this.drawGlowText(ctx, level.name, 480, 260, 36, '#fff', '#3498db');
    ctx.fillStyle = '#7fffd4';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🥚 collect eggs   •   🦖 stomp baddies   •   🏁 reach the flag', 480, 310);
    ctx.restore();
    return true;
  },

  // ---- PAUSE OVERLAY ⏸️ ----
  drawPause(ctx) {
    this.frame++;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(0, 0, 960, 540);
    this.drawPanel(ctx, 230, 140, 500, 260, 'rgba(25,30,60,0.95)', 'rgba(45,30,80,0.95)', '#3498db');
    this.drawGlowText(ctx, '⏸️  PAUSED', 480, 200, 48, '#fff', '#3498db');
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ESC — Resume', 480, 280);
    ctx.fillText('M — Mute / Unmute', 480, 310);
    ctx.fillText('R — Restart Level', 480, 340);
    ctx.fillText('Q — Quit to Title', 480, 370);
    ctx.restore();
  },

  // ---- TITLE SCREEN 🦖 ----
  drawTitle(ctx, highScore) {
    this.enterScene('title');
    this.frame++;

    const sky = ctx.createLinearGradient(0, 0, 0, 540);
    sky.addColorStop(0, '#1a0a3e');
    sky.addColorStop(0.55, '#3d1b69');
    sky.addColorStop(0.85, '#c1376b');
    sky.addColorStop(1, '#ff8b3d');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 960, 540);

    ctx.save();
    ctx.shadowColor = '#fffbe6';
    ctx.shadowBlur = 50;
    ctx.fillStyle = '#fffbe6';
    ctx.beginPath();
    ctx.arc(780, 110, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    this.drawStarfield(ctx);

    ctx.fillStyle = '#1a0c2e';
    ctx.beginPath();
    ctx.moveTo(0, 470);
    ctx.lineTo(150, 380);
    ctx.lineTo(280, 430);
    ctx.lineTo(420, 360);
    ctx.lineTo(560, 410);
    ctx.lineTo(720, 350);
    ctx.lineTo(850, 400);
    ctx.lineTo(960, 380);
    ctx.lineTo(960, 540);
    ctx.lineTo(0, 540);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#0a0518';
    ctx.fillRect(0, 470, 960, 70);

    const walkX = Math.sin(this.frame * 0.015) * 30;
    const bob = Math.abs(Math.sin(this.frame * 0.18)) * 6;
    ctx.font = '64px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🦖', 130 + walkX, 455 - bob);
    const eggBounce = Math.abs(Math.sin(this.frame * 0.12)) * 14;
    ctx.font = '40px sans-serif';
    ctx.fillText('🥚', 830, 460 - eggBounce);

    for (let i = 0; i < 6; i++) {
      const sx = 200 + i * 110 + Math.sin(this.frame * 0.05 + i) * 8;
      const sy = 90 + Math.cos(this.frame * 0.06 + i * 2) * 12;
      const sa = 0.5 + 0.5 * Math.sin(this.frame * 0.1 + i);
      ctx.fillStyle = `rgba(255, 240, 150, ${sa})`;
      ctx.font = '22px sans-serif';
      ctx.fillText('✨', sx, sy);
    }

    const titleBob = Math.sin(this.frame * 0.06) * 5;
    const hue = (this.frame * 1.5) % 360;
    this.drawGlowText(ctx, "BENJI'S", 480, 130 + titleBob, 72, '#fff', `hsl(${hue}, 100%, 60%)`);
    this.drawGlowText(ctx, 'DINOSAUR ADVENTURE', 480, 200 + titleBob, 44, '#ffe14a', '#ff6b35');

    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🥚 Collect eggs!   🦖 Stomp baddies!   🌋 5 worlds + 👑 boss!', 480, 252);

    // High score
    if (highScore > 0) {
      ctx.fillStyle = '#f1c40f';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText('🏆 HIGH SCORE: ' + highScore, 480, 278);
    }

    this.drawPanel(ctx, 180, 295, 600, 110, 'rgba(25,30,60,0.92)', 'rgba(45,30,80,0.92)', '#f1c40f');
    ctx.fillStyle = '#f1c40f';
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText('🎮  HOW TO PLAY', 480, 318);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText('← →  MOVE       ↑ / SPACE  JUMP (twice = flutter!)       SHIFT  DASH', 480, 345);
    ctx.fillStyle = '#7fffd4';
    ctx.font = '14px sans-serif';
    ctx.fillText('X  fire breath (when picked up)   •   ESC  pause   •   M  mute', 480, 370);
    ctx.fillStyle = '#bbb';
    ctx.font = '13px sans-serif';
    ctx.fillText('Jump on baddies to STOMP them! 🦖💥', 480, 392);

    this.drawPulseButton(ctx, '▶  PRESS ENTER TO START  ◀', 480, 445);
  },

  // ---- GAME OVER 💀 ----
  drawGameOver(ctx, score, highScore) {
    this.enterScene('gameOver');
    this.frame++;

    ctx.fillStyle = 'rgba(0,0,0,0.72)';
    ctx.fillRect(0, 0, 960, 540);
    const rg = ctx.createRadialGradient(480, 270, 100, 480, 270, 520);
    rg.addColorStop(0, 'rgba(140,20,20,0.35)');
    rg.addColorStop(1, 'rgba(30,0,0,0.9)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, 960, 540);

    const shakeAmt = Math.max(0, 30 - this.frame) * 0.4;
    const sx = (Math.random() - 0.5) * shakeAmt;
    const sy = (Math.random() - 0.5) * shakeAmt;
    ctx.save();
    ctx.translate(sx, sy);

    this.drawPanel(ctx, 130, 100, 700, 360, '#380a14', '#7a1722', '#e74c3c');

    const pulse = 1 + 0.04 * Math.sin(this.frame * 0.18);
    this.drawGlowText(ctx, '💀  GAME OVER  💀', 480, 160, 50 * pulse, '#ff5a5a', '#c0392b');

    const sadBob = Math.sin(this.frame * 0.08) * 3;
    ctx.font = '70px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('😢🦖', 480, 240 + sadBob);

    ctx.font = '34px sans-serif';
    ctx.fillStyle = '#fff';
    ctx.fillText('💔   💔   💔', 480, 310);

    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('FINAL SCORE', 480, 350);
    this.drawGlowText(ctx, score.toString(), 480, 388, 38, '#f1c40f', '#e67e22');

    if (highScore > 0) {
      ctx.fillStyle = '#f1c40f';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText('🏆 HIGH SCORE: ' + highScore, 480, 430);
    }

    ctx.restore();

    this.drawPulseButton(ctx, '🔄  PRESS ENTER TO TRY AGAIN', 480, 500);
  },

  // ---- LEVEL COMPLETE 🎉 ----
  drawLevelComplete(ctx, level, score, stars = 3, collectedEggs = 0, totalEggs = 0, earnedLife = false) {
    if (this.enterScene('levelComplete')) {
      this.spawnConfetti(stars === 3 ? 120 : stars === 2 ? 70 : 40);
    }
    this.frame++;

    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, 0, 960, 540);

    this.drawPanel(ctx, 130, 100, 700, 340, '#0f3d2a', '#1e7e4f', '#2ecc71');

    if (this.frame % 8 === 0) this.spawnConfetti(4);
    this.updateAndDrawConfetti(ctx);

    const bob = Math.sin(this.frame * 0.1) * 5;
    this.drawGlowText(ctx, '🎉  LEVEL COMPLETE!  🎉', 480, 160 + bob, 44, '#2ecc71', '#27ae60');

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < 3; i++) {
      const stx = 380 + i * 100;
      const earned = i < stars;
      // Stars POP IN one at a time
      const popDelay = i * 18;
      const popK = Math.max(0, Math.min(1, (this.frame - popDelay) / 20));
      if (popK <= 0) continue;
      const popScale = 1.4 * popK - 0.4 * Math.max(0, popK - 0.8) * 2;
      const sty = 245 + (earned ? Math.sin(this.frame * 0.12 + i * 0.6) * 8 : 0);
      ctx.save();
      ctx.translate(stx, sty);
      ctx.scale(popScale, popScale);
      if (earned) {
        ctx.shadowColor = '#f1c40f';
        ctx.shadowBlur = 24;
        ctx.font = '60px sans-serif';
        ctx.fillText('⭐', 0, 0);
      } else {
        ctx.globalAlpha = 0.25;
        ctx.font = '54px sans-serif';
        ctx.fillText('☆', 0, 0);
      }
      ctx.restore();
    }

    ctx.fillStyle = '#fff';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('You beat ' + level.name + '!', 480, 315);

    if (totalEggs > 0) {
      ctx.fillStyle = stars === 3 ? '#f1c40f' : 'rgba(255,255,255,0.85)';
      ctx.font = 'bold 18px sans-serif';
      const msg = stars === 3
        ? `🥚 PERFECT!  All ${totalEggs} eggs collected!`
        : `🥚 ${collectedEggs} / ${totalEggs} eggs collected`;
      ctx.fillText(msg, 480, 350);
    }

    // 🦖 PERFECT-CLEAR BONUS — extra life rendered with a pulsing red glow
    if (earnedLife) {
      const lifePulse = 1 + 0.08 * Math.sin(this.frame * 0.25);
      ctx.save();
      ctx.shadowColor = '#e74c3c';
      ctx.shadowBlur = 22 * lifePulse;
      ctx.fillStyle = '#ff5a5a';
      ctx.font = `bold ${20 * lifePulse}px sans-serif`;
      ctx.fillText('❤️ +1 EXTRA LIFE!', 480, 378);
      ctx.restore();
    }

    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('SCORE', 480, earnedLife ? 405 : 385);
    this.drawGlowText(ctx, score.toString(), 480, earnedLife ? 438 : 420, 28, '#f1c40f', '#e67e22');

    this.drawPulseButton(ctx, '▶  PRESS ENTER FOR NEXT WORLD  ▶', 480, 490);
  },

  // ---- YOU WIN! 🏆 ----
  drawWin(ctx, score, highScore) {
    if (this.enterScene('win')) {
      this.spawnConfetti(220);
    }
    this.frame++;

    const sky = ctx.createLinearGradient(0, 0, 0, 540);
    sky.addColorStop(0, '#f39c12');
    sky.addColorStop(0.5, '#e67e22');
    sky.addColorStop(1, '#c0392b');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 960, 540);

    this.drawStarfield(ctx);
    if (this.frame % 4 === 0) this.spawnConfetti(6);
    this.updateAndDrawConfetti(ctx);

    ctx.save();
    ctx.translate(480, 160);
    ctx.rotate(this.frame * 0.005);
    for (let i = 0; i < 12; i++) {
      ctx.rotate(Math.PI / 6);
      ctx.fillStyle = 'rgba(255, 240, 120, 0.18)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-30, -400);
      ctx.lineTo(30, -400);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    const trophyBob = Math.sin(this.frame * 0.1) * 10;
    ctx.font = '110px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🏆', 480, 150 + trophyBob);

    const hue = (this.frame * 3) % 360;
    this.drawGlowText(ctx, 'YOU WIN!', 480, 260, 80, '#fff', `hsl(${hue}, 100%, 60%)`);
    this.drawGlowText(ctx, '👑 KING REX DEFEATED!', 480, 320, 22, '#fff14a', '#e67e22');

    ctx.font = '36px sans-serif';
    ctx.fillText('🦖   🦕   🥚   🦖   🦕', 480, 365);

    ctx.fillStyle = '#fff';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('FINAL SCORE', 480, 400);
    this.drawGlowText(ctx, score.toString(), 480, 435, 32, '#fff', '#f1c40f');

    if (highScore > 0 && score >= highScore) {
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText('🏆 NEW HIGH SCORE! 🏆', 480, 470);
    } else if (highScore > 0) {
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText('Best: ' + highScore, 480, 470);
    }

    this.drawPulseButton(ctx, '🎮  PRESS ENTER TO PLAY AGAIN  🎮', 480, 510);
  },
};
