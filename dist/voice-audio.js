// Phones record different containers. Normalize recordings to mono PCM before transcription.
export async function voiceAudio(recording) {
  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!Offline) return recording;
  const rate = 16000;
  let decoded;
  try {
    decoded = await new Offline(1, 1, rate).decodeAudioData(await recording.arrayBuffer());
  } catch {
    return recording;
  }
  if (!decoded.length) return recording;
  const count = decoded.length;
  const bytes = new ArrayBuffer(44 + count * 2),
    view = new DataView(bytes);
  function label(offset, text) {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  }
  label(0, 'RIFF');
  view.setUint32(4, 36 + count * 2, true);
  label(8, 'WAVE');
  label(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, decoded.sampleRate, true);
  view.setUint32(28, decoded.sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  label(36, 'data');
  view.setUint32(40, count * 2, true);
  const channels = Array.from({ length: decoded.numberOfChannels }, (_, i) =>
    decoded.getChannelData(i),
  );
  let peak = 0;
  for (let i = 0; i < count; i++) {
    let sample = 0;
    for (const channel of channels) sample += channel[i];
    sample = Math.max(-1, Math.min(1, sample / channels.length));
    peak = Math.max(peak, Math.abs(sample));
    view.setInt16(44 + i * 2, sample * (sample < 0 ? 32768 : 32767), true);
  }
  if (peak < 0.001) throw Error('Aucune voix détectée. Rapproche le micro et réessaie.');
  return new Blob([bytes], { type: 'audio/wav' });
}
