import { NextRequest, NextResponse, after } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePortalEmployee } from "@/lib/portalAccess";
import { MAX_BADGE_NOTES, isBadgeReason } from "@/lib/badgeRequests";
import { notifyNewBadgeRequest, toBadgeRequest } from "@/lib/badgeRequestsServer";

/** Pedidos de crachá do próprio colaborador, do mais recente para o mais antigo. */
export async function GET() {
  const auth = await requirePortalEmployee();
  if ("response" in auth) return auth.response;
  const rows = await prisma.badgeRequest.findMany({ where: { employeeId: auth.employee.id }, orderBy: { createdAt: "desc" } });
  return NextResponse.json(rows.map(toBadgeRequest));
}

/** Pede um crachá novo: motivo, observação opcional e, na perda, a ciência do desconto. */
export async function POST(request: NextRequest) {
  const auth = await requirePortalEmployee();
  if ("response" in auth) return auth.response;

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Envio inválido." }, { status: 400 });
  const { reason, notes, chargeAcknowledged } = body as Record<string, unknown>;

  if (!isBadgeReason(reason)) return NextResponse.json({ error: "Escolha o motivo." }, { status: 400 });
  const text = typeof notes === "string" ? notes.trim() : "";
  if (text.length > MAX_BADGE_NOTES) {
    return NextResponse.json({ error: `A observação pode ter até ${MAX_BADGE_NOTES} caracteres.` }, { status: 400 });
  }
  if (reason === "perda" && chargeAcknowledged !== true) {
    return NextResponse.json({ error: "Confirme que está ciente do desconto do novo crachá." }, { status: 400 });
  }

  // Um pedido por vez: enquanto o anterior não foi entregue, não abre outro.
  const open = await prisma.badgeRequest.findFirst({
    where: { employeeId: auth.employee.id, status: { not: "entregue" } },
    select: { id: true },
  });
  if (open) {
    return NextResponse.json({ error: "Você já tem um pedido de crachá em andamento. Aguarde a entrega." }, { status: 409 });
  }

  const created = await prisma.badgeRequest.create({
    data: {
      employeeId: auth.employee.id,
      reason,
      notes: text || null,
      chargeAcknowledged: reason === "perda",
    },
  });
  // O aviso no Slack sai depois da resposta.
  after(() => notifyNewBadgeRequest(created.id));
  return NextResponse.json(toBadgeRequest(created), { status: 201 });
}
