import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Portal do colaborador · CFFGROUP",
  description: "Envio de notas fiscais e pedidos ao RH da CFFGROUP.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/** Portal do colaborador: mesmo visual do RH (tema escolhido pela pessoa, menu de ícones). */
export default function PortalLayout({ children }: LayoutProps<"/portal">) {
  return children;
}
