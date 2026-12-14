import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { employeeByCorporateEmail, startPortalSession } from "@/lib/portalAccess";
import {
  GOOGLE_CALLBACK_PATH,
  GOOGLE_STATE_COOKIE,
  decodeState,
  googleConfig,
  googleVerifiedEmail,
  publicOrigin,
} from "@/lib/portalGoogle";

/**
 * Volta do Google. Entra quem tem o e-mail verificado pelo Google igual ao
 * e-mail corporativo da ficha de um colaborador ativo; a conta do portal é
 * criada na hora se ainda não existir (o Google já comprova o e-mail, sem convite).
 */
export async function GET(request: NextRequest) {
  const origin = publicOrigin(request);
  const fail = (code: string) => {
    const r = NextResponse.redirect(new URL(`/portal/entrar?erro=${code}`, origin));
    r.cookies.delete({ name: GOOGLE_STATE_COOKIE, path: "/api/portal/google" });
    return r;
  };

  const config = googleConfig();
  if (!config) return fail("google-desligado");

  const params = request.nextUrl.searchParams;
  if (params.get("error")) return fail("google-cancelado");

  const saved = decodeState(request.cookies.get(GOOGLE_STATE_COOKIE)?.value);
  const code = params.get("code");
  if (!saved || !code || params.get("state") !== saved.state) return fail("google-falhou");

  const email = await googleVerifiedEmail(code, origin + GOOGLE_CALLBACK_PATH, saved, config).catch(() => null);
  if (!email) return fail("google-falhou");

  const employeeId = await employeeByCorporateEmail(email);
  if (!employeeId) return fail("google-sem-cadastro");

  const account = await prisma.portalAccount.upsert({ where: { employeeId }, create: { employeeId }, update: {} });
  const response = NextResponse.redirect(new URL("/portal", origin));
  response.cookies.delete({ name: GOOGLE_STATE_COOKIE, path: "/api/portal/google" });
  await startPortalSession(account.id, response);
  return response;
}
