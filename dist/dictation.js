import { voiceAudio } from './voice-audio.js';
import { icon } from './icons.js';

export function guestDictation(root, append) {
  let current = null;
  const stopTracks = (s) => s.stream?.getTracks().forEach((track) => track.stop());
  function draw(s, status) {
    const waiting = s.phase === 'upload' || s.phase === 'permission';
    s.button.disabled = waiting;
    s.button.setAttribute('aria-pressed', String(s.phase === 'record'));
    s.button.innerHTML = icon(s.phase === 'record' ? 'stop' : 'mic', 18) + '<span></span>';
    s.button.lastElementChild.textContent = {
      record: 'Terminer',
      upload: 'Transcription…',
      permission: 'Micro…',
      idle: 'Dicter',
    }[s.phase];
    s.button.setAttribute(
      'aria-label',
      s.button.textContent +
        ' · ' +
        (s.row.querySelector('[data-guest=name]').value || 'cet invité'),
    );
    s.row.querySelector('.voice-status').textContent = status;
    s.row.querySelector('[data-act=cancel-voice]').hidden = s.phase === 'idle';
    for (const b of root.querySelectorAll('[data-act=dictate]')) {
      if (b !== s.button) b.disabled = s.phase !== 'idle' || !!b.closest('.off');
    }
  }
  function close(s, message = '') {
    if (current !== s) return;
    current = null;
    clearTimeout(s.timer);
    s.controller.abort();
    if (s.recorder?.state === 'recording') s.recorder.stop();
    stopTracks(s);
    s.phase = 'idle';
    draw(s, message);
    s.resolve();
  }
  function finish(s) {
    if (s.phase === 'record' && s.recorder.state === 'recording') {
      s.phase = 'upload';
      clearTimeout(s.timer);
      draw(s, 'Le vocal est en cours de transcription.');
      s.recorder.stop();
    }
    return s.done;
  }
  async function press(button) {
    if (current) return current.button === button ? finish(current) : undefined;
    const row = button.closest('.guest-row');
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      row.querySelector('.voice-status').textContent =
        'Le micro est indisponible dans ce navigateur. Tu peux utiliser la dictée du clavier.';
      return;
    }
    const s = {
      button,
      row,
      id: button.dataset.id,
      phase: 'permission',
      controller: new AbortController(),
    };
    s.done = new Promise((resolve) => {
      s.resolve = resolve;
    });
    current = s;
    draw(s, 'Autorise le microphone pour commencer.');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      s.stream = stream;
      if (current !== s) {
        stopTracks(s);
        return;
      }
      const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find((t) =>
        MediaRecorder.isTypeSupported(t),
      );
      if (!type)
        throw Error(
          'Ce navigateur ne peut pas enregistrer ce vocal. Utilise la dictée du clavier.',
        );
      const recorder = new MediaRecorder(stream, { mimeType: type, audioBitsPerSecond: 48000 });
      s.recorder = recorder;
      const parts = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size) parts.push(e.data);
      };
      recorder.onerror = () => close(s, 'Le micro a été interrompu. Tu peux réessayer.');
      recorder.onstop = async () => {
        stopTracks(s);
        if (current !== s) return;
        clearTimeout(s.timer);
        s.phase = 'upload';
        draw(s, 'Le vocal est en cours de transcription.');
        try {
          const audio = await voiceAudio(new Blob(parts, { type }));
          if (current !== s) return;
          if (!audio.size) throw Error('Le vocal est vide. Réessaie.');
          const response = await fetch('/api/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': audio.type },
            body: audio,
            signal: s.controller.signal,
          });
          const data = await response.json();
          if (!response.ok || typeof data.text !== 'string')
            throw Error(data.error || 'Transcription indisponible.');
          if (current !== s) return;
          append(s.id, data.text);
          close(s, 'Ajouté au portrait. Tu peux corriger le texte.');
        } catch (e) {
          close(s, e.message || 'La transcription a échoué.');
        }
      };
      recorder.start();
      s.phase = 'record';
      draw(s, 'À toi de parler. Touche Terminer quand tu as fini.');
      s.timer = setTimeout(() => finish(s), 60000);
    } catch (e) {
      close(
        s,
        e.name === 'NotAllowedError'
          ? 'Accès au micro refusé. Autorise-le dans les réglages du site ou écris ici.'
          : e.name === 'NotFoundError'
            ? 'Aucun micro détecté. Tu peux écrire ici.'
            : e.message,
      );
    }
  }
  return {
    press,
    cancel: () => {
      if (current) close(current);
    },
    isActive: () => !!current,
  };
}
