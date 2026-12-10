import { NextResponse } from "next/server";
import { requirePortalEmployee } from "@/lib/portalAccess";
import { readAttachment } from "@/lib/attachmentStorage";
import { portalCompany } from "@/lib/portalCompany";

/** Logo da empresa do próprio colaborador (arte do perfil). 404 quando não há. */
export async function GET() {
  const auth = await requirePortalEmployee();
  if ("response" in auth) return auth.response;
  const company = await portalCompany(auth.employee.department);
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
