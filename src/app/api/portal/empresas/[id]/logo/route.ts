import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePortalEmployee } from "@/lib/portalAccess";
import { readAttachment } from "@/lib/attachmentStorage";

/** Logo de uma empresa do grupo ("Quem somos"). Só das que aparecem no organograma. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requirePortalEmployee();
  if ("response" in auth) return auth.response;
  const { id } = await params;
  const company = await prisma.contractingCompany.findFirst({
    where: { id, cnpj: { not: null }, hiddenInOrgChart: false },
    select: { logoFile: true, logoMime: true },
  });
  const data = company?.logoFile ? await readAttachment(company.logoFile, "empresas") : null;
  if (!company?.logoMime || !data) return NextResponse.json({ error: "Sem logo." }, { status: 404 });
  return new NextResponse(new Uint8Array(data), {
    headers: {
      "Content-Type": company.logoMime,
      "Content-Length": String(data.byteLength),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
