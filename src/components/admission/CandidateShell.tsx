import { ThemeToggle } from "../ThemeToggle";
import { BrandArt, CffLogo } from "../brand";

/** Moldura das páginas públicas do candidato (onboarding e agendamento de entrevista). */
export function CandidateShell({
  label,
  tag,
  tagTitle,
  children,
}: {
  label: string;
  tag?: string | null;
  tagTitle?: string;
  children: React.ReactNode;
}) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 px-4 py-6 sm:py-10">
      {/* Faixa grafite do cartão da CFFGROUP: sempre no tema escuro. */}
      <header
        data-theme="dark"
        className="brand-band relative flex flex-col gap-5 overflow-clip rounded-[18px] px-5 py-5 text-ink shadow-[0_18px_40px_-24px_rgba(0,0,0,0.6)]"
      >
        <BrandArt variant="band" className="pointer-events-none absolute right-0 top-0 h-full w-[230px] text-white/[0.12]" />
        <div className="relative flex items-center justify-between gap-3">
          <CffLogo className="h-9 w-auto text-white" />
          <ThemeToggle />
        </div>
        <div className="relative flex flex-wrap items-center justify-between gap-2">
          <span className="font-display text-[12px] font-medium uppercase tracking-[0.22em] text-white/80">{label}</span>
          {tag && (
            <span
              className="max-w-full truncate rounded-full border border-white/25 bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white"
              title={tagTitle ?? tag}
            >
              {tag}
            </span>
          )}
        </div>
      </header>
      {children}
    </main>
  );
}
