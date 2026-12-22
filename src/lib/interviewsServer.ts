import { createHash, randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { InterviewLink, Prisma } from "@prisma/client";
import { addDays, eventSpans, holidaysBetween, toEventInfo } from "./calendar";
import { prisma } from "./prisma";
import {
  GuestData,
  InterviewsData,
  MIN_NOTICE_MS,
  PublicBooking,
  PublicInterviews,
  SlotInfo,
  WINDOW_DAYS,
  brDay,
  brTime,
  firstNameKey,
  interviewEnd,
  isOnline,
  parsePlace,
  parseSingleSlot,
  phoneDigits,
  shortWhen,
  weekdayOf,
  weeklyDates,
} from "./interviews";
import { CLOSED_STAGES, STAGES, Stage } from "./selecao";

type Tx = Prisma.TransactionClient;
const DAY = 86_400_000;
/** O calendário guarda um ano de histórico na tela. */
const HISTORY_DAYS = 370;

const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");
const isToken = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{20,64}$/.test(v);

/** Erro com mensagem para a tela. */
export class InterviewError extends Error {
  constructor(
    message: string,
    readonly status = 409
  ) {
    super(message);
  }
}
export const SLOT_TAKEN = "Esse horário acabou de ser preenchido. Escolha outro.";

const prismaCode = (err: unknown) => (err instanceof Prisma.PrismaClientKnownRequestError ? err.code : null);
/** O índice único do horário (ou o próprio horário, excluído nesse meio-tempo) recusou. */
function slotLost(err: unknown): boolean {
  const code = prismaCode(err);
  return code === "P2003" || (code === "P2002" && JSON.stringify((err as Prisma.PrismaClientKnownRequestError).meta ?? {}).includes("slotId"));
}

/** O SQLite grava um de cada vez: com muita gente ao mesmo tempo, espera e tenta de novo. */
async function write<T>(run: (tx: Tx) => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await prisma.$transaction(run, { maxWait: 10_000, timeout: 15_000 });
    } catch (err) {
      const busy = ["P1008", "P2028", "P2034"].includes(prismaCode(err) ?? "") || /database is locked|SQLITE_BUSY/i.test(String(err));
      if (!busy || attempt >= 6) throw err;
      await new Promise((r) => setTimeout(r, attempt * 60 + Math.random() * 120));
    }
  }
}

/** Horário que ainda pode ser oferecido: a data não foi tirada e o horário semanal não foi removido. */
const ACTIVE: Prisma.InterviewSlotWhereInput = {
  skipped: false,
  OR: [{ weeklyId: null }, { weekly: { is: { active: true } } }],
};

// ---------------------------------------------------------------- horários da semana

/** Dias sem entrevista: feriados e, do calendário do RH, feriados e recessos de todas as empresas. */
async function closedDays(from: string, to: string): Promise<Map<string, string>> {
  const days = new Map(holidaysBetween(from, to).filter((h) => h.type === "feriado").map((h) => [h.day, h.title]));
  const events = await prisma.calendarEvent.findMany({ where: { type: { in: ["feriado", "recesso"] } } });
  for (const e of events.map(toEventInfo)) {
    if (e.departments.length) continue;
    for (const span of eventSpans(e, from, to)) {
      for (let d = span.start < from ? from : span.start; d <= span.end && d <= to; d = addDays(d, 1)) if (!days.has(d)) days.set(d, e.title);
    }
  }
  return days;
}

/**
 * Cria os horários com data das próximas semanas a partir dos semanais. Roda a cada leitura; repetir
 * não muda nada. Data com outro horário na mesma hora (marcado, avulso ou tirado pelo RH) fica como está.
 */
