import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireFrequenciaUser } from "@/lib/frequenciaAccess";
import { monthEnd, monthGapDays, monthStart, toClosingInfo, toGapInfo } from "@/lib/serviceGaps";

/**
 * Fechamento do mês dos prestadores PJ: para cada um, os dias úteis sem prestação
 * e, se o mês já foi fechado, a quantidade registrada para desconto.
 */
export async function GET(request: NextRequest) {
  const auth = await requireFrequenciaUser();
  if ("response" in auth) return auth.response;
  const month = request.nextUrl.searchParams.get("mes") ?? "";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return NextResponse.json({ error: "Mês inválido." }, { status: 400 });
  const from = new Date(`${monthStart(month)}T00:00:00Z`);
  const to = new Date(`${monthEnd(month)}T00:00:00Z`);

  const people = await prisma.employee.findMany({
    where: {
      contractType: "PJ",
      OR: [
        { active: true },
        { serviceGaps: { some: { startDate: { lte: to }, endDate: { gte: from } } } },
        { serviceClosings: { some: { month } } },
      ],
    },
    select: {
      id: true,
      name: true,
      department: true,
      active: true,
      serviceGaps: { where: { startDate: { lte: to }, endDate: { gte: from } } },
      serviceClosings: { where: { month } },
    },
    orderBy: { name: "asc" },
  });

  return NextResponse.json(
    people.map((p) => ({
      id: p.id,
      name: p.name,
      department: p.department,
      active: p.active,
      computedDays: monthGapDays(p.serviceGaps.map(toGapInfo), month),
      closing: p.serviceClosings[0] ? toClosingInfo(p.serviceClosings[0]) : null,
    }))
  );
}
