// Procedural Web Audio Synthesizer & Dynamic Ambient BGM Engine (v0.8.1)
// 0-KB Commercial-Grade Organic Combat Audio: Cached White Noise Buffer, Multi-Mode BGM,
// Throttled & Polyphony-Capped SFX with Soft Limiter Bus, Separate SFX/BGM Volume Controls.
const AUDIO_SETTINGS_KEY = 'pe_audio_settings_v1';

const BGM_MODES = {
  prep: {
    intervalMs: 1650,
    filterFreq: 660,
    bassSeq: [73.42, 73.42, 65.41, 69.30], // D2, D2, C2, C#2/Eb2 feel
    chimeSeq: [293.66, 349.23, 440.0, 466.16, 440.0, 329.63, 293.66, 523.25],
  },
  battle: {
    intervalMs: 900,
    filterFreq: 980,
    bassSeq: [73.42, 73.42, 87.31, 65.41], // D2, D2, F2, C2 tactical drive
    chimeSeq: [293.66, 349.23, 440.0, 349.23, 466.16, 440.0, 329.63, 293.66],
  },
  boss: {
    intervalMs: 680,
    filterFreq: 1200,
    bassSeq: [77.78, 73.42, 77.78, 69.30], // Eb2 / D2 Lovecraftian ritual tension
    chimeSeq: [311.13, 293.66, 349.23, 293.66, 466.16, 415.30, 311.13, 293.66],
  },
};

