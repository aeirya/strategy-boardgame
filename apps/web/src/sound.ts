/** Small synthesized wood-and-brass sounds, so the game ships no audio files. */
export type Sound = "lift" | "drop" | "refuse" | "seal";

const muteStorageKey = "tabletop-muted";
let context: AudioContext | undefined;

export function isMuted() {
  return window.localStorage.getItem(muteStorageKey) === "true";
}

export function setMuted(muted: boolean) {
  window.localStorage.setItem(muteStorageKey, String(muted));
}

export function playSound(sound: Sound) {
  if (isMuted() || typeof AudioContext === "undefined") return;
  context ??= new AudioContext();
  void context.resume();
  const now = context.currentTime;
  if (sound === "lift") knock(context, now, 0.06);
  else if (sound === "drop") knock(context, now, 0.16);
  else if (sound === "refuse") {
    knock(context, now, 0.05);
    knock(context, now + 0.09, 0.05);
  } else {
    tone(context, now, 90, 60, 0.22, 0.18);
    tone(context, now + 0.03, 660, 655, 0.04, 0.4);
  }
}

/** A token on wood: a short filtered click over a falling thump. */
function knock(audio: AudioContext, at: number, gain: number) {
  const pitch = 0.94 + Math.random() * 0.12;
  const length = Math.floor(audio.sampleRate * 0.035);
  const buffer = audio.createBuffer(1, length, audio.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let index = 0; index < length; index += 1) samples[index] = (Math.random() * 2 - 1) * (1 - index / length);
  const source = audio.createBufferSource();
  source.buffer = buffer;
  const filter = audio.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = 900 * pitch;
  const level = audio.createGain();
  level.gain.value = gain * 2;
  source.connect(filter).connect(level).connect(audio.destination);
  source.start(at);
  tone(audio, at, 180 * pitch, 110 * pitch, gain, 0.07);
}

function tone(audio: AudioContext, at: number, from: number, to: number, gain: number, seconds: number) {
  const oscillator = audio.createOscillator();
  const level = audio.createGain();
  oscillator.frequency.setValueAtTime(from, at);
  oscillator.frequency.exponentialRampToValueAtTime(to, at + seconds);
  level.gain.setValueAtTime(gain, at);
  level.gain.exponentialRampToValueAtTime(0.001, at + seconds);
  oscillator.connect(level).connect(audio.destination);
  oscillator.start(at);
  oscillator.stop(at + seconds);
}
