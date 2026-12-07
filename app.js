/* ==========================================================================
   GRIEF // TURING WAVE SIMULATOR — GEOMETRY DASH
   Motor Formal MT + Motor 60FPS Wave/Cubos + Audio Sintetizado GRIEF (5s) + FX
   ========================================================================== */

'use strict';

function createDefaultZeroNOneNConfig() {
  return {
    label: 'L = {0ⁿ1ⁿ | n ≥ 1}',
    states: ['q0', 'q1', 'q2', 'q3', 'q_accept', 'q_reject'],
    inputAlphabet: ['0', '1'],
    tapeAlphabet: ['0', '1', 'X', 'Y', 'B'],
    blankSymbol: 'B',
    initialState: 'q0',
    acceptStates: ['q_accept'],
    rejectStates: ['q_reject'],
    transitions: [
      { from: 'q0', read: '0', to: 'q1', write: 'X', dir: 'R' },
      { from: 'q0', read: 'Y', to: 'q3', write: 'Y', dir: 'R' },
      { from: 'q0', read: '1', to: 'q_reject', write: '1', dir: 'S' },
      { from: 'q0', read: 'B', to: 'q_reject', write: 'B', dir: 'S' },

      { from: 'q1', read: '0', to: 'q1', write: '0', dir: 'R' },
      { from: 'q1', read: 'Y', to: 'q1', write: 'Y', dir: 'R' },
      { from: 'q1', read: '1', to: 'q2', write: 'Y', dir: 'L' },
      { from: 'q1', read: 'B', to: 'q_reject', write: 'B', dir: 'S' },

      { from: 'q2', read: '0', to: 'q2', write: '0', dir: 'L' },
      { from: 'q2', read: 'Y', to: 'q2', write: 'Y', dir: 'L' },
      { from: 'q2', read: 'X', to: 'q0', write: 'X', dir: 'R' },

      { from: 'q3', read: 'Y', to: 'q3', write: 'Y', dir: 'R' },
      { from: 'q3', read: 'B', to: 'q_accept', write: 'B', dir: 'S' },
      { from: 'q3', read: '0', to: 'q_reject', write: '0', dir: 'S' },
      { from: 'q3', read: '1', to: 'q_reject', write: '1', dir: 'S' }
    ]
  };
}

function escapeHTML(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDirection(dir) {
  if (dir === 'L') return 'Izquierda [L] ←';
  if (dir === 'R') return 'Derecha [R] →';
  if (dir === 'S') return 'Neutro [S] •';
  return 'Sin desplazamiento';
}

/* ==========================================================================
   0. MOTOR DE AUDIO WEB AUDIO API (MÚSICA EN BUCLE AUTOMÁTICO + MUERTE + GANAR)
   ========================================================================== */

class GriefAudioEngine {
  constructor() {
    this.ctx = null;
    this.musicBus = null;
    this.enabled = true;
    this.loopTimer = null;
    this.loopRunning = false;
    this.nextStepTime = 0;
    this.currentStep = 0;
    this.stepDur = 0.1; // 150 BPM (semicorcheas)
    this.onMusicStateChange = () => {};
  }

  ensureContext() {
    if (!this.enabled) return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 0.22;
      this.musicBus.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
    if (!this.enabled) {
      this.stopMusicLoop();
    } else {
      this.startMusicLoop();
    }
  }

  /**
   * Inicia la música en bucle continuo estilo GRIEF (se repite infinitamente).
   */
  startMusicLoop() {
    if (!this.enabled || this.loopRunning) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.loopRunning = true;
    this.nextStepTime = ctx.currentTime + 0.05;
    this.onMusicStateChange(true);

    this.loopTimer = setInterval(() => {
      if (!this.enabled || !this.ctx || !this.loopRunning) return;
      if (this.ctx.state === 'suspended') return;
      // Programar con lookahead de 180ms para bucle 100% estable sin saltos
      while (this.nextStepTime < this.ctx.currentTime + 0.18) {
        this.scheduleMusicStep(this.currentStep, this.nextStepTime);
        this.nextStepTime += this.stepDur;
        this.currentStep = (this.currentStep + 1) % 64;
      }
    }, 40);
  }

  stopMusicLoop() {
    if (this.loopTimer) {
      clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
    this.loopRunning = false;
    this.onMusicStateChange(false);
  }

  /**
   * Baja momentáneamente el volumen del bucle para que resalte el sonido de Muerte o Victoria.
   */
  duckMusic(seconds = 1.2) {
    if (!this.ctx || !this.musicBus) return;
    const now = this.ctx.currentTime;
    this.musicBus.gain.cancelScheduledValues(now);
    this.musicBus.gain.setValueAtTime(this.musicBus.gain.value, now);
    this.musicBus.gain.linearRampToValueAtTime(0.03, now + 0.05);
    this.musicBus.gain.setValueAtTime(0.03, now + seconds * 0.72);
    this.musicBus.gain.linearRampToValueAtTime(0.22, now + seconds);
  }

  scheduleMusicStep(step, t) {
    const ctx = this.ctx;
    const out = this.musicBus;
    if (!ctx || !out) return;

    // Patrón de 64 pasos (Do menor armónico, vibra Stalemate / GRIEF frenética)
    const arpA = [
      261.63, 311.13, 392.00, 415.30, 392.00, 311.13, 246.94, 311.13,
      261.63, 311.13, 392.00, 493.88, 523.25, 493.88, 392.00, 311.13
    ];
    const arpB = [
      523.25, 493.88, 415.30, 392.00, 311.13, 392.00, 415.30, 493.88,
      523.25, 622.25, 523.25, 493.88, 415.30, 392.00, 311.13, 246.94
    ];
    const bassRoots = [65.41, 65.41, 51.91, 61.74, 65.41, 77.78, 51.91, 61.74];
    const isDrop = step >= 32;

    // 1. Arpegio / Lead oscuro intenso
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = isDrop ? 'sawtooth' : 'triangle';
    const note = isDrop ? arpB[step % 16] : arpA[step % 16];
    osc.frequency.setValueAtTime(note, t);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(isDrop ? 2700 : 1850, t);
    filter.frequency.exponentialRampToValueAtTime(480, t + this.stepDur * 0.92);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(isDrop ? 0.25 : 0.2, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t + this.stepDur * 0.94);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    osc.start(t);
    osc.stop(t + this.stepDur);

    // 2. Kick pesado 4-on-the-floor
    if (step % 4 === 0) {
      const kick = ctx.createOscillator();
      const kGain = ctx.createGain();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(150, t);
      kick.frequency.exponentialRampToValueAtTime(34, t + 0.13);
      kGain.gain.setValueAtTime(0.72, t);
      kGain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      kick.connect(kGain);
      kGain.connect(out);
      kick.start(t);
      kick.stop(t + 0.16);
    }

    // 3. Snare / Hi-hat crujiente en contratiempo
    if (step % 4 === 2) {
      this.scheduleHiHat(t, isDrop ? 0.13 : 0.07);
    }

    // 4. Bajo Reese distorsionado cada 8 pasos
    if (step % 8 === 0) {
      const root = bassRoots[Math.floor(step / 8) % bassRoots.length];
      const bOsc = ctx.createOscillator();
      const bFilter = ctx.createBiquadFilter();
      const bGain = ctx.createGain();
      bOsc.type = 'sawtooth';
      bOsc.frequency.setValueAtTime(root, t);
      bFilter.type = 'lowpass';
      bFilter.frequency.setValueAtTime(320, t);
      bFilter.frequency.linearRampToValueAtTime(720, t + 0.35);
      bFilter.frequency.linearRampToValueAtTime(210, t + 0.76);
      bGain.gain.setValueAtTime(0.001, t);
      bGain.gain.linearRampToValueAtTime(0.36, t + 0.03);
      bGain.gain.exponentialRampToValueAtTime(0.001, t + 0.78);
      bOsc.connect(bFilter);
      bFilter.connect(bGain);
      bGain.connect(out);
      bOsc.start(t);
      bOsc.stop(t + 0.8);
    }
  }

  scheduleHiHat(t, vol) {
    const ctx = this.ctx;
    const out = this.musicBus;
    if (!ctx || !out) return;
    const len = Math.floor(ctx.sampleRate * 0.045);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 5500;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
    src.connect(hp);
    hp.connect(g);
    g.connect(out);
    src.start(t);
  }

  playUiClick() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(560, now);
    osc.frequency.exponentialRampToValueAtTime(210, now + 0.045);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  playStepClick(modified = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = modified ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(modified ? 820 : 440, now);
    osc.frequency.exponentialRampToValueAtTime(modified ? 1240 : 300, now + 0.055);
    gain.gain.setValueAtTime(modified ? 0.1 : 0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  playCubePop() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.15);
    oGain.gain.setValueAtTime(0.18, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(oGain);
    oGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);

    this.playNoiseBurst(0.16, 1700, 0.16);
  }

  /**
   * SONIDO DE MUERTE (CRASH!) potente estilo Geometry Dash
   */
  playCrash() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.duckMusic(1.35);
    const now = ctx.currentTime;

    // 1. Sub-impacto explosivo profundo
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sawtooth';
    sub.frequency.setValueAtTime(210, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + 0.48);
    subGain.gain.setValueAtTime(0.38, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.55);

    // 2. Caída metálica disonante tipo "shatter / death"
    const crunch = ctx.createOscillator();
    const cGain = ctx.createGain();
    crunch.type = 'square';
    crunch.frequency.setValueAtTime(420, now);
    crunch.frequency.exponentialRampToValueAtTime(48, now + 0.28);
    cGain.gain.setValueAtTime(0.22, now);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    crunch.connect(cGain);
    cGain.connect(ctx.destination);
    crunch.start(now);
    crunch.stop(now + 0.32);

    // 3. Estallido de ruido filtrado grueso
    this.playNoiseBurst(0.46, 1300, 0.34);
  }

  /**
   * SONIDO DE GANAR (LEVEL COMPLETE!) épico estilo Geometry Dash
   */
  playVictory() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.duckMusic(1.85);
    const now = ctx.currentTime;

    // Arpegio ascendente brillante (C5 -> E5 -> G5 -> B5 -> C6 -> E6)
    const arpeggio = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51];
    arpeggio.forEach((freq, i) => {
      const t = now + i * 0.068;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.24, t + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.58);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.6);
    });

    // Acorde triunfal final con shimmer cristalino
    const chordTime = now + 0.36;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(3400, chordTime);
      filter.frequency.exponentialRampToValueAtTime(900, chordTime + 0.95);
      osc.frequency.setValueAtTime(freq, chordTime);
      gain.gain.setValueAtTime(0.001, chordTime);
      gain.gain.linearRampToValueAtTime(0.11, chordTime + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, chordTime + 1.0);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(chordTime);
      osc.stop(chordTime + 1.05);
    });
  }

  playNoiseBurst(duration, cutoffHz, volume) {
    const ctx = this.ctx;
    if (!ctx) return;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoffHz;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();
  }
}

/* ==========================================================================
   0.5 FONDO GLOBAL 60FPS: CUBOS WIREFRAME, LÁSERES Y PULSOS BPM EN TODA LA WEB
   ========================================================================== */

class GlobalGriefBackdrop {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.width = 0;
    this.height = 0;
    this.cubes = [];
    this.lasers = [];
    this.phase = 0;
    this.overdrive = false;

    if (this.ctx) {
      this.resize();
      this.seed();
      window.addEventListener('resize', () => this.resize());
      requestAnimationFrame(() => this.renderLoop());
    }
  }

  setOverdrive(active) {
    this.overdrive = Boolean(active);
  }

  resize() {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = this.width;
    this.canvas.height = this.height;
  }

  seed() {
    this.cubes = [];
    for (let i = 0; i < 16; i++) {
      this.cubes.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        size: 18 + Math.random() * 44,
        vx: -(0.35 + Math.random() * 0.9),
        vy: (Math.random() - 0.5) * 0.45,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.025,
        red: Math.random() < 0.72
      });
    }
    this.lasers = [];
    for (let i = 0; i < 7; i++) {
      this.lasers.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        len: 120 + Math.random() * 240,
        speed: 3 + Math.random() * 5,
        alpha: 0.14 + Math.random() * 0.2
      });
    }
  }

  renderLoop() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);
    this.phase += this.overdrive ? 0.16 : 0.05;
    const pulse = (Math.sin(this.phase) + 1) * 0.5;
    const mul = this.overdrive ? 2.6 : 1;

    // Rayos láser diagonales cruzando el fondo
    ctx.save();
    for (const l of this.lasers) {
      l.x -= l.speed * mul;
      l.y += l.speed * 0.35 * mul;
      if (l.x < -l.len || l.y > this.height + l.len) {
        l.x = this.width + Math.random() * 220;
        l.y = Math.random() * this.height * 0.7;
      }
      ctx.strokeStyle = `rgba(255, 30, 39, ${l.alpha * (this.overdrive ? 1.8 : 0.85)})`;
      ctx.lineWidth = this.overdrive ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(l.x, l.y);
      ctx.lineTo(l.x + l.len, l.y - l.len * 0.35);
      ctx.stroke();
    }
    ctx.restore();

    // Cubos wireframe giratorios flotando detrás de la interfaz
    for (const c of this.cubes) {
      c.x += c.vx * mul;
      c.y += c.vy * mul;
      c.rot += c.rotSpeed * mul;
      if (c.x < -80) { c.x = this.width + 60; c.y = Math.random() * this.height; }
      if (c.y < -80) c.y = this.height + 60;
      if (c.y > this.height + 80) c.y = -60;

      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      const s = c.size * (1 + pulse * (this.overdrive ? 0.14 : 0.04));
      ctx.strokeStyle = c.red
        ? `rgba(255, 30, 39, ${this.overdrive ? 0.28 : 0.13})`
        : `rgba(255, 255, 255, ${this.overdrive ? 0.18 : 0.08})`;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-s / 2, -s / 2, s, s);
      ctx.strokeRect(-s * 0.28, -s * 0.28, s * 0.56, s * 0.56);
      ctx.restore();
    }

    requestAnimationFrame(() => this.renderLoop());
  }
}

