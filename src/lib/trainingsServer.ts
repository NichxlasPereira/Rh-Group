import { PortalEmployee } from "./portalAccess";
import { TrainingsResponse } from "./trainings";

/**
 * Treinamentos do colaborador. Ponto único de integração com o sistema de
 * treinamentos: quando a API existir, buscar aqui os treinamentos da pessoa
 * (pelo e-mail corporativo ou pelo id) e converter para o formato `Training`.
 * Credenciais da API ficam em variáveis do Railway, nunca no código.
 */
export async function trainingsFor(employee: PortalEmployee): Promise<TrainingsResponse> {
  void employee;
  return { connected: false, trainings: [] };
}
