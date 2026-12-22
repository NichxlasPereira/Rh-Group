import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireFrequenciaUser } from "@/lib/frequenciaAccess";
import { MAX_SLOTS, parseSlotBatch } from "@/lib/interviews";
import { createSlots, deleteFreeSlots, loadInterviews } from "@/lib/interviewsServer";

/** Abre horários para entrevista (um dia ou um período). */
export async function POST(request: NextRequest) {
  const auth = await requireFrequenciaUser();
  if ("response" in auth) return auth.response;
  const parsed = parseSlotBatch(await request.json().catch(() => null));
  if ("error" in parsed) return NextResponse.json(parsed, { status: 400 });
  const { slots, holidays, jobId, interviewer, location } = parsed;
  if (jobId && !(await prisma.jobOpening.findUnique({ where: { id: jobId }, select: { id: true } }))) {
    return NextResponse.json({ error: "Vaga não encontrada." }, { status: 400 });
  }
  const result = await createSlots(slots, { jobId, interviewer, location, createdBy: auth.user.name });
  return NextResponse.json({ ...result, holidays, data: await loadInterviews() }, { status: 201 });
}

/** Exclui horários livres: { ids: [...] }. Os marcados ficam. */
export async function DELETE(request: NextRequest) {
  const auth = await requireFrequenciaUser();
  if ("response" in auth) return auth.response;
  const body = await request.json().catch(() => null);
  const ids: string[] = Array.isArray(body?.ids) ? body.ids.filter((x: unknown) => typeof x === "string").slice(0, MAX_SLOTS) : [];
  if (ids.length === 0) return NextResponse.json({ error: "Escolha os horários." }, { status: 400 });
  const deleted = await deleteFreeSlots(ids);
  return NextResponse.json({ deleted, data: await loadInterviews() });
}
