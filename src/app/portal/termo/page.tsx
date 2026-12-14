import type { Metadata } from "next";
import { PortalTerms } from "@/components/portal/PortalTerms";
import { currentPortalEmployee } from "@/lib/portalAccess";
import { prisma } from "@/lib/prisma";
import { PORTAL_TERMS_TITLE } from "@/lib/portalTerms";

export const metadata: Metadata = { title: `${PORTAL_TERMS_TITLE} · CFFGROUP` };

/** Termo de uso: aberto para leitura; com sessão e sem aceite, pede o aceite antes do portal. */
export default async function PortalTermoPage() {
  const employee = await currentPortalEmployee();
  if (!employee) return <PortalTerms mode="public" />;

  const firstName = employee.name.trim().split(/\s+/)[0];
  if (employee.termsPending) return <PortalTerms mode="accept" firstName={firstName} />;

  const account = await prisma.portalAccount.findUnique({
    where: { employeeId: employee.id },
    select: { termsAcceptedAt: true },
  });
  const acceptedAt = account?.termsAcceptedAt
    ? new Intl.DateTimeFormat("pt-BR", {
        timeZone: "America/Sao_Paulo",
        dateStyle: "short",
        timeStyle: "short",
      }).format(account.termsAcceptedAt)
    : null;
  return <PortalTerms mode="read" acceptedAt={acceptedAt} />;
}
