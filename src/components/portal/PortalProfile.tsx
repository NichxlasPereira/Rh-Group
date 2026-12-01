"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BrandDot } from "../brand";
import { ProfileBand } from "../attendance/ProfileBand";
import { IconFile } from "../icons";
import { DocumentStatusBadge } from "../admission/DocumentStatusBadge";
import {
  Card,
  CollapsibleCard,
  Legend,
  MONTHS,
  Row,
  Timeline,
  ageFrom,
  initials,
  tenure,
  workdaysBetween,
} from "../attendance/EmployeeProfile";
import { formatDateBR } from "@/lib/format";
import { formatDuration, minutesBetween, occurrenceDays } from "@/lib/attendance";
import { PortalProfileData } from "@/lib/portalProfile";
import { isPJ, workerLabel } from "@/lib/contracts";

type ProfileTab = "resumo" | "documentos" | "ocorrencias" | "historico";

const TYPE_LABEL: Record<PortalProfileData["occurrences"][number]["type"], string> = {
  falta: "Falta",
  atestado: "Atestado",
  folga: "Folga",
  horas: "Comprovante de horas",
};
const TYPE_TONE: Record<PortalProfileData["occurrences"][number]["type"], string> = {
  falta: "bg-critical-soft text-critical",
  atestado: "bg-warn-soft text-warn",
  folga: "bg-ok-soft text-ok",
  horas: "bg-surface-2 text-ink",
};

const RECORD_OPEN_KEY = "portal-ficha-aberta";

/**
 * Perfil do colaborador no portal: o mesmo desenho da ficha do RH, só para leitura.
 * Sem editar, desligar ou registrar; dados pessoais mascarados; correções pelo RH.
 */
