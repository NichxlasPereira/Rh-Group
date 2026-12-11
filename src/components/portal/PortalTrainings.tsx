"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { IconArrowDownTray, IconCalendar, IconCheckCircle, IconParty, IconRibbon, IconSchool, IconTrendUp } from "../icons";
import { formatDateBR } from "@/lib/format";
import {
  TRAINING_STATUS_LABEL,
  Training,
  TrainingRanking,
  TrainingRankingEntry,
  TrainingStatus,
  TrainingsResponse,
} from "@/lib/trainings";

const STATUS_STYLE: Record<TrainingStatus, string> = {
  pendente: "bg-warn-soft text-warn",
  andamento: "bg-accent-soft text-accent-strong",
  concluido: "bg-ok-soft text-ok",
};

/** Só links http(s): os endereços vêm do sistema de treinamentos. */
function safeUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:"
      ? u.toString()
      : null;
  } catch {
    return null;
  }
}

/** Meus treinamentos: o que falta fazer, o andamento e os certificados para baixar. */
export function PortalTrainings() {
  const [data, setData] = useState<TrainingsResponse | null>(null);
  const [error, setError] = useState("");
  const router = useRouter();

  useEffect(() => {
    let alive = true;
    fetch("/api/portal/treinamentos", { cache: "no-store" })
      .then(async (res) => {
        if (res.status === 401) return router.replace("/portal/entrar");
        const body = await res.json().catch(() => ({}));
        if (!alive) return;
        if (!res.ok)
          setError(
            body.error || "Não foi possível carregar seus treinamentos.",
          );
        else setData(body);
      })
      .catch(() => alive && setError("Sem conexão. Recarregue a página."));
    return () => {
      alive = false;
    };
  }, [router]);

  if (error) {
    return (
      <p className="rounded-[12px] border border-border bg-surface px-4 py-3 text-sm text-muted">
        {error}
      </p>
    );
  }
  if (!data) {
    return (
      <div className="flex flex-col gap-2">
        <span className="rh-skeleton h-20 rounded-[12px]" />
        <span className="rh-skeleton h-20 rounded-[12px]" />
      </div>
    );
  }
  const pending = data.trainings.filter((t) => t.status !== "concluido");
  const done = data.trainings.filter((t) => t.status === "concluido");
  return (
    <div className="flex flex-col gap-6">
      <TrainingDashboard data={data} />
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start">
        {!data.connected || data.trainings.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-[16px] border border-dashed border-border-strong px-6 py-10 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-[12px] bg-surface-2 text-ink">
              <IconSchool className="h-6 w-6" />
            </span>
            <p className="text-[15px] font-bold text-ink">
              {data.connected ? "Nenhum treinamento para você ainda" : "Em breve, seus treinamentos aqui"}
            </p>
            <p className="max-w-md text-sm leading-relaxed text-muted">
              {data.connected
                ? "Quando o RH indicar um treinamento, ele aparece aqui com o prazo e o link para fazer."
                : "Aqui você vai ver os treinamentos indicados para você, acompanhar o andamento e baixar os certificados dos que concluir."}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-8">
            <TrainingList title="Para fazer" empty="Nada pendente. Bom trabalho!" items={pending} />
            <TrainingList
              title="Concluídos"
              empty="Os treinamentos concluídos e os certificados aparecem aqui."
              items={done}
            />
          </div>
        )}
        <RankingCard ranking={data.ranking} />
      </div>
    </div>
  );
}

const hoursLabel = (h: number) => `${h.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} h`;
const tileClass = "flex flex-col gap-2 rounded-[14px] border border-border bg-surface p-4";

/** Dias de hoje até a data (AAAA-MM-DD), pelo calendário local. */
function daysUntil(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  const now = new Date();
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86_400_000);
}

function dueLabel(date: string): { text: string; late: boolean } {
  const days = daysUntil(date);
  if (days < 0) return { text: `atrasado há ${-days} ${days === -1 ? "dia" : "dias"}`, late: true };
  if (days === 0) return { text: "vence hoje", late: true };
  if (days === 1) return { text: "vence amanhã", late: false };
  return { text: `em ${days} dias`, late: false };
}

