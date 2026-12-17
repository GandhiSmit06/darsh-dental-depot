/* eslint-disable @next/next/no-img-element */
import { Fragment, useEffect, useState, useRef, useLayoutEffect } from "react";
import { VoiceNote } from "./VoiceNote";
import {
  CornerUpLeft,
  SmilePlus,
  Star,
  ArrowDown,
  Clock3,
  CheckCheck,
  Check,
  Mic,
  Send,
  ImagePlus,
  Square,
  X,
  LoaderCircle,
} from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import { Shared, Share } from "./Share";
import { EmojiPicker } from "./EmojiPicker";
import { supabase } from "@/lib/supabase";
type Media = { kind: "audio" | "image" | "pdf"; blob: Blob };
import { MessageActions } from "./MessageActions";
export type Msg = {
  depot_stars?: { actor: string }[];
  delivered_at?: string | null;
  edited_at?: string | null;
  deleted_at?: string | null;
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
  timeZone: "Asia/Kolkata",
  hour: "numeric",
  minute: "2-digit",
});
const calendar = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});
function excerpt(m: Msg) {
  return m.kind === "text"
    ? m.body.split("\n").at(-1)!.slice(0, 80)
    : m.kind === "audio"
      ? "Voice note"
      : m.kind === "pdf"
        ? "PDF"
        : "Photo";
}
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
  if (media?.kind === "audio" || path?.endsWith("/audio")) return <VoiceNote url={url} />;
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
  const [stars, filterStars] = useState(false);
  const held = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  function cancelHold() {
    clearTimeout(held.current);
  }
  useEffect(() => () => cancelHold(), []);
  const [query, find] = useState("");
  const [text, setText] = useState(draft),
    [media, attach] = useState<Media>(),
    [sending, send] = useState(false),
    [error, warn] = useState("");
  const [elapsed, tick] = useState(-1);
  const list = useRef<HTMLDivElement>(null),
    picker = useRef<HTMLInputElement>(null),
    record = useRef<MediaRecorder | null>(null);
  const [reply, quote] = useState(""),
    [unseen, notify] = useState(0),
    [optimistic, preview] = useState<Msg>();
  const last = useRef<string | null>(null);
  const gesture = useRef<{ x: number; y: number; el: HTMLElement } | null>(null);
  function respond(m: Msg) {
    if (text.length + excerpt(m).length + 3 > 2000) {
      warn("Shorten your draft before replying.");
      react("");
      return;
    }
    quote(excerpt(m));
    pending.current = "";
    react("");
    find("");
    field.current?.focus({ preventScroll: true });
  }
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
        .select(
          stars
            ? "*,depot_reactions(actor,symbol),depot_stars!inner(actor)"
            : "*,depot_reactions(actor,symbol),depot_stars(actor)",
        )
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
      if (last.current !== null && !anchor.current) {
        const index = page.findIndex((m) => m.id === last.current);
        const arrivals = page.slice(index < 0 ? 0 : index + 1).filter((m) => m.sender_id !== uid);
        if (arrivals.length) {
          indicate(false);
          if (!bottom.current) notify((n) => n + arrivals.length);
        }
      }
      last.current = page.at(-1)?.id ?? "";
      preview((old) => (old && page.some((m) => m.id === old.id) ? undefined : old));
      setOlder(data.length > limit);
      setRows((prev) =>
        prev.length === page.length &&
        prev.every(
          (m, i) =>
            m.id === page[i].id &&
            m.read_at === page[i].read_at &&
            m.delivered_at === page[i].delivered_at &&
            m.deleted_at === page[i].deleted_at &&
            m.edited_at === page[i].edited_at &&
            m.depot_stars?.length === page[i].depot_stars?.length &&
            JSON.stringify(m.depot_reactions) === JSON.stringify(page[i].depot_reactions),
        )
          ? prev
          : page,
      );
      ready(true);
      const delivered = page.filter((m) => m.sender_id !== uid && !m.read_at && !m.delivered_at);
      if (delivered.length)
        await supabase.rpc("depot_received", { targets: delivered.map((m) => m.id), seen: false });
    }
    void read();
    return () => {
      active = false;
    };
  }, [revision, id, uid, limit, refresh, interrupt, activity, stars]);
  useEffect(() => {
    const root = list.current;
    if (!root || interrupt || reacting) return;
    const unread = new Set(rows.filter((m) => m.sender_id !== uid && !m.read_at).map((m) => m.id));
    if (!unread.size) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (document.hidden) return;
        const targets = entries
          .filter((e) => e.isIntersecting && e.intersectionRect.height >= 1)
          .map((e) => (e.target as HTMLElement).dataset.mid!)
          .filter((mid) => unread.delete(mid));
        if (targets.length)
          void supabase.rpc("depot_received", { targets, seen: true }).then(({ error }) => {
            if (!error) refresh();
          });
      },
      { root, threshold: [0, 0.01] },
    );
    root.querySelectorAll<HTMLElement>("article[data-mid]").forEach((node) => {
      if (unread.has(node.dataset.mid!)) observer.observe(node);
    });
    return () => observer.disconnect();
  }, [rows, uid, refresh, interrupt, reacting, query, revision]);

  const tail = useRef<string | null>(null);
  useLayoutEffect(() => {
    const input = field.current;
    if (input) {
      input.style.height = "auto";
      input.style.height = Math.min(input.scrollHeight + 2, 132) + "px";
    }
    const el = list.current;
    if (el && bottom.current) el.scrollTop = el.scrollHeight;
  }, [text, reply, media, sending, elapsed]);
  useLayoutEffect(() => {
    const el = list.current;
    if (!el || !loaded) return;
    const latest = optimistic?.id || rows.at(-1)?.id || "";
    if (anchor.current) {
      el.scrollTop = el.scrollHeight - anchor.current;
      anchor.current = 0;
    } else {
      if (bottom.current) el.scrollTop = el.scrollHeight;
      if (
        tail.current !== null &&
        latest !== tail.current &&
        !query &&
        !matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        const nodes = Array.from(el.querySelectorAll<HTMLElement>("article"));
        const start = nodes.findIndex((node) => node.dataset.mid === tail.current);
        for (const node of nodes.slice(Math.max(start + 1, nodes.length - 5))) {
          const mine = node.classList.contains("dm-mine");
          node.animate(
            [
              {
                opacity: 0,
                transform: "translate3d(" + (mine ? 14 : -14) + "px,16px,0) scale(.89)",
              },
              { opacity: 1, transform: "translate3d(0,-1px,0) scale(1.012)", offset: 0.76 },
              { opacity: 1, transform: "none" },
            ],
            { duration: mine ? 300 : 340, easing: "cubic-bezier(.2,.75,.25,1)" },
          );
        }
      }
    }
    tail.current = latest;
  }, [rows, optimistic, loaded, query]);
  useEffect(() => {
    const el = list.current!;
    const resize = new ResizeObserver(() => {
      if (bottom.current) el.scrollTop = el.scrollHeight;
    });
    resize.observe(el);
    return () => resize.disconnect();
  }, []);
  function switchView(next: boolean) {
    filterStars(next);
    setRows([]);
    ready(false);
    setOlder(false);
    more(40);
    find("");
    notify(0);
    last.current = null;
    tail.current = null;
    bottom.current = true;
    anchor.current = 0;
  }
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
  function changeDraft(value: string) {
    pending.current = "";
    setText(value);
  }
  function write(value: string) {
    if (sending) return;
    if (text && !confirm("Replace your current draft?")) return;
    pending.current = "";
    quote("");
    setText(value);
    find("");
    const tools = list.current?.parentElement?.querySelector<HTMLDetailsElement>(".dm-extras");
    if (tools) tools.open = false;
    field.current?.focus();
  }
  async function submit() {
    if (sending || (!media && !text.trim())) return;
    if (stars) switchView(false);
    send(true);
    react("");
    warn("");
    const key = pending.current || crypto.randomUUID();
    pending.current = key;
    try {
      let body = (reply ? "↪ " + reply + "\n" : "") + text.trim();
      bottom.current = true;
      notify(0);
      find("");
      if (!media)
        preview({
          id: key,
          body,
          kind: "text",
          created_at: new Date().toISOString(),
          read_at: null,
          sender_id: uid,
        });
      if (media) {
        body = [id, uid, key, media.kind].join("/");
        const { error } = await bucket.upload(body, media.blob, { contentType: media.blob.type });
        if (error && !/duplicate|already exists/i.test(error.message)) throw error;
      }
      const { error } = await supabase
        .from("depot_messages")
        .insert({ id: key, doctor_id: id, kind: media?.kind || "text", body });
      if (error && error.code !== "23505") throw error;
      if (!media) {
        setText("");
        quote("");
        const sent = {
          id: key,
          body,
          kind: "text" as const,
          created_at: new Date().toISOString(),
          read_at: null,
          sender_id: uid,
        };
        setRows((prev) => (prev.some((m) => m.id === key) ? prev : [...prev, sent]));
        preview(undefined);
      }
      attach(undefined);
      pending.current = "";
      bottom.current = true;
      refresh();
      more((n) => n + 1);
    } catch {
      preview(undefined);
      warn("Message not sent. Check your connection and tap send to retry.");
    } finally {
      send(false);
    }
  }
  const visible = (
    optimistic && !rows.some((m) => m.id === optimistic.id) ? [...rows, optimistic] : rows
  ).filter((m) => !query || m.body.toLowerCase().includes(query.toLowerCase()));
  const selected = rows.find((m) => m.id === reacting && !m.deleted_at);
  const canReply = !media && !sending && elapsed < 0;
  return (
    <>
      {!media && elapsed < 0 && (
        <Share
          starred={stars}
          toggle={() => switchView(!stars)}
          query={query}
          find={find}
          doctor={uid === id}
          write={write}
        />
      )}
      {stars && (
        <button className="dm-starbar" onClick={() => switchView(false)}>
          <Star fill="currentColor" />
          Starred messages · Show all <X />
        </button>
      )}
      <div
        ref={list}
        className="dm-stream"
        role="log"
        aria-label="Messages"
        onScroll={(e) => {
          const el = e.currentTarget;
          bottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 65;
          if (bottom.current && unseen) {
            notify(0);
            reload((n) => n + 1);
          }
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
        {loaded && !rows.length && !optimistic && (
          <div className="dm-empty">
            <Send />
            {stars ? (
              "No starred messages in this chat. Hold a message to star it."
            ) : (
              <>
                <strong>Start a conversation</strong>Ask about stock, an order or a delivery.
              </>
            )}
          </div>
        )}
        {query && !visible.length && <p className="dm-day">No matches in loaded messages</p>}
        {visible.map((m, i) => {
          const mine = m.sender_id === uid;
          const stamp = new Date(m.created_at),
            day = calendar.format(stamp);
          const previous = visible[i - 1];
          const divider = !previous || calendar.format(new Date(previous.created_at)) !== day;
          const grouped =
            !divider &&
            previous.sender_id === m.sender_id &&
            stamp.getTime() - Date.parse(previous.created_at) < 180000;
          const quoted =
            m.kind === "text" && m.body.startsWith("↪ ") && m.body.includes("\n")
              ? m.body.split("\n")[0]
              : "";
          const body = quoted ? m.body.slice(quoted.length + 1) : m.body;
          const waiting = m.id === optimistic?.id;
          const symbols = m.depot_reactions?.map((r) => r.symbol).join("");
          return (
            <Fragment key={m.id}>
              {divider && (
                <span className="dm-day">
                  {day === calendar.format(new Date()) ? "Today" : day}
                </span>
              )}
              <article
                className={(mine ? "dm-mine " : "") + (grouped ? "dm-grouped" : "")}
                data-mid={m.id}
                data-selected={reacting === m.id}
                onContextMenu={(e) => {
                  if (waiting || m.deleted_at || (e.target as Element).closest("input,audio"))
                    return;
                  e.preventDefault();
                  cancelHold();
                  gesture.current = null;
                  react(m.id);
                }}
                onPointerDown={(e) => {
                  cancelHold();
                  if (
                    waiting ||
                    m.deleted_at ||
                    !e.isPrimary ||
                    e.button !== 0 ||
                    (e.target as Element).closest("input,audio")
                  )
                    return;
                  held.current = setTimeout(() => {
                    gesture.current = null;
                    react(m.id);
                  }, 480);
                  gesture.current = { x: e.clientX, y: e.clientY, el: e.currentTarget };
                }}
                onPointerMove={(e) => {
                  const g = gesture.current;
                  if (!g || g.el !== e.currentTarget) return;
                  const dx = e.clientX - g.x;
                  if (Math.abs(dx) > 8 || Math.abs(e.clientY - g.y) > 8) cancelHold();
                  if (Math.abs(e.clientY - g.y) > 24) {
                    g.el.style.translate = "";
                    gesture.current = null;
                    return;
                  }
                  if (dx > 8) g.el.style.translate = Math.min(54, dx * 0.75) + "px";
                }}
                onPointerLeave={cancelHold}
                onPointerCancel={(e) => {
                  cancelHold();
                  gesture.current = null;
                  e.currentTarget.style.translate = "";
                }}
                onPointerUp={(e) => {
                  cancelHold();
                  const g = gesture.current;
                  gesture.current = null;
                  e.currentTarget.style.translate = "";
                  if (g?.el === e.currentTarget && e.clientX - g.x > 54 && canReply) respond(m);
                }}
              >
                {quoted && <blockquote>{quoted.slice(2)}</blockquote>}
                {m.deleted_at ? (
                  <em>Message deleted</em>
                ) : m.kind === "text" ? (
                  <div
                    className={
                      /^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\uFE0F|\u200D){1,6}$/u.test(
                        body,
                      )
                        ? "dm-emote"
                        : ""
                    }
                  >
                    <Shared body={body} doctor={uid === id} />
                  </div>
                ) : (
                  <Attachment path={m.body} />
                )}
                <small>
                  {!waiting && !m.deleted_at && (
                    <button
                      className="dm-reply"
                      aria-label="React to message"
                      title="Reply, react or copy"
                      aria-haspopup="dialog"
                      onClick={() => react(m.id)}
                    >
                      {symbols ? (
                        <span className="dm-symbols" key={symbols}>
                          {symbols}
                        </span>
                      ) : (
                        <SmilePlus />
                      )}
                    </button>
                  )}
                  {!!m.depot_stars?.length && <Star aria-label="Starred" fill="currentColor" />}
                  {m.edited_at && !m.deleted_at && "Edited"}
                  <time dateTime={m.created_at} title={day}>
                    {date.format(stamp)}
                  </time>
                  {mine &&
                    (waiting ? (
                      <Clock3 aria-label="Sending" />
                    ) : m.read_at ? (
                      <CheckCheck aria-label="Read" />
                    ) : m.delivered_at ? (
                      <CheckCheck aria-label="Delivered" />
                    ) : (
                      <Check aria-label="Sent" />
                    ))}
                </small>
              </article>
            </Fragment>
          );
        })}
      </div>
      {selected && (
        <MessageActions
          key={selected.id}
          message={selected}
          uid={uid}
          close={() => react("")}
          refresh={() => {
            reload((n) => n + 1);
            refresh();
          }}
          reply={canReply ? () => respond(selected) : undefined}
          reaction={(symbol) => reaction(selected, symbol)}
        />
      )}
      {unseen > 0 && !query && (
        <button
          className="dm-jump"
          onClick={() => {
            const el = list.current!;
            el.scrollTop = el.scrollHeight;
            bottom.current = true;
            notify(0);
            reload((n) => n + 1);
          }}
        >
          <ArrowDown />
          {unseen} new
        </button>
      )}
      {typing && (
        <div className="dm-writing" role="status">
          <span />
          <span />
          <span />
          Typing…
        </div>
      )}
      {reply && !media && elapsed < 0 && (
        <div className="dm-quote">
          <CornerUpLeft />
          <span>{reply}</span>
          <button
            disabled={sending}
            aria-label="Cancel reply"
            onClick={() => {
              quote("");
              pending.current = "";
            }}
          >
            <X />
          </button>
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
                <EmojiPicker field={field} disabled={sending} change={changeDraft} />
                <textarea
                  ref={field}
                  rows={1}
                  maxLength={2000 - (reply ? reply.length + 3 : 0)}
                  placeholder="Message…"
                  aria-label="Message"
                  value={sending ? "" : text}
                  readOnly={sending}
                  onChange={(e) => {
                    if (e.target.value.trim()) hint();
                    changeDraft(e.target.value);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      void submit();
                    }
                  }}
                />
                {!text.trim() && (
                  <button
                    className="dm-yes"
                    aria-label="Record voice note"
                    disabled={sending || interrupt}
                    onClick={start}
                  >
                    <Mic />
                  </button>
                )}
              </>
            )}
            {(media || text.trim()) && (
              <button
                className="dm-yes"
                aria-label="Send message"
                disabled={sending || (!media && !text.trim())}
                onPointerDown={(e) => {
                  if (document.activeElement === field.current) e.preventDefault();
                }}
                onClick={submit}
              >
                {sending ? <LoaderCircle className="animate-spin" /> : <Send />}
              </button>
            )}
          </>
        )}
      </footer>
    </>
  );
}