async function openWeeks(now = new Date()): Promise<{ until: string; closed: Map<string, string> }> {
  const today = brDay(now);
  const until = addDays(today, WINDOW_DAYS - 1);
  const [rules, closed] = await Promise.all([prisma.interviewWeekly.findMany({ where: { active: true } }), closedDays(today, until)]);
  const wanted = weeklyDates(rules, today, until, new Set(closed.keys()), now);
  const missing = async (db: Tx) => {
    if (!wanted.length) return [];
    const taken = await db.interviewSlot.findMany({ where: { startsAt: { in: wanted.map((w) => w.start) } }, select: { startsAt: true } });
    const times = new Set(taken.map((t) => t.startsAt.getTime()));
    return wanted.filter((w) => !times.has(w.start.getTime()));
  };
  if ((await missing(prisma)).length) {
    await write(async (tx) => {
      for (const { rule, start } of await missing(tx)) {
        // O horário semanal pode ter sido mudado ou removido depois da leitura.
        const current = await tx.interviewWeekly.findFirst({ where: { id: rule.id, active: true } });
        if (!current) continue;
        await tx.interviewSlot.upsert({
          where: { weeklyId_startsAt: { weeklyId: rule.id, startsAt: start } },
          update: {},
          create: {
            weeklyId: rule.id,
            startsAt: start,
            endsAt: interviewEnd(start),
            jobId: current.jobId,
            location: current.location,
            createdBy: current.createdBy,
          },
        });
      }
    });
  }
  // Feriado ou recesso cadastrado depois: os horários livres daquele dia saem.
  if (closed.size) {
    const free = await prisma.interviewSlot.findMany({
      where: { weeklyId: { not: null }, startsAt: { gt: now }, booking: { is: null } },
      select: { id: true, startsAt: true },
    });
    const ids = free.filter((s) => closed.has(brDay(s.startsAt))).map((s) => s.id);
    if (ids.length) await write((tx) => tx.interviewSlot.deleteMany({ where: { id: { in: ids }, booking: { is: null } } }));
  }
  return { until, closed };
}

/** Horários livres, de agora em diante, naqueles dias da semana e horas. */
async function dropFutureFree(tx: Tx, weeklyIds: string[]) {
  await tx.interviewSlot.deleteMany({ where: { weeklyId: { in: weeklyIds }, startsAt: { gt: new Date() }, booking: { is: null } } });
}

type Place = { jobId: string | null; location: string | null };

/** Adiciona horários semanais, pulando os que já existem no mesmo dia da semana e hora. */
export async function addWeekly(entries: { weekday: number; time: string }[], place: Place, user: string): Promise<{ created: number; skipped: number }> {
  return write(async (tx) => {
    let created = 0;
    for (const { weekday, time } of entries) {
      const known = await tx.interviewWeekly.findUnique({ where: { weekday_time: { weekday, time } } });
      if (known?.active) continue;
      if (known) {
        await dropFutureFree(tx, [known.id]);
        await tx.interviewWeekly.update({ where: { id: known.id }, data: { ...place, active: true, createdBy: user } });
      } else {
        await tx.interviewWeekly.create({ data: { weekday, time, ...place, createdBy: user } });
      }
      created++;
    }
    // Datas tiradas antes nesses mesmos horários voltam a valer.
    const wanted = new Set(entries.map((e) => `${e.weekday} ${e.time}`));
    const skipped = await tx.interviewSlot.findMany({ where: { skipped: true, startsAt: { gt: new Date() }, booking: { is: null } } });
    const back = skipped.filter((s) => wanted.has(`${weekdayOf(brDay(s.startsAt))} ${brTime(s.startsAt)}`)).map((s) => s.id);
    if (created && back.length) await tx.interviewSlot.deleteMany({ where: { id: { in: back } } });
    return { created, skipped: entries.length - created };
  });
}

/**
 * Muda a vaga e o formato do horário semanal. As entrevistas já marcadas nele acompanham só o
 * formato (o link novo da chamada). Devolve quantas são, para o RH avisar.
 */
export async function changeWeekly(id: string, place: Place): Promise<{ booked: number }> {
  return write(async (tx) => {
    const rule = await tx.interviewWeekly.findFirst({ where: { id, active: true } });
    if (!rule) throw new InterviewError("Esse horário não existe mais.", 404);
    await tx.interviewWeekly.update({ where: { id }, data: place });
    const future = { weeklyId: id, startsAt: { gt: new Date() } };
    await tx.interviewSlot.updateMany({ where: { ...future, booking: { is: null } }, data: place });
    if (rule.location === place.location) return { booked: 0 };
    const booked = await tx.interviewSlot.updateMany({ where: { ...future, booking: { isNot: null } }, data: { location: place.location } });
    return { booked: booked.count };
  });
}

