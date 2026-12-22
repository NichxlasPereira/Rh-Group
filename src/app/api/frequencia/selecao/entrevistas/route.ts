import { NextRequest, NextResponse } from "next/server";
import { requireFrequenciaUser } from "@/lib/frequenciaAccess";
import { InterviewError, bookByHr, loadInterviews } from "@/lib/interviewsServer";

/** Entrevistas: horários da semana, datas livres e marcadas e o link permanente. */
export async function GET() {
  const auth = await requireFrequenciaUser();
  if ("response" in auth) return auth.response;
  return NextResponse.json(await loadInterviews());
}

/** O RH marca a entrevista de um candidato do quadro. */
export async function POST(request: NextRequest) {
  const auth = await requireFrequenciaUser();
  if ("response" in auth) return auth.response;
  const body = (await request.json().catch(() => null)) ?? {};
  try {
    await bookByHr(body, auth.user.name);
  } catch (err) {
    if (err instanceof InterviewError) return NextResponse.json({ error: err.message }, { status: err.status });
    throw err;
  }
  return NextResponse.json(await loadInterviews(), { status: 201 });
}
