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
  IconClock,
  IconCopy,
  IconLink,
  IconTrash,
  IconUserPlus,
} from "../icons";
import { MONTH_NAMES } from "@/lib/birthdays";
import { addDays, ymd } from "@/lib/calendar";
import { CandidateInfo, JobInfo, STAGE_SHORT, brDate } from "@/lib/selecao";
import {
  DEFAULT_LINK_DAYS,
  InterviewsData,
  LINK_DAYS,
  LinkInfo,
  MIN_NOTICE_MS,
  SLOT_GAPS,
  SLOT_MINUTES,
  SlotInfo,
  brDay,
  brTime,
  longDay,
  planSlots,
  shortWhen,
  weekdayOf,
} from "@/lib/interviews";
import { call, cardClass, errorToast } from "./shared";

const BASE = "/api/frequencia/selecao/entrevistas";
const WEEKDAYS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const MAX_CHIPS = 3;
const MAX_NEXT = 5;
const selectClass = `${inputClass(false)} h-10`;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const minutesLabel = (m: number) => (m < 60 ? `${m} min` : m === 60 ? "1 hora" : m % 60 ? `${Math.floor(m / 60)}h${m % 60}` : `${m / 60} horas`);
const duration = (s: SlotInfo) => Math.round((Date.parse(s.end) - Date.parse(s.start)) / 60_000);

/** Quantos horários livres o candidato vê num link desta vaga (ou geral), como na página dele. */
function offeredCount(free: SlotInfo[], jobId: string | null, now: string): number {
  const from = new Date(Date.parse(now) + MIN_NOTICE_MS).toISOString();
  return new Set(free.filter((s) => s.start >= from && (!s.jobId || s.jobId === jobId)).map((s) => `${s.start}|${s.end}`)).size;
}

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

