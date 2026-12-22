import type { Metadata } from "next";
import { InterviewBooking } from "@/components/selecao/InterviewBooking";

export const metadata: Metadata = {
  title: "Agendar entrevista · CFFGROUP",
  description: "Escolha o dia e o horário da sua entrevista na CFFGROUP.",
  // Link enviado pelo RH: nunca deve aparecer em buscadores.
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function EntrevistaPage({ params }: PageProps<"/entrevista/[token]">) {
  const { token } = await params;
  return <InterviewBooking token={token} />;
}
