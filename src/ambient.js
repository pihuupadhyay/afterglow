'use strict';

const StillroomAmbient = (() => {
  const lang = 'en-US';
  const recognitionType = () => globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition;
  const options = { langs: [lang], processLocally: true };

  async function speechState() {
    const Type = recognitionType();
    if (typeof Type?.available !== 'function') return 'unavailable';
    try { return await Type.available(options); } catch { return 'unavailable'; }
  }
  async function installSpeech() {
    const Type = recognitionType();
    if (typeof Type?.install !== 'function') return false;
    try { return await Type.install({ langs: [lang] }); } catch { return false; }
  }

  function create({ status, transcript, audio, stopped }) {
    let stream, recorder, recognizer, timer, objectURL, generation = 0, requesting = false;
    function stopTracks() {
      stream?.getTracks().forEach(track => track.stop());
      stream = undefined;
    }
    function stop() {
      clearTimeout(timer);
      if (requesting) {
        requesting = false;
        generation++;
        status('Microphone request canceled.'); stopped();
      }
      try { recognizer?.stop(); } catch { /* Recognition may already have ended. */ }
      if (recorder?.state === 'recording') recorder.stop();
      else stopTracks();
    }
    function close() {
      generation++;
      stop();
      stopTracks();
      if (objectURL) URL.revokeObjectURL(objectURL);
      objectURL = undefined;
      recorder = recognizer = undefined;
    }
    async function start(allowTranscription) {
      close();
      const run = generation;
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder !== 'function') {
        status('Recording needs a supported browser on HTTPS. You can still type notes.'); stopped(); return;
      }
      try {
        requesting = true;
        status('Waiting for microphone access…');
        const input = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (run !== generation) { input.getTracks().forEach(track => track.stop()); return; }
        requesting = false;
        if (document.hidden) {
          input.getTracks().forEach(track => track.stop());
          status('Recording did not start because the page is no longer visible.'); stopped(); return;
        }
        stream = input;
        const capture = new MediaRecorder(input);
        recorder = capture;
        const parts = [];
        capture.ondataavailable = event => { if (event.data.size && run === generation) parts.push(event.data); };
        capture.onerror = () => {
          if (run !== generation) return;
          close(); status('The microphone stopped unexpectedly.'); stopped();
        };
        capture.onstop = () => {
          if (run !== generation) return;
          stopTracks();
          if (parts.length) {
            const file = new Blob(parts, { type: capture.mimeType });
            objectURL = URL.createObjectURL(file);
            audio(objectURL, file.type);
          }
          status('Recording stopped. Audio and unsaved notes are cleared when you leave.');
          stopped();
        };
        capture.start();
        status('Recording… Stops after 60 seconds or when you leave.');
        timer = setTimeout(stop, 60000);
        const Type = recognitionType();
        if (allowTranscription && Type) {
          try {
            const engine = new Type();
            // Never fall back to a browser recognition service that may receive audio.
            if (!('processLocally' in engine)) return;
            engine.processLocally = true;
            engine.lang = lang;
            engine.continuous = true;
            engine.onresult = event => {
              if (run !== generation) return;
              for (let i = event.resultIndex; i < event.results.length; i++) {
                if (event.results[i].isFinal) transcript(event.results[i][0].transcript);
              }
            };
            engine.onerror = () => { if (run === generation) status('Live transcription stopped. Audio is still recording locally.'); };
            recognizer = engine;
            engine.start(input.getAudioTracks()[0]);
          } catch { status('This browser couldn’t start on-device transcription. Audio is still recording locally.'); }
        }
      } catch (error) {
        if (run !== generation) return;
        requesting = false;
        close();
        status(error.name === 'NotAllowedError' ? 'Microphone permission was not granted.' : 'The microphone could not be opened.');
        stopped();
      }
    }
    return { start, stop, close };
  }
  return { create, installSpeech, speechState };
})();
