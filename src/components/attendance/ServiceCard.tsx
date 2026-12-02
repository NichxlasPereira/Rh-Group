"use client";

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Button } from "../Button";
import { IconChevronLeft, IconChevronRight, IconLock, IconTrash } from "../icons";
import { Field, inputClass } from "./formControls";
import { formatDateBR, todayInputValue } from "@/lib/format";
import {
  GAP_NOTES_MAX,
  ServiceRecord,
  gapDaysInMonth,
  gapsInMonth,
  monthBusinessDays,
  monthGapDays,
  monthLabel,
  monthOf,
  monthsTouched,
  shiftMonth,
} from "@/lib/serviceGaps";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const brDay = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

/**
 * Prestação de serviços do PJ, mês a mês: o RH registra os dias em que o serviço não
 * foi prestado, o sistema soma os dias úteis e, no fechamento, a quantidade fica
 * registrada para o desconto na nota fiscal. Não é falta (PJ não tem controle de jornada).
 */
export function ServiceCard({ employeeId, active }: { employeeId: string; active: boolean }) {
  const today = todayInputValue();
  const [month, setMonth] = useState(monthOf(today));
  const [record, setRecord] = useState<ServiceRecord | null>(null);
  const [adding, setAdding] = useState(false);
  const [gap, setGap] = useState({ startDate: today, endDate: "", notes: "" });
  const [closing, setClosing] = useState<{ days: string; notes: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(`/api/employees/${employeeId}/prestacao`);
    if (res.ok) setRecord(await res.json());
  }, [employeeId]);
  useEffect(() => {
    load();
  }, [load]);

  async function send(url: string, method: string, body?: unknown): Promise<boolean> {
    setBusy(true);
    try {
      const res = await fetch(url, {
        method,
        headers: body ? { "content-type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        toast.error(data?.error ?? "Não foi possível salvar.");
        return false;
      }
      await load();
      return true;
    } finally {
      setBusy(false);
    }
  }

  const base = `/api/employees/${employeeId}/prestacao`;
  const inMonth = record ? gapsInMonth(record.gaps, month) : [];
  const computed = record ? monthGapDays(record.gaps, month) : 0;
  const closed = record?.closings.find((c) => c.month === month) ?? null;
  const workdays = monthBusinessDays(month);
  const future = month > monthOf(today);

  async function addGap() {
    const ok = await send(base, "POST", { ...gap, endDate: gap.endDate || gap.startDate });
    if (ok) {
      toast.success("Registrado.");
      setAdding(false);
      setGap({ startDate: gap.startDate, endDate: "", notes: "" });
      setMonth(monthOf(gap.startDate));
    }
  }

  async function closeMonth() {
    if (!closing) return;
    const ok = await send(`${base}/fechamento`, "POST", { month, days: Number(closing.days), notes: closing.notes });
    if (ok) {
      toast.success(`Mês fechado: ${plural(Number(closing.days), "dia", "dias")} para desconto.`);
      setClosing(null);
    }
  }

  return (
    <section aria-label="Prestação de serviços" className="flex flex-col gap-3.5 rounded-[16px] neon-cinza border bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-[17px] font-semibold uppercase tracking-[0.06em] text-ink">Prestação de serviços</h2>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Mês anterior"
            onClick={() => setMonth(shiftMonth(month, -1))}
            className="rounded-full p-1.5 text-muted transition hover:bg-surface-2 hover:text-ink"
          >
            <IconChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[140px] text-center text-[13px] font-semibold text-ink">{monthLabel(month, true)}</span>
          <button
            type="button"
            aria-label="Próximo mês"
            onClick={() => setMonth(shiftMonth(month, 1))}
            className="rounded-full p-1.5 text-muted transition hover:bg-surface-2 hover:text-ink"
          >
            <IconChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col">
          <span className="font-display text-[34px] font-semibold leading-none text-ink">{closed ? closed.days : computed}</span>
          <span className="mt-1 text-[13px] text-muted">
            {closed ? "dia(s) registrados para desconto" : "dia(s) úteis sem prestação"} · de {workdays} dias úteis no mês
          </span>
        </div>
        {closed ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-2.5 py-1 text-[11.5px] font-bold text-ink">
            <IconLock className="h-3.5 w-3.5" />
            Fechado em {formatDateBR(closed.closedAt)}
            {closed.closedBy ? ` por ${closed.closedBy}` : ""}
          </span>
        ) : (
          <span className="rounded-full bg-warn-soft px-2.5 py-1 text-[11.5px] font-bold text-warn">Mês aberto</span>
        )}
      </div>

      {closed && closed.days !== closed.computedDays && (
        <p className="text-xs text-muted">
          O sistema calculou {plural(closed.computedDays, "dia", "dias")}; o RH registrou {closed.days} no fechamento.
        </p>
      )}
      {closed?.notes && <p className="text-xs text-muted">Observação do fechamento: {closed.notes}</p>}

      {record === null ? (
        <p className="text-sm text-muted">Carregando…</p>
      ) : inMonth.length === 0 ? (
        <p className="text-sm text-muted">Nenhum dia sem prestação neste mês.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border rounded-[12px] border border-border">
          {inMonth.map((g) => {
            const days = gapDaysInMonth(g, month);
            // Registro que atravessa um mês já fechado não pode ser excluído.
            const locked = monthsTouched(g.startDate, g.endDate).some((m) => record?.closings.some((c) => c.month === m));
            return (
              <li key={g.id} className="flex items-center gap-3 px-3 py-2.5 text-[13px]">
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="font-semibold text-ink">
                    {g.startDate === g.endDate ? brDay(g.startDate) : `${brDay(g.startDate)} a ${brDay(g.endDate)}`}
                    <span className="font-normal text-muted"> · {plural(days, "dia útil", "dias úteis")}</span>
                  </span>
                  {g.notes && <span className="truncate text-xs text-muted">{g.notes}</span>}
                </div>
                {locked ? (
                  <span title="Atravessa um mês já fechado" className="p-1.5 text-muted">
                    <IconLock className="h-4 w-4" />
                  </span>
                ) : (
                  <button
                    type="button"
                    aria-label="Excluir registro"
                    disabled={busy}
                    onClick={() => send(`${base}/${g.id}`, "DELETE").then((ok) => ok && toast.success("Registro excluído."))}
                    className="rounded-full p-1.5 text-muted transition hover:bg-surface-2 hover:text-critical"
                  >
                    <IconTrash className="h-4 w-4" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {!closed && active && adding && (
        <div className="flex flex-col gap-3 rounded-[12px] border border-border p-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="De">
              <input type="date" value={gap.startDate} onChange={(e) => setGap({ ...gap, startDate: e.target.value })} className={inputClass(false)} />
            </Field>
            <Field label="Até (opcional)" hint="Vazio: um dia só.">
              <input type="date" value={gap.endDate} min={gap.startDate} onChange={(e) => setGap({ ...gap, endDate: e.target.value })} className={inputClass(false)} />
            </Field>
          </div>
          <Field label="Observação (opcional)">
            <input
              value={gap.notes}
              maxLength={GAP_NOTES_MAX}
              placeholder="Ex.: serviço não prestado, combinado com o prestador"
              onChange={(e) => setGap({ ...gap, notes: e.target.value })}
              className={inputClass(false)}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" type="button" onClick={() => setAdding(false)} className="!py-2">
              Cancelar
            </Button>
            <Button type="button" disabled={busy || !gap.startDate} onClick={addGap} className="!py-2">
              Registrar
            </Button>
          </div>
        </div>
      )}

      {!closed && closing && (
        <div className="flex flex-col gap-3 rounded-[12px] border border-border p-3">
          <Field
            label={`Dias para desconto em ${monthLabel(month)}`}
            hint={`Calculado: ${plural(computed, "dia útil", "dias úteis")}. Ajuste se o combinado com o prestador for outro.`}
          >
            <input
              type="number"
              min={0}
              max={31}
              value={closing.days}
              onChange={(e) => setClosing({ ...closing, days: e.target.value })}
              className={`${inputClass(false)} sm:max-w-[140px]`}
            />
          </Field>
          <Field label="Observação (opcional)">
            <input
              value={closing.notes}
              maxLength={GAP_NOTES_MAX}
              onChange={(e) => setClosing({ ...closing, notes: e.target.value })}
              className={inputClass(false)}
            />
          </Field>
          <p className="text-xs text-muted">Com o mês fechado, os dias dele não mudam mais (dá para reabrir se precisar corrigir).</p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" type="button" onClick={() => setClosing(null)} className="!py-2">
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={busy || closing.days === "" || Number(closing.days) < 0 || Number(closing.days) > 31}
              onClick={closeMonth}
              className="!py-2"
            >
              Fechar mês
            </Button>
          </div>
        </div>
      )}

      {!adding && !closing && (
        <div className="flex flex-wrap gap-2">
          {!closed && active && (
            <button
              type="button"
              onClick={() => {
                setGap({ startDate: month === monthOf(today) ? today : `${month}-01`, endDate: "", notes: "" });
                setAdding(true);
              }}
              className="h-10 flex-1 rounded-[10px] border border-border-strong px-3 text-[13px] font-bold text-ink transition hover:bg-surface-2"
            >
              Registrar dia sem prestação
            </button>
          )}
          {!closed && !future && (
            <button
              type="button"
              onClick={() => setClosing({ days: String(computed), notes: "" })}
              className="h-10 flex-1 rounded-[10px] bg-ink px-3 text-[13px] font-bold text-bg transition hover:opacity-85"
            >
              Fechar mês
            </button>
          )}
          {closed && (
            <button
              type="button"
              disabled={busy}
              onClick={() => send(`${base}/fechamento?mes=${month}`, "DELETE").then((ok) => ok && toast.success("Mês reaberto."))}
              className="text-[12.5px] font-semibold text-muted underline-offset-2 hover:text-ink hover:underline"
            >
              Reabrir mês
            </button>
          )}
        </div>
      )}

      <p className="text-xs text-muted">
        Não é falta: prestador PJ não tem controle de jornada. Registre os dias em que o serviço não foi prestado; no fechamento do mês, a
        quantidade fica registrada para o desconto na nota fiscal.
      </p>
    </section>
  );
}
