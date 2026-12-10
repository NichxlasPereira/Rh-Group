"use client";

import { FormEvent, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { Button } from "../Button";
import { IconPaperclip, IconX } from "../icons";
import { Field, inputClass } from "../attendance/formControls";
import { Select } from "../Select";
import { MAX_ATTACHMENT_MB, formatFileSize } from "@/lib/attendance";
import { formatDateBR } from "@/lib/format";
import {
  ItTicket,
  MAX_TICKET_DESCRIPTION,
  MAX_TICKET_FILES,
  MAX_TICKET_SUBJECT,
  TICKET_ACCEPT,
  TICKET_CATEGORIES,
  TICKET_STATUS_LABEL,
  TICKET_URGENCIES,
  TICKET_URGENCY_LABEL,
  TicketStatus,
  TicketUrgency,
  ticketCategoryLabel,
} from "@/lib/itTickets";

export const TICKET_STATUS_STYLE: Record<TicketStatus, string> = {
  aberto: "bg-warn-soft text-warn",
  andamento: "bg-accent-soft text-accent-strong",
  resolvido: "bg-ok-soft text-ok",
};

interface PortalTicketsProps {
  tickets: ItTicket[] | null;
  loadError: boolean;
  onSent: () => Promise<void> | void;
}

/** HelpDesk (chamados de T.I.): o formulário para abrir e, ao lado, os chamados da pessoa com a situação e a resposta. */
export function PortalTickets({ tickets, loadError, onSent }: PortalTicketsProps) {
  return (
    <div className="flex flex-col gap-8 lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-start lg:gap-8">
      <TicketForm onSent={onSent} />
      <MyTickets tickets={tickets} loadError={loadError} />
    </div>
  );
}

function TicketForm({ onSent }: { onSent: () => Promise<void> | void }) {
  const [category, setCategory] = useState("");
  const [urgency, setUrgency] = useState<TicketUrgency>("media");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<{ category?: string; subject?: string; description?: string; files?: string; form?: string }>({});
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  function addFiles(list: FileList | null) {
    if (!list) return;
    const tooBig = Array.from(list).filter((f) => f.size > MAX_ATTACHMENT_MB * 1024 * 1024);
    setFiles((prev) => [...prev, ...Array.from(list).filter((f) => !tooBig.includes(f))].slice(0, MAX_TICKET_FILES));
    setErrors((e) => ({
      ...e,
      files: tooBig.length ? `Acima de ${MAX_ATTACHMENT_MB} MB, não adicionado: ${tooBig.map((f) => f.name).join(", ")}.` : undefined,
    }));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const errs: typeof errors = {};
    if (!category) errs.category = "Escolha a categoria.";
    if (!subject.trim()) errs.subject = "Escreva o assunto.";
    if (!description.trim()) errs.description = "Descreva o problema.";
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    const form = new FormData();
    form.append("category", category);
    form.append("urgency", urgency);
    form.append("subject", subject);
    form.append("description", description);
    for (const f of files) form.append("files", f);

    setSubmitting(true);
    try {
      const res = await fetch("/api/portal/chamados", { method: "POST", body: form });
      if (res.status === 401) return router.replace("/portal/entrar");
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setErrors({ form: body.error || "Não foi possível abrir o chamado." });
        return;
      }
      toast.success("Chamado aberto. A T.I. foi avisada.");
      setCategory("");
      setUrgency("media");
      setSubject("");
      setDescription("");
      setFiles([]);
      await onSent();
    } catch {
      setErrors({ form: "Sem conexão. Tente de novo." });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      aria-label="Abrir chamado"
      className="flex flex-col gap-5 lg:rounded-[16px] lg:border lg:border-border lg:bg-surface lg:p-6"
    >
      <h2 className="font-display text-[15px] font-semibold uppercase tracking-[0.08em] text-ink">Abrir chamado</h2>

      <Field label="Categoria" error={errors.category}>
        <Select
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setErrors((er) => ({ ...er, category: undefined }));
          }}
          className={inputClass(!!errors.category) + " h-12 text-base"}
        >
          <option value="">Escolha…</option>
          {TICKET_CATEGORIES.map((c) => (
            <option key={c.key} value={c.key}>
              {c.label}
            </option>
          ))}
        </Select>
      </Field>

      <fieldset className="flex flex-col gap-1.5 text-sm">
        <legend className="mb-1.5 font-medium text-ink">Urgência</legend>
        <div className="grid grid-cols-3 gap-2">
          {TICKET_URGENCIES.map((u) => (
            <label
              key={u.key}
              className={`flex cursor-pointer flex-col gap-0.5 rounded-[12px] border px-3 py-2.5 leading-tight transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent ${
                urgency === u.key ? "border-accent bg-accent-soft" : "border-border bg-surface hover:bg-surface-2"
              }`}
            >
              <input
                type="radio"
                name="urgency"
                value={u.key}
                checked={urgency === u.key}
                onChange={() => setUrgency(u.key)}
                className="sr-only"
              />
              <span className="text-[14px] font-bold text-ink">{u.label}</span>
              <span className="text-[11px] text-muted">{u.hint}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <Field label="Assunto" error={errors.subject}>
        <input
          value={subject}
          onChange={(e) => {
            setSubject(e.target.value);
            setErrors((er) => ({ ...er, subject: undefined }));
          }}
          maxLength={MAX_TICKET_SUBJECT}
          placeholder="Ex.: Outlook não abre"
          className={inputClass(!!errors.subject) + " h-12 text-base"}
        />
      </Field>

      <Field label="O que está acontecendo?" error={errors.description}>
        <textarea
          value={description}
          onChange={(e) => {
            setDescription(e.target.value);
            setErrors((er) => ({ ...er, description: undefined }));
          }}
          rows={5}
          maxLength={MAX_TICKET_DESCRIPTION}
          placeholder="Conte o que aconteceu, desde quando e se aparece alguma mensagem de erro."
          className={inputClass(!!errors.description) + " resize-y text-base"}
        />
      </Field>

      <div className="flex flex-col gap-2 text-sm">
        <span className="font-medium text-ink">Prints ou arquivos (opcional)</span>
        {files.map((f, i) => (
          <div key={`${f.name}-${i}`} className="flex items-center gap-3 rounded-[12px] border border-border bg-surface px-3 py-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-surface-2 font-mono text-[10.5px] font-semibold uppercase text-ink">
              {f.name.split(".").pop()?.slice(0, 4) || "arq"}
            </span>
            <span className="flex min-w-0 flex-1 flex-col leading-tight">
              <span className="truncate font-semibold text-ink">{f.name}</span>
              <span className="text-xs text-muted">{formatFileSize(f.size)}</span>
            </span>
            <button
              type="button"
              onClick={() => setFiles((prev) => prev.filter((_, j) => j !== i))}
              aria-label={`Remover ${f.name}`}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] text-muted transition hover:bg-surface-2 hover:text-critical"
            >
              <IconX className="h-4 w-4" />
            </button>
          </div>
        ))}
        {files.length < MAX_TICKET_FILES && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="flex h-12 items-center justify-center gap-2 rounded-[12px] border border-dashed border-border-strong font-semibold text-ink transition hover:bg-surface"
          >
            <IconPaperclip className="h-4 w-4" />
            {files.length === 0 ? "Anexar print ou PDF" : "Anexar outro"}
          </button>
        )}
        <input
          ref={inputRef}
          type="file"
          accept={TICKET_ACCEPT}
          multiple
          className="hidden"
          onChange={(e) => {
            addFiles(e.target.files);
            e.target.value = "";
          }}
        />
        {errors.files ? (
          <span className="text-xs text-critical">{errors.files}</span>
        ) : (
          <span className="text-xs leading-relaxed text-muted">
            Um print da tela com o erro ajuda a resolver mais rápido. Até {MAX_TICKET_FILES} arquivos de {MAX_ATTACHMENT_MB} MB.
          </span>
        )}
      </div>

      {errors.form && <p className="rounded-[12px] bg-critical-soft px-3.5 py-2.5 text-sm text-critical">{errors.form}</p>}

      <div className="flex justify-end">
        <Button type="submit" disabled={submitting} className="h-12 w-full !rounded-[12px] text-[15px] lg:h-auto lg:w-auto lg:!rounded-full lg:text-sm">
          {submitting ? "Abrindo..." : "Abrir chamado"}
        </Button>
      </div>
    </form>
  );
}

