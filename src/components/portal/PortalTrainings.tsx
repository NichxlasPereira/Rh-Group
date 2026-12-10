"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { IconArrowDownTray, IconSchool } from "../icons";
import { formatDateBR } from "@/lib/format";
import {
  TRAINING_STATUS_LABEL,
  Training,
  TrainingStatus,
  TrainingsResponse,
} from "@/lib/trainings";

const STATUS_STYLE: Record<TrainingStatus, string> = {
  pendente: "bg-warn-soft text-warn",
  andamento: "bg-accent-soft text-accent-strong",
  concluido: "bg-ok-soft text-ok",
};

/** Só links http(s): os endereços vêm do sistema de treinamentos. */
function safeUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:"
      ? u.toString()
      : null;
  } catch {
    return null;
  }
}

/** Meus treinamentos: o que falta fazer, o andamento e os certificados para baixar. */
export function PortalTrainings() {
  const [data, setData] = useState<TrainingsResponse | null>(null);
  const [error, setError] = useState("");
  const router = useRouter();

  useEffect(() => {
    let alive = true;
    fetch("/api/portal/treinamentos", { cache: "no-store" })
      .then(async (res) => {
        if (res.status === 401) return router.replace("/portal/entrar");
        const body = await res.json().catch(() => ({}));
        if (!alive) return;
        if (!res.ok)
          setError(
            body.error || "Não foi possível carregar seus treinamentos.",
          );
        else setData(body);
      })
      .catch(() => alive && setError("Sem conexão. Recarregue a página."));
    return () => {
      alive = false;
    };
  }, [router]);

  if (error) {
    return (
      <p className="rounded-[12px] border border-border bg-surface px-4 py-3 text-sm text-muted">
        {error}
      </p>
    );
  }
  if (!data) {
    return (
      <div className="flex flex-col gap-2">
        <span className="rh-skeleton h-20 rounded-[12px]" />
        <span className="rh-skeleton h-20 rounded-[12px]" />
      </div>
    );
  }
  if (!data.connected || data.trainings.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-[16px] border border-dashed border-border-strong px-6 py-10 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-[12px] bg-surface-2 text-ink">
          <IconSchool className="h-6 w-6" />
        </span>
        <p className="text-[15px] font-bold text-ink">
          {data.connected
            ? "Nenhum treinamento para você ainda"
            : "Em breve, seus treinamentos aqui"}
        </p>
        <p className="max-w-md text-sm leading-relaxed text-muted">
          {data.connected
            ? "Quando o RH indicar um treinamento, ele aparece aqui com o prazo e o link para fazer."
            : "Aqui você vai ver os treinamentos indicados para você, acompanhar o andamento e baixar os certificados dos que concluir."}
        </p>
      </div>
    );
  }

  const pending = data.trainings.filter((t) => t.status !== "concluido");
  const done = data.trainings.filter((t) => t.status === "concluido");
  return (
    <div className="flex flex-col gap-8 lg:grid lg:grid-cols-2 lg:items-start">
      <TrainingList
        title="Para fazer"
        empty="Nada pendente. Bom trabalho!"
        items={pending}
      />
      <TrainingList
        title="Concluídos"
        empty="Os treinamentos concluídos e os certificados aparecem aqui."
        items={done}
      />
    </div>
  );
}

function TrainingList({
  title,
  empty,
  items,
}: {
  title: string;
  empty: string;
  items: Training[];
}) {
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <h2 className="flex items-baseline justify-between font-display text-[15px] font-semibold uppercase tracking-[0.08em] text-ink">
        {title}
        <span className="font-sans text-xs font-semibold normal-case tracking-normal text-muted">
          {items.length}
        </span>
      </h2>
      {items.length === 0 ? (
        <p className="rounded-[12px] border border-dashed border-border-strong px-4 py-5 text-center text-sm text-muted">
          {empty}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((t) => {
            const certificate = safeUrl(t.certificateUrl);
            const access = safeUrl(t.accessUrl);
            return (
              <li
                key={t.id}
                className="flex flex-col gap-2 rounded-[12px] border border-border bg-surface px-4 py-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="flex min-w-0 flex-col leading-tight">
                    <span className="text-[14px] font-bold text-ink [overflow-wrap:anywhere]">
                      {t.title}
                    </span>
                    <span className="text-xs text-muted">
                      {[
                        t.provider,
                        t.hours ? `${t.hours.toLocaleString("pt-BR")} h` : null,
                        t.status === "concluido" && t.completedAt
                          ? `concluído em ${formatDateBR(t.completedAt)}`
                          : t.dueDate
                            ? `prazo ${formatDateBR(t.dueDate)}`
                            : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${STATUS_STYLE[t.status]}`}
                  >
                    {TRAINING_STATUS_LABEL[t.status]}
                  </span>
                </div>
                {t.status === "andamento" && t.progress !== null && (
                  <div className="flex items-center gap-2">
                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                      <span
                        className="block h-full rounded-full bg-accent"
                        style={{
                          width: `${Math.max(0, Math.min(100, t.progress))}%`,
                        }}
                      />
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-muted">
                      {Math.round(t.progress)}%
                    </span>
                  </div>
                )}
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  {certificate && (
                    <a
                      href={certificate}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1 text-xs font-semibold text-accent-strong hover:underline"
                    >
                      <IconArrowDownTray className="h-3.5 w-3.5" />
                      Baixar certificado
                    </a>
                  )}
                  {access && t.status !== "concluido" && (
                    <a
                      href={access}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-semibold text-accent-strong hover:underline"
                    >
                      {t.status === "andamento" ? "Continuar" : "Começar"} →
                    </a>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
