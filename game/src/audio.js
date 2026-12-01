// Small WebAudio synth: no audio files, every sound is built from oscillators
// and filtered noise at the moment it plays.
export function createAudio() {
  let ctx = null;
  let enabled = true;

  function context() {
    if (!ctx) {
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch {
        return null;
      }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, seconds, type, gainValue, slideTo) {
    if (!enabled) return;
    const ac = context();
    if (!ac) return;
    try {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ac.currentTime);
      if (slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), ac.currentTime + seconds);
      gain.gain.setValueAtTime(gainValue, ac.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + seconds);
      osc.connect(gain).connect(ac.destination);
      osc.start();
      osc.stop(ac.currentTime + seconds);
    } catch {
      // Audio is decoration; a failure never stops the game.
    }
  }

  function noise(seconds, gainValue, lowpass) {
    if (!enabled) return;
    const ac = context();
    if (!ac) return;
    try {
      const len = Math.floor(ac.sampleRate * seconds);
      const buffer = ac.createBuffer(1, len, ac.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const source = ac.createBufferSource();
      source.buffer = buffer;
      const filter = ac.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowpass;
      const gain = ac.createGain();
      gain.gain.value = gainValue;
      source.connect(filter).connect(gain).connect(ac.destination);
      source.start();
    } catch {
      // Audio is decoration; a failure never stops the game.
    }
  }

  return {
    unlock() {
      context();
    },
    setEnabled(value) {
      enabled = value;
    },
    chop() {
      noise(0.09, 0.25, 900);
      tone(140, 0.08, 'square', 0.08, 70);
    },
    mine() {
      tone(220, 0.07, 'square', 0.1, 110);
      noise(0.06, 0.18, 2400);
    },
    pickup() {
      tone(660, 0.09, 'sine', 0.12, 990);
    },
    eat() {
      tone(320, 0.08, 'sine', 0.12, 520);
      tone(480, 0.1, 'sine', 0.08, 640);
    },
    craft() {
      tone(523, 0.12, 'triangle', 0.12);
      setTimeout(() => tone(784, 0.16, 'triangle', 0.12), 90);
    },
    hurt() {
      tone(110, 0.18, 'sawtooth', 0.14, 55);
    },
    swing() {
      noise(0.08, 0.1, 1600);
    },
    kill() {
      tone(300, 0.16, 'square', 0.1, 60);
      noise(0.12, 0.14, 700);
    },
    howl() {
      tone(520, 0.7, 'sine', 0.07, 240);
      setTimeout(() => tone(392, 0.6, 'sine', 0.05, 196), 250);
    },
    win() {
      [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'triangle', 0.12), i * 130));
    },
    lose() {
      [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.28, 'triangle', 0.1), i * 160));
    },
  };
}
