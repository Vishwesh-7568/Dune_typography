
// --- CONFIGURATION ---
const CONFIG = {
  fearDecay: 0.1,        // Faster decay for snappy return
  fearPropagation: 0.05, // Lower propagation to focus on cursor
  maxDist: 150,          // Tighter radius
  baseWeight: 500,       // Medium default
  maxWeight: 900,        // Bold/Black max
  baseWidth: 100,        // Normal width
  minWidth: 100,         // Keep width stable for this request? Or slight var? Let's keep it stable or subtle.
  semanticWeights: {
    // Keep these but maybe less influence on base weight if user wants uniform medium default
    // We will use these to modulate RESISTANCE rather than base visual weight
    'fear': 1.5,
    'mind-killer': 2.0,
    'obliteration': 1.8,
  }
};

// --- UTILS ---
const lerp = (start, end, factor) => start + (end - start) * factor;
const dist = (x1, y1, x2, y2) => Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);
const clamp = (val, min, max) => Math.min(Math.max(val, min), max);

// --- CLASS: LETTER ---
class Letter {
  constructor(char, element, index, wordWeight = 1) {
    this.char = char;
    this.element = element;
    this.index = index;
    this.wordWeight = wordWeight; // Semantic mass

    // State
    this.fear = 0;   // 0 to 1
    this.memory = 0; // Interaction count
    this.phase = Math.random() * Math.PI * 2; // Unique breathing phase

    // Position tracking (relative to viewport)
    this.rect = this.element.getBoundingClientRect();
    this.x = this.rect.left + this.rect.width / 2;
    this.y = this.rect.top + this.rect.height / 2;

    // Physics / Visuals
    this.currentWght = CONFIG.baseWeight;
    this.currentWdth = CONFIG.baseWidth;
    this.currentSlnt = 0;
    this.currentY = 0;
    this.currentGlow = 0;
  }

  update(mouse, scrollSpeed, leftNeighbor, rightNeighbor, globalTension) {
    // 1. Update Position (optimization: only do this occasionally or assumes fixed mostly)
    // For now we assume typical static layout, but if we wanted full physics we'd track this constantly.
    // Let's stick to cached rects + scroll offset for performance unless resize.
    const screenY = this.y - cachedScrollY; // Use global cached scroll

    // 2. Input: Cursor Interaction
    const d = dist(mouse.x, mouse.y, this.x, screenY);
    const proximity = clamp(1 - d / CONFIG.maxDist, 0, 1);

    // 3. Fear Logic
    // Source Fear: Movement + Proximity
    const mouseVelocity = Math.sqrt(mouse.vx ** 2 + mouse.vy ** 2);
    const agitation = proximity * (mouseVelocity * 0.5); // Velocity triggers fear

    if (agitation > 0.1) {
      this.fear += agitation * 0.1;
      this.memory += 0.01;
    }

    // Fear from Neighbors (Diffusion)
    // Neighbors share their fear with us
    let neighborFear = 0;
    if (leftNeighbor) neighborFear += leftNeighbor.fear;
    if (rightNeighbor) neighborFear += rightNeighbor.fear;

    // We inherit a fraction of neighbor tension
    this.fear += neighborFear * CONFIG.fearPropagation * (1.0 / this.wordWeight); // Mass resists fear

    // Decay
    this.fear *= (1 - CONFIG.fearDecay);
    this.fear = clamp(this.fear, 0, 1);

    // 4. Breathing (Cellular)
    // Phase advances based on tension. High tension = erratic/fast.
    const breathSpeed = 0.03 + (this.fear * 0.1);
    this.phase += breathSpeed;
    const breath = Math.sin(this.phase);

    // 5. Visual Mapping Calculations

    // WEIGHT
    // Default: Medium (500)
    // Cursor Near: Bold (up to 900)
    // We use 'proximity' (0 to 1) directly for the simplest "follows cursor" feel
    let targetWght = CONFIG.baseWeight + (proximity * 400); // 500 + (0..1 * 400) = 500..900

    // Add subtle breath?
    // targetWght += breath * 10; 

    // WIDTH
    // Keep relatively stable or subtle toggle
    let targetWdth = CONFIG.baseWidth;

    // ATTENTION / LOOKING (Slant)
    // If close and relatively calm, lean towards cursor
    let targetSlnt = 0;
    if (proximity > 0.0 && this.fear < 0.5) {
      const dx = mouse.x - this.x;
      // -10 to 0 usually. Let's say max lean is -10 (left) or 10 (right) depending on font support.
      // Roboto Flex slnt is usually just italic (-10). 
      // We can use transform skewX if font doesn't support bi-directional slant well.
      // Let's stick to font 'slnt' (-10 is italic/right lean usually).
      // Actually Roboto Flex 'slnt' is -10 deg (leaning right). 0 is upright.
      targetSlnt = map(clamp(dx, -200, 200), -200, 200, 5, -10); // Simple inverted mapping
    }

    // Jitter (High Fear)
    if (this.fear > 0.8) {
      targetSlnt += (Math.random() - 0.5) * 15;
    }

    // GOLDEN GLOW (Reward)
    // If calm and hovering
    let targetGlow = 0;
    if (this.fear < 0.3 && proximity > 0.8 && mouseVelocity < 2) {
      targetGlow = 1;
    }

    // MEMORY / GRAVITY
    // Long term fatigue
    // We simulate gravity by adding a small Y offset based on memory/time
    // But "Posturing" means they lift up when attentive
    let targetY = 0;
    if (proximity > 0.5) targetY = -5; // Lift on attention
    targetY += this.memory * 0.5; // Sink slowly with age

    // 6. Apply Smoothing (Lerp)
    // Semantic weight makes them heavier/slower to change
    const smooth = 0.1 / this.wordWeight;

    this.currentWght = lerp(this.currentWght, targetWght, smooth);
    this.currentWdth = lerp(this.currentWdth, targetWdth, smooth);
    this.currentSlnt = lerp(this.currentSlnt, targetSlnt, smooth);
    this.currentY = lerp(this.currentY, targetY, smooth);
    this.currentGlow = lerp(this.currentGlow, targetGlow, 0.05);

    // 7. Render
    this.render();
  }

