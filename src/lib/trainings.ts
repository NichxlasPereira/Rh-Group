/**
 * Meus treinamentos (portal do colaborador). Os dados virão do sistema de
 * treinamentos com certificados, por API (ver trainingsServer.ts). Este é o
 * formato que o portal mostra; a integração converte a resposta do sistema
 * para ele.
 */

export type TrainingStatus = "pendente" | "andamento" | "concluido";

export const TRAINING_STATUS_LABEL: Record<TrainingStatus, string> = {
  pendente: "Não iniciado",
  andamento: "Em andamento",
  concluido: "Concluído",
};

export interface Training {
  id: string;
  title: string;
  /** Quem oferece ou a área (opcional). */
  provider: string | null;
  status: TrainingStatus;
  /** 0 a 100, quando o sistema informa. */
  progress: number | null;
  /** Carga horária em horas. */
  hours: number | null;
  /** Prazo para concluir (AAAA-MM-DD). */
  dueDate: string | null;
  /** Quando concluiu (AAAA-MM-DD). */
  completedAt: string | null;
  /** Onde fazer o treinamento (link do sistema), se houver. */
  accessUrl: string | null;
  /** Certificado para baixar, quando concluído. */
  certificateUrl: string | null;
}

/**
 * Meta anual de horas de treinamento por pessoa (o anel do painel).
 * Ajustar aqui quando a empresa definir a meta.
 */
export const ANNUAL_HOURS_GOAL = 40;

/** Números do painel de "Meus treinamentos". */
export interface TrainingStats {
  /** Soma da carga horária dos treinamentos concluídos. */
  hoursCompleted: number;
  /** Horas concluídas no ano corrente (o anel da meta). */
  hoursThisYear: number;
  goalHours: number;
  /** O prazo mais próximo entre os que faltam fazer (AAAA-MM-DD), ou null. */
  nextDue: { title: string; dueDate: string } | null;
  /** Concluídos com certificado. */
  certificates: number;
  completed: number;
  inProgress: number;
  notStarted: number;
}

/** Uma linha do ranking: quem mais concluiu horas de treinamento. */
export interface TrainingRankingEntry {
  /** Empates dividem a posição (1, 2, 2, 4). */
  position: number;
  /** Nome e último sobrenome. */
  name: string;
  /** Empresa (setor) da pessoa. */
  company: string | null;
  hours: number;
  completed: number;
  certificates: number;
  /** É quem está vendo. */
  me: boolean;
}

export interface TrainingRanking {
  /** As primeiras posições. */
  top: TrainingRankingEntry[];
  /** A posição de quem está vendo, quando fica fora do top (ou null se ainda não pontuou). */
  mine: TrainingRankingEntry | null;
  /** Quantas pessoas já concluíram algum treinamento. */
  participants: number;
}

export interface TrainingsResponse {
  /** false enquanto o sistema de treinamentos não estiver ligado. */
  connected: boolean;
  trainings: Training[];
  stats: TrainingStats;
  /** null enquanto o sistema de treinamentos não estiver ligado. */
  ranking: TrainingRanking | null;
}

/** Quantas posições o ranking mostra. */
export const RANKING_SIZE = 10;

/** today: AAAA-MM-DD no horário de Brasília. */
export function trainingStats(trainings: Training[], today: string): TrainingStats {
  const done = trainings.filter((t) => t.status === "concluido");
  const year = today.slice(0, 4);
  const next = trainings
    .filter((t) => t.status !== "concluido" && t.dueDate)
    .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!))[0];
  return {
    hoursCompleted: done.reduce((sum, t) => sum + (t.hours ?? 0), 0),
    // Sem data de conclusão, conta no ano (o sistema nem sempre informa).
    hoursThisYear: done
      .filter((t) => !t.completedAt || t.completedAt.slice(0, 4) === year)
      .reduce((sum, t) => sum + (t.hours ?? 0), 0),
    goalHours: ANNUAL_HOURS_GOAL,
    nextDue: next ? { title: next.title, dueDate: next.dueDate!.slice(0, 10) } : null,
    certificates: done.filter((t) => t.certificateUrl).length,
    completed: done.length,
    inProgress: trainings.filter((t) => t.status === "andamento").length,
    notStarted: trainings.filter((t) => t.status === "pendente").length,
  };
}
