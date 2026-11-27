import { DocumentStatus } from "./admission";
import { OccurrenceType } from "./attendance";

/** Perfil do colaborador no portal (só leitura, dados pessoais mascarados). */
export interface PortalProfileData {
  employee: {
    name: string;
    role: string | null;
    department: string | null;
    areaName: string | null;
    areaLead: boolean;
    managerName: string | null;
    contractType: string | null;
    startDate: string | null;
    contractEnd: string | null;
    folgaAllowance: number;
    createdAt: string;
  };
  companyName: string | null;
  /** Identidade da empresa do colaborador (arte do topo do perfil). */
  brand: { name: string; color: string | null; accent: string | null; logoUrl: string | null } | null;
  hasPhoto: boolean;
  record: { key: string; label: string; type: string; value: string | null }[];
  occurrences: {
    id: string;
    type: OccurrenceType;
    date: string;
    endDate: string;
    justified: boolean;
    startTime: string | null;
    endTime: string | null;
    createdAt: string;
  }[];
  /** Documentos que o RH guardou na ficha. */
  documents: { id: string; name: string; createdAt: string }[];
  admission: {
    status: string;
    createdAt: string;
    submittedAt: string | null;
    documents: { id: string; name: string; status: DocumentStatus; reviewedAt: string | null }[];
  } | null;
}
