import type { SoundMaterial } from './blocks';

class VoxelAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private enabled = true;
  private lastStep = 0;

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.noiseBuffer && this.ctx) {
      const len = Math.floor(this.ctx.sampleRate * 0.5);
      const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }
    return this.ctx;
  }

  private playBurst(
    freq: number,
    endFreq: number,
    duration: number,
    gainVal: number,
    filterType: BiquadFilterType,
    filterFreq: number,
    q = 1.2,
  ) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.setValueAtTime(q, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now, Math.random() * 0.2, duration);

    if (freq > 0) {
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + duration);
      oscGain.gain.setValueAtTime(gainVal * 0.55, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(oscGain);
      oscGain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
    }
  }

  playBreak(mat: SoundMaterial) {
    switch (mat) {
      case 'stone':
        this.playBurst(220, 75, 0.14, 0.18, 'bandpass', 1400, 1.5);
        break;
      case 'wood':
        this.playBurst(180, 90, 0.13, 0.2, 'bandpass', 650, 2.0);
        break;
      case 'glass':
        this.playBurst(1600, 620, 0.18, 0.14, 'highpass', 2400, 1.8);
        break;
      case 'sand':
      case 'snow':
        this.playBurst(0, 0, 0.15, 0.12, 'bandpass', 950, 0.8);
        break;
      case 'leaves':
        this.playBurst(0, 0, 0.14, 0.12, 'bandpass', 2100, 1.0);
        break;
      default:
        this.playBurst(140, 65, 0.12, 0.14, 'lowpass', 900, 1.0);
        break;
    }
  }

  playPlace(mat: SoundMaterial) {
    switch (mat) {
      case 'stone':
        this.playBurst(290, 130, 0.09, 0.16, 'bandpass', 1200, 1.8);
        break;
      case 'wood':
        this.playBurst(230, 115, 0.1, 0.18, 'bandpass', 580, 2.4);
        break;
      case 'glass':
        this.playBurst(1250, 880, 0.09, 0.1, 'highpass', 1800, 1.5);
        break;
      case 'snow':
      case 'sand':
        this.playBurst(110, 60, 0.1, 0.12, 'lowpass', 720, 0.9);
        break;
      case 'leaves':
        this.playBurst(0, 0, 0.09, 0.1, 'bandpass', 1700, 1.2);
        break;
      default:
        this.playBurst(170, 95, 0.09, 0.15, 'lowpass', 760, 1.0);
        break;
    }
  }

  playStep(mat: SoundMaterial, sprint = false) {
    const now = performance.now();
    const interval = sprint ? 290 : 410;
    if (now - this.lastStep < interval) return;
    this.lastStep = now;
    const jitter = 0.9 + Math.random() * 0.2;
    const vol = sprint ? 0.08 : 0.055;
    switch (mat) {
      case 'stone':
        this.playBurst(120 * jitter, 55, 0.06, vol, 'bandpass', 1100 * jitter, 1.4);
        break;
      case 'wood':
        this.playBurst(150 * jitter, 70, 0.07, vol * 1.15, 'bandpass', 520 * jitter, 2.0);
        break;
      case 'snow':
      case 'sand':
        this.playBurst(0, 0, 0.09, vol * 0.9, 'bandpass', 1400 * jitter, 0.7);
        break;
      default:
        this.playBurst(0, 0, 0.07, vol * 0.85, 'lowpass', 850 * jitter, 0.8);
        break;
    }
  }

  playJump() {
    this.playBurst(90, 190, 0.1, 0.06, 'lowpass', 480, 0.9);
  }

  private playTone(freq: number, startOffset: number, duration: number, vol = 0.09) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playCraft() {
    this.playTone(440, 0, 0.12, 0.08);
    this.playTone(660, 0.07, 0.18, 0.09);
  }

  playQuestComplete() {
    this.playTone(523.25, 0, 0.16, 0.1);
    this.playTone(659.25, 0.1, 0.18, 0.1);
    this.playTone(783.99, 0.2, 0.34, 0.12);
  }

  playLevelUp() {
    this.playTone(440, 0, 0.14, 0.09);
    this.playTone(554.37, 0.09, 0.14, 0.09);
    this.playTone(659.25, 0.18, 0.18, 0.1);
    this.playTone(880, 0.28, 0.42, 0.13);
  }
}

export const voxelAudio = new VoxelAudio();
