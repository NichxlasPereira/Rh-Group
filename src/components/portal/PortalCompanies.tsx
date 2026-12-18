"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CffLogo } from "../brand";
import { IconArrowUpRight, IconBuildings } from "../icons";
import { brandStripe } from "../attendance/CompanyBrandModal";
import { COMPANY_SEGMENTS, OTHER_SEGMENT, PortalCompaniesResponse, PortalCompanyCard } from "@/lib/portalCompanies";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Quem somos: o grupo CFFGROUP e um cartão para cada empresa dele. */
export function PortalCompanies() {
  const [data, setData] = useState<PortalCompaniesResponse | null>(null);
  const [error, setError] = useState("");
  const router = useRouter();

  useEffect(() => {
    let alive = true;
    fetch("/api/portal/empresas", { cache: "no-store" })
      .then(async (res) => {
        if (res.status === 401) return router.replace("/portal/entrar");
        const body = await res.json().catch(() => ({}));
        if (!alive) return;
        if (!res.ok) setError(body.error || "Não foi possível carregar as empresas do grupo.");
        else setData(body);
      })
      .catch(() => alive && setError("Sem conexão. Recarregue a página."));
    return () => {
      alive = false;
    };
  }, [router]);

  if (error) {
    return <p className="rounded-[12px] border border-border bg-surface px-4 py-3 text-sm text-muted">{error}</p>;
  }
  if (!data) {
    return (
      <div className="flex flex-col gap-3">
        <span className="rh-skeleton h-36 rounded-[16px]" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <span className="rh-skeleton h-32 rounded-[14px]" />
          <span className="rh-skeleton h-32 rounded-[14px]" />
          <span className="rh-skeleton h-32 rounded-[14px]" />
        </div>
      </div>
    );
  }

  // A empresa de quem está vendo vem primeiro, em destaque; as outras, por área de atuação.
  const mine = data.companies.find((c) => c.mine) ?? null;
  const others = data.companies.filter((c) => c !== mine);
  const groups = [...COMPANY_SEGMENTS, OTHER_SEGMENT]
    .map((segment) => ({ segment, companies: others.filter((c) => c.segment === segment) }))
    .filter((g) => g.companies.length > 0);
  const commonPlace = mostCommonPlace(data.companies);

  return (
    <div className="flex flex-col gap-6">
      {/* O grupo: cartão claro com o logo da CFF (a faixa grafite já fica no topo da página). */}
      <section className="flex flex-col gap-4 rounded-[16px] border border-border bg-surface px-5 py-5 sm:flex-row sm:items-center sm:gap-6 sm:px-6">
        <CffLogo className="h-12 w-auto shrink-0 self-start text-ink sm:h-14 sm:self-center" />
        <div className="flex flex-col gap-2">
          <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">O grupo</span>
          <p className="text-sm leading-relaxed text-ink">
            A CFFGROUP é um grupo de empresas. Cada uma tem a sua marca, a sua equipe e o seu jeito de trabalhar, e todas
            fazem parte do mesmo grupo. Conheça abaixo as empresas que formam a CFFGROUP.
          </p>
          <div className="flex flex-wrap gap-2 text-xs font-semibold text-ink">
            <span className="rounded-full bg-surface-2 px-3 py-1">{plural(data.companies.length, "empresa", "empresas")}</span>
            {data.people > 0 && <span className="rounded-full bg-surface-2 px-3 py-1">{plural(data.people, "pessoa", "pessoas")}</span>}
            {data.groupMine && <span className="rounded-full bg-ink px-3 py-1 text-bg">Você está aqui</span>}
          </div>
          {data.groupSite && <DiscoverLink href={data.groupSite} name="CFFGROUP" />}
        </div>
      </section>

      {mine && (
        <section aria-label="Sua empresa" className="flex flex-col gap-3">
          <h2 className="text-[13px] font-bold uppercase tracking-[0.08em] text-muted">Sua empresa</h2>
          <CompanyCard company={mine} place={placeOf(mine, commonPlace)} featured />
        </section>
      )}

      <section aria-label="Empresas do grupo" className="flex flex-col gap-5">
        <h2 className="text-[13px] font-bold uppercase tracking-[0.08em] text-muted">{mine ? "As outras empresas do grupo" : "Nossas empresas"}</h2>
        {data.companies.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-[16px] border border-dashed border-border-strong px-6 py-10 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-[12px] bg-surface-2 text-ink">
              <IconBuildings className="h-6 w-6" />
            </span>
            <p className="text-sm text-muted">As empresas do grupo aparecem aqui em breve.</p>
          </div>
        ) : (
          groups.map((g) => (
            <div key={g.segment} className="flex flex-col gap-2.5">
              <h3 className="flex items-center gap-3 text-[12px] font-semibold uppercase tracking-[0.1em] text-ink">
                {g.segment}
                <span aria-hidden="true" className="h-px flex-1 bg-border" />
              </h3>
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {g.companies.map((c) => (
                  <CompanyCard key={c.id} company={c} place={placeOf(c, commonPlace)} />
                ))}
              </ul>
            </div>
          ))
        )}
      </section>
    </div>
  );
}

