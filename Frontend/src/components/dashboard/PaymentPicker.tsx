import { CalendarClock, Smartphone, Banknote, Check, CreditCard, QrCode } from "lucide-react";
import type { CheckoutChoice } from "@/lib/delivery-payment";

const methods = [
  {
    id: "cash",
    title: "Cash on delivery",
    detail: "Hand cash to the delivery partner.",
    icon: Banknote,
  },
  {
    id: "upi",
    title: "UPI on delivery",
    detail: "Scan the shop’s QR code when your order arrives.",
    icon: QrCode,
  },
  {
    id: "direct",
    title: "Direct UPI",
    detail:
      "Pay the depot after placing your order. Submit the reference for verification before dispatch.",
    icon: Smartphone,
  },
  {
    id: "later",
    title: "Pay later",
    detail: "Request 4 days from delivery. One open bill per account, subject to shop approval.",
    icon: CalendarClock,
  },
  {
    id: "razorpay",
    title: "Pay online",
    detail: "Choose an available UPI app, card or bank in Razorpay.",
    icon: CreditCard,
  },
] as const;

export function PaymentPicker({
  choice,
  online,
  direct,
  onChange,
}: {
  choice: CheckoutChoice;
  online: boolean;
  direct: boolean;
  onChange: (id: CheckoutChoice) => void;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-3 font-heading font-semibold flex items-center gap-2">
        <CreditCard size={18} />
        Payment method
      </legend>
      <div className="grid gap-2">
        {methods
          .filter((m) => (online || m.id !== "razorpay") && (direct || m.id !== "direct"))
          .map(({ id, title, detail, icon: Icon }) => (
            <label key={id} className="depot-choice" data-selected={id === choice}>
              <input
                type="radio"
                className="sr-only"
                name="payment"
                value={id}
                checked={choice === id}
                onChange={() => onChange(id)}
              />
              <span className="choice-icon">
                <Icon size={21} />
              </span>
              <span>
                <strong className="block text-sm">{title}</strong>
                <span className="block text-xs leading-relaxed text-muted-foreground">
                  {detail}
                </span>
              </span>
              <span className="choice-mark">
                {choice === id && <Check size={14} strokeWidth={3} />}
              </span>
            </label>
          ))}
      </div>
    </fieldset>
  );
}
