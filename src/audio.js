// Pure Web Audio API crystalline celesta music box & interactive SFX.
// Zero external audio dependencies — instant start, zero network failures.

const NOTE_FREQ = {
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, Bb4: 466.16, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0, Bb5: 932.33, B5: 987.77,
  C6: 1046.5, D6: 1174.66, E6: 1318.51, G6: 1567.98,
};

// "We Wish You a Merry Christmas" — airy music box arrangement [note, beats, optional bass]
const MELODY_WISH = [
  ['D4', 1, 'G4'],
  ['G4', 1, null], ['G4', 0.5, null], ['A4', 0.5, null], ['G4', 0.5, null], ['F4', 0.5, null],
  ['E4', 1, 'C4'], ['C4', 1, null], ['E4', 1, null],
  ['A4', 1, 'F4'], ['A4', 0.5, null], ['B4', 0.5, null], ['A4', 0.5, null], ['G4', 0.5, null],
  ['F4', 1, 'D4'], ['D4', 1, null], ['D4', 1, null],
  ['B4', 1, 'G4'], ['B4', 0.5, null], ['C5', 0.5, null], ['B4', 0.5, null], ['A4', 0.5, null],
  ['G4', 1, 'E4'], ['E4', 1, null], ['D4', 0.5, null], ['D4', 0.5, null],
  ['E4', 1, 'C4'], ['A4', 1, 'D4'], ['F4', 1, null],
  ['G4', 2.4, 'G4'], [null, 0.8, null],
];

// "Silent Night" (gentle phrase) — transposed to F / C bell register for sparkle
const MELODY_SILENT = [
  ['G5', 1.5, 'C4'], ['A5', 0.5, null], ['G5', 1, null], ['E5', 2.5, 'G4'], [null, 0.5, null],
  ['G5', 1.5, 'C4'], ['A5', 0.5, null], ['G5', 1, null], ['E5', 2.5, 'G4'], [null, 0.5, null],
  ['D6', 2, 'G4'], ['D6', 1, null], ['B5', 2.5, 'B4'], [null, 0.5, null],
  ['C6', 2, 'C4'], ['C6', 1, null], ['G5', 2.5, 'E4'], [null, 0.5, null],
  ['A5', 2, 'F4'], ['A5', 1, null], ['C6', 1.5, 'F4'], ['B5', 0.5, null], ['A5', 1, null],
  ['G5', 1.5, 'C4'], ['A5', 0.5, null], ['G5', 1, null], ['E5', 2.5, 'G4'], [null, 0.5, null],
  ['D6', 2, 'G4'], ['D6', 1, null], ['F5', 1.5, 'B4'], ['D5', 0.5, null], ['B5', 1, null],
  ['C6', 2.5, 'C4'], ['E5', 0.5, null], ['G5', 1, null], ['C5', 3.2, 'C4'], [null, 1.2, null],
];

