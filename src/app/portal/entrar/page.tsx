import { redirect } from "next/navigation";
import { PortalLoginForm } from "@/components/portal/PortalLoginForm";
import { currentPortalEmployee } from "@/lib/portalAccess";
import { googleEnabled } from "@/lib/portalGoogle";

export default async function PortalEntrarPage({ searchParams }: PageProps<"/portal/entrar">) {
  if (await currentPortalEmployee()) redirect("/portal");
  // Erro devolvido pela volta do Google (ex.: e-mail fora das fichas).
  const erro = (await searchParams).erro;
  return <PortalLoginForm google={googleEnabled()} errorCode={typeof erro === "string" ? erro : undefined} />;
}
