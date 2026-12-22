/**
 * Entrevistas dos processos seletivos: horários abertos pelo RH, links públicos e agendamentos.
 * No banco, os horários são instantes (UTC). Para todo mundo, na tela e na validação, valem o
 * dia e a hora de Brasília, seja qual for o fuso do servidor ou do computador.
 */
import { addDays, daysBetween, holidaysBetween } from "./calendar";
import { normalizeFieldValue } from "./admission";
import type { Stage } from "./selecao";

export const TIME_ZONE = "America/Sao_Paulo";

/** O candidato não pega um horário que começa em menos de uma hora. */
export const MIN_NOTICE_MS = 60 * 60 * 1000;
export const LINK_DAYS = [7, 15, 30, 60];
export const DEFAULT_LINK_DAYS = 30;
export const SLOT_MINUTES = [15, 20, 30, 45, 60, 90, 120];
export const SLOT_GAPS = [0, 5, 10, 15, 30];
export const MAX_RANGE_DAYS = 62;
export const MAX_SLOTS = 300;

// ---------------------------------------------------------------- fuso

const dayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });
const timeFormat = new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** "AAAA-MM-DD" do instante, em Brasília. */
export const brDay = (at: string | Date | number) => dayFormat.format(new Date(at));
/** "HH:MM" do instante, em Brasília. */
export const brTime = (at: string | Date | number) => timeFormat.format(new Date(at));

/** Instante do dia e hora de Brasília (null: dia ou hora que não existem). */
export function brInstant(day: string, time: string): Date | null {
  if (!isDay(day) || !isTime(time)) return null;
  const wall = Date.parse(`${day}T${time}:00Z`);
  // Diferença do fuso naquele momento (hoje é sempre 3h, mas a regra pode mudar).
  const offset = wall - Date.parse(`${brDay(wall)}T${brTime(wall)}:00Z`);
  const at = new Date(wall + offset);
  return brDay(at) === day && brTime(at) === time ? at : null;
}

/** "Terça-feira, 29 de dezembro". */
export function longDay(day: string): string {
  const s = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(
    new Date(`${day}T12:00:00Z`)
  );
  return s.charAt(0).toUpperCase() + s.slice(1);
}
export const weekdayOf = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();
/** "29/12 às 10:00". */
export function shortWhen(at: string | Date): string {
  const d = brDay(at);
  return `${d.slice(8, 10)}/${d.slice(5, 7)} às ${brTime(at)}`;
}

