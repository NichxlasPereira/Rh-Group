import { NextRequest, NextResponse, after } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePortalEmployee } from "@/lib/portalAccess";
import { removeAttachmentFiles, saveAttachment } from "@/lib/attachmentStorage";
import {
  MAX_TICKET_DESCRIPTION,
  MAX_TICKET_FILES,
  MAX_TICKET_SUBJECT,
  isTicketCategory,
  isTicketUrgency,
} from "@/lib/itTickets";
import { TICKET_FILES_SELECT, notifyNewTicket, toTicket } from "@/lib/itTicketsServer";
import { sendTicketToHelpdesk } from "@/lib/helpdesk";

/** Chamados do próprio colaborador, do mais recente para o mais antigo. */
export async function GET() {
  const auth = await requirePortalEmployee();
  if ("response" in auth) return auth.response;
  const rows = await prisma.itTicket.findMany({
    where: { employeeId: auth.employee.id },
    orderBy: { createdAt: "desc" },
    include: TICKET_FILES_SELECT,
  });
  return NextResponse.json(rows.map(toTicket));
}

/** Abre um chamado: categoria, urgência, assunto, descrição e, se quiser, prints ou PDF. */
export async function POST(request: NextRequest) {
  const auth = await requirePortalEmployee();
  if ("response" in auth) return auth.response;

  const form = await request.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Envio inválido." }, { status: 400 });

  const category = form.get("category");
  if (!isTicketCategory(category)) return NextResponse.json({ error: "Escolha a categoria." }, { status: 400 });
  const urgency = form.get("urgency");
  if (!isTicketUrgency(urgency)) return NextResponse.json({ error: "Escolha a urgência." }, { status: 400 });

  const text = (key: string) => {
    const v = form.get(key);
    return typeof v === "string" ? v.trim() : "";
  };
  const subject = text("subject");
  const description = text("description");
  if (!subject) return NextResponse.json({ error: "Escreva o assunto." }, { status: 400 });
  if (subject.length > MAX_TICKET_SUBJECT) {
    return NextResponse.json({ error: `O assunto pode ter até ${MAX_TICKET_SUBJECT} caracteres.` }, { status: 400 });
  }
  if (!description) return NextResponse.json({ error: "Descreva o problema." }, { status: 400 });
  if (description.length > MAX_TICKET_DESCRIPTION) {
    return NextResponse.json({ error: `A descrição pode ter até ${MAX_TICKET_DESCRIPTION} caracteres.` }, { status: 400 });
  }

  const files = form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length > MAX_TICKET_FILES) {
    return NextResponse.json({ error: `Anexe no máximo ${MAX_TICKET_FILES} arquivos.` }, { status: 400 });
  }

  // Grava os arquivos primeiro; se algum falhar, apaga os que já foram.
  const saved: { fileName: string; mimeType: string; size: number; storedName: string }[] = [];
  for (const file of files) {
    const result = await saveAttachment(file, "chamados");
    if ("error" in result) {
      await removeAttachmentFiles(saved.map((s) => s.storedName), "chamados");
      return NextResponse.json({ error: `${file.name}: ${result.error}` }, { status: 400 });
    }
    saved.push({ fileName: file.name.slice(0, 200) || "anexo", ...result });
  }

  const ticket = await prisma.itTicket.create({
    data: { employeeId: auth.employee.id, category, urgency, subject, description, files: { create: saved } },
    include: TICKET_FILES_SELECT,
  });
  // O aviso no Slack (e, quando ligado, o envio ao helpdesk) sai depois da resposta.
  after(async () => {
    await notifyNewTicket(ticket.id);
    await sendTicketToHelpdesk(ticket.id);
  });
  return NextResponse.json(toTicket(ticket), { status: 201 });
}