/** Remove o horário da semana: os livres somem; as entrevistas marcadas continuam. */
export async function removeWeekly(id: string): Promise<void> {
  await write(async (tx) => {
    await tx.interviewWeekly.updateMany({ where: { id }, data: { active: false } });
    await dropFutureFree(tx, [id]);
  });
}

/** Tira só estas datas (horários livres); o horário semanal continua nas outras. */
export async function skipSlots(ids: string[]): Promise<number> {
  return (await write((tx) => tx.interviewSlot.updateMany({ where: { id: { in: ids }, booking: { is: null } }, data: { skipped: true } }))).count;
}

/** Vaga que vai ser excluída: os horários só dela saem junto (senão virariam horários de todas as vagas). */
export async function dropFreeSlotsOfJobs(tx: Tx, jobIds: string[]): Promise<void> {
  await tx.interviewWeekly.updateMany({ where: { jobId: { in: jobIds } }, data: { active: false } });
  await tx.interviewSlot.deleteMany({ where: { jobId: { in: jobIds }, booking: { is: null } } });
}

// ---------------------------------------------------------------- RH: leitura

export async function loadInterviews(now = new Date()): Promise<InterviewsData> {
  const { until, closed } = await openWeeks(now);
  const [slots, weekly, oldLinks, linkToken] = await Promise.all([
    prisma.interviewSlot.findMany({
      where: { startsAt: { gte: new Date(now.getTime() - HISTORY_DAYS * DAY) }, OR: [{ booking: { isNot: null } }, ACTIVE] },
      orderBy: { startsAt: "asc" },
      include: { job: { select: { title: true } }, booking: { include: { candidate: true } } },
    }),
    prisma.interviewWeekly.findMany({
      where: { active: true },
      orderBy: { time: "asc" },
      include: { job: { select: { title: true, status: true } } },
    }),
    prisma.interviewLink.findMany({
      where: { expiresAt: { gte: now }, id: { not: PERMANENT_LINK } },
      orderBy: { createdAt: "desc" },
      include: { job: { select: { title: true } } },
    }),
    permanentToken(),
  ]);
  return {
    slots: slots.map(
      (s): SlotInfo => ({
        id: s.id,
        start: s.startsAt.toISOString(),
        end: s.endsAt.toISOString(),
        jobId: s.jobId,
        jobTitle: s.job?.title ?? null,
        interviewer: s.interviewer,
        location: s.location,
        weekly: !!s.weeklyId,
        booking: s.booking && {
          id: s.booking.id,
          candidateId: s.booking.candidateId,
          candidateName: s.booking.candidate.name,
          contact: s.booking.candidate.contact,
          jobTitle: s.booking.candidate.jobTitle,
          stage: STAGES.includes(s.booking.candidate.stage as Stage) ? (s.booking.candidate.stage as Stage) : "fase1",
          byCandidate: !s.booking.createdBy,
          createdBy: s.booking.createdBy,
        },
      })
    ),
    weekly: weekly.map((w) => ({
      id: w.id,
      weekday: w.weekday,
      time: w.time,
      jobId: w.jobId,
      jobTitle: w.job?.title ?? null,
      location: w.location,
      offered: !w.job || w.job.status === "aberta",
    })),
    linkToken,
    oldLinks: oldLinks.map((l) => ({ id: l.id, title: l.title, jobTitle: l.job?.title ?? null, expiresAt: l.expiresAt.toISOString() })),
    until,
    closed: [...closed].map(([day, title]) => ({ day, title })),
  };
}

// ---------------------------------------------------------------- RH: marcar, remarcar e cancelar

