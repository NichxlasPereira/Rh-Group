/**
 * Termo de uso do Portal Group. Cada colaborador aceita uma vez por versão:
 * ao mudar o texto, troque PORTAL_TERMS_VERSION e todos aceitam de novo no
 * próximo acesso. Rascunho para revisão do RH e do jurídico.
 */

/** Data da versão atual (AAAA-MM-DD), com ".N" quando muda mais de uma vez no mesmo dia. */
export const PORTAL_TERMS_VERSION = "2026-12-14.2";

export interface PortalTermsSection {
  title: string;
  paragraphs?: string[];
  items?: string[];
}

export const PORTAL_TERMS_TITLE = "Termo de uso do Portal Group";

export const PORTAL_TERMS_INTRO =
  "Este termo explica como funciona o Portal Group, o que se espera de quem o utiliza e como os seus dados são tratados. Ele vale para todas as pessoas com acesso ao portal, sejam empregadas (CLT) ou prestadoras de serviços por meio de pessoa jurídica (PJ). Para entrar no portal, leia e aceite as condições abaixo.";

export const PORTAL_TERMS: PortalTermsSection[] = [
  {
    title: "1. O que é o Portal Group",
    paragraphs: [
      "O Portal Group é uma ferramenta digital de comunicação e de organização administrativa da CFFGROUP e das empresas do grupo. Conforme o tipo do seu contrato, por ele você pode enviar documentos de faturamento ao financeiro, abrir chamados no HelpDesk, consultar conteúdos de treinamento, ver as informações do seu cadastro, conhecer os convênios disponíveis e as empresas do grupo.",
    ],
  },
  {
    title: "2. Natureza da relação: CLT e PJ",
    paragraphs: [
      "O uso do portal, por si só, não cria, altera nem extingue nenhuma relação contratual. Cada pessoa continua vinculada ao grupo exclusivamente pelo contrato que assinou, e o portal só reflete o que esse contrato já prevê.",
    ],
    items: [
      "Para quem presta serviços por meio de pessoa jurídica (PJ): o acesso ao portal não constitui nem indica vínculo de emprego com qualquer empresa do grupo. A relação é entre empresas e continua regida apenas pelo contrato de prestação de serviços, com autonomia na forma de executar os serviços, sem subordinação, sem controle de jornada e sem exclusividade, salvo o que o próprio contrato estabelecer.",
      "O portal não é usado para dar ordens, fiscalizar horários, aplicar sanções disciplinares ou avaliar o desempenho de prestadores PJ. Pedidos e combinados sobre os serviços seguem os canais e as condições definidos no contrato entre as empresas.",
      "O envio de notas fiscais pelo portal é apenas um meio prático de entregar o faturamento previsto no contrato de prestação de serviços. Não altera prazos, valores nem condições de pagamento, que continuam sendo os do contrato.",
      "Funções próprias de empregados, como pedidos de folga e comprovantes de jornada, valem somente para quem tem contrato CLT, conforme a legislação trabalhista. Elas não se aplicam a prestadores PJ, mesmo que apareçam na tela.",
      "Conteúdos de treinamento e convênios eventualmente disponíveis a prestadores PJ são oferecidos como apoio, de participação facultativa, e não representam salário, benefício trabalhista, obrigação nem forma de controle, salvo o que o contrato de prestação de serviços prever.",
      "Para quem é empregado (CLT): o portal é mais um canal de comunicação com o empregador e não substitui nem altera o contrato de trabalho, os acordos e as políticas internas.",
      "As palavras usadas nas telas, como “colaborador”, servem só para identificar quem usa o portal e não definem o tipo de relação contratual.",
    ],
  },
  {
    title: "3. Acesso e segurança da conta",
    items: [
      "O acesso é pessoal e intransferível. Você entra com o e-mail corporativo cadastrado, usando a senha criada pelo convite ou a conta Google desse mesmo e-mail.",
      "Não compartilhe a sua senha nem deixe o portal aberto em computadores de outras pessoas. Ao terminar, use “Sair”.",
      "Se suspeitar que alguém usou a sua conta, avise o RH imediatamente.",
      "A sessão expira sozinha depois de 7 dias. O acesso termina quando a sua relação contratual com o grupo se encerra.",
    ],
  },
  {
    title: "4. Uso adequado",
    items: [
      "Use o portal apenas para assuntos ligados ao seu contrato com o grupo.",
      "Envie somente documentos verdadeiros, corretos e de sua responsabilidade, como notas fiscais emitidas pela sua empresa para serviços efetivamente prestados.",
      "Não é permitido tentar acessar dados de outras pessoas, contornar a segurança do sistema, enviar arquivos com vírus ou conteúdo ofensivo.",
      "O uso em desacordo com este termo pode levar à suspensão do acesso e às medidas previstas no respectivo contrato e na lei.",
    ],
  },
  {
    title: "5. Informações internas",
    paragraphs: [
      "As informações exibidas no portal (empresas do grupo, treinamentos, comunicados e documentos) são de uso interno. Não as divulgue fora do grupo sem autorização, observado também o que o seu contrato prevê sobre confidencialidade.",
    ],
  },
  {
    title: "6. Seus dados pessoais (LGPD)",
    paragraphs: [
      "O grupo trata os seus dados de acordo com a Lei Geral de Proteção de Dados (Lei nº 13.709/2018).",
    ],
    items: [
      "Dados tratados: nome, cargo ou função, área, empresa, e-mail corporativo, dados do seu cadastro, foto, notas fiscais e arquivos que você envia, chamados abertos, horas e certificados de treinamento e registros de acesso (data e hora de entrada).",
      "Para quê: oferecer os serviços do portal, processar os pagamentos previstos em contrato, dar suporte de T.I., organizar treinamentos e manter o acesso seguro.",
      "Base legal: execução do contrato, cumprimento de obrigações legais e legítimo interesse do grupo.",
      "Quem vê: apenas as áreas responsáveis (RH, financeiro e T.I.) e os fornecedores que operam o sistema e as ferramentas usadas por ele (hospedagem, Google e Slack), com dever de confidencialidade.",
      "Por quanto tempo: enquanto durar o seu contrato com o grupo e, depois, pelos prazos exigidos por lei.",
      "Seus direitos: confirmar quais dados existem, acessá-los, pedir correção e informações sobre o uso. Para isso, fale com o RH.",
    ],
  },
  {
    title: "7. Ranking de treinamentos",
    paragraphs: [
      "Em “Meus treinamentos”, o portal pode mostrar um ranking com o nome e as horas de treinamento de quem mais participa, visível às demais pessoas com acesso ao portal. O ranking é apenas informativo: não é avaliação de desempenho e não gera prêmio, punição ou obrigação. Dúvidas ou pedidos sobre a sua participação podem ser feitos ao RH.",
    ],
  },
  {
    title: "8. Disponibilidade e mudanças",
    items: [
      "O portal pode ficar indisponível em manutenções. Funções marcadas como “Em breve” ainda não estão disponíveis.",
      "Este termo pode ser atualizado. Quando isso acontecer, a nova versão será mostrada no seu próximo acesso e precisará ser aceita para continuar.",
      "Em caso de conflito entre este termo e o seu contrato (de trabalho ou de prestação de serviços), prevalece o contrato.",
    ],
  },
  {
    title: "9. Aceite",
    paragraphs: [
      "Ao clicar em “Li e aceito”, você declara que leu e concorda com este termo. A data e a hora do aceite ficam registradas. Se não concordar, não será possível usar o portal; em caso de dúvida, fale com o RH da CFFGROUP.",
    ],
  },
];

/** "2026-12-14" ou "2026-12-14.2" → "14/12/2026". */
export function termsVersionLabel(version = PORTAL_TERMS_VERSION): string {
  const [y, m, d] = version.split(".")[0].split("-");
  return `${d}/${m}/${y}`;
}
