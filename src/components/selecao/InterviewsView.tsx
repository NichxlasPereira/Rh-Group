"use client";

import { useMemo, useState } from "react";
import toast from "react-hot-toast";
import { Modal } from "../Modal";
import { Button } from "../Button";
import { Select } from "../Select";
import { Field, inputClass } from "../attendance/formControls";
import {
  IconCalendarPlus,
  IconChevronLeft,
  IconChevronRight,
  IconArrowUpRight,
  IconClock,
  IconCopy,
  IconLink,
  IconPlus,
  IconTrash,
  IconUserPlus,
  IconX,
} from "../icons";
import { MONTH_NAMES } from "@/lib/birthdays";
import { addDays, ymd } from "@/lib/calendar";
import { CandidateInfo, JobInfo, STAGE_SHORT, brDate } from "@/lib/selecao";
import {
  ALL_JOBS,
  InterviewsData,
  OldLinkInfo,
  SlotInfo,
  WINDOW_DAYS,
  WeeklyInfo,
  brDay,
  brTime,
  isOnline,
  longDay,
  placeLabel,
  shortWhen,
  weekdayOf,
} from "@/lib/interviews";
import { call, cardClass, errorToast } from "./shared";

const BASE = "/api/frequencia/selecao/entrevistas";
const WEEKDAYS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const MAX_CHIPS = 3;
const MAX_NEXT = 5;
const buttonClass = "!h-10 !rounded-[10px] !px-4 !py-0 text-[13px]";
const linkButtonClass =
  "inline-flex h-10 items-center gap-2 rounded-[10px] border border-border-strong px-4 text-[13px] font-semibold text-ink transition hover:border-ink hover:bg-ink hover:text-bg";
const selectClass = `${inputClass(false)} h-10`;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** Dias da semana na ordem de trabalho: segunda a domingo. */
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const WEEKDAY_NAMES = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const EVERY = ["todo domingo", "toda segunda", "toda terça", "toda quarta", "toda quinta", "toda sexta", "todo sábado"];

/** "Hoje", "Amanhã" ou "qua, 30/12". */
function relativeDay(day: string, today: string): string {
  if (day === today) return "Hoje";
  if (day === addDays(today, 1)) return "Amanhã";
  return `${WEEKDAYS[weekdayOf(day)]}, ${day.slice(8, 10)}/${day.slice(5, 7)}`;
}

interface Props {
  data: InterviewsData;
  jobs: JobInfo[];
  candidates: CandidateInfo[];
  onChange: (data: InterviewsData) => void;
  onOpenCandidate: (id: string) => void;
}

