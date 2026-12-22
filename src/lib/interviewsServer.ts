import { createHash, randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { InterviewLink, Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import {
  GuestData,
  InterviewsData,
  MIN_NOTICE_MS,
  PublicBooking,
  PublicInterviews,
  SlotInfo,
  brDay,
  firstNameKey,
  parseSingleSlot,
  phoneDigits,
  shortWhen,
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

// ---------------------------------------------------------------- RH: leitura

export async function loadInterviews(now = new Date()): Promise<InterviewsData> {
  const [slots, links] = await Promise.all([
    prisma.interviewSlot.findMany({
      where: { startsAt: { gte: new Date(now.getTime() - HISTORY_DAYS * DAY) } },
      orderBy: { startsAt: "asc" },
      include: { job: { select: { title: true } }, booking: { include: { candidate: true } } },
    }),
    prisma.interviewLink.findMany({
      where: { expiresAt: { gte: now } },
      orderBy: { createdAt: "desc" },
      include: { job: { select: { title: true, status: true } }, _count: { select: { bookings: { where: { canceledAt: null } } } } },
    }),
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
    links: links.map((l) => ({
      id: l.id,
      title: l.title,
      jobId: l.jobId,
      jobTitle: l.job?.title ?? null,
      expiresAt: l.expiresAt.toISOString(),
      createdBy: l.createdBy,
      createdAt: l.createdAt.toISOString(),
      bookings: l._count.bookings,
      active: !l.job || l.job.status === "aberta",
    })),
  };
}

// ---------------------------------------------------------------- RH: horários

const sameInterviewer = (a: string | null, b: string | null) => (a ?? "").trim().toLowerCase() === (b ?? "").trim().toLowerCase();

type NewSlot = { jobId: string | null; interviewer: string | null; location: string | null; createdBy: string };

/** Cria os horários, pulando os que batem com outro do mesmo entrevistador. */
export async function createSlots(plan: { start: Date; end: Date }[], base: NewSlot): Promise<{ created: number; skipped: number }> {
  const from = plan[0].start;
  const to = plan[plan.length - 1].end;
  return write(async (tx) => {
    const taken = (await tx.interviewSlot.findMany({ where: { startsAt: { lt: to }, endsAt: { gt: from } } })).filter((s) =>
      sameInterviewer(s.interviewer, base.interviewer)
    );
    const fresh = plan.filter((p) => !taken.some((t) => t.startsAt < p.end && t.endsAt > p.start));
    if (fresh.length) await tx.interviewSlot.createMany({ data: fresh.map((p) => ({ ...base, startsAt: p.start, endsAt: p.end })) });
    return { created: fresh.length, skipped: plan.length - fresh.length };
  });
}

/** Exclui só os horários livres (os marcados precisam ser cancelados ou remarcados antes). */
export async function deleteFreeSlots(ids: string[]): Promise<number> {
  return (await write((tx) => tx.interviewSlot.deleteMany({ where: { id: { in: ids }, booking: { is: null } } }))).count;
}

/** Vaga que vai ser excluída: os horários livres só dela saem junto (senão virariam horários de todas as vagas). */
export async function dropFreeSlotsOfJobs(tx: Tx, jobIds: string[]): Promise<void> {
  await tx.interviewSlot.deleteMany({ where: { jobId: { in: jobIds }, booking: { is: null } } });
}

// ---------------------------------------------------------------- RH: marcar, remarcar e cancelar

/** Horário pedido pelo RH: um que já está aberto (slotId) ou um avulso (day, time, minutes). */
async function wantedSlot(tx: Tx, body: Record<string, unknown>, base: NewSlot, exceptId?: string): Promise<string> {
  if (typeof body.slotId === "string" && body.slotId) {
    const slot = await tx.interviewSlot.findUnique({ where: { id: body.slotId }, include: { booking: { select: { id: true } } } });
    if (!slot || slot.booking) throw new InterviewError(SLOT_TAKEN);
    if (slot.startsAt <= new Date()) throw new InterviewError("Esse horário já passou.", 400);
    return slot.id;
  }
  const single = parseSingleSlot(body);
  if ("error" in single) throw new InterviewError(single.error, 400);
  const clash = (
    await tx.interviewSlot.findMany({
      where: { startsAt: { lt: single.end }, endsAt: { gt: single.start }, ...(exceptId ? { id: { not: exceptId } } : {}) },
      include: { booking: { select: { id: true } } },
    })
  ).filter((s) => sameInterviewer(s.interviewer, base.interviewer));
  const exact = clash.find((s) => !s.booking && s.startsAt.getTime() === single.start.getTime() && s.endsAt.getTime() === single.end.getTime());
  if (exact) return exact.id;
  if (clash.length) {
    throw new InterviewError(
      `Já existe um horário ${clash[0].booking ? "marcado" : "aberto"} em ${shortWhen(clash[0].startsAt)}. Escolha outro ou exclua aquele antes.`
    );
  }
  return (await tx.interviewSlot.create({ data: { ...base, startsAt: single.start, endsAt: single.end } })).id;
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
    const slotId = await wantedSlot(tx, body, { jobId: candidate.jobId, interviewer: null, location: null, createdBy: user });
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
    const { jobId, interviewer, location } = booking.slot;
    const drop = body.oldSlot === "remover";
    const slotId = await wantedSlot(tx, body, { jobId, interviewer, location, createdBy: user }, drop ? booking.slot.id : undefined);
    await tx.interviewBooking.update({ where: { id }, data: { slotId } });
    if (drop) await tx.interviewSlot.delete({ where: { id: booking.slot.id } });
  }).catch(asTaken);
}

async function release(tx: Tx, booking: { id: string; slot: { id: string; startsAt: Date } }, drop: boolean) {
  await tx.interviewBooking.update({
    where: { id: booking.id },
    data: { slotId: null, canceledAt: new Date(), canceledStart: booking.slot.startsAt },
  });
  if (drop) await tx.interviewSlot.delete({ where: { id: booking.slot.id } });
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

export async function createLink(input: { jobId: string | null; title: string; days: number; createdBy: string }): Promise<string> {
  const token = randomBytes(24).toString("base64url");
  await prisma.interviewLink.create({
    data: {
      jobId: input.jobId,
      title: input.title,
      createdBy: input.createdBy,
      tokenHash: sha256(token),
      expiresAt: new Date(Date.now() + input.days * DAY),
    },
  });
  return token;
}

export function interviewUrl(request: NextRequest, token: string): string {
  // Atrás do proxy do Railway, o host público vem nos cabeçalhos encaminhados.
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? request.nextUrl.host;
  const proto = request.headers.get("x-forwarded-proto") ?? request.nextUrl.protocol.replace(":", "");
  return `${proto}://${host}/entrevista/${token}`;
}

/** Link que ainda vale: existe, não venceu e a vaga (se houver) está aberta. */
export async function linkByToken(token: string): Promise<InterviewLink | null> {
  if (!isToken(token)) return null;
  const found = await prisma.interviewLink.findUnique({ where: { tokenHash: sha256(token) }, include: { job: { select: { status: true } } } });
  if (!found) return null;
  const { job, ...link } = found;
  return link.expiresAt < new Date() || (job && job.status !== "aberta") ? null : link;
}

/** Horários que o link oferece: os de todas as vagas e, se for de uma vaga, os dela. */
const offered = (link: InterviewLink): Prisma.InterviewSlotWhereInput => ({
  startsAt: { gte: new Date(Date.now() + MIN_NOTICE_MS) },
  OR: link.jobId ? [{ jobId: null }, { jobId: link.jobId }] : [{ jobId: null }],
});

/** Agendamento guardado no navegador do candidato (pelo código que só ele tem). */
async function ownBooking(link: InterviewLink, code: unknown): Promise<PublicBooking | null> {
  if (!isToken(code)) return null;
  const b = await prisma.interviewBooking.findUnique({ where: { accessHash: sha256(code) }, include: { slot: true } });
  if (!b || b.linkId !== link.id) return null;
  if (b.slot) return { start: b.slot.startsAt.toISOString(), end: b.slot.endsAt.toISOString(), location: b.slot.location, canceled: false };
  return b.canceledStart ? { start: b.canceledStart.toISOString(), end: null, location: null, canceled: true } : null;
}

export async function publicInterviews(link: InterviewLink, code: unknown): Promise<PublicInterviews> {
  const [slots, booking] = await Promise.all([
    prisma.interviewSlot.findMany({
      where: { ...offered(link), booking: { is: null } },
      orderBy: { startsAt: "asc" },
      select: { id: true, startsAt: true, endsAt: true },
    }),
    ownBooking(link, code),
  ]);
  // Dois entrevistadores no mesmo horário aparecem como um horário só.
  const seen = new Set<string>();
  const list: PublicInterviews["slots"] = [];
  for (const s of slots) {
    const key = `${s.startsAt.getTime()}-${s.endsAt.getTime()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    list.push({ id: s.id, start: s.startsAt.toISOString(), end: s.endsAt.toISOString() });
  }
  return { title: link.title, slots: list, booking };
}

/** Card em andamento da mesma pessoa (telefone e primeiro nome iguais), para não duplicar. */
async function existingCard(link: InterviewLink, guest: GuestData): Promise<string | null> {
  const cards = await prisma.jobCandidate.findMany({
    where: { stage: { in: ["fase1", "fase2", "fase3"] }, contact: { not: null }, ...(link.jobId ? { jobId: link.jobId } : {}) },
    orderBy: { updatedAt: "desc" },
    select: { id: true, name: true, contact: true },
  });
  return cards.find((c) => phoneDigits(c.contact ?? "") === guest.phone && firstNameKey(c.name) === firstNameKey(guest.name))?.id ?? null;
}

/**
 * O candidato escolhe o horário: cria o card na Fase 1 (ou usa o que a pessoa já tem) e liga ao
 * horário, tudo junto. Quem garante um agendamento por horário é o índice único do banco.
 */
export async function bookFromLink(link: InterviewLink, slotId: string, guest: GuestData, code: string): Promise<PublicBooking> {
  const again = await ownBooking(link, code);
  if (again && !again.canceled) return again; // a mesma confirmação, enviada de novo

  const chosen = await prisma.interviewSlot.findFirst({ where: { id: slotId, ...offered(link) } });
  if (!chosen) throw new InterviewError(SLOT_TAKEN);
  // Outro entrevistador livre na mesma hora também serve.
  const options = await prisma.interviewSlot.findMany({
    where: { ...offered(link), startsAt: chosen.startsAt, endsAt: chosen.endsAt, booking: { is: null } },
    select: { id: true },
  });
  options.sort((a, b) => Number(b.id === slotId) - Number(a.id === slotId));
  const cardId = await existingCard(link, guest);
  const job = link.jobId ? await prisma.jobOpening.findUnique({ where: { id: link.jobId }, select: { title: true } }) : null;

  for (const option of options) {
    try {
      await write(async (tx) => {
        const candidateId =
          cardId ??
          (
            await tx.jobCandidate.create({
              data: {
                name: guest.name,
                contact: guest.contact,
                stage: "fase1",
                phase1Date: new Date(`${brDay(new Date())}T00:00:00Z`),
                jobId: link.jobId,
                jobTitle: job?.title ?? null,
                createdBy: "Link de entrevista",
              },
            })
          ).id;
        await tx.interviewBooking.create({ data: { slotId: option.id, candidateId, linkId: link.id, accessHash: sha256(code) } });
      });
      const saved = await ownBooking(link, code);
      if (!saved) throw new InterviewError("Não foi possível confirmar. Tente de novo.", 500);
      return saved;
    } catch (err) {
      // O mesmo envio chegou duas vezes ao mesmo tempo: vale o primeiro.
      if (prismaCode(err) === "P2002" && !slotLost(err)) {
        const first = await ownBooking(link, code);
        if (first && !first.canceled) return first;
      }
      if (!slotLost(err)) throw err;
    }
  }
  throw new InterviewError(SLOT_TAKEN);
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
