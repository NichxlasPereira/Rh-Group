import type { Metadata } from "next";
import { Barlow } from "next/font/google";
import { cookies } from "next/headers";
import { PortalIntro } from "@/components/portal/PortalIntro";
import { PORTAL_INTRO_COOKIE } from "@/lib/portalCookie";

export const metadata: Metadata = {
  title: "Portal Group · CFFGROUP",
  description: "Envio de notas fiscais e pedidos ao RH da CFFGROUP.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

// Nome "PORTAL" da abertura, na Barlow fina (200) escolhida no estúdio do letreiro. Só o
// portal carrega esse peso; sem preload, ela baixa quando a abertura aparece.
const barlowThin = Barlow({ subsets: ["latin"], weight: "200", preload: false });

/** Portal Group (portal do colaborador): mesmo visual do RH (tema escolhido pela pessoa, menu de ícones). */
export default async function PortalLayout({ children }: LayoutProps<"/portal">) {
  // Abertura uma vez por sessão do navegador (o cookie some ao fechar o navegador).
  const introSeen = (await cookies()).has(PORTAL_INTRO_COOKIE);
  return (
    <>
      {!introSeen && <PortalIntro nameClass={barlowThin.className} />}
      {children}
    </>
  );
}
