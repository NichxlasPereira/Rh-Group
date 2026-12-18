/** "Quem somos" no portal: as empresas do grupo como o colaborador vê. */
export interface PortalCompanyCard {
  id: string;
  /** Nome curto (o setor dos colaboradores), ex.: "TOKITE". */
  name: string;
  /** Razão social. */
  legalName: string;
  city: string | null;
  state: string | null;
  color: string | null;
  accent: string | null;
  logoUrl: string | null;
  /** Pessoas ativas na empresa. */
  people: number;
  /** É a empresa de quem está vendo. */
  mine: boolean;
  /** Site oficial, quando a empresa tem um no ar ("Descubra mais"). */
  site: string | null;
  /** O que a empresa faz, numa frase. */
  about: string | null;
  /** Área de atuação (COMPANY_SEGMENTS ou OTHER_SEGMENT). */
  segment: string;
}

export interface PortalCompaniesResponse {
  companies: PortalCompanyCard[];
  /** Pessoas ativas em todo o grupo. */
  people: number;
  /** A pessoa é da própria CFFGROUP. */
  groupMine: boolean;
  /** Site do grupo. */
  groupSite: string | null;
}

/** Áreas de atuação, na ordem em que aparecem no "Quem somos". */
export const COMPANY_SEGMENTS = ["Jurídico e tecnologia", "Crédito e ativos", "Saúde", "Contabilidade"] as const;
/** Empresas que ainda não estão na lista abaixo. */
export const OTHER_SEGMENT = "Outras empresas";

interface CompanyInfo {
  /** O que a empresa faz, numa frase. */
  about?: string;
  segment?: (typeof COMPANY_SEGMENTS)[number];
  /** Site oficial, só se estiver no ar. */
  site?: string;
}

/**
 * O que cada empresa do grupo faz, a área e o site, pelo nome curto (o setor).
 * Para incluir uma empresa, mudar uma frase ou um site, ajustar aqui.
 */
const COMPANY_INFO: Record<string, CompanyInfo> = {
  CFFGROUP: { site: "https://cffgroup.com.br" },
  CFFADV: { about: "Advocacia empresarial.", segment: "Jurídico e tecnologia", site: "https://cffadv.com.br" },
  NOWPRO: { about: "IA, dados e automação para o jurídico.", segment: "Jurídico e tecnologia", site: "https://nowpro.tec.br" },
  NOWPROAI: { about: "Inteligência artificial para o Direito.", segment: "Jurídico e tecnologia", site: "https://nowpro.ai" },
  TOKITE: { about: "Recuperação de crédito.", segment: "Crédito e ativos", site: "https://tokite.com.br" },
  B6ASSETS: { about: "Ativos alternativos e situações especiais.", segment: "Crédito e ativos", site: "https://b6assets.com.br" },
  B3ASSETS: { about: "Ativos e participações.", segment: "Crédito e ativos" },
  BIDFACIL: { about: "Gestão de ativos e negócios.", segment: "Crédito e ativos", site: "https://www.bidfacil.com.br" },
  CLINICOAI: { about: "Saúde e telemedicina com tecnologia.", segment: "Saúde", site: "https://clinicoia.com.br" },
  CONTEI: { about: "Contabilidade.", segment: "Contabilidade" },
};
// Grafias alternativas do mesmo nome curto.
COMPANY_INFO.CLINICOIA = COMPANY_INFO.CLINICOAI;
COMPANY_INFO.CONTTEI = COMPANY_INFO.CONTEI;

/** Dados da empresa pelo nome curto, sem diferenciar acentos, espaços e maiúsculas. */
export function companyInfo(sector: string): { about: string | null; segment: string; site: string | null } {
  const key = sector
    .normalize("NFD")
    .replace(/[^a-z0-9]/gi, "")
    .toUpperCase();
  const info = COMPANY_INFO[key] ?? {};
  return { about: info.about ?? null, segment: info.segment ?? OTHER_SEGMENT, site: info.site ?? null };
}