/** Calendário das entrevistas: horários abertos, quem marcou cada um e os links para os candidatos. */
export function InterviewsView({ data, jobs, candidates, onChange, onOpenCandidate }: Props) {
  const [now] = useState(() => new Date().toISOString());
  const today = brDay(now);
  const [month, setMonth] = useState(() => ({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) }));
  const [selected, setSelected] = useState(today);
  const [addingFrom, setAddingFrom] = useState<string | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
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
        ? `Excluir o horário livre de ${shortWhen(slots[0].start)}?`
        : `Excluir os ${slots.length} horários livres de ${longDay(selected).toLowerCase()}? As entrevistas marcadas continuam.`;
    if (!window.confirm(question)) return;
    try {
      const res = await call<{ deleted: number; data: InterviewsData }>(`${BASE}/horarios`, "DELETE", { ids: slots.map((s) => s.id) });
      onChange(res.data);
      if (res.deleted < slots.length) toast("Algum horário já tinha sido marcado por um candidato e foi mantido.");
      else toast.success(res.deleted === 1 ? "Horário excluído." : "Horários excluídos.");
    } catch (err) {
      errorToast(err);
    }
  }

  async function closeLink(l: LinkInfo) {
    if (!window.confirm(`Encerrar o link “${l.title}”? Quem abrir não consegue mais agendar. As entrevistas já marcadas continuam.`)) return;
    try {
      onChange(await call<InterviewsData>(`${BASE}/links/${l.id}`, "DELETE"));
      toast.success("Link encerrado.");
    } catch (err) {
      errorToast(err);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <p className="min-w-0 flex-1 basis-60 text-[13px] text-muted">
          {plural(upcoming.length, "entrevista marcada", "entrevistas marcadas")} · {plural(free.length, "horário livre", "horários livres")}. Horários de
          Brasília.
        </p>
        {/* Na ordem de uso. Sem horário livre o link abriria vazio: o destaque fica em abrir horários. */}
        <Button
          type="button"
          variant={free.length ? "ghost" : "primary"}
          onClick={() => setAddingFrom(selected < today ? today : selected)}
          className="!h-10 !rounded-[10px] !px-4 !py-0 text-[13px]"
        >
          <IconCalendarPlus className="h-4 w-4" />
          Abrir horários
        </Button>
        <Button
          type="button"
          variant={free.length ? "primary" : "ghost"}
          onClick={() => setLinkOpen(true)}
          className="!h-10 !rounded-[10px] !px-4 !py-0 text-[13px]"
        >
          <IconLink className="h-4 w-4" />
          Gerar link
        </Button>
        <Button type="button" variant="ghost" onClick={() => setBooking("new")} className="!h-10 !rounded-[10px] !px-4 !py-0 text-[13px]">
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
                  Excluir livres
                </button>
              )}
            </header>
            {daySlots.length === 0 ? (
              <EmptyDay
                past={selected < today}
                next={upcoming}
                today={today}
                onAdd={() => setAddingFrom(selected)}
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

          <section className={cardClass}>
            <header className="border-b border-border px-4 py-3">
              <h2 className="font-display text-[15px] font-semibold text-ink">Links em uso</h2>
              <p className="text-xs text-muted">Um mesmo link serve para vários candidatos.</p>
            </header>
            {data.links.length === 0 ? (
              <p className="px-4 py-5 text-sm text-muted">Nenhum link ainda. Abra os horários e use “Gerar link”.</p>
            ) : (
              <ul className="flex flex-col">
                {data.links.map((l) => (
                  <li key={l.id} className="flex items-center gap-3 border-t border-border px-4 py-3 first:border-t-0">
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate text-sm font-semibold text-ink">{l.jobId ? l.jobTitle : "Geral, sem vaga"}</span>
                      {l.title !== l.jobTitle && <span className="truncate text-xs text-muted">O candidato vê “{l.title}”</span>}
                      <LinkOffer active={l.active} offered={offeredCount(free, l.jobId, now)} />
                      <span className="text-xs text-muted">
                        {plural(l.bookings, "agendamento", "agendamentos")} · vale até {brDate(brDay(l.expiresAt)).slice(0, 5)}
                      </span>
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
            )}
          </section>
        </div>
      </div>

      {addingFrom && (
        <SlotsModal
          from={addingFrom}
          jobs={jobs}
          known={data.slots}
          onClose={() => setAddingFrom(null)}
          onSaved={(next, firstDay) => {
            setAddingFrom(null);
            onChange(next);
            goTo(firstDay);
          }}
        />
      )}
      {linkOpen && <LinkModal jobs={jobs} free={free} now={now} onClose={() => setLinkOpen(false)} onChange={onChange} />}
      {booking && (
        <BookModal
          slot={booking === "new" ? null : booking}
          day={selected < today ? today : selected}
          free={free}
          candidates={candidates}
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

/** Dia sem nada: oferece abrir horários nele e mostra as próximas entrevistas. */
function EmptyDay({
  past,
  next,
  today,
  onAdd,
  onGo,
}: {
  past: boolean;
  next: SlotInfo[];
  today: string;
  onAdd: () => void;
  onGo: (s: SlotInfo) => void;
}) {
  return (
    <>
      <div className="flex flex-col items-center gap-3 px-4 py-6 text-center">
        <p className="text-sm text-muted">{past ? "Nenhuma entrevista foi feita neste dia." : "Nada marcado neste dia."}</p>
        {!past && (
          <Button type="button" variant="ghost" onClick={onAdd} className="!h-9 !rounded-[10px] !px-3.5 !py-0 text-[13px]">
            <IconCalendarPlus className="h-4 w-4" />
            Abrir horários neste dia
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

/** O que o candidato encontra se abrir o link agora. */
function LinkOffer({ active, offered }: { active: boolean; offered: number }) {
  if (!active) return <span className="text-xs font-semibold text-warn">Parado: a vaga não está aberta</span>;
  if (!offered) return <span className="text-xs font-semibold text-warn">Sem horário livre: abra mais horários</span>;
  return <span className="text-xs font-semibold text-ok">{plural(offered, "horário livre", "horários livres")}</span>;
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
  const details = [b ? b.jobTitle : s.jobTitle ? `só ${s.jobTitle}` : null, s.interviewer ? `com ${s.interviewer}` : null].filter(Boolean).join(" · ");
  return (
    <li className="flex gap-3 border-t border-border px-4 py-3 first:border-t-0">
      <span className="flex w-11 shrink-0 flex-col font-mono tabular-nums">
        <span className={`text-[13px] font-bold ${b ? "text-ink" : "text-muted"}`}>{brTime(s.start)}</span>
        <span className="text-[11px] text-muted">{brTime(s.end)}</span>
      </span>
      {b ? (
        <span className={`flex min-w-0 flex-1 flex-col gap-0.5 ${past ? "opacity-70" : ""}`}>
          <button type="button" onClick={() => onOpen(b.candidateId)} title="Abrir o cartão" className="truncate text-left text-sm font-semibold text-ink hover:underline">
            {b.candidateName}
          </button>
          <span className="text-xs text-muted">{[STAGE_SHORT[b.stage], details].filter(Boolean).join(" · ")}</span>
          {b.contact && <span className="break-words text-xs text-muted">{b.contact}</span>}
          {s.location && <span className="break-words text-xs text-muted">{s.location}</span>}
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
            aria-label={`Excluir o horário livre das ${brTime(s.start)}`}
            className="self-start rounded-[8px] p-1.5 text-muted transition hover:bg-surface-2 hover:text-critical"
          >
            <IconTrash className="h-4 w-4" />
          </button>
        </>
      )}
    </li>
  );
}

// ---------------------------------------------------------------- abrir horários

const LAST_BATCH = "rhgroup:entrevistas:horarios";
/** Horas, duração e local do último lote ficam lembrados neste computador. */
function lastBatch(): Partial<{ startTime: string; endTime: string; minutes: number; gap: number; interviewer: string; location: string }> {
  try {
    return JSON.parse(localStorage.getItem(LAST_BATCH) ?? "{}") ?? {};
  } catch {
    return {};
  }
}

function SlotsModal({
  from,
  jobs,
  known,
  onClose,
  onSaved,
}: {
  from: string;
  jobs: JobInfo[];
  known: SlotInfo[];
  onClose: () => void;
  onSaved: (data: InterviewsData, firstDay: string) => void;
}) {
  const [form, setForm] = useState(() => ({
    from,
    to: from,
    weekdays: [1, 2, 3, 4, 5],
    startTime: "09:00",
    endTime: "12:00",
    minutes: 30,
    gap: 0,
    jobId: "",
    interviewer: "",
    location: "",
    ...lastBatch(),
  }));
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const plan = planSlots(form);
  const range = form.to > form.from;
  const people = [...new Set(known.map((s) => s.interviewer).filter((n): n is string => !!n))];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if ("error" in plan) return void toast.error(plan.error);
    setSaving(true);
    try {
      const res = await call<{ created: number; skipped: number; data: InterviewsData }>(`${BASE}/horarios`, "POST", form);
      const { startTime, endTime, minutes, gap, interviewer, location } = form;
      try {
        localStorage.setItem(LAST_BATCH, JSON.stringify({ startTime, endTime, minutes, gap, interviewer, location }));
      } catch {}
      const skipped = res.skipped ? ` ${plural(res.skipped, "já existia e foi pulado", "já existiam e foram pulados")}.` : "";
      if (res.created) toast.success(`${plural(res.created, "horário aberto", "horários abertos")}.${skipped}`);
      else toast(`Nenhum horário novo.${skipped}`);
      onSaved(res.data, brDay(plan.slots[0].start));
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
      title="Abrir horários"
      footer={
        <>
          <Button variant="ghost" type="button" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="entrevistas-horarios" disabled={saving || "error" in plan}>
            {saving ? "Abrindo…" : "error" in plan ? "Abrir horários" : `Abrir ${plural(plan.slots.length, "horário", "horários")}`}
          </Button>
        </>
      }
    >
      <form id="entrevistas-horarios" onSubmit={submit} className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Do dia">
            <input
              type="date"
              value={form.from}
              onChange={(e) => set({ from: e.target.value, ...(form.to < e.target.value ? { to: e.target.value } : {}) })}
              className={inputClass(false)}
            />
          </Field>
          <Field label="Até o dia">
            <input type="date" value={form.to} min={form.from} onChange={(e) => set({ to: e.target.value })} className={inputClass(false)} />
          </Field>
        </div>
        {range && (
          <div className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium text-ink">Dias da semana</span>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAYS.map((w, i) => {
                const on = form.weekdays.includes(i);
                return (
                  <button
                    key={w}
                    type="button"
                    aria-pressed={on}
                    onClick={() => set({ weekdays: on ? form.weekdays.filter((d) => d !== i) : [...form.weekdays, i] })}
                    className={`rounded-full px-3 py-1.5 text-[12.5px] transition ${
                      on ? "bg-ink font-bold text-bg" : "border border-border-strong font-semibold text-muted hover:text-ink"
                    }`}
                  >
                    {w}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <div className="grid grid-cols-2 gap-4">
          <Field label="Das">
            <input type="time" value={form.startTime} onChange={(e) => set({ startTime: e.target.value })} className={inputClass(false)} />
          </Field>
          <Field label="Até as">
            <input type="time" value={form.endTime} onChange={(e) => set({ endTime: e.target.value })} className={inputClass(false)} />
          </Field>
          <Field label="Duração da entrevista">
            <Select value={form.minutes} onChange={(e) => set({ minutes: Number(e.target.value) })} className={selectClass}>
              {SLOT_MINUTES.map((m) => (
                <option key={m} value={m}>
                  {minutesLabel(m)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Intervalo entre elas">
            <Select value={form.gap} onChange={(e) => set({ gap: Number(e.target.value) })} className={selectClass}>
              {SLOT_GAPS.map((m) => (
                <option key={m} value={m}>
                  {m ? minutesLabel(m) : "Sem intervalo"}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Vale para" hint="Horários de todas as vagas aparecem em qualquer link.">
          <Select value={form.jobId} onChange={(e) => set({ jobId: e.target.value })} className={selectClass}>
            <option value="">Todas as vagas</option>
            {jobs
              .filter((j) => j.status === "aberta")
              .map((j) => (
                <option key={j.id} value={j.id}>
                  Só {j.title}
                </option>
              ))}
          </Select>
        </Field>
        <Field label="Local ou link da reunião (opcional)" hint="O candidato vê depois de confirmar o horário.">
          <input
            value={form.location}
            maxLength={300}
            onChange={(e) => set({ location: e.target.value })}
            placeholder="Endereço da empresa ou link da chamada"
            className={inputClass(false)}
          />
        </Field>
        <Field label="Quem entrevista (opcional)" hint="Só o RH vê. Pessoas diferentes podem atender na mesma hora.">
          <input
            list="entrevistas-quem"
            value={form.interviewer}
            maxLength={80}
            onChange={(e) => set({ interviewer: e.target.value })}
            className={inputClass(false)}
          />
          <datalist id="entrevistas-quem">
            {people.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
        </Field>
        <p className={`rounded-[10px] px-3 py-2 text-xs ${"error" in plan ? "bg-warn-soft text-warn" : "bg-surface-2 text-muted"}`}>
          {"error" in plan
            ? plan.error
            : `${plural(plan.slots.length, "horário", "horários")} em ${plural(new Set(plan.slots.map((s) => brDay(s.start))).size, "dia", "dias")}.${
                plan.holidays.length ? ` Feriados pulados: ${plan.holidays.join(", ")}.` : ""
              }`}
        </p>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- link

function LinkModal({
  jobs,
  free,
  now,
  onClose,
  onChange,
}: {
  jobs: JobInfo[];
  free: SlotInfo[];
  now: string;
  onClose: () => void;
  onChange: (data: InterviewsData) => void;
}) {
  const open = jobs.filter((j) => j.status === "aberta");
  const [jobId, setJobId] = useState("");
  const [title, setTitle] = useState("Entrevista");
  const [days, setDays] = useState(DEFAULT_LINK_DAYS);
  const [url, setUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const offered = offeredCount(free, jobId || null, now);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await call<{ url: string; data: InterviewsData }>(`${BASE}/links`, "POST", { jobId: jobId || null, title, days });
      setUrl(res.url);
      onChange(res.data);
    } catch (err) {
      errorToast(err);
    } finally {
      setSaving(false);
    }
  }

  if (url) {
    const message = `Olá! Escolha pelo link o melhor dia e horário para a sua entrevista na CFFGROUP: ${url}`;
    return (
      <Modal
        open
        onClose={onClose}
        title="Link para os candidatos"
        footer={
          <Button type="button" onClick={onClose}>
            Pronto
          </Button>
        }
      >
        <div className="flex flex-col gap-3 text-sm">
          <p className="text-muted">
            Envie para os candidatos: cada um escolhe um horário livre, sem senha, e entra sozinho na Fase 1 do quadro.{" "}
            <strong className="text-ink">Por segurança, o link só é mostrado agora</strong>. Se perder, gere outro: os anteriores continuam valendo até
            vencer ou você encerrar.
          </p>
          <input readOnly aria-label="Link" value={url} onFocus={(e) => e.target.select()} className={`${inputClass(false)} font-mono text-xs`} />
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              className="!px-4 !py-2 text-xs"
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
            <a
              href={`https://wa.me/?text=${encodeURIComponent(message)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center rounded-full border border-border-strong px-4 py-2 text-xs font-semibold text-ink transition hover:bg-ink hover:text-bg"
            >
              Enviar pelo WhatsApp
            </a>
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Gerar link de agendamento"
      footer={
        <>
          <Button variant="ghost" type="button" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="entrevistas-link" disabled={saving}>
            {saving ? "Gerando…" : "Gerar link"}
          </Button>
        </>
      }
    >
      <form id="entrevistas-link" onSubmit={create} className="flex flex-col gap-4">
        <Field label="Vaga" hint={jobId ? "O card do candidato entra nesta vaga." : "O card entra sem vaga; você escolhe depois, no cartão."}>
          <Select
            value={jobId}
            onChange={(e) => {
              setJobId(e.target.value);
              setTitle(open.find((j) => j.id === e.target.value)?.title ?? "Entrevista");
            }}
            className={selectClass}
          >
            <option value="">Geral, sem vaga</option>
            {open.map((j) => (
              <option key={j.id} value={j.id}>
                {j.title}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Nome que o candidato vê">
          <input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} className={inputClass(false)} />
        </Field>
        <Field label="Validade">
          <Select value={days} onChange={(e) => setDays(Number(e.target.value))} className={selectClass}>
            {LINK_DAYS.map((d) => (
              <option key={d} value={d}>
                {d} dias
              </option>
            ))}
          </Select>
        </Field>
        <p className={`rounded-[10px] px-3 py-2 text-xs ${offered ? "bg-surface-2 text-muted" : "bg-warn-soft text-warn"}`}>
          {offered
            ? `Hoje este link mostra ${plural(offered, "horário livre", "horários livres")}. Os que você abrir depois também aparecem nele.`
            : "Ainda não há horário livre para este link. Os que você abrir depois aparecem nele."}
        </p>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- marcar, remarcar, cancelar

interface When {
  slotId: string;
  day: string;
  time: string;
  minutes: number;
}
const OTHER = "outro";

/** Um horário já aberto ou outro dia e hora. */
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
                    {[shortWhen(s.start), minutesLabel(duration(s)), s.interviewer, s.jobTitle ? `só ${s.jobTitle}` : null].filter(Boolean).join(" · ")}
                  </option>
                ))}
            </optgroup>
          ))}
        </Select>
      </Field>
      {value.slotId === OTHER && (
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Dia">
            <input type="date" required value={value.day} onChange={(e) => onChange({ ...value, day: e.target.value })} className={inputClass(false)} />
          </Field>
          <Field label="Hora">
            <input type="time" required value={value.time} onChange={(e) => onChange({ ...value, time: e.target.value })} className={inputClass(false)} />
          </Field>
          <Field label="Duração">
            <Select value={value.minutes} onChange={(e) => onChange({ ...value, minutes: Number(e.target.value) })} className={selectClass}>
              {SLOT_MINUTES.map((m) => (
                <option key={m} value={m}>
                  {minutesLabel(m)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      )}
    </>
  );
}
const whenBody = (w: When) => (w.slotId === OTHER ? { day: w.day, time: w.time, minutes: w.minutes } : { slotId: w.slotId });

function BookModal({
  slot,
  day,
  free,
  candidates,
  busy,
  onClose,
  onSaved,
}: {
  slot: SlotInfo | null;
  day: string;
  free: SlotInfo[];
  candidates: CandidateInfo[];
  busy: Set<string>;
  onClose: () => void;
  onSaved: (data: InterviewsData) => void;
}) {
  const people = candidates
    .filter((c) => (c.stage === "fase1" || c.stage === "fase2" || c.stage === "fase3") && !busy.has(c.id))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  const [candidateId, setCandidateId] = useState("");
  const [when, setWhen] = useState<When>({ slotId: slot?.id ?? OTHER, day, time: "", minutes: 30 });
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
  onClose,
  onSaved,
}: {
  slot: SlotInfo;
  free: SlotInfo[];
  onClose: () => void;
  onSaved: (data: InterviewsData) => void;
}) {
  const [when, setWhen] = useState<When>({
    slotId: free[0]?.id ?? OTHER,
    day: brDay(slot.start),
    time: brTime(slot.start),
    minutes: SLOT_MINUTES.includes(duration(slot)) ? duration(slot) : 30,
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
