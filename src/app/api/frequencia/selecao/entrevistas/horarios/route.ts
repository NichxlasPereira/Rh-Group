import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireFrequenciaUser } from "@/lib/frequenciaAccess";
import { parseWeekly } from "@/lib/interviews";
import { addWeekly, loadInterviews, skipSlots } from "@/lib/interviewsServer";

/** Adiciona horários da semana: { weekdays, times, jobId, online, meetUrl }. */
export async function POST(request: NextRequest) {
  const auth = await requireFrequenciaUser();
  if ("response" in auth) return auth.response;
  const parsed = parseWeekly(await request.json().catch(() => null));
  if ("error" in parsed) return NextResponse.json(parsed, { status: 400 });
  const { entries, jobId, location } = parsed;
  if (jobId && !(await prisma.jobOpening.findUnique({ where: { id: jobId }, select: { id: true } }))) {
    return NextResponse.json({ error: "Vaga não encontrada." }, { status: 400 });
  }
  const result = await addWeekly(entries, { jobId, location }, auth.user.name);
  return NextResponse.json({ ...result, data: await loadInterviews() }, { status: 201 });
}

/** Tira datas livres da agenda, sem mexer no horário semanal: { ids: [...] }. As marcadas ficam. */
export async function DELETE(request: NextRequest) {
  const auth = await requireFrequenciaUser();
  if ("response" in auth) return auth.response;
  const body = await request.json().catch(() => null);
  const ids: string[] = Array.isArray(body?.ids) ? body.ids.filter((x: unknown) => typeof x === "string").slice(0, 300) : [];
  if (ids.length === 0) return NextResponse.json({ error: "Escolha os horários." }, { status: 400 });
  const deleted = await skipSlots(ids);
  return NextResponse.json({ deleted, data: await loadInterviews() });
}
