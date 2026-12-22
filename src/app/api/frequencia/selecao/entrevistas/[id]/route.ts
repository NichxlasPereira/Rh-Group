import { NextRequest, NextResponse } from "next/server";
import { requireFrequenciaUser } from "@/lib/frequenciaAccess";
import { InterviewError, cancelBooking, loadInterviews, moveBooking } from "@/lib/interviewsServer";

type Context = { params: Promise<{ id: string }> };

/** Remarca: { slotId } ou { day, time, online, meetUrl }, e oldSlot "liberar" | "remover". */
export async function PATCH(request: NextRequest, { params }: Context) {
  const auth = await requireFrequenciaUser();
  if ("response" in auth) return auth.response;
  const { id } = await params;
  const body = (await request.json().catch(() => null)) ?? {};
  try {
    await moveBooking(id, body, auth.user.name);
  } catch (err) {
    if (err instanceof InterviewError) return NextResponse.json({ error: err.message }, { status: err.status });
    throw err;
  }
  return NextResponse.json(await loadInterviews());
}

/** Cancela a entrevista (o card fica no quadro): { oldSlot: "liberar" | "remover" }. */
export async function DELETE(request: NextRequest, { params }: Context) {
  const auth = await requireFrequenciaUser();
  if ("response" in auth) return auth.response;
  const { id } = await params;
  const body = (await request.json().catch(() => null)) ?? {};
  try {
    await cancelBooking(id, body.oldSlot === "remover");
  } catch (err) {
    if (err instanceof InterviewError) return NextResponse.json({ error: err.message }, { status: err.status });
    throw err;
  }
  return NextResponse.json(await loadInterviews());
}
