'use strict';

const AfterglowSound = (() => {
  const key = 'stillroom.sound-effects.v1';
  const Audio = window.AudioContext || window.webkitAudioContext;
  const cues = {
    click: [[540, 0, .04, .017]],
    save: [[659.25, 0, .12, .034], [880, .07, .17, .033]],
    open: [[523.25, 0, .14, .027], [659.25, .065, .16, .03], [783.99, .13, .2, .028]],
    tap: [[340, 0, .055, .019, 220]],
    paper: [],
    drawer: [[212, .012, .115, .015, 143]],
    slide: [],
    shimmer: [[659.25, 0, .15, .02], [987.77, .055, .145, .017]],
    squish: [[195, 0, .18, .041, 98], [124, .12, .13, .023, 198]],
  };
  // Filter, starting and ending cutoff, delay, length, level, envelope attack.
  const textures = {
    click: ['bandpass', 1750, 950, 0, .04, .035, .004],
    tap: ['lowpass', 1580, 450, 0, .055, .045, .006],
    paper: ['bandpass', 750, 2100, 0, .23, .056, .049],
    drawer: ['lowpass', 1600, 390, 0, .18, .054, .036],
    slide: ['bandpass', 740, 1550, 0, .15, .052, .032],
    save: ['lowpass', 1250, 650, 0, .1, .037, .015],
    squish: ['lowpass', 1280, 505, 0, .255, .087, .038],
  };
  const lastCue = new Map();
  let enabled = false, activated = false, context, output, noise, pending;
  try { enabled = localStorage.getItem(key) === 'on'; } catch { /* Keep the in-memory setting. */ }

  function sync() {
    for (const control of document.querySelectorAll('[data-sound-toggle]')) {
      control.setAttribute('aria-checked', String(enabled && Boolean(Audio)));
      control.disabled = !Audio;
      control.querySelector('[data-sound-label]').textContent = !Audio ? 'Unavailable' : enabled ? 'On' : 'Off';
    }
  }
  function updateOutput() {
    if (output) output.gain.value = enabled && !document.hidden ? 1 : 0;
  }
  function prime() {
    if (!enabled || !activated || !Audio || document.hidden) return;
    try {
      if (!context) {
        context = new Audio();
        output = context.createGain();
        output.connect(context.destination);
        updateOutput();
      }
      if (context.state !== 'running' && !pending) {
        pending = context.resume().catch(() => {}).finally(() => { pending = undefined; });
      }
    } catch { /* Sound is optional, even when the audio device is unavailable. */ }
  }
  function texture([type, from, to, delay, duration, volume, attack]) {
    if (!noise) {
      noise = context.createBuffer(1, Math.ceil(context.sampleRate * .3), context.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    const grain = context.createBufferSource();
    const filter = context.createBiquadFilter(), envelope = context.createGain();
    const start = context.currentTime + delay + .006;
    grain.buffer = noise;
    filter.type = type;
    filter.Q.value = type === 'bandpass' ? .9 : .5;
    filter.frequency.setValueAtTime(from, start);
    filter.frequency.exponentialRampToValueAtTime(to, start + duration);
    envelope.gain.setValueAtTime(.0001, start);
    envelope.gain.exponentialRampToValueAtTime(volume, start + attack);
    envelope.gain.exponentialRampToValueAtTime(.0001, start + duration);
    grain.connect(filter);
    filter.connect(envelope);
    envelope.connect(output);
    grain.onended = () => { grain.disconnect(); filter.disconnect(); envelope.disconnect(); };
    grain.start(start);
    grain.stop(start + duration + .01);
  }
  function play(cue) {
    if (!enabled || !activated || !Object.hasOwn(cues, cue) || document.hidden) return;
    const requested = performance.now();
    if (requested - (lastCue.get(cue) ?? -Infinity) < (cue === 'squish' ? 240 : 75)) return;
    lastCue.set(cue, requested);
    prime();
    function sound() {
      if (!enabled || document.hidden || context?.state !== 'running' || performance.now() - requested > 350) return;
      try {
        for (const [frequency, delay, duration, volume, end] of cues[cue]) {
          const tone = context.createOscillator(), envelope = context.createGain();
          const start = context.currentTime + delay + .006;
          tone.type = 'sine';
          tone.frequency.value = frequency;
          if (end) {
            tone.frequency.setValueAtTime(frequency, start);
            tone.frequency.exponentialRampToValueAtTime(end, start + duration);
          }
          envelope.gain.setValueAtTime(.0001, start);
          envelope.gain.exponentialRampToValueAtTime(volume, start + .009);
          envelope.gain.exponentialRampToValueAtTime(.0001, start + duration);
          tone.connect(envelope);
          envelope.connect(output);
          tone.onended = () => { tone.disconnect(); envelope.disconnect(); };
          tone.start(start);
          tone.stop(start + duration + .01);
        }
        if (textures[cue]) texture(textures[cue]);
      } catch { /* Feedback must never interrupt a journal action. */ }
    }
    if (pending) void pending.then(sound);
    else sound();
  }

  document.addEventListener('click', event => {
    if (!event.isTrusted || !(event.target instanceof Element)) return;
    activated = true;
    const button = event.target.closest('button');
    if (button?.hasAttribute('data-sound-toggle') && !button.disabled) {
      enabled = !enabled;
      try { localStorage.setItem(key, enabled ? 'on' : 'off'); } catch { /* Keep the in-memory setting. */ }
      updateOutput();
      sync();
      if (enabled) play('squish');
    } else prime(); // Unlock browser audio before an async save or opening animation.
  }, true);
  document.addEventListener('animationstart', event => {
    if (event.animationName === 'object-spring' && event.target.classList?.contains('object-art')) play('squish');
  });
  document.addEventListener('visibilitychange', updateOutput);
  function control() {
    return document.getElementById('asmr-control').content.firstElementChild.cloneNode(true);
  }
  for (const slot of document.querySelectorAll('[data-sound-slot]')) {
    const button = control();
    button.id = slot.dataset.soundSlot;
    slot.replaceWith(button);
  }
  sync();
  return { play, sync, control };
})();
