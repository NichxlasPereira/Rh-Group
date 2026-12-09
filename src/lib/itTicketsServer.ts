import { NextResponse } from "next/server";
import { prisma } from "./prisma";
import { readAttachment } from "./attachmentStorage";
import { SlackError, slackApi, slackConfig, slackEscape } from "./slack";
import {
  ItTicket,
  TICKET_URGENCY_LABEL,
  TicketRecipient,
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

const RECIPIENTS_KEY = "chamadosTi.slack";

/** Pessoas do Slack que recebem cada chamado novo (configurado no RHGroup). */
export async function ticketRecipients(): Promise<TicketRecipient[]> {
  const row = await prisma.appSetting.findUnique({ where: { key: RECIPIENTS_KEY } });
  if (!row) return [];
  try {
    const list = JSON.parse(row.value);
    return Array.isArray(list)
      ? list.filter((p): p is TicketRecipient => typeof p?.id === "string" && typeof p?.name === "string")
      : [];
  } catch {
    return [];
  }
}

export async function saveTicketRecipients(list: TicketRecipient[]): Promise<void> {
  const value = JSON.stringify(list.map((p) => ({ id: p.id, name: p.name })));
  await prisma.appSetting.upsert({ where: { key: RECIPIENTS_KEY }, create: { key: RECIPIENTS_KEY, value }, update: { value } });
}

const URGENCY_EMOJI: Record<TicketUrgency, string> = { baixa: ":large_green_circle:", media: ":large_yellow_circle:", alta: ":red_circle:" };

/**
 * Avisa quem cuida da T.I. por mensagem direta no Slack. Nunca lança: se não
 * sair, o motivo fica no chamado (slackError) e aparece no RHGroup.
 */
export async function notifyNewTicket(ticketId: string): Promise<void> {
  const ticket = await prisma.itTicket.findUnique({
    where: { id: ticketId },
    include: { employee: { select: { name: true, department: true, role: true, corporateEmail: true } }, _count: { select: { files: true } } },
  });
  if (!ticket) return;

  const recipients = await ticketRecipients();
  const problems: string[] = [];
  if (recipients.length === 0) {
    problems.push("Ninguém recebe os chamados no Slack. Escolha quem recebe em Chamados de T.I. › Quem recebe no Slack.");
  } else if (!slackConfig()) {
    problems.push("Slack não configurado (falta SLACK_BOT_TOKEN no Railway).");
  } else {
    const urgency = ticket.urgency as TicketUrgency;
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
    const escaped = slackEscape(ticket.description);
    const description = escaped.length > 2900 ? `${escaped.slice(0, 2900).replace(/&[a-z]*$/, "")}…` : escaped;
    const blocks: Record<string, unknown>[] = [
      { type: "header", text: { type: "plain_text", text: `Chamado de T.I. — ${ticket.subject}`.slice(0, 150) } },
      { type: "section", fields },
      { type: "section", text: { type: "mrkdwn", text: description } },
      {
        type: "context",
        elements: [
          {
            type: "mrkdwn",
            text: `${ticket._count.files ? `${ticket._count.files} ${ticket._count.files === 1 ? "anexo" : "anexos"} · ` : ""}Atualize a situação e responda em *RHGroup › Chamados*: o colaborador acompanha pelo portal.`,
          },
        ],
      },
    ];
    const text = `Chamado de T.I. (${TICKET_URGENCY_LABEL[urgency] ?? ticket.urgency}): ${ticket.subject} — ${ticket.employee.name}`;
    for (const r of recipients) {
      try {
        await slackApi("chat.postMessage", { channel: r.id, text, blocks, unfurl_links: false });
      } catch (err) {
        problems.push(`${r.name}: ${err instanceof SlackError ? err.message : "falha ao enviar."}`);
      }
    }
  }
  await prisma.itTicket.update({ where: { id: ticketId }, data: { slackError: problems.length ? problems.join(" ") : null } });
}
