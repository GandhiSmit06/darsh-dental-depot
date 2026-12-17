import { useRef, useState } from "react";
import { Play, Pause, Download } from "lucide-react";
function stamp(t: number) {
  return Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");
}
export function VoiceNote({ url }: { url: string }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, play] = useState(false),
    [length, duration] = useState(0),
    [time, seek] = useState(0),
    [rate, speed] = useState(1),
    [fallback, native] = useState(false);
  if (fallback) return <audio controls src={url} />;
  return (
    <div className="dm-note">
      <audio
        ref={audio}
        src={url}
        preload="metadata"
        onDurationChange={(e) => {
          if (Number.isFinite(e.currentTarget.duration)) duration(e.currentTarget.duration);
        }}
        onTimeUpdate={(e) => seek(e.currentTarget.currentTime)}
        onPlay={(e) => {
          document.querySelectorAll<HTMLAudioElement>(".dm-note audio").forEach((a) => {
            if (a !== e.currentTarget) a.pause();
          });
          play(true);
        }}
        onPause={() => play(false)}
        onEnded={(e) => {
          if (!length) duration(e.currentTarget.currentTime);
          e.currentTarget.currentTime = 0;
        }}
        onError={() => native(true)}
      />
      <button
        aria-label={playing ? "Pause voice note" : "Play voice note"}
        onClick={() => {
          const a = audio.current!;
          if (playing) a.pause();
          else void a.play().catch(() => native(true));
        }}
      >
        {playing ? <Pause /> : <Play />}
      </button>
      <div>
        <input
          type="range"
          aria-label="Seek voice note"
          min={0}
          max={length || time || 1}
          step={0.05}
          disabled={!length}
          value={time}
          onChange={(e) => {
            audio.current!.currentTime = Number(e.target.value);
            seek(Number(e.target.value));
          }}
        />
        <span>
          {stamp(time)}
          {length > 0 ? " / " + stamp(length) : " · Voice note"}
        </span>
      </div>
      <button
        aria-label={"Playback speed " + rate + "x"}
        onClick={() => {
          const next = rate === 2 ? 1 : rate + 0.5;
          audio.current!.playbackRate = next;
          speed(next);
        }}
      >
        {rate}×
      </button>
      <a href={url} download="voice-note" aria-label="Download voice note">
        <Download />
      </a>
    </div>
  );
}
