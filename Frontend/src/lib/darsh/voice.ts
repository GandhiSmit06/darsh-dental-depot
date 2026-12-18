import { supabase } from "@/lib/supabase";
import type { Plan } from "./plan";

export async function interpret(
  input: string | Blob,
  context: string,
  signal: AbortSignal,
  mode = "talk",
  replyLanguage: Plan["lang"] = "en",
): Promise<Plan> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw Error("Please sign in again.");
  const response = await fetch("/api/darsh", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + data.session.access_token,
      "Content-Type": typeof input === "string" ? "text/plain" : "audio/wav",
      "x-depot-mode": mode,
      "x-reply-language": replyLanguage,
      "x-depot-context": encodeURIComponent(context),
    },
    body: input,
    signal,
  });
  if (!response.ok)
    throw Error(
      response.status === 429
        ? "Voice limit reached. Try typing or wait a moment."
        : "Could not understand. Check the connection or type your question.",
    );
  const plan = await response.json();
  if (!plan.transcript) throw Error("No speech detected. Try again closer to the microphone.");
  return plan;
}

function wav(frames: Float32Array[], rate: number) {
  const count = Math.floor((frames.length * 1024 * 16000) / rate);
  const buffer = new ArrayBuffer(44 + count * 2),
    v = new DataView(buffer);
  for (const [offset, text] of [
    [0, "RIFF"],
    [8, "WAVEfmt "],
    [36, "data"],
  ] as const)
    for (let i = 0; i < text.length; i++) v.setUint8(offset + i, text.charCodeAt(i));
  for (const [offset, value] of [
    [4, 36 + 2 * count],
    [16, 16],
    [20, 65537],
    [24, 16000],
    [28, 32000],
    [32, 1048578],
    [40, 2 * count],
  ])
    v.setUint32(offset, value, true);
  for (let i = 0; i < count; i++) {
    const j = Math.floor((i * rate) / 16000);
    v.setInt16(
      44 + i * 2,
      32767 * Math.max(-1, Math.min(1, frames[Math.floor(j / 1024)][j % 1024])),
      true,
    );
  }
  return new Blob([buffer], { type: "audio/wav" });
}
type Recognition = {
  start: () => void;
  abort: () => void;
  interimResults: boolean;
  continuous: boolean;
  lang: string;
  onresult: (e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void;
};
let current: (() => void) | undefined;
export function capture(
  meter: HTMLElement | null,
  partial: (s: string) => void,
  done: (b: Blob) => void,
  fail: (message: string) => void,
) {
  current?.();
  let closed = false,
    stream: MediaStream | undefined,
    ctx: AudioContext | undefined,
    node: AudioWorkletNode | undefined,
    recognition: Recognition | undefined;
  let frames: Float32Array[] = [],
    spoken = 0,
    silence = 0,
    noise = 0.003;
  const levels = Array<number>(13).fill(0);
  function stop() {
    if (closed) return;
    closed = true;
    if (current === supersede) current = undefined;
    document.removeEventListener("visibilitychange", visibility);
    window.removeEventListener("pagehide", supersede);
    if (node) {
      node.port.onmessage = null;
      node.disconnect();
    }
    stream?.getTracks().forEach((t) => t.stop());
    if (ctx) void ctx.close();
    recognition?.abort();
    frames = [];
    meter?.style.removeProperty("--energy");
    meter?.querySelectorAll("i").forEach((bar) => bar.style.removeProperty("transform"));
  }
  function supersede() {
    stop();
    fail("Microphone stopped. Tap to resume.");
  }
  function visibility() {
    if (document.hidden) supersede();
  }
  function finish() {
    if (closed) return;
    const file = ctx && frames.length ? wav(frames, ctx.sampleRate) : null;
    stop();
    if (file && file.size > 4000) done(file);
    else fail("No audio captured. Try again.");
  }
  current = supersede;
  document.addEventListener("visibilitychange", visibility);
  window.addEventListener("pagehide", supersede);
  async function start() {
    try {
      ctx = new AudioContext();
      await ctx.resume();
      if (closed) return;
      await ctx.audioWorklet.addModule("/darsh-pcm.js");
      if (closed) return;
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      if (closed) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.getAudioTracks()[0].onended = () => {
        if (!closed) supersede();
      };
      node = new AudioWorkletNode(ctx, "darsh-pcm");
      const rate = ctx.sampleRate,
        ms = 1024000 / rate;
      ctx.createMediaStreamSource(stream).connect(node);
      node.connect(ctx.destination);
      node.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
        if (closed) return;
        frames.push(data);
        let sum = 0;
        for (const sample of data) sum += sample * sample;
        const rms = Math.sqrt(sum / data.length);
        if (!spoken) noise = 0.95 * noise + 0.05 * Math.min(0.023, rms);
        if (rms > Math.max(0.009, noise * 2.3)) {
          spoken += ms;
          silence = 0;
        } else silence += ms;
        if (frames.length % 3 === 0 && meter) {
          const energy = Math.min(1, rms * 10);
          meter.style.setProperty("--energy", String(energy));
          levels.shift();
          levels.push(energy);
          meter
            .querySelectorAll("i")
            .forEach((bar, i) => (bar.style.transform = "scaleY(" + (0.1 + levels[i] * 0.9) + ")"));
        }
        if (frames.length * ms > 26500 || (spoken > 155 && silence > 1450)) finish();
        else if (spoken <= 155 && frames.length * ms > 9500) {
          stop();
          fail("No clear speech. Tap the mic to retry or type.");
        }
      };
      const w = window as Window & {
        SpeechRecognition?: new () => Recognition;
        webkitSpeechRecognition?: new () => Recognition;
      };
      const Engine = w.SpeechRecognition || w.webkitSpeechRecognition;
      if (Engine)
        try {
          recognition = new Engine();
          recognition.continuous = true;
          recognition.interimResults = true;
          recognition.lang = /^(gu|hi)/.test(navigator.language) ? navigator.language : "en-IN";
          recognition.onresult = (e) => {
            if (!closed)
              partial(
                Array.from(e.results, (r) => r[0].transcript)
                  .join(" ")
                  .slice(0, 500),
              );
          };
          recognition.start();
        } catch {
          /* Gemini receives the captured audio even without browser captions. */
        }
    } catch (err) {
      if (!closed) {
        stop();
        fail(
          err instanceof Error && err.name === "NotAllowedError"
            ? "Allow microphone access or use the keyboard."
            : "Microphone unavailable. Use text or retry in a supported browser.",
        );
      }
    }
  }
  void start();
  return { stop, finish };
}
export function speak(text: string, language: string, end: (failed?: boolean) => void) {
  if (!window.speechSynthesis) {
    end();
    return;
  }
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text.slice(0, 520));
  u.lang = language + "-IN";
  const voice = synth
    .getVoices()
    .find((v) => v.lang.replace("_", "-").toLowerCase() === u.lang.toLowerCase());
  if (voice) u.voice = voice;
  u.onend = () => end();
  u.onerror = () => end(true);
  synth.speak(u);
  return () => {
    u.onend = null;
    u.onerror = null;
    synth.cancel();
  };
}