/** Cidade · UF da empresa. */
const placeText = (c: PortalCompanyCard) => [c.city, c.state].filter(Boolean).join(" · ");

/** A cidade mais comum entre as empresas: ela não se repete em todos os cartões. */
function mostCommonPlace(companies: PortalCompanyCard[]): string {
  const count = new Map<string, number>();
  for (const c of companies) {
    const place = placeText(c);
    if (place) count.set(place, (count.get(place) ?? 0) + 1);
  }
  return [...count.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
}

/** A cidade só aparece no cartão quando é diferente da maioria. */
function placeOf(c: PortalCompanyCard, common: string): string {
  const place = placeText(c);
  return place && place !== common ? place : "";
}

function CompanyCard({ company: c, place, featured = false }: { company: PortalCompanyCard; place: string; featured?: boolean }) {
  const [logoFailed, setLogoFailed] = useState(false);
  const logo = c.logoUrl && !logoFailed ? c.logoUrl : null;
  const facts = [place, c.people > 0 ? plural(c.people, "pessoa", "pessoas") : null].filter(Boolean).join(" · ");
  const Tag = featured ? "div" : "li";
  return (
    <Tag
      className="flex flex-col overflow-clip rounded-[14px] border border-border bg-white"
      style={featured && c.color ? { boxShadow: `0 0 0 2px var(--bg), 0 0 0 4px ${c.color}` } : undefined}
    >
      <span
        aria-hidden="true"
        className="h-1.5 shrink-0 bg-border-strong"
        style={c.color ? { background: brandStripe(c.color, c.accent) } : undefined}
      />
      {/* Cartão sempre claro: os logos são feitos para fundo branco (como no organograma). */}
      <div
        data-theme="light"
        className={`flex flex-1 flex-col gap-3 px-4 py-4 ${featured ? "lg:flex-row lg:items-center lg:gap-6 lg:px-6 lg:py-5" : ""}`}
      >
        <div className={`flex items-start justify-between gap-3 ${featured ? "lg:w-56 lg:shrink-0" : ""}`}>
          {logo ? (
            <span className={`flex min-w-0 flex-1 items-center ${featured ? "h-14" : "h-11"}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={logo}
                alt={`Logo ${c.name}`}
                onError={() => setLogoFailed(true)}
                className="h-full w-auto max-w-full object-contain object-left"
              />
            </span>
          ) : (
            <span className="font-display text-lg font-semibold uppercase tracking-[0.04em] text-ink">{c.name}</span>
          )}
          {featured && (
            <span className="shrink-0 rounded-full bg-ink px-2.5 py-0.5 text-[11px] font-bold text-white lg:hidden">Sua empresa</span>
          )}
        </div>
        <div className="mt-auto flex min-w-0 flex-1 flex-col gap-1">
          {logo && <span className="text-xs font-bold uppercase tracking-[0.04em] text-ink">{c.name}</span>}
          {c.about && <p className={`leading-snug text-ink ${featured ? "text-[15px]" : "text-sm"}`}>{c.about}</p>}
          {featured && <span className="text-[11px] text-muted">{c.legalName}</span>}
          {facts && <span className="text-xs text-muted">{facts}</span>}
          {c.site && <DiscoverLink href={c.site} name={c.name} className="mt-1.5" />}
        </div>
        {featured && (
          <span className="hidden shrink-0 self-start rounded-full bg-ink px-2.5 py-0.5 text-[11px] font-bold text-white lg:inline">
            Sua empresa
          </span>
        )}
      </div>
    </Tag>
  );
}

/** "Descubra mais": abre o site oficial da empresa numa aba nova (só https). */
function DiscoverLink({ href, name, className = "" }: { href: string; name: string; className?: string }) {
  if (!href.startsWith("https://")) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Descubra mais sobre ${name} (abre o site em outra aba)`}
      className={`inline-flex items-center gap-1.5 self-start text-[13px] font-semibold text-ink underline-offset-4 hover:underline ${className}`}
    >
      Descubra mais
      <IconArrowUpRight className="h-3.5 w-3.5" />
    </a>
  );
}
