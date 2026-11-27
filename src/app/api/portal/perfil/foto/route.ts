import { NextResponse } from "next/server";
import { requirePortalEmployee } from "@/lib/portalAccess";
import { photoResponse, readEmployeePhoto } from "@/lib/employeePhoto";

/** Foto para crachá do próprio colaborador. 404 quando não há foto. */
export async function GET() {
  const auth = await requirePortalEmployee();
  if ("response" in auth) return auth.response;
  const photo = await readEmployeePhoto(auth.employee.id);
  if (!photo) return NextResponse.json({ error: "Sem foto." }, { status: 404 });
  return photoResponse(photo);
}
