"use client";
import { useState, useEffect, useRef, useCallback } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { MessageCircle, ArrowLeft, Search, X, Phone, Video, MessagesSquare } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { Call, type Signal } from "./Call";
import { Thread } from "./Thread";
import "./messages.css";

type Contact = {
  id: string;
  name: string;
  doctor: string;
  at?: string;
  preview?: string;
  unread: number;
};
type Inbox = { open: boolean; threads: Contact[]; call?: Signal };
const shop = "Darsh Dental Depot";
export function Messages({ uid, owner }: { uid: string; owner: boolean }) {
  const [data, setData] = useState<Inbox>(),
    [offline, setOffline] = useState(false);
  const [show, setShow] = useState(false),
    [search, setSearch] = useState(""),
    [selected, select] = useState("");
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!show || !viewport) return;
    const adjust = () => {
      const el = panel.current;
      if (!el || viewport.scale !== 1) return;
      el.style.setProperty("--chat-height", viewport.height + "px");
      el.style.setProperty("--chat-top", viewport.offsetTop + "px");
    };
    const first = requestAnimationFrame(adjust);
    viewport.addEventListener("resize", adjust);
    viewport.addEventListener("scroll", adjust);
    return () => {
      cancelAnimationFrame(first);
      viewport.removeEventListener("resize", adjust);
      viewport.removeEventListener("scroll", adjust);
    };
  }, [show]);
  const [draft, compose] = useState("");
  useEffect(() => {
    if (owner) return;
    const open = (event: Event) => {
      const text = (event as CustomEvent).detail;
      if (typeof text === "string") {
        compose(text);
        setShow(true);
      }
    };
    window.addEventListener("depot-compose", open);
    return () => window.removeEventListener("depot-compose", open);
  }, [owner]);
  const [session, setSession] = useState<Signal>();
  const busy = useRef(false),
    again = useRef(false),
    ignore = useRef(""),
    seen = useRef("");
  const [revision, bump] = useState(0);
  const refresh = useCallback(
    async function sync() {
      if (busy.current) {
        again.current = true;
        return;
      }
      busy.current = true;
      try {
        const { data, error } = await supabase.rpc("depot_inbox");
        setOffline(!!error);
        if (error) return;
        const inbox = data as Inbox;
        setData(inbox);
        const c = inbox.call;
        if (c) seen.current = c.id;
        setSession((prev) => {
          if (prev && prev.id !== seen.current && prev.state === "new" && !c) return prev;
          if (prev && prev.id === c?.id) return prev;
          if (c?.state === "ringing" && c.caller_id !== uid && ignore.current !== c.id) return c;
          return undefined;
        });
      } finally {
        busy.current = false;
        if (again.current) {
          again.current = false;
          void sync();
        }
      }
    },
    [uid],
  );
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const wake = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        void refresh();
        bump((n) => n + 1);
      }, 140);
    };
    const channel = supabase
      .channel("depot-" + uid)
      .on("postgres_changes", { schema: "public", table: "depot_messages", event: "*" }, wake)
      .on("postgres_changes", { schema: "public", table: "depot_calls", event: "*" }, wake)
      .subscribe();
    const visible = () => {
      if (!document.hidden) wake();
    };
    document.addEventListener("visibilitychange", visible);
    wake();
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", visible);
      void supabase.removeChannel(channel);
    };
  }, [refresh, uid]);
  const calling = !!session;
  useEffect(() => {
    const timer = setInterval(
      () => {
        if (calling || !document.hidden) {
          void refresh();
          if (show) bump((n) => n + 1);
        }
      },
      calling ? 3000 : show ? 10000 : 20000,
    );
    return () => clearInterval(timer);
  }, [calling, show, refresh]);
  const threads = data?.threads ?? [];
  const total = threads.reduce((n, c) => n + c.unread, 0);
  const current = owner ? threads.find((t) => t.id === selected) : threads[0];
  const title = owner ? current?.name : shop;
  const ready = data?.open && !offline && !data?.call;
  const [recording, setRecording] = useState(false);
  function dial(video: boolean) {
    if (current && ready && !recording)
      setSession({
        id: crypto.randomUUID(),
        caller_id: uid,
        doctor_id: current.id,
        state: "new",
        video,
      });
  }
  return (
    <>
      <button
        type="button"
        className="depot-tool dm-trigger"
        title="Messages"
        aria-label={"Messages, " + total + " unread"}
        onClick={() => {
          setShow(true);
          void refresh();
        }}
      >
        <MessageCircle size={19} />
        {total > 0 && <b>{total > 99 ? "99+" : total}</b>}
      </button>
      <Dialog.Root
        open={show}
        onOpenChange={(v) => {
          setShow(v);
          if (!v) compose("");
          if (!v) {
            setRecording(false);
            setSearch("");
          }
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="dm-shade" />
          <Dialog.Content
            ref={panel}
            aria-describedby={undefined}
            className={"dm dm-panel " + (owner ? "dm-owner " : "") + (current ? "dm-selected" : "")}
            onOpenAutoFocus={(e) => {
              e.preventDefault();
              if (e.currentTarget instanceof HTMLElement) e.currentTarget.focus();
            }}
          >
            <Dialog.Title className="sr-only">Private messages</Dialog.Title>
            {owner && (
              <aside>
                <header>
                  <MessagesSquare />
                  <strong>Messages</strong>
                  <Dialog.Close aria-label="Close" className="dm-mobile">
                    <X />
                  </Dialog.Close>
                </header>
                <label>
                  <Search size={17} />
                  <input
                    placeholder="Find a doctor or clinic"
                    aria-label="Find a doctor or clinic"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </label>
                <div className="dm-list">
                  {threads
                    .filter((t) =>
                      (t.name + " " + t.doctor).toLowerCase().includes(search.trim().toLowerCase()),
                    )
                    .map((t) => (
                      <button
                        key={t.id}
                        aria-current={selected === t.id}
                        onClick={() => {
                          select(t.id);
                          setRecording(false);
                        }}
                      >
                        <i>{t.name?.[0]}</i>
                        <span>
                          <strong>{t.name}</strong>
                          <small>
                            {t.preview && /^[0-9a-f-]{36}\/[0-9a-f-]{36}\//.test(t.preview)
                              ? "PDF document"
                              : t.preview || t.doctor}
                          </small>
                        </span>
                        {t.unread > 0 && <b>{t.unread}</b>}
                      </button>
                    ))}
                  <p>{offline ? "Reconnecting…" : !data ? "Loading…" : "No matching clinics"}</p>
                </div>
              </aside>
            )}
            <section>
              <header>
                {owner && (
                  <button
                    className="dm-mobile"
                    aria-label="Inbox"
                    onClick={() => {
                      select("");
                      setRecording(false);
                    }}
                  >
                    <ArrowLeft />
                  </button>
                )}
                {!owner && <i aria-hidden className="dm-brand" />}
                <span>
                  <strong>{title || "Clinic inbox"}</strong>
                  <small>
                    {offline
                      ? "Reconnecting…"
                      : current
                        ? owner
                          ? current.doctor
                          : "Chat with the shop owner"
                        : "Private messages"}
                  </small>
                </span>
                {current &&
                  [false, true].map((v) => (
                    <button
                      key={String(v)}
                      aria-label={v ? "Video call" : "Voice call"}
                      title={
                        ready
                          ? v
                            ? "Video call"
                            : "Voice call"
                          : "Calls Mon–Sat · 10 am to 8:30 pm IST"
                      }
                      disabled={!ready || recording}
                      onClick={() => dial(v)}
                    >
                      {v ? <Video /> : <Phone />}
                    </button>
                  ))}
                <Dialog.Close aria-label="Close messages">
                  <X />
                </Dialog.Close>
              </header>
              {current ? (
                <>
                  <div className="dm-hours">
                    <span data-open={!!data?.open}>
                      {data?.open ? "Calls open" : "Calls closed"}
                    </span>{" "}
                    · Mon–Sat, 10 am – 8:30 pm IST
                  </div>
                  <Thread
                    draft={draft}
                    key={current.id}
                    uid={uid}
                    id={current.id}
                    revision={revision}
                    refresh={refresh}
                    recording={setRecording}
                    interrupt={calling}
                  />
                </>
              ) : (
                <div className="dm-empty">
                  <MessagesSquare />
                  {offline
                    ? "Reconnecting…"
                    : !data
                      ? "Loading conversations…"
                      : owner
                        ? "Choose a clinic to start chatting"
                        : "Chat unavailable"}
                </div>
              )}
            </section>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      {session && (
        <Call
          key={session.id}
          initial={session}
          signal={session.id === data?.call?.id ? data.call : undefined}
          name={owner ? threads.find((t) => t.id === session.doctor_id)?.name || "Doctor" : shop}
          refresh={refresh}
          finish={(error) => {
            ignore.current = session.id;
            setSession(undefined);
            if (error) toast.error(error);
          }}
        />
      )}
    </>
  );
}
