import { createHash, randomBytes } from "node:crypto";
import { NextRequest } from "next/server";

/**
 * "Entrar com Google" no portal (OpenID Connect, fluxo de código com PKCE).
 * O Google confirma que a pessoa é dona do e-mail; o portal só deixa entrar
 * se esse e-mail for o corporativo da ficha de um colaborador ativo.
 *
 * Variáveis no Railway (cliente OAuth "Aplicativo da Web" no Google Cloud):
 *   PORTAL_GOOGLE_CLIENT_ID, PORTAL_GOOGLE_CLIENT_SECRET
 * URI de redirecionamento autorizado: https://<domínio>/api/portal/google/callback
 * Sem as variáveis, o botão não aparece.
 */

export const GOOGLE_STATE_COOKIE = "portal_google";
export const GOOGLE_CALLBACK_PATH = "/api/portal/google/callback";

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";

export function googleConfig(): { clientId: string; clientSecret: string } | null {
  const clientId = process.env.PORTAL_GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.PORTAL_GOOGLE_CLIENT_SECRET?.trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

export function googleEnabled(): boolean {
  return googleConfig() !== null;
}

/** Endereço público do site (atrás do proxy do Railway vem nos cabeçalhos encaminhados). */
export function publicOrigin(request: NextRequest): string {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? request.nextUrl.host;
  const proto = request.headers.get("x-forwarded-proto") ?? request.nextUrl.protocol.replace(":", "");
  return `${proto}://${host}`;
}

export interface GoogleState {
  state: string;
  verifier: string;
  nonce: string;
}

export function newGoogleState(): GoogleState {
  const r = () => randomBytes(32).toString("base64url");
  return { state: r(), verifier: r(), nonce: r() };
}

export function encodeState(s: GoogleState): string {
  return Buffer.from(JSON.stringify(s)).toString("base64url");
}

export function decodeState(value: string | undefined): GoogleState | null {
  if (!value) return null;
  try {
    const s = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
    return typeof s?.state === "string" && typeof s?.verifier === "string" && typeof s?.nonce === "string" ? s : null;
  } catch {
    return null;
  }
}

export function googleAuthUrl(clientId: string, redirectUri: string, s: GoogleState): string {
  const challenge = createHash("sha256").update(s.verifier).digest("base64url");
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state: s.state,
    nonce: s.nonce,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  });
  return `${AUTH_URL}?${params}`;
}

/**
 * Troca o código pelo id_token e devolve o e-mail verificado. O token vem direto
 * do Google por HTTPS (não passa pelo navegador), então a conferência é das
 * declarações: emissor, destinatário, validade, nonce e e-mail verificado.
 */
export async function googleVerifiedEmail(
  code: string,
  redirectUri: string,
  s: GoogleState,
  config: { clientId: string; clientSecret: string }
): Promise<string | null> {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
      code_verifier: s.verifier,
    }),
    cache: "no-store",
  });
  if (!res.ok) return null;
  const body = (await res.json().catch(() => null)) as { id_token?: unknown } | null;
  if (typeof body?.id_token !== "string") return null;
  const parts = body.id_token.split(".");
  if (parts.length !== 3) return null;
  let claims: Record<string, unknown>;
  try {
    claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  } catch {
    return null;
  }
  const issOk = claims.iss === "https://accounts.google.com" || claims.iss === "accounts.google.com";
  const audOk = claims.aud === config.clientId;
  const fresh = typeof claims.exp === "number" && claims.exp * 1000 > Date.now();
  const nonceOk = claims.nonce === s.nonce;
  const verified = claims.email_verified === true || claims.email_verified === "true";
  if (!issOk || !audOk || !fresh || !nonceOk || !verified || typeof claims.email !== "string") return null;
  return claims.email;
}
