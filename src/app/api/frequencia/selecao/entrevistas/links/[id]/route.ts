import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireFrequenciaUser } from "@/lib/frequenciaAccess";
import { loadInterviews } from "@/lib/interviewsServer";

/** Encerra o link: ele para de abrir; as entrevistas já marcadas continuam. */
export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireFrequenciaUser();
  if ("response" in auth) return auth.response;
  const { id } = await params;
  await prisma.interviewLink.deleteMany({ where: { id } });
  return NextResponse.json(await loadInterviews());
}
