import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireFrequenciaUser } from "@/lib/frequenciaAccess";
import { DEFAULT_LINK_DAYS, LINK_DAYS } from "@/lib/interviews";
import { createLink, interviewUrl, loadInterviews } from "@/lib/interviewsServer";

/** Gera um link público para escolher horário. O endereço só é devolvido agora (o banco guarda o hash). */
export async function POST(request: NextRequest) {
  const auth = await requireFrequenciaUser();
  if ("response" in auth) return auth.response;
  const body = (await request.json().catch(() => null)) ?? {};
  const job = typeof body.jobId === "string" && body.jobId ? await prisma.jobOpening.findUnique({ where: { id: body.jobId } }) : null;
  if (body.jobId && !job) return NextResponse.json({ error: "Vaga não encontrada." }, { status: 400 });
  if (job && job.status !== "aberta") return NextResponse.json({ error: "Essa vaga não está aberta." }, { status: 400 });
  const title = typeof body.title === "string" ? body.title.trim().replace(/\s+/g, " ").slice(0, 120) : "";
  const token = await createLink({
    jobId: job?.id ?? null,
    title: title || job?.title || "Entrevista",
    days: LINK_DAYS.includes(body.days) ? body.days : DEFAULT_LINK_DAYS,
    createdBy: auth.user.name,
  });
  return NextResponse.json({ url: interviewUrl(request, token), data: await loadInterviews() }, { status: 201 });
}
