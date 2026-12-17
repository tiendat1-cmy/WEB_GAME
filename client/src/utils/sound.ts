class SoundManager {
  private ctx: AudioContext | null = null;
  private muted = false;

  constructor() {
    try {
      this.muted = localStorage.getItem('sam_muted') === '1';
    } catch {
      this.muted = false;
    }
  }

  private getCtx(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(val: boolean): void {
    this.muted = val;
    try {
      localStorage.setItem('sam_muted', val ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainVal = 0.08,
    delay = 0
  ): void {
    const ctx = this.getCtx();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playSelect(): void {
    this.tone(620, 0.055, 'triangle', 0.05);
  }

  public playCard(): void {
    this.tone(240, 0.08, 'triangle', 0.11);
    this.tone(420, 0.06, 'sine', 0.05, 0.015);
  }

  public playPass(): void {
    this.tone(180, 0.11, 'sine', 0.06);
  }

  public playTurnAlert(): void {
    this.tone(587.33, 0.12, 'sine', 0.06);
    this.tone(880, 0.16, 'sine', 0.06, 0.09);
  }

  public playSam(): void {
    this.tone(523.25, 0.14, 'triangle', 0.09, 0);
    this.tone(659.25, 0.14, 'triangle', 0.09, 0.1);
    this.tone(783.99, 0.28, 'triangle', 0.1, 0.2);
  }

  public playChop(): void {
    this.tone(150, 0.18, 'sawtooth', 0.08, 0);
    this.tone(310, 0.22, 'triangle', 0.09, 0.05);
  }

  public playWin(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => this.tone(f, 0.24, 'triangle', 0.08, idx * 0.09));
  }

  public playLose(): void {
    this.tone(392, 0.18, 'sine', 0.06, 0);
    this.tone(311.13, 0.26, 'sine', 0.06, 0.14);
  }
}

export const sound = new SoundManager();
