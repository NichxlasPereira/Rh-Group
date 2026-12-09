import { NextRequest, NextResponse } from "next/server";
import { requireFrequenciaUser } from "@/lib/frequenciaAccess";
import { slackConfig } from "@/lib/slack";
import { saveTicketRecipients, ticketRecipients } from "@/lib/itTicketsServer";

/** Quem recebe os chamados novos no Slack. Todos do RH veem; só admin altera. */
export async function GET() {
  const auth = await requireFrequenciaUser();
  if ("response" in auth) return auth.response;
  return NextResponse.json({ slackConfigured: !!slackConfig(), recipients: await ticketRecipients() });
}

export async function PUT(request: NextRequest) {
  const auth = await requireFrequenciaUser({ admin: true });
  if ("response" in auth) return auth.response;
  const body = await request.json().catch(() => null);
  const raw: unknown[] = Array.isArray(body?.recipients) ? body.recipients : [];
  const recipients = raw
    .filter((p): p is { id: string; name: string } => typeof (p as { id?: unknown })?.id === "string" && typeof (p as { name?: unknown })?.name === "string")
    .filter((p) => /^[UW][A-Z0-9]{2,}$/.test(p.id))
    .slice(0, 10)
    .map((p) => ({ id: p.id, name: p.name.trim().slice(0, 120) || p.id }));
  await saveTicketRecipients(recipients);
  return NextResponse.json({ recipients });
}
