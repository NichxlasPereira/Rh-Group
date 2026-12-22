/**
 * Entrevistas dos processos seletivos: horários abertos pelo RH, links públicos e agendamentos.
 * No banco, os horários são instantes (UTC). Para todo mundo, na tela e na validação, valem o
 * dia e a hora de Brasília, seja qual for o fuso do servidor ou do computador.
 */
import { addDays } from "./calendar";
import type { Stage } from "./selecao";

export const TIME_ZONE = "America/Sao_Paulo";

/** O candidato não pega um horário que começa em menos de uma hora. */
export const MIN_NOTICE_MS = 60 * 60 * 1000;
/** O candidato vê os horários das próximas duas semanas. */
export const WINDOW_DAYS = 14;
/** Só para saber quando a entrevista já passou: a duração não aparece em lugar nenhum. */
export const INTERVIEW_MINUTES = 30;
/** Limite de horários criados de uma vez (dias × horas). */
export const MAX_NEW_TIMES = 100;
export const ALL_JOBS = "Todas as vagas abertas";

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
  /** Nasceu de um horário semanal (senão, foi marcado numa data avulsa). */
  weekly: boolean;
  booking: InterviewInfo | null;
}

/** Horário que se repete toda semana. */
export interface WeeklyInfo {
  id: string;
  /** 0 = domingo ... 6 = sábado. */
  weekday: number;
  time: string;
  jobId: string | null;
  jobTitle: string | null;
  location: string | null;
  /** Falso quando a vaga está pausada ou fechada: o candidato não vê o horário. */
  offered: boolean;
}

/** Link com validade, de antes do link permanente: continua abrindo até vencer. */
export interface OldLinkInfo {
  id: string;
  title: string;
  jobTitle: string | null;
  expiresAt: string;
}

export interface InterviewsData {
  slots: SlotInfo[];
  weekly: WeeklyInfo[];
  /** Fim do endereço permanente: /entrevista/<linkToken>. */
  linkToken: string;
  oldLinks: OldLinkInfo[];
  /** Último dia que o candidato vê hoje. */
  until: string;
  /** Feriados e recessos até lá: sem horários. */
  closed: { day: string; title: string }[];
}

/** O que a página pública recebe: nada de outros candidatos nem de dados internos do RH. */
export interface PublicInterviews {
  /** Vagas com horário livre. Vazio = não há vaga para escolher. */
  jobs: { id: string; title: string }[];
  /** Sem jobId, o horário serve para qualquer vaga. */
  slots: { id: string; start: string; jobId: string | null; online: boolean }[];
  booking: PublicBooking | null;
}
export interface PublicBooking {
  start: string;
  end: string | null;
  jobTitle: string | null;
  location: string | null;
  canceled: boolean;
}

/** Online quando o local é um endereço de chamada; senão, presencial. */
export const isOnline = (location: string | null | undefined) => /^https?:\/\/\S+$/i.test(location ?? "");
export const placeLabel = (location: string | null | undefined) => (isOnline(location) ? "Online" : "Presencial");

// ---------------------------------------------------------------- validação

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");

/** Presencial ou online: { online, meetUrl }. O link da chamada é obrigatório no online. */
export function parsePlace(body: unknown): { location: string | null } | { error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  if (b.online !== true) return { location: null };
  const raw = typeof b.meetUrl === "string" ? b.meetUrl.trim() : "";
  if (!raw) return { error: "Cole o link do Meet." };
  const bad = { error: "O link do Meet não parece certo. Exemplo: https://meet.google.com/abc-defg-hij" };
  if (raw.length > 300 || /\s/.test(raw)) return bad;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`);
    if (url.protocol !== "https:" || !url.hostname.includes(".") || url.username || url.password) return bad;
    return { location: url.href };
  } catch {
    return bad;
  }
}

/** Horários da semana: { weekdays, times, jobId, online, meetUrl }. */
export function parseWeekly(body: unknown): { entries: { weekday: number; time: string }[]; jobId: string | null; location: string | null } | { error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const weekdays = [...new Set(Array.isArray(b.weekdays) ? b.weekdays : [])].filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6);
  const times = [...new Set(Array.isArray(b.times) ? b.times : [])].filter(isTime).sort();
  if (!weekdays.length) return { error: "Escolha pelo menos um dia da semana." };
  if (!times.length) return { error: "Informe pelo menos uma hora." };
  if (weekdays.length * times.length > MAX_NEW_TIMES) return { error: `São mais de ${MAX_NEW_TIMES} horários de uma vez. Adicione menos.` };
  const place = parsePlace(b);
  if ("error" in place) return place;
  return {
    entries: weekdays.flatMap((weekday) => times.map((time) => ({ weekday, time }))),
    jobId: (typeof b.jobId === "string" && b.jobId) || null,
    location: place.location,
  };
}

/** Datas dos horários semanais entre dois dias, sem os dias fechados nem o que já passou. */
export function weeklyDates<T extends { weekday: number; time: string }>(rules: T[], from: string, to: string, closed: Set<string>, now: Date) {
  const list: { rule: T; start: Date }[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) {
    if (closed.has(day)) continue;
    for (const rule of rules) {
      if (rule.weekday !== weekdayOf(day)) continue;
      const start = brInstant(day, rule.time);
      if (start && start > now) list.push({ rule, start });
    }
  }
  return list;
}
export const interviewEnd = (start: Date) => new Date(start.getTime() + INTERVIEW_MINUTES * 60_000);

/** Um horário avulso (RH marcando ou remarcando fora dos horários da semana). */
export function parseSingleSlot(body: unknown, now = new Date()): { start: Date; end: Date } | { error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const start = isDay(b.day) && isTime(b.time) ? brInstant(b.day, b.time) : null;
  if (!start) return { error: "Informe o dia e a hora." };
  if (start <= now) return { error: "Esse horário já passou." };
  return { start, end: interviewEnd(start) };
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

export type GuestField = "name" | "phone";
export interface GuestData {
  name: string;
  phone: string;
  /** Contato que vai para o card. */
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
  if (Object.keys(errors).length > 0) return { errors };
  return { data: { name, phone, contact: formatPhone(phone) } };
}

/** Primeiro nome sem acento, para reconhecer a mesma pessoa. */
export const firstNameKey = (name: string) =>
  (name.trim().split(/\s+/)[0] ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export const nameKey = (name: string) => name.trim().replace(/\s+/g, " ").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