/** Entrevistas: o link permanente, os horários da semana e o calendário com quem já marcou. */
export function InterviewsView({ data, jobs, candidates, onChange, onOpenCandidate }: Props) {
  const [now] = useState(() => new Date().toISOString());
  const today = brDay(now);
  const [month, setMonth] = useState(() => ({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) }));
  const [selected, setSelected] = useState(today);
  const [adding, setAdding] = useState<number[] | null>(null);
  const [editing, setEditing] = useState<WeeklyInfo | null>(null);
  const [booking, setBooking] = useState<SlotInfo | "new" | null>(null);
  const [moving, setMoving] = useState<SlotInfo | null>(null);
  const [canceling, setCanceling] = useState<SlotInfo | null>(null);

  const grid = useMemo(() => {
    const first = ymd(month.y, month.m, 1);
    const last = ymd(month.y, month.m, new Date(Date.UTC(month.y, month.m, 0)).getUTCDate());
    const end = addDays(last, 6 - weekdayOf(last));
    const days: string[] = [];
    for (let d = addDays(first, -weekdayOf(first)); d <= end; d = addDays(d, 1)) days.push(d);
    return { first, last, days };
  }, [month]);

  // Horário livre que já passou não interessa mais a ninguém.
  const byDay = useMemo(() => {
    const map = new Map<string, { booked: SlotInfo[]; free: SlotInfo[] }>();
    for (const s of data.slots) {
      if (!s.booking && s.start < now) continue;
      const day = brDay(s.start);
      const entry = map.get(day) ?? { booked: [], free: [] };
      entry[s.booking ? "booked" : "free"].push(s);
      map.set(day, entry);
    }
    return map;
  }, [data.slots, now]);

  const free = useMemo(() => data.slots.filter((s) => !s.booking && s.start > now), [data.slots, now]);
  // Vaga pausada ou fechada: o candidato não vê os horários dela.
  const offered = free.filter((s) => !s.jobId || jobs.some((j) => j.id === s.jobId && j.status === "aberta")).length;
  const upcoming = useMemo(() => data.slots.filter((s) => s.booking && s.end > now), [data.slots, now]);
  const day = byDay.get(selected) ?? { booked: [], free: [] };
  const daySlots = [...day.booked, ...day.free].sort((a, b) => a.start.localeCompare(b.start));

  function goMonth(delta: number) {
    const d = new Date(Date.UTC(month.y, month.m - 1 + delta, 1));
    setMonth({ y: d.getUTCFullYear(), m: d.getUTCMonth() + 1 });
    setSelected(ymd(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
  }
  function goTo(target: string) {
    setMonth({ y: Number(target.slice(0, 4)), m: Number(target.slice(5, 7)) });
    setSelected(target);
  }

  async function removeFree(slots: SlotInfo[]) {
    const question =
      slots.length === 1
        ? `Tirar o horário de ${shortWhen(slots[0].start)}?${slots[0].weekly ? " Só esta data sai; as outras semanas não mudam." : ""}`
        : `Tirar os ${slots.length} horários livres de ${longDay(selected).toLowerCase()}? As entrevistas marcadas continuam, e as outras semanas não mudam.`;
    if (!window.confirm(question)) return;
    try {
      const res = await call<{ deleted: number; data: InterviewsData }>(`${BASE}/horarios`, "DELETE", { ids: slots.map((s) => s.id) });
      onChange(res.data);
      if (res.deleted < slots.length) toast("Algum horário já tinha sido marcado por um candidato e foi mantido.");
      else toast.success(res.deleted === 1 ? "Horário tirado da agenda." : "Horários tirados da agenda.");
    } catch (err) {
      errorToast(err);
    }
  }

  async function closeLink(l: OldLinkInfo) {
    if (!window.confirm(`Encerrar o link antigo “${l.title}”? Quem abrir não consegue mais agendar. As entrevistas já marcadas continuam.`)) return;
    try {
      onChange(await call<InterviewsData>(`${BASE}/links/${l.id}`, "DELETE"));
      toast.success("Link encerrado.");
    } catch (err) {
      errorToast(err);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <LinkBar token={data.linkToken} free={offered} />

      <WeeklyCard weekly={data.weekly} onAdd={setAdding} onEdit={setEditing} />

      <div className="flex flex-wrap items-center gap-2.5">
        <p className="min-w-0 flex-1 basis-60 text-[13px] text-muted">
          {plural(upcoming.length, "entrevista marcada", "entrevistas marcadas")} · {plural(free.length, "horário livre", "horários livres")} até{" "}
          {brDate(data.until).slice(0, 5)}. Horários de Brasília.
        </p>
        <Button type="button" variant="ghost" onClick={() => setBooking("new")} className={buttonClass}>
          <IconUserPlus className="h-4 w-4" />
          Marcar entrevista
        </Button>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section className={`${cardClass} self-start`}>
          <header className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
            <div className="flex items-center rounded-[10px] border border-border bg-surface-2 p-0.5">
              {([-1, 1] as const).map((delta) => (
                <button
                  key={delta}
                  type="button"
                  aria-label={delta < 0 ? "Mês anterior" : "Próximo mês"}
                  onClick={() => goMonth(delta)}
                  className="flex h-8 w-8 items-center justify-center rounded-[8px] text-muted transition hover:bg-surface hover:text-ink"
                >
                  {delta < 0 ? <IconChevronLeft className="h-4 w-4" /> : <IconChevronRight className="h-4 w-4" />}
                </button>
              ))}
            </div>
            <h2 className="font-display text-[17px] font-semibold capitalize text-ink">
              {MONTH_NAMES[month.m - 1]} {month.y}
            </h2>
            {(selected !== today || !today.startsWith(ymd(month.y, month.m, 1).slice(0, 7))) && (
              <button
                type="button"
                onClick={() => goTo(today)}
                className="h-8 rounded-[8px] px-2.5 text-xs font-semibold text-muted transition hover:bg-surface-2 hover:text-ink"
              >
                Hoje
              </button>
            )}
          </header>
          <div className="grid grid-cols-7 gap-1 p-2 sm:p-3">
            {WEEKDAYS.map((w) => (
              <span key={w} className="pb-1 text-center text-[11px] font-semibold text-muted">
                {w}
              </span>
            ))}
            {grid.days.map((d) => {
              const { booked = [], free: open = [] } = byDay.get(d) ?? {};
              const outside = d < grid.first || d > grid.last;
              const isSelected = d === selected;
              const past = d < today;
              const weekend = weekdayOf(d) % 6 === 0;
              const look = isSelected
                ? "border-ink bg-surface-2"
                : `hover:border-border-strong hover:bg-surface-2 ${past ? "border-border/50" : "border-border"} ${weekend ? "bg-surface-2/60" : ""}`;
              const summary = [
                booked.length ? plural(booked.length, "entrevista", "entrevistas") : null,
                open.length ? plural(open.length, "horário livre", "horários livres") : null,
              ].filter(Boolean);
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => setSelected(d)}
                  aria-label={[longDay(d), ...summary].join(", ")}
                  aria-pressed={isSelected}
                  className={`flex min-h-[64px] min-w-0 flex-col gap-1 rounded-[9px] border p-1.5 text-left transition sm:min-h-[96px] ${look} ${outside ? "opacity-45" : ""}`}
                >
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full text-xs tabular-nums ${
                      d === today ? "bg-ink font-bold text-bg" : past ? "font-medium text-muted/70" : "font-bold text-ink"
                    }`}
                  >
                    {Number(d.slice(8))}
                  </span>
                  <span className="hidden min-w-0 flex-col gap-0.5 sm:flex">
                    {booked.slice(0, MAX_CHIPS).map((s) => (
                      <span
                        key={s.id}
                        className={`truncate rounded-[5px] px-1.5 py-px text-[10.5px] font-semibold ${
                          s.end < now ? "bg-surface-2 text-muted" : "bg-ok-soft text-ok"
                        }`}
                      >
                        <span className="tabular-nums">{brTime(s.start)}</span> {s.booking!.candidateName.split(" ")[0]}
                      </span>
                    ))}
                    {booked.length > MAX_CHIPS && <span className="px-1 text-[10.5px] font-semibold text-muted">+{booked.length - MAX_CHIPS}</span>}
                    {open.length > 0 && (
                      <span className="truncate rounded-[5px] border border-dashed border-border-strong px-1.5 py-px text-[10.5px] font-semibold text-muted">
                        {plural(open.length, "livre", "livres")}
                      </span>
                    )}
                  </span>
                  {/* Celular: ponto cheio = entrevista; vazado = horário livre. */}
                  <span className="flex flex-wrap gap-0.5 sm:hidden">
                    {booked.slice(0, 3).map((s) => (
                      <span key={s.id} className="h-1.5 w-1.5 rounded-full bg-ok" />
                    ))}
                    {open.length > 0 && <span className="h-1.5 w-1.5 rounded-full border border-muted" />}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <div className="flex min-w-0 flex-col gap-4">
          <section className={cardClass}>
            <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
              <h2 className="min-w-0 font-display text-[15px] font-semibold text-ink">{longDay(selected)}</h2>
              {day.free.length > 1 && (
                <button
                  type="button"
                  onClick={() => void removeFree(day.free)}
                  className="shrink-0 text-xs font-semibold text-muted underline-offset-2 hover:text-critical hover:underline"
                >
                  Tirar livres
                </button>
              )}
            </header>
            {daySlots.length === 0 ? (
              <EmptyDay
                text={emptyText(selected, today, data)}
                addLabel={selected < today ? null : `Adicionar horário ${EVERY[weekdayOf(selected)]}`}
                next={upcoming}
                today={today}
                onAdd={() => setAdding([weekdayOf(selected)])}
                onGo={(s) => goTo(brDay(s.start))}
              />
            ) : (
              <ul className="flex max-h-[34rem] flex-col overflow-y-auto">
                {daySlots.map((s) => (
                  <SlotRow
                    key={s.id}
                    s={s}
                    past={s.end < now}
                    onOpen={onOpenCandidate}
                    onBook={() => setBooking(s)}
                    onMove={() => setMoving(s)}
                    onCancel={() => setCanceling(s)}
                    onRemove={() => void removeFree([s])}
                  />
                ))}
              </ul>
            )}
          </section>

          {data.oldLinks.length > 0 && (
            <section className={cardClass}>
              <header className="border-b border-border px-4 py-3">
                <h2 className="font-display text-[15px] font-semibold text-ink">Links antigos</h2>
                <p className="text-xs text-muted">Ainda abrem até vencer. Quem já marcou por eles continua marcado.</p>
              </header>
              <ul className="flex flex-col">
                {data.oldLinks.map((l) => (
                  <li key={l.id} className="flex items-center gap-3 border-t border-border px-4 py-3 first:border-t-0">
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-sm font-semibold text-ink">{l.jobTitle ?? l.title}</span>
                      <span className="text-xs text-muted">vale até {brDate(brDay(l.expiresAt)).slice(0, 5)}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => void closeLink(l)}
                      className="shrink-0 rounded-[8px] px-2 py-1 text-xs font-semibold text-muted transition hover:bg-surface-2 hover:text-critical"
                    >
                      Encerrar
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      {adding && (
        <WeeklyModal
          weekdays={adding}
          jobs={jobs}
          weekly={data.weekly}
          onClose={() => setAdding(null)}
          onSaved={(next) => {
            setAdding(null);
            onChange(next);
          }}
        />
      )}
      {editing && (
        <EditWeeklyModal
          rule={editing}
          jobs={jobs}
          onClose={() => setEditing(null)}
          onSaved={(next) => {
            setEditing(null);
            onChange(next);
          }}
        />
      )}
      {booking && (
        <BookModal
          slot={booking === "new" ? null : booking}
          day={selected < today ? today : selected}
          free={free}
          candidates={candidates}
          meet={lastMeet(data.weekly)}
          busy={new Set(upcoming.map((s) => s.booking!.candidateId))}
          onClose={() => setBooking(null)}
          onSaved={(next) => {
            setBooking(null);
            onChange(next);
          }}
        />
      )}
      {moving && (
        <MoveModal
          slot={moving}
          free={free}
          meet={lastMeet(data.weekly)}
          onClose={() => setMoving(null)}
          onSaved={(next) => {
            const id = moving.booking!.id;
            setMoving(null);
            onChange(next);
            const target = next.slots.find((s) => s.booking?.id === id);
            if (target) goTo(brDay(target.start));
          }}
        />
      )}
      {canceling && (
        <CancelModal
          slot={canceling}
          onClose={() => setCanceling(null)}
          onSaved={(next) => {
            setCanceling(null);
            onChange(next);
          }}
        />
      )}
    </div>
  );
}

/** Por que o dia está vazio. */
function emptyText(day: string, today: string, data: InterviewsData): string {
  if (day < today) return "Nenhuma entrevista foi feita neste dia.";
  const closed = data.closed.find((c) => c.day === day);
  if (closed) return `${closed.title}: sem entrevistas neste dia.`;
  if (day > data.until && data.weekly.some((w) => w.weekday === weekdayOf(day))) {
    return `Os horários deste dia abrem em ${brDate(addDays(day, 1 - WINDOW_DAYS)).slice(0, 5)}.`;
  }
  return "Nada marcado neste dia.";
}

/** Dia sem nada: oferece um horário semanal e mostra as próximas entrevistas. */
function EmptyDay({
  text,
  addLabel,
  next,
  today,
  onAdd,
  onGo,
}: {
  text: string;
  addLabel: string | null;
  next: SlotInfo[];
  today: string;
  onAdd: () => void;
  onGo: (s: SlotInfo) => void;
}) {
  return (
    <>
      <div className="flex flex-col items-center gap-3 px-4 py-6 text-center">
        <p className="text-sm text-muted">{text}</p>
        {addLabel && (
          <Button type="button" variant="ghost" onClick={onAdd} className="!h-9 !rounded-[10px] !px-3.5 !py-0 text-[13px]">
            <IconCalendarPlus className="h-4 w-4" />
            {addLabel}
          </Button>
        )}
      </div>
      {next.length > 0 && (
        <div className="border-t border-border pb-2 pt-3">
          <h3 className="px-4 pb-1 text-xs font-semibold text-muted">Próximas entrevistas</h3>
          <ul className="flex flex-col">
            {next.slice(0, MAX_NEXT).map((s) => (
              <li key={s.id}>
                <button type="button" onClick={() => onGo(s)} className="flex w-full items-center gap-3 px-4 py-2 text-left transition hover:bg-surface-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-ink">{s.booking!.candidateName}</span>
                    <span className="block text-xs text-muted">
                      <span className="font-semibold tabular-nums">
                        {relativeDay(brDay(s.start), today)}, {brTime(s.start)}
                      </span>
                      {s.booking!.jobTitle && ` · ${s.booking!.jobTitle}`}
                    </span>
                  </span>
                  <IconChevronRight className="h-4 w-4 shrink-0 text-muted" />
                </button>
              </li>
            ))}
          </ul>
          {next.length > MAX_NEXT && (
            <p className="px-4 py-1 text-xs text-muted">e mais {plural(next.length - MAX_NEXT, "entrevista", "entrevistas")} no calendário</p>
          )}
        </div>
      )}
    </>
  );
}

function SlotRow({
  s,
  past,
  onOpen,
  onBook,
  onMove,
  onCancel,
  onRemove,
}: {
  s: SlotInfo;
  past: boolean;
  onOpen: (candidateId: string) => void;
  onBook: () => void;
  onMove: () => void;
  onCancel: () => void;
  onRemove: () => void;
}) {
  const b = s.booking;
  const link = "text-xs font-semibold text-muted underline-offset-2 hover:text-ink hover:underline";
  const details = [b ? b.jobTitle : (s.jobTitle ?? ALL_JOBS), placeLabel(s.location), s.interviewer ? `com ${s.interviewer}` : null].filter(Boolean).join(" · ");
  return (
    <li className="flex gap-3 border-t border-border px-4 py-3 first:border-t-0">
      <span className={`w-11 shrink-0 font-mono text-[13px] font-bold tabular-nums ${b ? "text-ink" : "text-muted"}`}>{brTime(s.start)}</span>
      {b ? (
        <span className={`flex min-w-0 flex-1 flex-col gap-0.5 ${past ? "opacity-70" : ""}`}>
          <button type="button" onClick={() => onOpen(b.candidateId)} title="Abrir o cartão" className="truncate text-left text-sm font-semibold text-ink hover:underline">
            {b.candidateName}
          </button>
          <span className="text-xs text-muted">{[STAGE_SHORT[b.stage], details].filter(Boolean).join(" · ")}</span>
          {b.contact && <span className="break-words text-xs text-muted">{b.contact}</span>}
          {s.location &&
            (isOnline(s.location) ? (
              <a href={s.location} target="_blank" rel="noopener noreferrer" className="break-all text-xs text-ink underline underline-offset-2">
                {s.location}
              </a>
            ) : (
              <span className="break-words text-xs text-muted">{s.location}</span>
            ))}
          <span className="text-xs text-muted">{b.byCandidate ? "Agendou pelo link" : `Marcada por ${b.createdBy}`}</span>
          {!past && (
            <span className="mt-1 flex gap-3">
              <button type="button" onClick={onMove} className={link}>
                Remarcar
              </button>
              <button type="button" onClick={onCancel} className={`${link} hover:!text-critical`}>
                Cancelar
              </button>
            </span>
          )}
        </span>
      ) : (
        <>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-sm text-muted">Livre</span>
            {details && <span className="truncate text-xs text-muted">{details}</span>}
            <button type="button" onClick={onBook} className={`${link} mt-0.5 self-start`}>
              Marcar candidato
            </button>
          </span>
          <button
            type="button"
            onClick={onRemove}
            aria-label={`Tirar o horário livre das ${brTime(s.start)}`}
            className="self-start rounded-[8px] p-1.5 text-muted transition hover:bg-surface-2 hover:text-critical"
          >
            <IconTrash className="h-4 w-4" />
          </button>
        </>
      )}
    </li>
  );
}

// ---------------------------------------------------------------- link permanente

function LinkBar({ token, free }: { token: string; free: number }) {
  // O endereço só existe no navegador: no servidor não há window.
  const url = `${typeof window === "undefined" ? "" : window.location.origin}/entrevista/${token}`;
  const message = `Olá! Escolha pelo link o melhor horário para a sua entrevista na CFFGROUP: ${url}`;
  return (
    <section className={`${cardClass} flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3.5`}>
      <div className="flex min-w-0 flex-1 basis-72 flex-col gap-1">
        <h2 className="flex items-center gap-2 font-display text-[15px] font-semibold text-ink">
          <IconLink className="h-4 w-4 text-muted" />
          Link de agendamento
        </h2>
        <p className="truncate font-mono text-xs text-ink">{url}</p>
        <p className={`text-xs ${free ? "text-muted" : "font-semibold text-warn"}`}>
          {free ? "Sempre o mesmo, para todas as vagas e todos os candidatos." : "Sem horário livre agora: quem abrir o link não consegue marcar."}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          className={buttonClass}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              toast.success("Link copiado.");
            } catch {
              toast.error("Não foi possível copiar. Selecione o link e copie.");
            }
          }}
        >
          <IconCopy className="h-4 w-4" />
          Copiar link
        </Button>
        <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer" className={linkButtonClass}>
          WhatsApp
        </a>
        <a href={url} target="_blank" rel="noopener noreferrer" className={linkButtonClass}>
          <IconArrowUpRight className="h-4 w-4" />
          Abrir
        </a>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- horários da semana

/** Link de chamada já usado, para não colar de novo a cada horário. */
const lastMeet = (weekly: WeeklyInfo[]) => weekly.find((w) => isOnline(w.location))?.location ?? "";

function WeeklyCard({ weekly, onAdd, onEdit }: { weekly: WeeklyInfo[]; onAdd: (weekdays: number[]) => void; onEdit: (w: WeeklyInfo) => void }) {
  return (
    <section className={cardClass}>
      <header className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3">
        <div className="min-w-0 flex-1 basis-56">
          <h2 className="font-display text-[15px] font-semibold text-ink">Horários da semana</h2>
          <p className="text-xs text-muted">Repetem toda semana, menos em feriados e recessos. O candidato vê as próximas duas semanas.</p>
        </div>
        <Button type="button" variant={weekly.length ? "ghost" : "primary"} onClick={() => onAdd([])} className={buttonClass}>
          <IconPlus className="h-4 w-4" />
          Adicionar horários
        </Button>
      </header>
      <div className="grid gap-px bg-border md:grid-cols-7">
        {WEEK.map((d) => {
          const times = weekly.filter((w) => w.weekday === d);
          return (
            <div key={d} className="flex min-w-0 items-start gap-2 bg-surface px-3 py-2.5 md:flex-col md:items-stretch">
              <div className="flex w-20 shrink-0 items-center justify-between pt-1 md:w-auto md:pt-0">
                <h3 className="text-xs font-semibold text-muted">{WEEKDAY_NAMES[d]}</h3>
                <button
                  type="button"
                  aria-label={`Adicionar horário ${EVERY[d]}`}
                  title={`Adicionar horário ${EVERY[d]}`}
                  onClick={() => onAdd([d])}
                  className="rounded-[7px] p-1 text-muted transition hover:bg-surface-2 hover:text-ink"
                >
                  <IconPlus className="h-3.5 w-3.5" />
                </button>
              </div>
              <ul className="flex min-w-0 flex-1 flex-col gap-1.5">
                {times.map((w) => (
                  <li key={w.id} className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onEdit(w)}
                      title="Mudar ou remover"
                      className="flex w-full min-w-0 flex-col rounded-[9px] border border-border bg-surface-2 px-2.5 py-1.5 text-left transition hover:border-border-strong"
                    >
                      <span className="flex items-baseline justify-between gap-1.5">
                        <span className="text-[13px] font-bold tabular-nums text-ink">{w.time}</span>
                        <span className="truncate text-[11px] font-semibold text-muted">{placeLabel(w.location)}</span>
                      </span>
                      <span className="truncate text-[11px] text-muted">{w.jobId ? w.jobTitle : "Todas as vagas"}</span>
                      {!w.offered && <span className="text-[11px] font-semibold text-warn">Vaga não aberta</span>}
                    </button>
                  </li>
                ))}
                {times.length === 0 && <li className="pt-1 text-xs text-muted/70 md:pt-0">Sem horários</li>}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}

interface Place {
  online: boolean;
  meetUrl: string;
}
function PlaceFields({ value, onChange }: { value: Place; onChange: (v: Place) => void }) {
  return (
    <>
      <fieldset className="flex flex-col gap-1.5 text-sm">
        <legend className="mb-1.5 font-medium text-ink">Formato</legend>
        <div className="grid grid-cols-2 gap-1 rounded-[10px] border border-border bg-surface-2 p-1">
          {([false, true] as const).map((online) => (
            <button
              key={String(online)}
              type="button"
              aria-pressed={value.online === online}
              onClick={() => onChange({ ...value, online })}
              className={`rounded-[8px] px-3 py-2 text-[13px] font-semibold transition ${value.online === online ? "bg-ink text-bg" : "text-muted hover:text-ink"}`}
            >
              {online ? "Online" : "Presencial"}
            </button>
          ))}
        </div>
      </fieldset>
      {value.online && (
        <Field label="Link do Meet" hint="O candidato recebe o link depois de confirmar o horário.">
          <input
            inputMode="url"
            value={value.meetUrl}
            maxLength={300}
            onChange={(e) => onChange({ ...value, meetUrl: e.target.value })}
            placeholder="https://meet.google.com/abc-defg-hij"
            className={inputClass(false)}
          />
        </Field>
      )}
    </>
  );
}

function JobField({ jobs, value, onChange }: { jobs: JobInfo[]; value: string; onChange: (v: string) => void }) {
  return (
    <Field label="Vaga" hint={value ? undefined : "O candidato escolhe entre as vagas abertas."}>
      <Select value={value} onChange={(e) => onChange(e.target.value)} className={selectClass}>
        <option value="">{ALL_JOBS}</option>
        {jobs
          .filter((j) => j.status === "aberta" || j.id === value)
          .map((j) => (
            <option key={j.id} value={j.id}>
              {j.title}
            </option>
          ))}
      </Select>
    </Field>
  );
}

function WeeklyModal({
  weekdays: initial,
  jobs,
  weekly,
  onClose,
  onSaved,
}: {
  weekdays: number[];
  jobs: JobInfo[];
  weekly: WeeklyInfo[];
  onClose: () => void;
  onSaved: (data: InterviewsData) => void;
}) {
  const [weekdays, setWeekdays] = useState(initial);
  const [times, setTimes] = useState<string[]>([]);
  const [time, setTime] = useState("");
  const [jobId, setJobId] = useState("");
  const [place, setPlace] = useState<Place>({ online: false, meetUrl: lastMeet(weekly) });
  const [saving, setSaving] = useState(false);
  // A hora digitada vale mesmo sem clicar em "Mais uma hora".
  const all = [...new Set(time ? [...times, time] : times)].sort();
  const total = weekdays.length * all.length;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!weekdays.length) return void toast.error("Escolha pelo menos um dia da semana.");
    if (!all.length) return void toast.error("Informe pelo menos uma hora.");
    setSaving(true);
    try {
      const res = await call<{ created: number; skipped: number; data: InterviewsData }>(`${BASE}/horarios`, "POST", { weekdays, times: all, jobId, ...place });
      const skipped = res.skipped ? ` ${plural(res.skipped, "já existia e ficou como estava", "já existiam e ficaram como estavam")}.` : "";
      if (res.created) toast.success(`${plural(res.created, "horário adicionado", "horários adicionados")}.${skipped}`);
      else toast(`Nenhum horário novo.${skipped}`);
      onSaved(res.data);
    } catch (err) {
      errorToast(err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Adicionar horários"
      footer={
        <>
          <Button variant="ghost" type="button" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="entrevistas-semana" disabled={saving}>
            {saving ? "Adicionando…" : total > 1 ? `Adicionar ${total} horários` : "Adicionar"}
          </Button>
        </>
      }
    >
      <form id="entrevistas-semana" onSubmit={submit} className="flex flex-col gap-4">
        <fieldset className="flex flex-col gap-1.5 text-sm">
          <legend className="mb-1.5 font-medium text-ink">Dias da semana</legend>
          <div className="flex flex-wrap gap-1.5">
            {WEEK.map((d) => {
              const on = weekdays.includes(d);
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={on}
                  aria-label={WEEKDAY_NAMES[d]}
                  onClick={() => setWeekdays(on ? weekdays.filter((x) => x !== d) : [...weekdays, d])}
                  className={`rounded-full px-3 py-1.5 text-[12.5px] transition ${
                    on ? "bg-ink font-bold text-bg" : "border border-border-strong font-semibold text-muted hover:text-ink"
                  }`}
                >
                  {WEEKDAYS[d]}
                </button>
              );
            })}
          </div>
        </fieldset>
        <div className="flex flex-col gap-2">
          <Field label="Hora">
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={inputClass(false)} />
          </Field>
          <div className="flex flex-wrap items-center gap-1.5">
            {times.map((t) => (
              <span key={t} className="inline-flex items-center gap-1 rounded-full bg-surface-2 py-1 pl-3 pr-1.5 text-[13px] font-semibold tabular-nums text-ink">
                {t}
                <button
                  type="button"
                  aria-label={`Tirar ${t}`}
                  onClick={() => setTimes(times.filter((x) => x !== t))}
                  className="rounded-full p-1 text-muted transition hover:text-critical"
                >
                  <IconX className="h-3 w-3" />
                </button>
              </span>
            ))}
            <button
              type="button"
              disabled={!time}
              onClick={() => {
                setTimes(all);
                setTime("");
              }}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[12.5px] font-semibold text-ink transition hover:bg-surface-2 disabled:text-muted disabled:hover:bg-transparent"
            >
              <IconPlus className="h-3.5 w-3.5" />
              Mais uma hora
            </button>
          </div>
        </div>
        <JobField jobs={jobs} value={jobId} onChange={setJobId} />
        <PlaceFields value={place} onChange={setPlace} />
      </form>
    </Modal>
  );
}

function EditWeeklyModal({ rule, jobs, onClose, onSaved }: { rule: WeeklyInfo; jobs: JobInfo[]; onClose: () => void; onSaved: (data: InterviewsData) => void }) {
  const [jobId, setJobId] = useState(rule.jobId ?? "");
  const [place, setPlace] = useState<Place>({ online: isOnline(rule.location), meetUrl: rule.location ?? "" });
  const [saving, setSaving] = useState(false);
  const url = `${BASE}/horarios/${rule.id}`;

  async function run(action: () => Promise<InterviewsData>) {
    setSaving(true);
    try {
      onSaved(await action());
    } catch (err) {
      errorToast(err);
    } finally {
      setSaving(false);
    }
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    void run(async () => {
      const res = await call<{ booked: number; data: InterviewsData }>(url, "PATCH", { jobId, ...place });
      toast.success(res.booked ? `Horário atualizado. ${plural(res.booked, "entrevista já marcada mudou", "entrevistas já marcadas mudaram")} também: avise.` : "Horário atualizado.");
      return res.data;
    });
  }
  function remove() {
    if (!window.confirm(`Remover o horário das ${rule.time}, ${EVERY[rule.weekday]}? As entrevistas já marcadas continuam.`)) return;
    void run(async () => {
      const next = await call<InterviewsData>(url, "DELETE");
      toast.success("Horário removido.");
      return next;
    });
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`${WEEKDAY_NAMES[rule.weekday]}, ${rule.time}`}
      footer={
        <>
          <Button variant="ghost" type="button" onClick={remove} disabled={saving}>
            <IconTrash className="h-4 w-4" />
            Remover
          </Button>
          <Button type="submit" form="entrevistas-semana-editar" disabled={saving}>
            {saving ? "Salvando…" : "Salvar"}
          </Button>
        </>
      }
    >
      <form id="entrevistas-semana-editar" onSubmit={submit} className="flex flex-col gap-4">
        <JobField jobs={jobs} value={jobId} onChange={setJobId} />
        <PlaceFields value={place} onChange={setPlace} />
        <p className="text-xs text-muted">Vale para todas as próximas semanas. Se mudar o formato ou o link, as entrevistas já marcadas neste horário mudam junto.</p>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- marcar, remarcar, cancelar

interface When {
  slotId: string;
  day: string;
  time: string;
  place: Place;
}
const OTHER = "outro";

/** Um horário livre ou outro dia e hora. */
function WhenFields({ value, free, onChange }: { value: When; free: SlotInfo[]; onChange: (v: When) => void }) {
  const days = [...new Set(free.map((s) => brDay(s.start)))];
  return (
    <>
      <Field label="Horário">
        <Select value={value.slotId} onChange={(e) => onChange({ ...value, slotId: e.target.value })} className={selectClass}>
          <option value={OTHER}>Outro dia e hora…</option>
          {days.map((d) => (
            <optgroup key={d} label={longDay(d)}>
              {free
                .filter((s) => brDay(s.start) === d)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {[shortWhen(s.start), s.jobTitle, placeLabel(s.location)].filter(Boolean).join(" · ")}
                  </option>
                ))}
            </optgroup>
          ))}
        </Select>
      </Field>
      {value.slotId === OTHER && (
        <>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Dia">
              <input type="date" required value={value.day} onChange={(e) => onChange({ ...value, day: e.target.value })} className={inputClass(false)} />
            </Field>
            <Field label="Hora">
              <input type="time" required value={value.time} onChange={(e) => onChange({ ...value, time: e.target.value })} className={inputClass(false)} />
            </Field>
          </div>
          <PlaceFields value={value.place} onChange={(place) => onChange({ ...value, place })} />
        </>
      )}
    </>
  );
}
const whenBody = (w: When) => (w.slotId === OTHER ? { day: w.day, time: w.time, ...w.place } : { slotId: w.slotId });

function BookModal({
  slot,
  day,
  free,
  candidates,
  meet,
  busy,
  onClose,
  onSaved,
}: {
  slot: SlotInfo | null;
  day: string;
  free: SlotInfo[];
  candidates: CandidateInfo[];
  meet: string;
  busy: Set<string>;
  onClose: () => void;
  onSaved: (data: InterviewsData) => void;
}) {
  const people = candidates
    .filter((c) => (c.stage === "fase1" || c.stage === "fase2" || c.stage === "fase3") && !busy.has(c.id))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  const [candidateId, setCandidateId] = useState("");
  const [when, setWhen] = useState<When>({ slotId: slot?.id ?? free[0]?.id ?? OTHER, day, time: "", place: { online: false, meetUrl: meet } });
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!candidateId) return void toast.error("Escolha o candidato.");
    setSaving(true);
    try {
      onSaved(await call<InterviewsData>(BASE, "POST", { candidateId, ...whenBody(when) }));
      toast.success("Entrevista marcada.");
    } catch (err) {
      errorToast(err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Marcar entrevista"
      footer={
        <>
          <Button variant="ghost" type="button" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="entrevistas-marcar" disabled={saving || people.length === 0}>
            {saving ? "Marcando…" : "Marcar"}
          </Button>
        </>
      }
    >
      <form id="entrevistas-marcar" onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Candidato" hint="Quem está nas fases 1 a 3 e ainda não tem entrevista marcada.">
          <Select value={candidateId} onChange={(e) => setCandidateId(e.target.value)} disabled={people.length === 0} className={selectClass}>
            <option value="">{people.length ? "Escolha…" : "Ninguém para marcar"}</option>
            {people.map((c) => (
              <option key={c.id} value={c.id}>
                {[c.name, c.jobTitle].filter(Boolean).join(" · ")}
              </option>
            ))}
          </Select>
        </Field>
        <WhenFields value={when} free={free} onChange={setWhen} />
      </form>
    </Modal>
  );
}

type OldSlot = "liberar" | "remover";
function OldSlotChoice({ slot, value, onChange }: { slot: SlotInfo; value: OldSlot; onChange: (v: OldSlot) => void }) {
  return (
    <fieldset className="flex flex-col gap-2 text-sm">
      <legend className="mb-1.5 font-medium text-ink">O horário de {shortWhen(slot.start)}</legend>
      {(
        [
          ["liberar", "Volta a ficar livre para outros candidatos"],
          ["remover", "Sai da agenda"],
        ] as const
      ).map(([key, label]) => (
        <label key={key} className="flex items-center gap-2.5 text-ink">
          <input type="radio" name="horario-antigo" checked={value === key} onChange={() => onChange(key)} className="h-4 w-4 accent-[var(--ink)]" />
          {label}
        </label>
      ))}
    </fieldset>
  );
}

function MoveModal({
  slot,
  free,
  meet,
  onClose,
  onSaved,
}: {
  slot: SlotInfo;
  free: SlotInfo[];
  meet: string;
  onClose: () => void;
  onSaved: (data: InterviewsData) => void;
}) {
  const [when, setWhen] = useState<When>({
    slotId: free[0]?.id ?? OTHER,
    day: brDay(slot.start),
    time: brTime(slot.start),
    place: { online: isOnline(slot.location), meetUrl: isOnline(slot.location) ? slot.location! : meet },
  });
  const [oldSlot, setOldSlot] = useState<OldSlot>("liberar");
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      onSaved(await call<InterviewsData>(`${BASE}/${slot.booking!.id}`, "PATCH", { ...whenBody(when), oldSlot }));
      toast.success("Entrevista remarcada. Avise o candidato.");
    } catch (err) {
      errorToast(err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Remarcar · ${slot.booking!.candidateName}`}
      footer={
        <>
          <Button variant="ghost" type="button" onClick={onClose}>
            Voltar
          </Button>
          <Button type="submit" form="entrevistas-remarcar" disabled={saving}>
            {saving ? "Remarcando…" : "Remarcar"}
          </Button>
        </>
      }
    >
      <form id="entrevistas-remarcar" onSubmit={submit} className="flex flex-col gap-4">
        <WhenFields value={when} free={free} onChange={setWhen} />
        <OldSlotChoice slot={slot} value={oldSlot} onChange={setOldSlot} />
        <p className="text-xs text-muted">O card continua na mesma fase. O sistema não avisa o candidato: a página dele mostra o novo horário se ele abrir o link de novo.</p>
      </form>
    </Modal>
  );
}

function CancelModal({ slot, onClose, onSaved }: { slot: SlotInfo; onClose: () => void; onSaved: (data: InterviewsData) => void }) {
  const [oldSlot, setOldSlot] = useState<OldSlot>("liberar");
  const [saving, setSaving] = useState(false);
  async function confirm() {
    setSaving(true);
    try {
      onSaved(await call<InterviewsData>(`${BASE}/${slot.booking!.id}`, "DELETE", { oldSlot }));
      toast.success("Entrevista cancelada. Avise o candidato.");
    } catch (err) {
      errorToast(err);
    } finally {
      setSaving(false);
    }
  }
  return (
    <Modal
      open
      onClose={onClose}
      title="Cancelar entrevista"
      footer={
        <>
          <Button variant="ghost" type="button" onClick={onClose}>
            Voltar
          </Button>
          <Button type="button" variant="danger" onClick={() => void confirm()} disabled={saving}>
            {saving ? "Cancelando…" : "Cancelar entrevista"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 text-sm">
        <p className="flex items-center gap-2 text-ink">
          <IconClock className="h-4 w-4 shrink-0 text-muted" />
          <span>
            <strong>{slot.booking!.candidateName}</strong>, {shortWhen(slot.start)}
          </span>
        </p>
        <OldSlotChoice slot={slot} value={oldSlot} onChange={setOldSlot} />
        <p className="text-xs text-muted">O card continua no quadro, sem entrevista. O sistema não avisa o candidato.</p>
      </div>
    </Modal>
  );
}
