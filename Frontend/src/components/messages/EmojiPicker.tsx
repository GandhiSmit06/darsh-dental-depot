import { useRef, useState, type RefObject } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Smile, X } from "lucide-react";

const groups = [
  ["Quick replies", "👍 🙏 😊 ✅ 👌 ❤️ 👋 🤝 🎉 💯 👏 👀 😄 😅 🙂 🙌 ✨ 😍 🤔 ❓ 😔 👎 ⏳ 📞"],
  ["Faces", "😀 😃 😁 😆 😂 🤣 😉 😇 🥰 😎 🤗 😋 😌 😏 🥹 🥳 😮 😬 😐 😕 😭 😢 😴 😷"],
  ["Orders", "🦷 🪥 🩺 🧤 🏥 🏪 📦 🚚 🛵 📍 🕒 📅 📝 📋 🧾 💰 💳 📷 📱 🔔 ⚠️ ❌ 🔄 ✔️"],
];

export function EmojiPicker({
  field,
  disabled,
  change,
}: {
  field: RefObject<HTMLTextAreaElement | null>;
  disabled: boolean;
  change: (value: string) => void;
}) {
  const [group, select] = useState(0);
  const [full, setFull] = useState(false);
  const caret = useRef<number | null>(null);
  return (
    <Dialog.Root
      onOpenChange={(open) => {
        if (open) setFull(false);
      }}
    >
      <Dialog.Trigger
        type="button"
        disabled={disabled}
        aria-label="Choose emoji"
        title="Choose emoji"
      >
        <Smile />
      </Dialog.Trigger>
      <Dialog.Overlay className="dm-emoji-shade" />
      <Dialog.Content
        className="dm-emoji"
        aria-describedby={undefined}
        onCloseAutoFocus={(event) => {
          const input = field.current;
          if (input && caret.current !== null) {
            event.preventDefault();
            input.focus({ preventScroll: true });
            input.setSelectionRange(caret.current, caret.current);
            caret.current = null;
          }
        }}
      >
        <div>
          <Dialog.Title>Emoji</Dialog.Title>
          <Dialog.Close aria-label="Close emoji picker">
            <X />
          </Dialog.Close>
        </div>
        <div>
          {groups.map(([label], i) => (
            <button key={label} type="button" aria-pressed={i === group} onClick={() => select(i)}>
              {label}
            </button>
          ))}
        </div>
        <div className="dm-emoji-grid">
          {groups[group][1].split(" ").map((symbol) => (
            <Dialog.Close
              key={symbol}
              type="button"
              onClick={(event) => {
                const input = field.current;
                if (!input) return;
                const start = input.selectionStart;
                const next =
                  input.value.slice(0, start) + symbol + input.value.slice(input.selectionEnd);
                if (next.length > input.maxLength) {
                  event.preventDefault();
                  setFull(true);
                  return;
                }
                caret.current = start + symbol.length;
                change(next);
              }}
            >
              {symbol}
            </Dialog.Close>
          ))}
        </div>
        {full && <p role="alert">Shorten your message to add this emoji.</p>}
      </Dialog.Content>
    </Dialog.Root>
  );
}
