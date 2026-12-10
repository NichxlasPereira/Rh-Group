import { NextResponse } from "next/server";
import { requirePortalEmployee } from "@/lib/portalAccess";
import { trainingsFor } from "@/lib/trainingsServer";

/** Treinamentos do próprio colaborador (vêm do sistema de treinamentos). */
export async function GET() {
  const auth = await requirePortalEmployee();
  if ("response" in auth) return auth.response;
  try {
    return NextResponse.json(await trainingsFor(auth.employee));
  } catch {
    return NextResponse.json({ error: "Não foi possível falar com o sistema de treinamentos agora." }, { status: 502 });
  }
}
