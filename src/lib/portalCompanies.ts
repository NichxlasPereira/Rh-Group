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
}

export interface PortalCompaniesResponse {
  companies: PortalCompanyCard[];
  /** Pessoas ativas em todo o grupo. */
  people: number;
  /** A pessoa é da própria CFFGROUP. */
  groupMine: boolean;
}
