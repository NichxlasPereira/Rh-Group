import { NextRequest, NextResponse } from "next/server";
import { requireFrequenciaUser } from "@/lib/frequenciaAccess";
import { closeOldLink, loadInterviews } from "@/lib/interviewsServer";

/** Encerra um link antigo, com validade: ele para de abrir; as entrevistas já marcadas continuam. */
export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireFrequenciaUser();
  if ("response" in auth) return auth.response;
  const { id } = await params;
  await closeOldLink(id);
  return NextResponse.json(await loadInterviews());
}