/* ==========================================================================
   1. MOTOR FORMAL DE MÁQUINA DE TURING M = (Q, Σ, Γ, δ, q0, B, F)
   ========================================================================== */

class TuringMachine {
  constructor(config) {
    this.loadConfig(config);
    this.originalInput = '0011';
    this.tape = new Map();
    this.headIndex = 0;
    this.currentState = this.initialState;
    this.stepCount = 0;
    this.status = 'ready';
    this.haltReason = '';
    this.lastStep = null;
    this.activeRuleIndex = -1;
    this.history = [];
    this.loadInput(this.originalInput);
  }

  loadConfig(config) {
    this.label = config.label || 'Máquina Personalizada';
    this.states = [...config.states];
    this.inputAlphabet = [...config.inputAlphabet];
    this.tapeAlphabet = [...config.tapeAlphabet];
    this.blankSymbol = config.blankSymbol;
    this.initialState = config.initialState;
    this.acceptStates = [...config.acceptStates];
    this.rejectStates = [...config.rejectStates];
    this.transitions = config.transitions.map((t) => ({ ...t }));
  }

  validateInput(str) {
    if (str === '') return { valid: true, invalidSymbols: [] };
    const invalid = new Set();
    for (const ch of Array.from(str)) {
      if (!this.inputAlphabet.includes(ch)) invalid.add(ch);
    }
    return { valid: invalid.size === 0, invalidSymbols: Array.from(invalid) };
  }

  loadInput(str) {
    this.originalInput = str;
    this.tape = new Map();
    Array.from(str).forEach((ch, idx) => {
      if (ch !== this.blankSymbol) this.tape.set(idx, ch);
    });

    this.headIndex = 0;
    this.currentState = this.initialState;
    this.stepCount = 0;
    this.status = 'ready';
    this.haltReason = '';
    this.lastStep = null;
    this.activeRuleIndex = -1;
    this.history = [];

    if (this.acceptStates.includes(this.currentState)) {
      this.status = 'accepted';
      this.haltReason = `El estado inicial (${this.currentState}) es de aceptación.`;
    } else if (this.rejectStates.includes(this.currentState)) {
      this.status = 'rejected';
      this.haltReason = `El estado inicial (${this.currentState}) es de rechazo.`;
    }
  }

  reset() {
    this.loadInput(this.originalInput);
  }

  readSymbol(index = this.headIndex) {
    return this.tape.has(index) ? this.tape.get(index) : this.blankSymbol;
  }

  writeSymbol(index, symbol) {
    if (symbol === this.blankSymbol) this.tape.delete(index);
    else this.tape.set(index, symbol);
  }

  findTransition(state, symbol) {
    for (let i = 0; i < this.transitions.length; i++) {
      const rule = this.transitions[i];
      if (rule.from === state && rule.read === symbol) {
        return { rule, index: i };
      }
    }
    return null;
  }

  isHalted() {
    return this.status === 'accepted' || this.status === 'rejected';
  }

  estimateProgressPercent() {
    if (this.status === 'accepted') return 100;
    const n = Math.max(1, this.originalInput.length);
    const estSteps = Math.max(4, Math.round(n * n * 0.65 + n * 1.4 + 2));
    if (this.stepCount === 0) return 0;
    return Math.max(4, Math.min(96, Math.round((this.stepCount / estSteps) * 100)));
  }

  captureSnapshot() {
    let minIdx = this.headIndex;
    let maxIdx = this.headIndex;
    for (const k of this.tape.keys()) {
      if (k < minIdx) minIdx = k;
      if (k > maxIdx) maxIdx = k;
    }
    const cells = [];
    for (let i = minIdx - 1; i <= maxIdx + 1; i++) {
      cells.push({ index: i, symbol: this.readSymbol(i), isHead: i === this.headIndex });
    }
    return { cells };
  }

  step() {
    if (this.isHalted()) return { alreadyHalted: true, status: this.status };

    const prevState = this.currentState;
    const prevHead = this.headIndex;
    const readSym = this.readSymbol(prevHead);
    const match = this.findTransition(prevState, readSym);

    if (!match) {
      this.stepCount += 1;
      this.status = 'rejected';
      this.activeRuleIndex = -1;
      this.haltReason = `Transición no definida para δ(${prevState}, ${readSym}). Rechazo implícito.`;

      const record = {
        step: this.stepCount,
        fromState: prevState,
        readSymbol: readSym,
        toState: prevState,
        writeSymbol: readSym,
        direction: 'S',
        modified: false,
        prevHead,
        nextHead: prevHead,
        ruleIndex: -1,
        undefinedTransition: true,
        resultStatus: 'rejected',
        snapshot: this.captureSnapshot()
      };
      this.lastStep = record;
      this.history.push(record);
      return record;
    }

    const { rule, index } = match;
    const modified = readSym !== rule.write;
    this.writeSymbol(prevHead, rule.write);

    const delta = rule.dir === 'R' ? 1 : rule.dir === 'L' ? -1 : 0;
    const nextHead = prevHead + delta;
    this.headIndex = nextHead;
    this.currentState = rule.to;
    this.stepCount += 1;
    this.activeRuleIndex = index;

    if (this.acceptStates.includes(this.currentState)) {
      this.status = 'accepted';
      this.haltReason = `Se alcanzó el estado de aceptación (${this.currentState}) en ${this.stepCount} pasos.`;
    } else if (this.rejectStates.includes(this.currentState)) {
      this.status = 'rejected';
      this.haltReason = `Se alcanzó el estado de rechazo (${this.currentState}) en ${this.stepCount} pasos.`;
    } else if (this.status === 'ready') {
      this.status = 'paused';
    }

    const record = {
      step: this.stepCount,
      fromState: prevState,
      readSymbol: readSym,
      toState: rule.to,
      writeSymbol: rule.write,
      direction: rule.dir,
      modified,
      prevHead,
      nextHead,
      ruleIndex: index,
      undefinedTransition: false,
      resultStatus: this.status,
      snapshot: this.captureSnapshot()
    };

    this.lastStep = record;
    this.history.push(record);
    return record;
  }

  addState(name) {
    const clean = name.trim();
    if (!clean) return { ok: false, error: 'El nombre del estado no puede estar vacío.' };
    if (/\s/.test(clean)) return { ok: false, error: 'El nombre del estado no puede contener espacios.' };
    if (this.states.includes(clean)) return { ok: false, error: `El estado "${clean}" ya existe en Q.` };
    this.states.push(clean);
    this.label = 'Máquina Personalizada';
    return { ok: true };
  }

  renameState(oldName, newName) {
    const clean = newName.trim();
    if (!clean) return { ok: false, error: 'El nuevo nombre no puede estar vacío.' };
    if (/\s/.test(clean)) return { ok: false, error: 'El nombre del estado no puede contener espacios.' };
    if (clean === oldName) return { ok: true };
    if (this.states.includes(clean)) return { ok: false, error: `Ya existe el estado "${clean}".` };

    this.states = this.states.map((s) => (s === oldName ? clean : s));
    if (this.initialState === oldName) this.initialState = clean;
    this.acceptStates = this.acceptStates.map((s) => (s === oldName ? clean : s));
    this.rejectStates = this.rejectStates.map((s) => (s === oldName ? clean : s));
    this.transitions = this.transitions.map((t) => ({
      ...t,
      from: t.from === oldName ? clean : t.from,
      to: t.to === oldName ? clean : t.to
    }));
    this.label = 'Máquina Personalizada';
    this.reset();
    return { ok: true };
  }

  deleteState(name) {
    if (this.states.length <= 1) return { ok: false, error: 'Debe quedar al menos un estado en Q.' };
    this.states = this.states.filter((s) => s !== name);
    this.acceptStates = this.acceptStates.filter((s) => s !== name);
    this.rejectStates = this.rejectStates.filter((s) => s !== name);
    this.transitions = this.transitions.filter((t) => t.from !== name && t.to !== name);
    if (this.initialState === name) this.initialState = this.states[0];
    this.label = 'Máquina Personalizada';
    this.reset();
    return { ok: true };
  }

  setAlphabets(inputSyms, tapeSyms, blankSym) {
    const cleanBlank = blankSym.trim();
    if (!cleanBlank || cleanBlank.length > 2) {
      return { ok: false, error: 'El símbolo blanco (B) debe tener 1 carácter (ej. B o _).' };
    }
    const uniqueInput = Array.from(new Set(inputSyms.map((s) => s.trim()).filter(Boolean)));
    if (uniqueInput.length === 0) {
      return { ok: false, error: 'El alfabeto de entrada Σ debe tener al menos un símbolo.' };
    }
    if (uniqueInput.some((s) => s.length !== 1)) {
      return { ok: false, error: 'Cada símbolo de Σ debe tener exactamente 1 carácter.' };
    }
    if (uniqueInput.includes(cleanBlank)) {
      return { ok: false, error: `El símbolo blanco "${cleanBlank}" no puede estar en Σ.` };
    }

    const tapeSet = new Set(tapeSyms.map((s) => s.trim()).filter(Boolean));
    uniqueInput.forEach((s) => tapeSet.add(s));
    tapeSet.add(cleanBlank);
    const uniqueTape = Array.from(tapeSet);
    if (uniqueTape.some((s) => s.length > 2)) {
      return { ok: false, error: 'Los símbolos de Γ deben ser cortos (1 carácter recomendado).' };
    }

    const prevBlank = this.blankSymbol;
    this.inputAlphabet = uniqueInput;
    this.tapeAlphabet = uniqueTape;
    this.blankSymbol = cleanBlank;

    if (prevBlank !== cleanBlank && !uniqueTape.includes(prevBlank)) {
      this.transitions = this.transitions.map((t) => ({
        ...t,
        read: t.read === prevBlank ? cleanBlank : t.read,
        write: t.write === prevBlank ? cleanBlank : t.write
      }));
    }
    this.transitions = this.transitions.filter(
      (t) => uniqueTape.includes(t.read) && uniqueTape.includes(t.write)
    );
    this.label = 'Máquina Personalizada';
    if (!this.validateInput(this.originalInput).valid) this.originalInput = '';
    this.reset();
    return { ok: true };
  }

  setInitialState(st) {
    if (!this.states.includes(st)) return;
    this.initialState = st;
    this.label = 'Máquina Personalizada';
    this.reset();
  }

  toggleAcceptState(st) {
    if (!this.states.includes(st)) return;
    if (this.acceptStates.includes(st)) {
      this.acceptStates = this.acceptStates.filter((s) => s !== st);
    } else {
      this.acceptStates.push(st);
      this.rejectStates = this.rejectStates.filter((s) => s !== st);
    }
    this.label = 'Máquina Personalizada';
    this.reset();
  }

  toggleRejectState(st) {
    if (!this.states.includes(st)) return;
    if (this.rejectStates.includes(st)) {
      this.rejectStates = this.rejectStates.filter((s) => s !== st);
    } else {
      this.rejectStates.push(st);
      this.acceptStates = this.acceptStates.filter((s) => s !== st);
    }
    this.label = 'Máquina Personalizada';
    this.reset();
  }

  upsertTransition(rule, editIndex = -1) {
    const dupIdx = this.transitions.findIndex(
      (t, idx) => idx !== editIndex && t.from === rule.from && t.read === rule.read
    );
    if (editIndex >= 0 && editIndex < this.transitions.length) {
      if (dupIdx !== -1) {
        return { ok: false, error: `Conflicto determinista: ya existe δ(${rule.from}, ${rule.read}).` };
      }
      this.transitions[editIndex] = { ...rule };
      this.label = 'Máquina Personalizada';
      return { ok: true, updated: true };
    }
    if (dupIdx !== -1) {
      this.transitions[dupIdx] = { ...rule };
      this.label = 'Máquina Personalizada';
      return { ok: true, replacedExisting: true };
    }
    this.transitions.push({ ...rule });
    this.label = 'Máquina Personalizada';
    return { ok: true, created: true };
  }

  deleteTransition(idx) {
    if (idx < 0 || idx >= this.transitions.length) return;
    this.transitions.splice(idx, 1);
    if (this.activeRuleIndex === idx) this.activeRuleIndex = -1;
    else if (this.activeRuleIndex > idx) this.activeRuleIndex -= 1;
    this.label = 'Máquina Personalizada';
  }
}

/* ==========================================================================
   2. ESCENARIO <canvas> 60 FPS — GRIEF WAVE + ORBS + RELÁMPAGOS + TARGET HOVER
   ========================================================================== */

class GriefWaveEngine {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.onBgKill = callbacks.onBgKill || (() => {});
    this.onScreenShake = callbacks.onScreenShake || (() => {});
    this.onCrashSound = callbacks.onCrashSound || (() => {});
    this.onVictorySound = callbacks.onVictorySound || (() => {});

    this.width = 960;
    this.height = 208;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.mode = 'idle';
    this.stepDelayMs = 400;
    this.baseScrollSpeed = 240;

    this.waveX = 220;
    this.waveY = 104;
    this.waveAngle = 0;
    this.waveVisible = true;
    this.autoDir = -1;
    this.isHoldingInput = false;
    this.manualActive = false;
    this.idlePhase = 0;