/** Anel da meta anual de horas. */
function GoalRing({ hours, goal, off }: { hours: number; goal: number; off: boolean }) {
  const r = 52;
  const length = 2 * Math.PI * r;
  const ratio = off || goal <= 0 ? 0 : Math.min(1, hours / goal);
  const reached = !off && goal > 0 && hours >= goal;
  return (
    <svg
      viewBox="0 0 128 128"
      className="h-[132px] w-[132px] shrink-0"
      role="img"
      aria-label={off ? "Meta anual de horas: em breve" : `${hoursLabel(hours)} de ${hoursLabel(goal)} da meta anual`}
    >
      <circle cx="64" cy="64" r={r} fill="none" strokeWidth="11" className="stroke-surface-2" />
      {ratio > 0 && (
        <circle
          cx="64"
          cy="64"
          r={r}
          fill="none"
          strokeWidth="11"
          strokeLinecap="round"
          strokeDasharray={`${length * ratio} ${length}`}
          transform="rotate(-90 64 64)"
          className={reached ? "stroke-ok" : "stroke-accent"}
        />
      )}
      <text x="64" y="64" textAnchor="middle" className="fill-ink font-display text-[24px] font-bold tabular-nums">
        {off ? "—" : hoursLabel(hours)}
      </text>
      <text x="64" y="84" textAnchor="middle" className="fill-muted text-[10.5px]">
        {reached ? "meta batida!" : `meta ${hoursLabel(goal)} no ano`}
      </text>
    </svg>
  );
}

/** Painel (modelo "meta e progresso"): anel da meta do ano, números e o próximo prazo. */
function TrainingDashboard({ data }: { data: TrainingsResponse }) {
  const s = data.stats;
  const off = !data.connected;
  const tiles = [
    { label: "Certificados", icon: IconRibbon, value: s.certificates, detail: s.certificates === 1 ? "obtido" : "obtidos" },
    { label: "Concluídos", icon: IconCheckCircle, value: s.completed, detail: `${hoursLabel(s.hoursCompleted)} no total` },
    {
      label: "Em andamento",
      icon: IconTrendUp,
      value: s.inProgress,
      detail: s.notStarted ? `${s.notStarted} não ${s.notStarted === 1 ? "iniciado" : "iniciados"}` : "nenhum parado",
    },
  ];
  const due = s.nextDue ? dueLabel(s.nextDue.dueDate) : null;
  return (
    <section aria-label="Meus números" className="flex flex-col gap-3 sm:grid sm:grid-cols-[auto_minmax(0,1fr)]">
      <div className={`${tileClass} items-center justify-center`}>
        <GoalRing hours={s.hoursThisYear} goal={s.goalHours} off={off} />
      </div>
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {tiles.map((t) => (
            <div key={t.label} className="flex flex-col gap-2 rounded-[14px] border border-border bg-surface px-2.5 py-3 sm:p-4">
              <span className="flex items-start justify-between gap-2 text-[11.5px] font-semibold leading-tight text-muted sm:text-[12.5px]">
                {t.label}
                <t.icon className="hidden h-4 w-4 shrink-0 sm:block" />
              </span>
              <span className="mt-auto font-display text-[24px] font-bold leading-none tabular-nums text-ink sm:text-[28px]">
                {off ? "—" : t.value}
              </span>
              {/* No celular os quadros são estreitos: o detalhe fica só na tela maior. */}
              <span className="hidden truncate text-xs text-muted sm:block">{off ? "em breve" : t.detail}</span>
            </div>
          ))}
        </div>
        <div className={`${tileClass} !flex-row items-center justify-between gap-3 !py-3`}>
          <span className="flex min-w-0 items-center gap-2 text-[13px] text-ink">
            <IconCalendar className="h-4 w-4 shrink-0 text-muted" />
            <span className="truncate">
              {off ? (
                "Próximo prazo: em breve"
              ) : s.nextDue ? (
                <>
                  Próximo prazo: <span className="font-bold">{s.nextDue.title}</span>
                </>
              ) : (
                "Nenhum prazo pela frente"
              )}
            </span>
          </span>
          {due && !off && (
            <span className={`shrink-0 text-xs font-semibold ${due.late ? "text-critical" : "text-muted"}`}>{due.text}</span>
          )}
        </div>
      </div>
    </section>
  );
}

const MEDAL = ["bg-[#d4a017] text-white", "bg-[#9aa3ad] text-white", "bg-[#b06a3b] text-white"];

