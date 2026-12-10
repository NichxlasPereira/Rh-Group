import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireFrequenciaUser } from "@/lib/frequenciaAccess";
import {
  AGREEMENTS,
  COMPANY_ADDRESS_PLACEHOLDERS,
  agreementTemplate,
  fillAgreementTemplate,
  isAgreementKind,
  renderAgreementPdf,
  splitCep,
  templatePlaceholders,
} from "@/lib/agreements";

type Params = { params: Promise<{ id: string; kind: string }> };

/**
 * Termo (acordo de confidencialidade ou uso de imagem) preenchido com os dados
 * da ficha do colaborador e da empresa escolhida, para quem entrou sem o
 * onboarding digital. Traz dados pessoais completos: o acesso fica registrado
 * com o nome de quem gerou (LGPD), como no "ver dados completos" da ficha.
 * Dado que falta na ficha sai em branco, para completar à mão.
 */
export async function GET(request: NextRequest, { params }: Params) {
  const auth = await requireFrequenciaUser();
  if ("response" in auth) return auth.response;
  const { id, kind } = await params;
  if (!isAgreementKind(kind)) return NextResponse.json({ error: "Termo não encontrado." }, { status: 404 });

  const employee = await prisma.employee.findUnique({ where: { id } });
  if (!employee) return NextResponse.json({ error: "Colaborador não encontrado." }, { status: 404 });

  const companyId = request.nextUrl.searchParams.get("empresa");
  const company = companyId ? await prisma.contractingCompany.findUnique({ where: { id: companyId } }) : null;
  if (!company) return NextResponse.json({ error: "Escolha a empresa contratante." }, { status: 400 });

  const { text } = await agreementTemplate(kind);
  const used = templatePlaceholders(text);
  const companyField: Record<string, string | null> = {
    EMPRESA_NATUREZA: company.legalNature,
    EMPRESA_CNPJ: company.cnpj,
    EMPRESA_ENDERECO: company.address,
    EMPRESA_BAIRRO: company.district,
    EMPRESA_CIDADE: company.city,
    EMPRESA_UF: company.state,
    EMPRESA_CEP: company.cep,
  };
  if (COMPANY_ADDRESS_PLACEHOLDERS.some((key) => used.has(key) && !companyField[key])) {
    return NextResponse.json(
      { error: "Complete o cadastro da empresa (CNPJ e endereço da sede) em Onboarding › Configurações dos termos." },
      { status: 409 }
    );
  }

  // Ficha primeiro; o que estiver vazio vem do onboarding digital, se a pessoa passou por um.
  const admission = await prisma.admission.findFirst({
    where: { employeeId: id },
    orderBy: { updatedAt: "desc" },
    include: { fields: { select: { key: true, value: true } } },
  });
  const onboarding = (key: string) => admission?.fields.find((f) => f.key === key)?.value?.trim() || "";
  let address = employee.address?.trim() || onboarding("endereco");
  if (address && employee.cep && !splitCep(address).cep) address = `${address}, CEP ${employee.cep}`;
  const candidate: Record<string, string> = {
    nome: employee.name,
    nacionalidade: onboarding("nacionalidade"),
    estadocivil: onboarding("estadocivil"),
    nascimento: employee.birthDate ? employee.birthDate.toISOString().slice(0, 10) : onboarding("nascimento"),
    rg: employee.rg?.trim() || onboarding("rg"),
    cpf: employee.cpf?.trim() || onboarding("cpf"),
    email: employee.personalEmail?.trim() || onboarding("email") || employee.corporateEmail?.trim() || "",
    endereco: address,
  };

  await prisma.employeeDataView.create({ data: { employeeId: id, viewedBy: auth.user.name } });

  const filled = fillAgreementTemplate(text, { company, candidate });
  const { fileName } = AGREEMENTS[kind];
  const pdf = await renderAgreementPdf(kind, filled, `${fileName} – ${employee.name}`);
  const fullName = `${fileName} - ${employee.name}.pdf`;
  const asciiName = `${fileName.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, "-")}.pdf`;
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(fullName)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
