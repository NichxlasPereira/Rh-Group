import { NextRequest, NextResponse } from "next/server";
import {
  GOOGLE_CALLBACK_PATH,
  GOOGLE_STATE_COOKIE,
  encodeState,
  googleAuthUrl,
  googleConfig,
  newGoogleState,
  publicOrigin,
} from "@/lib/portalGoogle";

/** Começa o "Entrar com Google": guarda state/PKCE num cookie curto e manda para o Google. */
export async function GET(request: NextRequest) {
  const origin = publicOrigin(request);
  const config = googleConfig();
  if (!config) return NextResponse.redirect(new URL("/portal/entrar?erro=google-desligado", origin));

  const s = newGoogleState();
  const response = NextResponse.redirect(googleAuthUrl(config.clientId, origin + GOOGLE_CALLBACK_PATH, s));
  response.cookies.set(GOOGLE_STATE_COOKIE, encodeState(s), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/portal/google",
    maxAge: 10 * 60,
  });
  return response;
}
