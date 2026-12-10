import { NextResponse } from "next/server";
import { prisma } from "./prisma";
import { readAttachment } from "./attachmentStorage";
import { SlackError, slackApi, slackConfig, slackEscape } from "./slack";
import {
  ItTicket,
  MAX_TICKET_RESPONSE,
  TICKET_STATUS_LABEL,
  TICKET_URGENCY_LABEL,
  TicketStatus,
  TicketUrgency,
  ticketCategoryLabel,
} from "./itTickets";

export const TICKET_FILES_SELECT = {
  files: {
    select: { id: true, fileName: true, mimeType: true, size: true },
    orderBy: { createdAt: "asc" as const },
  },
};

type TicketRecord = {
  id: string;
  category: string;
  urgency: string;
  subject: string;
  description: string;
  status: string;
  response: string | null;
  handledBy: string | null;
  handledAt: Date | null;
  resolvedAt: Date | null;
  createdAt: Date;
  files: { id: string; fileName: string; mimeType: string; size: number }[];
};

export function toTicket(r: TicketRecord): ItTicket {
  return {
    id: r.id,
    category: r.category,
    urgency: r.urgency as TicketUrgency,
    subject: r.subject,
    description: r.description,
    status: r.status as TicketStatus,
    response: r.response,
    handledBy: r.handledBy,
    handledAt: r.handledAt?.toISOString() ?? null,
    resolvedAt: r.resolvedAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
    files: r.files,
  };
}

/** Devolve o print ou PDF do chamado (aberto no navegador, isolado da página). */
export async function ticketFileResponse(file: { storedName: string; mimeType: string; fileName: string }) {
  const data = await readAttachment(file.storedName, "chamados");
  if (!data) return NextResponse.json({ error: "O arquivo não foi encontrado." }, { status: 404 });
  return new NextResponse(new Uint8Array(data), {
    headers: {
      "Content-Type": file.mimeType,
      "Content-Length": String(data.byteLength),
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox",
      "Cache-Control": "private, no-store",
    },
  });
}

/**
 * Quem recebe os chamados no Slack: IDs de pessoas (U…) na variável
 * CHAMADOS_TI_SLACK do Railway, separados por vírgula. Provisório, até o
 * helpdesk interno receber os chamados por API.
 */
export function ticketRecipients(): string[] {
  return (process.env.CHAMADOS_TI_SLACK ?? "")
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter((s) => /^[UW][A-Z0-9]{2,}$/.test(s));
}

const URGENCY_EMOJI: Record<TicketUrgency, string> = { baixa: ":large_green_circle:", media: ":large_yellow_circle:", alta: ":red_circle:" };
const STATUS_EMOJI: Record<TicketStatus, string> = { aberto: ":inbox_tray:", andamento: ":hammer_and_wrench:", resolvido: ":white_check_mark:" };

const TICKET_INCLUDE = {
  employee: { select: { name: true, department: true, role: true, corporateEmail: true } },
  _count: { select: { files: true } },
} as const;

type TicketForMessage = NonNullable<Awaited<ReturnType<typeof loadTicket>>>;

function loadTicket(id: string) {
  return prisma.itTicket.findUnique({ where: { id }, include: TICKET_INCLUDE });
}

