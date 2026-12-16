/** Decorative only. The adjacent label describes the notification state. */
export function QuietBell() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 120 94"
      className="quiet-bell mx-auto mb-2 text-primary"
      width="112"
      height="88"
      fill="currentColor"
    >
      <circle cx="60" cy="46" r="39" opacity=".07" />
      <ellipse cx="60" cy="85" rx="18" ry="2.5" opacity=".12" />
      <g className="bell-body">
        <circle cx="60" cy="21" r="5" />
        <circle cx="60" cy="65" r="7" fill="#edac57" />
        <path d="M35 63Q30 63 33 58L38 51V43A22 22 0 0 1 82 43V51L87 58Q90 63 85 63Z" />
        <path
          d="M44 40Q45 31 54 28"
          stroke="white"
          opacity=".48"
          strokeWidth="4"
          fill="none"
          strokeLinecap="round"
        />
        <path
          d="M48 46q4 5 8 0m8 0q4 5 8 0"
          stroke="var(--primary-foreground)"
          strokeWidth="2.5"
          strokeLinecap="round"
          fill="none"
        />
      </g>
      <path
        className="bell-dream"
        d="M86 29h6l-6 7h6m4-20h9L96 26h9"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
        fill="none"
      />
      <path
        className="bell-spark"
        fill="#edac57"
        d="M24 25l2 7 6 2-6 2-2 7-2-7-6-2 6-2zm72 31 2 5 5 2-5 1-2 6-2-6-5-1 5-2z"
      />
    </svg>
  );
}
