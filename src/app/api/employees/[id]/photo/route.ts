import { NextRequest, NextResponse } from "next/server";
import { requireFrequenciaUser } from "@/lib/frequenciaAccess";
import { photoResponse, readEmployeePhoto } from "@/lib/employeePhoto";

/**
 * Foto para crachá do colaborador: a última enviada pelo RH na ficha ou,
 * sem ela, a do onboarding digital. 404 quando não há foto.
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireFrequenciaUser();
  if ("response" in auth) return auth.response;
  const { id } = await params;
  const photo = await readEmployeePhoto(id);
  if (!photo) return NextResponse.json({ error: "Sem foto." }, { status: 404 });
  return photoResponse(photo);
}
