import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { currentPortalEmployee } from "@/lib/portalAccess";
import { PORTAL_TERMS_VERSION } from "@/lib/portalTerms";

/** Registra o aceite do termo de uso (versão atual) pelo colaborador da sessão. */
export async function POST(request: NextRequest) {
  const employee = await currentPortalEmployee();
  if (!employee) return NextResponse.json({ error: "Sessão expirada. Entre novamente." }, { status: 401 });

  const body = await request.json().catch(() => null);
  // A página manda a versão que a pessoa leu: se o termo mudou nesse meio tempo, ela lê de novo.
  if (body?.version !== PORTAL_TERMS_VERSION) {
    return NextResponse.json({ error: "O termo foi atualizado. Recarregue a página e leia a versão nova." }, { status: 409 });
  }

  await prisma.portalAccount.update({
    where: { employeeId: employee.id },
    data: { termsVersion: PORTAL_TERMS_VERSION, termsAcceptedAt: new Date() },
  });
  return NextResponse.json({ ok: true });
}
