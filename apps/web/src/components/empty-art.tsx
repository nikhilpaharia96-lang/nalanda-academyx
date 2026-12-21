import Image from "next/image";

const ART = {
  homework: { src: "/images/student/empty-homework.webp", width: 720, height: 593 },
  notices: { src: "/images/student/empty-notices.webp", width: 720, height: 524 },
  fees: { src: "/images/student/empty-fees.webp", width: 720, height: 749 },
} as const;

/** Friendly empty state with an illustration: says what is missing, in one line. */
export function EmptyArt({
  art,
  title,
  text,
  compact = false,
}: {
  art: keyof typeof ART;
  title: string;
  text?: string;
  /** Smaller picture, for use inside a card. */
  compact?: boolean;
}) {
  const a = ART[art];
  return (
    <div className={`flex flex-col items-center text-center ${compact ? "py-4" : "rounded-surface border border-dashed border-rule bg-white px-4 py-10"}`}>
      <Image src={a.src} alt="" width={a.width} height={a.height} className={compact ? "h-28 w-auto" : "h-40 w-auto"} />
      <p className="mt-3 font-display text-lg font-extrabold text-navy">{title}</p>
      {text && <p className="mx-auto mt-1 max-w-xs text-sm text-slate-600">{text}</p>}
    </div>
  );
}