function MyTickets({ tickets, loadError }: { tickets: ItTicket[] | null; loadError: boolean }) {
  const open = tickets?.filter((t) => t.status !== "resolvido").length ?? 0;
  return (
    <section aria-label="Meus chamados" className="flex flex-col gap-2">
      <h2 className="flex items-baseline justify-between font-display text-[15px] font-semibold uppercase tracking-[0.08em] text-ink">
        Meus chamados
        {open > 0 && (
          <span className="font-sans text-xs font-semibold normal-case tracking-normal text-muted">
            {open} em aberto
          </span>
        )}
      </h2>
      {loadError ? (
        <p className="rounded-[12px] border border-border bg-surface px-4 py-3 text-sm text-muted">
          Não foi possível carregar seus chamados. Recarregue a página.
        </p>
      ) : tickets === null ? (
        <div className="flex flex-col gap-2">
          <span className="rh-skeleton h-16 rounded-[12px]" />
          <span className="rh-skeleton h-16 rounded-[12px]" />
        </div>
      ) : tickets.length === 0 ? (
        <p className="rounded-[12px] border border-dashed border-border-strong px-4 py-5 text-center text-sm text-muted">
          Você ainda não abriu nenhum chamado.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {tickets.map((t) => (
            <li key={t.id} className="flex flex-col gap-2 rounded-[12px] border border-border bg-surface px-4 py-3">
              <div className="flex items-start justify-between gap-3">
                <span className="flex min-w-0 flex-col leading-tight">
                  <span className="text-[14px] font-bold text-ink [overflow-wrap:anywhere]">{t.subject}</span>
                  <span className="text-xs text-muted">
                    {ticketCategoryLabel(t.category)} · urgência {TICKET_URGENCY_LABEL[t.urgency].toLowerCase()} · aberto em{" "}
                    {formatDateBR(t.createdAt)}
                  </span>
                </span>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${TICKET_STATUS_STYLE[t.status]}`}>
                  {TICKET_STATUS_LABEL[t.status]}
                </span>
              </div>
              <p className="line-clamp-3 whitespace-pre-line text-xs leading-relaxed text-muted [overflow-wrap:anywhere]">{t.description}</p>
              {t.response && (
                <div className="rounded-[10px] bg-surface-2 px-3 py-2 text-xs leading-relaxed text-ink">
                  <span className="font-semibold">Resposta da T.I.{t.handledBy ? ` · ${t.handledBy}` : ""}:</span>{" "}
                  <span className="whitespace-pre-line [overflow-wrap:anywhere]">{t.response}</span>
                </div>
              )}
              {t.files.length > 0 && (
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  {t.files.map((f) => (
                    <a
                      key={f.id}
                      href={`/api/portal/chamados/arquivos/${f.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex max-w-full items-center gap-1 text-xs text-muted hover:text-ink hover:underline"
                    >
                      <IconPaperclip className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{f.fileName}</span>
                      <span className="shrink-0">· {formatFileSize(f.size)}</span>
                    </a>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