    this.trail = [];
    this.scrollOffset = 0;
    this.bgOffset = 0;
    this.beatPhase = 0;
    this.sparkEmitTimer = 0;
    this.lightningTimer = 1.6;
    this.lightningBolts = [];
    this.winConfettiTimer = 0;

    this.crashObstacle = null;
    this.crashCallback = null;
    this.victoryPortal = null;
    this.victoryCallback = null;

    this.bgEntities = [];
    this.bgSpawnTimer = 0.65;
    this.bgKills = 0;
    this.hoverPos = { x: -999, y: -999 };
    this.hoveredEntityIndex = -1;

    this.jumpOrbs = [];
    this.floatingTexts = [];
    this.particles = [];
    this.shockwaves = [];
    this.ambientDust = [];
    this.flashAlpha = 0;
    this.flashColor = '#FF1E27';
    this.shakeTime = 0;
    this.shakeMag = 0;

    this.lastTime = 0;
    this.rafId = null;

    if (this.ctx) {
      this.resize();
      this.initAmbientDust();
      this.seedBackgroundEntities();
      this.seedJumpOrbs();
      this.resetWave();
      this.bindInputEvents();
      window.addEventListener('resize', () => this.resize());
      this.rafId = requestAnimationFrame((ts) => this.loop(ts));
    }
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.width = Math.max(320, Math.floor(rect.width));
    this.height = Math.max(180, Math.floor(rect.height));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    this.waveX = Math.max(96, Math.min(240, Math.round(this.width * 0.24)));
    this.topWallY = 28;
    this.bottomWallY = this.height - 28;
    this.safeTopY = this.topWallY + 24;
    this.safeBottomY = this.bottomWallY - 24;

