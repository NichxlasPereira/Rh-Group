import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireFrequenciaUser } from "@/lib/frequenciaAccess";
import { isPJ } from "@/lib/contracts";
import { monthEnd, monthGapDays, monthStart, parseClosing, toClosingInfo, toGapInfo } from "@/lib/serviceGaps";

/** Fecha o mês: registra a quantidade de dias para o desconto na nota fiscal. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireFrequenciaUser();
  if ("response" in auth) return auth.response;
  const { id } = await params;
  const employee = await prisma.employee.findUnique({ where: { id }, select: { contractType: true } });
  if (!employee) return NextResponse.json({ error: "Prestador não encontrado." }, { status: 404 });
  if (!isPJ(employee.contractType)) return NextResponse.json({ error: "O fechamento é só para prestadores PJ." }, { status: 409 });

  const parsed = parseClosing(await request.json().catch(() => null));
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const { month, days, notes } = parsed.data;

  const gaps = await prisma.serviceGap.findMany({
    where: {
      employeeId: id,
      startDate: { lte: new Date(`${monthEnd(month)}T00:00:00Z`) },
      endDate: { gte: new Date(`${monthStart(month)}T00:00:00Z`) },
    },
  });
  const computedDays = monthGapDays(gaps.map(toGapInfo), month);
  try {
    const closing = await prisma.serviceClosing.create({
      data: { employeeId: id, month, days, computedDays, notes, closedBy: auth.user.name },
    });
    return NextResponse.json(toClosingInfo(closing), { status: 201 });
  } catch {
    return NextResponse.json({ error: "Esse mês já foi fechado." }, { status: 409 });
  }
}

/** Reabre o mês (desfaz o fechamento) para corrigir os dias. */
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireFrequenciaUser();
  if ("response" in auth) return auth.response;
  const { id } = await params;
  const month = request.nextUrl.searchParams.get("mes") ?? "";
  const removed = await prisma.serviceClosing.deleteMany({ where: { employeeId: id, month } });
  if (!removed.count) return NextResponse.json({ error: "Esse mês não está fechado." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