function nowMs() {
  return (typeof performance !== 'undefined' && typeof performance.now === 'function')
    ? performance.now()
    : Date.now();
}

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.sfxVolume = 0.78;
    this.bgmVolume = 0.45;
    this.bgmEnabled = true;

    // Anti-clipping per-category throttles (ms)
    this.lastHitTs = 0;
    this.lastSlashTs = 0;
    this.lastBlockTs = 0;
    this.lastShieldBreakTs = 0;
    this.lastHealTs = 0;
    this.lastDeathTs = 0;
    this.lastCastTs = 0;
    this.lastLightningTs = 0;
    this.lastShieldGainTs = 0;

    this.activeVoices = 0;
    this.maxVoices = 12;

    this.noiseBuffer = null;
    this.sfxOut = null;

    this.bgmMode = 'prep';
    this.bgmTimer = null;
    this.bgmStep = 0;
    this.bgmMaster = null;
    this.bgmFilter = null;
    this._bgmDuckTimer = null;
    this._bgmDuckFactor = 1.0;
    this._bgmDuckFilterMult = 1.0;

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
    if (this.muted && this._bgmDuckTimer) {
      clearTimeout(this._bgmDuckTimer);
      this._bgmDuckTimer = null;
      this._bgmDuckFactor = 1.0;
      this._bgmDuckFilterMult = 1.0;
    }
    if (!this.muted && this.bgmEnabled && this.ctx && !this.bgmTimer) {
      this.startAmbientBgm();
    }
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
    if (!this.bgmEnabled && this._bgmDuckTimer) {
      clearTimeout(this._bgmDuckTimer);
      this._bgmDuckTimer = null;
      this._bgmDuckFactor = 1.0;
      this._bgmDuckFilterMult = 1.0;
    }
    if (this.bgmEnabled && !this.muted) this.startAmbientBgm();
    this.syncBgmGain();
  }

  ensure() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      if (!this.noiseBuffer) this.getNoiseBuffer();
      if (this.bgmEnabled && !this.muted && !this.bgmTimer) {
        this.startAmbientBgm();
      }
    }
    if (this.muted) return null;
    return this.ctx;
  }

  _getSfxOut(ctx) {
    if (!ctx) return null;
    if (this.sfxOut && this.sfxOut.context === ctx) return this.sfxOut;
    if (typeof ctx.createDynamicsCompressor === 'function') {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 6;
      comp.attack.value = 0.003;
      comp.release.value = 0.12;
      comp.connect(ctx.destination);
      this.sfxOut = comp;
      return comp;
    }
    return ctx.destination;
  }

  // Cached 0.6s White Noise AudioBuffer for organic blade sweeps, heavy impacts & crystalline shatters
  getNoiseBuffer() {
    if (!this.ctx) return null;
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === this.ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const sampleRate = this.ctx.sampleRate || 44100;
    const length = Math.max(1, Math.floor(sampleRate * 0.6));
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  syncBgmGain() {
    if (this.bgmMaster && this.ctx) {
      const target = (this.muted || !this.bgmEnabled)
        ? 0
        : (0.14 * this.bgmVolume * this._bgmDuckFactor);
      this.bgmMaster.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
    }
  }

  // Smoothly dip BGM gain & lowpass cutoff on ultimates/boss waves, then recover cleanly
  duckBgm(amount = 0.4, duration = 0.45) {
    if (!this.ctx || !this.bgmMaster || this.muted || !this.bgmEnabled) return;
    const duckAmt = Math.max(0, Math.min(0.9, Number(amount) || 0));
    const holdMs = Math.max(80, Math.round((Number(duration) || 0.45) * 1000));
    const now = this.ctx.currentTime;

    this._bgmDuckFactor = 1 - duckAmt;
    this._bgmDuckFilterMult = 1 - duckAmt * 0.55;

    const dippedGain = 0.14 * this.bgmVolume * this._bgmDuckFactor;
    this.bgmMaster.gain.setTargetAtTime(dippedGain, now, 0.045);

    if (this.bgmFilter) {
      const cfg = BGM_MODES[this.bgmMode] || BGM_MODES.prep;
      const dippedFreq = Math.max(240, cfg.filterFreq * this._bgmDuckFilterMult);
      this.bgmFilter.frequency.setTargetAtTime(dippedFreq, now, 0.055);
    }

    if (this._bgmDuckTimer) clearTimeout(this._bgmDuckTimer);
    this._bgmDuckTimer = setTimeout(() => {
      this._bgmDuckTimer = null;
      this._bgmDuckFactor = 1.0;
      this._bgmDuckFilterMult = 1.0;
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      if (this.bgmMaster) {
        const restoreGain = (this.muted || !this.bgmEnabled) ? 0 : (0.14 * this.bgmVolume);
        this.bgmMaster.gain.setTargetAtTime(restoreGain, t, 0.22);
      }
      if (this.bgmFilter) {
        const cfg = BGM_MODES[this.bgmMode] || BGM_MODES.prep;
        this.bgmFilter.frequency.setTargetAtTime(cfg.filterFreq, t, 0.24);
      }
    }, holdMs);
  }

  // Dynamic Multi-Intensity Ambient BGM Switcher: 'prep' | 'battle' | 'boss'
  setBgmMode(mode = 'prep') {
    const nextMode = BGM_MODES[mode] ? mode : 'prep';
    if (this.bgmMode === nextMode && this.bgmTimer) return;
    this.bgmMode = nextMode;

    if (!this.ctx || !this.bgmEnabled || this.muted) return;
    if (!this.bgmMaster || !this.bgmFilter) {
      this.startAmbientBgm();
      return;
    }

    const cfg = BGM_MODES[nextMode];
    const targetFreq = Math.max(240, cfg.filterFreq * this._bgmDuckFilterMult);
    // Smooth filter glide so intensity shifts have zero clicks
    this.bgmFilter.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.18);
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    this._scheduleBgmLoop(false);
  }

  // Subtle Dark-Mythic D-Phrygian Celestial Ambient Loop (zero copyright risk, zero harsh loop seam!)
  startAmbientBgm() {
    if (!this.ctx) return;
    if (!this.bgmMaster || !this.bgmFilter) {
      const master = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();
      const cfg = BGM_MODES[this.bgmMode] || BGM_MODES.prep;
      filter.type = 'lowpass';
      filter.frequency.value = cfg.filterFreq;
      master.gain.value = (this.muted || !this.bgmEnabled) ? 0 : (0.14 * this.bgmVolume);
      filter.connect(master);
      master.connect(this.ctx.destination);
      this.bgmMaster = master;
      this.bgmFilter = filter;
    }
    if (this.bgmTimer) return;
    this._scheduleBgmLoop(true);
  }

  _scheduleBgmLoop(playImmediate = true) {
    if (!this.ctx || !this.bgmFilter) return;
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    const mode = this.bgmMode;
    const cfg = BGM_MODES[mode] || BGM_MODES.prep;

    const playStep = () => {
      if (!this.ctx || this.muted || !this.bgmEnabled || this.bgmVolume <= 0.001) return;
      const activeMode = this.bgmMode;
      const activeCfg = BGM_MODES[activeMode] || BGM_MODES.prep;
      const now = this.ctx.currentTime;
      const step = this.bgmStep++;

      if (activeMode === 'prep') {
        // Warm deep pad pulse every 2 beats
        if (step % 2 === 0) {
          const bFreq = activeCfg.bassSeq[(step / 2) % activeCfg.bassSeq.length];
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
        const cFreq = activeCfg.chimeSeq[step % activeCfg.chimeSeq.length];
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
      } else if (activeMode === 'battle') {
        // Rhythmic bass anchor + soft low-drum heartbeat on even beats
        if (step % 2 === 0) {
          const bFreq = activeCfg.bassSeq[(step / 2) % activeCfg.bassSeq.length];
          const bass = this.ctx.createOscillator();
          const bg = this.ctx.createGain();
          bass.type = 'sine';
          bass.frequency.setValueAtTime(bFreq, now);
          bg.gain.setValueAtTime(0.001, now);
          bg.gain.linearRampToValueAtTime(0.27, now + 0.14);
          bg.gain.exponentialRampToValueAtTime(0.001, now + 1.65);
          bass.connect(bg);
          bg.connect(this.bgmFilter);
          bass.start(now);
          bass.stop(now + 1.72);

          // Soft low-drum heartbeat pulse
          const drum = this.ctx.createOscillator();
          const dg = this.ctx.createGain();
          drum.type = 'sine';
          drum.frequency.setValueAtTime(108, now);
          drum.frequency.exponentialRampToValueAtTime(46, now + 0.14);
          dg.gain.setValueAtTime(0.001, now);
          dg.gain.linearRampToValueAtTime(0.24, now + 0.012);
          dg.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
          drum.connect(dg);
          dg.connect(this.bgmFilter);
          drum.start(now);
          drum.stop(now + 0.20);
        }

        // Crisp tactical harp arpeggio
        const cFreq = activeCfg.chimeSeq[step % activeCfg.chimeSeq.length];
        const osc2 = this.ctx.createOscillator();
        const g2 = this.ctx.createGain();
        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(cFreq, now);
        g2.gain.setValueAtTime(0.001, now);
        g2.gain.linearRampToValueAtTime(0.15, now + 0.03);
        g2.gain.exponentialRampToValueAtTime(0.001, now + 0.82);
        osc2.connect(g2);
        g2.connect(this.bgmFilter);
        osc2.start(now);
        osc2.stop(now + 0.88);
      } else {
        // 'boss' — Urgent Lovecraftian Ritual Pulse (Eb2/D2 tension bass + percussive noise tap)
        const bFreq = activeCfg.bassSeq[step % activeCfg.bassSeq.length];
        const bass = this.ctx.createOscillator();
        const bg = this.ctx.createGain();
        bass.type = (step % 2 === 0) ? 'sawtooth' : 'triangle';
        bass.frequency.setValueAtTime(bFreq, now);
        bg.gain.setValueAtTime(0.001, now);
        bg.gain.linearRampToValueAtTime(step % 2 === 0 ? 0.22 : 0.16, now + 0.05);
        bg.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
        bass.connect(bg);
        bg.connect(this.bgmFilter);
        bass.start(now);
        bass.stop(now + 0.66);

        // Deep ritual drum on even beats
        if (step % 2 === 0) {
          const drum = this.ctx.createOscillator();
          const dg = this.ctx.createGain();
          drum.type = 'sine';
          drum.frequency.setValueAtTime(118, now);
          drum.frequency.exponentialRampToValueAtTime(42, now + 0.15);
          dg.gain.setValueAtTime(0.001, now);
          dg.gain.linearRampToValueAtTime(0.28, now + 0.01);
          dg.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
          drum.connect(dg);
          dg.connect(this.bgmFilter);
          drum.start(now);
          drum.stop(now + 0.21);
        }

        // Soft percussive noise tap on off-beats (and light accent on downbeat)
        const nBuf = this.getNoiseBuffer();
        if (nBuf) {
          const nSrc = this.ctx.createBufferSource();
          nSrc.buffer = nBuf;
          const nFilt = this.ctx.createBiquadFilter();
          nFilt.type = 'bandpass';
          nFilt.frequency.setValueAtTime(step % 2 === 1 ? 1450 : 900, now);
          nFilt.Q.setValueAtTime(2.4, now);
          const ng = this.ctx.createGain();
          ng.gain.setValueAtTime(0.001, now);
          ng.gain.linearRampToValueAtTime(step % 2 === 1 ? 0.14 : 0.08, now + 0.006);
          ng.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
          nSrc.connect(nFilt);
          nFilt.connect(ng);
          ng.connect(this.bgmFilter);
          nSrc.start(now, Math.random() * 0.35, 0.075);
        }

        // Haunting high Phrygian/tritone motif
        if (step % 2 === 0 || step % 4 === 3) {
          const cFreq = activeCfg.chimeSeq[step % activeCfg.chimeSeq.length];
          const osc2 = this.ctx.createOscillator();
          const g2 = this.ctx.createGain();
          osc2.type = 'triangle';
          osc2.frequency.setValueAtTime(cFreq, now);
          g2.gain.setValueAtTime(0.001, now);
          g2.gain.linearRampToValueAtTime(0.13, now + 0.025);
          g2.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
          osc2.connect(g2);
          g2.connect(this.bgmFilter);
          osc2.start(now);
          osc2.stop(now + 0.62);
        }
      }
    };

    if (playImmediate) playStep();
    this.bgmTimer = setInterval(playStep, cfg.intervalMs);
  }

  tone(freq, duration = 0.08, type = 'triangle', gain = 0.11, slideTo = null, opts = null) {
    const ctx = this.ensure();
    const vol = gain * this.sfxVolume;
    if (!ctx || vol <= 0.001 || this.activeVoices >= this.maxVoices) return;
    this.activeVoices++;

    const delay = opts?.delay || 0;
    const attack = opts?.attack || 0.003;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(24, freq), now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(24, slideTo), now + duration);

    g.gain.setValueAtTime(0.0008, now);
    g.gain.linearRampToValueAtTime(vol, now + Math.min(attack, duration * 0.35));
    g.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    const out = this._getSfxOut(ctx);
    if (opts?.filterType) {
      const filt = ctx.createBiquadFilter();
      filt.type = opts.filterType;
      filt.frequency.setValueAtTime(opts.filterFreq || freq, now);
      if (opts.filterQ) filt.Q.setValueAtTime(opts.filterQ, now);
      osc.connect(filt);
      filt.connect(g);
    } else {
      osc.connect(g);
    }
    g.connect(out);
    osc.onended = () => { this.activeVoices = Math.max(0, this.activeVoices - 1); };
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  playNoise({
    duration = 0.095,
    gain = 0.11,
    filterType = 'bandpass',
    freqStart = 2200,
    freqEnd = null,
    q = 2.0,
    delay = 0,
    attack = 0.004,
  } = {}) {
    const ctx = this.ensure();
    const vol = gain * this.sfxVolume;
    if (!ctx || vol <= 0.001 || this.activeVoices >= this.maxVoices) return;
    const buf = this.getNoiseBuffer();
    if (!buf) return;

    this.activeVoices++;
    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filt = ctx.createBiquadFilter();
    filt.type = filterType;
    filt.frequency.setValueAtTime(Math.max(40, freqStart), now);
    if (freqEnd) {
      filt.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    }
    filt.Q.setValueAtTime(q, now);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0008, now);
    g.gain.linearRampToValueAtTime(vol, now + Math.min(attack, duration * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    src.connect(filt);
    filt.connect(g);
    g.connect(this._getSfxOut(ctx));
    src.onended = () => { this.activeVoices = Math.max(0, this.activeVoices - 1); };

    const maxOff = Math.max(0, buf.duration - duration - 0.02);
    const offset = maxOff > 0 ? Math.random() * maxOff : 0;
    src.start(now, offset, duration + 0.015);
  }

  // ==================== UI & BOARD INTERACTION SFX ====================

  playDrop() {
    this.tone(240, 0.07, 'sine', 0.14, 420);
  }

  playConnect(linkCount = 1) {
    const semis = Math.min(12, Math.max(0, linkCount - 1));
    const base = 440 * Math.pow(2, semis / 12);
    this.tone(base, 0.09, 'triangle', 0.11, base * 1.12);
  }

  playRotate() {
    // Tactile carved-stone/wood dial click: short 1800->900Hz bandpass transient + warm 420->560Hz triangle tick
    this.playNoise({
      duration: 0.032,
      gain: 0.085,
      filterType: 'bandpass',
      freqStart: 1800,
      freqEnd: 900,
      q: 2.6,
      attack: 0.002,
    });
    this.tone(420, 0.042, 'triangle', 0.075, 560, { attack: 0.003 });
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

  // ==================== ORGANIC COMBAT SFX (v0.8.1) ====================

  playCast(style = 'orb') {
    const now = nowMs();
    if (now - this.lastCastTs < 60) return;
    this.lastCastTs = now;

    if (style === 'solar') {
      this.playNoise({
        duration: 0.075,
        gain: 0.052,
        filterType: 'bandpass',
        freqStart: 1100,
        freqEnd: 2600,
        q: 1.6,
        attack: 0.005,
      });
      this.tone(523.25, 0.08, 'triangle', 0.058, 784, { attack: 0.006 });
      this.tone(1046.5, 0.065, 'sine', 0.03, 1174.66, { delay: 0.014, attack: 0.006 });
    } else if (style === 'eldritch') {
      this.playNoise({
        duration: 0.085,
        gain: 0.055,
        filterType: 'bandpass',
        freqStart: 680,
        freqEnd: 1480,
        q: 2.8,
        attack: 0.008,
      });
      this.tone(311.13, 0.095, 'sine', 0.058, 233.08, { attack: 0.008 });
      this.tone(466.16, 0.07, 'triangle', 0.028, 415.3, { delay: 0.018, attack: 0.007 });
    } else if (style === 'frost') {
      this.playNoise({
        duration: 0.068,
        gain: 0.046,
        filterType: 'highpass',
        freqStart: 2900,
        freqEnd: 4200,
        q: 1.5,
        attack: 0.004,
      });
      this.tone(1174.66, 0.075, 'sine', 0.046, 1567.98, { attack: 0.005 });
      this.tone(1760, 0.065, 'triangle', 0.026, 1975.53, { delay: 0.016, attack: 0.005 });
    } else if (style === 'lunar') {
      this.playNoise({
        duration: 0.085,
        gain: 0.042,
        filterType: 'bandpass',
        freqStart: 1500,
        freqEnd: 980,
        q: 2.2,
        attack: 0.01,
      });
      this.tone(659.25, 0.105, 'sine', 0.052, 880, { attack: 0.01 });
      this.tone(987.77, 0.085, 'triangle', 0.028, 1318.51, { delay: 0.02, attack: 0.01 });
    } else {
      // 'orb' default
      this.playNoise({
        duration: 0.072,
        gain: 0.048,
        filterType: 'bandpass',
        freqStart: 1400,
        freqEnd: 760,
        q: 2.0,
        attack: 0.005,
      });
      this.tone(520, 0.075, 'sine', 0.055, 740, { attack: 0.005 });
    }
  }

  playLightning() {
    const now = nowMs();
    if (now - this.lastLightningTs < 85) return;
    this.lastLightningTs = now;
    // Brief highpass electric crack
    this.playNoise({
      duration: 0.068,
      gain: 0.115,
      filterType: 'highpass',
      freqStart: 4200,
      freqEnd: 1300,
      q: 1.1,
      attack: 0.002,
    });
    // Rapid descending pitched zap
    this.tone(1850, 0.088, 'sawtooth', 0.062, 190, {
      attack: 0.002,
      filterType: 'bandpass',
      filterFreq: 1400,
      filterQ: 1.6,
    });
    // Subtle warm sub thump
    this.tone(132, 0.16, 'sine', 0.125, 44, { attack: 0.005 });
  }

  playShieldGain() {
    const now = nowMs();
    if (now - this.lastShieldGainTs < 90) return;
    this.lastShieldGainTs = now;
    // Soft crystalline harmonic chime (high triangle fifth)
    this.tone(880, 0.14, 'triangle', 0.056, 892, { attack: 0.008 });
    this.tone(1318.51, 0.16, 'triangle', 0.044, 1332, { delay: 0.028, attack: 0.008 });
  }

  playSlash(style = 'sword', isCrit = false) {
    const now = nowMs();
    if (now - this.lastSlashTs < (isCrit ? 34 : 52)) return;
    this.lastSlashTs = now;

    if (style === 'heavy') {
      // Heavy impact: lowpass noise thud (480Hz, 0.13s) + deep sub-bass punch (135Hz -> 42Hz)
      this.playNoise({
        duration: 0.13,
        gain: 0.15,
        filterType: 'lowpass',
        freqStart: 480,
        freqEnd: 170,
        q: 1.0,
      });
      this.tone(135, 0.14, 'sine', 0.17, 42);
    } else if (style === 'claw') {
      // Claw rip: crisp double high-pass rip (3400Hz -> 1600Hz), 2 staggered bursts 38ms apart
      this.playNoise({
        duration: 0.068,
        gain: 0.095,
        filterType: 'highpass',
        freqStart: 3400,
        freqEnd: 1600,
        q: 1.4,
        delay: 0,
      });
      this.playNoise({
        duration: 0.072,
        gain: 0.105,
        filterType: 'highpass',
        freqStart: 3400,
        freqEnd: 1600,
        q: 1.5,
        delay: 0.038,
      });
      this.tone(1100, 0.045, 'triangle', 0.045, 520, { delay: 0.038 });
    } else {
      // 'sword' / 'spear': bandpass noise sweep (2600Hz -> 850Hz, Q=2.2, 0.095s) + metallic sine transient (980Hz -> 420Hz)
      this.playNoise({
        duration: 0.095,
        gain: 0.115,
        filterType: 'bandpass',
        freqStart: 2600,
        freqEnd: 850,
        q: 2.2,
      });
      const startF = style === 'spear' ? 1080 : 980;
      const endF = style === 'spear' ? 460 : 420;
      this.tone(startF, 0.075, 'sine', 0.085, endF);
    }

    if (isCrit) {
      // Bright golden metallic shimmer (1320Hz + 1980Hz triangle, 0.12s)
      this.tone(1320, 0.12, 'triangle', 0.08, 1360);
      this.tone(1980, 0.12, 'triangle', 0.06, 2040, { delay: 0.014 });
    }
  }

  playBlock() {
    const now = nowMs();
    if (now - this.lastBlockTs < 75) return;
    this.lastBlockTs = now;
    // Metallic shield clang (640Hz + 960Hz bandpass ping + 150Hz dull body thud)
    this.tone(640, 0.085, 'triangle', 0.085, 590, { filterType: 'bandpass', filterFreq: 780, filterQ: 2.5 });
    this.tone(960, 0.075, 'sine', 0.075, 890, { filterType: 'bandpass', filterFreq: 960, filterQ: 2.8, delay: 0.008 });
    this.tone(150, 0.095, 'sine', 0.13, 82);
  }

  playShieldBreak() {
    const now = nowMs();
    if (now - this.lastShieldBreakTs < 95) return;
    this.lastShieldBreakTs = now;
    // Crystalline shatter: highpass noise (3800Hz, 0.14s) + descending glassy pings (1480Hz -> 720Hz)
    this.playNoise({
      duration: 0.14,
      gain: 0.12,
      filterType: 'highpass',
      freqStart: 3800,
      freqEnd: 2200,
      q: 1.3,
    });
    this.tone(1480, 0.095, 'sine', 0.09, 1080);
    this.tone(1140, 0.105, 'triangle', 0.075, 720, { delay: 0.032 });
    this.tone(760, 0.11, 'sine', 0.06, 560, { delay: 0.068 });
  }

  playHeal() {
    const now = nowMs();
    if (now - this.lastHealTs < 120) return;
    this.lastHealTs = now;
    // Gentle ascending celestial chime (587Hz -> 880Hz soft sine)
    this.tone(587.33, 0.16, 'sine', 0.075, 880, { attack: 0.014 });
    this.tone(880, 0.14, 'sine', 0.045, 1174.66, { delay: 0.055, attack: 0.012 });
  }

  playDeath(isBoss = false) {
    const now = nowMs();
    if (!isBoss && now - this.lastDeathTs < 80) return;
    this.lastDeathTs = now;
    if (isBoss) {
      // Dramatic longer sub boom + dark abyssal rumble for Boss defeat
      this.tone(155, 0.56, 'sine', 0.21, 34);
      this.tone(96, 0.48, 'triangle', 0.12, 30, { delay: 0.03 });
      this.playNoise({
        duration: 0.42,
        gain: 0.14,
        filterType: 'lowpass',
        freqStart: 620,
        freqEnd: 95,
        q: 1.4,
      });
    } else {
      // Deep resonant drop (165Hz -> 48Hz) + dark filtered noise poof
      this.tone(165, 0.23, 'sine', 0.14, 48);
      this.playNoise({
        duration: 0.17,
        gain: 0.095,
        filterType: 'lowpass',
        freqStart: 500,
        freqEnd: 120,
        q: 1.2,
      });
    }
  }

  // Upgraded sleek arcane pop + soft noise spark for ranged/magic hits
  playHit(combo = 1, isCrit = false) {
    const now = nowMs();
    if (now - this.lastHitTs < 65) return; // 65ms anti-clipping throttle!
    this.lastHitTs = now;
    const pitch = 290 * Math.pow(1.045, Math.min(combo, 12));
    this.tone(
      isCrit ? pitch * 1.38 : pitch,
      isCrit ? 0.10 : 0.068,
      'sine',
      isCrit ? 0.095 : 0.072,
      pitch * 0.52
    );
    this.playNoise({
      duration: isCrit ? 0.075 : 0.055,
      gain: isCrit ? 0.07 : 0.048,
      filterType: 'bandpass',
      freqStart: isCrit ? 3200 : 2100,
      freqEnd: 950,
      q: 2.0,
    });
    if (isCrit) {
      this.tone(1320, 0.11, 'triangle', 0.07, 1760, { delay: 0.012 });
    }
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
