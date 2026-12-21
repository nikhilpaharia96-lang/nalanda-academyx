import Image from "next/image";

/** Greeting header with the campus illustration. On phones the picture sits
 * under the text so nothing overlaps; from `sm` up it fills the right side. */
export function PortalBanner({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <header className="relative overflow-hidden rounded-surface border border-rule bg-[#F3F7FA] shadow-surface">
      <div className="relative z-10 px-5 pb-2 pt-6 sm:px-8 sm:py-10">
        <h2 className="font-display text-2xl font-extrabold text-navy sm:text-3xl">{title}</h2>
        {subtitle && <p className="mt-1 text-sm text-slate-700 sm:max-w-[50%]">{subtitle}</p>}
      </div>
      <Image
        src="/images/student/dashboard-banner.webp"
        alt=""
        width={2000}
        height={625}
        priority
        className="h-28 w-full object-cover object-right sm:absolute sm:inset-y-0 sm:right-0 sm:h-full sm:w-auto sm:max-w-none"
      />
    </header>
  );
}
