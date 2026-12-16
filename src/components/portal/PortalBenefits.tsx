"use client";

import { ReactNode } from "react";
import { IconDumbbell } from "../icons";
import { BENEFIT_STATUS_LABEL, PORTAL_BENEFITS, PortalBenefit } from "@/lib/portalBenefits";

/** Só links https: a lista é nossa, mas não custa conferir. */
const safe = (url: string) => (url.startsWith("https://") ? url : null);

/** Acesso: os benefícios de acesso do colaborador (por enquanto, a TotalPass), depois de `leading` (o cartão do crachá). */
export function PortalBenefits({ leading }: { leading?: ReactNode }) {
  return (
    <ul className="grid gap-4 lg:grid-cols-2 lg:items-start">
      {leading}
      {PORTAL_BENEFITS.map((b) => (
        <BenefitCard key={b.id} benefit={b} />
      ))}
    </ul>
  );
}

function BenefitCard({ benefit: b }: { benefit: PortalBenefit }) {
  const available = b.status === "disponivel";
  return (
    <li className="flex flex-col gap-4 rounded-[16px] border border-border bg-surface p-5">
      <div className="flex items-start gap-3.5">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[12px] bg-accent text-accent-ink">
          <IconDumbbell className="h-6 w-6" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 leading-tight">
          <span className="font-display text-lg font-semibold text-ink">{b.name}</span>
          <span className="text-xs text-muted">{b.tagline}</span>
        </span>
        <span
          className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${
            available ? "bg-ok-soft text-ok" : "bg-warn-soft text-warn"
          }`}
        >
          {BENEFIT_STATUS_LABEL[b.status]}
        </span>
      </div>
      <p className="text-sm leading-relaxed text-ink">{b.description}</p>
      {b.steps.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-[12px] font-bold uppercase tracking-[0.08em] text-muted">Como acessar</h3>
          <ol className="flex flex-col gap-2">
            {b.steps.map((step, i) => (
              <li key={step} className="flex items-start gap-2.5 text-sm text-ink">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-surface-2 text-[11px] font-bold tabular-nums">
                  {i + 1}
                </span>
                <span className="leading-snug">{step}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
      {b.links.length > 0 && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-border pt-3">
          {b.links.map((l) => {
            const url = safe(l.url);
            return url ? (
              <a
                key={l.url}
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-semibold text-accent-strong hover:underline"
              >
                {l.label} →
              </a>
            ) : null;
          })}
        </div>
      )}
    </li>
  );
}
