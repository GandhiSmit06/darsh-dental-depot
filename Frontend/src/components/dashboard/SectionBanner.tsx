import type { ReactNode } from "react";
import {
  ChartNoAxesCombined,
  ContactRound,
  Layers3,
  PanelsTopLeft,
  ReceiptText,
  ShoppingBag,
  Truck,
  Warehouse,
  Heart,
} from "lucide-react";

const icons = {
  Catalogue: Layers3,
  Fulfilment: Truck,
  Billing: ReceiptText,
  Inventory: Warehouse,
  Account: ContactRound,
  Storefront: PanelsTopLeft,
  Shopping: ShoppingBag,
  Reports: ChartNoAxesCombined,
  Saved: Heart,
};

export function SectionBanner({
  area,
  title,
  description,
  children,
}: {
  area: keyof typeof icons;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
}) {
  const SymbolIcon = icons[area];
  return (
    <header className="depot-banner">
      <div className="banner-copy">
        <div className="banner-label">{area}</div>
        <h1>{title}</h1>
        {description && <div className="banner-detail">{description}</div>}
      </div>
      {children && <div className="banner-actions">{children}</div>}
      <svg className="banner-art" aria-hidden="true" viewBox="0 0 230 144" fill="none">
        <g stroke="currentColor" opacity=".28">
          {[52, 66, 80, 94].map((r) => (
            <circle key={r} cx="123" cy="72" r={r} />
          ))}
          <ellipse
            cx="123"
            cy="72"
            rx="112"
            ry="28"
            transform="rotate(-24 123 72)"
            strokeDasharray="4 4"
          />
        </g>
        <g className="banner-stack">
          {[28, 14, 0].map((n, i) => (
            <rect
              key={n}
              x={82 - n}
              y={28 + n * 0.35}
              width="84"
              height="84"
              rx="23"
              transform={`rotate(${i * 11 - 14} 124 70)`}
              fill={["var(--art-base)", "var(--art-mid)", "var(--art-top)"][i]}
              stroke="currentColor"
            />
          ))}
          <g transform="translate(102 48) rotate(8 22 22)" color="#193937">
            <SymbolIcon size={44} strokeWidth={1.5} />
          </g>
        </g>
        <path
          className="banner-star"
          fill="var(--gold)"
          d="M185 9 Q187 25 201 26 Q187 28 185 43 Q183 28 169 26 Q183 24 185 9 M43 81 Q44 90 53 91 Q44 92 43 102 Q42 92 33 91 Q42 90 43 81"
        />
        <circle cx="194" cy="102" r="5" fill="currentColor" />
      </svg>
    </header>
  );
}
