import { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Phone, PhoneOff, Mic, MicOff, Video, VideoOff } from "lucide-react";
import { supabase } from "@/lib/supabase";

export type Signal = {
  id: string;
  doctor_id: string;
  caller_id: string;
  video: boolean;
  state: string;
  offer?: string;
  answer?: string;
};

async function gather(pc: RTCPeerConnection) {
  await pc.setLocalDescription();
  if (pc.iceGatheringState !== "complete")
    await new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        pc.onicegatheringstatechange = null;
        resolve();
      };
      const timer = setTimeout(done, 4500);
      pc.onicegatheringstatechange = () => {
        if (pc.iceGatheringState === "complete") done();
      };
    });
  return pc.localDescription?.sdp;
}

export function Call({
  initial,
  signal,
  name,
  finish,
  refresh,
}: {
  initial: Signal;
  signal?: Signal;
  name: string;
  finish: (error?: string) => void;
  refresh: () => void;
}) {
  const outgoing = initial.state === "new";
  const [phase, setPhase] = useState(outgoing ? "Connecting" : "Incoming");
  const local = useRef<HTMLVideoElement>(null),
    remote = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null),
    peer = useRef<RTCPeerConnection | null>(null);
  const [muted, mute] = useState(false),
    [hidden, hide] = useState(false),
    [blocked, block] = useState(false);
  const dead = useRef(false),
    started = useRef(false),
    answered = useRef(false);
  const id = initial.id;
  function release() {
    peer.current?.close();
    stream.current?.getTracks().forEach((t) => t.stop());
  }
  async function end(error?: string) {
    if (dead.current) return;
    dead.current = true;
    release();
    finish(error);
    await supabase.from("depot_calls").update({ state: "ended" }).eq("id", id);
    refresh();
  }
  async function connect() {
    if (started.current) return;
    started.current = true;
    setPhase("Connecting");
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: initial.video
          ? { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24 } }
          : false,
      });
      if (dead.current) {
        media.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = media;
      if (local.current) local.current.srcObject = media;
      const pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.cloudflare.com:3478" }] });
      peer.current = pc;
      pc.ontrack = (e) => {
        if (remote.current) {
          remote.current.srcObject = e.streams[0];
          remote.current.play().catch(() => block(true));
        }
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "connected") setPhase("Connected");
        if (pc.connectionState === "failed")
          void end("Couldn’t connect. Try another network or send a message.");
      };
      media.getTracks().forEach((t) => pc.addTrack(t, media));
      if (!outgoing) await pc.setRemoteDescription({ type: "offer", sdp: initial.offer });
      const sdp = await gather(pc);
      if (dead.current) return;
      const table = supabase.from("depot_calls");
      const result = await (outgoing
        ? table.insert({ id, video: initial.video, doctor_id: initial.doctor_id, offer: sdp })
        : table
            .update({ answer: sdp, state: "active" })
            .eq("id", id)
            .eq("state", "ringing")
            .select("id")
            .single());
      if (result.error) {
        void end(
          result.error.code === "23P01"
            ? "The counter is on another call. Try again soon."
            : "Call unavailable. Check shop hours or try again.",
        );
        return;
      }
      if (dead.current) {
        await supabase.from("depot_calls").update({ state: "ended" }).eq("id", id);
        return;
      }
      if (outgoing) setPhase((p) => (p === "Connected" ? p : "Ringing"));
      refresh();
    } catch {
      void end("Check microphone and camera access, then try again.");
    }
  }
  useEffect(() => {
    dead.current = false;
    // Defer until mounted so development Strict Mode doesn't request media twice.
    const timer = setTimeout(() => {
      if (outgoing) void connect();
    }, 0);
    return () => {
      clearTimeout(timer);
      dead.current = true;
      release();
    };
    // One instance per call ID.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!signal?.answer || !outgoing || answered.current || !peer.current) return;
    answered.current = true;
    setPhase("Connecting");
    peer.current
      .setRemoteDescription({ type: "answer", sdp: signal.answer })
      .catch(() => end("Call connection failed."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signal?.answer, outgoing]);
  useEffect(() => {
    if (signal?.state !== "active") return;
    if (!started.current) {
      finish();
      return;
    }
    const timer = setInterval(async () => {
      const { error } = await supabase
        .from("depot_calls")
        .update({ state: "active" })
        .eq("id", id)
        .eq("state", "active")
        .select("id")
        .single();
      if (error) void end("Connection lost.");
    }, 15000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signal?.state, id]);
  useEffect(() => {
    if (phase === "Connected") return;
    const timer = setTimeout(
      () => void end("Call timed out."),
      phase === "Connecting" ? 30000 : 47000,
    );
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);
  const incoming = phase === "Incoming";
  return (
    <Dialog.Root open onOpenChange={() => void end()}>
      <Dialog.Portal>
        <Dialog.Overlay className="dm-shade dm-top" />
        <Dialog.Content className="dm dm-call" onInteractOutside={(e) => e.preventDefault()}>
          <Dialog.Title>{name}</Dialog.Title>
          <Dialog.Description aria-live="polite">
            {phase} · {initial.video ? "Video" : "Voice"} call
          </Dialog.Description>
          <div className="dm-stage">
            {(!initial.video || phase !== "Connected") && (
              <span className="dm-ring">
                <Phone />
              </span>
            )}
            <video
              playsInline
              autoPlay
              ref={remote}
              hidden={!initial.video || phase !== "Connected"}
            />
            <video
              playsInline
              autoPlay
              muted
              ref={local}
              hidden={!initial.video || incoming || hidden}
            />
            {blocked && (
              <button onClick={() => remote.current?.play().then(() => block(false))}>
                Enable sound
              </button>
            )}
          </div>
          <footer>
            {incoming ? (
              <button className="dm-yes" onClick={connect}>
                <Phone />
                Answer
              </button>
            ) : (
              <>
                <button
                  aria-label="Mute microphone"
                  aria-pressed={muted}
                  onClick={() => {
                    stream.current?.getAudioTracks().forEach((t) => (t.enabled = muted));
                    mute(!muted);
                  }}
                >
                  {muted ? <MicOff /> : <Mic />}
                </button>
                {initial.video && (
                  <button
                    aria-label="Disable camera"
                    aria-pressed={hidden}
                    onClick={() => {
                      stream.current?.getVideoTracks().forEach((t) => (t.enabled = hidden));
                      hide(!hidden);
                    }}
                  >
                    {hidden ? <VideoOff /> : <Video />}
                  </button>
                )}
              </>
            )}
            <button className="dm-no" onClick={() => void end()}>
              <PhoneOff />
              {incoming ? "Decline" : "End"}
            </button>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