  render() {
    // Optimization: Throttling DOM updates
    // Only update if changes are significant enough to be visible
    const wghtInt = Math.round(this.currentWght);
    const wdthInt = Math.round(this.currentWdth);
    const slntInt = Math.round(this.currentSlnt);
    const yInt = Math.round(this.currentY * 10) / 10; // 0.1px precision

    const style = this.element.style;

    // Check against last render state attached to element or class?
    // Let's attach to class instance
    if (this._lastWght !== wghtInt || this._lastWdth !== wdthInt || this._lastSlnt !== slntInt) {
      style.fontVariationSettings = `'wght' ${wghtInt}, 'wdth' ${wdthInt}, 'slnt' ${slntInt}`;
      this._lastWght = wghtInt;
      this._lastWdth = wdthInt;
      this._lastSlnt = slntInt;
    }

    if (this._lastY !== yInt) {
      style.transform = `translateY(${yInt}px)`;
      this._lastY = yInt;
    }

    if (Math.abs(this.currentGlow - this._lastGlow) > 0.05 || (this.currentGlow === 0 && this._lastGlow !== 0)) {
      if (this.currentGlow > 0.01) {
        const alpha = this.currentGlow * 0.6;
        const radius = this.currentGlow * 15;
        style.color = 'var(--color-text)'; // Ensure base color
        style.textShadow = `0 0 ${radius}px rgba(204, 185, 142, ${alpha})`;
      } else {
        style.textShadow = 'none';
      }
      this._lastGlow = this.currentGlow;
    } else {
      // Initialize lastGlow if undefined
      if (this._lastGlow === undefined) this._lastGlow = 0;
    }
  }
}

// --- MAIN SYSTEM ---

const state = {
  letters: [],
  mouse: { x: window.innerWidth / 2, y: window.innerHeight / 2, vx: 0, vy: 0 },
  lastMouse: { x: 0, y: 0, time: 0 },
  globalTension: 0
};

function map(value, low1, high1, low2, high2) {
  return low2 + (high2 - low2) * (value - low1) / (high1 - low1);
}

