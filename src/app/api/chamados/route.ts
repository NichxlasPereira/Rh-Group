import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireFrequenciaUser } from "@/lib/frequenciaAccess";
import { ItTicketRow } from "@/lib/itTickets";
import { TICKET_FILES_SELECT, toTicket } from "@/lib/itTicketsServer";

/** Todos os chamados de T.I. abertos pelo portal, para quem atende. */
export async function GET() {
  const auth = await requireFrequenciaUser();
  if ("response" in auth) return auth.response;
  const rows = await prisma.itTicket.findMany({
    orderBy: { createdAt: "desc" },
    include: { ...TICKET_FILES_SELECT, employee: { select: { name: true, department: true, role: true, corporateEmail: true } } },
  });
  const tickets: ItTicketRow[] = rows.map((r) => ({
    ...toTicket(r),
    employeeName: r.employee.name,
    employeeDepartment: r.employee.department,
    employeeRole: r.employee.role,
    employeeEmail: r.employee.corporateEmail,
    slackError: r.slackError,
  }));
  return NextResponse.json(tickets);
}
