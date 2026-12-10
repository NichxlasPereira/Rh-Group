"use client";

import { RhShell, RhSection } from "../attendance/RhShell";
import { IconBuildings, IconCalendarPlus, IconClock, IconFile, IconHome, IconKey, IconLaptop, IconMedical, IconSchool, IconUser } from "../icons";

export type PortalView = "inicio" | "nota" | "chamado" | "treinamentos" | "acesso" | "empresas" | "perfil";

const SECTIONS: RhSection<PortalView>[] = [
  { key: "inicio", label: "Início", icon: IconHome },
  { key: "nota", label: "Nota fiscal", icon: IconFile },
  { key: "chamado", label: "HelpDesk", icon: IconLaptop },
  { key: "treinamentos", label: "Treinamentos", icon: IconSchool },
  { key: "acesso", label: "Acesso", icon: IconKey },
  { key: "empresas", label: "Quem somos", icon: IconBuildings },
  { key: "perfil", label: "Meu perfil", icon: IconUser },
];

/** O que vem depois no portal: aparece no Início, mas ainda não abre. */
export const PORTAL_SOON = [
  { label: "Enviar atestado", icon: IconMedical },
  { label: "Pedir folga", icon: IconCalendarPlus },
  { label: "Comprovante de horas", icon: IconClock },
];

interface PortalShellProps {
  employee: { name: string; role: string | null; department: string | null };
  view: PortalView;
  onNavigate: (view: PortalView) => void;
  onLogout: () => void;
  title: string;
  subtitle?: string;
  /** Sem a faixa (a tela traz a própria, como o perfil). */
  hideBand?: boolean;
  children: React.ReactNode;
}

/** Portal com a mesma estrutura do RH: menu de ícones, faixa grafite e menu da conta. */
export function PortalShell({ employee, view, onNavigate, onLogout, title, subtitle, hideBand, children }: PortalShellProps) {
  return (
    <RhShell
      sections={SECTIONS}
      active={view}
      onChange={onNavigate}
      user={{ name: employee.name, role: "member", label: employee.role || "Colaborador" }}
      onLogout={onLogout}
      moduleLabel="Portal"
      navLabel="Portal do colaborador"
      otherModules={[]}
      title={title}
      description={subtitle ?? ""}
      hideHeader={hideBand}
    >
      {children}
    </RhShell>
  );
}