    if (this.waveY < this.safeTopY || this.waveY > this.safeBottomY) {
      this.waveY = this.height * 0.5;
    }
  }

  initAmbientDust() {
    this.ambientDust = [];
    for (let i = 0; i < 55; i++) {
      this.ambientDust.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        size: Math.random() * 3.4 + 1.4,
        speed: Math.random() * 52 + 24,
        isRed: Math.random() < 0.7,
        alpha: Math.random() * 0.5 + 0.18
      });
    }
  }

  seedJumpOrbs() {
    this.jumpOrbs = [];
    for (let i = 0; i < 4; i++) {
      this.jumpOrbs.push({
        x: (this.width / 4) * i + 140,
        y: this.topWallY + 34 + Math.random() * Math.max(20, this.bottomWallY - this.topWallY - 68),
        r: 9 + Math.random() * 4,
        color: i % 2 === 0 ? '#FF1E27' : '#FFBE0B',
        phase: Math.random() * Math.PI * 2
      });
    }
  }

  seedBackgroundEntities() {
    this.bgEntities = [];
    this.spawnBgEntity(this.width * 0.48);
    this.spawnBgEntity(this.width * 0.72);
    this.spawnBgEntity(this.width * 0.92);
  }

  spawnBgEntity(startX = this.width + 40) {
    const type = Math.random() < 0.55 ? 'cube' : 'ship';
    const size = type === 'cube' ? 23 + Math.random() * 6 : 25;
    const minY = this.topWallY + 32;
    const maxY = this.bottomWallY - 32;
    const y = minY + Math.random() * Math.max(20, maxY - minY);
    const colors = ['#FF1E27', '#FFFFFF', '#FF6B71', '#FFBE0B'];
    const accent = colors[Math.floor(Math.random() * colors.length)];

    this.bgEntities.push({
      type,
      x: startX,
      y,
      baseY: y,
      size,
      speed: 74 + Math.random() * 66,
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() < 0.5 ? 1 : -1) * (2.4 + Math.random() * 2.4),
      wavePhase: Math.random() * Math.PI * 2,
      accent,
      trail: []
    });
  }

  setStepDelay(ms) {
    this.stepDelayMs = ms;
    const t = (ms - 100) / 1400;
    this.baseScrollSpeed = Math.round(370 - t * 240);
  }

  resetWave() {
    this.mode = 'idle';
    this.waveY = this.height * 0.5;
    this.waveAngle = 0;
    this.waveVisible = true;
    this.autoDir = -1;
    this.manualActive = false;
    this.isHoldingInput = false;
    this.crashObstacle = null;
    this.crashCallback = null;
    this.victoryPortal = null;
    this.victoryCallback = null;
    this.trail = [{ x: this.waveX, y: this.waveY }];
  }

  setAutoRunning(running) {
    if (this.mode === 'crashing' || this.mode === 'crashed' || this.mode === 'winning' || this.mode === 'won') {
      return;
    }
    if (running) {
      this.mode = 'auto';
      this.manualActive = false;
    } else if (this.mode === 'auto') {
      this.mode = 'paused';
    }
  }

  onMachineStep(record) {
    if (this.mode === 'crashing' || this.mode === 'crashed' || this.mode === 'winning' || this.mode === 'won') {
      return;
    }
    if (this.mode === 'idle' || this.mode === 'paused') {
      this.mode = 'auto';
      setTimeout(() => {
        if (this.mode === 'auto' && !this.externalPlaying) {
          this.mode = 'paused';
        }
      }, Math.min(260, this.stepDelayMs));
    }

    if (record.direction === 'R') {
      this.autoDir = this.waveY < this.height * 0.45 ? 1 : -1;
    } else if (record.direction === 'L') {
      this.autoDir = this.waveY > this.height * 0.55 ? -1 : 1;
    } else {
      this.autoDir *= -1;
    }

    if (record.modified) {
      this.spawnSquareExplosion(this.waveX, this.waveY, 14, ['#FFFFFF', '#FF1E27', '#FFBE0B'], 180);
      this.shockwaves.push({ x: this.waveX, y: this.waveY, r: 4, maxR: 34, alpha: 0.85, color: '#FF1E27' });
    }
  }

  triggerCrash(onCrashImpact) {
    if (this.mode === 'crashing' || this.mode === 'crashed') return;
    this.mode = 'crashing';
    this.crashCallback = onCrashImpact;
    this.crashObstacle = { x: this.waveX + 108, targetY: this.waveY };
  }

  triggerVictory(onVictoryComplete) {
    if (this.mode === 'winning' || this.mode === 'won') return;
    this.mode = 'winning';
    this.victoryCallback = onVictoryComplete;
    this.victoryPortal = { x: this.waveX + 150, y: this.height * 0.5, pulse: 0 };
  }

  bindInputEvents() {
    const getCanvasPos = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      return {
        x: ((clientX - rect.left) / rect.width) * this.width,
        y: ((clientY - rect.top) / rect.height) * this.height
      };
    };

    this.canvas.addEventListener('mousemove', (e) => {
      this.hoverPos = getCanvasPos(e);
    });

    this.canvas.addEventListener('mouseleave', () => {
      this.hoverPos = { x: -999, y: -999 };
      this.hoveredEntityIndex = -1;
    });

    const handlePointerDown = (e) => {
      const pos = getCanvasPos(e);

      for (let i = this.bgEntities.length - 1; i >= 0; i--) {
        const ent = this.bgEntities[i];
        const dx = pos.x - ent.x;
        const dy = pos.y - ent.y;
        const hitR = ent.size * 0.85 + 16;
        if (dx * dx + dy * dy <= hitR * hitR) {
          this.explodeBgEntity(i);
          return;
        }
      }

      if (this.mode === 'idle') {
        this.manualActive = true;
        this.isHoldingInput = true;
      }
    };

    const handlePointerUp = () => {
      this.isHoldingInput = false;
    };

    this.canvas.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('mouseup', handlePointerUp);
    this.canvas.addEventListener('touchstart', (e) => {
      e.preventDefault();
      handlePointerDown(e);
    }, { passive: false });
    window.addEventListener('touchend', handlePointerUp);

    window.addEventListener('keydown', (e) => {
      if (e.code !== 'Space') return;
      const tag = document.activeElement ? document.activeElement.tagName : '';
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
      if (this.mode === 'idle') {
        e.preventDefault();
        this.manualActive = true;
        this.isHoldingInput = true;
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space') this.isHoldingInput = false;
    });
  }

  explodeBgEntity(index) {
    const ent = this.bgEntities[index];
    if (!ent) return;
    this.bgEntities.splice(index, 1);
    this.bgKills += 1;
    this.onBgKill(this.bgKills);

    this.spawnSquareExplosion(ent.x, ent.y, 32, ['#FFFFFF', '#FF1E27', ent.accent, '#FFBE0B'], 260, true);
    this.shockwaves.push({ x: ent.x, y: ent.y, r: 8, maxR: 56, alpha: 1, color: '#FFFFFF' });
    this.shockwaves.push({ x: ent.x, y: ent.y, r: 4, maxR: 38, alpha: 0.9, color: '#FF1E27' });

    const words = ['+1 BOOM!', 'DESTROYED!', 'GG POP!', 'SMASH!'];
    this.floatingTexts.push({
      x: ent.x,
      y: ent.y - 6,
      text: words[this.bgKills % words.length],
      life: 1,
      color: ent.accent === '#FF1E27' ? '#FFBE0B' : '#FFFFFF'
    });

    this.flashAlpha = Math.max(this.flashAlpha, 0.18);
    this.flashColor = '#FFFFFF';
    this.shakeTime = Math.max(this.shakeTime, 0.12);
    this.shakeMag = Math.max(this.shakeMag, 4);
  }

  spawnSquareExplosion(x, y, count, colors, maxSpeed = 240, includeStars = false) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 45 + Math.random() * maxSpeed;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 3 + Math.random() * 6.5,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 12,
        life: 1,
        decay: 1.05 + Math.random() * 0.9,
        color: colors[Math.floor(Math.random() * colors.length)],
        isStar: includeStars && i % 4 === 0
      });
    }
  }

  spawnLightning() {
    const startX = 120 + Math.random() * (this.width - 200);
    const pts = [{ x: startX, y: this.topWallY }];
    let y = this.topWallY;
    let x = startX;
    while (y < this.bottomWallY - 18) {
      y += 22 + Math.random() * 18;
      x += (Math.random() - 0.5) * 34;
      pts.push({ x, y: Math.min(this.bottomWallY, y) });
    }
    this.lightningBolts.push({ pts, life: 1 });
  }

  loop(timestamp) {
    const dt = this.lastTime ? Math.min(0.05, (timestamp - this.lastTime) / 1000) : 0.016;
    this.lastTime = timestamp;

    this.update(dt);
    this.render();
    this.rafId = requestAnimationFrame((ts) => this.loop(ts));
  }

  update(dt) {
    const activeScroll =
      this.mode === 'crashed' || this.mode === 'won' || this.mode === 'paused'
        ? 0
        : this.mode === 'idle'
          ? (this.manualActive ? 195 : 135)
          : this.baseScrollSpeed;

    this.scrollOffset += activeScroll * dt;
    this.bgOffset += (activeScroll > 0 ? activeScroll * 0.35 : 24) * dt;
    this.beatPhase += (this.mode === 'auto' ? 15.7 : 5.2) * dt; // 150 BPM pulse cuando corre

    // Relámpagos ocasionales en modo GRIEF activo
    if (this.mode === 'auto') {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.spawnLightning();
        this.lightningTimer = 0.8 + Math.random() * 1.4;
      }
    }
    for (let i = this.lightningBolts.length - 1; i >= 0; i--) {
      this.lightningBolts[i].life -= dt * 4.5;
      if (this.lightningBolts[i].life <= 0) this.lightningBolts.splice(i, 1);
    }

    // Confeti continuo de victoria
    if (this.mode === 'won') {
      this.winConfettiTimer -= dt;
      if (this.winConfettiTimer <= 0) {
        this.spawnSquareExplosion(
          Math.random() * this.width,
          this.topWallY + 12,
          5,
          ['#00FF66', '#FFFFFF', '#FFBE0B'],
          120,
          true
        );
        this.winConfettiTimer = 0.22;
      }
    }

    // Orbes de salto decorativos
    for (const orb of this.jumpOrbs) {
      orb.x -= (activeScroll * 0.55 + 24) * dt;
      orb.phase += 6 * dt;
      if (orb.x < -30) {
        orb.x = this.width + 40 + Math.random() * 80;
        orb.y = this.topWallY + 34 + Math.random() * Math.max(20, this.bottomWallY - this.topWallY - 68);
      }
    }

    // Polvo ambiental
    for (const d of this.ambientDust) {
      d.x -= (d.speed + activeScroll * 0.2) * dt;
      if (d.x < -8) {
        d.x = this.width + 8;
        d.y = Math.random() * this.height;
      }
    }

    // Cubos y naves explotables en segundo plano + detección hover para mira
    this.bgSpawnTimer -= dt;
    if (this.bgSpawnTimer <= 0 && this.bgEntities.length < 6) {
      this.spawnBgEntity(this.width + 36);
      this.bgSpawnTimer = 1.0 + Math.random() * 1.25;
    }

    this.hoveredEntityIndex = -1;
    for (let i = this.bgEntities.length - 1; i >= 0; i--) {
      const ent = this.bgEntities[i];
      ent.x -= (ent.speed + activeScroll * 0.14) * dt;
      if (ent.type === 'cube') {
        ent.rot += ent.rotSpeed * dt;
      } else {
        ent.wavePhase += 4.5 * dt;
        ent.y = ent.baseY + Math.sin(ent.wavePhase) * 14;
        ent.rot = Math.cos(ent.wavePhase) * 0.3;
      }
      ent.trail.push({ x: ent.x, y: ent.y });
      if (ent.trail.length > 16) ent.trail.shift();

      const dx = this.hoverPos.x - ent.x;
      const dy = this.hoverPos.y - ent.y;
      const hitR = ent.size * 0.85 + 16;
      if (dx * dx + dy * dy <= hitR * hitR) {
        this.hoveredEntityIndex = i;
      }

      if (ent.x < -50) this.bgEntities.splice(i, 1);
    }

    // Estela Wave Trail
    if (activeScroll > 0) {
      for (const pt of this.trail) pt.x -= activeScroll * dt;
      while (this.trail.length > 2 && this.trail[1].x < -30) this.trail.shift();
    }

    // Chispas continuas de la flecha Wave cuando vuela
    if (this.waveVisible && (this.mode === 'auto' || this.manualActive)) {
      this.sparkEmitTimer -= dt;
      if (this.sparkEmitTimer <= 0) {
        this.particles.push({
          x: this.waveX - 8,
          y: this.waveY + (Math.random() - 0.5) * 6,
          vx: -activeScroll * 0.65 + (Math.random() - 0.5) * 30,
          vy: (Math.random() - 0.5) * 55,
          size: 2.5 + Math.random() * 3,
          rot: Math.random() * Math.PI,
          rotSpeed: 8,
          life: 0.75,
          decay: 2.2,
          color: Math.random() < 0.6 ? '#FF1E27' : '#FFFFFF',
          isStar: false
        });
        this.sparkEmitTimer = 0.04;
      }
    }

    // Movimiento de la flecha Wave
    if (this.mode === 'idle') {
      if (this.manualActive) {
        const dir = this.isHoldingInput ? -1 : 1;
        const nextY = this.waveY + dir * activeScroll * dt;
        if (nextY <= this.safeTopY) {
          this.waveY = this.safeTopY;
          this.waveAngle = 0;
        } else if (nextY >= this.safeBottomY) {
          this.waveY = this.safeBottomY;
          this.waveAngle = 0;
        } else {
          this.waveY = nextY;
          this.waveAngle = dir < 0 ? -Math.PI / 4 : Math.PI / 4;
        }
      } else {
        this.idlePhase += 2.8 * dt;
        const targetY = this.height * 0.5 + Math.sin(this.idlePhase) * 14;
        const dy = targetY - this.waveY;
        this.waveY = targetY;
        this.waveAngle = Math.atan2(dy, Math.max(1, activeScroll * dt)) * 0.65;
      }
      this.pushTrailPoint();
    } else if (this.mode === 'auto') {
      const nextY = this.waveY + this.autoDir * activeScroll * dt;
      if (nextY <= this.safeTopY + 4) {
        this.waveY = this.safeTopY + 4;
        this.autoDir = 1;
      } else if (nextY >= this.safeBottomY - 4) {
        this.waveY = this.safeBottomY - 4;
        this.autoDir = -1;
      } else {
        this.waveY = nextY;
      }
      this.waveAngle = this.autoDir < 0 ? -Math.PI / 4 : Math.PI / 4;
      this.pushTrailPoint();
    } else if (this.mode === 'crashing' && this.crashObstacle) {
      this.crashObstacle.x -= Math.max(260, activeScroll * 1.15) * dt;
      const dy = this.crashObstacle.targetY - this.waveY;
      this.waveY += Math.sign(dy) * Math.min(Math.abs(dy), activeScroll * 0.7 * dt);
      this.waveAngle = this.autoDir < 0 ? -Math.PI / 4 : Math.PI / 4;
      this.pushTrailPoint();

      if (this.crashObstacle.x <= this.waveX + 14) {
        this.mode = 'crashed';
        this.waveVisible = false;
        this.shakeTime = 0.45;
        this.shakeMag = 13;
        this.flashAlpha = 0.78;
        this.flashColor = '#FF1E27';
        this.spawnSquareExplosion(this.waveX, this.waveY, 62, ['#FF1E27', '#FFFFFF', '#FF6B71', '#000000'], 340);
        this.shockwaves.push({ x: this.waveX, y: this.waveY, r: 8, maxR: 125, alpha: 1, color: '#FF1E27' });
        this.onScreenShake();
        this.onCrashSound();
        if (this.crashCallback) {
          const cb = this.crashCallback;
          this.crashCallback = null;
          setTimeout(cb, 320);
        }
      }
    } else if (this.mode === 'winning' && this.victoryPortal) {
      this.victoryPortal.x -= Math.max(230, activeScroll) * dt;
      this.victoryPortal.pulse += 7 * dt;
      const centerY = this.victoryPortal.y;
      const dy = centerY - this.waveY;
      if (Math.abs(dy) > 3) {
        const dir = Math.sign(dy);
        this.waveY += dir * Math.min(Math.abs(dy), activeScroll * dt);
        this.waveAngle = dir < 0 ? -Math.PI / 4 : Math.PI / 4;
      } else {
        this.waveY = centerY;
        this.waveAngle = 0;
      }
      this.pushTrailPoint();

      if (this.victoryPortal.x <= this.waveX + 12) {
        this.mode = 'won';
        this.waveVisible = false;
        this.flashAlpha = 0.8;
        this.flashColor = '#00FF66';
        this.spawnSquareExplosion(this.waveX, centerY, 72, ['#00FF66', '#FFFFFF', '#FFBE0B', '#66FFAA'], 330, true);
        this.shockwaves.push({ x: this.waveX, y: centerY, r: 10, maxR: 145, alpha: 1, color: '#00FF66' });
        this.onVictorySound();
        if (this.victoryCallback) {
          const cb = this.victoryCallback;
          this.victoryCallback = null;
          setTimeout(cb, 340);
        }
      }
    }

    // Textos flotantes +1 BOOM!
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y -= 42 * dt;
      ft.life -= dt * 1.4;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }

    // Partículas con gravedad y rebote físico contra techo/suelo del túnel
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.vy += 190 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.975;
      if (p.y > this.bottomWallY - p.size) {
        p.y = this.bottomWallY - p.size;
        p.vy = -Math.abs(p.vy) * 0.62;
      } else if (p.y < this.topWallY + p.size) {
        p.y = this.topWallY + p.size;
        p.vy = Math.abs(p.vy) * 0.62;
      }
      p.rot += p.rotSpeed * dt;
      p.life -= p.decay * dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    // Ondas de choque
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.r += (sw.maxR - sw.r) * Math.min(1, dt * 10);
      sw.alpha -= dt * 2.3;
      if (sw.alpha <= 0) this.shockwaves.splice(i, 1);
    }

    if (this.flashAlpha > 0) this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.2);
    if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);
  }

  pushTrailPoint() {
    this.trail.push({ x: this.waveX, y: this.waveY });
    if (this.trail.length > 260) this.trail.shift();
  }

  render() {
    const ctx = this.ctx;
    const W = this.width;
    const H = this.height;
    const beatPulse = (Math.sin(this.beatPhase) + 1) * 0.5;

    ctx.save();
    // Camera Beat Zoom estilo Geometry Dash 2.2 durante ejecución
    if (this.mode === 'auto') {
      const zoom = 1 + beatPulse * 0.024;
      ctx.translate(W / 2, H / 2);
      ctx.scale(zoom, zoom);
      ctx.translate(-W / 2, -H / 2);
    }
    if (this.shakeTime > 0) {
      const mag = this.shakeMag * (this.shakeTime / 0.45);
      ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
    }

    // 1. Fondo infernal pulsante con el BPM
    const redIntensity = this.mode === 'auto' ? 0.28 + beatPulse * 0.24 : 0.16;
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, `rgba(68, 7, 10, ${0.72 + redIntensity})`);
    bgGrad.addColorStop(0.5, '#070305');
    bgGrad.addColorStop(1, `rgba(68, 7, 10, ${0.76 + redIntensity})`);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // 1.5 Anillos hiperespaciales y portales de velocidad >>> en el fondo
    const ringCycle = (this.scrollOffset * 0.45) % 160;
    ctx.save();
    for (let r = 0; r < 5; r++) {
      const prog = ((r * 32 + ringCycle) % 160) / 160;
      const rw = W * (0.15 + prog * 0.9);
      const rh = (this.bottomWallY - this.topWallY) * (0.18 + prog * 0.85);
      ctx.strokeStyle = `rgba(255, 30, 39, ${(1 - prog) * (this.mode === 'auto' ? 0.3 : 0.14)})`;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(W * 0.5 - rw / 2, H * 0.5 - rh / 2, rw, rh);
    }
    // Chevrons de velocidad >>> cruzando el túnel
    const chevSpacing = 220;
    const chevShift = (this.scrollOffset * 0.8) % chevSpacing;
    ctx.font = '900 22px Bahnschrift, Impact, sans-serif';
    ctx.fillStyle = `rgba(255, 190, 11, ${0.14 + beatPulse * 0.18})`;
    for (let x = -chevShift; x < W + chevSpacing; x += chevSpacing) {
      ctx.fillText('>>>', x, H * 0.5 + 7);
    }
    ctx.restore();

    // 2. Pilares de fondo en paralaje pulsando
    const pillarSpacing = 122;
    const pillarShift = this.bgOffset % pillarSpacing;
    ctx.fillStyle = `rgba(45, 6, 10, ${0.38 + beatPulse * 0.16})`;
    ctx.strokeStyle = `rgba(255, 30, 39, ${0.18 + beatPulse * 0.22})`;
    ctx.lineWidth = 1.2;
    for (let x = -pillarShift; x < W + pillarSpacing; x += pillarSpacing) {
      ctx.fillRect(x, this.topWallY, 34, this.bottomWallY - this.topWallY);
      ctx.strokeRect(x, this.topWallY, 34, this.bottomWallY - this.topWallY);
    }

    // 3. Relámpagos rojos de fondo
    for (const bolt of this.lightningBolts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, bolt.life);
      ctx.strokeStyle = '#FF1E27';
      ctx.shadowColor = '#FF1E27';
      ctx.shadowBlur = 14;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(bolt.pts[0].x, bolt.pts[0].y);
      for (let i = 1; i < bolt.pts.length; i++) ctx.lineTo(bolt.pts[i].x, bolt.pts[i].y);
      ctx.stroke();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }

    // 4. Jump Orbs decorativos pulsantes
    for (const orb of this.jumpOrbs) {
      const r = orb.r + Math.sin(orb.phase) * 2.2;
      ctx.save();
      ctx.globalAlpha = 0.34 + beatPulse * 0.16;
      ctx.strokeStyle = orb.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(orb.x, orb.y, r + 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = orb.color;
      ctx.beginPath();
      ctx.arc(orb.x, orb.y, r * 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 5. Polvo flotante
    for (const d of this.ambientDust) {
      ctx.fillStyle = d.isRed ? `rgba(255, 30, 39, ${d.alpha})` : `rgba(255, 255, 255, ${d.alpha * 0.7})`;
      ctx.fillRect(d.x, d.y, d.size, d.size);
    }

    // 6. Cubos y naves explotables (+ mira target al hacer hover)
    this.renderBgEntities(ctx);

    // 7. Túnel GRIEF (bloques y pinchos)
    this.renderTunnelWalls(ctx, W, H, beatPulse);

    if (this.crashObstacle) this.renderCrashObstacle(ctx, this.crashObstacle);
    if (this.victoryPortal) this.renderVictoryPortal(ctx, this.victoryPortal);

    // 8. Wave Trail + Flecha
    this.renderWaveTrail(ctx);
    if (this.waveVisible) this.renderWaveArrow(ctx);

    // 9. Ondas expansivas, partículas y textos flotantes
    for (const sw of this.shockwaves) {
      ctx.save();
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = Math.max(0, sw.alpha);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (const p of this.particles) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      if (p.isStar) {
        this.drawStar(ctx, 0, 0, 5, p.size * 1.2, p.size * 0.5);
        ctx.fill();
      } else {
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 1;
        ctx.strokeRect(-p.size / 2, -p.size / 2, p.size, p.size);
      }
      ctx.restore();
    }

    for (const ft of this.floatingTexts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.life);
      ctx.font = '900 13px Bahnschrift, Impact, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#000';
      ctx.fillText(ft.text, ft.x + 2, ft.y + 2);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    if (this.flashAlpha > 0.01) {
      ctx.fillStyle = this.flashColor;
      ctx.globalAlpha = this.flashAlpha;
      ctx.fillRect(0, 0, W, H);
    }

    ctx.restore();
  }

  renderTunnelWalls(ctx, W, H, beatPulse) {
    const blockW = 36;
    const shift = this.scrollOffset % blockW;

    ctx.fillStyle = '#050203';
    ctx.fillRect(0, 0, W, this.topWallY);
    ctx.fillRect(0, this.bottomWallY, W, H - this.bottomWallY);

    ctx.lineWidth = 1.5;
    for (let x = -shift; x < W + blockW; x += blockW) {
      ctx.strokeStyle = '#FF1E27';
      ctx.strokeRect(x, 0, blockW, this.topWallY);
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.18 + beatPulse * 0.22})`;
      ctx.strokeRect(x + 5, 5, blockW - 10, this.topWallY - 10);

      ctx.strokeStyle = '#FF1E27';
      ctx.strokeRect(x, this.bottomWallY, blockW, H - this.bottomWallY);
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.18 + beatPulse * 0.22})`;
      ctx.strokeRect(x + 5, this.bottomWallY + 5, blockW - 10, H - this.bottomWallY - 10);
    }

    const spikePitch = 72;
    const spikeShift = this.scrollOffset % spikePitch;
    for (let x = -spikeShift; x < W + spikePitch; x += spikePitch) {
      this.drawSpike(ctx, x + 18, this.topWallY, 16, 15, true);
      this.drawSpike(ctx, x + 54, this.bottomWallY, 16, 15, false);
    }

    ctx.save();
    ctx.strokeStyle = '#FFFFFF';
    ctx.shadowColor = '#FF1E27';
    ctx.shadowBlur = 10 + beatPulse * 10;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, this.topWallY);
    ctx.lineTo(W, this.topWallY);
    ctx.moveTo(0, this.bottomWallY);
    ctx.lineTo(W, this.bottomWallY);
    ctx.stroke();
    ctx.restore();
  }

  drawSpike(ctx, cx, baseY, halfW, height, down) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx - halfW, baseY);
    ctx.lineTo(cx + halfW, baseY);
    ctx.lineTo(cx, down ? baseY + height : baseY - height);
    ctx.closePath();
    ctx.fillStyle = '#090305';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#FF1E27';
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx - halfW * 0.45, down ? baseY + 2 : baseY - 2);
    ctx.lineTo(cx + halfW * 0.45, down ? baseY + 2 : baseY - 2);
    ctx.lineTo(cx, down ? baseY + height - 4 : baseY - height + 4);
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  renderBgEntities(ctx) {
    for (let idx = 0; idx < this.bgEntities.length; idx++) {
      const ent = this.bgEntities[idx];
      const isHovered = idx === this.hoveredEntityIndex;

      if (ent.trail.length > 1) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(ent.trail[0].x, ent.trail[0].y);
        for (let i = 1; i < ent.trail.length; i++) ctx.lineTo(ent.trail[i].x, ent.trail[i].y);
        ctx.strokeStyle = isHovered ? '#FFFFFF' : ent.accent;
        ctx.globalAlpha = isHovered ? 0.55 : 0.28;
        ctx.lineWidth = ent.type === 'ship' ? 5 : 3;
        ctx.stroke();
        ctx.restore();
      }

      // Mira interactiva al pasar el cursor encima del cubo/nave
      if (isHovered) {
        ctx.save();
        ctx.translate(ent.x, ent.y);
        ctx.rotate(this.beatPhase * 0.35);
        const r = ent.size * 0.85;
        ctx.strokeStyle = '#FFBE0B';
        ctx.shadowColor = '#FF1E27';
        ctx.shadowBlur = 14;
        ctx.lineWidth = 2;
        ctx.strokeRect(-r, -r, r * 2, r * 2);
        ctx.restore();
      }

      ctx.save();
      ctx.translate(ent.x, ent.y);
      ctx.rotate(ent.rot);
      if (isHovered) {
        ctx.scale(1.18, 1.18);
        ctx.shadowColor = '#FFFFFF';
        ctx.shadowBlur = 16;
      }
      ctx.globalAlpha = isHovered ? 1 : 0.82;

      if (ent.type === 'cube') {
        const s = ent.size;
        ctx.fillStyle = '#110609';
        ctx.strokeStyle = isHovered ? '#FFFFFF' : ent.accent;
        ctx.lineWidth = 2;
        ctx.fillRect(-s / 2, -s / 2, s, s);
        ctx.strokeRect(-s / 2, -s / 2, s, s);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(-s * 0.26, -s * 0.22, s * 0.18, s * 0.18);
        ctx.fillRect(s * 0.08, -s * 0.22, s * 0.18, s * 0.18);
        ctx.fillStyle = ent.accent;
        ctx.fillRect(-s * 0.26, s * 0.08, s * 0.52, s * 0.15);
      } else {
        const s = ent.size;
        ctx.fillStyle = '#14060A';
        ctx.strokeStyle = isHovered ? '#FFFFFF' : ent.accent;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(s * 0.72, 2);
        ctx.lineTo(s * 0.2, s * 0.42);
        ctx.lineTo(-s * 0.65, s * 0.35);
        ctx.lineTo(-s * 0.52, -s * 0.08);
        ctx.lineTo(s * 0.15, -s * 0.12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(-s * 0.18, -s * 0.44, s * 0.34, s * 0.34);
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(-s * 0.18, -s * 0.44, s * 0.34, s * 0.34);
      }
      ctx.restore();
    }
  }

  renderCrashObstacle(ctx, obs) {
    ctx.save();
    const x = obs.x;
    ctx.fillStyle = '#090204';
    ctx.strokeStyle = '#FF1E27';
    ctx.shadowColor = '#FF1E27';
    ctx.shadowBlur = 14;
    ctx.lineWidth = 2.5;
    ctx.fillRect(x, this.topWallY, 26, this.bottomWallY - this.topWallY);
    ctx.strokeRect(x, this.topWallY, 26, this.bottomWallY - this.topWallY);

    for (let y = this.topWallY + 14; y < this.bottomWallY - 8; y += 26) {
      ctx.beginPath();
      ctx.moveTo(x, y - 10);
      ctx.lineTo(x, y + 10);
      ctx.lineTo(x - 18, y);
      ctx.closePath();
      ctx.fillStyle = '#070204';
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }

  renderVictoryPortal(ctx, portal) {
    ctx.save();
    const x = portal.x;
    const cy = portal.y;

    const grad = ctx.createLinearGradient(x - 24, 0, x + 28, 0);
    grad.addColorStop(0, 'rgba(0, 255, 102, 0)');
    grad.addColorStop(0.5, 'rgba(0, 255, 102, 0.58)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0.9)');
    ctx.fillStyle = grad;
    ctx.fillRect(x - 24, this.topWallY, 52, this.bottomWallY - this.topWallY);

    const rx = 14 + Math.sin(portal.pulse) * 2.8;
    const ry = Math.min(54, (this.bottomWallY - this.topWallY) * 0.42);
    ctx.shadowColor = '#00FF66';
    ctx.shadowBlur = 24;
    ctx.strokeStyle = '#00FF66';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(x, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, cy, rx * 0.55, ry * 0.72, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  renderWaveTrail(ctx) {
    if (this.trail.length < 2) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'miter';

    const trailColor = this.mode === 'winning' || this.mode === 'won' ? '#00FF66' : '#FF1E27';
    ctx.beginPath();
    ctx.moveTo(this.trail[0].x, this.trail[0].y);
    for (let i = 1; i < this.trail.length; i++) ctx.lineTo(this.trail[i].x, this.trail[i].y);
    ctx.strokeStyle = trailColor;
    ctx.shadowColor = trailColor;
    ctx.shadowBlur = 16;
    ctx.lineWidth = 10;
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.restore();
  }

  renderWaveArrow(ctx) {
    ctx.save();
    ctx.translate(this.waveX, this.waveY);
    ctx.rotate(this.waveAngle);

    const glowColor = this.mode === 'winning' ? '#00FF66' : '#FF1E27';
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 18;

    ctx.beginPath();
    ctx.moveTo(15, 0);
    ctx.lineTo(-11, -10);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-11, 10);
    ctx.closePath();
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#000000';
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(7, 0);
    ctx.lineTo(-5, -5);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-5, 5);
    ctx.closePath();
    ctx.fillStyle = glowColor;
    ctx.fill();

    ctx.restore();
  }

  drawStar(ctx, cx, cy, spikes, outerR, innerR) {
    let rot = (Math.PI / 2) * 3;
    const step = Math.PI / spikes;
    ctx.beginPath();
    ctx.moveTo(cx, cy - outerR);
    for (let i = 0; i < spikes; i++) {
      ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
      rot += step;
      ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
      rot += step;
    }
    ctx.closePath();
  }
}

