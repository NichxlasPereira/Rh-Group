"use client";

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { IconLock } from "../icons";
import { ServiceClosingInfo, monthBusinessDays, monthLabel } from "@/lib/serviceGaps";
import { todayInputValue } from "@/lib/format";

interface Row {
  id: string;
  name: string;
  department: string | null;
  active: boolean;
  computedDays: number;
  closing: ServiceClosingInfo | null;
}

/**
 * Relatórios: fechamento do mês dos prestadores PJ. Mostra quantos dias úteis cada um
 * ficou sem prestar o serviço e deixa fechar o mês (a quantidade vai para o desconto
 * na nota fiscal). Ajustes e reabertura ficam na ficha do prestador.
 */
export function ServiceMonthReport({ month, onOpen }: { month: string; onOpen: (employeeId: string) => void }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/frequencia/relatorios/prestacao?mes=${month}`);
    setRows(res.ok ? await res.json() : []);
  }, [month]);
  useEffect(() => {
    setRows(null);
    load();
  }, [load]);

  async function close(r: Row) {
    setBusy(r.id);
    try {
      const res = await fetch(`/api/employees/${r.id}/prestacao/fechamento`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ month, days: r.computedDays }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) toast.error(data?.error ?? "Não foi possível fechar.");
      else toast.success(`${r.name}: ${r.computedDays} dia(s) para desconto.`);
      await load();
    } finally {
      setBusy(null);
    }
  }

  if (rows && rows.length === 0) return null;
  const open = rows?.filter((r) => !r.closing).length ?? 0;
  const canClose = month <= todayInputValue().slice(0, 7);

  return (
    <section aria-label="Prestadores PJ: fechamento do mês" className="flex flex-col gap-3.5 rounded-[16px] neon-cinza border bg-surface p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="font-display text-[17px] font-semibold uppercase tracking-[0.06em] text-ink">Prestadores PJ · fechamento do mês</h2>
        <span className="text-xs text-muted">
          {monthLabel(month, true)} · {monthBusinessDays(month)} dias úteis
          {rows ? ` · ${open ? `${open} em aberto` : "todos fechados"}` : ""}
        </span>
      </div>
      {rows === null ? (
        <p className="text-sm text-muted">Carregando…</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-[13px]">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted">
                <th className="py-2 pr-3 font-semibold">Prestador</th>
                <th className="py-2 pr-3 font-semibold">Empresa</th>
                <th className="py-2 pr-3 text-right font-semibold">Dias sem prestação</th>
                <th className="py-2 pr-3 text-right font-semibold">Desconto registrado</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-border last:border-0">
                  <td className="py-2.5 pr-3">
                    <button type="button" onClick={() => onOpen(r.id)} className="font-semibold text-ink underline-offset-2 hover:underline">
                      {r.name}
                    </button>
                    {!r.active && <span className="ml-1.5 text-xs text-muted">(contrato encerrado)</span>}
                  </td>
                  <td className="py-2.5 pr-3 text-muted">{r.department ?? "—"}</td>
                  <td className="py-2.5 pr-3 text-right font-mono text-ink">{r.computedDays}</td>
                  <td className="py-2.5 pr-3 text-right">
                    {r.closing ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-ink">
                        <IconLock className="h-3.5 w-3.5 text-muted" />
                        {r.closing.days} dia(s)
                      </span>
                    ) : (
                      <span className="text-xs font-bold text-warn">Mês aberto</span>
                    )}
                  </td>
                  <td className="py-2.5 text-right">
                    {!r.closing && canClose && (
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={() => close(r)}
                        className="rounded-[8px] border border-border-strong px-2.5 py-1 text-xs font-bold text-ink transition hover:bg-surface-2 disabled:opacity-50"
                      >
                        Fechar com {r.computedDays}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-muted">
        Dias úteis (seg. a sex., fora feriados) registrados na ficha de cada prestador. Para ajustar a quantidade ou reabrir um mês, abra a ficha.
      </p>
    </section>
  );
}
