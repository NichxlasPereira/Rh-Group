/**
 * Prestador PJ x empregado: o PJ não tem controle de presença (faltas, atestados,
 * folgas, horas), saldo de folgas nem gestor; a linguagem também é de contrato
 * ("prestador", "encerrar contrato"), para não sugerir vínculo de emprego.
 */
export const isPJ = (contractType: string | null | undefined): boolean => contractType === "PJ";

export const PJ_NO_OCCURRENCES =
  "Prestador PJ não tem ocorrências de presença (faltas, atestados, folgas ou horas): isso indicaria controle de jornada. Pausas e entregas são combinadas no contrato.";

/** "Colaborador" para empregados, "Prestador PJ" para PJ. */
export const workerLabel = (contractType: string | null | undefined): string =>
  isPJ(contractType) ? "Prestador PJ" : "Colaborador";
