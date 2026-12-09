import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireFrequenciaUser } from "@/lib/frequenciaAccess";
import { MAX_TICKET_RESPONSE, isTicketStatus } from "@/lib/itTickets";
import { notifyNewTicket } from "@/lib/itTicketsServer";

/** Quem atende muda a situação e escreve a resposta que o colaborador vê no portal. */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireFrequenciaUser();
  if ("response" in auth) return auth.response;
  const { id } = await params;
  const body = await request.json().catch(() => null);

  const existing = await prisma.itTicket.findUnique({ where: { id }, select: { id: true, status: true, resolvedAt: true } });
  if (!existing) return NextResponse.json({ error: "Chamado não encontrado." }, { status: 404 });

  // Reenviar o aviso do Slack (depois de escolher quem recebe, por exemplo).
  if (body?.resendSlack === true) {
    await notifyNewTicket(id);
    const after = await prisma.itTicket.findUnique({ where: { id }, select: { slackError: true } });
    return NextResponse.json({ ok: !after?.slackError, slackError: after?.slackError ?? null });
  }

  const status = body?.status;
  if (!isTicketStatus(status)) return NextResponse.json({ error: "Situação inválida." }, { status: 400 });
  const response = typeof body?.response === "string" && body.response.trim() ? body.response.trim() : null;
  if (response && response.length > MAX_TICKET_RESPONSE) {
    return NextResponse.json({ error: `A resposta pode ter até ${MAX_TICKET_RESPONSE} caracteres.` }, { status: 400 });
  }

  await prisma.itTicket.update({
    where: { id },
    data: {
      status,
      response,
      handledBy: auth.user.name,
      handledAt: new Date(),
      resolvedAt: status === "resolvido" ? (existing.status === "resolvido" && existing.resolvedAt ? existing.resolvedAt : new Date()) : null,
    },
  });
  return NextResponse.json({ ok: true });
}
