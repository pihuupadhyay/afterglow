'use strict';

const AfterglowSound = (() => {
  const key = 'stillroom.sound-effects.v1';
  const Audio = window.AudioContext || window.webkitAudioContext;
  const cues = {
    click: [[540, 0, .045, .025]],
    save: [[659.25, 0, .12, .034], [880, .07, .17, .033]],
    open: [[523.25, 0, .14, .027], [659.25, .065, .16, .03], [783.99, .13, .2, .028]],
  };
  let enabled = false, context, output, pending, lastClick = -Infinity;
  try { enabled = localStorage.getItem(key) === 'on'; } catch { /* Keep the in-memory setting. */ }

  function sync() {
    for (const control of document.querySelectorAll('[data-sound-toggle]')) {
      control.setAttribute('aria-checked', String(enabled && Boolean(Audio)));
      control.disabled = !Audio;
      control.querySelector('[data-sound-label]').textContent = !Audio ? 'Sound unavailable' : enabled ? 'Sound on' : 'Sound off';
    }
  }
  function updateOutput() {
    if (output) output.gain.value = enabled && !document.hidden ? 1 : 0;
  }
  function prime() {
    if (!enabled || !Audio || document.hidden) return;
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
  function play(cue) {
    if (!enabled || !cues[cue] || document.hidden) return;
    const requested = performance.now();
    if (cue === 'click' && requested - lastClick < 75) return;
    if (cue === 'click') lastClick = requested;
    prime();
    function sound() {
      if (!enabled || document.hidden || context?.state !== 'running' || performance.now() - requested > 350) return;
      try {
        for (const [frequency, delay, duration, volume] of cues[cue]) {
          const tone = context.createOscillator(), envelope = context.createGain();
          const start = context.currentTime + delay + .006;
          tone.type = 'sine';
          tone.frequency.value = frequency;
          envelope.gain.setValueAtTime(.0001, start);
          envelope.gain.exponentialRampToValueAtTime(volume, start + .009);
          envelope.gain.exponentialRampToValueAtTime(.0001, start + duration);
          tone.connect(envelope);
          envelope.connect(output);
          tone.onended = () => { tone.disconnect(); envelope.disconnect(); };
          tone.start(start);
          tone.stop(start + duration + .01);
        }
      } catch { /* Feedback must never interrupt a journal action. */ }
    }
    if (pending) void pending.then(sound);
    else sound();
  }

  document.addEventListener('click', event => {
    if (!event.isTrusted || !(event.target instanceof Element)) return;
    const button = event.target.closest('button');
    if (button?.hasAttribute('data-sound-toggle') && !button.disabled) {
      enabled = !enabled;
      try { localStorage.setItem(key, enabled ? 'on' : 'off'); } catch { /* Keep the in-memory setting. */ }
      updateOutput();
      sync();
      if (enabled) play('open');
    } else if (button) prime(); // Unlock browser audio before any async save or opening animation.
  }, true);
  document.addEventListener('visibilitychange', updateOutput);
  sync();
  return { play, sync };
})();