/** Horário pedido pelo RH: um livre (slotId) ou outro dia e hora (day, time, online, meetUrl). */
async function wantedSlot(tx: Tx, body: Record<string, unknown>, base: { jobId: string | null; createdBy: string }): Promise<string> {
  if (typeof body.slotId === "string" && body.slotId) {
    const slot = await tx.interviewSlot.findFirst({ where: { AND: [{ id: body.slotId, booking: { is: null } }, ACTIVE] } });
    if (!slot) throw new InterviewError(SLOT_TAKEN);
    if (slot.startsAt <= new Date()) throw new InterviewError("Esse horário já passou.", 400);
    return slot.id;
  }
  const single = parseSingleSlot(body);
  if ("error" in single) throw new InterviewError(single.error, 400);
  const place = parsePlace(body);
  if ("error" in place) throw new InterviewError(place.error, 400);
  const same = await tx.interviewSlot.findMany({ where: { startsAt: single.start }, include: { booking: { select: { id: true } } }, orderBy: { skipped: "asc" } });
  if (same.some((s) => s.booking)) throw new InterviewError(`Já existe uma entrevista marcada em ${shortWhen(single.start)}. Escolha outro horário.`);
  // Horário livre (ou tirado da agenda) na mesma hora: usa o mesmo, para não oferecer duas vezes.
  if (same.length) {
    await tx.interviewSlot.update({ where: { id: same[0].id }, data: { ...place, skipped: false } });
    return same[0].id;
  }
  return (await tx.interviewSlot.create({ data: { ...base, ...place, startsAt: single.start, endsAt: single.end } })).id;
}

const asTaken = (err: unknown): never => {
  if (slotLost(err)) throw new InterviewError(SLOT_TAKEN);
  throw err;
};

/** O RH marca a entrevista de um candidato que já está no quadro. */
export async function bookByHr(body: Record<string, unknown>, user: string): Promise<void> {
  await write(async (tx) => {
    const candidate =
      typeof body.candidateId === "string" ? await tx.jobCandidate.findUnique({ where: { id: body.candidateId } }) : null;
    if (!candidate) throw new InterviewError("Escolha o candidato.", 400);
    const next = await tx.interviewBooking.findFirst({
      where: { candidateId: candidate.id, slot: { is: { startsAt: { gt: new Date() } } } },
      include: { slot: true },
    });
    if (next?.slot) {
      throw new InterviewError(`${candidate.name} já tem entrevista em ${shortWhen(next.slot.startsAt)}. Remarque aquela.`);
    }
    const slotId = await wantedSlot(tx, body, { jobId: candidate.jobId, createdBy: user });
    await tx.interviewBooking.create({ data: { slotId, candidateId: candidate.id, createdBy: user } });
  }).catch(asTaken);
}

const activeBooking = async (tx: Tx, id: string) => {
  const booking = await tx.interviewBooking.findUnique({ where: { id }, include: { slot: true } });
  if (!booking?.slot) throw new InterviewError("Essa entrevista não está mais marcada.", 404);
  return { ...booking, slot: booking.slot };
};

/** Remarca: o card continua o mesmo; o horário antigo volta a ficar livre ou sai da agenda. */
export async function moveBooking(id: string, body: Record<string, unknown>, user: string): Promise<void> {
  await write(async (tx) => {
    const booking = await activeBooking(tx, id);
    const slotId = await wantedSlot(tx, body, { jobId: booking.slot.jobId, createdBy: user });
    await tx.interviewBooking.update({ where: { id }, data: { slotId } });
    if (body.oldSlot === "remover") await tx.interviewSlot.update({ where: { id: booking.slot.id }, data: { skipped: true } });
  }).catch(asTaken);
}

async function release(tx: Tx, booking: { id: string; slot: { id: string; startsAt: Date } }, drop: boolean) {
  await tx.interviewBooking.update({
    where: { id: booking.id },
    data: { slotId: null, canceledAt: new Date(), canceledStart: booking.slot.startsAt },
  });
  if (drop) await tx.interviewSlot.update({ where: { id: booking.slot.id }, data: { skipped: true } });
}

/** Cancela: o card fica no quadro, sem entrevista. */
export async function cancelBooking(id: string, drop: boolean): Promise<void> {
  await write(async (tx) => release(tx, await activeBooking(tx, id), drop));
}

/** Card que saiu do processo (reprovado, desistiu, banco): as entrevistas futuras dele soltam o horário. */
export async function releaseFutureInterviews(candidateId: string, stage: string): Promise<string[]> {
  if (!CLOSED_STAGES.includes(stage as Stage)) return [];
  return write(async (tx) => {
    const list = await tx.interviewBooking.findMany({
      where: { candidateId, slot: { is: { startsAt: { gt: new Date() } } } },
      include: { slot: true },
    });
    for (const b of list) if (b.slot) await release(tx, { id: b.id, slot: b.slot }, false);
    return list.flatMap((b) => (b.slot ? [b.slot.startsAt.toISOString()] : []));
  });
}

