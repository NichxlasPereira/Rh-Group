import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireFrequenciaUser } from "@/lib/frequenciaAccess";
import { readXlsx } from "@/lib/xlsx";
import { planImport } from "@/lib/selecaoImport";
import { saveTemplates } from "@/lib/selecaoServer";
import type { Stage } from "@/lib/selecao";
import { nameKey } from "@/lib/interviews";
import { dropFreeSlotsOfJobs } from "@/lib/interviewsServer";

const IN_PROCESS: Stage[] = ["fase1", "fase2", "fase3"];
const MAX_BYTES = 10 * 1024 * 1024;

/**
 * Importa a planilha "Acompanhamento de vagas" (.xlsx). Com apply=0 só mostra o que
 * entraria; com apply=1 substitui as vagas e candidatos do sistema pelos da planilha
 * (quem tem entrevista marcada fica).
 */
export async function POST(request: NextRequest) {
  const auth = await requireFrequenciaUser();
  if ("response" in auth) return auth.response;
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Escolha a planilha (.xlsx)." }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "A planilha passa de 10 MB." }, { status: 400 });
  let plan;
  try {
    plan = planImport(readXlsx(Buffer.from(await file.arrayBuffer())));
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Não foi possível ler a planilha." }, { status: 400 });
  }
  if (!plan.jobs.length && !plan.candidates.length) {
    return NextResponse.json({ error: "Não encontrei vagas nem candidatos nessa planilha." }, { status: 400 });
  }
  const stages: Record<string, number> = {};
  for (const c of plan.candidates) stages[c.stage] = (stages[c.stage] ?? 0) + 1;
  const summary = {
    jobs: plan.jobs.length,
    candidates: plan.candidates.length,
    stages,
    feedbacks: plan.candidates.filter((c) => c.feedbackDue || c.feedbackAt).length,
    templates: plan.templates.length,
    warnings: plan.warnings,
    replaces: { jobs: await prisma.jobOpening.count(), candidates: await prisma.jobCandidate.count() },
  };
  if (form?.get("apply") !== "1") return NextResponse.json({ preview: summary });

  await prisma.$transaction(async (tx) => {
    // Quem tem entrevista marcada continua no quadro: apagar o card soltaria um horário já combinado.
    const waiting = await tx.jobCandidate.findMany({
      where: { interviews: { some: { slot: { is: { startsAt: { gt: new Date() } } } } } },
      select: { id: true, name: true },
    });
    await tx.jobCandidate.deleteMany({ where: { id: { notIn: waiting.map((c) => c.id) } } });
    const oldJobs = await tx.jobOpening.findMany({ select: { id: true, title: true } });
    const ids = new Map<string, string>();
    const byTitle = new Map<string, string>();
    for (const { key, ...job } of plan.jobs) {
      const { id } = await tx.jobOpening.create({ data: { ...job, createdBy: auth.user.name } });
      ids.set(key, id);
      if (!byTitle.has(nameKey(job.title))) byTitle.set(nameKey(job.title), id);
    }
    // Vaga que continua na planilha: horários, links e candidatos com entrevista passam para a nova.
    for (const old of oldJobs) {
      const jobId = byTitle.get(nameKey(old.title));
      if (!jobId) continue;
      await tx.interviewSlot.updateMany({ where: { jobId: old.id }, data: { jobId } });
      await tx.interviewWeekly.updateMany({ where: { jobId: old.id }, data: { jobId } });
      await tx.interviewLink.updateMany({ where: { jobId: old.id }, data: { jobId } });
      await tx.jobCandidate.updateMany({ where: { jobId: old.id }, data: { jobId } });
    }
    const oldIds = oldJobs.map((j) => j.id);
    await dropFreeSlotsOfJobs(tx, oldIds);
    await tx.jobOpening.deleteMany({ where: { id: { in: oldIds } } });
    for (const { jobKey, ...c } of plan.candidates) {
      const data = { ...c, jobId: jobKey ? (ids.get(jobKey) ?? null) : null };
      // Mesmo nome de quem ficou por causa da entrevista: completa o card em vez de repetir. O que a
      // planilha não traz (telefone, por exemplo) fica como está, e quem tem entrevista não sai do processo.
      const kept = waiting.findIndex((w) => nameKey(w.name) === nameKey(c.name));
      if (kept >= 0) {
        const filled = Object.fromEntries(Object.entries(data).filter(([, v]) => v !== null)) as Partial<typeof data>;
        if (!IN_PROCESS.includes(c.stage)) delete filled.stage;
        await tx.jobCandidate.update({ where: { id: waiting.splice(kept, 1)[0].id }, data: filled });
      }
      else await tx.jobCandidate.create({ data: { ...data, createdBy: auth.user.name } });
    }
  });
  if (plan.templates.length) await saveTemplates(plan.templates);
  return NextResponse.json({ imported: summary });
}
