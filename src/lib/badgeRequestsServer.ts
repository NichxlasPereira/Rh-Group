import { prisma } from "./prisma";
import { SlackError, slackApi, slackConfig, slackEscape } from "./slack";
import { isPJ } from "./contracts";
import {
  BADGE_REASON_LABEL,
  BADGE_STATUS_LABEL,
  BadgeReason,
  BadgeRequestItem,
  BadgeStatus,
  isBadgeReason,
  isBadgeStatus,
} from "./badgeRequests";

type BadgeRecord = {
  id: string;
  reason: string;
  notes: string | null;
  chargeAcknowledged: boolean;
  status: string;
  handledBy: string | null;
  handledAt: Date | null;
  createdAt: Date;
};

export function toBadgeRequest(r: BadgeRecord): BadgeRequestItem {
  return {
    id: r.id,
    reason: isBadgeReason(r.reason) ? r.reason : "desgaste",
    notes: r.notes,
    chargeAcknowledged: r.chargeAcknowledged,
    status: isBadgeStatus(r.status) ? r.status : "solicitado",
    handledBy: r.handledBy,
    handledAt: r.handledAt ? r.handledAt.toISOString() : null,
    createdAt: r.createdAt.toISOString(),
  };
}

/**
 * Quem recebe os pedidos de crachá no Slack: IDs de pessoas (U…) na variável
 * CRACHA_SLACK do Railway, separados por vírgula.
 */
export function badgeRecipients(): string[] {
  return (process.env.CRACHA_SLACK ?? "")
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter((s) => /^[UW][A-Z0-9]{2,}$/.test(s));
}

const STATUS_EMOJI: Record<BadgeStatus, string> = {
  solicitado: ":inbox_tray:",
  pronto: ":label:",
  entregue: ":white_check_mark:",
};

function loadRequest(id: string) {
  return prisma.badgeRequest.findUnique({
    where: { id },
    include: { employee: { select: { name: true, department: true, role: true, corporateEmail: true, contractType: true } } },
  });
}

type RequestForMessage = NonNullable<Awaited<ReturnType<typeof loadRequest>>>;

/** Mensagem do pedido no Slack, com os botões que valem para a situação atual. */
function buildMessage(r: RequestForMessage): { text: string; blocks: Record<string, unknown>[] } {
  const reason = (isBadgeReason(r.reason) ? r.reason : "desgaste") as BadgeReason;
  const status = (isBadgeStatus(r.status) ? r.status : "solicitado") as BadgeStatus;
  const who = [r.employee.role, r.employee.department].filter(Boolean).join(" · ");
  const charge =
    reason === "perda"
      ? r.chargeAcknowledged
        ? isPJ(r.employee.contractType)
          ? "Sim: ciente do desconto no pagamento do mês (PJ, conforme o contrato)"
          : "Sim: ciente do desconto na folha do fim do mês"
        : "Não confirmado"
      : "Não se aplica";
  const fields = [
    ["Quem pediu", `${r.employee.name}${who ? `\n${who}` : ""}`],
    ["Motivo", BADGE_REASON_LABEL[reason]],
    ["Desconto", charge],
    ["E-mail", r.employee.corporateEmail],
  ]
    .filter(([, v]) => v)
    .map(([k, v]) => ({ type: "mrkdwn", text: `*${k}*\n${slackEscape(String(v))}` }));

  const blocks: Record<string, unknown>[] = [
    { type: "header", text: { type: "plain_text", text: `Novo crachá — ${r.employee.name}`.slice(0, 150) } },
    { type: "section", fields },
  ];
  if (r.notes) {
    const escaped = slackEscape(r.notes);
    blocks.push({ type: "section", text: { type: "mrkdwn", text: `*Observação:*\n${escaped.length > 2800 ? `${escaped.slice(0, 2800)}…` : escaped}` } });
  }
  blocks.push({
    type: "context",
    elements: [
      {
        type: "mrkdwn",
        text: `${STATUS_EMOJI[status]} *${BADGE_STATUS_LABEL[status]}*${r.handledBy && status !== "solicitado" ? ` por ${slackEscape(r.handledBy)}` : ""}`,
      },
    ],
  });

  const button = (text: string, action: string, style?: "primary") => ({
    type: "button",
    text: { type: "plain_text", text },
    action_id: action,
    value: r.id,
    ...(style ? { style } : {}),
  });
  const actions =
    status === "entregue"
      ? [button("Reabrir", "cracha_reabrir")]
      : [...(status === "solicitado" ? [button("Pronto para retirar", "cracha_pronto")] : []), button("Entregue", "cracha_entregue", "primary")];
  blocks.push({ type: "actions", elements: actions });

  return { text: `Pedido de crachá novo (${BADGE_REASON_LABEL[reason]}) — ${r.employee.name}`, blocks };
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

/** Avisa o RH por mensagem direta no Slack. Nunca lança: se não sair, o motivo fica no pedido. */
export async function notifyNewBadgeRequest(id: string): Promise<void> {
  const request = await loadRequest(id);
  if (!request) return;
  const recipients = badgeRecipients();
  const problems: string[] = [];
  const sent: SlackMessageRef[] = [];
  if (recipients.length === 0) problems.push("Ninguém recebe os pedidos de crachá no Slack (variável CRACHA_SLACK vazia no Railway).");
  else if (!slackConfig()) problems.push("Slack não configurado (falta SLACK_BOT_TOKEN no Railway).");
  else {
    const message = buildMessage(request);
    for (const channel of recipients) {
      try {
        const res = await slackApi<{ channel: string; ts: string }>("chat.postMessage", { channel, ...message, unfurl_links: false });
        sent.push({ channel: res.channel, ts: res.ts });
      } catch (err) {
        problems.push(`${channel}: ${err instanceof SlackError ? err.message : "falha ao enviar."}`);
      }
    }
  }
  await prisma.badgeRequest.update({
    where: { id },
    data: { slackError: problems.length ? problems.join(" ") : null, slackMessages: sent.length ? JSON.stringify(sent) : null },
  });
}

/** Botões da mensagem: Pronto para retirar, Entregue ou Reabrir. */
export async function setBadgeStatusFromSlack(id: string, status: BadgeStatus, by: string): Promise<void> {
  const existing = await prisma.badgeRequest.findUnique({ where: { id }, select: { id: true } });
  if (!existing) return;
  await prisma.badgeRequest.update({ where: { id }, data: { status, handledBy: by, handledAt: new Date() } });
  const request = await loadRequest(id);
  if (!request) return;
  const message = buildMessage(request);
  for (const ref of messageRefs(request.slackMessages)) {
    try {
      await slackApi("chat.update", { channel: ref.channel, ts: ref.ts, ...message });
    } catch (err) {
      await prisma.badgeRequest.update({
        where: { id },
        data: { slackError: err instanceof SlackError ? err.message : "Falha ao atualizar a mensagem no Slack." },
      });
    }
  }
}
