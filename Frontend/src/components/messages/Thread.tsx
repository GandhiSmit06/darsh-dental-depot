/* eslint-disable @next/next/no-img-element */
import { useEffect, useState, useRef, useLayoutEffect } from "react";
import { CheckCheck, Check, Mic, Send, ImagePlus, Square, X, LoaderCircle } from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import { Shared, Share } from "./Share";
import { EmojiPicker } from "./EmojiPicker";
import { supabase } from "@/lib/supabase";
type Media = { kind: "audio" | "image" | "pdf"; blob: Blob };
type Msg = {
  depot_reactions?: { actor: string; symbol: string }[];
  id: string;
  sender_id: string;
  created_at: string;
  read_at: string | null;
  kind: "text" | "audio" | "image" | "pdf";
  body: string;
};
const bucket = supabase.storage.from("depot-chat");
const date = new Intl.DateTimeFormat("en-IN", {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});
function Attachment({ path, media }: { path?: string; media?: Media }) {
  const [url, setUrl] = useState(""),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    let alive = true,
      src = "";
    async function load() {
      const file = media?.blob ?? (await bucket.download(path!)).data;
      if (!alive) return;
      if (file) src = URL.createObjectURL(file);
      setUrl(src || "error");
    }
    void load();
    return () => {
      alive = false;
      if (src) URL.revokeObjectURL(src);
    };
  }, [path, media, retry]);
  if (!url) return <LoaderCircle className="animate-spin" />;
  if (url === "error")
    return <button onClick={() => setRetry((n) => n + 1)}>Retry download</button>;
  if (media?.kind === "pdf" || path?.endsWith("/pdf"))
    return (
      <a className="underline" href={url} download="depot-document.pdf">
        Download PDF
      </a>
    );
  if (media?.kind === "audio" || path?.endsWith("/audio"))
    return <audio controls preload="metadata" src={url} />;
  return (
    <Dialog.Root>
      <Dialog.Trigger aria-label="Expand photo">
        <img alt="Shared photo" src={url} />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="dm-shade dm-top" />
        <Dialog.Content aria-describedby={undefined} className="dm dm-photo">
          <Dialog.Title className="sr-only">Shared photo</Dialog.Title>
          <Dialog.Close aria-label="Close photo">
            <X />
          </Dialog.Close>
          <img src={url} alt="Shared photo" />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function Thread({
  draft,
  uid,
  id,
  revision,
  refresh,
  recording,
  interrupt,
}: {
  draft: string;
  uid: string;
  id: string;
  revision: number;
  refresh: () => void;
  recording: (v: boolean) => void;
  interrupt: boolean;
}) {
  const field = useRef<HTMLTextAreaElement>(null);
  const [rows, setRows] = useState<Msg[]>([]),
    [limit, more] = useState(40),
    [older, setOlder] = useState(false),
    [loaded, ready] = useState(false);
  const [query, find] = useState("");
  const [text, setText] = useState(draft),
    [media, attach] = useState<Media>(),
    [sending, send] = useState(false),
    [error, warn] = useState("");
  const [elapsed, tick] = useState(-1);
  const list = useRef<HTMLDivElement>(null),
    picker = useRef<HTMLInputElement>(null),
    record = useRef<MediaRecorder | null>(null);
  const [reacting, react] = useState(""),
    [typing, indicate] = useState(false),
    [activity, reload] = useState(0);
  const ticked = useRef(0);
  function hint() {
    if (Date.now() - ticked.current < 3000) return;
    ticked.current = Date.now();
    void supabase
      .from("depot_typing")
      .upsert({ doctor_id: id, actor: uid })
      .then(() => {});
  }
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const channel = supabase
      .channel("thread-" + uid + "-" + id)
      .on(
        "postgres_changes",
        { schema: "public", table: "depot_typing", event: "*", filter: "doctor_id=eq." + id },
        (p) => {
          if ("actor" in p.new && p.new.actor !== uid) {
            indicate(true);
            clearTimeout(timer);
            timer = setTimeout(() => indicate(false), 4300);
          }
        },
      )
      .on("postgres_changes", { schema: "public", table: "depot_reactions", event: "*" }, () =>
        reload((n) => n + 1),
      )
      .subscribe();
    return () => {
      clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [uid, id]);
  async function reaction(m: Msg, symbol: string) {
    react("");
    const selected = m.depot_reactions?.some((r) => r.actor === uid && r.symbol === symbol);
    const { error } = await supabase
      .from("depot_reactions")
      .upsert({ message_id: m.id, actor: uid, symbol: selected ? "" : symbol });
    if (error) warn("Reaction could not be saved.");
    else reload((n) => n + 1);
  }
  const bottom = useRef(true),
    anchor = useRef(0),
    pending = useRef<string>(""),
    generation = useRef(0);
  useEffect(() => {
    let active = true;
    async function read() {
      const { data, error } = await supabase
        .from("depot_messages")
        .select("*,depot_reactions(actor,symbol)")
        .eq("doctor_id", id)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(limit + 1);
      if (!active) return;
      if (error) {
        warn("Can’t load messages. Retrying…");
        return;
      }
      warn((s) => (s.startsWith("Can’t load") ? "" : s));
      const page = (data as Msg[]).slice(0, limit).reverse();
      setOlder(data.length > limit);
      setRows((prev) =>
        prev.length === page.length &&
        prev.every(
          (m, i) =>
            m.id === page[i].id &&
            m.read_at === page[i].read_at &&
            JSON.stringify(m.depot_reactions) === JSON.stringify(page[i].depot_reactions),
        )
          ? prev
          : page,
      );
      ready(true);
      const unread = page.filter((m) => !m.read_at && m.sender_id !== uid);
      if (unread.length && !document.hidden && !interrupt) {
        const result = await supabase
          .from("depot_messages")
          .update({ read_at: new Date().toISOString() })
          .in(
            "id",
            unread.map((m) => m.id),
          )
          .is("read_at", null);
        if (!result.error) refresh();
      }
    }
    void read();
    return () => {
      active = false;
    };
  }, [revision, id, uid, limit, refresh, interrupt, activity]);
  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    if (anchor.current) {
      el.scrollTop = el.scrollHeight - anchor.current;
      anchor.current = 0;
    } else if (bottom.current) el.scrollTop = el.scrollHeight;
  }, [rows]);
  function stop(discard = false) {
    generation.current++;
    const r = record.current;
    if (r) {
      if (discard) r.onstop = null;
      if (r.state !== "inactive") r.stop();
      r.stream.getTracks().forEach((t) => t.stop());
      record.current = null;
    }
    tick(-1);
    recording(false);
  }
  useEffect(() => {
    const timer = interrupt ? setTimeout(() => stop(true), 0) : undefined;
    return () => {
      clearTimeout(timer);
      // Invalidate pending microphone permission requests.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      generation.current++;
      const r = record.current;
      if (r) {
        r.onstop = null;
        r.stream.getTracks().forEach((t) => t.stop());
        record.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interrupt]);
  useEffect(() => {
    if (elapsed < 0) return;
    const t = setTimeout(() => {
      if (elapsed >= 89) stop();
      else tick((n) => n + 1);
    }, 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elapsed]);
  async function start() {
    warn("");
    const key = ++generation.current;
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (key !== generation.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const r = new MediaRecorder(stream, { audioBitsPerSecond: 64000 });
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      r.onstop = () => {
        const blob = new Blob(chunks, { type: r.mimeType.split(";")[0] });
        if (!blob.size || blob.size > 6291456) {
          warn("Recording empty or too large. Try again.");
          return;
        }
        pending.current = "";
        attach({ blob, kind: "audio" });
      };
      r.start();
      record.current = r;
      tick(0);
      recording(true);
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      warn("Allow microphone access in a browser that supports recording.");
    }
  }
  function write(value: string) {
    if (text && !confirm("Replace your current draft?")) return;
    pending.current = "";
    setText(value);
    find("");
    const tools = list.current?.parentElement?.querySelector<HTMLDetailsElement>(".dm-extras");
    if (tools) tools.open = false;
    field.current?.focus();
  }
  async function submit() {
    if (sending || (!media && !text.trim())) return;
    send(true);
    warn("");
    const key = pending.current || crypto.randomUUID();
    pending.current = key;
    try {
      let body = text.trim();
      if (media) {
        body = [id, uid, key, media.kind].join("/");
        const { error } = await bucket.upload(body, media.blob, { contentType: media.blob.type });
        if (error && !/duplicate|already exists/i.test(error.message)) throw error;
      }
      const { error } = await supabase
        .from("depot_messages")
        .insert({ id: key, doctor_id: id, kind: media?.kind || "text", body });
      if (error && error.code !== "23505") throw error;
      if (!media) setText("");
      attach(undefined);
      pending.current = "";
      bottom.current = true;
      refresh();
      more((n) => n + 1);
    } catch {
      warn("Message not sent. Check your connection and tap send to retry.");
    } finally {
      send(false);
    }
  }
  return (
    <>
      {!media && elapsed < 0 && !sending && (
        <Share query={query} find={find} doctor={uid === id} write={write} />
      )}
      <div
        ref={list}
        className="dm-stream"
        role="log"
        aria-label="Messages"
        onScroll={(e) => {
          const el = e.currentTarget;
          bottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 65;
        }}
      >
        {older && (
          <button
            onClick={() => {
              const el = list.current!;
              anchor.current = el.scrollHeight - el.scrollTop;
              more((n) => n + 40);
            }}
          >
            Earlier messages
          </button>
        )}
        {loaded && !rows.length && (
          <div className="dm-empty">
            <Send />
            <strong>Start a conversation</strong>Ask about stock, an order or a delivery.
          </div>
        )}
        {rows
          .filter((m) => !query || m.body.toLowerCase().includes(query.toLowerCase()))
          .map((m) => (
            <article key={m.id} className={m.sender_id === uid ? "dm-mine" : ""}>
              {m.kind === "text" ? (
                <Shared body={m.body} doctor={uid === id} />
              ) : (
                <Attachment path={m.body} />
              )}
              {m.depot_reactions?.some((r) => r.symbol) && (
                <div className="dm-symbols">{m.depot_reactions.map((r) => r.symbol).join(" ")}</div>
              )}
              {reacting === m.id && (
                <div className="dm-pick">
                  {["👍", "🙏", "❤️", "✅", "😊", "👀"].map((symbol) => (
                    <button
                      key={symbol}
                      type="button"
                      aria-pressed={m.depot_reactions?.some(
                        (r) => r.actor === uid && r.symbol === symbol,
                      )}
                      onClick={() => reaction(m, symbol)}
                    >
                      {symbol}
                    </button>
                  ))}
                </div>
              )}
              <small>
                <button
                  type="button"
                  className="dm-reply"
                  aria-label="React to message"
                  aria-expanded={reacting === m.id}
                  onClick={() => react(reacting === m.id ? "" : m.id)}
                >
                  ♡
                </button>
                {!media && !sending && elapsed < 0 && (
                  <button
                    className="dm-reply"
                    onClick={() =>
                      write(
                        "↪ " +
                          (m.kind === "text" ? m.body.split("\n").at(-1)?.slice(0, 80) : m.kind) +
                          "\n",
                      )
                    }
                  >
                    Reply
                  </button>
                )}
                {date.format(new Date(m.created_at))}
                {m.sender_id === uid &&
                  (m.read_at ? <CheckCheck aria-label="Read" /> : <Check aria-label="Sent" />)}
              </small>
            </article>
          ))}
      </div>
      {typing && (
        <div className="dm-hours" role="status">
          Typing…
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      <footer>
        {elapsed >= 0 ? (
          <>
            <button aria-label="Discard recording" onClick={() => stop(true)}>
              <X />
            </button>
            <strong>Recording · {elapsed}s / 90s</strong>
            <button className="dm-no" aria-label="Stop recording" onClick={() => stop()}>
              <Square />
            </button>
          </>
        ) : (
          <>
            {media ? (
              <>
                <button
                  disabled={sending}
                  aria-label="Remove attachment"
                  onClick={() => {
                    attach(undefined);
                    pending.current = "";
                  }}
                >
                  <X />
                </button>
                <Attachment media={media} />
              </>
            ) : (
              <>
                <input
                  hidden
                  type="file"
                  ref={picker}
                  accept="image/png,image/jpeg,image/webp,application/pdf"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    if (
                      !["image/png", "image/jpeg", "image/webp", "application/pdf"].includes(
                        file.type,
                      ) ||
                      file.size > 6291456
                    ) {
                      warn("Choose a JPG, PNG, WebP or PDF up to 6 MB.");
                      return;
                    }
                    warn("");
                    attach({ kind: file.type === "application/pdf" ? "pdf" : "image", blob: file });
                    pending.current = "";
                  }}
                />
                <button
                  disabled={sending}
                  aria-label="Attach photo or PDF"
                  title="Photo or PDF · up to 6 MB"
                  onClick={() => picker.current?.click()}
                >
                  <ImagePlus />
                </button>
                <EmojiPicker
                  field={field}
                  disabled={sending}
                  change={(value) => {
                    setText(value);
                    pending.current = "";
                  }}
                />
                <textarea
                  ref={field}
                  rows={1}
                  maxLength={2000}
                  placeholder="Message…"
                  aria-label="Message"
                  value={text}
                  disabled={sending}
                  onChange={(e) => {
                    if (e.target.value.trim()) hint();
                    setText(e.target.value);
                    pending.current = "";
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      void submit();
                    }
                  }}
                />
                <button
                  aria-label="Record voice note"
                  disabled={sending || interrupt}
                  onClick={start}
                >
                  <Mic />
                </button>
              </>
            )}
            <button
              className="dm-yes"
              aria-label="Send message"
              disabled={sending || (!media && !text.trim())}
              onClick={submit}
            >
              {sending ? <LoaderCircle className="animate-spin" /> : <Send />}
            </button>
          </>
        )}
      </footer>
    </>
  );
}