/* ==========================================================================
   3. CONTROLADOR DE INTERFAZ, AUDIO, SPOTLIGHT Y CHISPAS
   ========================================================================== */

class GriefSimulatorUI {
  constructor() {
    this.machine = new TuringMachine(createDefaultZeroNOneNConfig());
    this.audio = new GriefAudioEngine();
    this.isPlaying = false;
    this.playTimer = null;
    this.speedMs = 400;
    this.maxAutoSteps = 2500;
    this.cellElements = new Map();
    this.renderedMin = -12;
    this.renderedMax = 16;

    this.cacheDOM();
    this.backdrop = new GlobalGriefBackdrop(this.dom.bgFxCanvas);
    this.audio.onMusicStateChange = (playing) => {
      if (this.dom.audioEq) {
        this.dom.audioEq.classList.toggle('is-live', playing);
      }
    };

    // Auto-arranque del bucle musical en la primera interacción del usuario (sin botón manual)
    const unlockAndLoopMusic = () => {
      if (this.audio.enabled && !this.audio.loopRunning) {
        this.audio.startMusicLoop();
      }
    };
    window.addEventListener('pointerdown', unlockAndLoopMusic, { passive: true });
    window.addEventListener('keydown', unlockAndLoopMusic, { passive: true });

    this.waveEngine = new GriefWaveEngine(this.dom.griefCanvas, {
      onBgKill: (count) => {
        this.dom.bgKillsCount.textContent = String(count);
        this.audio.playCubePop();
        const killsWrap = this.dom.bgKillsCount.parentElement;
        if (killsWrap) {
          killsWrap.classList.remove('kill-pop');
          void killsWrap.offsetWidth;
          killsWrap.classList.add('kill-pop');
        }
      },
      onScreenShake: () => this.triggerScreenShake(),
      onCrashSound: () => this.audio.playCrash(),
      onVictorySound: () => this.audio.playVictory()
    });
    this.waveEngine.setStepDelay(this.speedMs);

    this.bindEvents();
    this.bindCursorSpotlightFX();
    this.syncSpeedCSS();
    this.renderAll();
  }

  cacheDOM() {
    this.dom = {
      bgFxCanvas: document.getElementById('bgFxCanvas'),
      audioEq: document.getElementById('audioEq'),
      appShell: document.getElementById('appShell'),
      formalTupleDisplay: document.getElementById('formalTupleDisplay'),
      machineStatusPill: document.getElementById('machineStatusPill'),
      machineStatusText: document.getElementById('machineStatusText'),
      btnToggleAudio: document.getElementById('btnToggleAudio'),
      btnRestoreDefault: document.getElementById('btnRestoreDefault'),

      loadStringForm: document.getElementById('loadStringForm'),
      inputStringField: document.getElementById('inputStringField'),
      validationAlert: document.getElementById('validationAlert'),
      presetButtons: document.querySelectorAll('[data-preset]'),

      tapeStage: document.getElementById('tapeStage'),
      tapeLoadScan: document.getElementById('tapeLoadScan'),
      tapeSparkLayer: document.getElementById('tapeSparkLayer'),
      tapeTrack: document.getElementById('tapeTrack'),
      headAssembly: document.getElementById('headAssembly'),
      headStateBadge: document.getElementById('headStateBadge'),

      griefCanvas: document.getElementById('griefCanvas'),
      gdProgressFill: document.getElementById('gdProgressFill'),
      gdProgressText: document.getElementById('gdProgressText'),
      bgKillsCount: document.getElementById('bgKillsCount'),

      btnPlay: document.getElementById('btnPlay'),
      btnPause: document.getElementById('btnPause'),
      btnStep: document.getElementById('btnStep'),
      btnReset: document.getElementById('btnReset'),
      speedSlider: document.getElementById('speedSlider'),
      speedValueDisplay: document.getElementById('speedValueDisplay'),

      telCurrentState: document.getElementById('telCurrentState'),
      telStateRole: document.getElementById('telStateRole'),
      telReadWrite: document.getElementById('telReadWrite'),
      telWriteStatus: document.getElementById('telWriteStatus'),
      telMovement: document.getElementById('telMovement'),
      telHeadPos: document.getElementById('telHeadPos'),
      telStepCount: document.getElementById('telStepCount'),
      telLastRule: document.getElementById('telLastRule'),

      btnToggleConfig: document.getElementById('btnToggleConfig'),
      configBody: document.getElementById('configBody'),
      statesList: document.getElementById('statesList'),
      addStateForm: document.getElementById('addStateForm'),
      newStateInput: document.getElementById('newStateInput'),
      inputAlphabetField: document.getElementById('inputAlphabetField'),
      tapeAlphabetField: document.getElementById('tapeAlphabetField'),
      blankSymbolField: document.getElementById('blankSymbolField'),
      btnApplyAlphabets: document.getElementById('btnApplyAlphabets'),
      initialStateSelect: document.getElementById('initialStateSelect'),
      acceptStatesPills: document.getElementById('acceptStatesPills'),
      rejectStatesPills: document.getElementById('rejectStatesPills'),

      rulesCountBadge: document.getElementById('rulesCountBadge'),
      transitionForm: document.getElementById('transitionForm'),
      editingRuleIndex: document.getElementById('editingRuleIndex'),
      ruleFromState: document.getElementById('ruleFromState'),
      ruleReadSymbol: document.getElementById('ruleReadSymbol'),
      ruleToState: document.getElementById('ruleToState'),
      ruleWriteSymbol: document.getElementById('ruleWriteSymbol'),
      ruleDirection: document.getElementById('ruleDirection'),
      btnSaveRule: document.getElementById('btnSaveRule'),
      btnCancelEditRule: document.getElementById('btnCancelEditRule'),
      ruleEditorHint: document.getElementById('ruleEditorHint'),
      transitionsTableWrapper: document.getElementById('transitionsTableWrapper'),
      transitionsTableBody: document.getElementById('transitionsTableBody'),

      historyList: document.getElementById('historyList'),
      logCountDisplay: document.getElementById('logCountDisplay'),
      logActionFeedback: document.getElementById('logActionFeedback'),
      btnCopyLog: document.getElementById('btnCopyLog'),
      btnClearLog: document.getElementById('btnClearLog'),

      renameModal: document.getElementById('renameModal'),
      renameStateForm: document.getElementById('renameStateForm'),
      renameOldState: document.getElementById('renameOldState'),
      renameNewState: document.getElementById('renameNewState'),
      renameError: document.getElementById('renameError'),
      btnCancelRename: document.getElementById('btnCancelRename'),

      resolutionOverlay: document.getElementById('resolutionOverlay'),
      resolutionKicker: document.getElementById('resolutionKicker'),
      resolutionTitle: document.getElementById('resolutionTitle'),
      resolutionStars: document.getElementById('resolutionStars'),
      resolutionSubtitle: document.getElementById('resolutionSubtitle'),
      resolutionDetail: document.getElementById('resolutionDetail'),
      resolutionStats: document.getElementById('resolutionStats'),
      btnCloseResolution: document.getElementById('btnCloseResolution'),
      btnResetFromBanner: document.getElementById('btnResetFromBanner')
    };
  }

