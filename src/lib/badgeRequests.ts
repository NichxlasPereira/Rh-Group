/**
 * Pedido de crachá novo pelo portal do colaborador. Tipos e textos que valem no
 * navegador e no servidor (o aviso no Slack fica em badgeRequestsServer.ts).
 */
import { isPJ } from "./contracts";

export type BadgeReason = "desgaste" | "perda" | "furto";
export type BadgeStatus = "solicitado" | "pronto" | "entregue";

export const BADGE_REASONS: { key: BadgeReason; label: string; hint: string }[] = [
  { key: "desgaste", label: "Degradação com o tempo", hint: "Gasto, quebrado ou ilegível" },
  { key: "perda", label: "Perda", hint: "Perdi o crachá" },
  { key: "furto", label: "Furto", hint: "O crachá foi furtado" },
];

export const BADGE_REASON_LABEL: Record<BadgeReason, string> = {
  desgaste: "Degradação com o tempo",
  perda: "Perda",
  furto: "Furto",
};

export const BADGE_STATUS_LABEL: Record<BadgeStatus, string> = {
  solicitado: "Solicitado",
  pronto: "Pronto para retirar",
  entregue: "Entregue",
};

export const MAX_BADGE_NOTES = 500;

export const isBadgeReason = (v: unknown): v is BadgeReason => v === "desgaste" || v === "perda" || v === "furto";
export const isBadgeStatus = (v: unknown): v is BadgeStatus => v === "solicitado" || v === "pronto" || v === "entregue";

/**
 * Aviso do desconto quando o crachá foi perdido. Para prestador PJ não se fala
 * em folha de pagamento (não há vínculo de emprego): o valor sai do pagamento
 * do mês, conforme o contrato.
 */
export function badgeChargeNotice(contractType: string | null | undefined): string {
  return isPJ(contractType)
    ? "Em caso de perda, o valor do novo crachá será descontado do pagamento no fim do mês, conforme o contrato de prestação de serviços."
    : "Em caso de perda, o valor do novo crachá será descontado da folha de pagamento no fim do mês.";
}

export interface BadgeRequestItem {
  id: string;
  reason: BadgeReason;
  notes: string | null;
  chargeAcknowledged: boolean;
  status: BadgeStatus;
  handledBy: string | null;
  handledAt: string | null;
  createdAt: string;
}