export class ChristmasAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.delay = null;
    this.enabled = false;
    this.loopTimer = null;
    this.trackIndex = 0;
    this.stepIndex = 0;
    this.tracks = [
      { notes: MELODY_SILENT, beatMs: 490 },
      { notes: MELODY_WISH, beatMs: 420 },
    ];
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      this.ctx = new AudioCtx();

      this.master = this.ctx.createGain();
      this.master.gain.value = 0.28;

      // Subtle lush stereo-like feedback echo for music-box cathedral warmth
      this.delay = this.ctx.createDelay(1.0);
      this.delay.delayTime.value = 0.36;
      const fb = this.ctx.createGain();
      fb.gain.value = 0.32;
      const damp = this.ctx.createBiquadFilter();
      damp.type = 'lowpass';
      damp.frequency.value = 2800;

      this.delay.connect(damp);
      damp.connect(fb);
      fb.connect(this.delay);
      damp.connect(this.master);

      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return true;
  }

  toggle() {
    if (!this.enabled) {
      if (!this.ensureContext()) return false;
      this.enabled = true;
      this.playNote(NOTE_FREQ.C5, 0.22, 1.6);
      this.playNote(NOTE_FREQ.G5, 0.16, 1.8, 0.08);
      this.scheduleNext();
      return true;
    }
    this.enabled = false;
    if (this.loopTimer) {
      clearTimeout(this.loopTimer);
      this.loopTimer = null;
    }
    return false;
  }

  playNote(freq, gainAmount = 0.18, duration = 2.0, offsetSec = 0) {
    if (!this.ctx || !freq) return;
    const now = this.ctx.currentTime + offsetSec;

    // Fundamental sine (warm glass bell)
    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);

    // Subtle crystalline overtone (music box tine)
    const osc2 = this.ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2.0, now);

    // Soft shimmer third harmonic
    const osc3 = this.ctx.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(freq * 3.01, now);

    const g1 = this.ctx.createGain();
    g1.gain.setValueAtTime(0.0001, now);
    g1.gain.linearRampToValueAtTime(gainAmount, now + 0.012);
    g1.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.0001, now);
    g2.gain.linearRampToValueAtTime(gainAmount * 0.2, now + 0.008);
    g2.gain.exponentialRampToValueAtTime(0.0001, now + duration * 0.45);

    const g3 = this.ctx.createGain();
    g3.gain.setValueAtTime(0.0001, now);
    g3.gain.linearRampToValueAtTime(gainAmount * 0.06, now + 0.006);
    g3.gain.exponentialRampToValueAtTime(0.0001, now + duration * 0.28);

    osc1.connect(g1);
    osc2.connect(g2);
    osc3.connect(g3);

    g1.connect(this.master);
    g2.connect(this.master);
    g3.connect(this.master);
    g1.connect(this.delay);

    osc1.start(now);
    osc2.start(now);
    osc3.start(now);
    osc1.stop(now + duration + 0.05);
    osc2.stop(now + duration + 0.05);
    osc3.stop(now + duration + 0.05);
  }

  scheduleNext() {
    if (!this.enabled) return;
    const track = this.tracks[this.trackIndex];
    const [note, beats, bass] = track.notes[this.stepIndex];

    if (note && NOTE_FREQ[note]) {
      this.playNote(NOTE_FREQ[note], 0.16, 2.2);
    }
    if (bass && NOTE_FREQ[bass]) {
      this.playNote(NOTE_FREQ[bass] * 0.5, 0.09, 2.8);
    }

    this.stepIndex += 1;
    if (this.stepIndex >= track.notes.length) {
      this.stepIndex = 0;
      this.trackIndex = (this.trackIndex + 1) % this.tracks.length;
    }

    this.loopTimer = setTimeout(() => this.scheduleNext(), beats * track.beatMs);
  }

  // Interactive upward light-wave chime glissando
  playRippleChime() {
    if (!this.enabled || !this.ctx) return;
    const arp = [NOTE_FREQ.C5, NOTE_FREQ.E5, NOTE_FREQ.G5, NOTE_FREQ.B5, NOTE_FREQ.D6, NOTE_FREQ.G6];
    arp.forEach((f, i) => {
      this.playNote(f, 0.075 - i * 0.006, 1.4, i * 0.048);
    });
  }

  // Mode transition airy bell chord
  playModeShift() {
    if (!this.enabled || !this.ctx) return;
    const chord = [NOTE_FREQ.D5, NOTE_FREQ.A5, NOTE_FREQ.E6];
    chord.forEach((f, i) => this.playNote(f, 0.07, 1.6, i * 0.055));
  }

  // Wish lantern launch & apex star burst
  playWishLaunch() {
    if (!this.enabled || !this.ctx) return;
    const notes = [NOTE_FREQ.G4, NOTE_FREQ.B4, NOTE_FREQ.D5, NOTE_FREQ.G5, NOTE_FREQ.B5, NOTE_FREQ.D6];
    notes.forEach((f, i) => this.playNote(f, 0.085, 1.8, i * 0.09));
  }

  playWishBloom() {
    if (!this.enabled || !this.ctx) return;
    const chord = [NOTE_FREQ.C5, NOTE_FREQ.G5, NOTE_FREQ.C6, NOTE_FREQ.E6, NOTE_FREQ.G6];
    chord.forEach((f, i) => this.playNote(f, 0.095, 2.5, i * 0.035));
  }

  // Soft velvet firework burst pop + sparkle bells
  playFireworkBurst() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;

    // Gentle filtered noise burst
    const bufLen = Math.floor(this.ctx.sampleRate * 0.35);
    const buffer = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufLen * 0.22));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(620 + Math.random() * 340, now);
    filter.Q.value = 0.7;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    noise.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    noise.start(now);

    // Delicate trailing sparkle bell
    const sparkle = [NOTE_FREQ.C6, NOTE_FREQ.E6, NOTE_FREQ.G6];
    const pick = sparkle[Math.floor(Math.random() * sparkle.length)];
    this.playNote(pick, 0.045, 0.9, 0.04 + Math.random() * 0.08);
  }

  // Playful joyful bell pop when unwrapping a gift box
  playGiftOpen() {
    if (!this.enabled || !this.ctx) return;
    const notes = [NOTE_FREQ.E5, NOTE_FREQ.G5, NOTE_FREQ.B5, NOTE_FREQ.E6];
    notes.forEach((f, i) => this.playNote(f, 0.085, 1.4, i * 0.055));
  }

  // Majestic shimmering celestial chord when clicking the top Bethlehem star
  playStarBlessing() {
    if (!this.enabled || !this.ctx) return;
    const chord = [NOTE_FREQ.C5, NOTE_FREQ.E5, NOTE_FREQ.G5, NOTE_FREQ.C6, NOTE_FREQ.E6, NOTE_FREQ.G6];
    chord.forEach((f, i) => this.playNote(f, 0.085 - i * 0.008, 2.8, i * 0.04));
  }

  // Dreamy cosmic pulse for galaxy supernova & vortex turbo surge
  playPulseBurst() {
    if (!this.enabled || !this.ctx) return;
    const notes = [NOTE_FREQ.D5, NOTE_FREQ.F5, NOTE_FREQ.A5, NOTE_FREQ.D6];
    notes.forEach((f, i) => this.playNote(f, 0.075, 1.9, i * 0.045));
  }

  // Soft sparkling bell rustle when shaking snow off the realistic spruce
  playSnowShake() {
    if (!this.enabled || !this.ctx) return;
    const bells = [NOTE_FREQ.G5, NOTE_FREQ.B5, NOTE_FREQ.D6, NOTE_FREQ.G6];
    bells.forEach((f, i) => this.playNote(f, 0.048, 1.1, i * 0.065 + Math.random() * 0.02));
  }

  // Crisp playful brass jingle bell chime when ringing a hanging bell
  playJingleBell() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const freqs = [1567.98, 2093.0, 2637.02, 3135.96, 3951.07];
    freqs.forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f + (Math.random() - 0.5) * 14, now);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.085 / (1 + i * 0.45), now + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.95 + i * 0.08);
      osc.connect(g);
      g.connect(this.master);
      g.connect(this.delay);
      osc.start(now);
      osc.stop(now + 1.25);
    });
  }

  // Playful snap & falling pop when knocking an apple off the branch
  playAppleDrop() {
    if (!this.enabled || !this.ctx) return;
    this.playNote(NOTE_FREQ.E5, 0.08, 0.35);
    this.playNote(NOTE_FREQ.C5, 0.065, 0.32, 0.07);
  }

  // Soft wooden/snow thud bounce when an apple hits the ground
  playAppleBounce() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.exponentialRampToValueAtTime(88, now + 0.11);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  // Delicate crystalline bulb toggle click/ping
  playBulbClick(isOn = true) {
    if (!this.enabled || !this.ctx) return;
    this.playNote(isOn ? NOTE_FREQ.A5 : NOTE_FREQ.D5, 0.07, 0.65);
    if (isOn) this.playNote(NOTE_FREQ.E6, 0.045, 0.75, 0.04);
  }

  // Light playful xylophone ping when spinning a candy cane
  playCandySpin() {
    if (!this.enabled || !this.ctx) return;
    [NOTE_FREQ.G5, NOTE_FREQ.B5, NOTE_FREQ.D6, NOTE_FREQ.G6].forEach((f, i) => {
      this.playNote(f, 0.055, 0.48, i * 0.042);
    });
  }

  // Sweeping romantic ascending harp shimmer as sky fireworks swirl into the blessing text
  playSkyConvergence() {
    if (!this.enabled || !this.ctx) return;
    const notes = [NOTE_FREQ.C5, NOTE_FREQ.E5, NOTE_FREQ.G5, NOTE_FREQ.B5, NOTE_FREQ.C6, NOTE_FREQ.E6, NOTE_FREQ.G6];
    notes.forEach((f, i) => {
      this.playNote(f, 0.075 - i * 0.004, 2.4, i * 0.09);
    });
  }
}
