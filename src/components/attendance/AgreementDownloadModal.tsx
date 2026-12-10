"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { Modal } from "../Modal";
import { Button } from "../Button";
import { Select } from "../Select";
import { IconArrowDownTray } from "../icons";
import { Field, inputClass } from "./formControls";
import { ContractingCompanyInfo, sectorName } from "@/lib/admission";

type AgreementKind = "nda" | "imagem";
const AGREEMENT_KINDS: AgreementKind[] = ["nda", "imagem"];

const LABEL: Record<AgreementKind, string> = {
  nda: "Acordo de confidencialidade",
  imagem: "Termo de uso de imagem",
};

interface AgreementDownloadModalProps {
  open: boolean;
  onClose: () => void;
  employee: { id: string; name: string; department: string | null };
  companies: ContractingCompanyInfo[];
}

/**
 * Termos preenchidos para quem já é colaborador (entrou sem o onboarding
 * digital ou precisa de nova via): a empresa escolhida e os dados da ficha.
 */
export function AgreementDownloadModal({ open, onClose, employee, companies }: AgreementDownloadModalProps) {
  const sorted = [...companies].sort((a, b) => sectorName(a).localeCompare(sectorName(b), "pt-BR"));
  const initial = companies.find((c) => sectorName(c) === employee.department)?.id ?? "";
  const [companyId, setCompanyId] = useState(initial);
  const [busy, setBusy] = useState<AgreementKind | null>(null);
  const company = companies.find((c) => c.id === companyId);

  async function download(kind: AgreementKind) {
    if (!companyId) return toast.error("Escolha a empresa contratante.");
    setBusy(kind);
    try {
      const res = await fetch(`/api/employees/${employee.id}/termos/${kind}?empresa=${encodeURIComponent(companyId)}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Não foi possível gerar o termo.");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${LABEL[kind]} - ${employee.name}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro inesperado.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Gerar termos preenchidos"
      footer={
        <Button variant="ghost" onClick={onClose}>
          Fechar
        </Button>
      }
    >
      <div className="flex flex-col gap-4 text-sm">
        <p className="text-muted">
          Os termos saem com os dados da ficha de <strong className="text-ink">{employee.name}</strong> (ou do onboarding, se a pessoa passou por
          um) e com a empresa escolhida. O que faltar na ficha sai em branco, para completar à mão.
        </p>
        <Field label="Empresa contratante">
          <Select value={companyId} onChange={(e) => setCompanyId(e.target.value)} className={inputClass(false)}>
            <option value="">Escolha…</option>
            {sorted.map((c) => (
              <option key={c.id} value={c.id}>
                {sectorName(c)}
              </option>
            ))}
          </Select>
        </Field>
        {company && (
          <p className="-mt-2 text-xs text-muted">
            Assina pela empresa: {company.signerName} · {company.signerRole}
          </p>
        )}
        <div className="flex flex-col gap-2 sm:flex-row">
          {AGREEMENT_KINDS.map((kind) => (
            <Button
              key={kind}
              variant="ghost"
              onClick={() => download(kind)}
              disabled={!companyId || busy !== null}
              className="flex-1 !rounded-[12px]"
            >
              <IconArrowDownTray className="h-4 w-4" />
              {busy === kind ? "Gerando..." : LABEL[kind]}
            </Button>
          ))}
        </div>
        <p className="text-xs text-muted">
          Os termos trazem CPF, RG e endereço: o download fica registrado no histórico de acesso aos dados da ficha (LGPD).
        </p>
      </div>
    </Modal>
  );
}
