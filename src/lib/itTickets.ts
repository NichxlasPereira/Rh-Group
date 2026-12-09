/**
 * Chamados de T.I.: o colaborador abre pelo portal, quem cuida da T.I. recebe
 * no Slack e atualiza a situação no RHGroup; o colaborador acompanha no portal.
 */

export type TicketStatus = "aberto" | "andamento" | "resolvido";
export type TicketUrgency = "baixa" | "media" | "alta";

export const TICKET_STATUSES: TicketStatus[] = ["aberto", "andamento", "resolvido"];

export const TICKET_STATUS_LABEL: Record<TicketStatus, string> = {
  aberto: "Aberto",
  andamento: "Em andamento",
  resolvido: "Resolvido",
};

export const TICKET_URGENCIES: { key: TicketUrgency; label: string; hint: string }[] = [
  { key: "baixa", label: "Baixa", hint: "Pode esperar" },
  { key: "media", label: "Média", hint: "Atrapalha o trabalho" },
  { key: "alta", label: "Alta", hint: "Não consigo trabalhar" },
];

export const TICKET_URGENCY_LABEL: Record<TicketUrgency, string> = { baixa: "Baixa", media: "Média", alta: "Alta" };

export const TICKET_CATEGORIES: { key: string; label: string }[] = [
  { key: "computador", label: "Computador ou notebook" },
  { key: "acessos", label: "E-mail, contas e acessos" },
  { key: "rede", label: "Internet e rede" },
  { key: "impressora", label: "Impressora" },
  { key: "sistemas", label: "Programas e sistemas" },
  { key: "celular", label: "Celular e telefone" },
  { key: "equipamento", label: "Pedido de equipamento" },
  { key: "outro", label: "Outro" },
];

export function ticketCategoryLabel(key: string): string {
  return TICKET_CATEGORIES.find((c) => c.key === key)?.label ?? "Outro";
}

export function isTicketCategory(value: unknown): value is string {
  return typeof value === "string" && TICKET_CATEGORIES.some((c) => c.key === value);
}

export function isTicketUrgency(value: unknown): value is TicketUrgency {
  return value === "baixa" || value === "media" || value === "alta";
}

export function isTicketStatus(value: unknown): value is TicketStatus {
  return typeof value === "string" && (TICKET_STATUSES as string[]).includes(value);
}

export const TICKET_ACCEPT = "application/pdf,image/jpeg,image/png,image/webp,image/heic,.heic";
export const MAX_TICKET_FILES = 3;
export const MAX_TICKET_SUBJECT = 120;
export const MAX_TICKET_DESCRIPTION = 3000;
export const MAX_TICKET_RESPONSE = 1500;

export interface TicketFile {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
}

export interface ItTicket {
  id: string;
  category: string;
  urgency: TicketUrgency;
  subject: string;
  description: string;
  status: TicketStatus;
  response: string | null;
  handledBy: string | null;
  handledAt: string | null;
  resolvedAt: string | null;
  createdAt: string;
  files: TicketFile[];
}

/** Chamado como a T.I. vê no RHGroup: com quem abriu e se o aviso do Slack saiu. */
export interface ItTicketRow extends ItTicket {
  employeeName: string;
  employeeDepartment: string | null;
  employeeRole: string | null;
  employeeEmail: string | null;
  slackError: string | null;
}

/** Quem recebe os chamados novos no Slack (mensagem direta do app RHGroup). */
export interface TicketRecipient {
  id: string;
  name: string;
}