// Init
function init() {
  const container = document.querySelector('.litany-container');
  // Re-process text into spans
  // We need to preserve lines though for layout?
  // Yes, structure: Line > Word > Char

  const lines = document.querySelectorAll('.litany-line');
  state.letters = [];

  lines.forEach(line => {
    const text = line.innerText;
    line.innerHTML = ''; // Clear

    const words = text.split(' ');
    words.forEach(wordText => {
      const wordSpan = document.createElement('span');
      wordSpan.className = 'litany-word';

      // Calc semantic weight
      let weight = 1;
      const cleanWord = wordText.toLowerCase().replace(/[^a-z]/g, '');
      if (CONFIG.semanticWeights[cleanWord]) {
        weight = CONFIG.semanticWeights[cleanWord];
      }

      // Split to chars
      const chars = wordText.split('');
      chars.forEach(char => {
        const charSpan = document.createElement('span');
        charSpan.innerText = char;
        charSpan.className = 'litany-char';
        wordSpan.appendChild(charSpan);

        const letterObj = new Letter(char, charSpan, state.letters.length, weight);
        state.letters.push(letterObj);
      });

      line.appendChild(wordSpan);
      line.appendChild(wordSpan);

      // Add space (custom treatment for periods)
      // Check if word ends with '.' or '...' to apply tighter spacing if needed
      if (wordText.endsWith('.') || wordText.endsWith('...')) {
        const spaceSpan = document.createElement('span');
        spaceSpan.className = 'period-space';
        spaceSpan.innerHTML = '&nbsp;'; // Use non-breaking space or standard space
        line.appendChild(spaceSpan);
      } else {
        line.appendChild(document.createTextNode(' '));
      }
    });
  });

  // Recalculate rects after layout flush
  setTimeout(() => {
    state.letters.forEach(l => {
      l.rect = l.element.getBoundingClientRect();
      l.x = l.rect.left + l.rect.width / 2;
      l.y = l.rect.top + l.rect.height / 2;
    });
  }, 100);
}

// Input Handling
// Input Handling
// Touch & Mouse unification
const updateMouse = (x, y) => {
  const now = performance.now();
  const dt = now - state.lastMouse.time;
  if (dt > 0) {
    state.mouse.vx = (x - state.lastMouse.x) / dt;
    state.mouse.vy = (y - state.lastMouse.y) / dt;
  }
  state.mouse.x = x;
  state.mouse.y = y;
  state.lastMouse.x = x;
  state.lastMouse.y = y;
  state.lastMouse.time = now;
};

window.addEventListener('mousemove', e => updateMouse(e.clientX, e.clientY));
window.addEventListener('touchmove', e => {
  // Prevent default to avoid scroll fighting if needed, but here we want scroll? 
  // Let's just track touch.
  const touch = e.touches[0];
  updateMouse(touch.clientX, touch.clientY);
}, { passive: true });

// Scroll Optimization
let cachedScrollY = window.scrollY;
window.addEventListener('scroll', () => {
  cachedScrollY = window.scrollY;
}, { passive: true });

// Loop
function loop() {
  const mouseSpeed = Math.sqrt(state.mouse.vx ** 2 + state.mouse.vy ** 2);

  // Update Letters
  for (let i = 0; i < state.letters.length; i++) {
    const l = state.letters[i];
    const left = i > 0 ? state.letters[i - 1] : null;
    const right = i < state.letters.length - 1 ? state.letters[i + 1] : null;

    // Update
    l.update(state.mouse, 0, left, right, state.globalTension);
  }

  // Decay Mouse Velocity
  state.mouse.vx *= 0.9;
  state.mouse.vy *= 0.9;

  // Audio Updates
  if (window.soundEngine) {
    // Calculate aggregate tension/fear
    // Average fear of all letters is one metric, or just mouse agitation
    let avgFear = 0;
    state.letters.forEach(l => avgFear += l.fear);
    avgFear /= state.letters.length;

    // Or peak fear? Use agitation
    const agitation = Math.min(mouseSpeed * 0.1, 1);

    // Mix: Base fear + Agitation
    const totalTension = Math.max(avgFear, agitation);
    window.soundEngine.update(totalTension);
  }

  requestAnimationFrame(loop);
}

// Run
document.addEventListener('DOMContentLoaded', () => {
  init();
  loop();

  // Audio start intervention
  const startAudio = () => {
    import('./sound.js').then(module => {
      module.soundEngine.init();
      window.soundEngine = module.soundEngine; // Expose for loop
    });
    document.removeEventListener('click', startAudio);
    document.removeEventListener('touchstart', startAudio);

    // Fade out help text if we added any (future)
  };

  document.addEventListener('click', startAudio);
  document.addEventListener('touchstart', startAudio);
});
