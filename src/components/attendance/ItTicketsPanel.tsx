"use client";

import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { Modal } from "../Modal";
import { Button } from "../Button";
import { Select } from "../Select";
import { IconAlertTriangle, IconBell, IconLaptop, IconPaperclip, IconSearch, IconX } from "../icons";
import { EmptyState, Field, SkeletonRows, inputClass } from "./formControls";
import {
  ItTicketRow,
  MAX_TICKET_RESPONSE,
  TICKET_STATUSES,
  TICKET_STATUS_LABEL,
  TICKET_URGENCY_LABEL,
  TicketRecipient,
  TicketStatus,
  TicketUrgency,
  ticketCategoryLabel,
} from "@/lib/itTickets";
import { formatDateBR } from "@/lib/format";
import { formatFileSize } from "@/lib/attendance";

const STATUS_STYLE: Record<TicketStatus, string> = {
  aberto: "bg-warn-soft text-warn",
  andamento: "bg-accent-soft text-accent-strong",
  resolvido: "bg-ok-soft text-ok",
};

const URGENCY_STYLE: Record<TicketUrgency, string> = {
  baixa: "text-muted",
  media: "text-warn",
  alta: "text-critical",
};

type Filter = "pendentes" | TicketStatus | "todos";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "pendentes", label: "Pendentes" },
  { key: "aberto", label: "Abertos" },
  { key: "andamento", label: "Em andamento" },
  { key: "resolvido", label: "Resolvidos" },
  { key: "todos", label: "Todos" },
];

const URGENCY_ORDER: Record<TicketUrgency, number> = { alta: 0, media: 1, baixa: 2 };

async function send(url: string, method: string, body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Erro inesperado.");
  return data;
}

interface ItTicketsPanelProps {
  tickets: ItTicketRow[] | null;
  onChanged: () => Promise<void> | void;
  isAdmin: boolean;
}

