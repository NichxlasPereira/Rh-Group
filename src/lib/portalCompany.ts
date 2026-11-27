import { prisma } from "./prisma";
import { isGroupSector } from "./admission";

/**
 * Empresa do colaborador no portal: a empresa com CNPJ cujo nome de setor é o setor
 * dele (a CFFGROUP fica de fora: usa a arte da CFF). null quando não há.
 */
export async function portalCompany(department: string | null) {
  if (!department || isGroupSector(department)) return null;
  const companies = await prisma.contractingCompany.findMany({
    where: { cnpj: { not: null } },
    select: { id: true, name: true, shortName: true, logoFile: true, logoMime: true, logoUpdatedAt: true, brandColor: true, accentColor: true },
  });
  return companies.find((c) => (c.shortName || c.name).trim() === department.trim()) ?? null;
}
