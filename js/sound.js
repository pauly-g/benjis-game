// sound.js — Makes BEEPS, BOOPS, and now MUSIC with the Web Audio API 🔊🎵
//
// SFX: short oscillator tones with pitch sweeps + volume envelopes (no files).
// MUSIC: short procedural loops per world theme — also generated on the fly
//        from Web Audio, so we still don't need any sound files.
//
// Mute toggle: Sound.toggleMute() / Sound.muted. UI shows a 🔇/🔊 button.

const Sound = {
  ctx: null,
  muted: false,
  music: null,            // active music session { kind, schedule, gain, ... }
  currentMusicKind: null, // which track is playing (or null)

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC();
    // Master gain so mute can ramp smoothly without popping
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 1;
    this.masterGain.connect(this.ctx.destination);
  },

  toggleMute() {
    this.muted = !this.muted;
    if (!this.ctx) return;
    const target = this.muted ? 0 : 1;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.linearRampToValueAtTime(target, now + 0.12);
  },

  // Resume the AudioContext on first user interaction (browsers gate audio
  // start on a gesture). Call once we know there's been one (e.g. ENTER on title).
  ensureRunning() {
    this.init();
    if (this.ctx.state === 'suspended') this.ctx.resume();
  },

  // ---- One-shot SFX ----
  play(name, opts = {}) {
    this.init();
    if (this.ctx.state === 'suspended') this.ctx.resume();

    // Game over plays a real audio file in addition to the beep
    if (name === 'gameOver') {
      if (!this.gameOverAudio) {
        this.gameOverAudio = new Audio('Game%20Over.m4a');
        this.gameOverAudio.volume = 0.8;
      }
      this.gameOverAudio.muted = this.muted;
      this.gameOverAudio.currentTime = 0;
      this.gameOverAudio.play().catch(() => {});
    }

    const ctx = this.ctx;
    const now = ctx.currentTime;

    const recipes = {
      jump:           { type: 'square',   freq: [400, 800],   dur: 0.12, vol: 0.15 },
      doubleJump:     { type: 'square',   freq: [600, 1200],  dur: 0.14, vol: 0.15 },
      dash:           { type: 'sawtooth', freq: [220, 700],   dur: 0.15, vol: 0.15 },
      collect:        { type: 'triangle', freq: [900, 1700],  dur: 0.18, vol: 0.20 },
      hit:            { type: 'square',   freq: [300, 80],    dur: 0.30, vol: 0.20 },
      levelComplete:  { type: 'triangle', freq: [600, 1400],  dur: 0.40, vol: 0.20 },
      win:            { type: 'triangle', freq: [800, 1800],  dur: 0.80, vol: 0.25 },
      gameOver:       { type: 'sawtooth', freq: [220, 60],    dur: 0.60, vol: 0.20 },
      hatch:          { type: 'sawtooth', freq: [180, 60],    dur: 0.55, vol: 0.25 },
      tick:           { type: 'square',   freq: [1200, 900],  dur: 0.06, vol: 0.10 },
      fireballCharge: { type: 'sine',     freq: [120, 280],   dur: 0.45, vol: 0.06 },
      fireballPop:    { type: 'triangle', freq: [200, 500],   dur: 0.15, vol: 0.10 },
      fireballSplash: { type: 'sawtooth', freq: [400, 120],   dur: 0.18, vol: 0.08 },
      // 💥 New SFX for the 10/10 platformer phases
      stomp:          { type: 'square',   freq: [600, 200],   dur: 0.10, vol: 0.18 },
      spring:         { type: 'sine',     freq: [400, 1800],  dur: 0.22, vol: 0.18 },
      checkpoint:     { type: 'triangle', freq: [700, 1400],  dur: 0.35, vol: 0.18 },
      powerUp:        { type: 'triangle', freq: [500, 1800],  dur: 0.45, vol: 0.18 },
      shieldBreak:    { type: 'square',   freq: [900, 200],   dur: 0.20, vol: 0.18 },
      bossSlam:       { type: 'sawtooth', freq: [180, 40],    dur: 0.35, vol: 0.18 },
      bossRoar:       { type: 'sawtooth', freq: [120, 280],   dur: 0.50, vol: 0.20 },
      bossHit:        { type: 'square',   freq: [800, 100],   dur: 0.18, vol: 0.22 },
      bossDefeat:     { type: 'sawtooth', freq: [220, 60],    dur: 1.20, vol: 0.25 },
      fireShoot:      { type: 'sawtooth', freq: [500, 200],   dur: 0.12, vol: 0.15 },
      footstep:       { type: 'square',   freq: [180, 130],   dur: 0.04, vol: 0.06 },
      enemyDefeat:    { type: 'triangle', freq: [300, 80],    dur: 0.18, vol: 0.12 },
      pause:          { type: 'sine',     freq: [600, 300],   dur: 0.08, vol: 0.12 },
    };
    const r = recipes[name] || recipes.jump;

    // Jump pitch jitter — same SFX, slightly different pitch each time
    const jitter = opts.jitter ?? (name === 'jump' || name === 'doubleJump' || name === 'footstep' ? 0.08 : 0);
    const m = jitter ? (1 - jitter + Math.random() * jitter * 2) : 1;

    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.connect(g);
    g.connect(this.masterGain);

    o.type = r.type;
    o.frequency.setValueAtTime(r.freq[0] * m, now);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, r.freq[1] * m), now + r.dur);
    g.gain.setValueAtTime(r.vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + r.dur);

    o.start(now);
    o.stop(now + r.dur);
  },

  // ---- Procedural music loops (one per world) ----
  //
  // Each loop is a tiny scheduler that arms the NEXT bar's notes on the audio
  // clock. Browsers like everything pre-scheduled, so we look ahead ~250ms.
  startMusic(kind) {
    this.init();
    if (this.ctx.state === 'suspended') this.ctx.resume();
    if (this.currentMusicKind === kind) return;
    this.stopMusic();
    this.currentMusicKind = kind;
    const session = this._buildMusic(kind);
    if (!session) return;
    this.music = session;
    session.start();
  },

  stopMusic() {
    if (this.music && this.music.stop) this.music.stop();
    this.music = null;
    this.currentMusicKind = null;
  },

  _buildMusic(kind) {
    const ctx = this.ctx;
    const master = this.ctx.createGain();
    master.gain.value = 0.0001;
    master.connect(this.masterGain);
    // Fade in
    master.gain.linearRampToValueAtTime(0.18, ctx.currentTime + 1.5);

    // World-specific patterns. Each pattern is { tempo, bar: [{step, note, type, dur}] }
    // Notes are midi-style numbers; step is 16th in the bar (0..15).
    const PATTERNS = {
      // Jungle — bouncy major mallet with a syncopated bassline
      jungle: {
        tempo: 110,
        scale: [60, 62, 64, 67, 69, 72],
        bar: [
          { step: 0,  note: 60, type: 'triangle', dur: 0.2 },
          { step: 2,  note: 67, type: 'triangle', dur: 0.2 },
          { step: 4,  note: 64, type: 'triangle', dur: 0.2 },
          { step: 6,  note: 72, type: 'triangle', dur: 0.2 },
          { step: 8,  note: 67, type: 'triangle', dur: 0.2 },
          { step: 10, note: 69, type: 'triangle', dur: 0.2 },
          { step: 12, note: 64, type: 'triangle', dur: 0.2 },
          { step: 14, note: 67, type: 'triangle', dur: 0.2 },
          // Bass (octave-down sine)
          { step: 0,  note: 36, type: 'sine', dur: 0.35, vol: 0.18 },
          { step: 8,  note: 43, type: 'sine', dur: 0.35, vol: 0.18 },
        ],
      },
      // Volcano — minor, driving march
      volcano: {
        tempo: 120,
        bar: [
          { step: 0,  note: 48, type: 'sawtooth', dur: 0.18, vol: 0.10 },
          { step: 4,  note: 50, type: 'sawtooth', dur: 0.18, vol: 0.10 },
          { step: 8,  note: 51, type: 'sawtooth', dur: 0.18, vol: 0.10 },
          { step: 12, note: 53, type: 'sawtooth', dur: 0.18, vol: 0.10 },
          { step: 0,  note: 36, type: 'square',   dur: 0.30, vol: 0.12 },
          { step: 6,  note: 36, type: 'square',   dur: 0.20, vol: 0.10 },
          { step: 10, note: 38, type: 'square',   dur: 0.30, vol: 0.12 },
        ],
      },
      // Ice Age — gentle twinkles
      iceage: {
        tempo: 90,
        bar: [
          { step: 0,  note: 72, type: 'triangle', dur: 0.3, vol: 0.10 },
          { step: 3,  note: 76, type: 'triangle', dur: 0.3, vol: 0.10 },
          { step: 6,  note: 79, type: 'triangle', dur: 0.3, vol: 0.10 },
          { step: 9,  note: 76, type: 'triangle', dur: 0.3, vol: 0.10 },
          { step: 12, note: 72, type: 'triangle', dur: 0.3, vol: 0.10 },
          { step: 0,  note: 48, type: 'sine',     dur: 0.6, vol: 0.10 },
          { step: 8,  note: 50, type: 'sine',     dur: 0.6, vol: 0.10 },
        ],
      },
      // Desert — lazy minor pent
      desert: {
        tempo: 95,
        bar: [
          { step: 0,  note: 57, type: 'sine',     dur: 0.4, vol: 0.10 },
          { step: 4,  note: 60, type: 'sine',     dur: 0.4, vol: 0.10 },
          { step: 8,  note: 62, type: 'sine',     dur: 0.4, vol: 0.10 },
          { step: 12, note: 64, type: 'sine',     dur: 0.4, vol: 0.10 },
          { step: 0,  note: 33, type: 'triangle', dur: 0.7, vol: 0.12 },
          { step: 8,  note: 36, type: 'triangle', dur: 0.7, vol: 0.12 },
        ],
      },
      // Sky — airy ascending arpeggio
      sky: {
        tempo: 130,
        bar: [
          { step: 0,  note: 67, type: 'sine', dur: 0.18, vol: 0.10 },
          { step: 2,  note: 72, type: 'sine', dur: 0.18, vol: 0.10 },
          { step: 4,  note: 76, type: 'sine', dur: 0.18, vol: 0.10 },
          { step: 6,  note: 79, type: 'sine', dur: 0.18, vol: 0.10 },
          { step: 8,  note: 76, type: 'sine', dur: 0.18, vol: 0.10 },
          { step: 10, note: 72, type: 'sine', dur: 0.18, vol: 0.10 },
          { step: 12, note: 79, type: 'sine', dur: 0.18, vol: 0.10 },
          { step: 14, note: 84, type: 'sine', dur: 0.18, vol: 0.10 },
          { step: 0,  note: 43, type: 'triangle', dur: 0.5, vol: 0.10 },
          { step: 8,  note: 48, type: 'triangle', dur: 0.5, vol: 0.10 },
        ],
      },
    };
    const pat = PATTERNS[kind];
    if (!pat) return null;

    const stepDur = 60 / pat.tempo / 4;  // 16th-note duration in seconds
    const barDur = stepDur * 16;

    let nextBarTime = ctx.currentTime + 0.1;
    let stopped = false;
    let timerHandle = null;

    const noteToFreq = (n) => 440 * Math.pow(2, (n - 69) / 12);
    const scheduleBar = (barStart) => {
      for (const e of pat.bar) {
        const t = barStart + e.step * stepDur;
        const dur = e.dur;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.connect(g); g.connect(master);
        o.type = e.type;
        o.frequency.setValueAtTime(noteToFreq(e.note), t);
        const vol = e.vol ?? 0.12;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.start(t);
        o.stop(t + dur + 0.05);
      }
    };

    const tick = () => {
      if (stopped) return;
      // Schedule any bars that fall within the next ~400ms
      while (nextBarTime < ctx.currentTime + 0.4) {
        scheduleBar(nextBarTime);
        nextBarTime += barDur;
      }
      timerHandle = setTimeout(tick, 150);
    };

    return {
      gain: master,
      start: () => { tick(); },
      stop: () => {
        stopped = true;
        if (timerHandle) clearTimeout(timerHandle);
        const now = ctx.currentTime;
        master.gain.cancelScheduledValues(now);
        master.gain.linearRampToValueAtTime(0.0001, now + 0.4);
        setTimeout(() => master.disconnect(), 600);
      },
    };
  },
};