  /**
   * Conecta spotlight neón, 3D tilt en telemetría, estela de cuadritos del cursor
   * y chispas cuadradas GD al hacer clic en botones.
   */
  bindCursorSpotlightFX() {
    const spotlightTargets = document.querySelectorAll('.gd-panel, .telemetry-card');
    spotlightTargets.forEach((el) => {
      const isCard = el.classList.contains('telemetry-card');
      el.addEventListener('mousemove', (e) => {
        const rect = el.getBoundingClientRect();
        const lx = e.clientX - rect.left;
        const ly = e.clientY - rect.top;
        el.style.setProperty('--mx', `${lx}px`);
        el.style.setProperty('--my', `${ly}px`);
        if (isCard && rect.width > 0 && rect.height > 0) {
          const rx = ((0.5 - ly / rect.height) * 14).toFixed(1);
          const ry = ((lx / rect.width - 0.5) * 14).toFixed(1);
          el.style.setProperty('--rx', `${rx}deg`);
          el.style.setProperty('--ry', `${ry}deg`);
        }
      });
      if (isCard) {
        el.addEventListener('mouseleave', () => {
          el.style.setProperty('--rx', '0deg');
          el.style.setProperty('--ry', '0deg');
        });
      }
    });

    // Estela de micro-cuadritos neón siguiendo el cursor por toda la página
    let lastTrailAt = 0;
    const trailPalette = ['#FF1E27', '#FFFFFF', '#FFBE0B', '#00FF66'];
    let trailIdx = 0;
    window.addEventListener('mousemove', (e) => {
      const now = performance.now();
      if (now - lastTrailAt < 38) return;
      lastTrailAt = now;

      const sq = document.createElement('span');
      sq.className = 'cursor-trail-sq';
      sq.style.left = `${e.clientX}px`;
      sq.style.top = `${e.clientY}px`;
      sq.style.background = trailPalette[trailIdx++ % trailPalette.length];
      sq.style.setProperty('--tx', `${((Math.random() - 0.5) * 26).toFixed(1)}px`);
      sq.style.setProperty('--ty', `${((Math.random() - 0.5) * 26).toFixed(1)}px`);
      document.body.appendChild(sq);
      setTimeout(() => sq.remove(), 470);
    }, { passive: true });

    document.addEventListener('click', (e) => {
      const btn = e.target.closest('.gd-btn, .gd-chip');
      if (!btn || btn.disabled) return;
      const isGreen = btn.classList.contains('gd-btn-green') || btn.classList.contains('chip-accept');
      const isAmber = btn.classList.contains('gd-btn-amber');
      const color = isGreen ? '#00FF66' : isAmber ? '#FFBE0B' : '#FF1E27';
      this.spawnClickBurst(e.clientX, e.clientY, color);
      if (btn.id !== 'btnPlay') {
        this.audio.playUiClick();
      }
    });
  }

  spawnClickBurst(x, y, accent) {
    if (!x && !y) return;
    const count = 8;
    for (let i = 0; i < count; i++) {
      const sq = document.createElement('span');
      sq.className = 'click-burst-sq';
      sq.style.left = `${x}px`;
      sq.style.top = `${y}px`;
      sq.style.background = i % 2 === 0 ? accent : '#FFFFFF';
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const dist = 26 + Math.random() * 26;
      sq.style.setProperty('--dx', `${(Math.cos(ang) * dist).toFixed(1)}px`);
      sq.style.setProperty('--dy', `${(Math.sin(ang) * dist).toFixed(1)}px`);
      document.body.appendChild(sq);
      setTimeout(() => sq.remove(), 440);
    }
  }

  spawnTapeSparks(isAccept = false) {
    const layer = this.dom.tapeSparkLayer;
    if (!layer) return;
    const colors = isAccept ? ['#00FF66', '#FFFFFF', '#FFBE0B'] : ['#FF1E27', '#FFFFFF', '#FFBE0B'];
    for (let i = 0; i < 12; i++) {
      const sp = document.createElement('span');
      sp.className = 'tape-spark';
      sp.style.background = colors[i % colors.length];
      const ang = (Math.PI * 2 * i) / 12 + (Math.random() - 0.5) * 0.35;
      const dist = 34 + Math.random() * 44;
      sp.style.setProperty('--dx', `${(Math.cos(ang) * dist).toFixed(1)}px`);
      sp.style.setProperty('--dy', `${(Math.sin(ang) * dist * 0.72).toFixed(1)}px`);
      layer.appendChild(sp);
      setTimeout(() => sp.remove(), 450);
    }
  }

  triggerTapeScan() {
    const scan = this.dom.tapeLoadScan;
    if (scan) {
      scan.classList.remove('active');
      void scan.offsetWidth;
      scan.classList.add('active');
    }
    this.cellElements.forEach((ref, idx) => {
      if (Math.abs(idx - this.machine.headIndex) <= 10) {
        ref.cell.classList.remove('cell-pop-in');
        void ref.cell.offsetWidth;
        ref.box.style.animationDelay = `${Math.abs(idx - this.machine.headIndex) * 22}ms`;
        ref.cell.classList.add('cell-pop-in');
      }
    });
  }

