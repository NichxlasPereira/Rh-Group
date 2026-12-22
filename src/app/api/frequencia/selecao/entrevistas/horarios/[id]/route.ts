import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireFrequenciaUser } from "@/lib/frequenciaAccess";
import { parsePlace } from "@/lib/interviews";
import { InterviewError, changeWeekly, loadInterviews, removeWeekly } from "@/lib/interviewsServer";

type Context = { params: Promise<{ id: string }> };

/** Muda a vaga e o formato de um horário da semana: { jobId, online, meetUrl }. */
export async function PATCH(request: NextRequest, { params }: Context) {
  const auth = await requireFrequenciaUser();
  if ("response" in auth) return auth.response;
  const { id } = await params;
  const body = (await request.json().catch(() => null)) ?? {};
  const place = parsePlace(body);
  if ("error" in place) return NextResponse.json(place, { status: 400 });
  const jobId = typeof body.jobId === "string" && body.jobId ? body.jobId : null;
  if (jobId && !(await prisma.jobOpening.findUnique({ where: { id: jobId }, select: { id: true } }))) {
    return NextResponse.json({ error: "Vaga não encontrada." }, { status: 400 });
  }
  try {
    const { booked } = await changeWeekly(id, { jobId, location: place.location });
    return NextResponse.json({ booked, data: await loadInterviews() });
  } catch (err) {
    if (err instanceof InterviewError) return NextResponse.json({ error: err.message }, { status: err.status });
    throw err;
  }
}

/** Remove o horário da semana; as entrevistas já marcadas nele continuam. */
export async function DELETE(_request: NextRequest, { params }: Context) {
  const auth = await requireFrequenciaUser();
  if ("response" in auth) return auth.response;
  await removeWeekly((await params).id);
  return NextResponse.json(await loadInterviews());
}
