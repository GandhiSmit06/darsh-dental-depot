import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  ArrowLeft,
  Check,
  CheckCheck,
  Copy,
  CornerUpLeft,
  Info,
  Pencil,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import type { Msg } from "./Thread";

const fmt = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});
const stamp = (value?: string | null) => (value ? fmt.format(new Date(value)) + " IST" : "Pending");

export function MessageActions({
  message: m,
  uid,
  close,
  refresh,
  reply,
  reaction,
}: {
  message: Msg;
  uid: string;
  close: () => void;
  refresh: () => void;
  reply?: () => void;
  reaction: (symbol: string) => void;
}) {
  const [view, show] = useState("Message actions"),
    [error, warn] = useState(""),
    [saving, busy] = useState(false);
  const [original] = useState(m);
  const [value, write] = useState(m.body);
  const starred = !!m.depot_stars?.length,
    mine = m.sender_id === uid;
  async function apply(mode: "star" | "edit" | "delete" | "copy") {
    busy(true);
    warn("");
    try {
      if (mode === "copy") await navigator.clipboard.writeText(m.body);
      else if (mode === "star") {
        const table = supabase.from("depot_stars");
        const result = starred
          ? await table.delete().eq("message_id", m.id).eq("actor", uid)
          : await table.insert({ message_id: m.id });
        if (result.error && result.error.code !== "23505") throw result.error;
      } else {
        const result = await supabase.rpc("depot_change", {
          target: m.id,
          replacement: mode === "edit" ? value.trim() : null,
          expected: original.edited_at ?? null,
        });
        if (result.error) throw result.error;
        if (!result.data) {
          warn("This message changed. Close and reopen it to try again.");
          refresh();
          return;
        }
      }
      close();
      if (mode !== "copy") refresh();
    } catch {
      warn(
        mode === "copy"
          ? "Clipboard unavailable."
          : "Couldn’t save this change. Check your connection and retry.",
      );
    } finally {
      busy(false);
    }
  }
  const menu = view === "Message actions";
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !saving) close();
      }}
    >
      <Dialog.Overlay className="dm-emoji-shade" />
      <Dialog.Content className="dm-actions" aria-describedby={undefined}>
        <div className="dm-action-head">
          {!menu && (
            <button
              disabled={saving}
              aria-label="Back to actions"
              onClick={() => {
                show("Message actions");
                warn("");
              }}
            >
              <ArrowLeft />
            </button>
          )}
          <Dialog.Title>{view}</Dialog.Title>
          <Dialog.Close disabled={saving} aria-label="Close actions">
            <X />
          </Dialog.Close>
        </div>
        {view !== "Edit message" && (
          <p className="dm-excerpt">
            {m.kind === "text"
              ? m.body
              : m.kind === "image"
                ? "Photo"
                : m.kind === "audio"
                  ? "Voice note"
                  : "PDF document"}
          </p>
        )}
        {menu ? (
          <>
            <div className="dm-pick">
              {["👍", "🙏", "❤️", "✅", "😊", "👀"].map((symbol) => (
                <button
                  key={symbol}
                  disabled={saving}
                  aria-pressed={m.depot_reactions?.some(
                    (r) => r.actor === uid && r.symbol === symbol,
                  )}
                  onClick={() => reaction(symbol)}
                >
                  {symbol}
                </button>
              ))}
            </div>
            <fieldset disabled={saving} className="dm-options">
              {reply && (
                <button onClick={reply}>
                  <CornerUpLeft />
                  Reply
                </button>
              )}
              <button onClick={() => apply("star")}>
                <Star fill={starred ? "currentColor" : "none"} />
                {starred ? "Unstar" : "Star"}
              </button>
              <button onClick={() => show("Message info")}>
                <Info />
                Info
              </button>
              {m.kind === "text" && (
                <button onClick={() => apply("copy")}>
                  <Copy />
                  Copy
                </button>
              )}
              {mine && m.kind === "text" && (
                <button onClick={() => show("Edit message")}>
                  <Pencil />
                  Edit
                </button>
              )}
              {mine && (
                <button className="dm-danger" onClick={() => show("Delete message?")}>
                  <Trash2 />
                  Delete
                </button>
              )}
            </fieldset>
          </>
        ) : view === "Message info" ? (
          <dl className="dm-info">
            <dt>
              <Check /> Sent
            </dt>
            <dd>{stamp(m.created_at)}</dd>
            <dt>
              <CheckCheck /> Delivered
            </dt>
            <dd>{m.read_at && !m.delivered_at ? "Not recorded" : stamp(m.delivered_at)}</dd>
            <dt>
              <CheckCheck /> Read
            </dt>
            <dd>{stamp(m.read_at)}</dd>
            {m.edited_at && (
              <>
                <dt>
                  <Pencil /> Edited
                </dt>
                <dd>{stamp(m.edited_at)}</dd>
              </>
            )}
          </dl>
        ) : view === "Edit message" ? (
          <>
            <textarea
              aria-label="Edit text"
              maxLength={2000}
              value={value}
              rows={4}
              onChange={(e) => write(e.target.value)}
            />
            <button
              className="dm-yes"
              disabled={saving || !value.trim() || value.trim() === original.body}
              onClick={() => apply("edit")}
            >
              Save changes
            </button>
          </>
        ) : (
          <>
            <p>
              Remove this message from both sides of the chat? Saved copies and quotes will remain.
            </p>
            <button className="dm-no" disabled={saving} onClick={() => apply("delete")}>
              Delete for everyone
            </button>
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </Dialog.Content>
    </Dialog.Root>
  );
}
