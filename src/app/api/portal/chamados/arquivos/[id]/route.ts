import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePortalEmployee } from "@/lib/portalAccess";
import { ticketFileResponse } from "@/lib/itTicketsServer";

/** Anexo de um chamado do próprio colaborador. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requirePortalEmployee();
  if ("response" in auth) return auth.response;
  const { id } = await params;
  const file = await prisma.itTicketFile.findUnique({ where: { id }, include: { ticket: { select: { employeeId: true } } } });
  if (!file || file.ticket.employeeId !== auth.employee.id) {
    return NextResponse.json({ error: "Arquivo não encontrado." }, { status: 404 });
  }
  return ticketFileResponse(file);
}