// ---------------------------------------------------------------- link público

const PERMANENT_LINK = "permanente";

/** Fim do endereço permanente, criado na primeira vez. É um só, para todas as vagas, e não vence. */
async function permanentToken(): Promise<string> {
  const known = await prisma.interviewLink.findUnique({ where: { id: PERMANENT_LINK } });
  if (known?.token) return known.token;
  const token = randomBytes(16).toString("base64url");
  const link = await prisma.interviewLink.upsert({
    where: { id: PERMANENT_LINK },
    update: {},
    create: { id: PERMANENT_LINK, title: "Entrevista", token, tokenHash: sha256(token), expiresAt: new Date("2999-12-31T00:00:00Z") },
  });
  return link.token ?? token;
}

/** Encerra um link antigo (o permanente não é encerrado). */
export async function closeOldLink(id: string): Promise<void> {
  if (id !== PERMANENT_LINK) await prisma.interviewLink.deleteMany({ where: { id } });
}

/** Link que ainda vale: existe, não venceu e a vaga (se houver) está aberta. */
export async function linkByToken(token: string): Promise<InterviewLink | null> {
  if (!isToken(token)) return null;
  const found = await prisma.interviewLink.findUnique({ where: { tokenHash: sha256(token) }, include: { job: { select: { status: true } } } });
  if (!found) return null;
  const { job, ...link } = found;
  return link.expiresAt < new Date() || (job && job.status !== "aberta") ? null : link;
}

/** Horários livres que o link oferece: os de todas as vagas e os das vagas abertas (ou só da vaga do link antigo). */
const offered = (link: InterviewLink): Prisma.InterviewSlotWhereInput => ({
  AND: [
    { startsAt: { gte: new Date(Date.now() + MIN_NOTICE_MS) }, booking: { is: null } },
    ACTIVE,
    { OR: [{ jobId: null }, link.jobId ? { jobId: link.jobId } : { job: { is: { status: "aberta" } } }] },
  ],
});

/** Agendamento guardado no navegador do candidato (pelo código que só ele tem). */
async function ownBooking(link: InterviewLink, code: unknown): Promise<PublicBooking | null> {
  if (!isToken(code)) return null;
  const b = await prisma.interviewBooking.findUnique({
    where: { accessHash: sha256(code) },
    include: { slot: true, candidate: { select: { jobTitle: true } } },
  });
  if (!b || b.linkId !== link.id) return null;
  const { jobTitle } = b.candidate;
  if (b.slot) return { start: b.slot.startsAt.toISOString(), end: b.slot.endsAt.toISOString(), jobTitle, location: b.slot.location, canceled: false };
  return b.canceledStart ? { start: b.canceledStart.toISOString(), end: null, jobTitle, location: null, canceled: true } : null;
}

/** Vagas que o candidato pode escolher neste link. */
const openJobs = (link: InterviewLink) =>
  prisma.jobOpening.findMany({
    where: { status: "aberta", ...(link.jobId ? { id: link.jobId } : {}) },
    orderBy: { title: "asc" },
    select: { id: true, title: true },
  });

export async function publicInterviews(link: InterviewLink, code: unknown): Promise<PublicInterviews> {
  await openWeeks();
  const [slots, jobs, booking] = await Promise.all([
    prisma.interviewSlot.findMany({
      where: offered(link),
      orderBy: { startsAt: "asc" },
      select: { id: true, startsAt: true, jobId: true, location: true },
    }),
    openJobs(link),
    ownBooking(link, code),
  ]);
  const forAll = slots.some((s) => !s.jobId);
  const withSlots = new Set(slots.map((s) => s.jobId));
  return {
    // Só vagas com horário livre: as outras não aparecem para quem está de fora.
    jobs: jobs.filter((j) => forAll || withSlots.has(j.id)),
    slots: slots.map((s) => ({ id: s.id, start: s.startsAt.toISOString(), jobId: s.jobId, online: isOnline(s.location) })),
    booking,
  };
}

