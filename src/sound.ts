// Garage sounds made in code, so no audio files are needed.
let context: AudioContext | null = null;

function tone(frequency: number, delay = 0, length = 0.1, volume = 0.15,
              type: OscillatorType = 'sine', slideTo?: number) {
  try {
    context ??= new AudioContext();
    void context.resume();
    const start = context.currentTime + delay;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + length);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + length);
    osc.connect(gain).connect(context.destination);
    osc.start(start);
    osc.stop(start + length);
  } catch {
    // no sound on this device
  }
}

/** A short metal tap, like a part touching a steel bin. */
const clank = (pitch: number) => {
  tone(pitch, 0, 0.09, 0.2, 'square');
  tone(pitch * 3.1, 0, 0.05, 0.07, 'triangle');
};

export const sounds = {
  // undo: a short falling "rewind" and a soft thunk
  undo: () => {
    tone(900, 0, 0.2, 0.14, 'triangle', 260);
    clank(260);
  },
  // restart: an impact-wrench rattle that speeds up, then a clank
  restart: () => {
    for (let i = 0; i < 6; i++) tone(700 + i * 110, i * 0.04, 0.03, 0.1, 'square');
    clank(300);
  },
  pick: () => clank(900),
  drop: () => clank(420),
  wrong: () => tone(110, 0, 0.2, 0.18, 'sawtooth'),
  // a bin is full: a ratchet click-click, then a ding
  packed: () => {
    [0, 0.06, 0.12].forEach((d) => tone(1500, d, 0.03, 0.1, 'square'));
    tone(1320, 0.2, 0.45, 0.14);
  },
  // level won: an engine revving up
  win: () => {
    tone(70, 0, 0.7, 0.12, 'sawtooth', 280);
    tone(140, 0, 0.7, 0.05, 'square', 560);
    tone(1320, 0.75, 0.5, 0.12);
  },
};
