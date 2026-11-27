import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePortalEmployee } from "@/lib/portalAccess";
import { DISPLAYABLE_IMAGE, SENSITIVE_TYPES, isPhotoDocument, maskFieldValue } from "@/lib/employeeProfile";
import { RECORD_FIELDS } from "@/lib/employeeRecord";
import { PortalProfileData } from "@/lib/portalProfile";
import { DocumentStatus } from "@/lib/admission";
import { portalCompany } from "@/lib/portalCompany";

/**
 * Perfil do próprio colaborador no portal: só leitura e só os dados dele.
 * Dados pessoais sempre mascarados; nada de nomes de quem aprovou, anotações
 * internas do RH ou números de outras pessoas.
 */
export async function GET() {
  const auth = await requirePortalEmployee();
  if ("response" in auth) return auth.response;
  const id = auth.employee.id;

  const [employee, occurrences, documents, admission, company] = await Promise.all([
    prisma.employee.findUnique({
      where: { id },
      include: { area: { select: { name: true } }, manager: { select: { name: true } } },
    }),
    prisma.attendanceOccurrence.findMany({
      where: { employeeId: id, type: { not: "atraso" } },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      select: { id: true, type: true, date: true, endDate: true, justified: true, startTime: true, endTime: true, createdAt: true },
    }),
    prisma.employeeDocument.findMany({
      where: { employeeId: id },
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true, mimeType: true, createdAt: true },
    }),
    prisma.admission.findFirst({
      where: { employeeId: id },
      orderBy: { updatedAt: "desc" },
      include: {
        fields: { select: { key: true, value: true } },
        documents: {
          orderBy: { sortOrder: "asc" },
          select: { id: true, name: true, status: true, reviewedAt: true, files: { select: { mimeType: true } } },
        },
        contractingCompany: { select: { name: true } },
      },
    }),
    portalCompany(auth.employee.department),
  ]);
  if (!employee) return NextResponse.json({ error: "Colaborador não encontrado." }, { status: 404 });

  const onboarding = (key?: string) => (key ? (admission?.fields.find((f) => f.key === key)?.value ?? null) : null);
  const record = RECORD_FIELDS.map((f) => {
    const own = employee[f.key];
    const ownValue = own instanceof Date ? own.toISOString().slice(0, 10) : own;
    const value = ownValue || onboarding(f.onboarding) || null;
    return { key: f.key, label: f.label, type: f.type, value: SENSITIVE_TYPES.has(f.type) ? maskFieldValue(f.type, value) : value };
  });

  const hasPhoto =
    documents.some((d) => isPhotoDocument(d.name) && DISPLAYABLE_IMAGE.test(d.mimeType)) ||
    Boolean(admission?.documents.some((d) => isPhotoDocument(d.name) && d.files.some((f) => DISPLAYABLE_IMAGE.test(f.mimeType))));

  const data: PortalProfileData = {
    employee: {
      name: employee.name,
      role: employee.role,
      department: employee.department,
      areaName: employee.area?.name ?? null,
      areaLead: employee.areaLead,
      managerName: employee.manager?.name ?? null,
      contractType: employee.contractType,
      startDate: employee.startDate?.toISOString() ?? null,
      contractEnd: employee.contractEnd?.toISOString() ?? null,
      folgaAllowance: employee.folgaAllowance,
      createdAt: employee.createdAt.toISOString(),
    },
    companyName: admission?.contractingCompany?.name ?? null,
    brand:
      company && (company.brandColor || company.logoFile)
        ? {
            name: (company.shortName || company.name).trim(),
            color: company.brandColor,
            accent: company.accentColor,
            logoUrl: company.logoFile ? `/api/portal/perfil/logo?v=${company.logoUpdatedAt?.getTime() ?? 0}` : null,
          }
        : null,
    hasPhoto,
    record,
    occurrences: occurrences.map((o) => ({
      ...o,
      type: o.type as PortalProfileData["occurrences"][number]["type"],
      date: o.date.toISOString(),
      endDate: o.endDate.toISOString(),
      createdAt: o.createdAt.toISOString(),
    })),
    documents: documents.map((d) => ({ id: d.id, name: d.name, createdAt: d.createdAt.toISOString() })),
    admission: admission && {
      status: admission.status,
      createdAt: admission.createdAt.toISOString(),
      submittedAt: admission.submittedAt?.toISOString() ?? null,
      documents: admission.documents.map((d) => ({
        id: d.id,
        name: d.name,
        status: d.status as DocumentStatus,
        reviewedAt: d.reviewedAt?.toISOString() ?? null,
      })),
    },
  };
  return NextResponse.json(data);
}
