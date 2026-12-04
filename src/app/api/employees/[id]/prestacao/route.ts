import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireFrequenciaUser } from "@/lib/frequenciaAccess";
import { isPJ } from "@/lib/contracts";
import { monthsTouched, parseGap, toClosingInfo, toGapInfo } from "@/lib/serviceGaps";

const day = (s: string) => new Date(`${s}T00:00:00Z`);

/** Dias sem prestação e fechamentos do prestador PJ. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireFrequenciaUser();
  if ("response" in auth) return auth.response;
  const { id } = await params;
  const [gaps, closings] = await Promise.all([
    prisma.serviceGap.findMany({ where: { employeeId: id }, orderBy: { startDate: "desc" } }),
    prisma.serviceClosing.findMany({ where: { employeeId: id }, orderBy: { month: "desc" } }),
  ]);
  return NextResponse.json({ gaps: gaps.map(toGapInfo), closings: closings.map(toClosingInfo) });
}

/** Registra um período sem prestação de serviço (só PJ, só em mês aberto). */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireFrequenciaUser();
  if ("response" in auth) return auth.response;
  const { id } = await params;
  const employee = await prisma.employee.findUnique({ where: { id }, select: { contractType: true } });
  if (!employee) return NextResponse.json({ error: "Prestador não encontrado." }, { status: 404 });
  if (!isPJ(employee.contractType))
    return NextResponse.json({ error: "Dias sem prestação são só para prestadores PJ. Para empregados, use as ocorrências." }, { status: 409 });

  const parsed = parseGap(await request.json().catch(() => null));
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const { startDate, endDate, notes } = parsed.data;

  const closed = await prisma.serviceClosing.findFirst({
    where: { employeeId: id, month: { in: monthsTouched(startDate, endDate) } },
    select: { month: true },
  });
  if (closed) return NextResponse.json({ error: `O mês ${closed.month.slice(5)}/${closed.month.slice(0, 4)} já foi fechado. Reabra o mês para mudar.` }, { status: 409 });

  const overlap = await prisma.serviceGap.findFirst({
    where: { employeeId: id, startDate: { lte: day(endDate) }, endDate: { gte: day(startDate) } },
    select: { id: true },
  });
  if (overlap) return NextResponse.json({ error: "Já existe um registro nesse período." }, { status: 409 });

  const gap = await prisma.serviceGap.create({
    data: { employeeId: id, startDate: day(startDate), endDate: day(endDate), notes, createdBy: auth.user.name },
  });
  return NextResponse.json(toGapInfo(gap), { status: 201 });
}
