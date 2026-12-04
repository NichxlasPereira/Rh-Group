/**
 * Prestador PJ: dias em que o serviço não foi prestado. Não é "falta" (PJ não tem
 * controle de jornada): é a medição do contrato. Os dias somam no mês e, no
 * fechamento, o RH registra a quantidade que vira desconto na nota fiscal.
 * Datas sem hora são "AAAA-MM-DD" (no banco, meia-noite UTC); mês é "AAAA-MM".
 */
import { addDays, holidaysBetween } from "./calendar";

export interface ServiceGapInfo {
  id: string;
  startDate: string;
  endDate: string;
  notes: string | null;
  createdBy: string | null;
  createdAt: string;
}

export interface ServiceClosingInfo {
  id: string;
  month: string;
  /** Quantidade registrada para desconto (pode diferir do cálculo, se o RH ajustou). */
  days: number;
  /** O que o sistema calculou no fechamento. */
  computedDays: number;
  notes: string | null;
  closedBy: string | null;
  closedAt: string;
}

export interface ServiceRecord {
  gaps: ServiceGapInfo[];
  closings: ServiceClosingInfo[];
}

export const GAP_NOTES_MAX = 300;
/** Um registro cobre no máximo este período (evita lançar um ano inteiro por engano). */
export const GAP_MAX_DAYS = 62;

export const monthOf = (day: string) => day.slice(0, 7);
export const monthStart = (month: string) => `${month}-01`;
export function monthEnd(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}
export function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}
const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
/** "dezembro de 2026" ("Dezembro de 2026" com title). */
export function monthLabel(month: string, title = false): string {
  const name = MONTHS[Number(month.slice(5, 7)) - 1];
  return `${title ? name[0].toUpperCase() + name.slice(1) : name} de ${month.slice(0, 4)}`;
}

/** Dias úteis (seg. a sex., fora feriados e Carnaval) entre duas datas, inclusive. */
export function businessDays(from: string, to: string): number {
  if (to < from) return 0;
  const off = new Set(holidaysBetween(from, to).map((h) => h.day));
  let count = 0;
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
    if (weekday !== 0 && weekday !== 6 && !off.has(day)) count++;
  }
  return count;
}

/** Dias úteis do mês (base da proporção do desconto). */
export const monthBusinessDays = (month: string) => businessDays(monthStart(month), monthEnd(month));

/** Dias úteis sem prestação de um registro dentro do mês (o registro pode atravessar meses). */
export function gapDaysInMonth(gap: Pick<ServiceGapInfo, "startDate" | "endDate">, month: string): number {
  const from = gap.startDate > monthStart(month) ? gap.startDate : monthStart(month);
  const to = gap.endDate < monthEnd(month) ? gap.endDate : monthEnd(month);
  return businessDays(from, to);
}

export const gapsInMonth = (gaps: ServiceGapInfo[], month: string) =>
  gaps.filter((g) => g.startDate <= monthEnd(month) && g.endDate >= monthStart(month));

/** Total de dias úteis sem prestação no mês. */
export const monthGapDays = (gaps: ServiceGapInfo[], month: string) =>
  gapsInMonth(gaps, month).reduce((n, g) => n + gapDaysInMonth(g, month), 0);

/** Meses (AAAA-MM) que o período toca. */
export function monthsTouched(from: string, to: string): string[] {
  const out: string[] = [];
  for (let m = monthOf(from); m <= monthOf(to); m = shiftMonth(m, 1)) out.push(m);
  return out;
}

const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
function validDay(v: unknown): string | null {
  const s = typeof v === "string" ? v.trim() : "";
  const m = DAY_RE.exec(s);
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toISOString().slice(0, 10) === s ? s : null;
}

export function parseGap(body: unknown): { data: { startDate: string; endDate: string; notes: string | null } } | { error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const startDate = validDay(b.startDate);
  if (!startDate) return { error: "Informe o primeiro dia sem prestação." };
  const endDate = b.endDate ? validDay(b.endDate) : startDate;
  if (!endDate) return { error: "Data final inválida." };
  if (endDate < startDate) return { error: "A data final é antes da inicial." };
  if (Date.parse(endDate) - Date.parse(startDate) > (GAP_MAX_DAYS - 1) * 86_400_000)
    return { error: `Registre no máximo ${GAP_MAX_DAYS} dias por vez.` };
  if (businessDays(startDate, endDate) === 0) return { error: "O período não tem dia útil (só fim de semana ou feriado)." };
  const notes = typeof b.notes === "string" ? b.notes.trim().slice(0, GAP_NOTES_MAX) : "";
  return { data: { startDate, endDate, notes: notes || null } };
}

export function parseClosing(body: unknown): { data: { month: string; days: number; notes: string | null } } | { error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const month = typeof b.month === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(b.month) ? b.month : null;
  if (!month) return { error: "Mês inválido." };
  const days = Number(b.days);
  if (!Number.isInteger(days) || days < 0 || days > 31) return { error: "Informe a quantidade de dias (0 a 31)." };
  const notes = typeof b.notes === "string" ? b.notes.trim().slice(0, GAP_NOTES_MAX) : "";
  return { data: { month, days, notes: notes || null } };
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
export function toGapInfo(g: { id: string; startDate: Date; endDate: Date; notes: string | null; createdBy: string | null; createdAt: Date }): ServiceGapInfo {
  return { ...g, startDate: iso(g.startDate), endDate: iso(g.endDate), createdAt: g.createdAt.toISOString() };
}
export function toClosingInfo(c: {
  id: string;
  month: string;
  days: number;
  computedDays: number;
  notes: string | null;
  closedBy: string | null;
  closedAt: Date;
}): ServiceClosingInfo {
  return { ...c, closedAt: c.closedAt.toISOString() };
}