/** Ranking de quem mais concluiu horas de treinamento. */
function RankingCard({ ranking }: { ranking: TrainingRanking | null }) {
  const best = ranking?.top[0]?.hours ?? 0;
  return (
    <section aria-label="Ranking de treinamentos" className="flex flex-col gap-3 rounded-[14px] border border-border bg-surface p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 className="font-display text-[15px] font-semibold uppercase tracking-[0.08em] text-ink">Ranking</h2>
          <p className="text-xs text-muted">Quem mais concluiu horas de treinamento</p>
        </div>
        <IconParty className="h-5 w-5 shrink-0 text-muted" />
      </div>
      {!ranking ? (
        <p className="rounded-[12px] border border-dashed border-border-strong px-4 py-6 text-center text-sm text-muted">
          O ranking aparece aqui quando o sistema de treinamentos estiver ligado.
        </p>
      ) : ranking.top.length === 0 ? (
        <p className="rounded-[12px] border border-dashed border-border-strong px-4 py-6 text-center text-sm text-muted">
          Ninguém concluiu um treinamento ainda. Que tal ser a primeira pessoa do ranking?
        </p>
      ) : (
        <>
          <ol className="flex flex-col gap-1">
            {ranking.top.map((e) => (
              <RankingRow key={`${e.position}-${e.name}`} entry={e} best={best} />
            ))}
          </ol>
          {ranking.mine ? (
            <>
              <span aria-hidden="true" className="text-center text-xs text-muted">· · ·</span>
              <ol>
                <RankingRow entry={ranking.mine} best={best} />
              </ol>
            </>
          ) : (
            !ranking.top.some((e) => e.me) && (
              <p className="text-xs text-muted">Conclua um treinamento para entrar no ranking.</p>
            )
          )}
          <p className="text-[11px] text-muted">
            {ranking.participants} {ranking.participants === 1 ? "pessoa já concluiu" : "pessoas já concluíram"} algum treinamento.
            Empate: mais treinamentos concluídos, depois mais certificados.
          </p>
        </>
      )}
    </section>
  );
}

function RankingRow({ entry: e, best }: { entry: TrainingRankingEntry; best: number }) {
  const width = best > 0 ? Math.max(4, Math.round((e.hours / best) * 100)) : 0;
  return (
    <li
      aria-current={e.me ? "true" : undefined}
      className={`flex items-center gap-3 rounded-[10px] px-2 py-2 ${e.me ? "bg-accent-soft" : ""}`}
    >
      <span
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
          MEDAL[e.position - 1] ?? "bg-surface-2 text-ink"
        }`}
      >
        {e.position}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate text-[13.5px] font-bold text-ink">
            {e.name}
            {e.me && <span className="ml-1.5 text-[11px] font-bold text-accent-strong">você</span>}
          </span>
          <span className="shrink-0 font-mono text-xs tabular-nums text-ink">{hoursLabel(e.hours)}</span>
        </span>
        <span className="h-1 overflow-hidden rounded-full bg-surface-2">
          <span className="block h-full rounded-full bg-accent" style={{ width: `${width}%` }} />
        </span>
        <span className="truncate text-[11px] text-muted">
          {[
            e.company,
            `${e.completed} ${e.completed === 1 ? "concluído" : "concluídos"}`,
            e.certificates ? `${e.certificates} ${e.certificates === 1 ? "certificado" : "certificados"}` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </span>
    </li>
  );
}

function TrainingList({
  title,
  empty,
  items,
}: {
  title: string;
  empty: string;
  items: Training[];
}) {
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <h2 className="flex items-baseline justify-between font-display text-[15px] font-semibold uppercase tracking-[0.08em] text-ink">
        {title}
        <span className="font-sans text-xs font-semibold normal-case tracking-normal text-muted">
          {items.length}
        </span>
      </h2>
      {items.length === 0 ? (
        <p className="rounded-[12px] border border-dashed border-border-strong px-4 py-5 text-center text-sm text-muted">
          {empty}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((t) => {
            const certificate = safeUrl(t.certificateUrl);
            const access = safeUrl(t.accessUrl);
            return (
              <li
                key={t.id}
                className="flex flex-col gap-2 rounded-[12px] border border-border bg-surface px-4 py-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="flex min-w-0 flex-col leading-tight">
                    <span className="text-[14px] font-bold text-ink [overflow-wrap:anywhere]">
                      {t.title}
                    </span>
                    <span className="text-xs text-muted">
                      {[
                        t.provider,
                        t.hours ? `${t.hours.toLocaleString("pt-BR")} h` : null,
                        t.status === "concluido" && t.completedAt
                          ? `concluído em ${formatDateBR(t.completedAt)}`
                          : t.dueDate
                            ? `prazo ${formatDateBR(t.dueDate)}`
                            : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${STATUS_STYLE[t.status]}`}
                  >
                    {TRAINING_STATUS_LABEL[t.status]}
                  </span>
                </div>
                {t.status === "andamento" && t.progress !== null && (
                  <div className="flex items-center gap-2">
                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                      <span
                        className="block h-full rounded-full bg-accent"
                        style={{
                          width: `${Math.max(0, Math.min(100, t.progress))}%`,
                        }}
                      />
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-muted">
                      {Math.round(t.progress)}%
                    </span>
                  </div>
                )}
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  {certificate && (
                    <a
                      href={certificate}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1 text-xs font-semibold text-accent-strong hover:underline"
                    >
                      <IconArrowDownTray className="h-3.5 w-3.5" />
                      Baixar certificado
                    </a>
                  )}
                  {access && t.status !== "concluido" && (
                    <a
                      href={access}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-semibold text-accent-strong hover:underline"
                    >
                      {t.status === "andamento" ? "Continuar" : "Começar"} →
                    </a>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
