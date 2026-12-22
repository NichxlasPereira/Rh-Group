import { NextRequest, NextResponse } from "next/server";
import { parseGuest } from "@/lib/interviews";
import { InterviewError, bookFromLink, linkByToken, publicInterviews, tooManyAttempts } from "@/lib/interviewsServer";

type Context = { params: Promise<{ token: string }> };
const LINK_INVALID = "Este link de entrevista não é válido ou já encerrou. Fale com o RH da CFFGROUP.";
const NO_STORE = { "Cache-Control": "no-store" };

/** Página do candidato: só os horários livres e, com o código do navegador dele, o próprio agendamento. */
export async function GET(request: NextRequest, { params }: Context) {
  const link = await linkByToken((await params).token);
  if (!link) return NextResponse.json({ error: LINK_INVALID }, { status: 404, headers: NO_STORE });
  return NextResponse.json(await publicInterviews(link, request.headers.get("x-agendamento")), { headers: NO_STORE });
}

/** Agenda: { slotId, jobId?, name, phone, code }. */
export async function POST(request: NextRequest, { params }: Context) {
  if (tooManyAttempts(request)) {
    return NextResponse.json({ error: "Muitas tentativas seguidas. Espere alguns minutos e tente de novo." }, { status: 429 });
  }
  const link = await linkByToken((await params).token);
  if (!link) return NextResponse.json({ error: LINK_INVALID }, { status: 404 });
  const body = (await request.json().catch(() => null)) ?? {};
  const guest = parseGuest(body);
  if ("errors" in guest) return NextResponse.json({ error: "Confira os campos destacados.", fields: guest.errors }, { status: 400 });
  if (typeof body.slotId !== "string" || !body.slotId) return NextResponse.json({ error: "Escolha um horário." }, { status: 400 });
  if (typeof body.code !== "string" || !/^[A-Za-z0-9_-]{20,64}$/.test(body.code)) {
    return NextResponse.json({ error: "Recarregue a página e tente de novo." }, { status: 400 });
  }
  try {
    return NextResponse.json({ booking: await bookFromLink(link, body.slotId, body.jobId, guest.data, body.code) }, { status: 201 });
  } catch (err) {
    if (err instanceof InterviewError) return NextResponse.json({ error: err.message }, { status: err.status });
    console.error("Agendamento de entrevista:", err);
    return NextResponse.json({ error: "Não foi possível agendar agora. Tente de novo em instantes." }, { status: 500 });
  }
}
