class SoundEffects {
  private ctx: AudioContext | null = null;
  private muted = false;

  constructor() {
    try {
      const saved = localStorage.getItem('kydai_muted');
      this.muted = saved === 'true';
    } catch {
      this.muted = false;
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(val: boolean): void {
    this.muted = val;
    try {
      localStorage.setItem('kydai_muted', String(val));
    } catch {
      // ignore
    }
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'sine',
    gainVal = 0.08,
    delaySec = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const startAt = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startAt);

    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(gainVal, startAt + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startAt);
    osc.stop(startAt + durationSec + 0.02);
  }

  public playMove(): void {
    this.playTone(420, 0.07, 'triangle', 0.09);
  }

  public playStone(): void {
    this.playTone(580, 0.055, 'sine', 0.07);
  }

  public playCapture(): void {
    this.playTone(523.25, 0.08, 'triangle', 0.1, 0);
    this.playTone(783.99, 0.13, 'sine', 0.11, 0.06);
  }

  public playCheck(): void {
    this.playTone(660, 0.1, 'sawtooth', 0.06, 0);
    this.playTone(880, 0.14, 'triangle', 0.08, 0.08);
  }

  public playCorrect(): void {
    this.playTone(523.25, 0.09, 'sine', 0.1, 0);
    this.playTone(659.25, 0.09, 'sine', 0.1, 0.08);
    this.playTone(783.99, 0.18, 'sine', 0.11, 0.16);
  }

  public playWin(): void {
    this.playTone(523.25, 0.11, 'triangle', 0.1, 0);
    this.playTone(659.25, 0.11, 'triangle', 0.1, 0.1);
    this.playTone(783.99, 0.12, 'triangle', 0.1, 0.2);
    this.playTone(1046.5, 0.28, 'sine', 0.12, 0.31);
  }

  public playLose(): void {
    this.playTone(392, 0.14, 'triangle', 0.08, 0);
    this.playTone(329.63, 0.16, 'triangle', 0.08, 0.13);
    this.playTone(261.63, 0.24, 'sine', 0.08, 0.27);
  }

  public playTick(): void {
    this.playTone(880, 0.03, 'sine', 0.035);
  }
}

export const soundFx = new SoundEffects();
