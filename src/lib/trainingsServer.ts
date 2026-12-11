import { prisma } from "./prisma";
import { PortalEmployee } from "./portalAccess";
import { RANKING_SIZE, Training, TrainingRanking, TrainingRankingEntry, TrainingsResponse, trainingStats } from "./trainings";

/*
 * Pontos de integração com o sistema de treinamentos (quando a API existir).
 * Credenciais da API ficam em variáveis do Railway, nunca no código.
 */

/**
 * Treinamentos de uma pessoa, já no formato `Training`. Buscar no sistema pelo
 * e-mail corporativo (ou pelo id). null = sistema ainda não ligado.
 */
async function fetchTrainings(employee: PortalEmployee): Promise<Training[] | null> {
  void employee;
  return null;
}

/** O que o ranking precisa de cada pessoa no sistema de treinamentos. */
export interface TrainingActivity {
  /** E-mail corporativo: é por ele que a pessoa é achada no RHGroup. */
  email: string;
  hoursCompleted: number;
  completed: number;
  certificates: number;
}

/**
 * Resumo de todas as pessoas no sistema de treinamentos (uma linha por pessoa).
 * null = sistema ainda não ligado.
 */
async function fetchActivity(): Promise<TrainingActivity[] | null> {
  return null;
}

/** Hoje (AAAA-MM-DD) no horário de Brasília. */
function todaySP(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

/** "Maria Souza" a partir de "Maria Aparecida de Souza". */
function shortName(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1]}` : parts[0] ?? "";
}

/**
 * Ranking de quem mais concluiu horas de treinamento (desempate: mais treinamentos
 * concluídos, depois mais certificados). Só pessoas ativas com conta no RHGroup;
 * quem ainda não concluiu nada fica fora.
 */
export function buildRanking(
  activity: TrainingActivity[],
  people: { id: string; name: string; department: string | null; corporateEmail: string | null }[],
  meId: string,
): TrainingRanking {
  const byEmail = new Map(
    people.filter((p) => p.corporateEmail).map((p) => [p.corporateEmail!.trim().toLowerCase(), p]),
  );
  const seen = new Set<string>();
  const rows = activity
    .map((a) => ({ a, person: byEmail.get(a.email.trim().toLowerCase()) }))
    .filter((r): r is { a: TrainingActivity; person: NonNullable<typeof r.person> } => {
      if (!r.person || seen.has(r.person.id)) return false;
      seen.add(r.person.id);
      return r.a.hoursCompleted > 0 || r.a.completed > 0;
    })
    .sort(
      (x, y) =>
        y.a.hoursCompleted - x.a.hoursCompleted ||
        y.a.completed - x.a.completed ||
        y.a.certificates - x.a.certificates ||
        x.person.name.localeCompare(y.person.name, "pt-BR"),
    );

  const entries: TrainingRankingEntry[] = [];
  rows.forEach((r, i) => {
    const prev = rows[i - 1];
    const tied =
      prev &&
      prev.a.hoursCompleted === r.a.hoursCompleted &&
      prev.a.completed === r.a.completed &&
      prev.a.certificates === r.a.certificates;
    entries.push({
      position: tied ? entries[i - 1].position : i + 1,
      name: shortName(r.person.name),
      company: r.person.department?.trim() || null,
      hours: r.a.hoursCompleted,
      completed: r.a.completed,
      certificates: r.a.certificates,
      me: r.person.id === meId,
    });
  });

  const top = entries.slice(0, RANKING_SIZE);
  const mine = top.some((e) => e.me) ? null : (entries.find((e) => e.me) ?? null);
  return { top, mine, participants: entries.length };
}

/** Tudo o que "Meus treinamentos" mostra: a lista da pessoa, o painel e o ranking. */
export async function trainingsFor(employee: PortalEmployee): Promise<TrainingsResponse> {
  const [trainings, activity] = await Promise.all([fetchTrainings(employee), fetchActivity()]);
  const list = trainings ?? [];
  let ranking: TrainingRanking | null = null;
  if (activity) {
    const people = await prisma.employee.findMany({
      where: { active: true, corporateEmail: { not: null } },
      select: { id: true, name: true, department: true, corporateEmail: true },
    });
    ranking = buildRanking(activity, people, employee.id);
  }
  return { connected: trainings !== null, trainings: list, stats: trainingStats(list, todaySP()), ranking };
}
