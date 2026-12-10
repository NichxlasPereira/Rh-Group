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

export interface TrainingsResponse {
  /** false enquanto o sistema de treinamentos não estiver ligado. */
  connected: boolean;
  trainings: Training[];
}
