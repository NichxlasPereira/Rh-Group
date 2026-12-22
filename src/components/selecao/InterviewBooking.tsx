"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { CandidateShell } from "../admission/CandidateShell";
import { BrandDot } from "../brand";
import { IconAlertTriangle, IconCalendar, IconCheckCircle, IconShield } from "../icons";
import { GuestField, PublicBooking, PublicInterviews, brDay, brTime, longDay, parseGuest } from "@/lib/interviews";

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const WEEKDAYS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

/** Código só deste navegador: com ele a pessoa revê o próprio agendamento ao abrir o link de novo. */
const codeKey = (token: string) => `cffgroup:entrevista:${token}`;
function readCode(token: string): string | null {
  try {
    return localStorage.getItem(codeKey(token));
  } catch {
    return null;
  }
}
function newCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

const FIELDS: { key: GuestField; label: string; type: string; autoComplete: string; placeholder?: string; optional?: boolean }[] = [
  { key: "name", label: "Nome completo", type: "text", autoComplete: "name" },
  { key: "phone", label: "Telefone com DDD", type: "tel", autoComplete: "tel", placeholder: "(11) 99999-9999" },
  { key: "email", label: "E-mail", type: "email", autoComplete: "email", optional: true },
];

/** Página do candidato: escolhe um horário livre e deixa nome e telefone. */
export function InterviewBooking({ token }: { token: string }) {
  const [data, setData] = useState<PublicInterviews | null>(null);
  const [error, setError] = useState<string>();
  const [day, setDay] = useState("");
  const [slotId, setSlotId] = useState("");
  const [values, setValues] = useState<Record<GuestField, string>>({ name: "", phone: "", email: "" });
  const [errors, setErrors] = useState<Partial<Record<GuestField, string>>>({});
  const [code, setCode] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    try {
      const saved = readCode(token);
      const res = await fetch(`/api/entrevista/${token}`, { cache: "no-store", headers: saved ? { "x-agendamento": saved } : undefined });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) return setError(body.error || "Não foi possível abrir este link.");
      setError(undefined);
      setData(body);
    } catch {
      setError("Sem conexão. Confira a internet e recarregue a página.");
    }
  }, [token]);
  useEffect(() => {
    void load();
  }, [load]);

  const days = useMemo(() => {
    const map = new Map<string, PublicInterviews["slots"]>();
    for (const s of data?.slots ?? []) map.set(brDay(s.start), [...(map.get(brDay(s.start)) ?? []), s]);
    return map;
  }, [data]);
  const currentDay = days.has(day) ? day : (days.keys().next().value ?? "");
  const slot = data?.slots.find((s) => s.id === slotId) ?? null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!slot) return void toast.error("Escolha um horário.");
    const guest = parseGuest(values);
    const found = "errors" in guest ? guest.errors : {};
    setErrors(found);
    const invalid = FIELDS.find((f) => found[f.key]);
    if (invalid) return document.getElementById(`campo-${invalid.key}`)?.focus();

    // Guardado antes de enviar: se a resposta se perder no caminho, o agendamento é reconhecido.
    const mine = code ?? newCode();
    setCode(mine);
    try {
      localStorage.setItem(codeKey(token), mine);
    } catch {}
    setSending(true);
    try {
      const res = await fetch(`/api/entrevista/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...values, slotId: slot.id, code: mine }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.dismiss();
        setData((d) => d && { ...d, booking: body.booking as PublicBooking });
        window.scrollTo({ top: 0 });
        return;
      }
      setErrors(body.fields ?? {});
      toast.error(body.error || "Não foi possível agendar.");
      if (res.status === 409) {
        setSlotId("");
        await load();
      }
    } catch {
      toast.error("Sem conexão. Tente de novo.");
    } finally {
      setSending(false);
    }
  }

  if (error || !data) {
    return (
      <CandidateShell label="Agendar entrevista">
        {error ? (
          <div role="alert" className="flex gap-3 rounded-[14px] border border-warn bg-warn-soft p-4 text-sm text-ink">
            <IconAlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warn" />
            <p>{error}</p>
          </div>
        ) : (
          <p className="py-16 text-center text-sm text-muted">Carregando...</p>
        )}
      </CandidateShell>
    );
  }

  const { booking } = data;
  if (booking && !booking.canceled) {
    return (
      <CandidateShell label="Agendar entrevista" tag={data.title}>
        <Confirmed booking={booking} />
      </CandidateShell>
    );
  }

  return (
    <CandidateShell label="Agendar entrevista" tag={data.title}>
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-[32px] font-semibold uppercase leading-tight tracking-[0.01em] text-ink">
          Escolha o horário
          <BrandDot className="ml-1 h-2.5 w-2.5 align-baseline" />
        </h1>
        <p className="text-sm text-muted">Escolha o dia e a hora da sua entrevista e deixe seus dados. Os horários são de Brasília.</p>
      </div>

      {booking?.canceled && (
        <div className="flex gap-3 rounded-[14px] border border-warn bg-warn-soft p-4 text-sm text-ink">
          <IconAlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warn" />
          <p>
            Sua entrevista de {longDay(brDay(booking.start)).toLowerCase()}, às {brTime(booking.start)}, foi cancelada pelo RH.
            {data.slots.length > 0 && " Se quiser, escolha outro horário."}
          </p>
        </div>
      )}

      {data.slots.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-[14px] border border-border bg-surface px-6 py-12 text-center">
          <IconCalendar className="h-7 w-7 text-muted" />
          <p className="font-medium text-ink">Nenhum horário livre agora</p>
          <p className="max-w-sm text-sm text-muted">Fale com o RH da CFFGROUP ou abra este link de novo mais tarde.</p>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="flex flex-col gap-5">
          <section aria-label="Dia" className="flex flex-col gap-3 rounded-[14px] border border-border bg-surface p-4">
            <h2 className="font-display text-xl font-bold text-ink">Dia</h2>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(74px,1fr))] gap-2">
              {[...days.keys()].map((d) => {
                const on = d === currentDay;
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={on}
                    aria-label={longDay(d)}
                    onClick={() => {
                      setDay(d);
                      if (d !== currentDay) setSlotId("");
                    }}
                    className={`flex flex-col items-center rounded-[12px] border px-2 py-2.5 transition ${
                      on ? "border-ink bg-ink text-bg" : "border-border bg-surface-2 text-ink hover:border-border-strong"
                    }`}
                  >
                    <span className="text-xs font-semibold opacity-75">{WEEKDAYS[new Date(`${d}T12:00:00Z`).getUTCDay()]}</span>
                    <span className="font-display text-2xl font-bold leading-tight tabular-nums">{Number(d.slice(8))}</span>
                    <span className="text-xs font-semibold opacity-75">{MONTHS[Number(d.slice(5, 7)) - 1]}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <section aria-label="Horário" className="flex flex-col gap-3 rounded-[14px] border border-border bg-surface p-4">
            <div>
              <h2 className="font-display text-xl font-bold text-ink">Horário</h2>
              <p className="text-xs text-muted">{longDay(currentDay)}</p>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {(days.get(currentDay) ?? []).map((s) => {
                const on = s.id === slotId;
                return (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={on}
                    aria-label={`Das ${brTime(s.start)} às ${brTime(s.end)}`}
                    onClick={() => setSlotId(s.id)}
                    className={`flex flex-col items-center rounded-[12px] border px-2 py-2.5 transition ${
                      on ? "border-ink bg-ink text-bg" : "border-border bg-surface-2 text-ink hover:border-border-strong"
                    }`}
                  >
                    <span className="text-base font-bold tabular-nums">{brTime(s.start)}</span>
                    <span className="text-xs tabular-nums opacity-75">até {brTime(s.end)}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <section aria-label="Seus dados" className="flex flex-col gap-4 rounded-[14px] border border-border bg-surface p-4">
            <h2 className="font-display text-xl font-bold text-ink">Seus dados</h2>
            {FIELDS.map((f) => (
              <label key={f.key} className="flex flex-col gap-1.5 text-sm">
                <span className="font-medium text-ink">
                  {f.label}
                  {f.optional && <span className="ml-1.5 text-xs font-normal text-muted">(opcional)</span>}
                </span>
                <input
                  id={`campo-${f.key}`}
                  type={f.type}
                  autoComplete={f.autoComplete}
                  placeholder={f.placeholder}
                  maxLength={120}
                  value={values[f.key]}
                  aria-invalid={!!errors[f.key]}
                  onChange={(e) => {
                    setValues((v) => ({ ...v, [f.key]: e.target.value }));
                    setErrors((errs) => ({ ...errs, [f.key]: undefined }));
                  }}
                  className={`w-full rounded-[10px] border bg-surface-2 px-3 py-2.5 text-base text-ink placeholder:text-muted focus:outline-none ${
                    errors[f.key] ? "border-critical" : "border-border focus:border-accent"
                  }`}
                />
                {errors[f.key] && <span className="text-xs text-critical">{errors[f.key]}</span>}
              </label>
            ))}
            <p className="flex gap-2.5 text-xs leading-relaxed text-muted">
              <IconShield className="mt-0.5 h-4 w-4 shrink-0 text-accent-strong" />
              <span>Usamos seus dados só neste processo seletivo, e só o RH da CFFGROUP tem acesso a eles (LGPD).</span>
            </p>
          </section>

          <div className="sticky bottom-0 z-10 -mx-4 flex flex-col gap-2 border-t border-border bg-bg/95 px-4 pb-5 pt-3 backdrop-blur">
            <p aria-live="polite" className="text-center text-xs text-muted">
              {slot ? `${longDay(brDay(slot.start))}, às ${brTime(slot.start)}` : "Escolha um horário"}
            </p>
            <button
              type="submit"
              disabled={sending || !slot}
              className="rounded-[12px] bg-accent px-4 py-3.5 text-base font-bold text-accent-ink transition hover:brightness-110 disabled:opacity-60"
            >
              {sending ? "Confirmando..." : "Confirmar entrevista"}
            </button>
          </div>
        </form>
      )}
    </CandidateShell>
  );
}

function Confirmed({ booking }: { booking: PublicBooking }) {
  const past = Date.parse(booking.end ?? booking.start) < Date.now();
  const isUrl = /^https?:\/\/\S+$/i.test(booking.location ?? "");
  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-[32px] font-semibold uppercase leading-tight tracking-[0.01em] text-ink">
          {past ? "Encerrada" : "Tudo certo"}
          <BrandDot className="ml-1 h-2.5 w-2.5 align-baseline" />
        </h1>
        <p className="text-sm text-muted">
          {past
            ? "O horário desta entrevista já passou."
            : "Sua entrevista está marcada. Anote o dia e a hora: se o RH mudar algo, este mesmo link mostra o horário novo."}
        </p>
      </div>
      <div className="flex gap-4 rounded-[14px] border border-border bg-surface p-5">
        <IconCheckCircle className="mt-1 h-6 w-6 shrink-0 text-ok" />
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-lg font-bold text-ink">{longDay(brDay(booking.start))}</p>
          <p className="text-base tabular-nums text-ink">
            {brTime(booking.start)}
            {booking.end && ` às ${brTime(booking.end)}`} <span className="text-sm text-muted">(horário de Brasília)</span>
          </p>
          {booking.location && (
            <p className="mt-2 break-words text-sm text-ink">
              {isUrl ? (
                <a href={booking.location} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-2">
                  {booking.location}
                </a>
              ) : (
                booking.location
              )}
            </p>
          )}
        </div>
      </div>
      <p className="text-center text-sm text-muted">Precisa mudar ou cancelar? Fale com o RH da CFFGROUP.</p>
    </>
  );
}
