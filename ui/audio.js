// Procedural Web Audio Synthesizer & Ambient BGM Engine (v0.5.4)
// Throttled, Polyphony-Capped, Separate SFX/BGM Volume Controls, Zero External Audio Assets!
const AUDIO_SETTINGS_KEY = 'pe_audio_settings_v1';

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.sfxVolume = 0.78;
    this.bgmVolume = 0.45;
    this.bgmEnabled = true;
    this.lastHitTs = 0;
    this.activeVoices = 0;
    this.maxVoices = 6;
    this.bgmTimer = null;
    this.bgmStep = 0;
    this.bgmMaster = null;
    this.loadSettings();
  }

  loadSettings() {
    try {
      const raw = JSON.parse(localStorage.getItem(AUDIO_SETTINGS_KEY) || '{}');
      if (typeof raw.muted === 'boolean') this.muted = raw.muted;
      if (typeof raw.sfxVolume === 'number') this.sfxVolume = Math.max(0, Math.min(1, raw.sfxVolume));
      if (typeof raw.bgmVolume === 'number') this.bgmVolume = Math.max(0, Math.min(1, raw.bgmVolume));
      if (typeof raw.bgmEnabled === 'boolean') this.bgmEnabled = raw.bgmEnabled;
    } catch {}
  }

  saveSettings() {
    try {
      localStorage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify({
        muted: this.muted,
        sfxVolume: this.sfxVolume,
        bgmVolume: this.bgmVolume,
        bgmEnabled: this.bgmEnabled,
      }));
    } catch {}
  }

  setMuted(m) {
    this.muted = !!m;
    this.saveSettings();
    this.syncBgmGain();
  }

  setSfxVolume(v) {
    this.sfxVolume = Math.max(0, Math.min(1, Number(v) || 0));
    this.saveSettings();
  }

  setBgmVolume(v) {
    this.bgmVolume = Math.max(0, Math.min(1, Number(v) || 0));
    this.saveSettings();
    this.syncBgmGain();
  }

  setBgmEnabled(on) {
    this.bgmEnabled = !!on;
    this.saveSettings();
    if (this.bgmEnabled && !this.muted) this.startAmbientBgm();
    this.syncBgmGain();
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    if (this.ctx && this.bgmEnabled && !this.muted && !this.bgmTimer) {
      this.startAmbientBgm();
    }
    if (this.muted) return null;
    return this.ctx;
  }

  syncBgmGain() {
    if (this.bgmMaster && this.ctx) {
      const target = (this.muted || !this.bgmEnabled) ? 0 : (0.14 * this.bgmVolume);
      this.bgmMaster.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
    }
  }

  // Subtle Dark-Mythic D-Phrygian Celestial Ambient Loop (zero copyright risk, zero harsh loop seam!)
  startAmbientBgm() {
    if (!this.ctx || this.bgmTimer) return;
    const master = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 680;
    master.gain.value = (this.muted || !this.bgmEnabled) ? 0 : (0.14 * this.bgmVolume);
    filter.connect(master);
    master.connect(this.ctx.destination);
    this.bgmMaster = master;
    this.bgmFilter = filter;

    // Slow haunting mythic harp & deep abyssal drone notes (Hz)
    const bassSeq = [73.42, 73.42, 65.41, 69.30]; // D2, D2, C2, C#2/Eb2 feel
    const chimeSeq = [293.66, 349.23, 440.0, 466.16, 440.0, 329.63, 293.66, 523.25];
    const playStep = () => {
      if (!this.ctx || this.muted || !this.bgmEnabled || this.bgmVolume <= 0.001) return;
      const now = this.ctx.currentTime;
      const step = this.bgmStep++;

      // Warm deep pad pulse every 2 beats
      if (step % 2 === 0) {
        const bFreq = bassSeq[(step / 2) % bassSeq.length];
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(bFreq, now);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.28, now + 0.6);
        g.gain.exponentialRampToValueAtTime(0.001, now + 3.1);
        osc.connect(g);
        g.connect(this.bgmFilter);
        osc.start(now);
        osc.stop(now + 3.2);
      }

      // Soft celestial harp pluck
      const cFreq = chimeSeq[step % chimeSeq.length];
      const osc2 = this.ctx.createOscillator();
      const g2 = this.ctx.createGain();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(cFreq, now);
      g2.gain.setValueAtTime(0.001, now);
      g2.gain.linearRampToValueAtTime(0.16, now + 0.06);
      g2.gain.exponentialRampToValueAtTime(0.001, now + 1.55);
      osc2.connect(g2);
      g2.connect(this.bgmFilter);
      osc2.start(now);
      osc2.stop(now + 1.65);
    };

    playStep();
    this.bgmTimer = setInterval(playStep, 1650);
  }

  tone(freq, duration = 0.08, type = 'triangle', gain = 0.11, slideTo = null) {
    const ctx = this.ensure();
    const vol = gain * this.sfxVolume;
    if (!ctx || vol <= 0.001 || this.activeVoices >= this.maxVoices) return;
    this.activeVoices++;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + duration);
    g.gain.setValueAtTime(vol, now);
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
