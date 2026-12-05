// Moteur audio entièrement synthétisé (Web Audio) : aucun fichier à télécharger.
// Effets d'interface et d'actions, « simlish », ambiance jour/nuit et musique générative.

export interface AudioSettings { music: number; sfx: number; ambience: number; muted: boolean }

const KEY = 'sams.audio';
const DEFAULTS: AudioSettings = { music: 0.45, sfx: 0.7, ambience: 0.4, muted: false };

function loadSettings(): AudioSettings {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return { ...DEFAULTS };
  }
}

type MusicMood = 'vie' | 'construction' | 'menu' | 'nuit';

class SoundEngine {
  settings = loadSettings();
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private ambBus!: GainNode;
  private noiseBuf!: AudioBuffer;
  private last = new Map<string, number>();
  private musicTimer: number | null = null;
  private nextNoteTime = 0;
  private step = 0;
  private mood: MusicMood = 'menu';
  private ambTimer: number | null = null;
  private night = false;
  private wantMusic = false;

  /** à appeler lors d'un geste utilisateur (exigence des navigateurs mobiles) */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => null);
      return;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const c = this.ctx;
    this.master = c.createGain();
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    this.master.connect(comp).connect(c.destination);
    this.sfxBus = c.createGain();
    this.musicBus = c.createGain();
    this.ambBus = c.createGain();
    this.sfxBus.connect(this.master);
    this.musicBus.connect(this.master);
    this.ambBus.connect(this.master);
    this.noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.applyVolumes();
    if (this.wantMusic) this.startMusic(this.mood);
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend().catch(() => null);
      else this.ctx.resume().catch(() => null);
    });
  }

  save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.settings));
    } catch {
      /* ignoré */
    }
    this.applyVolumes();
  }

  private applyVolumes() {
    if (!this.ctx) return;
    const m = this.settings.muted ? 0 : 1;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(m, t, 0.05);
    this.sfxBus.gain.setTargetAtTime(this.settings.sfx, t, 0.05);
    this.musicBus.gain.setTargetAtTime(this.settings.music * 0.55, t, 0.2);
    this.ambBus.gain.setTargetAtTime(this.settings.ambience * 0.6, t, 0.2);
  }

  // ——— briques de synthèse
  private tone(freq: number, dur: number, opts: { type?: OscillatorType; vol?: number; at?: number; slide?: number; bus?: GainNode; attack?: number; filter?: number } = {}) {
    const c = this.ctx;
    if (!c) return;
    const t = opts.at ?? c.currentTime;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = opts.type ?? 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (opts.slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * opts.slide), t + dur);
    const v = opts.vol ?? 0.25;
    const a = opts.attack ?? 0.005;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node: AudioNode = o;
    if (opts.filter) {
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = opts.filter;
      o.connect(f);
      node = f;
    }
    node.connect(g).connect(opts.bus ?? this.sfxBus);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private noise(dur: number, opts: { vol?: number; at?: number; type?: BiquadFilterType; freq?: number; q?: number; bus?: GainNode; sweep?: number } = {}) {
    const c = this.ctx;
    if (!c) return;
    const t = opts.at ?? c.currentTime;
    const s = c.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = opts.type ?? 'bandpass';
    f.frequency.setValueAtTime(opts.freq ?? 1200, t);
    if (opts.sweep) f.frequency.exponentialRampToValueAtTime(opts.sweep, t + dur);
    f.Q.value = opts.q ?? 1;
    const g = c.createGain();
    g.gain.setValueAtTime(opts.vol ?? 0.2, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(opts.bus ?? this.sfxBus);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.02);
  }

  private throttle(id: string, ms: number) {
    const now = performance.now();
    if ((this.last.get(id) ?? 0) + ms > now) return false;
    this.last.set(id, now);
    return true;
  }

  // ——— effets
  play(id: string, opts: { pitch?: number } = {}) {
    if (!this.ctx || this.settings.muted || this.settings.sfx <= 0) return;
    if (!this.throttle(id, id === 'click' ? 40 : 120)) return;
    const c = this.ctx;
    const t = c.currentTime;
    const p = opts.pitch ?? 1;
    switch (id) {
      case 'click':
        this.tone(1250, 0.05, { type: 'triangle', vol: 0.12, slide: 0.7 });
        break;
      case 'open':
        this.tone(660, 0.09, { type: 'triangle', vol: 0.12 });
        this.tone(990, 0.12, { type: 'triangle', vol: 0.12, at: t + 0.06 });
        break;
      case 'close':
        this.tone(880, 0.08, { type: 'triangle', vol: 0.1, slide: 0.6 });
        break;
      case 'wheel':
        this.tone(520, 0.12, { type: 'sine', vol: 0.18, slide: 1.8 });
        break;
      case 'coin':
        this.tone(988, 0.08, { type: 'square', vol: 0.08, filter: 4000 });
        this.tone(1319, 0.28, { type: 'square', vol: 0.08, at: t + 0.07, filter: 4000 });
        break;
      case 'error':
        this.tone(180, 0.18, { type: 'sawtooth', vol: 0.1, filter: 900 });
        this.tone(140, 0.22, { type: 'sawtooth', vol: 0.1, at: t + 0.1, filter: 900 });
        break;
      case 'build':
        this.noise(0.08, { vol: 0.35, type: 'lowpass', freq: 900 });
        this.tone(110, 0.12, { type: 'sine', vol: 0.35, slide: 0.5 });
        break;
      case 'place':
        this.tone(220, 0.1, { type: 'triangle', vol: 0.3, slide: 0.6 });
        this.noise(0.05, { vol: 0.15, freq: 2500 });
        break;
      case 'sell':
        this.tone(1319, 0.08, { type: 'triangle', vol: 0.12 });
        this.tone(988, 0.2, { type: 'triangle', vol: 0.12, at: t + 0.07 });
        break;
      case 'erase':
        this.noise(0.25, { vol: 0.3, type: 'bandpass', freq: 600, sweep: 150 });
        break;
      case 'eat':
        for (let i = 0; i < 4; i++) this.noise(0.05, { vol: 0.2, freq: 1800 + Math.random() * 1500, q: 3, at: t + i * 0.13 });
        break;
      case 'drink':
        for (let i = 0; i < 4; i++) this.tone(400 + i * 90, 0.07, { vol: 0.12, slide: 1.6, at: t + i * 0.11 });
        break;
      case 'shower':
        this.noise(1.2, { vol: 0.12, type: 'highpass', freq: 3000 });
        break;
      case 'sleep':
        this.tone(523, 0.5, { vol: 0.08, attack: 0.1 });
        this.tone(392, 0.8, { vol: 0.08, attack: 0.1, at: t + 0.35 });
        break;
      case 'fight':
        for (let i = 0; i < 3; i++) {
          this.noise(0.07, { vol: 0.4, type: 'lowpass', freq: 700, at: t + i * 0.18 });
          this.tone(90, 0.1, { vol: 0.3, slide: 0.5, at: t + i * 0.18 });
        }
        break;
      case 'music':
        this.pluck([392, 494, 587, 784][Math.floor(Math.random() * 4)] * p);
        break;
      case 'paint':
        this.noise(0.4, { vol: 0.12, freq: 3500, sweep: 1500, q: 2 });
        break;
      case 'type':
        for (let i = 0; i < 6; i++) this.noise(0.02, { vol: 0.15, freq: 4000, q: 4, at: t + i * 0.07 + Math.random() * 0.03 });
        break;
      case 'tools':
        for (let i = 0; i < 3; i++) this.tone(1600 + Math.random() * 600, 0.06, { type: 'square', vol: 0.04, at: t + i * 0.15, filter: 5000 });
        this.noise(0.1, { vol: 0.2, type: 'lowpass', freq: 800, at: t + 0.05 });
        break;
      case 'levelup':
        [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.18, { type: 'triangle', vol: 0.15, at: t + i * 0.08 }));
        break;
      case 'fanfare':
        [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, i === 5 ? 0.5 : 0.14, { type: 'square', vol: 0.07, at: t + i * 0.11, filter: 3000 }));
        break;
      case 'mail':
        this.tone(1568, 0.25, { vol: 0.12 });
        this.tone(1175, 0.4, { vol: 0.12, at: t + 0.15 });
        break;
      case 'love':
        [659, 784, 988].forEach((f, i) => this.tone(f, 0.3, { vol: 0.12, at: t + i * 0.12, attack: 0.03 }));
        break;
      case 'sad':
        this.tone(392, 0.3, { type: 'triangle', vol: 0.12, slide: 0.8 });
        this.tone(311, 0.5, { type: 'triangle', vol: 0.12, at: t + 0.25, slide: 0.8 });
        break;
      case 'door':
        this.tone(300, 0.08, { type: 'triangle', vol: 0.2 });
        this.tone(200, 0.1, { type: 'triangle', vol: 0.2, at: t + 0.1 });
        break;
      case 'car':
        this.tone(70, 0.9, { type: 'sawtooth', vol: 0.1, slide: 1.8, filter: 500, attack: 0.1 });
        break;
      case 'pet':
        this.tone(900 * p, 0.12, { vol: 0.12, slide: 1.4 });
        break;
      case 'juggle':
        for (let i = 0; i < 3; i++) this.tone(700 + i * 120, 0.05, { vol: 0.1, at: t + i * 0.2 });
        break;
      case 'dance':
        for (let i = 0; i < 4; i++) {
          this.tone(60, 0.15, { vol: 0.35, slide: 0.5, at: t + i * 0.33 });
          this.noise(0.04, { vol: 0.08, type: 'highpass', freq: 6000, at: t + i * 0.33 + 0.16 });
        }
        break;
      case 'laugh':
        for (let i = 0; i < 4; i++) this.tone(500 * p - i * 30, 0.08, { type: 'triangle', vol: 0.1, at: t + i * 0.1, slide: 0.8 });
        break;
      case 'cash-out':
        this.tone(660, 0.08, { type: 'triangle', vol: 0.1 });
        this.tone(440, 0.15, { type: 'triangle', vol: 0.1, at: t + 0.07 });
        break;
      case 'phone':
        for (let i = 0; i < 2; i++) {
          this.tone(1400, 0.2, { type: 'square', vol: 0.04, at: t + i * 0.3, filter: 3000 });
          this.tone(1050, 0.2, { type: 'square', vol: 0.04, at: t + i * 0.3 + 0.03, filter: 3000 });
        }
        break;
    }
  }

  /** babillage façon « simlish » : syllabes à hauteur variable */
  babble(pitch = 1, syllables = 6) {
    if (!this.ctx || this.settings.muted || this.settings.sfx <= 0) return;
    if (!this.throttle('babble' + pitch.toFixed(1), 500)) return;
    const c = this.ctx;
    let t = c.currentTime;
    const base = 210 * pitch;
    for (let i = 0; i < syllables; i++) {
      const dur = 0.07 + Math.random() * 0.07;
      const f = base * (0.85 + Math.random() * 0.4);
      // deux formants simples pour une voix « kawaii »
      this.tone(f, dur, { type: 'sawtooth', vol: 0.05, at: t, slide: 0.9 + Math.random() * 0.25, filter: 1500 + Math.random() * 900, attack: 0.012 });
      this.tone(f * 2, dur, { type: 'sine', vol: 0.03, at: t, attack: 0.012 });
      t += dur + 0.03 + Math.random() * 0.05;
    }
  }

  private pluck(freq: number, at?: number, vol = 0.12, bus?: GainNode) {
    this.tone(freq, 0.6, { type: 'triangle', vol, at, attack: 0.003, filter: 2200, bus });
    this.tone(freq * 2, 0.25, { type: 'sine', vol: vol * 0.3, at, attack: 0.003, bus });
  }

  // ——— musique générative
  setMusic(mood: MusicMood) {
    this.mood = mood;
    this.wantMusic = true;
    if (this.ctx && !this.musicTimer) this.startMusic(mood);
  }

  stopMusic() {
    this.wantMusic = false;
    if (this.musicTimer) clearInterval(this.musicTimer);
    this.musicTimer = null;
  }

  private startMusic(mood: MusicMood) {
    if (!this.ctx) return;
    this.mood = mood;
    this.nextNoteTime = this.ctx.currentTime + 0.1;
    this.step = 0;
    if (this.musicTimer) clearInterval(this.musicTimer);
    this.musicTimer = window.setInterval(() => this.scheduler(), 60);
  }

  private scheduler() {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const bpm = this.mood === 'construction' ? 112 : this.mood === 'nuit' ? 72 : this.mood === 'menu' ? 92 : 96;
    const stepDur = 60 / bpm / 2; // croches
    while (this.nextNoteTime < c.currentTime + 0.25) {
      if (this.settings.music > 0 && !this.settings.muted) this.musicStep(this.step, this.nextNoteTime, stepDur);
      this.nextNoteTime += stepDur;
      this.step = (this.step + 1) % 64;
    }
  }

  private musicStep(step: number, t: number, sd: number) {
    // progression I – vi – IV – V (do majeur), 8 croches par accord ; en construction : plus enlevé
    const prog = this.mood === 'nuit' ? [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]] : [[48, 52, 55, 59], [45, 48, 52, 55], [41, 45, 48, 52], [43, 47, 50, 53]];
    const chord = prog[Math.floor(step / 16) % 4];
    const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
    const bus = this.musicBus;
    const beat = step % 16;
    // nappe à chaque changement d'accord
    if (beat === 0) for (const n of chord) this.tone(midi(n + 12), sd * 15, { type: 'sine', vol: 0.035, at: t, attack: 0.4, bus });
    // basse
    if (beat === 0 || beat === 8 || (this.mood === 'construction' && beat % 4 === 0)) this.tone(midi(chord[0] - 12), sd * 3, { type: 'triangle', vol: 0.12, at: t, attack: 0.01, filter: 600, bus });
    // arpège / mélodie pentatonique
    const pattern = this.mood === 'construction' ? [0, 1, 2, 3, 2, 1, 0, 2] : [0, -1, 2, -1, 1, -1, 3, -1];
    const idx = pattern[step % 8];
    if (idx >= 0 && (this.mood !== 'nuit' || step % 2 === 0)) {
      const n = chord[idx % chord.length] + 24 + (step % 32 > 24 && idx === 3 ? 2 : 0);
      this.pluck(midi(n), t, this.mood === 'nuit' ? 0.04 : 0.055, bus);
    }
    // petite percussion douce
    if (this.mood !== 'nuit' && this.mood !== 'menu') {
      if (beat % 4 === 2) this.noise(0.03, { vol: 0.03, type: 'highpass', freq: 7000, at: t, bus });
      if (beat === 4 || beat === 12) this.noise(0.08, { vol: 0.05, type: 'bandpass', freq: 1800, at: t, bus });
    }
  }

  // ——— ambiance
  setAmbience(night: boolean, outdoor = true) {
    this.night = night;
    if (!this.ambTimer) this.ambTimer = window.setInterval(() => this.ambTick(outdoor), 700);
  }
  stopAmbience() {
    if (this.ambTimer) clearInterval(this.ambTimer);
    this.ambTimer = null;
  }
  private ambTick(_outdoor: boolean) {
    if (!this.ctx || this.settings.muted || this.settings.ambience <= 0 || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    if (this.night) {
      // grillons
      if (Math.random() < 0.6) for (let i = 0; i < 3; i++) this.tone(4200 + Math.random() * 300, 0.04, { type: 'sine', vol: 0.02, at: t + i * 0.06, bus: this.ambBus });
    } else if (Math.random() < 0.22) {
      // oiseaux
      const f = 2200 + Math.random() * 1600;
      const n = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) this.tone(f * (1 + i * 0.08), 0.09, { vol: 0.03, slide: 1.3, at: t + i * 0.12, bus: this.ambBus });
    }
  }
}

export const sound = new SoundEngine();

// déverrouillage au premier geste + petit clic sur chaque bouton
let installed = false;
export function installUiSounds() {
  if (installed) return;
  installed = true;
  const unlock = () => sound.unlock();
  window.addEventListener('pointerdown', unlock, { capture: true });
  window.addEventListener('keydown', unlock, { capture: true });
  document.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b || b.closest('.wheel')) return;
    if (b.classList.contains('close')) sound.play('close');
    else sound.play('click');
  }, { capture: true });
}