export function PortalProfile() {
  const [data, setData] = useState<PortalProfileData | null>(null);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<ProfileTab>("resumo");
  const [recordOpen, setRecordOpen] = useState(() => {
    try {
      return localStorage.getItem(RECORD_OPEN_KEY) === "1";
    } catch {
      return false;
    }
  });
  const router = useRouter();

  useEffect(() => {
    let alive = true;
    fetch("/api/portal/perfil", { cache: "no-store" })
      .then(async (res) => {
        if (res.status === 401) return router.replace("/portal/entrar");
        if (!res.ok) throw new Error();
        const body = (await res.json()) as PortalProfileData;
        if (alive) setData(body);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [router]);

  function toggleRecord() {
    setRecordOpen((open) => {
      try {
        localStorage.setItem(RECORD_OPEN_KEY, open ? "0" : "1");
      } catch {
        // Sem armazenamento: só não lembra a escolha.
      }
      return !open;
    });
  }

  if (failed) {
    return (
      <p className="mx-4 my-5 rounded-[12px] border border-border bg-surface px-4 py-3 text-sm text-muted lg:m-0">
        Não foi possível abrir o seu perfil. Recarregue a página.
      </p>
    );
  }

  if (!data) {
    return (
      <div role="status" aria-label="Carregando o perfil" className="flex flex-col gap-4 px-4 py-5 lg:p-0">
        <div className="flex items-center gap-5 rounded-[18px] neon-cinza border bg-surface px-5 py-6 sm:px-7">
          <span className="rh-skeleton h-[88px] w-[88px] shrink-0 rounded-[20px] sm:h-[104px] sm:w-[104px]" />
          <span className="flex flex-1 flex-col gap-3">
            <span className="rh-skeleton h-6 w-1/2 rounded-full" />
            <span className="rh-skeleton h-3.5 w-1/3 rounded-full" />
          </span>
        </div>
        <span className="rh-skeleton h-48 rounded-[14px]" />
      </div>
    );
  }

  const { employee, record, occurrences, documents, admission, companyName } = data;
  // Prestador PJ: sem controle de presença nem saldo de folgas (contrato de prestação de serviços).
  const pj = isPJ(employee.contractType);
  const year = new Date().getFullYear();
  const yearOccurrences = occurrences.filter((o) => o.date.startsWith(String(year)));
  const months = MONTHS.map((label, i) => {
    const inMonth = yearOccurrences.filter((o) => Number(o.date.slice(5, 7)) === i + 1);
    return {
      label,
      faltas: inMonth.filter((o) => o.type === "falta").length,
      atestados: inMonth.filter((o) => o.type === "atestado").length,
      folgas: inMonth.filter((o) => o.type === "folga").length,
    };
  });
  const peak = Math.max(1, ...months.map((m) => m.faltas + m.atestados + m.folgas));
  const totals = {
    faltas: yearOccurrences.filter((o) => o.type === "falta").length,
    atestados: yearOccurrences.filter((o) => o.type === "atestado").length,
    diasAtestado: yearOccurrences.filter((o) => o.type === "atestado").reduce((n, o) => n + occurrenceDays(o), 0),
    folgas: yearOccurrences.filter((o) => o.type === "folga").length,
  };
  const yearStart = new Date(Date.UTC(year, 0, 1));
  const entry = employee.startDate ? new Date(employee.startDate) : null;
  const workdays = workdaysBetween(entry && entry > yearStart ? entry : yearStart, new Date());
  const absent = yearOccurrences
    .filter((o) => o.type === "falta" || o.type === "atestado")
    .reduce((n, o) => n + (o.type === "falta" ? 1 : occurrenceDays(o)), 0);
  const rate = workdays ? (absent / workdays) * 100 : 0;

  const folgaUsed = occurrences.filter((o) => o.type === "folga").reduce((n, o) => n + occurrenceDays(o), 0);
  const folgaRemaining = employee.folgaAllowance - folgaUsed;
  const ringLength = 2 * Math.PI * 40;
  const ringPct = employee.folgaAllowance ? Math.max(0, Math.min(1, folgaRemaining / employee.folgaAllowance)) : 0;

  const birth = record.find((r) => r.key === "birthDate")?.value ?? null;
  const age = birth ? ageFrom(birth) : null;
  const filled = record.filter((r) => r.value);
  const contractDaysLeft = employee.contractEnd
    ? Math.ceil((new Date(employee.contractEnd).getTime() - Date.now()) / 86_400_000)
    : null;
  const admissionDocs = admission?.documents ?? [];

  const events: { when: string; title: string; detail: string }[] = [
    ...occurrences.map((o) => ({
      when: o.date,
      title:
        o.type === "folga"
          ? "Folga"
          : o.type === "atestado"
            ? "Atestado registrado"
            : o.type === "horas"
              ? "Comprovante de horas"
              : "Falta registrada",
      detail: occurrenceDetail(o),
    })),
    ...documents.map((d) => ({ when: d.createdAt, title: `${d.name} guardado na sua ficha`, detail: "" })),
    ...(admission
      ? [
          { when: admission.createdAt, title: "Onboarding iniciado", detail: "Link enviado pelo RH" },
          ...(admission.submittedAt
            ? [{ when: admission.submittedAt, title: "Dados enviados", detail: "Por você, no onboarding digital" }]
            : []),
          ...admission.documents
            .filter((d) => d.status === "aprovado" && d.reviewedAt)
            .map((d) => ({ when: d.reviewedAt!, title: `${d.name} aprovado`, detail: "" })),
        ]
      : []),
    {
      when: employee.createdAt,
      title: admission?.status === "concluida" ? "Admissão concluída" : "Cadastro no RH",
      detail: admission?.status === "concluida" ? "Onboarding digital concluído" : "",
    },
  ].sort((a, b) => b.when.localeCompare(a.when));

  const tabs: { key: ProfileTab; label: string; count?: number }[] = [
    { key: "resumo", label: "Resumo" },
    { key: "documentos", label: "Documentos", count: admissionDocs.length + documents.length },
    ...(!pj || occurrences.length > 0 ? [{ key: "ocorrencias" as const, label: "Ocorrências", count: occurrences.length }] : []),
    { key: "historico", label: "Histórico" },
  ];

  const where = [employee.department, employee.areaName && `${employee.areaName}${employee.areaLead ? " (responsável)" : ""}`]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="flex flex-col gap-5 px-4 py-5 lg:p-0">
      {/* Cabeçalho: o mesmo da ficha do RH (arte da empresa), sem botões de ação. */}
      <ProfileBand
        brand={data.brand}
        photo={
          <div className="relative shrink-0">
            {data.hasPhoto ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src="/api/portal/perfil/foto"
                alt="Sua foto para crachá"
                className="h-[108px] w-[108px] rounded-full border-[3px] border-white/85 object-cover sm:h-[148px] sm:w-[148px]"
              />
            ) : (
              <div
                role="img"
                aria-label="Sem foto: suas iniciais"
                className="flex h-[96px] w-[96px] items-center justify-center rounded-full border-[3px] border-white/85 bg-gradient-to-b from-[#8a8c90] to-[#3a3b3f] font-display text-[34px] font-semibold text-white sm:h-[148px] sm:w-[148px] sm:text-[52px]"
              >
                {initials(employee.name)}
              </div>
            )}
            <span aria-hidden="true" className="absolute bottom-1 right-1 h-[28px] w-[28px] rounded-full border-[3px] border-[#4b4d51] bg-ok" />
          </div>
        }
        eyebrow={
          <span className="font-display text-[11px] font-medium uppercase tracking-[0.2em] text-white/80 sm:text-[11.5px]">
            {workerLabel(employee.contractType)}
            {where ? ` · ${where}` : ""}
          </span>
        }
        title={
          <h1 className="-ml-[0.06em] font-display text-[26px] font-semibold uppercase leading-none tracking-[0.02em] text-white sm:text-[36px]">
            {employee.name}
            <BrandDot className="ml-1 h-2.5 w-2.5 align-baseline" />
          </h1>
        }
        chips={
          <div className="flex flex-wrap gap-1.5">
            <span className="rounded-full bg-ok/20 px-2.5 py-0.5 text-xs font-bold text-[#9ff0c9]">Ativo</span>
            {(employee.contractType || companyName) && (
              <span className="rounded-full border border-white/25 bg-white/10 px-2.5 py-0.5 text-xs font-semibold text-white">
                {[employee.contractType, companyName].filter(Boolean).join(" · ")}
              </span>
            )}
            {employee.startDate && (
              <span className="rounded-full border border-white/25 bg-white/10 px-2.5 py-0.5 text-xs font-semibold text-white">
                Entrada {formatDateBR(employee.startDate)}
              </span>
            )}
          </div>
        }
        subtitle={
          <span className="text-[13px] text-white/90">
            {employee.role || "Cargo não informado"}
            {employee.startDate && (
              <>
                {" · na empresa há "}
                <strong className="text-white">{tenure(employee.startDate)}</strong>
              </>
            )}
          </span>
        }
      />

      <nav aria-label="Seções do perfil" className="flex gap-6 overflow-x-auto border-b border-border [scrollbar-width:none]">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            aria-current={tab === t.key ? "page" : undefined}
            className={`-mb-px shrink-0 border-b-2 pb-3 text-sm transition ${
              tab === t.key ? "border-ink font-bold text-ink" : "border-transparent font-semibold text-muted hover:text-ink"
            }`}
          >
            {t.label}
            {t.count !== undefined && <span className="ml-1.5 font-medium text-muted">{t.count}</span>}
          </button>
        ))}
      </nav>

      {tab === "resumo" && (
        <div className="flex flex-wrap items-start gap-4">
          <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-4">
            <CollapsibleCard
              title="Ficha cadastral"
              open={recordOpen}
              onToggle={toggleRecord}
              summary={filled.length ? `${filled.length} ${filled.length === 1 ? "campo preenchido" : "campos preenchidos"}` : "Ficha vazia"}
            >
              {filled.length > 0 ? (
                <dl className="grid grid-cols-1 gap-x-6 gap-y-3.5 sm:grid-cols-2">
                  {filled.map((r) => (
                    <div key={r.key} className="flex min-w-0 flex-col gap-0.5">
                      <dt className="text-[11.5px] font-semibold text-muted">{r.label}</dt>
                      <dd className="whitespace-pre-line break-words text-sm text-ink">
                        {r.type === "date" && r.value ? formatDateBR(r.value) : r.value}
                        {r.key === "birthDate" && age !== null ? ` · ${age} anos` : ""}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="text-sm text-muted">Sua ficha ainda está vazia.</p>
              )}
              <p className="text-xs text-muted">
                Por segurança, CPF, RG, telefone, endereço e dados bancários aparecem mascarados. Algum dado errado? Fale com o RH
                para corrigir.
              </p>
            </CollapsibleCard>

            {!pj && (
            <Card title={`Minhas ocorrências em ${year}`}>
              <div className="-mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                <Legend color="bg-critical" label={`Faltas ${totals.faltas}`} />
                <Legend color="bg-warn" label={`Atestados ${totals.atestados}${totals.diasAtestado ? ` (${totals.diasAtestado} dias)` : ""}`} />
                <Legend color="bg-ok" label={`Folgas ${totals.folgas}`} />
              </div>
              <div className="grid h-[120px] grid-cols-12 items-end gap-1.5 border-b border-border pb-1 sm:gap-2">
                {months.map((m) => (
                  <div
                    key={m.label}
                    className="flex h-full flex-col-reverse gap-[2px]"
                    title={`${m.label}: ${m.faltas} falta(s), ${m.atestados} atestado(s), ${m.folgas} folga(s)`}
                  >
                    <span className="block rounded-[2px] bg-critical" style={{ height: `${(m.faltas / peak) * 100}%` }} />
                    <span className="block rounded-[2px] bg-warn" style={{ height: `${(m.atestados / peak) * 100}%` }} />
                    <span className="block rounded-[2px] bg-ok" style={{ height: `${(m.folgas / peak) * 100}%` }} />
                  </div>
                ))}
              </div>
              <div className="-mt-2 grid grid-cols-12 gap-1.5 sm:gap-2">
                {months.map((m) => (
                  <span key={m.label} className="text-center font-mono text-[10px] text-muted sm:text-[11px]">
                    {m.label}
                  </span>
                ))}
              </div>
              <p className="text-[12.5px] text-muted">
                Ausências no ano: <strong className="text-ink">{rate.toFixed(1).replace(".", ",")}%</strong> dos dias úteis
              </p>
            </Card>
            )}

            <Card title="Linha do tempo">
              <Timeline events={events.slice(0, 6)} />
              {events.length > 6 && (
                <button
                  type="button"
                  onClick={() => setTab("historico")}
                  className="self-start text-[12.5px] font-semibold text-muted underline-offset-2 hover:text-ink hover:underline"
                >
                  Ver histórico completo
                </button>
              )}
            </Card>
          </div>

          <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-4">
            {!pj && (
            <section aria-label="Saldo de folgas" className="flex items-center gap-4 rounded-[16px] neon-cinza border bg-surface p-5">
              <svg width="92" height="92" viewBox="0 0 100 100" role="img" aria-label={`${folgaRemaining} de ${employee.folgaAllowance} dias de folga disponíveis`}>
                <circle cx="50" cy="50" r="40" fill="none" stroke="var(--surface-2)" strokeWidth="10" />
                <circle
                  cx="50"
                  cy="50"
                  r="40"
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={`${ringLength * ringPct} ${ringLength}`}
                  transform="rotate(-90 50 50)"
                />
                <text x="50" y="57" textAnchor="middle" fill="var(--ink)" fontFamily="var(--font-barlow)" fontSize="24" fontWeight="600">
                  {folgaRemaining}/{employee.folgaAllowance}
                </text>
              </svg>
              <div className="flex flex-col gap-1">
                <h2 className="font-display text-[17px] font-semibold uppercase tracking-[0.06em] text-ink">Saldo de folgas</h2>
                <span className="text-sm text-ink">
                  <strong>{folgaRemaining} dia(s)</strong> disponível(is)
                </span>
                <span className="text-xs text-muted">
                  {totals.folgas} folga(s) em {year}
                </span>
              </div>
            </section>
            )}

            <Card
              title="Contrato"
              badge={
                contractDaysLeft === null ? null : contractDaysLeft < 0 ? (
                  <span className="rounded-full bg-critical-soft px-2.5 py-0.5 text-[11.5px] font-bold text-critical">Vencido</span>
                ) : contractDaysLeft <= 30 ? (
                  <span className="rounded-full bg-warn-soft px-2.5 py-0.5 text-[11.5px] font-bold text-warn">
                    Renova em {contractDaysLeft} dia(s)
                  </span>
                ) : null
              }
            >
              <dl className="flex flex-col gap-2.5">
                <Row label="Tipo" value={employee.contractType === "PJ" ? "Prestação de serviços (PJ)" : employee.contractType || "Não informado"} />
                <Row label="Contratante" value={companyName ?? "—"} />
                <Row label="Entrada" value={employee.startDate ? formatDateBR(employee.startDate) : "Não informada"} />
                <Row label="Vigência até" value={employee.contractEnd ? formatDateBR(employee.contractEnd) : "Sem data"} />
                {employee.managerName && <Row label={pj ? "Contato da área" : "Responde a"} value={employee.managerName} />}
              </dl>
            </Card>

            <Card
              title="Documentos"
              action={admissionDocs.length + documents.length > 0 ? { label: "Ver todos", onClick: () => setTab("documentos") } : undefined}
            >
              {admissionDocs.length + documents.length === 0 ? (
                <p className="text-sm text-muted">Nenhum documento na sua ficha ainda.</p>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {[...documents.map((d) => ({ id: d.id, name: d.name, status: null })), ...admissionDocs]
                    .slice(0, 6)
                    .map((d) => (
                      <li key={d.id} className="flex items-center gap-2.5 text-[13px] font-semibold text-ink">
                        <IconFile className="h-4 w-4 shrink-0 text-muted" />
                        <span className="min-w-0 flex-1 truncate">{d.name}</span>
                        {d.status && <DocumentStatusBadge status={d.status} />}
                      </li>
                    ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}

      {tab === "documentos" && (
        <div className="flex flex-col gap-4">
          <Card title="Guardados pelo RH">
            {documents.length === 0 ? (
              <p className="text-sm text-muted">O RH ainda não guardou documentos na sua ficha.</p>
            ) : (
              <ul className="flex flex-col">
                {documents.map((d) => (
                  <li key={d.id} className="flex items-center gap-2.5 border-t border-border py-2.5 first:border-t-0 first:pt-0">
                    <IconFile className="h-4 w-4 shrink-0 text-muted" />
                    <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-ink">{d.name}</span>
                    <span className="shrink-0 text-xs text-muted">{formatDateBR(d.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Do seu onboarding">
            {admissionDocs.length === 0 ? (
              <p className="text-sm text-muted">Você não passou pelo onboarding digital.</p>
            ) : (
              <ul className="flex flex-col">
                {admissionDocs.map((d) => (
                  <li key={d.id} className="flex items-center gap-2.5 border-t border-border py-2.5 first:border-t-0 first:pt-0">
                    <IconFile className="h-4 w-4 shrink-0 text-muted" />
                    <span className="flex min-w-0 flex-1 flex-col leading-snug">
                      <span className="text-[13px] font-semibold text-ink">{d.name}</span>
                      {d.reviewedAt && d.status === "aprovado" && (
                        <span className="text-[11.5px] text-muted">Aprovado em {formatDateBR(d.reviewedAt)}</span>
                      )}
                    </span>
                    <DocumentStatusBadge status={d.status} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <p className="text-xs text-muted">Para receber a cópia de algum documento, peça ao RH.</p>
        </div>
      )}

      {tab === "ocorrencias" && (
        <Card title="Minhas ocorrências">
          {occurrences.length === 0 ? (
            <p className="text-sm text-muted">Nenhuma ocorrência registrada. Tudo certo por aqui.</p>
          ) : (
            <ul className="flex flex-col">
              {occurrences.map((o) => (
                <li key={o.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border py-2.5 first:border-t-0 first:pt-0">
                  <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11.5px] font-bold ${TYPE_TONE[o.type]}`}>{TYPE_LABEL[o.type]}</span>
                  <span className="text-[13.5px] font-semibold text-ink">
                    {formatDateBR(o.date)}
                    {o.endDate.slice(0, 10) !== o.date.slice(0, 10) ? ` a ${formatDateBR(o.endDate)}` : ""}
                  </span>
                  <span className="text-xs text-muted">{occurrenceDetail(o, false)}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-muted">Registradas pelo RH. Se algo não estiver certo, fale com o RH.</p>
        </Card>
      )}

      {tab === "historico" && (
        <Card title="Histórico">
          <Timeline events={events} />
        </Card>
      )}
    </div>
  );
}

function occurrenceDetail(o: PortalProfileData["occurrences"][number], withDates = true): string {
  return [
    withDates ? `${formatDateBR(o.date)}${o.endDate.slice(0, 10) !== o.date.slice(0, 10) ? ` a ${formatDateBR(o.endDate)}` : ""}` : "",
    o.type === "falta"
      ? o.justified
        ? "justificada"
        : "sem justificativa"
      : o.type === "horas" && o.startTime && o.endTime
        ? `${o.startTime}–${o.endTime} (${formatDuration(minutesBetween(o.startTime, o.endTime))})`
        : `${occurrenceDays(o)} dia(s)`,
  ]
    .filter(Boolean)
    .join(" · ");
}