/** Card em andamento da mesma pessoa (telefone e primeiro nome iguais) na mesma vaga, para não duplicar. */
async function existingCard(jobId: string | null, guest: GuestData) {
  const cards = await prisma.jobCandidate.findMany({
    where: { stage: { in: ["fase1", "fase2", "fase3"] }, contact: { not: null }, ...(jobId ? { jobId } : {}) },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      name: true,
      contact: true,
      interviews: { where: { slot: { is: { startsAt: { gt: new Date() } } } }, select: { id: true } },
    },
  });
  return cards.find((c) => phoneDigits(c.contact ?? "") === guest.phone && firstNameKey(c.name) === firstNameKey(guest.name)) ?? null;
}

/**
 * O candidato escolhe a vaga e o horário: cria o card na Fase 1 (ou usa o que a pessoa já tem) e liga
 * ao horário, tudo junto. Quem garante um agendamento por horário é o índice único do banco.
 */
export async function bookFromLink(link: InterviewLink, slotId: string, wantedJob: unknown, guest: GuestData, code: string): Promise<PublicBooking> {
  const again = await ownBooking(link, code);
  if (again && !again.canceled) {
    // A mesma confirmação, enviada de novo. Se aquela entrevista já passou, é preciso um código novo.
    return again;
  }

  const slot = await prisma.interviewSlot.findFirst({ where: { AND: [{ id: slotId }, offered(link)] } });
  if (!slot) throw new InterviewError(SLOT_TAKEN);
  const jobs = await openJobs(link);
  const jobId = link.jobId ?? slot.jobId ?? (typeof wantedJob === "string" ? wantedJob : null);
  const job = jobs.find((j) => j.id === jobId) ?? null;
  if (!job && jobs.length) throw new InterviewError("Escolha a vaga.", 400);
  if (slot.jobId && typeof wantedJob === "string" && wantedJob && wantedJob !== slot.jobId) {
    throw new InterviewError("Esse horário é de outra vaga. Escolha outro.");
  }
  const card = await existingCard(job?.id ?? null, guest);
  if (card?.interviews.length) {
    throw new InterviewError("Já existe uma entrevista marcada com este nome e telefone. Para mudar, fale com o RH.");
  }

  try {
    await write(async (tx) => {
      // Reserva: falha se, neste meio-tempo, o RH tirou o horário ou outra pessoa marcou.
      const held = await tx.interviewSlot.updateMany({
        where: { AND: [{ id: slot.id, booking: { is: null } }, ACTIVE] },
        data: { skipped: false },
      });
      if (!held.count) throw new InterviewError(SLOT_TAKEN);
      const candidateId =
        card?.id ??
        (
          await tx.jobCandidate.create({
            data: {
              name: guest.name,
              contact: guest.contact,
              stage: "fase1",
              phase1Date: new Date(`${brDay(new Date())}T00:00:00Z`),
              jobId: job?.id ?? null,
              jobTitle: job?.title ?? null,
              createdBy: "Link de entrevista",
            },
          })
        ).id;
      await tx.interviewBooking.create({ data: { slotId: slot.id, candidateId, linkId: link.id, accessHash: sha256(code) } });
    });
  } catch (err) {
    // O mesmo envio chegou duas vezes ao mesmo tempo: vale o primeiro.
    const first = await ownBooking(link, code);
    if (first && !first.canceled) return first;
    if (slotLost(err)) throw new InterviewError(SLOT_TAKEN);
    throw err;
  }
  const saved = await ownBooking(link, code);
  if (!saved) throw new InterviewError("Não foi possível confirmar. Tente de novo.", 500);
  return saved;
}

// ---------------------------------------------------------------- limite de tentativas

const WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 20;
const attempts = new Map<string, number[]>();

/** Freio simples por endereço: evita que alguém preencha a agenda inteira num clique. */
export function tooManyAttempts(request: NextRequest): boolean {
  const ip = request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",").pop()?.trim() ?? "local";
  const now = Date.now();
  if (attempts.size > 5000) attempts.clear();
  const recent = (attempts.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  attempts.set(ip, recent);
  return recent.length > MAX_ATTEMPTS;
}
