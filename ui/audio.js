// Procedural Web Audio Synthesizer v0.4 — Throttled, Polyphony-Capped, Full Tactile Feedback!
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.lastHitTs = 0;
    this.activeVoices = 0;
    this.maxVoices = 6;
  }

  ensure() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  tone(freq, duration = 0.08, type = 'triangle', gain = 0.11, slideTo = null) {
    const ctx = this.ensure();
    if (!ctx || this.activeVoices >= this.maxVoices) return;
    this.activeVoices++;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + duration);
    g.gain.setValueAtTime(gain, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.onended = () => { this.activeVoices = Math.max(0, this.activeVoices - 1); };
    osc.start(now);
    osc.stop(now + duration);
  }

  playDrop() {
    this.tone(240, 0.07, 'sine', 0.14, 420);
  }

  playConnect(linkCount = 1) {
    const semis = Math.min(12, Math.max(0, linkCount - 1));
    const base = 440 * Math.pow(2, semis / 12);
    this.tone(base, 0.09, 'triangle', 0.11, base * 1.12);
  }

  playRotate() {
    this.tone(520, 0.045, 'square', 0.06, 680);
  }

  playReject() {
    this.tone(180, 0.11, 'sawtooth', 0.09, 115);
  }

  playCoin() {
    this.tone(880, 0.06, 'sine', 0.10);
    setTimeout(() => this.tone(1320, 0.09, 'sine', 0.09), 50);
  }

  playMerge() {
    [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.13, 'triangle', 0.12), i * 55));
  }

  playHit(combo = 1, isCrit = false) {
    const now = performance.now();
    if (now - this.lastHitTs < 65) return; // 65ms anti-clipping throttle!
    this.lastHitTs = now;
    const pitch = 220 * Math.pow(1.06, Math.min(combo, 12));
    this.tone(isCrit ? pitch * 1.45 : pitch, isCrit ? 0.11 : 0.06, isCrit ? 'sawtooth' : 'square', isCrit ? 0.08 : 0.05, pitch * 0.6);
  }

  playSnap() {
    this.tone(160, 0.30, 'sawtooth', 0.14, 720);
    setTimeout(() => this.tone(920, 0.22, 'triangle', 0.12, 300), 90);
  }

  playZodiac() {
    this.tone(660, 0.16, 'sine', 0.08, 880);
  }

  playBossWarn() {
    this.tone(140, 0.35, 'sawtooth', 0.13, 95);
    setTimeout(() => this.tone(125, 0.28, 'sawtooth', 0.11, 80), 180);
  }

  playVictory() {
    [440, 554, 659, 880].forEach((f, i) => setTimeout(() => this.tone(f, 0.20, 'triangle', 0.13), i * 85));
  }

  playDefeat() {
    [330, 277, 220, 165].forEach((f, i) => setTimeout(() => this.tone(f, 0.22, 'sawtooth', 0.10), i * 110));
  }
}

export const sfx = new SoundEngine();
