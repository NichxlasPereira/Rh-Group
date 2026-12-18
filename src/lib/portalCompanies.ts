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

/**
 * Sites oficiais das empresas do grupo, pelo nome curto (o setor). Só os que
 * estão no ar: para incluir ou tirar um site, ajustar aqui.
 */
const COMPANY_SITES: Record<string, string> = {
  CFFGROUP: "https://cffgroup.com.br",
  TOKITE: "https://tokite.com.br",
  CFFADV: "https://cffadv.com.br",
  NOWPRO: "https://nowpro.tec.br",
  NOWPROAI: "https://nowpro.ai",
  B6ASSETS: "https://b6assets.com.br",
  CLINICOAI: "https://clinicoia.com.br",
  CLINICOIA: "https://clinicoia.com.br",
  BIDFACIL: "https://www.bidfacil.com.br",
};

/** Site da empresa pelo nome curto, sem diferenciar acentos, espaços e maiúsculas. */
export function companySite(sector: string): string | null {
  const key = sector
    .normalize("NFD")
    .replace(/[^a-z0-9]/gi, "")
    .toUpperCase();
  return COMPANY_SITES[key] ?? null;
}
