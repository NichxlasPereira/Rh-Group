import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireFrequenciaUser } from "@/lib/frequenciaAccess";
import { monthsTouched, toGapInfo } from "@/lib/serviceGaps";

/** Exclui um período sem prestação (só em mês aberto). */
export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string; gapId: string }> }) {
  const auth = await requireFrequenciaUser();
  if ("response" in auth) return auth.response;
  const { id, gapId } = await params;
  const row = await prisma.serviceGap.findFirst({ where: { id: gapId, employeeId: id } });
  if (!row) return NextResponse.json({ error: "Registro não encontrado." }, { status: 404 });
  const gap = toGapInfo(row);
  const closed = await prisma.serviceClosing.findFirst({
    where: { employeeId: id, month: { in: monthsTouched(gap.startDate, gap.endDate) } },
    select: { month: true },
  });
  if (closed) return NextResponse.json({ error: "Esse mês já foi fechado. Reabra o mês para mudar." }, { status: 409 });
  await prisma.serviceGap.delete({ where: { id: gapId } });
  return NextResponse.json({ ok: true });
}