function isDay(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const t = Date.parse(`${v}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === v;
}
function isTime(v: unknown): v is string {
  return typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
}

// ---------------------------------------------------------------- dados

export interface InterviewInfo {
  id: string;
  candidateId: string;
  candidateName: string;
  contact: string | null;
  jobTitle: string | null;
  stage: Stage;
  /** Marcada pelo próprio candidato, pelo link (senão, por alguém do RH). */
  byCandidate: boolean;
  createdBy: string | null;
}

export interface SlotInfo {
  id: string;
  start: string;
  end: string;
  jobId: string | null;
  jobTitle: string | null;
  interviewer: string | null;
  location: string | null;
  booking: InterviewInfo | null;
}

export interface LinkInfo {
  id: string;
  title: string;
  jobId: string | null;
  jobTitle: string | null;
  expiresAt: string;
  createdBy: string | null;
  createdAt: string;
  bookings: number;
  /** Ainda abre para o candidato (não venceu e a vaga está aberta). */
  active: boolean;
}

export interface InterviewsData {
  slots: SlotInfo[];
  links: LinkInfo[];
}

/** O que a página pública recebe: nada de outros candidatos nem de dados internos do RH. */
export interface PublicInterviews {
  title: string;
  slots: { id: string; start: string; end: string }[];
  booking: PublicBooking | null;
}
export interface PublicBooking {
  start: string;
  end: string | null;
  location: string | null;
  canceled: boolean;
}

// ---------------------------------------------------------------- validação

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");

export interface SlotBatchInput {
  from: string;
  to: string;
  /** 0 = domingo ... 6 = sábado. */
  weekdays: number[];
  startTime: string;
  endTime: string;
  minutes: number;
  gap: number;
}

/** Horários de um lote: em cada dia escolhido, do início ao fim, sem feriados nem horários passados. */
export function planSlots(input: SlotBatchInput, now = new Date()): { slots: { start: Date; end: Date }[]; holidays: string[] } | { error: string } {
  const { from, to, startTime, endTime } = input;
  if (!isDay(from)) return { error: "Informe o primeiro dia." };
  if (!isDay(to)) return { error: "Informe o último dia." };
  if (to < from) return { error: "O último dia não pode ser antes do primeiro." };
  if (daysBetween(from, to) >= MAX_RANGE_DAYS) return { error: "Abra no máximo dois meses de cada vez." };
  if (!isTime(startTime) || !isTime(endTime)) return { error: "Informe o horário de início e o de fim." };
  if (endTime <= startTime) return { error: "O fim precisa ser depois do início." };
  if (!SLOT_MINUTES.includes(input.minutes)) return { error: "Escolha a duração da entrevista." };
  if (!SLOT_GAPS.includes(input.gap)) return { error: "Escolha o intervalo entre as entrevistas." };
  const single = from === to;
  const weekdays = new Set(input.weekdays);
  if (!single && weekdays.size === 0) return { error: "Escolha pelo menos um dia da semana." };

  // Feriado só é pulado num período; num dia só, a escolha é de quem está cadastrando.
  const holidayDays = new Map(single ? [] : holidaysBetween(from, to).filter((h) => h.type === "feriado").map((h) => [h.day, h.title]));
  const holidays: string[] = [];
  const slots: { start: Date; end: Date }[] = [];
  const step = (input.minutes + input.gap) * 60_000;
  for (let day = from; day <= to; day = addDays(day, 1)) {
    if (!single && !weekdays.has(weekdayOf(day))) continue;
    const holiday = holidayDays.get(day);
    if (holiday) {
      holidays.push(`${day.slice(8, 10)}/${day.slice(5, 7)} ${holiday}`);
      continue;
    }
    const first = brInstant(day, startTime);
    const last = brInstant(day, endTime);
    if (!first || !last) continue;
    for (let t = first.getTime(); t + input.minutes * 60_000 <= last.getTime(); t += step) {
      if (t > now.getTime()) slots.push({ start: new Date(t), end: new Date(t + input.minutes * 60_000) });
    }
    if (slots.length > MAX_SLOTS) return { error: `São mais de ${MAX_SLOTS} horários. Escolha um período menor.` };
  }
  if (slots.length === 0) return { error: "Nenhum horário novo cabe nessa escolha. Confira os dias e as horas." };
  return { slots, holidays };
}

export function parseSlotBatch(body: unknown) {
  const b = (body ?? {}) as Record<string, unknown>;
  const text = (v: unknown) => (typeof v === "string" ? v : "");
  const plan = planSlots({
    from: text(b.from),
    to: text(b.to) || text(b.from),
    weekdays: Array.isArray(b.weekdays) ? b.weekdays.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6) : [],
    startTime: text(b.startTime),
    endTime: text(b.endTime),
    minutes: Number(b.minutes),
    gap: Number(b.gap ?? 0),
  });
  if ("error" in plan) return plan;
  return {
    ...plan,
    jobId: text(b.jobId) || null,
    interviewer: clean(b.interviewer, 80) || null,
    location: clean(b.location, 300) || null,
  };
}

/** Um horário avulso (RH marcando ou remarcando fora dos horários abertos). */
export function parseSingleSlot(body: unknown, now = new Date()): { start: Date; end: Date } | { error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const start = isDay(b.day) && isTime(b.time) ? brInstant(b.day, b.time) : null;
  if (!start) return { error: "Informe o dia e a hora." };
  if (start <= now) return { error: "Esse horário já passou." };
  const minutes = Number(b.minutes);
  if (!SLOT_MINUTES.includes(minutes)) return { error: "Escolha a duração da entrevista." };
  return { start, end: new Date(start.getTime() + minutes * 60_000) };
}

/** Só os números do telefone, sem o 55 do país. */
export function phoneDigits(text: string): string {
  const d = text.replace(/\S+@\S+/g, "").replace(/\D/g, "");
  return d.length > 11 && d.startsWith("55") ? d.slice(2) : d;
}
export function formatPhone(digits: string): string {
  if (digits.length === 11) return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  if (digits.length === 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return digits;
}

export type GuestField = "name" | "phone" | "email";
export interface GuestData {
  name: string;
  phone: string;
  /** Contato que vai para o card: telefone e, se couber, o e-mail. */
  contact: string;
}
/** Dados do candidato na página pública (usado nos dois lados; o que vale é o do servidor). */
export function parseGuest(body: unknown): { data: GuestData } | { errors: Partial<Record<GuestField, string>> } {
  const b = (body ?? {}) as Record<string, unknown>;
  const errors: Partial<Record<GuestField, string>> = {};
  const name = clean(b.name, 120);
  if (name.replace(/[^\p{L}]/gu, "").length < 3 || !name.includes(" ")) errors.name = "Escreva seu nome e sobrenome.";
  const phone = phoneDigits(typeof b.phone === "string" ? b.phone.slice(0, 40) : "");
  if (phone.length !== 10 && phone.length !== 11) errors.phone = "Escreva o telefone com DDD.";
  const email = normalizeFieldValue("email", typeof b.email === "string" ? b.email.slice(0, 120) : "");
  if ("error" in email) errors.email = email.error;
  if (Object.keys(errors).length > 0 || "error" in email) return { errors };
  const both = [formatPhone(phone), email.value].filter(Boolean).join(" · ");
  return { data: { name, phone, contact: both.length <= 80 ? both : formatPhone(phone) } };
}

/** Primeiro nome sem acento, para reconhecer a mesma pessoa. */
export const firstNameKey = (name: string) =>
  (name.trim().split(/\s+/)[0] ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export const nameKey = (name: string) => name.trim().replace(/\s+/g, " ").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
