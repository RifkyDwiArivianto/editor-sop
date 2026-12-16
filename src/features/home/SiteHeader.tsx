import Link from "next/link";

/** Tanda merek: kotak tinta dengan tiga simpul bersambung, seperti alur SOP paling ringkas. */
export function BrandMark({ onDark = false }: { onDark?: boolean }) {
  const bg = onDark ? "#fff" : "var(--color-ink)";
  const fg = onDark ? "var(--color-ink)" : "#fff";
  return (
    <svg aria-hidden width="30" height="30" viewBox="0 0 30 30" className="shrink-0">
      <rect width="30" height="30" rx="7" fill={bg} />
      <path d="M9 9.5h7v5.5h-5v5.5h9" fill="none" stroke={fg} strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="9" cy="9.5" r="2.4" fill="var(--color-action)" stroke={bg} strokeWidth="1.2" />
      <circle cx="21" cy="20.5" r="2.4" fill={fg} />
    </svg>
  );
}

export default function SiteHeader({ asLink = false }: { asLink?: boolean }) {
  const name = <span className="serif text-xl font-semibold">Editor SOP Visual</span>;
  return (
    <div className="flex items-center gap-2.5 border-b border-line-strong pb-3">
      <BrandMark />
      {asLink ? <Link href="/">{name}</Link> : <p>{name}</p>}
    </div>
  );
}
