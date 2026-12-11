// Separado de portalAccess.ts para o proxy não carregar Prisma nem
// next/headers só para ler o nome do cookie.
export const PORTAL_COOKIE = "portal_session";

/** Abertura do portal já vista nesta sessão do navegador (cookie de sessão, sem dado pessoal). */
export const PORTAL_INTRO_COOKIE = "portal_intro";
