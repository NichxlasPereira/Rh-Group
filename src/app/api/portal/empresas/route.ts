import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePortalEmployee } from "@/lib/portalAccess";
import { isGroupSector, sectorName } from "@/lib/admission";
import { PortalCompaniesResponse, companyInfo } from "@/lib/portalCompanies";

/**
 * Empresas do grupo para o "Quem somos" do portal: todas as cadastradas (com ou sem
 * CNPJ), menos as que o RH tirou do organograma, com logo, cores, cidade e quantas
 * pessoas trabalham em cada uma.
 * Nada de CNPJ, endereço completo, quem assina ou nomes de pessoas.
 */
export async function GET() {
  const auth = await requirePortalEmployee();
  if ("response" in auth) return auth.response;
  const mySector = auth.employee.department?.trim() ?? "";

  const [companies, bySector] = await Promise.all([
    prisma.contractingCompany.findMany({
      select: {
        hiddenInOrgChart: true,
        id: true,
        name: true,
        shortName: true,
        city: true,
        state: true,
        brandColor: true,
        accentColor: true,
        logoFile: true,
        logoUpdatedAt: true,
      },
    }),
    prisma.employee.groupBy({ by: ["department"], where: { active: true }, _count: { _all: true } }),
  ]);
  const count = new Map(bySector.map((g) => [g.department?.trim() ?? "", g._count._all]));

  // Fora do organograma: a empresa e as pessoas dela também ficam fora daqui.
  const hidden = new Set(companies.filter((c) => c.hiddenInOrgChart).map(sectorName));
  const seen = new Set<string>();
  const cards = companies
    .filter((c) => !c.hiddenInOrgChart)
    .filter((c) => {
      const sector = sectorName(c);
      // A CFFGROUP é o grupo (fica no texto de cima); um setor aparece uma vez só.
      if (isGroupSector(sector) || seen.has(sector)) return false;
      seen.add(sector);
      return true;
    })
    .map((c) => {
      const sector = sectorName(c);
      return {
        id: c.id,
        name: sector,
        legalName: c.name.trim(),
        city: c.city?.trim() || null,
        state: c.state?.trim() || null,
        color: c.brandColor,
        accent: c.accentColor,
        logoUrl: c.logoFile ? `/api/portal/empresas/${c.id}/logo?v=${c.logoUpdatedAt?.getTime() ?? 0}` : null,
        people: count.get(sector) ?? 0,
        mine: sector === mySector,
        ...companyInfo(sector),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  const body: PortalCompaniesResponse = {
    companies: cards,
    people: [...count.entries()].reduce((sum, [sector, n]) => (hidden.has(sector) ? sum : sum + n), 0),
    groupMine: Boolean(mySector) && isGroupSector(mySector),
    groupSite: companyInfo("CFFGROUP").site,
  };
  return NextResponse.json(body);
}