/** Mensagem do chamado no Slack, com os botões que valem para a situação atual. */
function buildMessage(ticket: TicketForMessage): { text: string; blocks: Record<string, unknown>[] } {
  const urgency = ticket.urgency as TicketUrgency;
  const status = ticket.status as TicketStatus;
  const who = [ticket.employee.role, ticket.employee.department].filter(Boolean).join(" · ");
  const fields = [
    ["Quem abriu", `${ticket.employee.name}${who ? `\n${who}` : ""}`],
    ["Categoria", ticketCategoryLabel(ticket.category)],
    ["Urgência", `${URGENCY_EMOJI[urgency] ?? ""} ${TICKET_URGENCY_LABEL[urgency] ?? ticket.urgency}`],
    ["E-mail", ticket.employee.corporateEmail],
  ]
    .filter(([, v]) => v)
    .map(([k, v]) => ({ type: "mrkdwn", text: `*${k}*\n${slackEscape(String(v))}` }));
  // O bloco de texto do Slack aceita até 3000 caracteres (contando o escape de &, < e >).
  const clip = (text: string, max: number) => {
    const escaped = slackEscape(text);
    return escaped.length > max ? `${escaped.slice(0, max).replace(/&[a-z]*$/, "")}…` : escaped;
  };

  const blocks: Record<string, unknown>[] = [
    { type: "header", text: { type: "plain_text", text: `Chamado de T.I. — ${ticket.subject}`.slice(0, 150) } },
    { type: "section", fields },
    { type: "section", text: { type: "mrkdwn", text: clip(ticket.description, 2900) } },
  ];
  if (ticket.response) {
    blocks.push({ type: "section", text: { type: "mrkdwn", text: `*Resposta ao colaborador:*\n${clip(ticket.response, 2800)}` } });
  }
  const statusLine = `${STATUS_EMOJI[status] ?? ""} *${TICKET_STATUS_LABEL[status] ?? ticket.status}*${
    ticket.handledBy && status !== "aberto" ? ` por ${slackEscape(ticket.handledBy)}` : ""
  }${ticket._count.files ? ` · ${ticket._count.files} ${ticket._count.files === 1 ? "anexo" : "anexos"} no portal` : ""}`;
  blocks.push({ type: "context", elements: [{ type: "mrkdwn", text: statusLine }] });

  const button = (text: string, action: string, style?: "primary" | "danger") => ({
    type: "button",
    text: { type: "plain_text", text },
    action_id: action,
    value: ticket.id,
    ...(style ? { style } : {}),
  });
  const actions =
    status === "resolvido"
      ? [button("Reabrir", "chamado_reabrir"), button("Responder", "chamado_responder")]
      : [
          ...(status === "aberto" ? [button("Em andamento", "chamado_andamento")] : []),
          button("Resolvido", "chamado_resolvido", "primary"),
          button("Responder", "chamado_responder"),
        ];
  blocks.push({ type: "actions", elements: actions });

  const text = `Chamado de T.I. (${TICKET_URGENCY_LABEL[urgency] ?? ticket.urgency}): ${ticket.subject} — ${ticket.employee.name}`;
  return { text, blocks };
}

type SlackMessageRef = { channel: string; ts: string };

function messageRefs(raw: string | null): SlackMessageRef[] {
  try {
    const list = JSON.parse(raw ?? "[]");
    return Array.isArray(list) ? list.filter((m) => typeof m?.channel === "string" && typeof m?.ts === "string") : [];
  } catch {
    return [];
  }
}

/**
 * Avisa quem cuida da T.I. por mensagem direta no Slack, com os botões para
 * atualizar o chamado. Nunca lança: se não sair, o motivo fica no chamado.
 */
export async function notifyNewTicket(ticketId: string): Promise<void> {
  const ticket = await loadTicket(ticketId);
  if (!ticket) return;
  const recipients = ticketRecipients();
  const problems: string[] = [];
  const sent: SlackMessageRef[] = [];
  if (recipients.length === 0) problems.push("Ninguém recebe os chamados no Slack (variável CHAMADOS_TI_SLACK vazia no Railway).");
  else if (!slackConfig()) problems.push("Slack não configurado (falta SLACK_BOT_TOKEN no Railway).");
  else {
    const message = buildMessage(ticket);
    for (const id of recipients) {
      try {
        const res = await slackApi<{ channel: string; ts: string }>("chat.postMessage", { channel: id, ...message, unfurl_links: false });
        sent.push({ channel: res.channel, ts: res.ts });
      } catch (err) {
        problems.push(`${id}: ${err instanceof SlackError ? err.message : "falha ao enviar."}`);
      }
    }
  }
  await prisma.itTicket.update({
    where: { id: ticketId },
    data: { slackError: problems.length ? problems.join(" ") : null, slackMessages: sent.length ? JSON.stringify(sent) : null },
  });
}