  bindEvents() {
    // Toggle general de música en bucle + SFX
    this.dom.btnToggleAudio.addEventListener('click', () => {
      this.audio.setEnabled(!this.audio.enabled);
      this.updateAudioButtonUI();
    });

    this.dom.btnRestoreDefault.addEventListener('click', () => {
      this.stopAutoPlay();
      this.hideResolutionBanner();
      this.machine.loadConfig(createDefaultZeroNOneNConfig());
      this.dom.inputStringField.value = '0011';
      this.machine.loadInput('0011');
      this.cancelRuleEdit();
      this.waveEngine.resetWave();
      this.clearTapeDOM();
      this.renderAll();
      this.triggerTapeScan();
      this.showAlert('Máquina oficial L = {0ⁿ1ⁿ | n ≥ 1} restaurada.', 'success');
    });

    this.dom.loadStringForm.addEventListener('submit', (e) => {
      e.preventDefault();
      this.handleLoadString(this.dom.inputStringField.value);
    });

    this.dom.presetButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.getAttribute('data-preset') || '';
        this.dom.inputStringField.value = val;
        this.handleLoadString(val);
      });
    });

    this.dom.btnPlay.addEventListener('click', () => this.startAutoPlay());
    this.dom.btnPause.addEventListener('click', () => this.pauseAutoPlay());
    this.dom.btnStep.addEventListener('click', () => {
      this.stopAutoPlay();
      this.executeSingleStep(false);
    });
    this.dom.btnReset.addEventListener('click', () => this.handleReset());

    this.dom.speedSlider.addEventListener('input', (e) => {
      this.speedMs = Number(e.target.value);
      this.dom.speedValueDisplay.textContent = `${this.speedMs} ms`;
      this.syncSpeedCSS();
      this.waveEngine.setStepDelay(this.speedMs);
    });

    this.dom.btnToggleConfig.addEventListener('click', () => {
      const hidden = this.dom.configBody.classList.toggle('hidden');
      this.dom.btnToggleConfig.setAttribute('aria-expanded', String(!hidden));
      this.dom.btnToggleConfig.textContent = hidden ? 'Expandir' : 'Contraer';
    });

    this.dom.addStateForm.addEventListener('submit', (e) => {
      e.preventDefault();
      this.stopAutoPlay();
      const res = this.machine.addState(this.dom.newStateInput.value);
      if (!res.ok) {
        this.showAlert(res.error, 'error');
        return;
      }
      this.dom.newStateInput.value = '';
      this.showAlert('Estado agregado a Q.', 'success');
      this.renderConfigAndRules();
      this.renderHeaderMeta();
    });

    this.dom.btnApplyAlphabets.addEventListener('click', () => {
      this.stopAutoPlay();
      const res = this.machine.setAlphabets(
        this.dom.inputAlphabetField.value.split(','),
        this.dom.tapeAlphabetField.value.split(','),
        this.dom.blankSymbolField.value
      );
      if (!res.ok) {
        this.showAlert(res.error, 'error');
        return;
      }
      this.dom.inputStringField.value = this.machine.originalInput;
      this.cancelRuleEdit();
      this.waveEngine.resetWave();
      this.clearTapeDOM();
      this.renderAll();
      this.triggerTapeScan();
      this.showAlert('Alfabetos Σ, Γ y blanco B actualizados.', 'success');
    });

    this.dom.initialStateSelect.addEventListener('change', (e) => {
      this.stopAutoPlay();
      this.machine.setInitialState(e.target.value);
      this.waveEngine.resetWave();
      this.clearTapeDOM();
      this.renderAll();
    });

    this.dom.transitionForm.addEventListener('submit', (e) => {
      e.preventDefault();
      this.stopAutoPlay();
      const editIdx = Number(this.dom.editingRuleIndex.value);
      const rule = {
        from: this.dom.ruleFromState.value,
        read: this.dom.ruleReadSymbol.value,
        to: this.dom.ruleToState.value,
        write: this.dom.ruleWriteSymbol.value,
        dir: this.dom.ruleDirection.value
      };
      const res = this.machine.upsertTransition(rule, editIdx);
      if (!res.ok) {
        this.showAlert(res.error, 'error');
        return;
      }
      this.cancelRuleEdit();
      this.renderTransitionsTable();
      this.renderHeaderMeta();
      this.showAlert(
        res.replacedExisting
          ? `Se actualizó la transición existente δ(${rule.from}, ${rule.read}).`
          : `Regla δ(${rule.from}, ${rule.read}) → (${rule.to}, ${rule.write}, ${rule.dir}) guardada.`,
        'success'
      );
    });

    this.dom.btnCancelEditRule.addEventListener('click', () => {
      this.cancelRuleEdit();
      this.renderTransitionsTable();
    });

    this.dom.btnClearLog.addEventListener('click', () => {
      this.machine.history = [];
      this.renderHistory();
      this.flashLogFeedback('Historial limpiado');
    });

    this.dom.btnCopyLog.addEventListener('click', () => this.copyHistory());

    this.dom.btnCancelRename.addEventListener('click', () => this.closeRenameModal());
    this.dom.renameModal.addEventListener('click', (e) => {
      if (e.target === this.dom.renameModal) this.closeRenameModal();
    });
    this.dom.renameStateForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const oldName = this.dom.renameOldState.value;
      const newName = this.dom.renameNewState.value;
      const res = this.machine.renameState(oldName, newName);
      if (!res.ok) {
        this.dom.renameError.textContent = res.error;
        this.dom.renameError.classList.remove('hidden');
        return;
      }
      this.closeRenameModal();
      this.cancelRuleEdit();
      this.waveEngine.resetWave();
      this.clearTapeDOM();
      this.renderAll();
      this.showAlert(`Estado "${oldName}" renombrado a "${newName.trim()}".`, 'success');
    });

    this.dom.btnCloseResolution.addEventListener('click', () => this.hideResolutionBanner());
    this.dom.btnResetFromBanner.addEventListener('click', () => {
      this.hideResolutionBanner();
      this.handleReset();
    });
    this.dom.resolutionOverlay.addEventListener('click', (e) => {
      if (e.target === this.dom.resolutionOverlay) this.hideResolutionBanner();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!this.dom.renameModal.classList.contains('hidden')) this.closeRenameModal();
        else if (!this.dom.resolutionOverlay.classList.contains('hidden')) this.hideResolutionBanner();
      }
    });
  }

  updateAudioButtonUI() {
    const on = this.audio.enabled;
    this.dom.btnToggleAudio.setAttribute('aria-pressed', String(on));
    this.dom.btnToggleAudio.classList.toggle('is-muted', !on);
    this.dom.btnToggleAudio.textContent = on ? '🔊 Audio: ON' : '🔇 Audio: OFF';
  }

  /* ========================================================================
     EJECUCIÓN Y SINCRONIZACIÓN
     ======================================================================== */

  syncSpeedCSS() {
    const dur = Math.min(240, Math.max(65, Math.round(this.speedMs * 0.52)));
    document.documentElement.style.setProperty('--tape-transition', `${dur}ms`);
  }

  showAlert(msg, type = 'info') {
    const el = this.dom.validationAlert;
    el.textContent = msg;
    el.className = `inline-alert ${type === 'error' ? 'error' : type === 'success' ? 'success' : ''}`;
    el.classList.remove('hidden');
    if (this.alertTimer) clearTimeout(this.alertTimer);
    if (type !== 'error') {
      this.alertTimer = setTimeout(() => el.classList.add('hidden'), 4000);
    }
  }

  hideAlert() {
    this.dom.validationAlert.classList.add('hidden');
  }

  handleLoadString(rawValue) {
    this.stopAutoPlay();
    this.hideResolutionBanner();
    const cleaned = rawValue.trim();
    const check = this.machine.validateInput(cleaned);
    if (!check.valid) {
      this.showAlert(
        `Símbolo(s) fuera del alfabeto Σ = {${this.machine.inputAlphabet.join(', ')}}: [${check.invalidSymbols.join(', ')}].`,
        'error'
      );
      return;
    }

    this.machine.loadInput(cleaned);
    this.dom.inputStringField.value = cleaned;
    this.waveEngine.resetWave();
    this.clearTapeDOM();
    this.renderRuntime();
    this.triggerTapeScan();

    if (cleaned === '') {
      this.showAlert(`Cadena vacía (ε) cargada: el cabezal inicia sobre el blanco (${this.machine.blankSymbol}).`, 'info');
    } else {
      this.hideAlert();
    }

    if (this.machine.isHalted()) {
      this.handleMachineHalted();
    }
  }

  handleReset() {
    this.stopAutoPlay();
    this.hideResolutionBanner();
    this.hideAlert();
    this.machine.reset();
    this.waveEngine.resetWave();
    this.clearTapeDOM();
    this.renderRuntime();
    this.triggerTapeScan();
  }

  startAutoPlay() {
    if (this.machine.isHalted()) {
      this.handleReset();
    }
    this.isPlaying = true;
    this.machine.status = 'running';
    document.body.classList.add('grief-playing');
    if (this.backdrop) this.backdrop.setOverdrive(true);
    this.waveEngine.externalPlaying = true;
    this.waveEngine.setAutoRunning(true);
    if (this.audio.enabled) this.audio.startMusicLoop();
    this.updateExecButtons();
    this.updateStatusPill();
    this.scheduleNextStep();
  }

  pauseAutoPlay() {
    this.stopAutoPlay();
    if (!this.machine.isHalted()) {
      this.machine.status = 'paused';
      this.waveEngine.setAutoRunning(false);
      this.updateStatusPill();
    }
  }

  stopAutoPlay() {
    this.isPlaying = false;
    document.body.classList.remove('grief-playing');
    if (this.backdrop) this.backdrop.setOverdrive(false);
    this.waveEngine.externalPlaying = false;
    if (this.playTimer) {
      clearTimeout(this.playTimer);
      this.playTimer = null;
    }
    this.updateExecButtons();
  }

  updateExecButtons() {
    this.dom.btnPlay.disabled = this.isPlaying;
    this.dom.btnPause.disabled = !this.isPlaying;
  }

  scheduleNextStep() {
    if (!this.isPlaying) return;
    if (this.machine.stepCount >= this.maxAutoSteps) {
      this.pauseAutoPlay();
      this.showAlert(`Límite de seguridad (${this.maxAutoSteps} pasos) alcanzado. Ejecución pausada.`, 'error');
      return;
    }

    const record = this.executeSingleStep(true);
    if (!record || this.machine.isHalted()) {
      this.stopAutoPlay();
      return;
    }

    this.playTimer = setTimeout(() => this.scheduleNextStep(), this.speedMs);
  }

  executeSingleStep(fromAuto) {
    if (this.machine.isHalted()) {
      this.showResolutionBanner();
      return null;
    }

    const record = this.machine.step();
    if (record.alreadyHalted) return null;

    if (!this.machine.isHalted()) {
      this.machine.status = fromAuto ? 'running' : 'paused';
      this.audio.playStepClick(record.modified);
    }

    this.renderTape(record);
    this.waveEngine.onMachineStep(record);
    this.updateProgressHUD();
    this.updateTelemetry(true);
    this.updateStatusPill();
    this.highlightActiveRule();
    this.appendHistoryEntry(record);

    if (this.machine.isHalted()) {
      this.stopAutoPlay();
      this.handleMachineHalted();
    }
    return record;
  }

  handleMachineHalted() {
    this.updateProgressHUD();
    if (this.machine.status === 'accepted') {
      this.waveEngine.triggerVictory(() => this.showResolutionBanner());
    } else {
      this.waveEngine.triggerCrash(() => this.showResolutionBanner());
    }
  }

  updateProgressHUD() {
    const pct = this.machine.estimateProgressPercent();
    this.dom.gdProgressFill.style.width = `${pct}%`;
    this.dom.gdProgressFill.classList.toggle('is-win', this.machine.status === 'accepted');
    this.dom.gdProgressText.textContent = `${pct}%`;
  }

  triggerScreenShake() {
    const el = this.dom.appShell;
    el.classList.remove('screen-shake');
    void el.offsetWidth;
    el.classList.add('screen-shake');
  }

  /* ========================================================================
     CINTA INFINITA DE BLOQUES 56px x 56px
     ======================================================================== */

  clearTapeDOM() {
    this.dom.tapeTrack.innerHTML = '';
    this.cellElements.clear();
    this.renderedMin = -12;
    this.renderedMax = Math.max(16, this.machine.originalInput.length + 12);
  }

  ensureTapeBounds() {
    const head = this.machine.headIndex;
    this.renderedMin = Math.min(this.renderedMin, head - 14);
    this.renderedMax = Math.max(this.renderedMax, head + 14);
  }

  createCellElement(index) {
    const cell = document.createElement('div');
    cell.className = 'tape-cell';
    cell.setAttribute('role', 'listitem');
    cell.style.left = `calc(${index} * var(--cell-pitch))`;

    const box = document.createElement('div');
    box.className = 'cell-box';
    const symSpan = document.createElement('span');
    symSpan.className = 'cell-sym';
    box.appendChild(symSpan);

    const idx = document.createElement('span');
    idx.className = 'cell-index';
    idx.textContent = String(index);

    cell.appendChild(box);
    cell.appendChild(idx);
    this.dom.tapeTrack.appendChild(cell);

    const ref = { cell, box, symSpan };
    this.cellElements.set(index, ref);
    return ref;
  }

  renderTape(stepRecord = null) {
    this.ensureTapeBounds();
    const head = this.machine.headIndex;
    const blank = this.machine.blankSymbol;

    for (let i = this.renderedMin; i <= this.renderedMax; i++) {
      let ref = this.cellElements.get(i);
      if (!ref) ref = this.createCellElement(i);

      const sym = this.machine.readSymbol(i);
      ref.symSpan.textContent = sym;

      const isBlank = sym === blank;
      const isHead = i === head;
      const isMarked = !isBlank && !this.machine.inputAlphabet.includes(sym);

      ref.cell.classList.toggle('is-blank', isBlank);
      ref.cell.classList.toggle('is-head', isHead);
      ref.cell.classList.toggle('is-marked', isMarked);
    }

    if (stepRecord && !stepRecord.undefinedTransition) {
      // Dash direccional en el marco del cabezal
      this.dom.headAssembly.classList.remove('head-dash-r', 'head-dash-l', 'head-pulse');
      void this.dom.headAssembly.offsetWidth;
      if (stepRecord.modified) {
        const written = this.cellElements.get(stepRecord.prevHead);
        if (written) {
          written.cell.classList.remove('cell-write-flash');
          void written.cell.offsetWidth;
          written.cell.classList.add('cell-write-flash');
        }
        this.dom.headAssembly.classList.add('head-pulse');
        this.spawnTapeSparks(this.machine.status === 'accepted');
      } else if (stepRecord.direction === 'R') {
        this.dom.headAssembly.classList.add('head-dash-r');
      } else if (stepRecord.direction === 'L') {
        this.dom.headAssembly.classList.add('head-dash-l');
      }

      // Onda viajera en celdas vecinas de la cinta
      [-1, 1].forEach((offset) => {
        const neighbor = this.cellElements.get(head + offset);
        if (neighbor) {
          neighbor.cell.classList.remove('cell-wave-ripple');
          void neighbor.cell.offsetWidth;
          neighbor.cell.classList.add('cell-wave-ripple');
        }
      });
    }

    this.dom.tapeTrack.style.setProperty('--head-index', String(head));
    this.dom.headStateBadge.textContent = this.machine.currentState;

    const isAccepted = this.machine.status === 'accepted';
    this.dom.headAssembly.classList.toggle('state-accepted', isAccepted);
    this.dom.tapeStage.classList.toggle('state-accepted', isAccepted);
  }

  /* ========================================================================
     RENDERIZADO GENERAL, CONFIGURACIÓN FORMAL, TABLA δ E HISTORIAL
     ======================================================================== */

  renderAll() {
    this.renderHeaderMeta();
    this.renderConfigAndRules();
    this.renderRuntime();
  }

  renderRuntime() {
    this.renderTape(null);
    this.updateProgressHUD();
    this.updateTelemetry(false);
    this.updateStatusPill();
    this.highlightActiveRule();
    this.renderHistory();
    this.updateExecButtons();
  }

  renderHeaderMeta() {
    const m = this.machine;
    this.dom.formalTupleDisplay.textContent =
      `M = (Q={${m.states.join(',')}}, Σ={${m.inputAlphabet.join(',')}}, Γ={${m.tapeAlphabet.join(',')}}, δ[${m.transitions.length}], q₀=${m.initialState}, B=${m.blankSymbol}, F={${m.acceptStates.join(',') || '∅'}})`;
  }

  updateStatusPill() {
    const pill = this.dom.machineStatusPill;
    const text = this.dom.machineStatusText;
    pill.className = 'status-pill';
    if (this.machine.status === 'running') {
      pill.classList.add('status-running');
      text.textContent = 'ESTADO: EN EJECUCIÓN';
    } else if (this.machine.status === 'paused') {
      pill.classList.add('status-ready');
      text.textContent = 'ESTADO: PAUSADA';
    } else if (this.machine.status === 'accepted') {
      pill.classList.add('status-accepted');
      text.textContent = 'ESTADO: ACEPTADA';
    } else if (this.machine.status === 'rejected') {
      pill.classList.add('status-rejected');
      text.textContent = 'ESTADO: RECHAZADA';
    } else {
      pill.classList.add('status-ready');
      text.textContent = 'ESTADO: LISTA';
    }
  }

  bumpEl(el) {
    el.classList.remove('val-bump');
    void el.offsetWidth;
    el.classList.add('val-bump');
  }

  updateTelemetry(animate = false) {
    const m = this.machine;
    const last = m.lastStep;

    this.dom.telCurrentState.textContent = m.currentState;
    const role = this.dom.telStateRole;
    role.className = 'tel-badge';
    if (m.acceptStates.includes(m.currentState)) {
      role.textContent = 'ACEPTACIÓN';
      role.classList.add('badge-accept');
    } else if (m.rejectStates.includes(m.currentState)) {
      role.textContent = 'RECHAZO';
      role.classList.add('badge-reject');
    } else if (m.currentState === m.initialState && m.stepCount === 0) {
      role.textContent = 'INICIAL';
      role.classList.add('badge-white');
    } else {
      role.textContent = 'ACTIVO';
      role.classList.add('badge-muted');
    }

    const wb = this.dom.telWriteStatus;
    wb.className = 'tel-badge';
    if (!last) {
      this.dom.telReadWrite.textContent = `${m.readSymbol()} → —`;
      wb.textContent = 'EN ESPERA';
      wb.classList.add('badge-muted');
    } else if (last.undefinedTransition) {
      this.dom.telReadWrite.textContent = `${last.readSymbol} → ∅`;
      wb.textContent = 'SIN REGLA δ';
      wb.classList.add('badge-reject');
    } else {
      this.dom.telReadWrite.textContent = `${last.readSymbol} → ${last.writeSymbol}`;
      wb.textContent = last.modified ? 'MODIFICADO' : 'SIN CAMBIO';
      wb.classList.add(last.modified ? 'badge-modified' : 'badge-muted');
    }

    this.dom.telMovement.textContent = last ? formatDirection(last.direction) : 'Sin desplazamiento';
    this.dom.telHeadPos.textContent = `ÍNDICE: ${m.headIndex}`;
    this.dom.telStepCount.textContent = String(m.stepCount);
    this.dom.telLastRule.textContent = !last
      ? 'δ: —'
      : last.undefinedTransition
        ? `δ(${last.fromState},${last.readSymbol})=∅`
        : `δ(${last.fromState},${last.readSymbol})=(${last.toState},${last.writeSymbol},${last.direction})`;

    if (animate) {
      this.bumpEl(this.dom.telCurrentState);
      this.bumpEl(this.dom.telStepCount);
      if (last && last.modified) this.bumpEl(this.dom.telReadWrite);
    }
  }

  renderConfigAndRules() {
    this.renderStatesList();
    this.dom.inputAlphabetField.value = this.machine.inputAlphabet.join(', ');
    this.dom.tapeAlphabetField.value = this.machine.tapeAlphabet.join(', ');
    this.dom.blankSymbolField.value = this.machine.blankSymbol;
    this.renderSpecialStates();
    this.populateRuleSelects();
    this.renderTransitionsTable();
  }

  renderStatesList() {
    const m = this.machine;
    this.dom.statesList.innerHTML = '';
    m.states.forEach((st) => {
      const chip = document.createElement('div');
      chip.className = 'state-chip';
      if (st === m.initialState) chip.classList.add('is-initial');
      if (m.acceptStates.includes(st)) chip.classList.add('is-accept');
      if (m.rejectStates.includes(st)) chip.classList.add('is-reject');

      const span = document.createElement('span');
      span.textContent = st;
      chip.appendChild(span);

      if (st === m.initialState) {
        const tag = document.createElement('span');
        tag.className = 'state-tag-mini';
        tag.textContent = 'q₀';
        chip.appendChild(tag);
      }

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'state-chip-btn';
      editBtn.title = `Renombrar ${st}`;
      editBtn.textContent = '✎';
      editBtn.addEventListener('click', () => this.openRenameModal(st));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'state-chip-btn delete';
      delBtn.title = `Eliminar ${st}`;
      delBtn.textContent = '×';
      delBtn.addEventListener('click', () => {
        this.stopAutoPlay();
        const res = this.machine.deleteState(st);
        if (!res.ok) {
          this.showAlert(res.error, 'error');
          return;
        }
        this.cancelRuleEdit();
        this.waveEngine.resetWave();
        this.clearTapeDOM();
        this.renderAll();
      });

      chip.appendChild(editBtn);
      chip.appendChild(delBtn);
      this.dom.statesList.appendChild(chip);
    });
  }

  renderSpecialStates() {
    const m = this.machine;
    this.dom.initialStateSelect.innerHTML = m.states
      .map((s) => `<option value="${escapeHTML(s)}" ${s === m.initialState ? 'selected' : ''}>${escapeHTML(s)}</option>`)
      .join('');

    this.dom.acceptStatesPills.innerHTML = '';
    m.states.forEach((st) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `toggle-pill ${m.acceptStates.includes(st) ? 'active-accept' : ''}`;
      btn.textContent = st;
      btn.addEventListener('click', () => {
        this.stopAutoPlay();
        this.machine.toggleAcceptState(st);
        this.waveEngine.resetWave();
        this.clearTapeDOM();
        this.renderAll();
      });
      this.dom.acceptStatesPills.appendChild(btn);
    });

    this.dom.rejectStatesPills.innerHTML = '';
    m.states.forEach((st) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `toggle-pill ${m.rejectStates.includes(st) ? 'active-reject' : ''}`;
      btn.textContent = st;
      btn.addEventListener('click', () => {
        this.stopAutoPlay();
        this.machine.toggleRejectState(st);
        this.waveEngine.resetWave();
        this.clearTapeDOM();
        this.renderAll();
      });
      this.dom.rejectStatesPills.appendChild(btn);
    });
  }

  populateRuleSelects() {
    const m = this.machine;
    const prev = {
      from: this.dom.ruleFromState.value,
      to: this.dom.ruleToState.value,
      read: this.dom.ruleReadSymbol.value,
      write: this.dom.ruleWriteSymbol.value
    };
    const stOpts = m.states.map((s) => `<option value="${escapeHTML(s)}">${escapeHTML(s)}</option>`).join('');
    const syOpts = m.tapeAlphabet
      .map((s) => `<option value="${escapeHTML(s)}">${escapeHTML(s)}${s === m.blankSymbol ? ' (Blanco)' : ''}</option>`)
      .join('');

    this.dom.ruleFromState.innerHTML = stOpts;
    this.dom.ruleToState.innerHTML = stOpts;
    this.dom.ruleReadSymbol.innerHTML = syOpts;
    this.dom.ruleWriteSymbol.innerHTML = syOpts;

    if (m.states.includes(prev.from)) this.dom.ruleFromState.value = prev.from;
    if (m.states.includes(prev.to)) this.dom.ruleToState.value = prev.to;
    if (m.tapeAlphabet.includes(prev.read)) this.dom.ruleReadSymbol.value = prev.read;
    if (m.tapeAlphabet.includes(prev.write)) this.dom.ruleWriteSymbol.value = prev.write;
  }

  renderTransitionsTable() {
    const m = this.machine;
    const editIdx = Number(this.dom.editingRuleIndex.value);
    this.dom.rulesCountBadge.textContent = `${m.transitions.length} REGLAS`;

    if (m.transitions.length === 0) {
      this.dom.transitionsTableBody.innerHTML =
        '<tr><td colspan="6" style="text-align:center;color:#9E8D92;padding:14px;">Sin reglas en δ.</td></tr>';
      return;
    }

    this.dom.transitionsTableBody.innerHTML = '';
    m.transitions.forEach((rule, idx) => {
      const tr = document.createElement('tr');
      tr.dataset.ruleIndex = String(idx);
      if (idx === editIdx) tr.classList.add('rule-editing');

      tr.innerHTML = `
        <td>${String(idx + 1).padStart(2, '0')}</td>
        <td>δ(${escapeHTML(rule.from)}, <strong>${escapeHTML(rule.read)}</strong>)<span class="active-slot"></span></td>
        <td>${escapeHTML(rule.to)}</td>
        <td><strong>${escapeHTML(rule.write)}</strong></td>
        <td><span class="dir-badge dir-${escapeHTML(rule.dir)}">${escapeHTML(rule.dir)}</span></td>
        <td>
          <div class="row-actions">
            <button type="button" class="row-action-btn edit">Editar</button>
            <button type="button" class="row-action-btn del">Eliminar</button>
          </div>
        </td>
      `;

      tr.querySelector('.edit').addEventListener('click', () => this.startRuleEdit(idx));
      tr.querySelector('.del').addEventListener('click', () => {
        this.stopAutoPlay();
        this.machine.deleteTransition(idx);
        if (editIdx === idx) this.cancelRuleEdit();
        this.renderTransitionsTable();
        this.renderHeaderMeta();
      });

      this.dom.transitionsTableBody.appendChild(tr);
    });
    this.highlightActiveRule();
  }

  startRuleEdit(index) {
    const rule = this.machine.transitions[index];
    if (!rule) return;
    this.dom.editingRuleIndex.value = String(index);
    this.dom.ruleFromState.value = rule.from;
    this.dom.ruleReadSymbol.value = rule.read;
    this.dom.ruleToState.value = rule.to;
    this.dom.ruleWriteSymbol.value = rule.write;
    this.dom.ruleDirection.value = rule.dir;
    this.dom.btnSaveRule.textContent = 'Guardar';
    this.dom.btnCancelEditRule.classList.remove('hidden');
    this.dom.ruleEditorHint.textContent = `Editando #${String(index + 1).padStart(2, '0')}`;
    this.renderTransitionsTable();
  }

  cancelRuleEdit() {
    this.dom.editingRuleIndex.value = '-1';
    this.dom.btnSaveRule.textContent = '+ Agregar Regla';
    this.dom.btnCancelEditRule.classList.add('hidden');
    this.dom.ruleEditorHint.textContent = 'δ(q, a) → (q\', b, L/R/S)';
  }

  highlightActiveRule() {
    const rows = this.dom.transitionsTableBody.querySelectorAll('tr[data-rule-index]');
    const activeIdx = this.machine.activeRuleIndex;
    const isRejected = this.machine.status === 'rejected';

    rows.forEach((row) => {
      const idx = Number(row.dataset.ruleIndex);
      row.classList.remove('rule-active', 'rule-active-reject');
      const slot = row.querySelector('.active-slot');
      if (slot) slot.innerHTML = '';

      if (idx === activeIdx) {
        row.classList.add(isRejected ? 'rule-active-reject' : 'rule-active');
        if (slot) slot.innerHTML = '<span class="active-rule-pill">ACTIVA</span>';
        const wrapper = this.dom.transitionsTableWrapper;
        const rowTop = row.offsetTop;
        if (rowTop < wrapper.scrollTop + 34 || rowTop + row.offsetHeight > wrapper.scrollTop + wrapper.clientHeight) {
          wrapper.scrollTo({ top: Math.max(0, rowTop - wrapper.clientHeight / 2), behavior: 'smooth' });
        }
      }
    });
  }

  /* ========================================================================
     BITÁCORA DE EJECUCIÓN
     ======================================================================== */

  renderHistory() {
    const list = this.dom.historyList;
    const hist = this.machine.history;
    this.dom.logCountDisplay.textContent = String(hist.length);

    if (hist.length === 0) {
      list.innerHTML = `
        <div class="history-empty">
          <p>Sin transiciones ejecutadas todavía.</p>
          <span>Presiona <strong>Play / Liberar</strong> o <strong>Paso a Paso</strong> para iniciar el nivel GRIEF.</span>
        </div>
      `;
      return;
    }

    list.innerHTML = '';
    hist.forEach((rec) => list.appendChild(this.buildHistoryItem(rec)));
    list.scrollTop = list.scrollHeight;
  }

  appendHistoryEntry(rec) {
    const list = this.dom.historyList;
    const empty = list.querySelector('.history-empty');
    if (empty) empty.remove();
    this.dom.logCountDisplay.textContent = String(this.machine.history.length);
    list.appendChild(this.buildHistoryItem(rec));
    list.scrollTop = list.scrollHeight;
  }

  buildHistoryItem(rec) {
    const el = document.createElement('article');
    el.className = 'log-entry';
    if (rec.resultStatus === 'accepted') el.classList.add('log-accept');
    else if (rec.resultStatus === 'rejected') el.classList.add('log-reject');

    const deltaHtml = rec.undefinedTransition
      ? `<span class="delta-sym">δ</span>(${escapeHTML(rec.fromState)}, ${escapeHTML(rec.readSymbol)}) = ∅ [RECHAZO]`
      : `<span class="delta-sym">δ</span>(${escapeHTML(rec.fromState)}, ${escapeHTML(rec.readSymbol)}) = (${escapeHTML(rec.toState)}, ${escapeHTML(rec.writeSymbol)}, ${escapeHTML(rec.direction)})`;

    const changeText = rec.undefinedTransition
      ? 'Sin transición'
      : rec.modified
        ? `${rec.readSymbol} → ${rec.writeSymbol} (Modificado)`
        : `${rec.readSymbol} → ${rec.writeSymbol} (Sin cambio)`;

    const snapHtml = rec.snapshot.cells
      .map((c) => {
        const cls = c.isHead
          ? 'snap-cell snap-head'
          : c.symbol !== this.machine.blankSymbol
            ? 'snap-cell snap-symbol'
            : 'snap-cell';
        return `<span class="${cls}" title="Índice ${c.index}">${escapeHTML(c.symbol)}</span>`;
      })
      .join('');

    el.innerHTML = `
      <div class="log-top">
        <span class="log-step-num">PASO #${String(rec.step).padStart(3, '0')} · idx ${rec.prevHead}→${rec.nextHead}</span>
        <span class="log-change ${rec.modified ? 'changed' : 'unchanged'}">${escapeHTML(changeText)}</span>
      </div>
      <div class="log-transition">${deltaHtml}</div>
      <div class="log-snapshot">${snapHtml}</div>
    `;
    return el;
  }

  copyHistory() {
    const m = this.machine;
    const lines = [
      'GRIEF // TURING WAVE SIMULATOR — BITÁCORA DE EJECUCIÓN',
      `Cadena: "${m.originalInput || 'ε'}" | Estado final: ${m.status.toUpperCase()} (${m.currentState}) | Pasos: ${m.stepCount}`,
      '----------------------------------------------------------------'
    ];
    m.history.forEach((r) => {
      const snap = r.snapshot.cells.map((c) => (c.isHead ? `[${c.symbol}]` : c.symbol)).join(' ');
      const d = r.undefinedTransition
        ? `δ(${r.fromState},${r.readSymbol})=∅`
        : `δ(${r.fromState},${r.readSymbol})=(${r.toState},${r.writeSymbol},${r.direction})`;
      lines.push(`#${String(r.step).padStart(3, '0')} | ${d} | ${r.readSymbol}→${r.writeSymbol} | Cinta: ${snap}`);
    });
    const text = lines.join('\n');

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => this.flashLogFeedback('¡Copiado!'),
        () => this.fallbackCopy(text)
      );
    } else {
      this.fallbackCopy(text);
    }
  }

  fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      this.flashLogFeedback('¡Copiado!');
    } catch {
      this.flashLogFeedback('Error al copiar');
    }
    document.body.removeChild(ta);
  }

  flashLogFeedback(msg) {
    this.dom.logActionFeedback.textContent = msg;
    if (this.logFeedbackTimer) clearTimeout(this.logFeedbackTimer);
    this.logFeedbackTimer = setTimeout(() => {
      this.dom.logActionFeedback.textContent = '';
    }, 2200);
  }

  /* ========================================================================
     MODAL Y BANNER GEOMETRY DASH
     ======================================================================== */

  openRenameModal(stateName) {
    this.stopAutoPlay();
    this.dom.renameOldState.value = stateName;
    this.dom.renameNewState.value = stateName;
    this.dom.renameError.classList.add('hidden');
    this.dom.renameModal.classList.remove('hidden');
    setTimeout(() => {
      this.dom.renameNewState.focus();
      this.dom.renameNewState.select();
    }, 20);
  }

  closeRenameModal() {
    this.dom.renameModal.classList.add('hidden');
  }

  showResolutionBanner() {
    const overlay = this.dom.resolutionOverlay;
    const isAccepted = this.machine.status === 'accepted';
    const pct = this.machine.estimateProgressPercent();

    overlay.classList.remove('hidden', 'is-accepted', 'is-rejected');
    void overlay.offsetWidth;
    overlay.classList.add(isAccepted ? 'is-accepted' : 'is-rejected');

    if (isAccepted) {
      this.dom.resolutionKicker.textContent = 'GRIEF // PORTAL DE META ALCANZADO';
      this.dom.resolutionTitle.textContent = 'LEVEL COMPLETE!';
      this.dom.resolutionStars.classList.remove('hidden');
      this.dom.resolutionSubtitle.textContent = '100% — CADENA ACEPTADA';
    } else {
      this.dom.resolutionKicker.textContent = `GRIEF // PROGRESO: ${pct}%`;
      this.dom.resolutionTitle.textContent = 'CRASH!';
      this.dom.resolutionStars.classList.add('hidden');
      this.dom.resolutionSubtitle.textContent = `${pct}% — CADENA RECHAZADA`;
    }

    const inputStr = this.machine.originalInput === '' ? 'ε (vacía)' : `"${this.machine.originalInput}"`;
    this.dom.resolutionDetail.textContent = this.machine.haltReason;
    this.dom.resolutionStats.innerHTML = `
      <span>CADENA: <strong>${escapeHTML(inputStr)}</strong></span>
      <span>ESTADO: <strong>${escapeHTML(this.machine.currentState)}</strong></span>
      <span>PASOS: <strong>${this.machine.stepCount}</strong></span>
      <span>PROGRESO: <strong>${pct}%</strong></span>
    `;
  }

  hideResolutionBanner() {
    this.dom.resolutionOverlay.classList.add('hidden');
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.griefTuringApp = new GriefSimulatorUI();
});
