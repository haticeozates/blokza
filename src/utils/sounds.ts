class SoundSystem {
  context: AudioContext | null = null;
  enabled = true;

  init() {
    if (!this.context) {
      try {
        this.context = new (window.AudioContext || (window as any).webkitAudioContext)();
      } catch {
        console.warn("AudioContext not supported");
      }
    }
    if (this.context && this.context.state === 'suspended') {
      this.context.resume();
    }
  }

  playPop() {
    if (!this.enabled || !this.context) return;
    try {
      const osc = this.context.createOscillator();
      const gain = this.context.createGain();
      
      osc.type = 'sine';
      osc.frequency.setValueAtTime(400, this.context.currentTime);
      osc.frequency.exponentialRampToValueAtTime(800, this.context.currentTime + 0.1);
      
      gain.gain.setValueAtTime(0.5, this.context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, this.context.currentTime + 0.1);
      
      osc.connect(gain);
      gain.connect(this.context.destination);
      
      osc.start();
      osc.stop(this.context.currentTime + 0.1);
    } catch {}
  }

  playCrush() {
    if (!this.enabled || !this.context) return;
    try {
      const osc = this.context.createOscillator();
      const gain = this.context.createGain();
      
      osc.type = 'square';
      osc.frequency.setValueAtTime(150, this.context.currentTime);
      osc.frequency.exponentialRampToValueAtTime(40, this.context.currentTime + 0.3);
      
      gain.gain.setValueAtTime(0.6, this.context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, this.context.currentTime + 0.3);
      
      osc.connect(gain);
      gain.connect(this.context.destination);
      
      osc.start();
      osc.stop(this.context.currentTime + 0.3);
    } catch {}
  }

  playCombo() {
    if (!this.enabled || !this.context) return;
    try {
      const osc = this.context.createOscillator();
      const gain = this.context.createGain();
      
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(600, this.context.currentTime);
      osc.frequency.linearRampToValueAtTime(1200, this.context.currentTime + 0.2);
      
      gain.gain.setValueAtTime(0.4, this.context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, this.context.currentTime + 0.3);
      
      osc.connect(gain);
      gain.connect(this.context.destination);
      
      osc.start();
      osc.stop(this.context.currentTime + 0.3);
    } catch {}
  }
}

export const sounds = new SoundSystem();
