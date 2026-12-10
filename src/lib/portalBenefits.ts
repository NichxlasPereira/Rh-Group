/**
 * "Acesso" no portal do colaborador: benefícios de acesso que a empresa oferece
 * (academias, bem-estar...). Lista fixa: para liberar ou mudar um benefício,
 * ajustar aqui (status, passos e links oficiais).
 */
export type BenefitStatus = "em-breve" | "disponivel";

export interface PortalBenefit {
  id: string;
  name: string;
  /** Uma linha: o que é. */
  tagline: string;
  description: string;
  status: BenefitStatus;
  /** Como ativar ou usar, em passos curtos. */
  steps: string[];
  /** Links oficiais (só https). */
  links: { label: string; url: string }[];
}

export const PORTAL_BENEFITS: PortalBenefit[] = [
  {
    id: "totalpass",
    name: "TotalPass",
    tagline: "Academias, estúdios e bem-estar",
    description:
      "Benefício de atividade física: com a TotalPass você treina em academias e estúdios parceiros pelo app. O plano disponível e a rede de academias aparecem no próprio app.",
    status: "em-breve",
    steps: [
      "Aguarde o aviso de liberação do benefício.",
      "Baixe o app TotalPass na loja do seu celular.",
      "Faça o cadastro com os dados informados na liberação e escolha o seu plano.",
      "Na academia, faça o check-in pelo app.",
    ],
    links: [{ label: "Conhecer a TotalPass", url: "https://totalpass.com/br/" }],
  },
];

export const BENEFIT_STATUS_LABEL: Record<BenefitStatus, string> = {
  "em-breve": "Em breve",
  disponivel: "Disponível",
};