/** Atualiza as mensagens do chamado no Slack depois de mudar a situação ou a resposta. */
async function refreshMessages(ticketId: string): Promise<void> {
  const ticket = await loadTicket(ticketId);
  if (!ticket) return;
  const message = buildMessage(ticket);
  for (const ref of messageRefs(ticket.slackMessages)) {
    try {
      await slackApi("chat.update", { channel: ref.channel, ts: ref.ts, ...message });
    } catch (err) {
      await prisma.itTicket.update({
        where: { id: ticketId },
        data: { slackError: err instanceof SlackError ? err.message : "Falha ao atualizar a mensagem no Slack." },
      });
    }
  }
}

/** Botões da mensagem: Em andamento, Resolvido ou Reabrir. */
export async function setTicketStatusFromSlack(ticketId: string, status: TicketStatus, by: string): Promise<void> {
  const existing = await prisma.itTicket.findUnique({ where: { id: ticketId }, select: { id: true } });
  if (!existing) return;
  await prisma.itTicket.update({
    where: { id: ticketId },
    data: { status, handledBy: by, handledAt: new Date(), resolvedAt: status === "resolvido" ? new Date() : null },
  });
  await refreshMessages(ticketId);
}

/** Caixinha "Responder" (aberta pelo botão da mensagem). */
export async function openResponseModal(ticketId: string, triggerId: string): Promise<void> {
  const ticket = await prisma.itTicket.findUnique({ where: { id: ticketId }, select: { id: true, subject: true, response: true, status: true } });
  if (!ticket) return;
  await slackApi("views.open", {
    trigger_id: triggerId,
    view: {
      type: "modal",
      callback_id: "chamado_resposta",
      private_metadata: ticket.id,
      title: { type: "plain_text", text: "Responder chamado" },
      submit: { type: "plain_text", text: "Enviar" },
      close: { type: "plain_text", text: "Cancelar" },
      blocks: [
        { type: "section", text: { type: "mrkdwn", text: `*${slackEscape(ticket.subject)}*\nO colaborador vê a resposta no portal, junto do chamado.` } },
        {
          type: "input",
          block_id: "resposta",
          label: { type: "plain_text", text: "Resposta" },
          element: {
            type: "plain_text_input",
            action_id: "texto",
            multiline: true,
            max_length: MAX_TICKET_RESPONSE,
            ...(ticket.response ? { initial_value: ticket.response } : {}),
          },
        },
        {
          type: "input",
          block_id: "situacao",
          label: { type: "plain_text", text: "Situação" },
          element: {
            type: "static_select",
            action_id: "valor",
            initial_option: statusOption(ticket.status === "aberto" ? "andamento" : (ticket.status as TicketStatus)),
            options: (["andamento", "resolvido"] as TicketStatus[]).map(statusOption),
          },
        },
      ],
    },
  });
}

function statusOption(status: TicketStatus) {
  return { text: { type: "plain_text", text: TICKET_STATUS_LABEL[status] }, value: status };
}

/** Envio da caixinha "Responder": grava a resposta e a situação e atualiza as mensagens. */
export async function saveResponseFromSlack(ticketId: string, response: string, status: TicketStatus, by: string): Promise<void> {
  const existing = await prisma.itTicket.findUnique({ where: { id: ticketId }, select: { status: true, resolvedAt: true } });
  if (!existing) return;
  await prisma.itTicket.update({
    where: { id: ticketId },
    data: {
      response: response.trim().slice(0, MAX_TICKET_RESPONSE) || null,
      status,
      handledBy: by,
      handledAt: new Date(),
      resolvedAt: status === "resolvido" ? (existing.status === "resolvido" && existing.resolvedAt ? existing.resolvedAt : new Date()) : null,
    },
  });
  await refreshMessages(ticketId);
}
