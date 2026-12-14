/**
 * Termo de uso do Portal Group. Cada colaborador aceita uma vez por versão:
 * ao mudar o texto, troque PORTAL_TERMS_VERSION e todos aceitam de novo no
 * próximo acesso. Rascunho para revisão do RH e do jurídico.
 */

/** Data da versão atual (AAAA-MM-DD). */
export const PORTAL_TERMS_VERSION = "2026-12-14";

export interface PortalTermsSection {
  title: string;
  paragraphs?: string[];
  items?: string[];
}

export const PORTAL_TERMS_TITLE = "Termo de uso do Portal Group";

export const PORTAL_TERMS_INTRO =
  "Este termo explica como funciona o Portal Group, o que se espera de quem o utiliza e como os seus dados são tratados. Para entrar no portal, leia e aceite as condições abaixo.";

export const PORTAL_TERMS: PortalTermsSection[] = [
  {
    title: "1. O que é o Portal Group",
    paragraphs: [
      "O Portal Group é o canal digital da CFFGROUP e das empresas do grupo para colaboradores e prestadores de serviço. Por ele você envia notas fiscais ao financeiro, abre chamados no HelpDesk, acompanha os seus treinamentos, consulta a sua ficha e os benefícios e conhece as empresas do grupo.",
    ],
  },
  {
    title: "2. Acesso e segurança da conta",
    items: [
      "O acesso é pessoal e intransferível. Você entra com o e-mail corporativo cadastrado pelo RH, usando a senha criada pelo convite do RH ou a conta Google desse mesmo e-mail.",
      "Não compartilhe a sua senha nem deixe o portal aberto em computadores de outras pessoas. Ao terminar, use “Sair”.",
      "Se suspeitar que alguém usou a sua conta, avise o RH imediatamente.",
      "A sessão expira sozinha depois de 7 dias. O acesso termina com o desligamento ou com o fim do contrato.",
    ],
  },
  {
    title: "3. Uso adequado",
    items: [
      "Use o portal apenas para assuntos da sua relação de trabalho ou de prestação de serviço com o grupo.",
      "Envie somente documentos verdadeiros, corretos e de sua responsabilidade, como notas fiscais emitidas pela sua empresa para serviços efetivamente prestados.",
      "Não é permitido tentar acessar dados de outras pessoas, contornar a segurança do sistema, enviar arquivos com vírus ou conteúdo ofensivo.",
      "O uso em desacordo com este termo pode levar à suspensão do acesso e às medidas previstas no contrato e na lei.",
    ],
  },
  {
    title: "4. Informações internas",
    paragraphs: [
      "As informações exibidas no portal (empresas do grupo, treinamentos, comunicados e documentos) são de uso interno. Não as divulgue fora do grupo sem autorização.",
    ],
  },
  {
    title: "5. Seus dados pessoais (LGPD)",
    paragraphs: [
      "O grupo trata os seus dados de acordo com a Lei Geral de Proteção de Dados (Lei nº 13.709/2018).",
    ],
    items: [
      "Dados tratados: nome, cargo, área, empresa, e-mail corporativo, dados da sua ficha cadastrados pelo RH, foto, notas fiscais e arquivos que você envia, chamados abertos, horas e certificados de treinamento e registros de acesso (data e hora de entrada).",
      "Para quê: oferecer os serviços do portal, processar pagamentos de prestação de serviço, dar suporte de T.I., acompanhar treinamentos e manter o acesso seguro.",
      "Base legal: execução do contrato, cumprimento de obrigações legais e legítimo interesse do grupo.",
      "Quem vê: apenas as áreas responsáveis (RH, financeiro e T.I.) e os fornecedores que operam o sistema e as ferramentas usadas por ele (hospedagem, Google e Slack), com dever de confidencialidade.",
      "Por quanto tempo: enquanto durar a sua relação com o grupo e, depois, pelos prazos exigidos por lei.",
      "Seus direitos: confirmar quais dados existem, acessá-los, pedir correção e informações sobre o uso. Para isso, fale com o RH.",
    ],
  },
  {
    title: "6. Ranking de treinamentos",
    paragraphs: [
      "Em “Meus treinamentos”, o portal pode mostrar um ranking com o nome e as horas de treinamento dos colaboradores que mais participam, visível aos demais colaboradores do portal. Dúvidas ou pedidos sobre a sua participação no ranking podem ser feitos ao RH.",
    ],
  },
  {
    title: "7. Disponibilidade e mudanças",
    items: [
      "O portal pode ficar indisponível em manutenções. Funções marcadas como “Em breve” ainda não estão disponíveis.",
      "Este termo pode ser atualizado. Quando isso acontecer, a nova versão será mostrada no seu próximo acesso e precisará ser aceita para continuar.",
    ],
  },
  {
    title: "8. Aceite",
    paragraphs: [
      "Ao clicar em “Li e aceito”, você declara que leu e concorda com este termo. A data e a hora do aceite ficam registradas. Se não concordar, não será possível usar o portal; em caso de dúvida, fale com o RH da CFFGROUP.",
    ],
  },
];

/** "2026-12-14" → "14/12/2026". */
export function termsVersionLabel(version = PORTAL_TERMS_VERSION): string {
  const [y, m, d] = version.split("-");
  return `${d}/${m}/${y}`;
}
