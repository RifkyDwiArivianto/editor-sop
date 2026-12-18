/* Ikon garis sederhana. Dekoratif: nama aksesibel selalu ada di teks atau aria-label tombolnya. */
const base = {
  width: 18,
  height: 18,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

const sm = {
  width: 16,
  height: 16,
  viewBox: "0 0 16 16",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.45,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

export const IconSteps = () => (
  <svg {...base}>
    <path d="M10 6h10M10 12h10M10 18h10" />
    <circle cx="5" cy="6" r="1.4" />
    <circle cx="5" cy="12" r="1.4" />
    <circle cx="5" cy="18" r="1.4" />
  </svg>
);

export const IconInfo = () => (
  <svg {...base}>
    <path d="M7 3h7l5 5v13H7z" />
    <path d="M14 3v5h5M10 13h6M10 17h6" />
  </svg>
);

export const IconDoc = () => (
  <svg {...base}>
    <path d="M7 8V3h10v5" />
    <path d="M7 17H5v-7h14v7h-2" />
    <path d="M7 14h10v7H7z" />
  </svg>
);

export const IconChevron = ({ dir = "right", size = 14 }: { dir?: "left" | "right" | "down"; size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 12 12"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {dir === "left" ? (
      <path d="M8 2L4 6l4 4" />
    ) : dir === "down" ? (
      <path d="M2 4l4 4 4-4" />
    ) : (
      <path d="M4 2l4 4-4 4" />
    )}
  </svg>
);

export const IconCheck = () => (
  <svg {...sm}>
    <circle cx="8" cy="8" r="6" />
    <path d="M5 8l2 2 4-4" />
  </svg>
);

export const IconAlert = () => (
  <svg {...sm}>
    <path d="M8 2.5L14 13H2zM8 6.8v3M8 11.5v.1" />
  </svg>
);

export const IconDashed = () => (
  <svg {...sm}>
    <circle cx="8" cy="8" r="5.5" strokeDasharray="2.5 2.5" />
  </svg>
);

export const IconFolder = () => (
  <svg {...sm}>
    <path d="M2 4h4l1.5 1.5H14V13H2z" />
  </svg>
);

export const IconFile = () => (
  <svg {...sm}>
    <path d="M4 2h5l3 3v9H4z" />
  </svg>
);

export const IconPlus = () => (
  <svg {...sm}>
    <path d="M8 3v10M3 8h10" />
  </svg>
);

export const IconSearch = () => (
  <svg {...sm}>
    <circle cx="7" cy="7" r="4.5" />
    <path d="M10.5 10.5L14 14" />
  </svg>
);

export const IconList = () => (
  <svg {...sm}>
    <path d="M3 4h10M3 8h10M3 12h6" />
  </svg>
);

export const IconClock = () => (
  <svg {...sm}>
    <circle cx="8" cy="8" r="5.5" />
    <path d="M8 5v3.5l2 1" />
  </svg>
);

export const IconComment = () => (
  <svg {...sm}>
    <path d="M2 3h12v8H7l-3 3v-3H2z" />
  </svg>
);

export const IconFlow = () => (
  <svg {...sm}>
    <path d="M3 3h4v3H3zM9 10h4v3H9zM7 4.5h2.5V10" />
  </svg>
);

export const IconSliders = () => (
  <svg {...sm}>
    <path d="M3 5h10M3 11h10" />
    <circle cx="6" cy="5" r="1.7" fill="var(--sb2, #22305a)" />
    <circle cx="10" cy="11" r="1.7" fill="var(--sb2, #22305a)" />
  </svg>
);

export const IconCollapseLeft = () => (
  <svg {...sm}>
    <path d="M7 4L3 8l4 4M13 4L9 8l4 4" />
  </svg>
);

export const IconExpandRight = () => (
  <svg {...sm}>
    <path d="M3 4l4 4-4 4M9 4l4 4-4 4" />
  </svg>
);

export const IconLock = () => (
  <svg {...sm}>
    <path d="M4 7h8v6H4zM6 7V5a2 2 0 014 0v2" />
  </svg>
);

export const IconPeople = () => (
  <svg {...sm}>
    <circle cx="6" cy="6" r="2.3" />
    <path d="M2 13c0-2.5 1.8-3.8 4-3.8s4 1.3 4 3.8M11 3.8a2.2 2.2 0 010 4.4M12.5 13c0-1.5-.5-2.6-1.4-3.2" />
  </svg>
);

export const IconMore = () => (
  <svg {...sm}>
    <circle cx="3.5" cy="8" r="1" fill="currentColor" stroke="none" />
    <circle cx="8" cy="8" r="1" fill="currentColor" stroke="none" />
    <circle cx="12.5" cy="8" r="1" fill="currentColor" stroke="none" />
  </svg>
);

export const IconClose = () => (
  <svg {...sm}>
    <path d="M4 4l8 8M12 4l-8 8" />
  </svg>
);
