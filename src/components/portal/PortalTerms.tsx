"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "../Button";
import { ThemeToggle } from "../ThemeToggle";
import { CffLogo } from "../brand";
import {
  PORTAL_TERMS,
  PORTAL_TERMS_INTRO,
  PORTAL_TERMS_TITLE,
  PORTAL_TERMS_VERSION,
  termsVersionLabel,
} from "@/lib/portalTerms";

interface PortalTermsProps {
  /** accept: entrou e ainda não aceitou esta versão; read: já aceitou; public: sem sessão (só leitura). */
  mode: "accept" | "read" | "public";
  firstName?: string;
  /** Quando aceitou (já formatado), no modo read. */
  acceptedAt?: string | null;
}

/** Termo de uso do Portal Group: leitura e, no primeiro acesso (ou versão nova), o aceite. */
export function PortalTerms({ mode, firstName, acceptedAt }: PortalTermsProps) {
  const router = useRouter();
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState<"accept" | "decline" | null>(null);
  const [error, setError] = useState<string>();

  async function accept() {
    setBusy("accept");
    setError(undefined);
    try {
      const res = await fetch("/api/portal/termo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version: PORTAL_TERMS_VERSION }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body.error || "Não foi possível registrar o aceite. Tente de novo.");
        return;
      }
      router.replace("/portal");
    } catch {
      setError("Sem conexão. Tente de novo.");
    } finally {
      setBusy(null);
    }
  }

  async function decline() {
    setBusy("decline");
    await fetch("/api/portal/logout", { method: "POST" }).catch(() => null);
    router.replace("/portal/entrar");
  }

  return (
    <main className="flex flex-1 justify-center px-4 py-6 sm:px-6 sm:py-10">
      <div className="flex w-full max-w-[760px] flex-col gap-5">
        <header className="flex items-center justify-between gap-3">
          <CffLogo className="h-9 w-auto text-ink sm:h-10" />
          <ThemeToggle />
        </header>

        <article className="flex flex-col gap-6 rounded-[18px] border border-border bg-surface px-5 py-6 sm:px-9 sm:py-8">
          <div className="flex flex-col gap-2">
            <span className="font-display text-xs font-semibold uppercase tracking-[0.2em] text-muted">Portal Group</span>
            <h1 className="font-display text-[26px] font-bold leading-tight text-ink sm:text-[30px]">{PORTAL_TERMS_TITLE}</h1>
            <span className="text-xs text-muted">Versão de {termsVersionLabel()}</span>
            {mode === "accept" && (
              <p className="mt-2 rounded-[12px] border border-border-strong bg-surface-2 px-4 py-3 text-sm leading-relaxed text-ink">
                {firstName ? `Olá, ${firstName}. ` : ""}Antes de entrar no portal, leia o termo e confirme no fim da página.
              </p>
            )}
            <p className="mt-1 text-sm leading-relaxed text-muted">{PORTAL_TERMS_INTRO}</p>
          </div>

          {PORTAL_TERMS.map((section) => (
            <section key={section.title} className="flex flex-col gap-2">
              <h2 className="text-[15px] font-bold text-ink">{section.title}</h2>
              {section.paragraphs?.map((p) => (
                <p key={p} className="text-sm leading-relaxed text-muted">
                  {p}
                </p>
              ))}
              {section.items && (
                <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm leading-relaxed text-muted marker:text-brand">
                  {section.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}

          {mode === "accept" ? (
            <div className="flex flex-col gap-4 border-t border-border pt-5">
              <label className="flex cursor-pointer items-start gap-3 text-sm text-ink">
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                  className="mt-0.5 h-[18px] w-[18px] shrink-0 accent-[var(--brand)]"
                />
                <span>Li e concordo com o termo de uso do Portal Group.</span>
              </label>
              {error && <p className="text-sm text-critical">{error}</p>}
              <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
                <Button variant="ghost" onClick={decline} disabled={busy !== null} className="h-11">
                  {busy === "decline" ? "Saindo..." : "Não aceito"}
                </Button>
                <Button onClick={accept} disabled={!agreed || busy !== null} className="h-11 sm:min-w-[180px]">
                  {busy === "accept" ? "Registrando..." : "Li e aceito"}
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-xs text-muted">
                {mode === "read" && acceptedAt ? `Você aceitou esta versão em ${acceptedAt}.` : "Dúvidas? Fale com o RH da CFFGROUP."}
              </span>
              <Link
                href={mode === "read" ? "/portal" : "/portal/entrar"}
                className="text-sm font-semibold text-ink underline-offset-4 hover:underline"
              >
                {mode === "read" ? "Voltar ao portal" : "Voltar para a entrada"}
              </Link>
            </div>
          )}
        </article>
      </div>
    </main>
  );
}
