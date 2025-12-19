// sound.js
// Procedural Soundscape for Dune Fear Litany

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.droneOsc = null;
    this.lfo = null;
    this.filter = null;
    this.isInitialized = false;
    
    // State
    this.baseFreq = 55; // Low A (A1)
    this.currentFear = 0;
  }

  init() {
    if (this.isInitialized) return;
    
    // Create Audio Context
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioContext();
    
    // Master Gain
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0; // Start silent
    this.masterGain.connect(this.ctx.destination);

    // Filter (Lowpass) - Muffles the sound when calm
    this.filter = this.ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 200;
    this.filter.Q.value = 1;
    this.filter.connect(this.masterGain);

    // Drone Oscillator (Triangle for some harmonics)
    this.droneOsc = this.ctx.createOscillator();
    this.droneOsc.type = 'triangle';
    this.droneOsc.frequency.value = this.baseFreq;
    this.droneOsc.connect(this.filter);

    // LFO for subtle pitch wobble (Instability)
    this.lfo = this.ctx.createOscillator();
    this.lfo.type = 'sine';
    this.lfo.frequency.value = 0.1; // Slow breathing
    
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 2; // +/- 2Hz width
    
    this.lfo.connect(lfoGain);
    lfoGain.connect(this.droneOsc.frequency);

    // Start
    this.droneOsc.start();
    this.lfo.start();
    
    // Initial Fade In
    this.masterGain.gain.setTargetAtTime(0.3, this.ctx.currentTime, 2);
    
    this.isInitialized = true;
    console.log("Audio Initialized");
  }

  update(agitationLevel) {
    if (!this.isInitialized) return;

    // Smooth fear tracking
    // agitationLevel is 0 to 1 (roughly)
    
    // 1. Volume: Agitation makes it louder
    // Base volume 0.2, Max 0.8
    const targetVol = 0.2 + (agitationLevel * 0.6);
    this.masterGain.gain.setTargetAtTime(targetVol, this.ctx.currentTime, 0.1);

    // 2. Filter: Opens up with fear
    // Calm: 200Hz, Fear: 800Hz
    const targetFilter = 200 + (agitationLevel * 1000);
    this.filter.frequency.setTargetAtTime(targetFilter, this.ctx.currentTime, 0.1);

    // 3. Pitch Instability (Detune)
    // Agitation creates dissonance
    const targetDetune = agitationLevel * 50; // cents
    this.droneOsc.detune.setTargetAtTime(targetDetune, this.ctx.currentTime, 0.1);
    
    // 4. LFO Speed (Breath rate of the sound)
    const targetLFO = 0.1 + (agitationLevel * 5); // 0.1Hz -> 5Hz (flutter)
    this.lfo.frequency.setTargetAtTime(targetLFO, this.ctx.currentTime, 0.5);
  }
}

export const soundEngine = new SoundEngine();
