"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { Button } from "../Button";
import { IconLock } from "../icons";
import { Field, inputClass } from "../attendance/formControls";
import { AuthLayout } from "../AuthLayout";
import { PORTAL_FEATURES } from "./portalFeatures";

/** Mensagens da volta do "Entrar com Google" (/api/portal/google/callback). */
const GOOGLE_ERRORS: Record<string, string> = {
  "google-cancelado": "A entrada com o Google foi cancelada.",
  "google-sem-cadastro":
    "Essa conta Google não é o e-mail corporativo de nenhum colaborador ativo. Use a conta do e-mail cadastrado na sua ficha ou peça ao RH para conferir.",
  "google-falhou": "Não foi possível entrar com o Google. Tente de novo.",
  "google-desligado": "A entrada com o Google ainda não está disponível. Use o e-mail e a senha.",
};

export function PortalLoginForm({ google = false, errorCode }: { google?: boolean; errorCode?: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const googleError = errorCode ? GOOGLE_ERRORS[errorCode] : undefined;

  // Voltou do Google pelo botão "voltar" do navegador: o botão volta a funcionar.
  useEffect(() => {
    const reset = (e: PageTransitionEvent) => e.persisted && setLeaving(false);
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError("Informe o e-mail e a senha.");
      return;
    }
    setSubmitting(true);
    setError(undefined);
    try {
      const res = await fetch("/api/portal/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body.error || "Não foi possível entrar.");
        setPassword("");
        return;
      }
      router.replace("/portal");
    } catch {
      setError("Sem conexão. Tente de novo.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout moduleName="Portal Group" headline="O seu portal de informações" features={PORTAL_FEATURES} fluidHeadline>
      <h2 className="font-display text-[26px] font-bold text-ink">Entrar no portal</h2>
      <p className="mt-1 text-sm text-muted">
        {google
          ? "Entre com a conta Google do seu e-mail corporativo, ou com o e-mail e a senha criada pelo convite do RH."
          : "Use o seu e-mail corporativo e a senha que você criou pelo convite do RH."}
      </p>
      {google && (
        <div className="mt-5 flex flex-col gap-4">
          {/* Navegação de verdade (não fetch): a rota redireciona para o Google. */}
          <a
            href="/api/portal/google"
            onClick={() => setLeaving(true)}
            aria-disabled={leaving}
            className="flex h-12 items-center justify-center gap-3 rounded-[12px] border border-border-strong bg-surface text-[15px] font-semibold text-ink transition hover:bg-surface-2 active:scale-[0.98] aria-disabled:pointer-events-none aria-disabled:opacity-60"
          >
            <GoogleMark className="h-5 w-5" />
            {leaving ? "Abrindo o Google..." : "Entrar com Google"}
          </a>
          {googleError && (
            <p role="alert" className="rounded-[12px] bg-critical-soft px-3.5 py-2.5 text-xs leading-relaxed text-critical">
              {googleError}
            </p>
          )}
          <div className="flex items-center gap-3 text-xs text-muted">
            <span className="h-px flex-1 bg-border" />
            ou com e-mail e senha
            <span className="h-px flex-1 bg-border" />
          </div>
        </div>
      )}
      {!google && googleError && (
        <p role="alert" className="mt-4 rounded-[12px] bg-critical-soft px-3.5 py-2.5 text-xs leading-relaxed text-critical">
          {googleError}
        </p>
      )}
      <form onSubmit={handleSubmit} className={`${google ? "mt-4" : "mt-5"} flex flex-col gap-4`}>
        <Field label="E-mail corporativo">
          <input
            type="email"
            autoComplete="username"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nome@empresa.com.br"
            className={inputClass(false) + " h-12 text-base"}
          />
        </Field>
        <Field label="Senha" error={error}>
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass(!!error) + " h-12 text-base"}
          />
        </Field>
        <Button type="submit" disabled={submitting} className="h-12 !rounded-[12px] text-[15px]">
          {submitting ? "Entrando..." : "Entrar"}
        </Button>
        <p className="flex gap-2.5 rounded-[12px] border border-border bg-surface px-3.5 py-3 text-xs leading-relaxed text-muted">
          <IconLock className="mt-0.5 h-4 w-4 shrink-0 text-ink" />
          Primeiro acesso ou esqueceu a senha? Peça ao RH o link de convite: por ele você cria uma senha nova.
        </p>
        <p className="text-center text-xs leading-relaxed text-muted">
          Ao entrar, você aceita o{" "}
          <Link href="/portal/termo" className="font-semibold text-ink underline underline-offset-2">
            termo de uso do Portal Group
          </Link>
          .
        </p>
      </form>
    </AuthLayout>
  );
}

/** Marca "G" do Google (cores oficiais), para o botão de entrada. */
function GoogleMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