/** Chamados de T.I. abertos pelo portal: quem atende muda a situação e responde ao colaborador. */
export function ItTicketsPanel({ tickets, onChanged, isAdmin }: ItTicketsPanelProps) {
  const [filter, setFilter] = useState<Filter>("pendentes");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<ItTicketRow | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [configOpen, setConfigOpen] = useState(false);
  const [recipients, setRecipients] = useState<TicketRecipient[] | null>(null);

  const loadConfig = () =>
    send("/api/chamados/config", "GET")
      .then((c: { recipients: TicketRecipient[] }) => setRecipients(c.recipients))
      .catch(() => setRecipients([]));

  useEffect(() => {
    void loadConfig();
  }, []);

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { pendentes: 0, aberto: 0, andamento: 0, resolvido: 0, todos: 0 };
    for (const t of tickets ?? []) {
      c[t.status] += 1;
      if (t.status !== "resolvido") c.pendentes += 1;
      c.todos += 1;
    }
    return c;
  }, [tickets]);

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rows = (tickets ?? []).filter(
      (t) =>
        (filter === "todos" || (filter === "pendentes" ? t.status !== "resolvido" : t.status === filter)) &&
        (!q ||
          t.employeeName.toLowerCase().includes(q) ||
          (t.employeeDepartment ?? "").toLowerCase().includes(q) ||
          t.subject.toLowerCase().includes(q))
    );
    // Pendentes: os mais urgentes primeiro; dentro da mesma urgência, os mais antigos.
    if (filter === "pendentes" || filter === "aberto" || filter === "andamento") {
      rows.sort((a, b) => URGENCY_ORDER[a.urgency] - URGENCY_ORDER[b.urgency] || a.createdAt.localeCompare(b.createdAt));
    }
    return rows;
  }, [tickets, filter, search]);

  async function update(ticket: ItTicketRow, status: TicketStatus, response: string | null) {
    setBusyId(ticket.id);
    try {
      await send(`/api/chamados/${ticket.id}`, "PATCH", { status, response });
      await onChanged();
      toast.success(status === "resolvido" ? "Chamado resolvido." : status === "andamento" ? "Chamado em andamento." : "Chamado atualizado.");
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro inesperado.");
      return false;
    } finally {
      setBusyId(null);
    }
  }

  async function resend(ticket: ItTicketRow) {
    setBusyId(ticket.id);
    try {
      const r = await send(`/api/chamados/${ticket.id}`, "PATCH", { resendSlack: true });
      await onChanged();
      if (r.ok) toast.success("Aviso enviado no Slack.");
      else toast.error(r.slackError || "O aviso não saiu.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro inesperado.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div role="tablist" aria-label="Situação" className="flex flex-wrap gap-1 rounded-[12px] border border-border bg-surface p-1">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              role="tab"
              aria-selected={filter === f.key}
              onClick={() => setFilter(f.key)}
              className={`flex items-center gap-1.5 rounded-[9px] px-3 py-1.5 text-[13px] font-semibold transition ${
                filter === f.key ? "bg-accent-soft text-ink" : "text-muted hover:text-ink"
              }`}
            >
              {f.label}
              <span className="font-mono text-xs tabular-nums text-muted">{counts[f.key]}</span>
            </button>
          ))}
        </div>
        <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-[10px] border border-border bg-surface px-3 text-muted focus-within:border-accent sm:max-w-xs">
          <IconSearch className="h-4 w-4 shrink-0" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar colaborador ou assunto"
            aria-label="Buscar chamados"
            className="min-w-0 flex-1 bg-transparent text-[13px] text-ink placeholder:text-muted focus:outline-none"
          />
        </label>
        <button
          type="button"
          onClick={() => setConfigOpen(true)}
          className="ml-auto flex items-center gap-1.5 text-xs font-semibold text-muted transition hover:text-ink"
        >
          <IconBell className="h-4 w-4" />
          {recipients === null
            ? "Quem recebe no Slack"
            : recipients.length === 0
              ? "Ninguém recebe no Slack"
              : `Recebe no Slack: ${recipients.map((r) => r.name.split(/\s+/)[0]).join(", ")}`}
        </button>
      </div>

      {recipients !== null && recipients.length === 0 && (
        <p className="flex items-start gap-2 rounded-[12px] bg-warn-soft px-3.5 py-2.5 text-sm text-warn">
          <IconAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Ninguém está recebendo os chamados novos no Slack.{" "}
            {isAdmin ? (
              <button type="button" onClick={() => setConfigOpen(true)} className="font-semibold underline underline-offset-2">
                Escolher quem recebe
              </button>
            ) : (
              "Peça a um administrador para escolher quem recebe."
            )}
          </span>
        </p>
      )}

      <div className="rounded-[14px] border border-border bg-surface">
        {tickets === null ? (
          <SkeletonRows rows={4} />
        ) : list.length === 0 ? (
          <EmptyState
            icon={<IconLaptop className="h-6 w-6" />}
            title={tickets.length === 0 ? "Nenhum chamado ainda" : filter === "pendentes" ? "Nenhum chamado pendente" : "Nenhum chamado nesta lista"}
            text={
              tickets.length === 0
                ? "Os colaboradores abrem chamados de T.I. pelo portal do colaborador."
                : "Troque o filtro ou a busca para ver os outros chamados."
            }
          />
        ) : (
          <ul className="flex flex-col">
            {list.map((t) => (
              <li key={t.id} className="flex flex-wrap items-start gap-x-6 gap-y-3 border-b border-border px-4 py-3.5 last:border-b-0">
                <div className="flex min-w-[180px] flex-col gap-0.5 sm:w-[200px]">
                  <span className="font-bold text-ink">{t.employeeName}</span>
                  <span className="text-xs text-muted">
                    {[t.employeeRole, t.employeeDepartment].filter(Boolean).join(" · ") || "Sem setor"}
                  </span>
                  {t.employeeEmail && <span className="truncate text-xs text-muted">{t.employeeEmail}</span>}
                </div>
                <div className="flex min-w-[220px] flex-1 flex-col gap-1">
                  <span className="text-sm font-semibold text-ink [overflow-wrap:anywhere]">{t.subject}</span>
                  <span className="text-xs text-muted">
                    {ticketCategoryLabel(t.category)} ·{" "}
                    <span className={`font-semibold ${URGENCY_STYLE[t.urgency]}`}>urgência {TICKET_URGENCY_LABEL[t.urgency].toLowerCase()}</span>
                  </span>
                  <p className="line-clamp-4 whitespace-pre-line text-xs leading-relaxed text-muted [overflow-wrap:anywhere]">{t.description}</p>
                  {t.files.length > 0 && (
                    <div className="flex flex-wrap gap-x-4 gap-y-1">
                      {t.files.map((f) => (
                        <a
                          key={f.id}
                          href={`/api/chamados/arquivos/${f.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={f.fileName}
                          className="flex max-w-[16rem] items-center gap-1 text-xs text-accent-strong hover:underline"
                        >
                          <IconPaperclip className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{f.fileName}</span>
                          <span className="shrink-0 text-muted">· {formatFileSize(f.size)}</span>
                        </a>
                      ))}
                    </div>
                  )}
                  {t.response && (
                    <p className="rounded-[10px] bg-surface-2 px-3 py-2 text-xs leading-relaxed text-ink">
                      <span className="font-semibold">Resposta:</span> <span className="whitespace-pre-line">{t.response}</span>
                    </p>
                  )}
                  {/* Sem ninguém configurado, o aviso geral do topo já explica. */}
                  {t.slackError && !!recipients?.length && (
                    <p className="flex flex-wrap items-center gap-x-2 text-xs text-warn">
                      <IconAlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      <span>Aviso no Slack não saiu: {t.slackError}</span>
                      <button
                        type="button"
                        onClick={() => resend(t)}
                        disabled={busyId === t.id}
                        className="font-semibold underline underline-offset-2 hover:text-ink"
                      >
                        Reenviar
                      </button>
                    </p>
                  )}
                </div>
                <div className="flex min-w-[160px] flex-col items-start gap-1">
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_STYLE[t.status]}`}>{TICKET_STATUS_LABEL[t.status]}</span>
                  <span className="text-xs text-muted">Aberto em {formatDateBR(t.createdAt)}</span>
                  {t.handledBy && t.handledAt && (
                    <span className="text-xs text-muted">
                      {t.status === "resolvido" ? "Resolvido" : "Atualizado"} por {t.handledBy} em {formatDateBR(t.resolvedAt ?? t.handledAt)}
                    </span>
                  )}
                </div>
                <div className="ml-auto flex items-center gap-2">
                  {t.status === "aberto" && (
                    <Button
                      variant="ghost"
                      onClick={() => update(t, "andamento", t.response)}
                      disabled={busyId === t.id}
                      className="!h-9 !rounded-[10px] !px-3 !py-0 text-[13px]"
                    >
                      Começar
                    </Button>
                  )}
                  <Button
                    variant={t.status === "resolvido" ? "ghost" : "primary"}
                    onClick={() => setEditing(t)}
                    disabled={busyId === t.id}
                    className="!h-9 !rounded-[10px] !px-3 !py-0 text-[13px]"
                  >
                    {t.status === "resolvido" ? "Reabrir ou editar" : "Responder"}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <RespondModal
        key={editing?.id ?? "nenhum"}
        ticket={editing}
        onClose={() => setEditing(null)}
        onSave={async (status, response) => {
          if (editing && (await update(editing, status, response))) setEditing(null);
        }}
      />
      <RecipientsModal
        open={configOpen}
        isAdmin={isAdmin}
        current={recipients ?? []}
        onClose={() => setConfigOpen(false)}
        onSaved={(list) => {
          setRecipients(list);
          setConfigOpen(false);
        }}
      />
    </section>
  );
}

function RespondModal({
  ticket,
  onClose,
  onSave,
}: {
  ticket: ItTicketRow | null;
  onClose: () => void;
  onSave: (status: TicketStatus, response: string | null) => Promise<void>;
}) {
  const [status, setStatus] = useState<TicketStatus>(ticket ? (ticket.status === "aberto" ? "andamento" : ticket.status) : "andamento");
  const [response, setResponse] = useState(ticket?.response ?? "");
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    await onSave(status, response.trim() || null);
    setSaving(false);
  }

  return (
    <Modal
      open={!!ticket}
      onClose={onClose}
      title="Responder chamado"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button onClick={save} disabled={saving}>
            {saving ? "Salvando..." : "Salvar"}
          </Button>
        </>
      }
    >
      {ticket && (
        <div className="flex flex-col gap-4 text-sm">
          <div className="flex flex-col gap-1 rounded-[12px] bg-surface-2 px-3.5 py-3">
            <span className="font-semibold text-ink [overflow-wrap:anywhere]">{ticket.subject}</span>
            <span className="text-xs text-muted">
              {ticket.employeeName} · {ticketCategoryLabel(ticket.category)} · urgência {TICKET_URGENCY_LABEL[ticket.urgency].toLowerCase()}
            </span>
            <p className="mt-1 max-h-40 overflow-y-auto whitespace-pre-line text-xs leading-relaxed text-muted [overflow-wrap:anywhere]">
              {ticket.description}
            </p>
          </div>
          <Field label="Situação">
            <Select value={status} onChange={(e) => setStatus(e.target.value as TicketStatus)} className={inputClass(false)}>
              {TICKET_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {TICKET_STATUS_LABEL[s]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Resposta ao colaborador (opcional)" hint="Aparece no portal, junto do chamado.">
            <textarea
              value={response}
              onChange={(e) => setResponse(e.target.value)}
              rows={4}
              maxLength={MAX_TICKET_RESPONSE}
              placeholder="Ex.: Senha redefinida. Entre de novo e troque no primeiro acesso."
              className={inputClass(false) + " resize-y"}
            />
          </Field>
        </div>
      )}
    </Modal>
  );
}

interface SlackPerson {
  id: string;
  name: string;
  title: string | null;
}

function RecipientsModal({
  open,
  isAdmin,
  current,
  onClose,
  onSaved,
}: {
  open: boolean;
  isAdmin: boolean;
  current: TicketRecipient[];
  onClose: () => void;
  onSaved: (list: TicketRecipient[]) => void;
}) {
  const [list, setList] = useState<TicketRecipient[]>(current);
  const [people, setPeople] = useState<SlackPerson[] | null>(null);
  const [peopleError, setPeopleError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setList(current);
    if (!isAdmin) return;
    send("/api/frequencia/kit/pessoas", "GET")
      .then((p: SlackPerson[]) => {
        setPeople(p);
        setPeopleError("");
      })
      .catch((err) => {
        setPeople([]);
        setPeopleError(err instanceof Error ? err.message : "Não foi possível listar as pessoas do Slack.");
      });
    // Recarrega só ao abrir; a lista atual vem de fora.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isAdmin]);

  async function save() {
    setSaving(true);
    try {
      const r = await send("/api/chamados/config", "PUT", { recipients: list });
      toast.success("Pronto: os próximos chamados vão para quem você escolheu.");
      onSaved(r.recipients);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro inesperado.");
    } finally {
      setSaving(false);
    }
  }

  const available = (people ?? []).filter((p) => !list.some((r) => r.id === p.id));

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Quem recebe os chamados no Slack"
      footer={
        isAdmin ? (
          <>
            <Button variant="ghost" onClick={onClose} disabled={saving}>
              Cancelar
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving ? "Salvando..." : "Salvar"}
            </Button>
          </>
        ) : (
          <Button variant="ghost" onClick={onClose}>
            Fechar
          </Button>
        )
      }
    >
      <div className="flex flex-col gap-4 text-sm">
        <p className="text-muted">
          Cada chamado novo aberto no portal chega como mensagem direta do app RHGroup para estas pessoas, com quem abriu, a categoria, a
          urgência e a descrição.
        </p>
        {list.length === 0 ? (
          <p className="rounded-[12px] border border-dashed border-border-strong px-4 py-3 text-center text-muted">Ninguém escolhido ainda.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {list.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 rounded-[12px] border border-border bg-surface px-3.5 py-2.5">
                <span className="font-semibold text-ink">{r.name}</span>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setList((prev) => prev.filter((p) => p.id !== r.id))}
                    aria-label={`Tirar ${r.name}`}
                    className="flex h-8 w-8 items-center justify-center rounded-[8px] text-muted transition hover:bg-surface-2 hover:text-critical"
                  >
                    <IconX className="h-4 w-4" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {isAdmin ? (
          <Field label="Adicionar pessoa" error={peopleError || undefined}>
            <Select
              value=""
              disabled={!people || people.length === 0 || list.length >= 10}
              onChange={(e) => {
                const person = people?.find((p) => p.id === e.target.value);
                if (person) setList((prev) => [...prev, { id: person.id, name: person.name }]);
              }}
              className={inputClass(!!peopleError)}
            >
              <option value="">{people === null ? "Carregando pessoas do Slack…" : "Escolha quem recebe…"}</option>
              {available.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.title ? ` · ${p.title}` : ""}
                </option>
              ))}
            </Select>
          </Field>
        ) : (
          <p className="text-xs text-muted">Só administradores mudam quem recebe.</p>
        )}
      </div>
    </Modal>
  );
}
