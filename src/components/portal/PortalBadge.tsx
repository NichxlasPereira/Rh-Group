"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { Button } from "../Button";
import { IconAlertTriangle, IconIdBadge } from "../icons";
import { Field, inputClass } from "../attendance/formControls";
import { formatDateBR } from "@/lib/format";
import {
  BADGE_REASONS,
  BADGE_REASON_LABEL,
  BADGE_STATUS_LABEL,
  BadgeReason,
  BadgeRequestItem,
  BadgeStatus,
  MAX_BADGE_NOTES,
  badgeChargeNotice,
} from "@/lib/badgeRequests";

const STATUS_STYLE: Record<BadgeStatus, string> = {
  solicitado: "bg-warn-soft text-warn",
  pronto: "bg-accent-soft text-accent-strong",
  entregue: "bg-ok-soft text-ok",
};

/** Acesso → Crachá: pedir um novo (desgaste, perda ou furto) e acompanhar os pedidos. */
export function PortalBadge({ contractType }: { contractType: string | null }) {
  const [requests, setRequests] = useState<BadgeRequestItem[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const router = useRouter();

  const load = useCallback(async () => {
    const res = await fetch("/api/portal/cracha", { cache: "no-store" });
    if (res.status === 401) return router.replace("/portal/entrar");
    if (!res.ok) return setLoadError(true);
    setLoadError(false);
    setRequests(await res.json());
  }, [router]);

  useEffect(() => {
    // Busca dos pedidos ao abrir a seção.
    load().catch(() => setLoadError(true));
  }, [load]);

  const open = requests?.find((r) => r.status !== "entregue") ?? null;
  const past = requests?.filter((r) => r !== open) ?? [];

  return (
    <li className="flex flex-col gap-4 rounded-[16px] border border-border bg-surface p-5">
      <div className="flex items-start gap-3.5">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[12px] bg-accent text-accent-ink">
          <IconIdBadge className="h-6 w-6" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 leading-tight">
          <span className="font-display text-lg font-semibold text-ink">Crachá</span>
          <span className="text-xs text-muted">Seu crachá de acesso ao escritório</span>
        </span>
      </div>

      {loadError ? (
        <p className="rounded-[12px] bg-surface-2 px-4 py-3 text-sm text-muted">Não foi possível carregar seus pedidos. Recarregue a página.</p>
      ) : requests === null ? (
        <span className="rh-skeleton h-12 rounded-[12px]" />
      ) : open ? (
        <OpenRequest request={open} />
      ) : formOpen ? (
        <BadgeForm
          contractType={contractType}
          onCancel={() => setFormOpen(false)}
          onSent={async () => {
            setFormOpen(false);
            await load();
          }}
        />
      ) : (
        <>
          <p className="text-sm leading-relaxed text-ink">
            O crachá está gasto, foi perdido ou furtado? Peça um novo por aqui: o RH recebe o pedido e avisa quando estiver pronto
            para retirar.
          </p>
          <Button type="button" onClick={() => setFormOpen(true)} className="h-12 w-full !rounded-[12px] text-[15px] sm:h-auto sm:w-auto sm:self-start sm:!rounded-full sm:text-sm">
            Solicitar novo crachá
          </Button>
        </>
      )}

      {past.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-border pt-3">
          <h3 className="text-[12px] font-bold uppercase tracking-[0.08em] text-muted">Pedidos anteriores</h3>
          <ul className="flex flex-col gap-1.5">
            {past.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 text-xs text-muted">
                <span>
                  {BADGE_REASON_LABEL[r.reason]} · pedido em {formatDateBR(r.createdAt)}
                </span>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${STATUS_STYLE[r.status]}`}>
                  {BADGE_STATUS_LABEL[r.status]}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </li>
  );
}

function OpenRequest({ request: r }: { request: BadgeRequestItem }) {
  return (
    <div className="flex flex-col gap-2 rounded-[12px] border border-border bg-surface-2 px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="text-[14px] font-bold text-ink">Pedido de novo crachá</span>
          <span className="text-xs text-muted">
            {BADGE_REASON_LABEL[r.reason]} · pedido em {formatDateBR(r.createdAt)}
          </span>
        </span>
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${STATUS_STYLE[r.status]}`}>
          {BADGE_STATUS_LABEL[r.status]}
        </span>
      </div>
      <p className="text-xs leading-relaxed text-muted">
        {r.status === "pronto"
          ? "Seu crachá novo está pronto. Retire com o RH."
          : "O RH recebeu o pedido. Quando o crachá estiver pronto para retirar, a situação muda aqui."}
      </p>
      {r.notes && <p className="whitespace-pre-line text-xs leading-relaxed text-ink [overflow-wrap:anywhere]">{r.notes}</p>}
    </div>
  );
}

function BadgeForm({
  contractType,
  onCancel,
  onSent,
}: {
  contractType: string | null;
  onCancel: () => void;
  onSent: () => Promise<void> | void;
}) {
  const [reason, setReason] = useState<BadgeReason | "">("");
  const [ack, setAck] = useState(false);
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<{ reason?: string; ack?: string; form?: string }>({});
  const [submitting, setSubmitting] = useState(false);
  const router = useRouter();

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const errs: typeof errors = {};
    if (!reason) errs.reason = "Escolha o motivo.";
    if (reason === "perda" && !ack) errs.ack = "Confirme que está ciente do desconto.";
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSubmitting(true);
    try {
      const res = await fetch("/api/portal/cracha", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason, notes, chargeAcknowledged: reason === "perda" ? ack : false }),
      });
      if (res.status === 401) return router.replace("/portal/entrar");
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setErrors({ form: body.error || "Não foi possível enviar o pedido." });
        return;
      }
      toast.success("Pedido enviado. O RH foi avisado.");
      await onSent();
    } catch {
      setErrors({ form: "Sem conexão. Tente de novo." });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} aria-label="Solicitar novo crachá" className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-1.5 text-sm">
        <legend className="mb-1.5 font-medium text-ink">Motivo</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {BADGE_REASONS.map((r) => (
            <label
              key={r.key}
              className={`flex cursor-pointer flex-col gap-0.5 rounded-[12px] border px-3 py-2.5 leading-tight transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent ${
                reason === r.key ? "border-accent bg-accent-soft" : errors.reason ? "border-critical bg-surface" : "border-border bg-surface hover:bg-surface-2"
              }`}
            >
              <input
                type="radio"
                name="reason"
                value={r.key}
                checked={reason === r.key}
                onChange={() => {
                  setReason(r.key);
                  setErrors((er) => ({ ...er, reason: undefined, ack: undefined }));
                }}
                className="sr-only"
              />
              <span className="text-[14px] font-bold text-ink">{r.label}</span>
              <span className="text-[11px] text-muted">{r.hint}</span>
            </label>
          ))}
        </div>
        {errors.reason && <span className="text-xs text-critical">{errors.reason}</span>}
      </fieldset>

      {reason === "perda" && (
        <div className="flex flex-col gap-3 rounded-[12px] border border-warn/40 bg-warn-soft px-4 py-3">
          <p className="flex items-start gap-2 text-sm leading-relaxed text-ink">
            <IconAlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
            <span>{badgeChargeNotice(contractType)}</span>
          </p>
          <label className="flex cursor-pointer items-start gap-2.5 text-sm font-medium text-ink">
            <input
              type="checkbox"
              checked={ack}
              onChange={(e) => {
                setAck(e.target.checked);
                setErrors((er) => ({ ...er, ack: undefined }));
              }}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]"
            />
            Estou ciente do desconto e quero solicitar um novo crachá.
          </label>
          {errors.ack && <span className="text-xs text-critical">{errors.ack}</span>}
        </div>
      )}

      <Field label="Observação (opcional)">
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          maxLength={MAX_BADGE_NOTES}
          placeholder={reason === "furto" ? "Se quiser, conte quando e onde aconteceu." : "Algo que o RH precise saber?"}
          className={inputClass(false) + " resize-y text-base"}
        />
      </Field>

      {errors.form && <p className="rounded-[12px] bg-critical-soft px-3.5 py-2.5 text-sm text-critical">{errors.form}</p>}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="ghost" onClick={onCancel} disabled={submitting} className="h-12 !rounded-[12px] sm:h-auto sm:!rounded-full">
          Cancelar
        </Button>
        <Button type="submit" disabled={submitting} className="h-12 !rounded-[12px] text-[15px] sm:h-auto sm:!rounded-full sm:text-sm">
          {submitting ? "Enviando..." : "Solicitar novo crachá"}
        </Button>
      </div>
    </form>
  );
}
